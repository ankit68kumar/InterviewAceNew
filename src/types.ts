/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CandidateProfile {
  name: string;
  email: string;
  phone: string;
  skills: string[];
  experienceYears: number;
  education: string;
  projects: {
    name: string;
    description: string;
    techStack: string[];
    metricsOrOutcomes?: string;
  }[];
  bio: string;
  rawResumeText: string;
}

export interface JobDescription {
  title: string;
  companyName: string;
  requiredSkills: string[];
  descriptionText: string;
  targetStack: string[];
}

export interface DatasetQAItem {
  id: string;
  category: string;
  question: string;
  keywords: string[];
  aliases?: string[];
  importantTerms?: string[];
  negativeTerms?: string[];
  variations?: string[];
  answerTemplate: string; // May contain placeholders like {{name}}, {{primary_project}}
  difficulty: string;
}

export interface CachedResponse {
  id: string;
  intentId: string | null;
  normalizedQuestion: string;
  embeddingHash: string;
  provider: 'openai' | 'gemini';
  model: string;
  answer: string;
  createdAt: number;
  lastUsed: number;
  usageCount: number;
}

export interface ClassificationResult {
  isQuestion: boolean;
  category: 'question' | 'greeting' | 'statement' | 'filler';
  confidence: number;
  refinedQuestion?: string; // Standardized question text if it is a question
}

export interface AnswerPanel {
  id: 'panel-A' | 'panel-B' | 'panel-C';
  status: 'idle' | 'evaluating' | 'generating' | 'resolved' | 'error';
  pipelineState?: 'listening' | 'transcribing' | 'question_detected' | 'matching_dataset' | 'generating' | 'resolved' | 'error';
  questionId?: string;
  questionText?: string;
  answerText?: string;
  source?: 'dataset' | 'openai' | 'gemini';
  confidenceScore?: number; // E.g., similarity threshold percentage or LLM confidence
  timestamp?: string;
}

export interface TranscriptItem {
  id: string;
  text: string;
  isFinal: boolean;
  timestamp: string;
  classifiedAs?: 'question' | 'greeting' | 'statement' | 'filler';
  rawText?: string;
}

export interface CopilotState {
  isListening: boolean;
  isSupported: boolean;
  transcriptHistory: TranscriptItem[];
  candidateProfile: CandidateProfile | null;
  jobDescription: JobDescription | null;
  panels: {
    'panel-A': AnswerPanel;
    'panel-B': AnswerPanel;
    'panel-C': AnswerPanel;
  };
  qaDataset: DatasetQAItem[];
  similarityThreshold: number; // 0.92 (92%)
}
