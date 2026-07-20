/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CandidateProfile, DatasetQAItem, JobDescription } from '../types';
import { InterviewPanelManager, PanelId } from './panelManager';
import { generateInterviewAnswer, printTrace } from './answerOrchestrator';

/**
 * Connects the answer generation pipeline with the visual answer panel manager.
 * Orchestrates:
 * 1. Reserving and assigning a panel (A, B, or C) for the incoming question transcript.
 * 2. Updating the panel status to 'generating'.
 * 3. Invoking the multi-layer answer orchestrator (classification, local matching, LLM, or fallback).
 * 4. Storing the final speaking points and marking the panel status as 'resolved'.
 * 5. Catching any generation failures gracefully, setting the panel to 'error' state, and preventing any unhandled exceptions.
 */
export async function processQuestionIntoPanel(
  panelManager: InterviewPanelManager,
  questionText: string,
  candidateProfile: CandidateProfile | null,
  datasetEntries: DatasetQAItem[],
  previousQuestions: string[] = [],
  jobDescription: JobDescription | null = null,
  settings: {
    similarityThreshold?: number;
    aiModel?: string;
    autoLockAnswers?: boolean;
    answerLength?: 'concise' | 'medium' | 'detailed';
  } = {},
  preAssignedPanelId?: PanelId,
  rawSpeechText?: string
): Promise<{ panelId: PanelId | null; success: boolean }> {
  console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 3: Pipeline starts in processQuestionIntoPanel. Text: "${questionText}"`);
  let assignedPanelId: PanelId | null = null;

  try {
    // 1. Assign panel using the existing InterviewPanelManager instance or use pre-assigned
    assignedPanelId = preAssignedPanelId || panelManager.assignQuestion(questionText);
    
    if (!assignedPanelId) {
      return { panelId: null, success: false };
    }

    // 2. Set panel state = 'generating' and pipelineState = 'matching_dataset'
    panelManager.setPanelStatus(assignedPanelId, 'evaluating');
    panelManager.setPanelPipelineState(assignedPanelId, 'matching_dataset');

    // 3. Call generateInterviewAnswer() to run pipeline and synthesis
    const result = await generateInterviewAnswer(
      questionText,
      candidateProfile,
      datasetEntries,
      previousQuestions,
      jobDescription,
      settings,
      assignedPanelId,
      panelManager
    );

    // 4 & 5. Update panel answer and set state = 'resolved'
    const answerText = result.answer;
    if (!answerText || answerText.trim() === '') {
      throw new Error(`AI generation completed but returned an empty answer. Please check that your API keys are valid and have sufficient quota.`);
    }

    panelManager.updateAnswer(assignedPanelId, answerText);
    
    if (result.source) {
      panelManager.setPanelSource(assignedPanelId, result.source);
    }
    if (result.confidence !== undefined) {
      panelManager.setPanelConfidenceScore(assignedPanelId, result.confidence);
    }

    // 6. Apply auto-lock setting if requested
    if (settings.autoLockAnswers) {
      panelManager.lockPanel(assignedPanelId);
    }

    // Print full runtime instrumentation log
    printTrace(
      questionText,
      rawSpeechText,
      answerText,
      result.source || 'openai',
      datasetEntries,
      previousQuestions
    );

    return { panelId: assignedPanelId, success: true };
  } catch (error: any) {
    console.error('Error in processQuestionIntoPanel orchestrator stream:', error);

    // 7. If failure, set panel state = 'error'
    if (assignedPanelId) {
      try {
        const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred during answer synthesis.';
        panelManager.updateAnswer(assignedPanelId, errorMessage);
        panelManager.setPanelStatus(assignedPanelId, 'error');
        panelManager.setPanelPipelineState(assignedPanelId, 'error');
      } catch (innerError) {
        console.error('Failed to set panel status to error state:', innerError);
      }
    }

    return { panelId: assignedPanelId, success: false };
  }
}
