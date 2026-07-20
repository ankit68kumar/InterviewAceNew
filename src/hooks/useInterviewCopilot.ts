/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import { CandidateProfile, DatasetQAItem, JobDescription } from '../types';
import { InterviewPanelManager, CopilotPanel, PanelId } from '../lib/panelManager';
import { processQuestionIntoPanel } from '../lib/panelCoordinator';
import { classifyTranscript } from '../lib/questionClassifier';
import { matchQuestionInDataset } from '../lib/datasetMatcher';
import { streamAIResponse, printTrace } from '../lib/answerOrchestrator';

/**
 * Helper to normalize a question for deduplication.
 */
function normalizeQuestion(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Helper to check if the transcript overlaps heavily with any already resolved panel answers.
 * This is used to ignore the interviewer's/candidate's own voice reading the answers.
 */
function isReadingOwnAnswer(transcriptText: string, panels: CopilotPanel[]): boolean {
  if (!transcriptText || !transcriptText.trim()) return false;
  const cleanTranscript = transcriptText.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "").trim();
  const transcriptWords = cleanTranscript.split(/\s+/).filter(w => w.length > 2); // Ignore short words
  
  if (transcriptWords.length === 0) return false;

  for (const panel of panels) {
    if (panel.status === 'resolved' && panel.answerText) {
      const cleanAnswer = panel.answerText.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "").trim();
      
      let matchCount = 0;
      for (const word of transcriptWords) {
        if (cleanAnswer.includes(word)) {
          matchCount++;
        }
      }
      
      // For 2-word transcripts, require both words to match
      if (transcriptWords.length === 2) {
        if (matchCount === 2) {
          console.log(`[IGNORE OWN VOICE] 2-word transcript fully matched Panel ${panel.id} answer. Ignoring transcript: "${transcriptText}"`);
          return true;
        }
      }
      
      // For 3+ words, use ratio logic
      const ratio = matchCount / transcriptWords.length;
      if (ratio > 0.45 && transcriptWords.length >= 3) {
        console.log(`[IGNORE OWN VOICE] Transcript overlap with Panel ${panel.id} answer is ${Math.round(ratio * 100)}%. Ignoring transcript: "${transcriptText}"`);
        return true;
      }
    }
  }
  return false;
}

/**
 * useInterviewCopilot is a custom React hook that manages the lifecycle of the
 * InterviewPanelManager. It provides real-time state synchronization, allowing UI
 * panels to smoothly reflect transcription, evaluation, and synthesis updates.
 */
export function useInterviewCopilot() {
  const managerRef = useRef<InterviewPanelManager | null>(null);

  const [isReadingAnswer, setIsReadingAnswer] = useState(false);
  const isReadingAnswerRef = useRef(false);
  const [activeAnswerId, setActiveAnswerId] = useState<PanelId | null>(null);

  // BUG 2: Deduplication guard to prevent duplicate questions within 15 seconds
  const lastAcceptedQuestionRef = useRef<{
    normalized: string;
    timestamp: number;
    panelId: PanelId;
  } | null>(null);

  // Wrapper to keep ref synchronized with state
  const setIsReadingAnswerSynced = useCallback((value: boolean) => {
    isReadingAnswerRef.current = value;
    setIsReadingAnswer(value);
  }, []);

  // Initialize the panel state with the manager's initial panels
  const [panels, setPanels] = useState<CopilotPanel[]>(() => {
    const manager = new InterviewPanelManager();
    managerRef.current = manager;
    return manager.getActivePanels();
  });

  // Safe lazy interception of the manager's mutative methods.
  // This intercepts any internal updates (like those happening inside processQuestionIntoPanel)
  // to automatically trigger state updates in React.
  const isIntercepted = useRef(false);
  if (!isIntercepted.current && managerRef.current) {
    const manager = managerRef.current;

    const originalAssign = manager.assignQuestion.bind(manager);
    manager.assignQuestion = (questionText: string) => {
      const res = originalAssign(questionText);
      setPanels(manager.getActivePanels());
      return res;
    };

    const originalUpdate = manager.updateAnswer.bind(manager);
    manager.updateAnswer = (panelId: PanelId, answer: string) => {
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 14: React state updating (updateAnswer for ${panelId}). Answer length: ${answer.length}`);
      originalUpdate(panelId, answer);
      setPanels(manager.getActivePanels());
    };

    const originalSetStatus = manager.setPanelStatus.bind(manager);
    manager.setPanelStatus = (panelId: PanelId, status: any) => {
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Intercepted setPanelStatus for ${panelId} to: ${status}`);
      originalSetStatus(panelId, status);
      setPanels(manager.getActivePanels());
    };

    const originalSetPipelineState = manager.setPanelPipelineState.bind(manager);
    manager.setPanelPipelineState = (panelId: PanelId, state: any) => {
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Intercepted setPanelPipelineState for ${panelId} to: ${state}`);
      originalSetPipelineState(panelId, state);
      setPanels(manager.getActivePanels());
    };

    const originalSetConfidenceScore = manager.setPanelConfidenceScore.bind(manager);
    manager.setPanelConfidenceScore = (panelId: PanelId, score: number) => {
      originalSetConfidenceScore(panelId, score);
      setPanels(manager.getActivePanels());
    };

    const originalSetSource = manager.setPanelSource.bind(manager);
    manager.setPanelSource = (panelId: PanelId, source: any) => {
      originalSetSource(panelId, source);
      setPanels(manager.getActivePanels());
    };

    const originalSetCacheStatus = manager.setPanelCacheStatus.bind(manager);
    manager.setPanelCacheStatus = (panelId: PanelId, cacheStatus: any) => {
      originalSetCacheStatus(panelId, cacheStatus);
      setPanels(manager.getActivePanels());
    };

    const originalSetStreamingState = manager.setPanelStreamingState.bind(manager);
    manager.setPanelStreamingState = (panelId: PanelId, streamingState: any) => {
      originalSetStreamingState(panelId, streamingState);
      setPanels(manager.getActivePanels());
    };

    const originalStreamAnswerChunk = manager.streamAnswerChunk.bind(manager);
    manager.streamAnswerChunk = (panelId: PanelId, text: string, status?: any) => {
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 14: React state updating (streamAnswerChunk for ${panelId}). Text length: ${text.length}`);
      originalStreamAnswerChunk(panelId, text, status);
      setPanels(manager.getActivePanels());
    };

    const originalLock = manager.lockPanel.bind(manager);
    manager.lockPanel = (panelId: PanelId) => {
      originalLock(panelId);
      setPanels(manager.getActivePanels());
    };

    const originalUnlock = manager.unlockPanel.bind(manager);
    manager.unlockPanel = (panelId: PanelId) => {
      originalUnlock(panelId);
      setPanels(manager.getActivePanels());
    };

    const originalClear = manager.clearPanel.bind(manager);
    manager.clearPanel = (panelId: PanelId) => {
      originalClear(panelId);
      setPanels(manager.getActivePanels());
    };

    isIntercepted.current = true;
  }

  // Refresh helper to force manual sync of panels state if needed
  const refreshPanels = useCallback(() => {
    if (managerRef.current) {
      setPanels(managerRef.current.getActivePanels());
    }
  }, []);

  // Active background pre-computation session state reference
  const activeSessionRef = useRef<{
    id: string;
    text: string;
    panelId: PanelId | null;
    isQuestion: boolean;
    similarity: number;
    matchedQA: DatasetQAItem | null;
    preparedAnswer: string | null;
    source: 'dataset' | 'openai' | 'gemini' | null;
    confidence: number | null;
    abortController: AbortController | null;
    debounceTimeoutId: any | null;
    isFinalTriggered: boolean;
    resolvePromise?: (res: any) => void;
    promise?: Promise<any>;
  } | null>(null);

  // Clean up any active session or timers when the hook unmounts
  useEffect(() => {
    return () => {
      const session = activeSessionRef.current;
      if (session) {
        if (session.abortController) {
          console.log(
            "[ABORT DEBUG]",
            {
              file: "useInterviewCopilot.ts",
              function: "useInterviewCopilot cleanup (useEffect unmount)",
              reason: "component unmounted",
              panelId: session.panelId,
              transcript: session.text,
              streamingState: session.panelId ? managerRef.current?.panels[session.panelId]?.streamingState : null,
              timestamp: Date.now()
            }
          );
          try {
            console.log("[ABORT #1] component unmount (useInterviewCopilot cleanup)");
            session.abortController.abort();
          } catch (e) {
            console.error('Failed to abort session controller on unmount:', e);
          }
        }
        if (session.debounceTimeoutId) {
          clearTimeout(session.debounceTimeoutId);
        }
      }
    };
  }, []);

  /**
   * Continuously updates, classifies, and evaluates semantic matching or AI synthesis
   * in the background while the interviewer is still speaking to ensure ultra-low latency.
   */
  const updateStreamingTranscript = useCallback(async (
    text: string,
    isFinal: boolean,
    candidateProfile: CandidateProfile | null,
    datasetEntries: DatasetQAItem[],
    previousQuestions: string[] = [],
    jobDescription: JobDescription | null = null,
    settings: {
      similarityThreshold?: number;
      aiModel?: string;
      autoLockAnswers?: boolean;
      answerLength?: 'concise' | 'medium' | 'detailed';
    } = {}
  ) => {
    if (!managerRef.current) return;
    if (!text || !text.trim()) return;

    // Ignore reading our own generated answers (BUG 1)
    if (isReadingOwnAnswer(text, managerRef.current.getActivePanels())) {
      return;
    }

    // ISSUE 1 FIX: If reading mode is active but the transcript doesn't overlap with any answer, reset reading mode
    if (isReadingAnswerRef.current) {
      if (!isReadingOwnAnswer(text, managerRef.current.getActivePanels())) {
        console.log('[READING MODE RESET] Transcript does not overlap with displayed answer. Resetting reading mode.');
        setIsReadingAnswerSynced(false);
      } else {
        console.log('[SPEECH BLOCKED] Pause question detection: Reading mode is active.');
        return;
      }
    }

    const cleanText = text.trim();

    // ISSUE 2 FIX: Check for duplicate question BEFORE creating a session
    const normalizedTranscript = normalizeQuestion(cleanText);
    const now = Date.now();
    const lastQuestion = lastAcceptedQuestionRef.current;
    if (lastQuestion && 
        lastQuestion.normalized === normalizedTranscript && 
        (now - lastQuestion.timestamp) < 15000) {
      console.log('[DUPLICATE BLOCKED IN STREAMING] Same question within 15 seconds. Ignoring.');
      return;
    }

    // Only ONE active question should exist at any time (BUG 4)
    const isPipelineActive = managerRef.current.getActivePanels().some(
      p => p.status === 'evaluating' || p.status === 'generating'
    );
    if (!activeSessionRef.current && isPipelineActive) {
      console.log('[SPEECH BLOCKED] Another panel is already active or processing. Ignoring streaming transcript.');
      return;
    }

    const threshold = settings.similarityThreshold !== undefined ? settings.similarityThreshold : 0.92;
    const words = cleanText.split(/\s+/).filter(w => w.length > 0);

    // 1. Do NOT wait for the final transcript.
    // 2. As soon as the transcript contains 5-7 meaningful words, start processing in the background.
    if (!isFinal && words.length < 5) {
      return;
    }

    let session = activeSessionRef.current;

    // Helper to check if transcript changed significantly (resets or entirely new topics)
    const isSignificantlyDifferent = (oldText: string, newText: string): boolean => {
      if (!oldText) return false;
      const oldWords = oldText.toLowerCase().split(/\s+/).filter(Boolean);
      const newWords = newText.toLowerCase().split(/\s+/).filter(Boolean);
      
      if (newWords.length < oldWords.length - 1) {
        return true;
      }
      
      const minLen = Math.min(oldWords.length, 3);
      let overlapCount = 0;
      for (let i = 0; i < minLen; i++) {
        if (newWords.includes(oldWords[i])) {
          overlapCount++;
        }
      }
      return overlapCount === 0 && minLen > 0;
    };

    if (session && isSignificantlyDifferent(session.text, cleanText)) {
      // 8. Cancel outdated background computations if the transcript changes significantly.
      // FIX: If a request has already been dispatched to the backend for this session
      // (session.abortController is set), do NOT abort it here. Live speech recognition
      // emits many interim transcript revisions per second, and this heuristic can
      // spuriously flag them as "significantly different" (e.g. ASR revising earlier
      // words). That was causing this abort() to fire within milliseconds of dispatch,
      // killing the OpenAI stream before it could respond (STEP 1 fired, STEP 2 never did).
      // Per requirement: minor/interim speech updates must NOT cancel an active stream -
      // only unmount, dataset-match, or explicit cancel are allowed to abort an in-flight
      // request. So just skip the cancellation and let the in-flight request finish.
      if (session.abortController) {
        console.log("[ABORT #2] SKIPPED - session changed (isSignificantlyDifferent) but request already in flight; letting it finish");
      } else {
        console.log('Transcript changed significantly. Cancelling previous background pre-computation...');
        if (session.debounceTimeoutId) {
          clearTimeout(session.debounceTimeoutId);
        }
        try {
          session.resolvePromise({ panelId: session.panelId, success: false, aborted: true });
        } catch (e) {}
        if (session.panelId) {
          // Do not clear the panel to prevent flicker, allowing the new stream to replace it seamlessly
          setPanels(managerRef.current.getActivePanels());
        }
        session = null;
        activeSessionRef.current = null;
      }
    }

    if (!session) {
      // 2. Start processing in the background (initialize new session)
      const sessionId = Math.random().toString(36).substring(7);
      
      const panelId = managerRef.current.assignQuestion(cleanText);
      if (!panelId) {
        console.warn('No free/replaceable panels available for streaming pre-computation.');
        return;
      }

      let resolvePromise: (res: any) => void = () => {};
      const promise = new Promise<any>((resolve) => {
        resolvePromise = resolve;
      });

      session = {
        id: sessionId,
        text: cleanText,
        panelId,
        isQuestion: false,
        similarity: 0,
        matchedQA: null,
        preparedAnswer: null,
        source: null,
        confidence: null,
        abortController: null,
        debounceTimeoutId: null,
        isFinalTriggered: false,
        resolvePromise,
        promise
      };
      activeSessionRef.current = session;

      // 3. Continuously update the transcript as new words arrive.
      managerRef.current.panels[panelId].questionText = cleanText;
      managerRef.current.setPanelStatus(panelId, 'evaluating');
      managerRef.current.setPanelPipelineState(panelId, 'question_detected'); // Mapped to "Detecting Question"
      setPanels(managerRef.current.getActivePanels());
    } else {
      // 3. Continuously update the transcript as new words arrive.
      session.text = cleanText;
      if (session.panelId) {
        managerRef.current.panels[session.panelId].questionText = cleanText;
        setPanels(managerRef.current.getActivePanels());
      }
    }

    const panelId = session.panelId;
    if (!panelId) return;

    // 4. After every new phrase:
    //    * Detect whether the text is likely a question.
    //    * Calculate semantic similarity against the local dataset.
    //    * Continuously update the similarity score.

    // 4.1. Detect whether the text is likely a question
    managerRef.current.setPanelPipelineState(panelId, 'question_detected'); // Detecting Question
    setPanels(managerRef.current.getActivePanels());
    const classification = classifyTranscript(cleanText, previousQuestions);
    session.isQuestion = classification.isQuestion;

    // 4.2. Calculate semantic similarity against local dataset & continuously update similarity score
    managerRef.current.setPanelPipelineState(panelId, 'matching_dataset'); // Matching Dataset
    setPanels(managerRef.current.getActivePanels());
    const datasetResult = await matchQuestionInDataset(cleanText, candidateProfile, datasetEntries, threshold);
    
    // Check if the session was invalidated or replaced in the meantime
    if (!activeSessionRef.current || activeSessionRef.current.id !== session.id) {
      return;
    }

    session.similarity = datasetResult.similarity;
    managerRef.current.panels[panelId].similarity = datasetResult.similarity;
    setPanels(managerRef.current.getActivePanels());

    // 5. If similarity exceeds the configured threshold (92% by default):
    //    * Immediately begin preparing the matching answer.
    //    * Keep refining the match as more words arrive.
    if (datasetResult.matched && datasetResult.similarity >= threshold) {
      console.log(`Local Q&A match found (${Math.round(datasetResult.similarity * 100)}% similarity). Preparing matching answer...`);
      
      if (session.abortController) {
        console.log(
          "[ABORT DEBUG]",
          {
            file: "useInterviewCopilot.ts",
            function: "updateStreamingTranscript (dataset match found)",
            reason: "high-confidence dataset match found - preferring instant dataset answer over in-flight AI stream",
            panelId,
            transcript: cleanText,
            streamingState: managerRef.current?.panels[panelId]?.streamingState,
            timestamp: Date.now()
          }
        );
        console.log("[ABORT #3] dataset match found");
        session.abortController.abort();
        session.abortController = null;
      }
      if (session.debounceTimeoutId) {
        clearTimeout(session.debounceTimeoutId);
        session.debounceTimeoutId = null;
      }

      session.preparedAnswer = datasetResult.answer;
      session.source = 'dataset';
      session.confidence = Math.round(datasetResult.similarity * 100);

      managerRef.current.setPanelStatus(panelId, 'generating');
      managerRef.current.setPanelPipelineState(panelId, 'resolved'); // Ready
      managerRef.current.setPanelSource(panelId, 'dataset');
      managerRef.current.setPanelConfidenceScore(panelId, session.confidence);
      setPanels(managerRef.current.getActivePanels());

      if (isFinal || session.isFinalTriggered) {
        // 7. When the interviewer finishes speaking, instantly display the prepared answer
        managerRef.current.updateAnswer(panelId, session.preparedAnswer || '');
        setPanels(managerRef.current.getActivePanels());
        // ISSUE 3 FIX: Update reading and deduplication state for dataset match
        setIsReadingAnswerSynced(true);
        setActiveAnswerId(panelId);
        lastAcceptedQuestionRef.current = {
          normalized: normalizeQuestion(cleanText),
          timestamp: Date.now(),
          panelId
        };
        session.resolvePromise({ panelId, success: true });
        activeSessionRef.current = null;
      }
    } else {
      // 6. If no dataset match exists:
      //    * Start preparing the OpenAI request in the background.
      //    * Do not wait until the transcript is finalized.
      
      if (session.debounceTimeoutId) {
        clearTimeout(session.debounceTimeoutId);
      }

      managerRef.current.setPanelStatus(panelId, 'generating');
      managerRef.current.setPanelPipelineState(panelId, 'generating'); // Preparing AI Answer
      setPanels(managerRef.current.getActivePanels());

      // Use a subtle 450ms debounce for the API request to prevent rapid keystroke/word spamming
      session.debounceTimeoutId = setTimeout(async () => {
        if (!activeSessionRef.current || activeSessionRef.current.id !== session.id) return;

        // ROOT CAUSE FIX: A request for this session may already be in flight (the debounce
        // timer is rearmed on every interim transcript update, so this callback can fire again
        // while OpenAI/Gemini is still generating/streaming the previous response). Previously
        // this unconditionally called session.abortController.abort() here, which killed the
        // in-flight OpenAI stream almost immediately after the backend started it, causing the
        // "Client closed generation stream, aborting request." log and an unwanted Gemini
        // fallback. Minor/interim transcript updates must NOT cancel an already-dispatched
        // request - only isSignificantlyDifferent / dataset-match / unmount / explicit cancel
        // are allowed to abort. So if a request is already in flight, just let it run to
        // completion instead of aborting and replacing it.
        if (session.abortController) {
          console.log(
            "[ABORT DEBUG]",
            {
              file: "useInterviewCopilot.ts",
              function: "updateStreamingTranscript (debounce timer)",
              reason: "SKIPPED - request already in flight for this session; not aborting for interim transcript update",
              panelId,
              transcript: cleanText,
              streamingState: managerRef.current?.panels[panelId]?.streamingState,
              timestamp: Date.now()
            }
          );
          return;
        }

        const controller = new AbortController();
        session.abortController = controller;

        try {
          const systemInstruction = `You are an elite, real-time Interview Copilot assisting the candidate in a high-stakes software engineering / professional interview. Your sole objective is to provide the candidate with highly persuasive, extremely concise, and personalized speaking points to respond to the interviewer's question in real time.

CRITICAL DIRECTIVES:
1. First-Person Perspective: Always write in the FIRST-PERSON ('I', 'my', 'we'). The candidate must be able to read your response directly off the screen as if speaking.
2. Short & Scannable: The candidate has less than 10 seconds to digest your guidance. Use bold text for critical phrases, key technologies, and key metrics. Keep response modular.
3. Candidate Profile Injection: Weave the candidate's specific skills, projects, and actual metrics (from their profile) directly into the answer naturally. Do NOT use fake placeholders or generalized talking points. If they have specific outcomes listed, prioritize mentioning them.
4. Job Description Alignment: Tailor the explanation to prioritize skills, tech stacks, or goals from the Job Description.
5. Authentic, Confident, & Professional Tone: Avoid corporate jargon or overly robotic explanations. Sound like an expert engineer explaining concepts clearly and confidently.
6. No Conversational Fluff: Start directly with the answer. Do NOT include greetings, preambles, or conversational transitions.
`;
          let fullPrompt = systemInstruction;
          if (candidateProfile) {
            fullPrompt += `\nCANDIDATE CONTEXT:
- Name: ${candidateProfile.name || 'Candidate'}
- Core Skills: ${(candidateProfile.skills || []).join(', ')}
- Years of Experience: ${candidateProfile.experienceYears || 'N/A'}
- Professional Bio: ${candidateProfile.bio || ''}
`;
            if (candidateProfile.projects && candidateProfile.projects.length > 0) {
              fullPrompt += `\nCANDIDATE'S PROJECTS & METRICS:\n`;
              candidateProfile.projects.forEach((p, i) => {
                fullPrompt += `- ${p.name}: ${p.description} (Stack: ${(p.techStack || []).join(', ')}). Metrics: ${p.metricsOrOutcomes || 'N/A'}\n`;
              });
            }
          }
          if (jobDescription) {
            fullPrompt += `\nJOB DESCRIPTION CONTEXT:
- Title: ${jobDescription.title || 'N/A'}
- Company: ${jobDescription.companyName || 'N/A'}
- Required Skills: ${(jobDescription.requiredSkills || []).join(', ')}
`;
          }

          const targetModel = settings.aiModel || 'gemini-3.5-flash';
          const headers: Record<string, string> = {
            'Content-Type': 'application/json'
          };
          try {
            const oKey = localStorage.getItem('OPENAI_API_KEY') || localStorage.getItem('openai_api_key');
            if (oKey) headers['x-openai-api-key'] = oKey;
          } catch (e) {}
          try {
            const gKey = localStorage.getItem('GEMINI_API_KEY') || localStorage.getItem('gemini_api_key');
            if (gKey) headers['x-gemini-api-key'] = gKey;
          } catch (e) {}

          const requestBody = {
            model: targetModel,
            systemInstruction: fullPrompt,
            prompt: `The interviewer is currently asking: "${cleanText}"\nProvide my perfect, direct, real-time verbal response.`,
            temperature: 0.4,
            answerLength: settings.answerLength || 'concise'
          };

          const streamResult = await streamAIResponse(
            requestBody,
            headers,
            panelId,
            managerRef.current!,
            controller.signal
          );

          if (!activeSessionRef.current || activeSessionRef.current.id !== session.id) return;

          session.preparedAnswer = streamResult.text;
          session.source = streamResult.source;
          session.confidence = streamResult.confidence;

          managerRef.current.setPanelPipelineState(panelId, 'resolved'); // Ready
          managerRef.current.setPanelSource(panelId, streamResult.source);
          managerRef.current.setPanelConfidenceScore(panelId, streamResult.confidence);
          setPanels(managerRef.current.getActivePanels());

          // 7. When the interviewer finishes speaking, instantly display the prepared answer
          if (isFinal || session.isFinalTriggered) {
            managerRef.current.updateAnswer(panelId, streamResult.text || '');
            setPanels(managerRef.current.getActivePanels());
            // ISSUE 3 FIX: Update reading and deduplication state for streamed AI answer
            setIsReadingAnswerSynced(true);
            setActiveAnswerId(panelId);
            lastAcceptedQuestionRef.current = {
              normalized: normalizeQuestion(cleanText),
              timestamp: Date.now(),
              panelId
            };
            session.resolvePromise({ panelId, success: true });
            activeSessionRef.current = null;
          }
        } catch (apiError: any) {
          if (apiError.name === 'AbortError') {
            console.log('Aborted background fetch for pre-computation.');
            session.resolvePromise({ panelId, success: false, aborted: true });
          } else {
            console.error('Error generating pre-computed response:', apiError);
            if (panelId) {
              managerRef.current.setPanelStatus(panelId, 'error');
              setPanels(managerRef.current.getActivePanels());
            }
            session.resolvePromise({ panelId, success: false, error: apiError.message });
          }
          if (activeSessionRef.current?.id === session.id) {
            activeSessionRef.current = null;
          }
        }
      }, 450);
    }

    // 7. When the interviewer finishes speaking, instantly display the prepared answer if available
    if (isFinal) {
      session.isFinalTriggered = true;
      if (session.preparedAnswer) {
        console.log('Interviewer finished speaking! Instantly displaying already prepared background answer.');
        managerRef.current.updateAnswer(panelId, session.preparedAnswer);
        setPanels(managerRef.current.getActivePanels());
        // ISSUE 3 FIX: Update reading and deduplication state for isFinal + preparedAnswer path
        setIsReadingAnswerSynced(true);
        setActiveAnswerId(panelId);
        lastAcceptedQuestionRef.current = {
          normalized: normalizeQuestion(cleanText),
          timestamp: Date.now(),
          panelId
        };
        session.resolvePromise({ panelId, success: true });
        activeSessionRef.current = null;
      } else {
        console.log('Interviewer finished speaking! Background pre-computation is still in progress, waiting...');
      }
    }
  }, []);

  /**
   * Processes a spoken question text through the full analysis and answer pipeline.
   * Intercepts and yields already pre-computed background answers to ensure ultra-low latency.
   */
  const processQuestion = useCallback(async (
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
    isManual: boolean = false,
    rawSpeechText?: string
  ): Promise<{ panelId: PanelId | null; success: boolean }> => {
    console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 2: Question reaches React state. Text: "${questionText}". isManual: ${isManual}`);
    if (!managerRef.current) {
      return { panelId: null, success: false };
    }

    if (isManual) {
      setIsReadingAnswerSynced(false);
      setActiveAnswerId(null);
    }

    // BUG 2: Normalize and deduplicate questions (skip for manual questions)
    if (!isManual) {
      const normalizedQuestion = normalizeQuestion(questionText);

      const now = Date.now();
      const lastQuestion = lastAcceptedQuestionRef.current;

      if (lastQuestion && 
          lastQuestion.normalized === normalizedQuestion && 
          (now - lastQuestion.timestamp) < 15000) {
        console.log('[DUPLICATE BLOCKED] Same question within 15 seconds. Reusing panel:', lastQuestion.panelId);
        return { panelId: lastQuestion.panelId, success: true };
      }
    }

    // Ignore reading our own generated answers (BUG 1)
    if (isReadingOwnAnswer(questionText, managerRef.current.getActivePanels())) {
      console.log('[SPEECH IGNORED] Ignored final transcript matching own generated answer:', questionText);
      return { panelId: null, success: false };
    }

    // ISSUE 1 FIX: If reading mode is active but the question doesn't overlap with any answer, reset reading mode
    if (isReadingAnswerRef.current && !isManual) {
      if (!isReadingOwnAnswer(questionText, managerRef.current.getActivePanels())) {
        console.log('[READING MODE RESET] Question does not overlap with displayed answer. Resetting reading mode.');
        setIsReadingAnswerSynced(false);
      } else {
        console.log('[SPEECH BLOCKED] Pause question detection: Reading mode is active.');
        return { panelId: null, success: false };
      }
    }

    try {
      const session = activeSessionRef.current;

      // Only ONE active question should exist at any time (BUG 4)
      const isPipelineActive = managerRef.current.getActivePanels().some(
        p => p.status === 'evaluating' || p.status === 'generating'
      );
      if (!isManual && !session && isPipelineActive) {
        console.log('[SPEECH BLOCKED] Another panel is already active or processing. Ignoring final transcript.');
        return { panelId: null, success: false };
      }

      if (!isManual && session && session.panelId) {
        session.isFinalTriggered = true;
        console.log('processQuestion intercepted active pre-computation session for panel:', session.panelId);
        
        // If the answer is already prepared, use it instantly!
        if (session.preparedAnswer) {
          managerRef.current.updateAnswer(session.panelId, session.preparedAnswer);
          if (session.source) managerRef.current.setPanelSource(session.panelId, session.source);
          if (session.confidence) managerRef.current.setPanelConfidenceScore(session.panelId, session.confidence);
          if (settings.autoLockAnswers) {
            managerRef.current.lockPanel(session.panelId);
          }
          setIsReadingAnswerSynced(true);
          setActiveAnswerId(session.panelId);

          // BUG 2: Update deduplication guard
          if (!isManual) {
            lastAcceptedQuestionRef.current = {
              normalized: normalizeQuestion(questionText),
              timestamp: Date.now(),
              panelId: session.panelId
            };
          }
          setPanels(managerRef.current.getActivePanels());
          const pId = session.panelId;

          // Print trace for instant pre-computed hit
          printTrace(
            questionText,
            rawSpeechText,
            session.preparedAnswer,
            session.source || 'openai',
            datasetEntries,
            previousQuestions
          );

          activeSessionRef.current = null;
          return { panelId: pId, success: true };
        }
        
        // Otherwise wait for the active session's promise to complete
        console.log('Waiting for active background fetch to complete...');
        const result = await session.promise;
        if (result && result.success) {
          if (settings.autoLockAnswers && result.panelId) {
            managerRef.current.lockPanel(result.panelId);
          }
          setIsReadingAnswerSynced(true);
          setActiveAnswerId(result.panelId);

          // BUG 2: Update deduplication guard
          if (!isManual && result.panelId) {
            lastAcceptedQuestionRef.current = {
              normalized: normalizeQuestion(questionText),
              timestamp: Date.now(),
              panelId: result.panelId
            };
          }
          setPanels(managerRef.current.getActivePanels());

          // Print trace for pre-computation completed during wait
          printTrace(
            questionText,
            rawSpeechText,
            session.preparedAnswer || '',
            session.source || 'openai',
            datasetEntries,
            previousQuestions
          );

          return result;
        }

        // Pre-computation failed or aborted. Fall back to standard inline processing!
        console.log('Pre-computation was aborted or failed. Falling back to inline processQuestionIntoPanel on pre-assigned panel:', session.panelId);
        const fbResult = await processQuestionIntoPanel(
          managerRef.current,
          questionText,
          candidateProfile,
          datasetEntries,
          previousQuestions,
          jobDescription,
          settings,
          session.panelId,
          rawSpeechText
        );
        if (fbResult.success && fbResult.panelId) {
          setIsReadingAnswerSynced(true);
          setActiveAnswerId(fbResult.panelId);

          // BUG 2: Update deduplication guard
          if (!isManual) {
            lastAcceptedQuestionRef.current = {
              normalized: normalizeQuestion(questionText),
              timestamp: Date.now(),
              panelId: fbResult.panelId
            };
          }
        }
        setPanels(managerRef.current.getActivePanels());
        return fbResult;
      }

      // Standard fallback if no background session was active
      const result = await processQuestionIntoPanel(
        managerRef.current,
        questionText,
        candidateProfile,
        datasetEntries,
        previousQuestions,
        jobDescription,
        settings,
        undefined,
        rawSpeechText
      );
      
      if (result.success && result.panelId) {
        setIsReadingAnswerSynced(true);
        setActiveAnswerId(result.panelId);

        // BUG 2: Update deduplication guard
        if (!isManual) {
          lastAcceptedQuestionRef.current = {
            normalized: normalizeQuestion(questionText),
            timestamp: Date.now(),
            panelId: result.panelId
          };
        }
      }
      refreshPanels();
      return result;
    } catch (err) {
      console.error('Error processing question in useInterviewCopilot hook:', err);
      refreshPanels();
      return { panelId: null, success: false };
    }
  }, [refreshPanels]);

  /**
   * Locks a specific panel from being replaced by incoming questions.
   */
  const lockPanel = useCallback((panelId: PanelId) => {
    if (managerRef.current) {
      managerRef.current.lockPanel(panelId);
      refreshPanels();
    }
  }, [refreshPanels]);

  /**
   * Unlocks a panel, rendering it replaceable by newer questions.
   */
  const unlockPanel = useCallback((panelId: PanelId) => {
    if (managerRef.current) {
      managerRef.current.unlockPanel(panelId);
      refreshPanels();
    }
  }, [refreshPanels]);

  /**
   * Resets a panel back to its idle/listening state.
   */
  const clearPanel = useCallback((panelId: PanelId) => {
    if (managerRef.current) {
      managerRef.current.clearPanel(panelId);
      refreshPanels();
    }
  }, [refreshPanels]);

  return {
    panels,
    processQuestion,
    updateStreamingTranscript,
    lockPanel,
    unlockPanel,
    clearPanel,
    isReadingAnswer,
    setIsReadingAnswer: setIsReadingAnswerSynced
  };
}
