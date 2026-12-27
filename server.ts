import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import path from 'path';
import dotenv from 'dotenv';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

dotenv.config();

// In-memory cache for dataset embeddings to optimize performance
const embeddingCache = new Map<string, number[]>();

function cosineSimilarity(vecA: number[], vecB: number[]): number {
  let dotProduct = 0.0;
  let normA = 0.0;
  let normB = 0.0;
  const len = Math.min(vecA.length, vecB.length);
  for (let i = 0; i < len; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

function getOpenAIKey(req: express.Request): string | undefined {
  const headerKey = req.headers['x-openai-api-key'];
  if (headerKey && typeof headerKey === 'string' && headerKey.trim() !== '') {
    return headerKey.trim();
  }
  return process.env.OPENAI_API_KEY;
}

function getGeminiKey(req: express.Request): string | undefined {
  const headerKey = req.headers['x-gemini-api-key'];
  if (headerKey && typeof headerKey === 'string' && headerKey.trim() !== '') {
    return headerKey.trim();
  }
  return process.env.GEMINI_API_KEY;
}

const aiClientsCache = new Map<string, GoogleGenAI>();

function getAIClient(apiKey?: string): GoogleGenAI {
  const finalKey = apiKey || process.env.GEMINI_API_KEY;
  if (!finalKey) {
    throw new Error('GEMINI_API_KEY is not set. Please provide it in Settings or on the server.');
  }
  let client = aiClientsCache.get(finalKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey: finalKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
          'Connection': 'keep-alive',
        },
      },
    });
    aiClientsCache.set(finalKey, client);
  }
  return client;
}

/**
 * Returns true for transient/overloaded provider errors that are safe to retry
 * (e.g. 429 rate limiting, or 5xx such as the classic Gemini 503
 * "This model is currently experiencing high demand" overload response).
 */
function isRetryableGeminiStatus(status: number | undefined): boolean {
  return status === 429 || (status !== undefined && status >= 500 && status <= 599);
}

/**
 * Wraps a Gemini SDK call (generateContent / generateContentStream) with
 * exponential-backoff retries for transient errors. The @google/genai SDK throws
 * an `ApiError` with a numeric `.status` property matching the HTTP status code,
 * so a 503 "high demand" overload can be detected and retried instead of
 * immediately failing the whole request.
 */
async function callGeminiWithRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  initialDelayMs = 500
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      const status = err?.status;
      if (!isRetryableGeminiStatus(status) || attempt >= maxRetries) {
        throw err;
      }
      attempt++;
      const delay = initialDelayMs * Math.pow(2, attempt - 1);
      console.warn(`[Gemini Retry] Attempt ${attempt}/${maxRetries} after transient error (status ${status}). Retrying in ${delay}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // API Endpoint: Unified AI Generation Routing (supports Gemini & OpenAI with JSON structure)
  app.post('/api/ai/generate', async (req, res) => {
    try {
      const { model, systemInstruction, prompt, temperature, answerLength } = req.body;
      const selectedModel = model || 'gemini-3.5-flash';
      
      let finalPrompt = prompt;
      if (answerLength) {
        finalPrompt += `\n\nCRITICAL: The answer must be formatted according to the length setting: "${answerLength}".`;
        if (answerLength === 'concise') {
          finalPrompt += ` Keep it extremely brief: 2-3 short bullet points, less than 50 words.`;
        } else if (answerLength === 'medium') {
          finalPrompt += ` Keep it medium length: 3-4 bullet points, around 100 words.`;
        } else if (answerLength === 'detailed') {
          finalPrompt += ` Provide a comprehensive response: 4-5 rich bullet points, around 200 words, including technical details.`;
        }
      }

      const openaiKey = getOpenAIKey(req);
      const geminiKey = getGeminiKey(req);
      console.log("Gemini Key =", geminiKey?.substring(0,12));
      console.log("Selected Model =", selectedModel); 
      console.log("MODEL RECEIVED =", model);
      console.log("OPENAI KEY =", !!openaiKey);
      console.log("GEMINI KEY =", !!geminiKey);
      if (!openaiKey && !geminiKey) {
        return res.json({
          success: true,
          text: `**API Keys Missing**: No active API keys were detected. Please click the gear icon in the top-right corner to configure your OpenAI or Gemini API Keys. Storing keys securely in your browser's localStorage enables the real-time AI copilot.`,
          confidence: 100,
          provider: 'none'
        });
      }

      let generatedText: string | null = null;
      let confidenceScore: number = 85;
      let usedProvider: 'openai' | 'gemini' | 'none' = 'none';

      // 1. Primary Attempt: OpenAI (Requirement 10)
      if (openaiKey) {
        try {
          const openaiModelName = selectedModel.startsWith('gpt') ? selectedModel : 'gpt-4o-mini';
          const payload = {
            model: openaiModelName,
            messages: [
              { role: 'system', content: systemInstruction + '\n\nIMPORTANT: You MUST return a JSON object with keys "answer" (string) and "confidence" (integer match score between 50 and 100).' },
              { role: 'user', content: finalPrompt }
            ],
            response_format: { type: 'json_object' },
            temperature: temperature !== undefined ? Number(temperature) : 0.4,
          };

          // --- INSTRUMENTATION STAGE START (OpenAI Non-stream) ---
          console.log(`[INSTRUMENTATION] === AI GENERATION STAGE START (OpenAI Non-stream) ===`);
          console.log(`[INSTRUMENTATION] 1. Final prompt sent to the model: ${JSON.stringify(finalPrompt)}`);
          console.log(`[INSTRUMENTATION] 2. System prompt: ${JSON.stringify(systemInstruction)}`);
          console.log(`[INSTRUMENTATION] 3. User prompt: ${JSON.stringify(prompt)}`);
          console.log(`[INSTRUMENTATION] 4. Model name: ${openaiModelName}`);
          console.log(`[INSTRUMENTATION] 5. Provider selected: openai`);
          console.log(`[INSTRUMENTATION] 6. Max tokens: N/A (not set in body)`);
          console.log(`[INSTRUMENTATION] 7. Temperature: ${payload.temperature}`);

          const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${openaiKey}`
            },
            body: JSON.stringify(payload)
          });

          // --- INSTRUMENTATION HTTP STATUS ---
          console.log(`[INSTRUMENTATION] === PROVIDER RESPONSE RECEIVED (OpenAI Non-stream) ===`);
          console.log(`[INSTRUMENTATION] 8. HTTP status: ${response.status}`);

          if (response.ok) {
            const rawJson = await response.text();
            // --- INSTRUMENTATION RAW RESPONSE BEFORE PARSING ---
            console.log(`[INSTRUMENTATION] 9. Raw provider response BEFORE parsing: ${rawJson}`);

            const data = JSON.parse(rawJson);
            // --- INSTRUMENTATION PARSED RESPONSE ---
            console.log(`[INSTRUMENTATION] 10. Parsed provider response: ${JSON.stringify(data)}`);

            console.log(`[INSTRUMENTATION] Exact parser code path used: JSON.parse(data.choices?.[0]?.message?.content || '{}')`);
            const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
            generatedText = parsed.answer || 'Unable to synthesize response.';
            confidenceScore = parsed.confidence || 85;
            usedProvider = 'openai';

            // --- INSTRUMENTATION EXTRACTED ANSWER ---
            console.log(`[INSTRUMENTATION] 11. Extracted answer text: "${generatedText.replace(/\n/g, '\\n')}"`);
            console.log(`[INSTRUMENTATION] 12. Length of extracted answer: ${generatedText.length}`);
            console.log(`[INSTRUMENTATION] 13. Whether the provider actually returned an empty string: ${generatedText === ''}`);
          } else {
            const errText = await response.text();
            console.error(`OpenAI API returned error status: ${response.status}`);
            throw new Error(`OpenAI error: ${errText.substring(0, 200)}`);
          }
        } catch (openaiErr) {
          console.error('OpenAI call failed, checking fallback options:', openaiErr);
        }
      }

      // 2. Secondary Attempt: Gemini Fallback (Requirements 11 & 12)
      if (!generatedText && geminiKey) {
        try {
          const ai = getAIClient(geminiKey);
          const geminiModelName = selectedModel.startsWith('gemini') ? selectedModel : 'gemini-3.5-flash';

          const geminiPayload = {
            model: geminiModelName,
            contents: finalPrompt,
            config: {
              systemInstruction,
              temperature: temperature !== undefined ? Number(temperature) : 0.4,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  answer: { type: Type.STRING },
                  confidence: { type: Type.INTEGER }
                },
                required: ['answer', 'confidence']
              }
            }
          };

          // --- INSTRUMENTATION STAGE START (Gemini Non-stream) ---
          console.log(`[INSTRUMENTATION] === AI GENERATION STAGE START (Gemini Non-stream) ===`);
          console.log(`[INSTRUMENTATION] 1. Final prompt sent to the model: ${JSON.stringify(finalPrompt)}`);
          console.log(`[INSTRUMENTATION] 2. System prompt: ${JSON.stringify(systemInstruction)}`);
          console.log(`[INSTRUMENTATION] 3. User prompt: ${JSON.stringify(prompt)}`);
          console.log(`[INSTRUMENTATION] 4. Model name: ${geminiModelName}`);
          console.log(`[INSTRUMENTATION] 5. Provider selected: gemini`);
          console.log(`[INSTRUMENTATION] 6. Max tokens: N/A (not set in body)`);
          console.log(`[INSTRUMENTATION] 7. Temperature: ${geminiPayload.config.temperature}`);

          const response = await callGeminiWithRetry(() => ai.models.generateContent(geminiPayload));

          // --- INSTRUMENTATION HTTP STATUS ---
          console.log(`[INSTRUMENTATION] === PROVIDER RESPONSE RECEIVED (Gemini Non-stream) ===`);
          console.log(`[INSTRUMENTATION] 8. HTTP status: 200 (SDK Success)`);

          const rawJson = JSON.stringify(response);
          // --- INSTRUMENTATION RAW RESPONSE BEFORE PARSING ---
          console.log(`[INSTRUMENTATION] 9. Raw provider response BEFORE parsing: ${rawJson}`);

          const parsedData = JSON.parse(response.text || '{}');
          // --- INSTRUMENTATION PARSED RESPONSE ---
          console.log(`[INSTRUMENTATION] 10. Parsed provider response: ${JSON.stringify(parsedData)}`);

          console.log(`[INSTRUMENTATION] Exact parser code path used: JSON.parse(response.text || '{}')`);
          generatedText = parsedData.answer || 'Unable to synthesize response.';
          confidenceScore = parsedData.confidence || 85;
          usedProvider = 'gemini';

          // --- INSTRUMENTATION EXTRACTED ANSWER ---
          console.log(`[INSTRUMENTATION] 11. Extracted answer text: "${generatedText.replace(/\n/g, '\\n')}"`);
          console.log(`[INSTRUMENTATION] 12. Length of extracted answer: ${generatedText.length}`);
          console.log(`[INSTRUMENTATION] 13. Whether the provider actually returned an empty string: ${generatedText === ''}`);
        } catch (geminiErr: any) {
          console.error('Gemini fallback call failed:', geminiErr);
        }
      }

      if (generatedText) {
        return res.json({
          success: true,
          text: generatedText,
          confidence: confidenceScore,
          provider: usedProvider
        });
      } else {
        return res.json({
          success: true,
          text: `**Service Unreachable**: Generation failed. The OpenAI service encountered issues and the Gemini fallback was either not configured or failed to respond. Please review your API keys and try again.`,
          confidence: 50,
          provider: 'none'
        });
      }
    } catch (error: any) {
      console.error('Unified AI Generation Router Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'An error occurred during content generation.'
      });
    }
  });

  // API Endpoint: OpenAI Realtime Session Token (for transcription)
  app.post('/api/realtime/session', async (req, res) => {
    try {
      const openaiKey = getOpenAIKey(req);
      
      if (!openaiKey) {
        return res.status(401).json({
          success: false,
          error: 'OpenAI API key is required for Realtime transcription'
        });
      }

      const { model, language } = req.body;
      const transcriptionModel = model || 'gpt-4o-mini-transcribe';
      const lang = language || 'en';

      // Technical vocabulary prompt for accurate transcription
      const technicalVocabularyPrompt = 'Technical vocabulary context (these terms are likely to appear): ' +
        'Docker, Kubernetes, Terraform, Ansible, Jenkins, Git, GitHub, Linux, AWS, Azure, GCP, CI/CD, DevOps, ' +
        'Prometheus, Grafana, Helm, Argo CD, ECS, EC2, Lambda, IAM, VPC, networking, microservices, REST, ' +
        'GraphQL, TypeScript, React, Node.js, Express, MongoDB, PostgreSQL, Redis, Kafka, RabbitMQ';

      // Create ephemeral client secret using the correct OpenAI endpoint
      const response = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openaiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          expires_after: {
            anchor: 'created_at',
            seconds: 600
          },
          session: {
            type: 'transcription',
            audio: {
              input: {
                format: {
                  type: 'audio/pcm',
                  rate: 24000
                },
                noise_reduction: {
                  type: 'far_field'
                },
                transcription: {
                  model: transcriptionModel,
                  language: lang,
                  prompt: technicalVocabularyPrompt
                },
                turn_detection: {
                  type: 'server_vad',
                  threshold: 0.5,
                  prefix_padding_ms: 300,
                  silence_duration_ms: 1500
                }
              }
            }
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('OpenAI Realtime session creation failed:', response.status, errorText);
        return res.status(response.status).json({
          success: false,
          error: `Failed to create Realtime session: ${response.status}`
        });
      }

      const sessionData = await response.json();
      
      // Return ephemeral credentials to the client
      return res.json({
        success: true,
        sessionId: sessionData.session?.id || null,
        ephemeralKey: sessionData.value,
        expiresAt: sessionData.expires_at
      });

    } catch (error: any) {
      console.error('Realtime session endpoint error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to create Realtime session'
      });
    }
  });

  // API Endpoint: Streaming Unified AI Generation Routing (Server-Sent Events)
  app.post('/api/ai/generate-stream', async (req, res) => {
    console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 8: Backend receives request at /api/ai/generate-stream. Body keys: ${Object.keys(req.body || {})}`);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const controller = new AbortController();

// For SSE, monitor the outgoing response—not completion of the POST request body.
res.on('close', () => {
  // writableEnded is true after a normal res.end().
  // Abort only when the browser disconnects before SSE completes.
  if (!res.writableEnded && !controller.signal.aborted) {
    console.log(
      'Client disconnected before SSE completed, aborting provider request.'
    );
    controller.abort();
  }
});

    try {
      const { model, systemInstruction, prompt, temperature, answerLength } = req.body;
      const openaiKey = getOpenAIKey(req);
      const geminiKey = getGeminiKey(req);
      console.log("======================================");
      console.log("MODEL RECEIVED =", model);
      console.log("OPENAI KEY =", !!openaiKey);
      console.log("GEMINI KEY =", !!geminiKey);
      console.log("======================================");
      const selectedModel = model || 'gemini-3.5-flash';
      
      let finalPrompt = prompt;
      if (answerLength) {
        finalPrompt += `\n\nCRITICAL: The answer must be formatted according to the length setting: "${answerLength}".`;
        if (answerLength === 'concise') {
          finalPrompt += ` Keep it extremely brief: 2-3 short bullet points, less than 50 words.`;
        } else if (answerLength === 'medium') {
          finalPrompt += ` Keep it medium length: 3-4 bullet points, around 100 words.`;
        } else if (answerLength === 'detailed') {
          finalPrompt += ` Provide a comprehensive response: 4-5 rich bullet points, around 200 words, including technical details.`;
        }
      }

      console.log(`[DEBUG LOG][${new Date().toISOString()}] Keys available: openaiKey? ${!!openaiKey}, geminiKey? ${!!geminiKey}. Selected model: ${selectedModel}`);

      if (!openaiKey && !geminiKey) {
        console.warn(`[DEBUG LOG][${new Date().toISOString()}] Neither API key was detected on the backend.`);
        res.write(`data: ${JSON.stringify({
          type: 'metadata',
          provider: 'none',
          confidence: 100
        })}\n\n`);
        res.write(`data: ${JSON.stringify({
          type: 'token',
          text: `**API Keys Missing**: No active API keys were detected. Please click the gear icon in the top-right corner to configure your OpenAI or Gemini API Keys. Storing keys securely in your browser's localStorage enables the real-time AI copilot.`
        })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        res.end();
        return;
      }

      // 1. Primary Attempt: OpenAI
      if (openaiKey) {
        try {
          const openaiModelName = selectedModel.startsWith('gpt') ? selectedModel : 'gpt-4o-mini';
          
          const payload = {
            model: openaiModelName,
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: finalPrompt }
            ],
            temperature: temperature !== undefined ? Number(temperature) : 0.4,
            stream: true,
          };

          // --- INSTRUMENTATION STAGE START (OpenAI) ---
          console.log(`[INSTRUMENTATION] === AI GENERATION STAGE START (OpenAI) ===`);
          console.log(`[INSTRUMENTATION] 1. Final prompt sent to the model: ${JSON.stringify(finalPrompt)}`);
          console.log(`[INSTRUMENTATION] 2. System prompt: ${JSON.stringify(systemInstruction)}`);
          console.log(`[INSTRUMENTATION] 3. User prompt: ${JSON.stringify(prompt)}`);
          console.log(`[INSTRUMENTATION] 4. Model name: ${openaiModelName}`);
          console.log(`[INSTRUMENTATION] 5. Provider selected: openai`);
          console.log(`[INSTRUMENTATION] 6. Max tokens: N/A (not set in body)`);
          console.log(`[INSTRUMENTATION] 7. Temperature: ${payload.temperature}`);
          console.log(`[INSTRUMENTATION] Stage 9: Provider request starts (OpenAI).`);

          console.log("OPENAI STEP 1 - About to call OpenAI");
          const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${openaiKey}`
            },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          console.log("OPENAI STEP 2 - OpenAI responded");
          console.log("OPENAI STATUS =", response.status);

          // --- INSTRUMENTATION HTTP STATUS ---
          console.log(`[INSTRUMENTATION] === PROVIDER RESPONSE RECEIVED (OpenAI) ===`);
          console.log(`[INSTRUMENTATION] 8. HTTP status: ${response.status}`);
          console.log(`[INSTRUMENTATION] BOUNDARY: Provider -> Server receives provider response. HTTP Status = ${response.status}`);

          if (response.ok) {
            res.write(`data: ${JSON.stringify({ type: 'metadata', provider: 'openai', confidence: 90 })}\n\n`);
            
            const body = response.body;
            if (body) {
              let buffer = '';
              const processBuffer = (text: string) => {
                buffer += text;
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';
                for (const line of lines) {
                  const cleanLine = line.trim();
                  if (!cleanLine) continue;
                  if (cleanLine === 'data: [DONE]') continue;
                  if (cleanLine.startsWith('data: ')) {
                    const rawJson = cleanLine.slice(6);
                    
                    // --- INSTRUMENTATION RAW RESPONSE BEFORE PARSING ---
                    console.log(`[INSTRUMENTATION] === STREAM CHUNK (OpenAI) ===`);
                    console.log(`[INSTRUMENTATION] 9. Raw provider response BEFORE parsing: ${rawJson}`);
                    console.log(`[INSTRUMENTATION] BOUNDARY: Provider -> Server receives provider response. Raw chunk string length = ${rawJson.length}`);
                    
                    try {
                      const parsed = JSON.parse(rawJson);
                      
                      // --- INSTRUMENTATION PARSED RESPONSE ---
                      console.log(`[INSTRUMENTATION] 10. Parsed provider response: ${JSON.stringify(parsed)}`);
                      
                      // 6. Exact parser code path used
                      console.log(`[INSTRUMENTATION] Exact parser code path used: parsed.choices?.[0]?.delta?.content`);
                      const textToken = parsed.choices?.[0]?.delta?.content || '';
                      
                      // --- INSTRUMENTATION EXTRACTED ANSWER ---
                      console.log(`[INSTRUMENTATION] 11. Extracted answer text: "${textToken.replace(/\n/g, '\\n')}"`);
                      console.log(`[INSTRUMENTATION] 12. Length of extracted answer: ${textToken.length}`);
                      console.log(`[INSTRUMENTATION] 13. Whether the provider actually returned an empty string: ${textToken === ''}`);

                      if (textToken) {
                        const sseMessage = { type: 'token', text: textToken };
                        
                        // --- INSTRUMENTATION SERVER WRITES SSE CHUNK ---
                        const sseString = `data: ${JSON.stringify(sseMessage)}\n\n`;
                        console.log(`[INSTRUMENTATION] BOUNDARY: Server writes SSE chunk. SSE length = ${sseString.length}, Text length = ${textToken.length}`);
                        res.write(sseString);
                      }
                    } catch (e: any) {
                      console.error(`[INSTRUMENTATION] Error parsing raw JSON: ${e.message}`);
                    }
                  }
                }
              };

              const decoder = new TextDecoder();
              let firstChunkLogged = false;
              if (typeof (body as any)[Symbol.asyncIterator] === 'function') {
                for await (const chunk of body as any) {
                  if (controller.signal.aborted) break;
                  if (!firstChunkLogged) {
                    firstChunkLogged = true;
                    console.log("OPENAI STEP 3 - First token received");
                  }
                  const text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true });
                  processBuffer(text);
                }
              } else {
                const reader = (body as any).getReader();
                while (true) {
                  if (controller.signal.aborted) break;
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (!firstChunkLogged) {
                    firstChunkLogged = true;
                    console.log("OPENAI STEP 3 - First token received");
                  }
                  processBuffer(decoder.decode(value, { stream: true }));
                }
              }
              // Flush remaining buffer
              processBuffer('\n');
            }
            console.log(`[DEBUG LOG][${new Date().toISOString()}] OpenAI streaming complete, sending done to frontend.`);
            res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
            res.end();
            console.log("OPENAI EXIT");
            return;
          } else {
            const errText = await response.text();
            console.error(`OpenAI stream returned error status: ${response.status}`, errText);
            throw new Error(`OpenAI stream failed: ${response.status}`);
          }
        }  catch (openaiErr: any) {
  console.log('OPENAI EXIT');
  console.error('OPENAI ERROR =', openaiErr);

  // Real browser disconnect: do not make a useless Gemini fallback request.
  if (controller.signal.aborted) {
    console.log('OpenAI request cancelled because SSE client disconnected.');
    return;
  }

  console.error(
    'OpenAI stream failed, falling back to Gemini...',
    openaiErr
  );
}
      }

      // 2. Secondary Attempt: Gemini Fallback
      if (geminiKey) {
        try {
          const ai = getAIClient(geminiKey);
          const geminiModelName = selectedModel.startsWith('gemini') ? selectedModel : 'gemini-3.5-flash';

          const geminiPayload = {
            model: geminiModelName,
            contents: finalPrompt,
            config: {
              systemInstruction,
              temperature: temperature !== undefined ? Number(temperature) : 0.4,
            }
          };

          // --- INSTRUMENTATION STAGE START (Gemini) ---
          console.log(`[INSTRUMENTATION] === AI GENERATION STAGE START (Gemini) ===`);
          console.log(`[INSTRUMENTATION] 1. Final prompt sent to the model: ${JSON.stringify(finalPrompt)}`);
          console.log(`[INSTRUMENTATION] 2. System prompt: ${JSON.stringify(systemInstruction)}`);
          console.log(`[INSTRUMENTATION] 3. User prompt: ${JSON.stringify(prompt)}`);
          console.log(`[INSTRUMENTATION] 4. Model name: ${geminiModelName}`);
          console.log(`[INSTRUMENTATION] 5. Provider selected: gemini`);
          console.log(`[INSTRUMENTATION] 6. Max tokens: N/A (not set in body)`);
          console.log(`[INSTRUMENTATION] 7. Temperature: ${geminiPayload.config.temperature}`);
          console.log(`[INSTRUMENTATION] Stage 9: Provider request starts (Gemini fallback).`);

          res.write(`data: ${JSON.stringify({ type: 'metadata', provider: 'gemini', confidence: 85 })}\n\n`);

          const responseStream = await callGeminiWithRetry(() => ai.models.generateContentStream(geminiPayload));

          // --- INSTRUMENTATION HTTP STATUS ---
          console.log(`[INSTRUMENTATION] === PROVIDER RESPONSE RECEIVED (Gemini) ===`);
          console.log(`[INSTRUMENTATION] 8. HTTP status: 200 (SDK Success)`);
          console.log(`[INSTRUMENTATION] BOUNDARY: Provider -> Server receives provider response. HTTP Status = 200`);

          for await (const chunk of responseStream) {
            if (controller.signal.aborted) break;

            const rawChunkJson = JSON.stringify(chunk);
            
            // --- INSTRUMENTATION RAW RESPONSE BEFORE PARSING ---
            console.log(`[INSTRUMENTATION] === STREAM CHUNK (Gemini) ===`);
            console.log(`[INSTRUMENTATION] 9. Raw provider response BEFORE parsing: ${rawChunkJson}`);
            console.log(`[INSTRUMENTATION] BOUNDARY: Provider -> Server receives provider response. Raw chunk string length = ${rawChunkJson.length}`);

            try {
              const parsed = JSON.parse(rawChunkJson);
              
              // --- INSTRUMENTATION PARSED RESPONSE ---
              console.log(`[INSTRUMENTATION] 10. Parsed provider response: ${JSON.stringify(parsed)}`);
              
              // 6. Exact parser code path used
              console.log(`[INSTRUMENTATION] Exact parser code path used: chunk.text || chunk.candidates?.[0]?.content?.parts?.[0]?.text`);

              const token = chunk.text || chunk.candidates?.[0]?.content?.parts?.[0]?.text || '';
              
              // --- INSTRUMENTATION EXTRACTED ANSWER ---
              console.log(`[INSTRUMENTATION] 11. Extracted answer text: "${token.replace(/\n/g, '\\n')}"`);
              console.log(`[INSTRUMENTATION] 12. Length of extracted answer: ${token.length}`);
              console.log(`[INSTRUMENTATION] 13. Whether the provider actually returned an empty string: ${token === ''}`);

              if (token) {
                const sseMessage = { type: 'token', text: token };
                
                // --- INSTRUMENTATION SERVER WRITES SSE CHUNK ---
                const sseString = `data: ${JSON.stringify(sseMessage)}\n\n`;
                console.log(`[INSTRUMENTATION] BOUNDARY: Server writes SSE chunk. SSE length = ${sseString.length}, Text length = ${token.length}`);
                res.write(sseString);
              }
            } catch (e: any) {
              console.error(`[INSTRUMENTATION] Error parsing Gemini raw JSON chunk: ${e.message}`);
            }
          }

          console.log(`[DEBUG LOG][${new Date().toISOString()}] Gemini streaming complete, sending done to frontend.`);
          res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
          res.end();
          return;
        } catch (geminiErr: any) {
          console.error('Gemini fallback stream failed:', geminiErr);
          res.write(`data: ${JSON.stringify({ type: 'error', error: geminiErr.message })}\n\n`);
          res.end();
          return;
        }
      }

      res.write(`data: ${JSON.stringify({ type: 'error', error: 'No active API keys configured.' })}\n\n`);
      res.end();
    } catch (err: any) {
      console.error('Streaming endpoint unexpected error:', err);
      try {
        res.write(`data: ${JSON.stringify({ type: 'error', error: err.message })}\n\n`);
        res.end();
      } catch (e) {}
    }
  });

  // Helper function to extract text from file buffer based on MIME type on the server
  async function extractTextFromBase64(base64: string, mimeType: string): Promise<{ text: string; method: string }> {
    const buffer = Buffer.from(base64, 'base64');
    const normalizedMime = (mimeType || '').toLowerCase();

    if (normalizedMime.includes('pdf')) {
      try {
        console.log('Initiating library-based PDF text extraction...');
        const parser = new pdfParse.PDFParse({ data: new Uint8Array(buffer), verbosity: 0 });
        try {
          const result = await parser.getText();
          const text = (result.text || '').trim();
          if (!text) {
            throw new Error('PDF parsing succeeded but returned empty text content.');
          }
          return {
            text,
            method: 'pdf-parse'
          };
        } finally {
          await parser.destroy().catch((err: any) => {
            console.warn('Non-blocking: Failed to destroy PDFParse instance:', err.message);
          });
        }
      } catch (err: any) {
        console.error('PDF parsing library failed:', err);
        throw new Error(`PDF parsing failed: ${err.message}`);
      }
    } else if (
      normalizedMime.includes('word') || 
      normalizedMime.includes('officedocument') || 
      normalizedMime.includes('docx')
    ) {
      try {
        console.log('Initiating Word document text extraction...');
        const result = await mammoth.extractRawText({ buffer });
        const text = (result.value || '').trim();
        if (!text) {
          throw new Error('Word document parsing succeeded but returned empty text content.');
        }
        return {
          text,
          method: 'mammoth'
        };
      } catch (err: any) {
        console.error('Word document parsing failed:', err);
        throw new Error(`Word document parsing failed: ${err.message}`);
      }
    } else {
      // Treat as plain text or decodable TXT
      try {
        console.log('Initiating plain text UTF-8 decoding...');
        const decodedText = buffer.toString('utf8');
        return {
          text: decodedText,
          method: 'utf8-decode'
        };
      } catch (err: any) {
        console.error('Plain text decoding failed:', err);
        throw new Error(`Failed to decode plain text file: ${err.message}`);
      }
    }
  }

  // Handler function to process resume extraction and schema structuring
  async function handleResumeParse(req: any, res: any) {
    console.log('[LOG] POST /api/resume/parse request received');
    
    let openaiResponseLogged = 'N/A';
    let geminiResponseLogged = 'N/A';

    try {
      const { base64, mimeType } = req.body;
      console.log(`[LOG] Mime type received: ${mimeType}`);
      console.log(`[LOG] Base64 content length: ${base64 ? base64.length : 0}`);

      if (!base64) {
        console.warn('[LOG] Validation error: Missing resume base64 content');
        return res.status(200).json({ success: false, error: 'Resume base64 content is required' });
      }

      // Check API Keys
      const openaiKey = getOpenAIKey(req);
      const geminiKey = getGeminiKey(req);

      console.log(`[LOG] OpenAI API Key detected: ${!!openaiKey}`);
      console.log(`[LOG] Gemini API Key detected: ${!!geminiKey}`);

      // 1. Direct text extraction using pdf-parse or mammoth on server
      const { text: extractedText, method } = await extractTextFromBase64(base64, mimeType);
      console.log(`[LOG] Successfully extracted ${extractedText.length} characters using ${method}.`);

      let parsedData: any = null;
      let usedProvider = '';

      // Try OpenAI first if key is present
      if (openaiKey) {
        console.log('[LOG] Attempting candidate profile structuring using OpenAI...');
        try {
          const systemInstruction = `You are an expert ATS (Applicant Tracking System) parser. Analyze the raw text and return a structured candidate profile in JSON format matching the schema exactly.
JSON Schema:
{
  "name": "string",
  "email": "string",
  "phone": "string",
  "experienceYears": 5,
  "skills": ["string"],
  "projects": [
    {
      "name": "string",
      "description": "string",
      "techStack": ["string"],
      "metricsOrOutcomes": "string"
    }
  ],
  "education": "string",
  "bio": "string"
}
Be sure to fill all fields. If any array or field is empty/not found, provide an empty array or an empty string. Return ONLY the raw JSON object matching this schema and nothing else.`;

          const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${openaiKey}`
            },
            body: JSON.stringify({
              model: 'gpt-4o-mini',
              messages: [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: `Raw Extracted Resume Text:\n"""\n${extractedText}\n"""` }
              ],
              response_format: { type: 'json_object' },
              temperature: 0.1,
            })
          });

          const resText = await response.text();
          openaiResponseLogged = `Status: ${response.status}. Response Body: ${resText.substring(0, 1000)}`;

          if (!response.ok) {
            throw new Error(`OpenAI API returned error status: ${response.status}. Response: ${resText}`);
          }

          const data = JSON.parse(resText);
          const rawContent = data.choices?.[0]?.message?.content || '{}';
          parsedData = JSON.parse(rawContent);
          usedProvider = 'openai';
          console.log('[LOG] OpenAI candidate profile structuring succeeded.');
        } catch (openaiErr: any) {
          console.error('[LOG] OpenAI candidate profiling failed:', openaiErr);
          if (openaiErr.stack) {
            console.error('[LOG] OpenAI stack trace:', openaiErr.stack);
          }
          openaiResponseLogged = `Failed. Error: ${openaiErr.message}`;
          
          if (!geminiKey) {
            // Rethrow the error so it is caught by the outer catch and returned to user
            throw openaiErr;
          }
          console.log('[LOG] Falling back to Gemini as OpenAI failed...');
        }
      }

      // Try Gemini if OpenAI didn't complete or wasn't tried, and Gemini key is present
      if (!parsedData && geminiKey) {
        console.log('[LOG] Attempting candidate profile structuring using Gemini...');
        try {
          const ai = getAIClient(geminiKey);

          const textPrompt = `You are an expert ATS (Applicant Tracking System) parser. 
We have extracted the plain text of a candidate's resume on our server using the "${method}" library.
Your objective is to analyze the raw text below and populate a structured candidate profile in JSON format matching the schema perfectly.

Raw Extracted Resume Text:
"""
${extractedText}
"""

Please populate the profile details. Be sure to extract:
- Name
- Email (if found, otherwise empty string)
- Phone (if found, otherwise empty string)
- Skills (array of core technical skills, languages, frameworks)
- Total Years of Experience (estimate as an integer, e.g. 5)
- Projects (array of projects with name, description, techStack, and metricsOrOutcomes)
- Education (Degree, Major, and University)
- Bio (concise professional summary, 2-3 sentences)

Ensure the output adheres strictly to the required JSON schema.`;

          const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash',
            contents: textPrompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  email: { type: Type.STRING },
                  phone: { type: Type.STRING },
                  experienceYears: { type: Type.INTEGER },
                  skills: { type: Type.ARRAY, items: { type: Type.STRING } },
                  projects: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        description: { type: Type.STRING },
                        techStack: { type: Type.ARRAY, items: { type: Type.STRING } },
                        metricsOrOutcomes: { type: Type.STRING }
                      },
                      required: ['name', 'description']
                    }
                  },
                  education: { type: Type.STRING },
                  bio: { type: Type.STRING }
                },
                required: ['name', 'email', 'phone', 'experienceYears', 'skills', 'projects', 'education', 'bio']
              }
            }
          });

          geminiResponseLogged = `Text: ${response.text ? response.text.substring(0, 1000) : 'None'}`;
          
          if (!response.text) {
            throw new Error('Gemini API returned an empty response text.');
          }

          parsedData = JSON.parse(response.text);
          usedProvider = 'gemini';
          console.log('[LOG] Gemini candidate profile structuring succeeded.');
        } catch (geminiErr: any) {
          console.error('[LOG] Gemini candidate profiling failed:', geminiErr);
          if (geminiErr.stack) {
            console.error('[LOG] Gemini stack trace:', geminiErr.stack);
          }
          geminiResponseLogged = `Failed. Error: ${geminiErr.message}`;
          throw geminiErr;
        }
      }

      if (!parsedData) {
        throw new Error('No API Key was configured or both OpenAI and Gemini profiling engines failed.');
      }

      // Inject rawResumeText into the profile so it matches the CandidateProfile TypeScript type
      parsedData.rawResumeText = extractedText;

      console.log(`[LOG] Successfully structured candidate profile JSON for: ${parsedData.name}`);
      console.log(`[LOG] OpenAI Response Log: ${openaiResponseLogged}`);
      console.log(`[LOG] Gemini Response Log: ${geminiResponseLogged}`);

      return res.status(200).json({
        success: true,
        profile: parsedData,
        extractionMethod: method,
        provider: usedProvider
      });

    } catch (error: any) {
      console.error('[LOG] Resume Parse Route Exception caught in outer handler:', error);
      if (error.stack) {
        console.error('[LOG] Stack trace:', error.stack);
      }
      console.log(`[LOG] OpenAI Response Log during exception: ${openaiResponseLogged}`);
      console.log(`[LOG] Gemini Response Log during exception: ${geminiResponseLogged}`);

      return res.status(200).json({
        success: false,
        error: error.message || 'An error occurred during resume parsing.'
      });
    }
  }

  // API Endpoint: Parse resume (legacy name used by frontend)
  app.post('/api/resume/parse', handleResumeParse);

  // API Endpoint: Standardized resume upload route
  app.post('/api/resume/upload', handleResumeParse);

  // API Endpoint: Standardized resume upload route (alternative naming)
  app.post('/api/resume/uploadResume', handleResumeParse);

  // API Endpoint: Semantic similarity dataset matcher (using text-embedding-004 and cosine similarity)
  app.post('/api/dataset/match', async (req, res) => {
    try {
      const { questionText, datasetEntries, similarityThreshold } = req.body;
      if (!questionText) {
        return res.status(400).json({ success: false, error: 'questionText parameter is required' });
      }

      if (!datasetEntries || !Array.isArray(datasetEntries) || datasetEntries.length === 0) {
        return res.json({ matched: false, similarity: 0, bestMatchId: null });
      }

      const geminiKey = getGeminiKey(req);
      if (!geminiKey) {
        console.warn('Gemini API Key is missing. Skipping vector similarity match.');
        return res.json({ matched: false, similarity: 0, bestMatchId: null, error: 'Gemini API Key missing' });
      }
      const ai = getAIClient(geminiKey);

      // 1. Fetch query embedding
      let queryEmbedding: number[] = [];
      try {
        const response = await ai.models.embedContent({
          model: 'gemini-embedding-001',
          contents: questionText,
        });
        const rawResponse = response as any;
        queryEmbedding = rawResponse.embedding?.values || rawResponse.embeddings?.[0]?.values || [];
      } catch (err) {
        console.error('Error generating query embedding:', err);
        return res.json({ matched: false, similarity: 0, bestMatchId: null });
      }

      if (queryEmbedding.length === 0) {
        return res.json({ matched: false, similarity: 0, bestMatchId: null });
      }

      // 2. Fetch or lookup embeddings for all dataset entries in parallel (Requirement 2 & 7)
      const embeddingPromises = datasetEntries.map(async (entry) => {
        let entryEmbedding = embeddingCache.get(entry.question);
        
        if (!entryEmbedding) {
          try {
            const response = await ai.models.embedContent({
              model: 'gemini-embedding-001',
              contents: entry.question,
            });
            const rawResponse = response as any;
            entryEmbedding = rawResponse.embedding?.values || rawResponse.embeddings?.[0]?.values;
            if (entryEmbedding) {
              embeddingCache.set(entry.question, entryEmbedding);
            }
          } catch (err) {
            console.error(`Error embedding dataset question "${entry.question}":`, err);
          }
        }
        return { id: entry.id, embedding: entryEmbedding };
      });

      const resolvedEmbeddings = await Promise.all(embeddingPromises);

      let highestSimilarity = 0;
      let bestMatchId: string | null = null;

      for (const item of resolvedEmbeddings) {
        if (item.embedding) {
          const sim = cosineSimilarity(queryEmbedding, item.embedding);
          if (sim > highestSimilarity) {
            highestSimilarity = sim;
            bestMatchId = item.id;
          }
        }
      }

      const threshold = similarityThreshold !== undefined ? Number(similarityThreshold) : 0.92;
      const matched = highestSimilarity >= threshold;

      res.json({
        success: true,
        matched,
        similarity: highestSimilarity,
        bestMatchId,
      });
    } catch (error: any) {
      console.error('Dataset matching error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'An error occurred during dataset matching.'
      });
    }
  });

  // API Endpoint: Text & Content Generation (Gemini 3.5 Flash)
  app.post('/api/gemini/generate', async (req, res) => {
    try {
      const { contents, systemInstruction, temperature } = req.body;
      const ai = getAIClient();

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents,
        config: {
          systemInstruction,
          temperature: temperature !== undefined ? Number(temperature) : undefined,
        },
      });

      res.json({
        success: true,
        text: response.text,
      });
    } catch (error: any) {
      console.error('Gemini Generate Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'An error occurred during content generation.',
      });
    }
  });

  // API Endpoint: Text-to-Speech (Gemini 3.1 Flash TTS Preview)
  app.post('/api/gemini/tts', async (req, res) => {
    try {
      const { text, voice } = req.body;
      const ai = getAIClient();

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-tts-preview',
        contents: [{ parts: [{ text: `Say clearly: ${text}` }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice || 'Kore' },
            },
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts || [];
      let base64Audio = '';
      for (const part of parts) {
        if (part.inlineData?.data) {
          base64Audio = part.inlineData.data;
          break;
        }
      }

      if (!base64Audio) {
        throw new Error('No audio content returned from model.');
      }

      res.json({
        success: true,
        audio: base64Audio,
      });
    } catch (error: any) {
      console.error('Gemini TTS Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'An error occurred during speech generation.',
      });
    }
  });

  // API Endpoint: Image Generation (Gemini 2.5 Flash Image)
  app.post('/api/gemini/generate-image', async (req, res) => {
    try {
      const { prompt, aspectRatio } = req.body;
      const ai = getAIClient();

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              text: prompt,
            },
          ],
        },
        config: {
          imageConfig: {
            aspectRatio: aspectRatio || '1:1',
          },
        },
      });

      const candidates = response.candidates || [];
      let base64Image = '';
      let textFeedback = '';

      if (candidates.length > 0 && candidates[0].content?.parts) {
        for (const part of candidates[0].content.parts) {
          if (part.inlineData?.data) {
            base64Image = part.inlineData.data;
          } else if (part.text) {
            textFeedback += part.text;
          }
        }
      }

      if (!base64Image) {
        throw new Error(textFeedback || 'No image data returned from model. Make sure you are using a valid API key with Image Generation access.');
      }

      res.json({
        success: true,
        image: `data:image/png;base64,${base64Image}`,
        feedback: textFeedback || undefined,
      });
    } catch (error: any) {
      console.error('Gemini Image Generation Error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'An error occurred during image generation.',
      });
    }
  });

  // Setup Vite dev server in non-production, otherwise serve built dist files
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${port} (${process.env.NODE_ENV || 'development'} mode)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
