/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CandidateProfile, DatasetQAItem, JobDescription } from '../types';
import { InterviewPanelManager, PanelId } from './panelManager';
import { aiResponseCache } from './responseCache';
import { classifyTranscript } from './questionClassifier';
import { matchQuestionInDataset, classifyIntent, detectTechnologies, getCachedSemanticIndex } from './datasetMatcher';
import { matchIntent } from './intentMatcher';
import { performanceTracker } from './performanceMetrics';
import { conversationMemory, ConversationTurn } from './conversationMemory';

export interface InterviewAnswerResult {
  answer: string | null;
  source: 'dataset' | 'openai' | 'gemini';
  intent: string | null;
  category: string;
  similarity: number;
  confidence?: number;
}

export function printTrace(
  questionText: string,
  rawText: string | undefined,
  finalAnswer: string,
  source: string,
  datasetEntries: DatasetQAItem[],
  previousQuestions: string[]
) {
  // 1. Normalized transcript
  const classification = classifyTranscript(questionText, previousQuestions);
  const normalized = classification.normalizedQuestion;

  // 2. Speech corrections applied
  const originalSpeech = rawText || questionText;
  const corrections = originalSpeech !== questionText ? `${originalSpeech} -> ${questionText}` : 'None';

  // 3. Detected technologies
  const techs = detectTechnologies(questionText);

  // 4. Detected intent
  const intent = classifyIntent(questionText);

  // 5. Dataset lookup result
  let datasetLookupStr = 'Miss';
  try {
    const index = getCachedSemanticIndex(datasetEntries);
    const searchResult = index.search(questionText);
    if (searchResult.bestMatch) {
      datasetLookupStr = `Best Match: "${searchResult.bestMatch.question}" (ID: ${searchResult.bestMatch.id}), Score: ${searchResult.similarity.toFixed(4)}`;
    }
  } catch (e) {}

  // 6. AI stream trigger
  const aiStreamTriggered = source !== 'dataset';

  // 7. Tokens received
  const tokensReceived = aiStreamTriggered ? finalAnswer : 'N/A (Sourced from Local Q&A Dataset)';

  console.log(`
==============================

Question received
"${originalSpeech}"

↓

Normalized transcript
"${normalized}"

↓

Speech corrections applied
"${corrections}"

↓

Detected technologies
[${techs.join(', ')}]

↓

Detected intent
"${intent}"

↓

Dataset lookup result (with score & candidate)
${datasetLookupStr}

↓

AI stream trigger
${aiStreamTriggered ? 'YES' : 'NO'}

↓

Tokens received
${tokensReceived}

↓

Final displayed answer
"${finalAnswer}"

==============================
`);
}

// Memory Optimization: Cache reusable computations (Requirement 7)
let cachedProfileJobContext = '';
let cachedProfileHash = '';
let cachedJobHash = '';

function getProfileJobContext(
  profile: CandidateProfile | null,
  job: JobDescription | null
): string {
  const profileHash = profile ? JSON.stringify(profile) : '';
  const jobHash = job ? JSON.stringify(job) : '';
  const hash = profileHash + '|||' + jobHash;
  
  if (hash === cachedProfileHash + '|||' + cachedJobHash && cachedProfileJobContext) {
    return cachedProfileJobContext;
  }
  
  let context = '';
  if (profile) {
    context += `\nCANDIDATE CONTEXT:
- Name: ${profile.name || 'Candidate'}
- Core Skills: ${(profile.skills || []).join(', ')}
- Years of Experience: ${profile.experienceYears || 'N/A'}
- Education: ${profile.education || 'N/A'}
- Professional Bio: ${profile.bio || ''}
`;

    if (profile.projects && profile.projects.length > 0) {
      context += `\nCANDIDATE'S PROJECTS & METRICS:\n`;
      profile.projects.forEach((proj, idx) => {
        context += `- Project ${idx + 1}: ${proj.name}
  Description: ${proj.description}
  Stack: ${(proj.techStack || []).join(', ')}
  Metrics/Outcomes: ${proj.metricsOrOutcomes || 'N/A'}\n`;
      });
    }
  }

  if (job) {
    context += `\nJOB DESCRIPTION CONTEXT:
- Title: ${job.title || 'N/A'}
- Company: ${job.companyName || 'N/A'}
- Required Skills: ${(job.requiredSkills || []).join(', ')}
- Target Stack: ${(job.targetStack || []).join(', ')}
- Core Description: ${job.descriptionText || 'N/A'}
`;
  }
  
  cachedProfileJobContext = context;
  cachedProfileHash = profileHash;
  cachedJobHash = jobHash;
  return context;
}

/**
 * Builds a highly customized, interview-specific system prompt injecting candidate profile details,
 * job description structured context, conversation history, current category, and intent.
 */
function buildSystemPrompt(
  candidateProfile: CandidateProfile | null,
  jobDescription: JobDescription | null,
  relevantTurns: ConversationTurn[],
  intent: string | null,
  category: string
): string {
  let prompt = `You are an elite, real-time Interview Copilot assisting the candidate in a high-stakes software engineering / professional interview. Your sole objective is to provide the candidate with highly persuasive, extremely concise, and personalized speaking points to respond to the interviewer's question in real time.

CRITICAL DIRECTIVES:
1. First-Person Perspective: Always write in the FIRST-PERSON ('I', 'my', 'we'). The candidate must be able to read your response directly off the screen as if speaking.
2. Short & Scannable: The candidate has less than 10 seconds to digest your guidance. Use bold text for critical phrases, key technologies, and key metrics. Keep response modular.
3. Candidate Profile Injection: Weave the candidate's specific skills, projects, and actual metrics (from their profile) directly into the answer naturally. Do NOT use fake placeholders or generalized talking points. If they have specific outcomes listed, prioritize mentioning them.
4. Job Description Alignment: Tailor the explanation to prioritize skills, tech stacks, or goals from the Job Description.
5. Authentic, Confident, & Professional Tone: Avoid corporate jargon or overly robotic explanations. Sound like an expert engineer explaining concepts clearly and confidently.
6. No Conversational Fluff: Start directly with the answer. Do NOT include greetings (e.g. "Sure! Here is an answer:"), preambles, or conversational transitions.
`;

  // Use memory-optimized profile/job caching
  prompt += getProfileJobContext(candidateProfile, jobDescription);

  if (relevantTurns && relevantTurns.length > 0) {
    prompt += `\nRELEVANT CONVERSATION CONTEXT:
${relevantTurns.map((turn, idx) => `[Previous Turn] Question: "${turn.interviewerQuestion}"\nAnswer given: "${turn.aiAnswer.slice(0, 180)}..."`).join('\n\n')}
Use this context to handle follow-up queries cohesively, ensure continuous flow, and prevent repeating the exact same background explanations.
`;
  }

  prompt += `\nINTERVIEW METADATA:
- Category: ${category.toUpperCase()}
- Detected Intent: ${intent || 'General Question'}`;

  return prompt;
}

/**
 * Helper: Promise with timeout (Requirement 5)
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, defaultValue: T): Promise<T> {
  return new Promise<T>((resolve) => {
    let completed = false;
    const timer = setTimeout(() => {
      if (!completed) {
        completed = true;
        console.warn(`[Timeout] Operation timed out after ${ms}ms. Returning default.`);
        resolve(defaultValue);
      }
    }, ms);
    promise.then(
      res => {
        if (!completed) {
          completed = true;
          clearTimeout(timer);
          resolve(res);
        }
      },
      () => {
        if (!completed) {
          completed = true;
          clearTimeout(timer);
          resolve(defaultValue);
        }
      }
    );
  });
}

// Request Deduplication pending map (Requirement 4)
const pendingRequests = new Map<string, Promise<any>>();

/**
 * Fetch with retry transient failures and exponential backoff (Requirement 11)
 */
export async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 2,
  initialDelay = 300,
  signal?: AbortSignal
): Promise<Response> {
  let attempt = 0;
  while (true) {
    try {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const response = await fetch(url, options);
      if (response.ok) return response;
      
      const isTransient = response.status === 429 || (response.status >= 500 && response.status <= 599);
      if (!isTransient || attempt >= maxRetries) {
        return response;
      }
    } catch (err: any) {
      if (err.name === 'AbortError' || signal?.aborted) {
        throw err; // Never retry cancelled requests
      }
      if (attempt >= maxRetries) {
        throw err;
      }
    }
    
    attempt++;
    const delay = initialDelay * Math.pow(2, attempt);
    console.warn(`[Retry] Attempt ${attempt} failed for ${url}. Retrying in ${delay}ms...`);
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => {
        if (signal) {
          signal.removeEventListener('abort', onAbort);
        }
        resolve();
      }, delay);
      
      const onAbort = () => {
        clearTimeout(t);
        reject(new DOMException('Aborted', 'AbortError'));
      };

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }
}

/**
 * Orchestrates the full process of generating an answer for a spoken interview question:
 * 1. Runs the transcript copilot pipeline (classification, intent matching, and dataset matching).
 * 2. If a local Q&A dataset entry matches with >= 92% similarity, returns the personalized template answer.
 * 3. Otherwise, generates a real-time speech response using server-side routed AI (OpenAI or Gemini).
 * 4. Handles all errors gracefully to prevent crashing real-time components.
 */
export async function generateInterviewAnswer(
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
  panelId?: PanelId,
  panelManager?: InterviewPanelManager
): Promise<InterviewAnswerResult> {
  const threshold = settings.similarityThreshold !== undefined ? settings.similarityThreshold : 0.92;
  const targetModel = settings.aiModel || 'gemini-3.5-flash';
  const startTime = performance.now();

  let datasetSearchTime = 0;
  let cacheLookupTime = 0;

  try {
    // 1. Resolve follow-ups and pronouns dynamically in RAM (<1ms) (Requirement 3, 4 & 5)
    const resolvedQuestion = conversationMemory.resolveFollowUpPronouns(questionText);

    // Classification & Intent Matching using the resolved question
    const classification = classifyTranscript(resolvedQuestion, previousQuestions);
    const category = classification.category;

    const intentEntries = datasetEntries.map(item => ({
      intent: `${item.category}_${item.id}`,
      patterns: [item.question],
      answerTemplate: item.answerTemplate
    }));
    const intentResult = matchIntent(resolvedQuestion, intentEntries, 0.75);
    const intent = intentResult.matched ? intentResult.intent : null;

    // Reject non-questions early
    if (!classification.isQuestion || category === 'greeting' || category === 'filler') {
      return {
        answer: null,
        source: 'openai',
        intent,
        category,
        similarity: 0,
        confidence: 0,
      };
    }

    if (panelId && panelManager) {
      panelManager.setPanelPipelineState(panelId, 'matching_dataset');
    }

    // 2. Parallel Execution: Dataset lookup & Cache lookup with tight timeouts using resolvedQuestion (Requirement 2, 5 & 9)
    const cacheStart = performance.now();
    console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 5 (Cache lookup): Starting cache lookup for "${resolvedQuestion}"`);
    const cachePromise = withTimeout(
      aiResponseCache.lookup(resolvedQuestion),
      10, // < 10 ms timeout (Requirement 5)
      { item: null, similarity: 0 }
    ).then(res => {
      const hit = !!(res && res.item);
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 5 (Cache lookup): Finished in ${Math.round(performance.now() - cacheStart)}ms. Hit? ${hit}`);
      return res;
    });

    const datasetStart = performance.now();
    console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 4 (Dataset lookup): Starting dataset lookup for "${resolvedQuestion}"`);
    const datasetPromise = withTimeout(
      matchQuestionInDataset(resolvedQuestion, candidateProfile, datasetEntries, threshold),
      20, // < 20 ms timeout (Requirement 5)
      { matched: false, similarity: 0, answer: null, bestMatchId: undefined }
    ).then(res => {
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 4 (Dataset lookup): Finished in ${Math.round(performance.now() - datasetStart)}ms. Matched? ${res.matched}, Similarity: ${res.similarity}`);
      return res;
    });

    const [cacheResult, datasetResult] = await Promise.all([
      cachePromise,
      datasetPromise
    ]);

    cacheLookupTime = performance.now() - cacheStart;
    datasetSearchTime = performance.now() - datasetStart;

    const cachedItem = cacheResult?.item || null;
    const cacheSimilarity = cacheResult?.similarity || 0;

    // Retrieve the matched DatasetQAItem
    const matchedItem = datasetResult.matched && datasetResult.bestMatchId
      ? (datasetEntries.find(entry => entry.id === datasetResult.bestMatchId) || null)
      : null;

    // Case A: Dataset Hit (Instant response)
    if (datasetResult.matched && datasetResult.similarity >= threshold && datasetResult.answer) {
      const matchScore = Math.round(datasetResult.similarity * 100);
      if (panelId && panelManager) {
        panelManager.setPanelSource(panelId, 'dataset');
        panelManager.setPanelConfidenceScore(panelId, matchScore);
        panelManager.setPanelPipelineState(panelId, 'resolved');
        panelManager.setPanelStatus(panelId, 'resolved');
      }

      performanceTracker.recordRequestMetrics({
        id: panelId || Math.random().toString(),
        questionText: resolvedQuestion,
        datasetSearchTime,
        cacheLookupTime,
        aiQueueTime: 0,
        networkTime: 0,
        firstTokenTime: 0,
        streamingTime: 0,
        totalResponseTime: performance.now() - startTime,
        source: 'dataset',
        success: true,
        timestamp: Date.now()
      });

      // Update Conversation Memory asynchronously
      conversationMemory.addTurn(
        questionText,
        resolvedQuestion,
        matchedItem,
        datasetResult.answer,
        intent,
        category
      );

      return {
        answer: datasetResult.answer,
        source: 'dataset',
        intent,
        category,
        similarity: datasetResult.similarity,
        confidence: matchScore,
      };
    }

    // Case B: Cache Hit (Instant response)
    if (cachedItem) {
      const confidence = Math.round(cacheSimilarity * 100);
      if (panelId && panelManager) {
        panelManager.setPanelCacheStatus(panelId, 'hit');
        panelManager.setPanelSource(panelId, cachedItem.provider);
        panelManager.setPanelConfidenceScore(panelId, confidence);
        panelManager.setPanelPipelineState(panelId, 'resolved');
        panelManager.setPanelStatus(panelId, 'resolved');
      }

      performanceTracker.recordRequestMetrics({
        id: panelId || Math.random().toString(),
        questionText: resolvedQuestion,
        datasetSearchTime,
        cacheLookupTime,
        aiQueueTime: 0,
        networkTime: 0,
        firstTokenTime: 0,
        streamingTime: 0,
        totalResponseTime: performance.now() - startTime,
        source: 'cache',
        success: true,
        timestamp: Date.now()
      });

      // Update Conversation Memory asynchronously
      conversationMemory.addTurn(
        questionText,
        resolvedQuestion,
        matchedItem,
        cachedItem.answer,
        intent,
        category
      );

      return {
        answer: cachedItem.answer,
        source: cachedItem.provider,
        intent,
        category,
        similarity: datasetResult.similarity,
        confidence,
      };
    }

    // Case C: AI Generation Fallback
    if (panelId && panelManager) {
      panelManager.setPanelCacheStatus(panelId, 'miss');
      panelManager.setPanelStatus(panelId, 'generating');
      panelManager.setPanelPipelineState(panelId, 'generating');
    }

    // Retrieve only semantic and relevant previous turns (Requirement 8 & 9)
    const relevantTurns = conversationMemory.getRelevantContext(resolvedQuestion);

    const systemInstruction = buildSystemPrompt(
      candidateProfile,
      jobDescription,
      relevantTurns,
      intent,
      category
    );

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Connection': 'keep-alive', // Connection reuse (Requirement 1)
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
      systemInstruction,
      prompt: `The interviewer just asked: "${resolvedQuestion}"\nProvide my perfect, direct, real-time verbal response.`,
      temperature: 0.4,
      answerLength: settings.answerLength || 'concise'
    };

    if (!panelId || !panelManager) {
      // Non-paneled standard request deduplication check (Requirement 4)
      const dedupeKey = JSON.stringify(requestBody);
      let fetchPromise = pendingRequests.get(dedupeKey);
      
      if (!fetchPromise) {
        const fetchStart = performance.now();
        fetchPromise = fetchWithRetry('/api/ai/generate', {
          method: 'POST',
          headers,
          body: JSON.stringify(requestBody)
        }).then(async (response) => {
          pendingRequests.delete(dedupeKey);
          if (!response.ok) {
            throw new Error(`Server routing failed with status: ${response.status}`);
          }
          const data = await response.json();
          if (!data.success) {
            throw new Error(data.error || 'Failed generating speak points via server route.');
          }
          return { data, fetchStart };
        }).catch((err) => {
          pendingRequests.delete(dedupeKey);
          throw err;
        });
        pendingRequests.set(dedupeKey, fetchPromise);
      } else {
        console.log('[Deduplication] Reusing existing pending non-stream AI request.');
      }

      const { data, fetchStart } = await fetchPromise;
      const generatedSource = targetModel.startsWith('gpt') ? 'openai' : 'gemini';
      
      performanceTracker.recordRequestMetrics({
        id: Math.random().toString(),
        questionText: resolvedQuestion,
        datasetSearchTime,
        cacheLookupTime,
        aiQueueTime: 0,
        networkTime: performance.now() - fetchStart,
        firstTokenTime: 0,
        streamingTime: 0,
        totalResponseTime: performance.now() - startTime,
        source: generatedSource as any,
        success: true,
        timestamp: Date.now()
      });

      // Update Conversation Memory asynchronously
      conversationMemory.addTurn(
        questionText,
        resolvedQuestion,
        matchedItem,
        data.text,
        intent,
        category
      );

      return {
        answer: data.text,
        source: generatedSource as any,
        intent,
        category,
        similarity: datasetResult.similarity,
        confidence: data.confidence || 85,
      };
    }

    // Stream the response directly into the panel!
    const streamResult = await streamAIResponse(
      requestBody,
      headers,
      panelId,
      panelManager,
      undefined,
      { datasetSearchTime, cacheLookupTime, startTime }
    );

    // Save to cache asynchronously so we don't block
    panelManager.setPanelCacheStatus(panelId, 'saving');
    aiResponseCache.save(
      resolvedQuestion,
      intent,
      streamResult.source,
      targetModel,
      streamResult.text
    ).catch(err => {
      console.error('[answerOrchestrator] Cache save error:', err);
    });

    // Update Conversation Memory asynchronously
    conversationMemory.addTurn(
      questionText,
      resolvedQuestion,
      matchedItem,
      streamResult.text,
      intent,
      category
    );

    return {
      answer: streamResult.text,
      source: streamResult.source,
      intent,
      category,
      similarity: datasetResult.similarity,
      confidence: streamResult.confidence,
    };
  } catch (apiError: any) {
    console.error('Server AI generation routed fetch error:', apiError);

    // Surface the real failure reason instead of a generic "network issue" message,
    // since that wording is misleading when the actual cause is a provider rate
    // limit, quota exhaustion, or a missing/invalid API key.
    const errorText: string = apiError?.message || '';
    let errorResponse: string;
    if (/RESOURCE_EXHAUSTED|429|quota/i.test(errorText)) {
      errorResponse = 'The AI provider rate limit or quota was exceeded. Please wait a moment and try again, or check your plan/billing details.';
    } else if (/401|invalid[_ ]?api[_ ]?key|unauthorized/i.test(errorText)) {
      errorResponse = 'The configured API key was rejected by the provider. Please check that your API key is valid in Settings.';
    } else {
      errorResponse = 'I experienced a network issue while synthesizing response. Let me focus on aligning my core skills with the question directly.';
    }
    if (panelId && panelManager) {
      // Write the fallback message into the panel itself (previously only the
      // status flags were updated and answerText was left untouched, so the
      // panel showed only a generic placeholder instead of this message).
      panelManager.streamAnswerChunk(panelId, errorResponse, 'error');
      panelManager.setPanelPipelineState(panelId, 'error');
    }

    return {
      answer: errorResponse,
      source: 'gemini',
      intent: null,
      category: 'technical',
      similarity: 0,
      confidence: 50,
    };
  }
}

/**
 * Robustly streams an AI response chunk-by-chunk using Server-Sent Events,
 * updating the active panel in real time.
 */
export async function streamAIResponse(
  body: any,
  headers: Record<string, string>,
  panelId: PanelId,
  panelManager: InterviewPanelManager,
  signal?: AbortSignal,
  timeMetrics?: { datasetSearchTime: number; cacheLookupTime: number; startTime: number }
): Promise<{ text: string; source: 'openai' | 'gemini'; confidence: number }> {
  panelManager.setPanelStatus(panelId, 'generating');
  panelManager.setPanelPipelineState(panelId, 'generating');
  panelManager.setPanelStreamingState(panelId, 'connecting');

  const streamStart = performance.now();
  let firstTokenTime = 0;
  let networkTime = 0;

  // Provider Selection: adaptive/auto health-based switching must ONLY apply when the
  // user selected "Auto". Any explicit model chosen in the UI (gpt-* or gemini-*) is an
  // intentional user override and must always be honored as-is, never silently replaced.
  const isAutoSelection = !body.model || body.model.toLowerCase() === 'auto';

  let targetProvider: 'openai' | 'gemini';
  if (isAutoSelection) {
    targetProvider = performanceTracker.getHealthierProvider(body.model || 'gemini-3.5-flash');

    // Adaptive override only applies in Auto mode
    if (targetProvider === 'openai' && !(body.model || '').startsWith('gpt')) {
      body.model = 'gpt-4o-mini';
    } else if (targetProvider === 'gemini' && !(body.model || '').startsWith('gemini')) {
      body.model = 'gemini-3.5-flash';
    }
  } else {
    // Explicit user selection: derive the provider from the chosen model, never override body.model
    targetProvider = body.model.startsWith('gpt') ? 'openai' : 'gemini';
  }

  const oHealth = performanceTracker.getProviderHealth().openai;
  const gHealth = performanceTracker.getProviderHealth().gemini;
  const activeHealth = targetProvider === 'openai' ? oHealth : gHealth;

  // Calculate adaptive timeout: avgLatency * 1.5, bounded between 15s and 45s to avoid premature timeouts of LLM generation under normal load
  const adaptiveTimeoutMs = activeHealth.avgLatency > 0 
    ? Math.max(15000, Math.min(45000, activeHealth.avgLatency * 1.5))
    : 25000;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    console.warn(`[Adaptive Timeout] Stream request timed out after ${adaptiveTimeoutMs}ms`);
    console.log("[ABORT #4] adaptive timeout");
    controller.abort();
  }, adaptiveTimeoutMs);

  const onAbort = () => {
    clearTimeout(timeoutId);
    console.log("[ABORT #5] outer signal relay (onAbort forwarding session-level abort into fetch controller)");
    controller.abort();
  };

  if (signal) {
    signal.addEventListener('abort', onAbort);
  }

  const fetchStart = performance.now();
  let response: Response;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined = undefined;

  console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 6: AI request created. Model: ${body.model}, Prompt Length: ${body.prompt.length}`);

  try {
    try {
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 7: Request sent to backend. URL: /api/ai/generate-stream`);
      response = await fetchWithRetry('/api/ai/generate-stream', {
        method: 'POST',
        headers: {
          ...headers,
          'Connection': 'keep-alive'
        },
        body: JSON.stringify(body),
        signal: controller.signal
      }, 2, 300, controller.signal); // Exponential backoff retry (Requirement 11)

      console.log(`[DEBUG LOG][${new Date().toISOString()}] Frontend received response from backend. Status: ${response.status}`);
      networkTime = performance.now() - fetchStart;
    } catch (err: any) {
      // AbortError / user-cancelled requests must NEVER be recorded as a provider failure
      // and must not reduce provider health (Requirement 3 & 4).
      const isAborted = err.name === 'AbortError' || controller.signal.aborted || signal?.aborted;
      if (!isAborted) {
        performanceTracker.recordProviderResult(
          targetProvider,
          false,
          performance.now() - streamStart,
          false,
          0,
          0
        );
      }
      throw err;
    }

    if (!response.ok) {
      performanceTracker.recordProviderResult(
        targetProvider,
        false,
        performance.now() - streamStart,
        false,
        0,
        0
      );
      throw new Error(`Streaming failed with status: ${response.status}`);
    }

    reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Response body is not a readable stream');
    }

    panelManager.setPanelStreamingState(panelId, 'generating');

    const decoder = new TextDecoder();
    let fullAccumulatedText = '';
    let sentenceBuffer = '';
    let hasRenderedFirstSentence = false;
    let source: 'openai' | 'gemini' = targetProvider;
    let confidence = 85;

    let streamBuffer = '';
    const tokenStartTime = performance.now();

    try {
      let chunkCount = 0;
      while (true) {
        if (controller.signal.aborted || signal?.aborted) {
          console.warn(`[DEBUG LOG][${new Date().toISOString()}] Stream aborted prematurely.`);
          break;
        }

        const { done, value } = await reader.read();
        if (done) {
          console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 12: Stream completed at reader level. Read ${chunkCount} chunks.`);
          break;
        }

        chunkCount++;

        if (firstTokenTime === 0) {
          firstTokenTime = performance.now() - tokenStartTime;
        }

        const chunkStr = decoder.decode(value, { stream: true });
        streamBuffer += chunkStr;

        const lines = streamBuffer.split('\n');
        streamBuffer = lines.pop() || '';

        for (const line of lines) {
          const cleanLine = line.trim();
          if (!cleanLine || !cleanLine.startsWith('data: ')) continue;

          // --- INSTRUMENTATION CLIENT BOUNDARY: RECEIVE CHUNK ---
          console.log(`[INSTRUMENTATION] BOUNDARY: Browser receives SSE chunk: "${cleanLine}", length = ${cleanLine.length}`);

          let parsedData;
          try {
            parsedData = JSON.parse(cleanLine.slice(6));
            // --- INSTRUMENTATION CLIENT BOUNDARY: BROWSER PARSER ---
            console.log(`[INSTRUMENTATION] BOUNDARY: Browser parser parsed data: ${JSON.stringify(parsedData)}`);
          } catch (err: any) {
            console.error(`[INSTRUMENTATION] BOUNDARY: Browser parser error: ${err.message}`);
            continue;
          }

          if (parsedData.type === 'metadata') {
            console.log(`[DEBUG LOG][${new Date().toISOString()}] Received metadata chunk from backend. Provider: ${parsedData.provider}`);
            source = parsedData.provider === 'openai' ? 'openai' : 'gemini';
            confidence = parsedData.confidence || 85;
            panelManager.setPanelSource(panelId, source);
            panelManager.setPanelConfidenceScore(panelId, confidence);
          } else if (parsedData.type === 'token') {
            const token = parsedData.text;
            fullAccumulatedText += token;
            
            // --- INSTRUMENTATION CLIENT BOUNDARY: FINAL ANSWER BEFORE RENDERING ---
            console.log(`[INSTRUMENTATION] BOUNDARY: Final answer string before rendering (accumulated): "${fullAccumulatedText}", length = ${fullAccumulatedText.length}`);

            console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 11: Stream chunk received (token: "${token.replace(/\n/g, '\\n')}"). Total accumulated length: ${fullAccumulatedText.length}`);

            // 9. Final text received by the client
            console.log(`[DEBUG LOG] 9. Final text received by the client: "${fullAccumulatedText}"`);

            if (!hasRenderedFirstSentence) {
              sentenceBuffer += token;
              const hasSentenceBoundary = /[.!?](\s+|$)/.test(sentenceBuffer) || sentenceBuffer.length > 70;
              if (hasSentenceBoundary) {
                hasRenderedFirstSentence = true;
                panelManager.setPanelStreamingState(panelId, 'streaming');
                panelManager.streamAnswerChunk(panelId, sentenceBuffer);
              }
            } else {
              panelManager.streamAnswerChunk(panelId, fullAccumulatedText);
            }
          } else if (parsedData.type === 'error') {
            console.error(`[DEBUG LOG][${new Date().toISOString()}] Received error chunk from backend: ${parsedData.error}`);
            throw new Error(parsedData.error || 'Server stream error');
          }
        }
      }

      if (!hasRenderedFirstSentence && sentenceBuffer.trim()) {
        hasRenderedFirstSentence = true;
        panelManager.setPanelStreamingState(panelId, 'streaming');
        panelManager.streamAnswerChunk(panelId, sentenceBuffer);
      } else if (fullAccumulatedText.trim()) {
        panelManager.streamAnswerChunk(panelId, fullAccumulatedText);
      }

      panelManager.setPanelStreamingState(panelId, 'complete');
      console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 13: Response returned to frontend. Total characters: ${fullAccumulatedText.length}`);

      const duration = performance.now() - tokenStartTime;
      const streamLatency = performance.now() - streamStart;

      // Record health metrics
      performanceTracker.recordProviderResult(
        source,
        true,
        streamLatency,
        false,
        fullAccumulatedText.length,
        duration
      );

      // Record performance metrics
      if (timeMetrics) {
        performanceTracker.recordRequestMetrics({
          id: panelId,
          questionText: body.prompt,
          datasetSearchTime: timeMetrics.datasetSearchTime,
          cacheLookupTime: timeMetrics.cacheLookupTime,
          aiQueueTime: 0,
          networkTime,
          firstTokenTime: firstTokenTime || 120, // Real first token time from network stream
          streamingTime: duration,
          totalResponseTime: performance.now() - timeMetrics.startTime,
          source,
          success: true,
          timestamp: Date.now()
        });
      }

      return { text: fullAccumulatedText, source, confidence };
    } catch (err: any) {
      // AbortError / user-cancelled requests must NEVER be recorded as a provider failure
      // and must not reduce provider health (Requirement 3 & 4).
      const isAborted = err.name === 'AbortError' || controller.signal.aborted || signal?.aborted;
      if (!isAborted) {
        performanceTracker.recordProviderResult(
          source,
          false,
          performance.now() - streamStart,
          false,
          0,
          0
        );
      }
      throw err;
    }
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onAbort);
    }
    if (reader) {
      try {
        reader.releaseLock();
      } catch (e) {
        // Safe lock release
      }
    }
  }
}
