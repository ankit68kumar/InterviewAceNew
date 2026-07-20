import { TranscriptItem } from '../types';
import { SpeechStabilizer, correctTranscriptText, CORE_DOMAINS } from './speechStabilizer';

// Declare types for Web Speech API in TypeScript
interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (event: Event) => void;
  onend: (event: Event) => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

export type TranscriptCallback = (item: TranscriptItem) => void;
export type StatusCallback = (status: 'idle' | 'listening' | 'error' | 'reconnecting') => void;

export class InterviewSpeechRecognizer {
  private recognition: SpeechRecognitionInstance | null = null;
  private isListeningActive = false;
  private onTranscriptUpdate: TranscriptCallback | null = null;
  private onStatusChange: StatusCallback | null = null;
  private reconnectTimeoutId: any = null;
  private lang = 'en-US';
  private stabilizer = new SpeechStabilizer();

  constructor() {
    this.initializeEngine();
  }

  /**
   * Set the speech recognition language dynamically
   */
  public setLanguage(lang: string) {
    this.lang = lang;
    if (this.recognition) {
      this.recognition.lang = lang;
    }
  }

  /**
   * Get current language
   */
  public getLanguage(): string {
    return this.lang;
  }

  /**
   * Check if speech recognition is supported in the current browser
   */
  public static isSupported(): boolean {
    return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  private initializeEngine() {
    if (typeof window === 'undefined') return;

    const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      console.warn('Speech Recognition API is not supported by this browser.');
      return;
    }

    try {
      const rec = new SpeechRecognitionClass();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = this.lang;
      rec.maxAlternatives = 5; // Best supported settings for alternatives

      rec.onstart = () => {
        if (this.onStatusChange) {
          this.onStatusChange('listening');
        }
      };

      rec.onend = () => {
        // Automatically restart if continuous listening is desired
        if (this.isListeningActive) {
          if (this.onStatusChange) {
            this.onStatusChange('reconnecting');
          }
          this.reconnectTimeoutId = setTimeout(() => {
            if (this.isListeningActive) {
              try {
                this.recognition?.start();
              } catch (e) {
                console.error('Error restarting speech recognition:', e);
              }
            }
          }, 400);
        } else if (this.onStatusChange) {
          this.onStatusChange('idle');
        }
      };

      rec.onresult = (event: SpeechRecognitionEvent) => {
        let rawInterimTranscript = '';
        let rawFinalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          let chosenTranscript = event.results[i][0].transcript;

          // Check alternatives (up to 5) for exact domain words matches to improve accuracy
          if (event.results[i].length > 1) {
            const CORE_DOMAINS_LOWER = CORE_DOMAINS.map(d => d.toLowerCase().replace(/[^a-z0-9]/g, ''));
            for (let a = 0; a < Math.min(event.results[i].length, 5); a++) {
              const altText = event.results[i][a].transcript.trim();
              const corrected = correctTranscriptText(altText);
              const tokens = corrected.split(/\s+/).filter(t => t);
              
              // Check if any token matches a domain term exactly
              let foundDomain = false;
              for (const token of tokens) {
                const normalizedToken = token.toLowerCase().replace(/[^a-z0-9]/g, '');
                if (CORE_DOMAINS_LOWER.includes(normalizedToken)) {
                  chosenTranscript = altText;
                  foundDomain = true;
                  break;
                }
              }
              if (foundDomain) break;
            }
          }

          if (event.results[i].isFinal) {
            rawFinalTranscript += (rawFinalTranscript ? ' ' : '') + chosenTranscript;
          } else {
            rawInterimTranscript += (rawInterimTranscript ? ' ' : '') + chosenTranscript;
          }
        }

        const isFinalUpdate = !!rawFinalTranscript;
        let processedText = '';

        if (isFinalUpdate) {
          // Final updates reset our interim tracker and return corrected final phrase
          this.stabilizer.reset();
          processedText = correctTranscriptText(rawFinalTranscript);
        } else {
          // Interim updates are stabilized consistently over 2-3 frames
          processedText = this.stabilizer.processInterimUpdate(rawInterimTranscript);
        }

        const activeRawText = rawFinalTranscript || rawInterimTranscript;

        if (processedText.trim() && this.onTranscriptUpdate) {
          this.onTranscriptUpdate({
            id: `speech-${event.resultIndex}-${Date.now()}`,
            text: processedText.trim(),
            rawText: activeRawText.trim(),
            isFinal: isFinalUpdate,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          });
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEvent) => {
        console.error('Speech recognition error:', event.error, event.message);
        
        // Handle case where user blocks or revokes microphone access
        if (event.error === 'not-allowed') {
          this.isListeningActive = false;
        }

        if (this.onStatusChange) {
          this.onStatusChange('error');
        }
      };

      this.recognition = rec;
    } catch (e) {
      console.error('Failed to construct SpeechRecognition engine:', e);
    }
  }

  /**
   * Start listening to the microphone stream
   */
  public start(onTranscript: TranscriptCallback, onStatus: StatusCallback) {
    this.stabilizer.reset();
    if (!this.recognition) {
      this.initializeEngine();
    }

    if (!this.recognition) {
      onStatus('error');
      return;
    }

    this.onTranscriptUpdate = onTranscript;
    this.onStatusChange = onStatus;
    this.isListeningActive = true;

    try {
      this.recognition.start();
    } catch (error: any) {
      console.warn('Speech recognition start requested while already active. Resetting instance.', error);
      try {
        this.recognition.stop();
        this.recognition.start();
      } catch (err) {
        console.error('Failed to hard reset speech recognition:', err);
      }
    }
  }

  /**
   * Stop the microphone streaming, leaving the transcript unchanged
   */
  public stop() {
    this.isListeningActive = false;
    if (this.reconnectTimeoutId) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }
    try {
      this.recognition?.stop();
    } catch (e) {
      console.error('Error stopping speech recognition:', e);
    }
    if (this.onStatusChange) {
      this.onStatusChange('idle');
    }
  }

  /**
   * Terminate active sessions immediately
   */
  public abort() {
    this.isListeningActive = false;
    if (this.reconnectTimeoutId) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }
    try {
      this.recognition?.abort();
    } catch (e) {
      console.error('Error aborting speech recognition:', e);
    }
    if (this.onStatusChange) {
      this.onStatusChange('idle');
    }
  }
}
