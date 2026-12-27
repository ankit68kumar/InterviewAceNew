import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff, 
  RefreshCw, 
  AlertCircle, 
  Trash2, 
  Volume2, 
  History, 
  Sparkles,
  CheckCircle,
  Clock,
  Code
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { TranscriptItem } from '../types';
import { InterviewSpeechRecognizer } from '../lib/recognition';
import { OpenAIRealtimeTranscriber } from '../lib/openAIRealtimeTranscriber';
import { appendTranscriptSegment } from '../lib/transcriptUtterance';

interface TranscriptStreamProps {
  /**
   * Callback triggered when a new final transcript item is completed.
   */
  onTranscriptAdded?: (item: TranscriptItem) => void;
  /**
   * Callback triggered during active stream (both interim and final) for low latency pre-computation.
   */
  onTranscriptStreaming?: (text: string, isFinal: boolean) => void;
  /**
   * Callback triggered whenever the full transcript history changes.
   */
  onHistoryChange?: (history: TranscriptItem[]) => void;
  /**
   * Initial transcript history if resuming or loading.
   */
  initialHistory?: TranscriptItem[];
}

type RecognizerStatus = 'idle' | 'listening' | 'error' | 'reconnecting';
type TranscriptionEngine = 'openai-realtime' | 'browser-speech' | 'none';

export interface TranscriptStreamRef {
  startListening: () => void;
  stopListening: () => void;
  isListening: () => boolean;
  clearHistory: () => void;
}

const TranscriptStream = React.forwardRef(function TranscriptStream(
  props: TranscriptStreamProps,
  ref: React.ForwardedRef<TranscriptStreamRef>,
) {
  const {
    onTranscriptAdded,
    onTranscriptStreaming,
    onHistoryChange,
    initialHistory = [],
  } = props;

  const [status, setStatus] = useState<RecognizerStatus>('idle');
  const [isSupported, setIsSupported] = useState(false);
  const [history, setHistory] = useState<TranscriptItem[]>(initialHistory);
  const [interimItem, setInterimItem] = useState<TranscriptItem | null>(null);
  const [selectedLang, setSelectedLang] = useState('en-US');
  const [showDiagnostics, setShowDiagnostics] = useState(true);
  const [activeEngine, setActiveEngine] = useState<TranscriptionEngine>('none');
  const activeEngineRef = useRef<TranscriptionEngine>('none');

  const updateActiveEngine = (engine: TranscriptionEngine) => {
    activeEngineRef.current = engine;
    setActiveEngine(engine);
  };
  
  const openAITranscriberRef = useRef<OpenAIRealtimeTranscriber | null>(null);
  const browserRecognizerRef = useRef<InterviewSpeechRecognizer | null>(null);
  const streamEndRef = useRef<HTMLDivElement>(null);
  const isStartingRef = useRef(false);
  const fallbackAttemptedRef = useRef(false);
  const pendingFinalTranscriptRef = useRef<TranscriptItem | null>(null);
  const utteranceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptSettleDelayMs = 3000;

  const flushPendingTranscript = () => {
    if (utteranceTimeoutRef.current) {
      clearTimeout(utteranceTimeoutRef.current);
      utteranceTimeoutRef.current = null;
    }

    const item = pendingFinalTranscriptRef.current;
    pendingFinalTranscriptRef.current = null;
    if (!item?.text.trim()) return;

    setInterimItem(null);
    onTranscriptStreaming?.(item.text, true);
    onTranscriptAdded?.(item);
  };

  const scheduleTranscriptFlush = () => {
    if (utteranceTimeoutRef.current) {
      clearTimeout(utteranceTimeoutRef.current);
    }
    utteranceTimeoutRef.current = setTimeout(flushPendingTranscript, transcriptSettleDelayMs);
  };

  // Check browser support on mount
  useEffect(() => {
    // Check if either OpenAI WebRTC or Browser Speech is supported
    const openAISupported = OpenAIRealtimeTranscriber.isAvailable();
    const browserSpeechSupported = InterviewSpeechRecognizer.isSupported();
    const anySupported = openAISupported || browserSpeechSupported;
    
    setIsSupported(anySupported);
    
    console.log('[TRANSCRIPTION] Support check - OpenAI:', openAISupported, 'Browser Speech:', browserSpeechSupported);
    
    // Initialize both engines
    openAITranscriberRef.current = new OpenAIRealtimeTranscriber();
    
    if (browserSpeechSupported) {
      const recognizer = new InterviewSpeechRecognizer();
      recognizer.setLanguage(selectedLang);
      browserRecognizerRef.current = recognizer;
    }

    return () => {
      if (utteranceTimeoutRef.current) {
        clearTimeout(utteranceTimeoutRef.current);
      }
      // Cleanup both engines on unmount
      if (openAITranscriberRef.current) {
        openAITranscriberRef.current.abort();
      }
      if (browserRecognizerRef.current) {
        browserRecognizerRef.current.abort();
      }
    };
  }, []);

  // Update dynamic language config
  useEffect(() => {
    if (openAITranscriberRef.current) {
      openAITranscriberRef.current.setLanguage(selectedLang);
    }
    if (browserRecognizerRef.current) {
      browserRecognizerRef.current.setLanguage(selectedLang);
    }
  }, [selectedLang]);

  // Sync initialHistory if it changes from parent
  useEffect(() => {
    if (initialHistory.length > 0 && history.length === 0) {
      setHistory(initialHistory);
    }
  }, [initialHistory]);

  // Notify parent of history changes AFTER the render commits, instead of
  // inside a setState updater. Calling a parent's setState from inside a
  // child's state updater function triggers React's "Cannot update a
  // component while rendering a different component" warning.
  useEffect(() => {
    if (onHistoryChange) {
      onHistoryChange(history);
    }
  }, [history]);

  // Expose methods to parent via ref
  const startListening = async () => {
    // Prevent duplicate start attempts
    if (isStartingRef.current) {
      console.log('[TRANSCRIPTION] Start already in progress, ignoring duplicate request');
      return;
    }
    
    if (status === 'listening' || status === 'reconnecting') {
      console.log('[TRANSCRIPTION] Already listening, ignoring start request');
      return;
    }

    isStartingRef.current = true;
    fallbackAttemptedRef.current = false;

    try {
      setInterimItem(null);

      // Common transcript callback for both engines
      const handleTranscript = (item: TranscriptItem) => {
        if (item.isFinal) {
          setInterimItem(null);
          setHistory((prev) => [...prev, item]);
          const pending = pendingFinalTranscriptRef.current;
          pendingFinalTranscriptRef.current = {
            ...item,
            text: appendTranscriptSegment(pending?.text || '', item.text),
            rawText: appendTranscriptSegment(
              pending?.rawText || pending?.text || '',
              item.rawText || item.text
            )
          };
          scheduleTranscriptFlush();
        } else {
          setInterimItem(item);
          if (onTranscriptStreaming) {
            onTranscriptStreaming(item.text, false);
          }
          if (pendingFinalTranscriptRef.current) {
            scheduleTranscriptFlush();
          }
        }
      };

      const handleStatus = (newStatus: RecognizerStatus) => {
        setStatus(newStatus);
      };

      // Fatal error callback for runtime fallback
      const handleFatalError = () => {
        console.log('[TRANSCRIPTION] Fatal error callback triggered');
        if (fallbackAttemptedRef.current) {
          console.log('[TRANSCRIPTION] Fallback already attempted, not retrying');
          return;
        }
        
        fallbackAttemptedRef.current = true;
        
        // Start Browser Speech fallback
        if (browserRecognizerRef.current && activeEngineRef.current === 'openai-realtime') {
          console.log('[TRANSCRIPTION] Starting Browser Speech fallback after OpenAI failure');
          updateActiveEngine('browser-speech');
          browserRecognizerRef.current.setLanguage(selectedLang);
          browserRecognizerRef.current.start(handleTranscript, handleStatus);
        }
      };

      // Try OpenAI Realtime first
      let openAISuccess = false;
      if (openAITranscriberRef.current && OpenAIRealtimeTranscriber.isAvailable()) {
        try {
          console.log('[TRANSCRIPTION] Attempting OpenAI Realtime transcription...');
          await openAITranscriberRef.current.start(handleTranscript, handleStatus, handleFatalError);
          updateActiveEngine('openai-realtime');
          openAISuccess = true;
          console.log('[TRANSCRIPTION] OpenAI Realtime active');
        } catch (error) {
          console.log('[TRANSCRIPTION] OpenAI initial start failed', error);
          openAISuccess = false;
        }
      } else {
        console.log('[TRANSCRIPTION] OpenAI Realtime not available');
      }

      // Fallback to Browser Speech if OpenAI failed or unavailable
      if (!openAISuccess && browserRecognizerRef.current) {
        console.log('[TRANSCRIPTION] Using Browser Speech fallback');
        updateActiveEngine('browser-speech');
        browserRecognizerRef.current.setLanguage(selectedLang);
        browserRecognizerRef.current.start(handleTranscript, handleStatus);
      }
    } finally {
      isStartingRef.current = false;
    }
  };

  const stopListening = () => {
    flushPendingTranscript();

    // Stop whichever engine is active
    if (activeEngineRef.current === 'openai-realtime' && openAITranscriberRef.current) {
      openAITranscriberRef.current.stop();
    } else if (activeEngineRef.current === 'browser-speech' && browserRecognizerRef.current) {
      browserRecognizerRef.current.stop();
    }
    
    setStatus('idle');
    updateActiveEngine('none');
    fallbackAttemptedRef.current = false;
  };

  React.useImperativeHandle(ref, () => ({
    startListening,
    stopListening,
    isListening: () => status === 'listening' || status === 'reconnecting',
    clearHistory: () => {
      if (utteranceTimeoutRef.current) {
        clearTimeout(utteranceTimeoutRef.current);
        utteranceTimeoutRef.current = null;
      }
      pendingFinalTranscriptRef.current = null;
      setHistory([]);
      setInterimItem(null);
    }
  }));

  // Toggle speech recognition stream
  const handleToggleListening = () => {
    if (status === 'listening' || status === 'reconnecting') {
      stopListening();
    } else {
      startListening();
    }
  };

  // Clear all transcript history
  const handleClearHistory = () => {
    if (window.confirm('Are you sure you want to discard the active transcript stream?')) {
      setHistory([]);
      setInterimItem(null);
    }
  };

  return (
    <div id="transcript-stream-container" className="flex flex-col h-full bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden backdrop-blur-xl">
      
      {/* HEADER WITH STATUS CONTROLS */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/40">
        <div className="flex items-center gap-2.5">
          <div className="relative flex items-center justify-center">
            {status === 'listening' && (
              <span className="absolute inline-flex h-full w-full rounded-full bg-rose-400/30 animate-ping" />
            )}
            <div className={`h-8 w-8 rounded-lg flex items-center justify-center border transition-all duration-300 ${
              status === 'listening' 
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' 
                : status === 'reconnecting'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 animate-pulse'
                : status === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-400'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}>
              {status === 'listening' ? (
                <Mic className="h-4 w-4" />
              ) : (
                <MicOff className="h-4 w-4" />
              )}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-200">Continuous Microphone Input</span>
              {status === 'listening' && (
                <span className="bg-rose-500/10 text-rose-400 text-[9px] font-mono px-1.5 py-0.5 rounded border border-rose-500/20 uppercase tracking-wider animate-pulse">
                  Live Stream
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">
              STATUS: {status.toUpperCase()}
            </p>
          </div>
        </div>

        {/* CONTROLS */}
        <div className="flex items-center gap-2">
          {/* Diagnostics Toggle button */}
          <button
            onClick={() => setShowDiagnostics(prev => !prev)}
            title="Toggle Diagnostics Dashboard"
            className={`p-1.5 rounded-lg border transition ${
              showDiagnostics 
                ? 'bg-violet-500/10 border-violet-500/30 text-violet-400' 
                : 'bg-slate-850 border-slate-800 text-slate-400 hover:text-slate-100'
            }`}
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          {history.length > 0 && (
            <button
              onClick={handleClearHistory}
              title="Clear transcript feed"
              className="p-1.5 rounded-lg bg-slate-850 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-100 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          {isSupported ? (
            <button
              onClick={handleToggleListening}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-200 ${
                status === 'listening' || status === 'reconnecting'
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-900/20'
                  : 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-lg shadow-indigo-900/20'
              }`}
            >
              {status === 'listening' || status === 'reconnecting' ? (
                <>
                  <MicOff className="h-3.5 w-3.5" />
                  <span>Stop Stream</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Start Stream</span>
                </>
              )}
            </button>
          ) : (
            <div className="text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-2.5 py-1 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              <span>Mic Unsupported</span>
            </div>
          )}
        </div>
      </div>

      {/* DIAGNOSTICS CONSOLE PANEL */}
      <AnimatePresence>
        {showDiagnostics && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="px-4 py-3 bg-slate-950/70 border-b border-slate-850 font-mono text-[11px] text-slate-300 overflow-hidden"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 font-bold text-violet-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Developer Speech Diagnostics</span>
              </div>
              <div className="flex items-center gap-3 self-end sm:self-auto">
                {/* Language Selector */}
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 text-[10px]">Lang:</span>
                  <select
                    value={selectedLang}
                    onChange={(e) => setSelectedLang(e.target.value)}
                    className="bg-slate-900 border border-slate-800 rounded px-2 py-0.5 text-[10px] text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
                  >
                    <option value="en-US">English (US)</option>
                    <option value="en-GB">English (UK)</option>
                    <option value="es-ES">Spanish (Spain)</option>
                    <option value="fr-FR">French (France)</option>
                    <option value="de-DE">German (Germany)</option>
                    <option value="ja-JP">Japanese (Japan)</option>
                    <option value="zh-CN">Chinese (China)</option>
                  </select>
                </div>
                <div className="text-slate-500 text-[10px] bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5">
                  Max Alts: <span className="text-violet-400 font-bold">5</span>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2 pt-2 border-t border-slate-900">
              {/* Live Transcript Stream (Corrected & Stabilized) */}
              <div className="bg-slate-900/50 p-2 rounded border border-slate-850/60">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] text-violet-400 font-semibold uppercase">Live Transcript (Stabilized)</span>
                  <span className="bg-emerald-500/10 text-emerald-400 text-[8px] px-1 rounded font-sans uppercase">Active</span>
                </div>
                <p className="text-xs text-slate-200 bg-slate-950/40 p-1.5 rounded min-h-[36px] break-words">
                  {interimItem?.text ? (
                    <span className="text-slate-100 font-semibold">{interimItem.text}</span>
                  ) : (
                    <span className="text-slate-600 italic font-normal">Awaiting speech updates...</span>
                  )}
                </p>
              </div>

              {/* Raw Speech Input (Unstabilized / Uncorrected) */}
              <div className="bg-slate-900/50 p-2 rounded border border-slate-850/60">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] text-slate-500 font-semibold uppercase">Raw Audio Stream (Unstable)</span>
                  <span className="bg-amber-500/10 text-amber-400 text-[8px] px-1 rounded font-sans uppercase">Raw</span>
                </div>
                <p className="text-xs text-slate-400 bg-slate-950/40 p-1.5 rounded min-h-[36px] break-words">
                  {interimItem?.rawText ? (
                    <span>{interimItem.rawText}</span>
                  ) : (
                    <span className="text-slate-600 italic">
                      No raw signal detected...
                    </span>
                  )}
                </p> 
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TRANSCRIPT DISPLAY FLOW AREA */}
      <div className="flex-1 overflow-y-auto p-4 lg:p-5 space-y-4 min-h-[250px] max-h-[500px] bg-slate-950/20">
        
        {/* Empty state when there's no spoken transcript */}
        {history.length === 0 && !interimItem && (
          <div className="h-full flex flex-col items-center justify-center text-center py-8">
            <div className="h-10 w-10 rounded-full bg-slate-850 flex items-center justify-center text-slate-500 border border-slate-800 mb-3">
              <Volume2 className="h-5 w-5" />
            </div>
            <h4 className="text-xs font-semibold text-slate-300">Awaiting Verbal Signals</h4>
            <p className="text-[10px] text-slate-500 max-w-xs mt-1.5 leading-relaxed">
              {isSupported 
                ? "Click 'Start Stream' and begin talking. The system will transcribe speech and stream results in real time." 
                : "Your browser does not support the Web Speech Recognition API. We recommend using Chrome or Safari."}
            </p>
          </div>
        )}

        {/* Transcript History Timeline */}
        <div className="space-y-3 relative">
          {history.length > 0 && (
            <div className="flex items-center gap-1.5 pb-2">
              <span className="text-[10px] font-bold text-slate-400 font-mono uppercase tracking-wider">
                Finalized Transcript History (Locked)
              </span>
            </div>
          )}

          <AnimatePresence initial={false}>
            {history.map((item, index) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="flex items-start gap-3 group"
              >
                {/* Timeline visual marker */}
                <div className="flex flex-col items-center shrink-0 mt-1">
                  <div className="h-6 w-6 rounded-full bg-slate-800 border border-slate-700/60 flex items-center justify-center">
                    <CheckCircle className="h-3 w-3 text-emerald-400" />
                  </div>
                  {index < history.length - 1 && (
                    <div className="w-[1px] h-full bg-slate-800/80 my-1 min-h-[20px]" />
                  )}
                </div>

                {/* Bubble message container */}
                <div className="flex-1 bg-slate-900/45 border border-slate-800/80 rounded-2xl px-4 py-3 relative hover:border-slate-700/60 transition-all duration-200">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-bold text-slate-500 font-mono tracking-wider uppercase">
                      Speaker Segment #{index + 1}
                    </span>
                    <div className="flex items-center gap-1.5 text-[9px] font-mono text-slate-500">
                      <Clock className="h-2.5 w-2.5" />
                      <span>{item.timestamp}</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed font-sans font-medium">
                    {item.text}
                  </p>
                  {item.rawText && item.rawText !== item.text && (
                    <div className="mt-1.5 pt-1.5 border-t border-slate-850/50 text-[10px] text-slate-500 font-mono flex items-center gap-1">
                      <span className="text-[9px] uppercase font-bold text-slate-600">Raw Input:</span>
                      <span className="italic">"{item.rawText}"</span>
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Active Interim Text (Current Unfinished Phrase) */}
          {interimItem && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-start gap-3"
            >
              <div className="flex flex-col items-center shrink-0 mt-1">
                <div className="h-6 w-6 rounded-full bg-slate-900 border border-rose-500/30 flex items-center justify-center animate-pulse">
                  <span className="h-1.5 w-1.5 bg-rose-400 rounded-full animate-ping" />
                </div>
              </div>

              <div className="flex-1 bg-rose-500/[0.02] border border-rose-500/20 border-dashed rounded-2xl px-4 py-3 relative">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-bold text-rose-400/80 font-mono tracking-wider uppercase flex items-center gap-1.5">
                    <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                    <span>Processing Stream...</span>
                  </span>
                  <div className="flex items-center gap-1.5 text-[9px] font-mono text-rose-400/55">
                    <Clock className="h-2.5 w-2.5" />
                    <span>{interimItem.timestamp}</span>
                  </div>
                </div>
                <p className="text-xs text-slate-300 italic leading-relaxed font-sans">
                  {interimItem.text}
                </p>
              </div>
            </motion.div>
          )}
        </div>

        <div ref={streamEndRef} />
      </div>

      {/* METRICS & FOOTER PREVIEW */}
      <div className="px-4 py-2 border-t border-slate-850 bg-slate-950/25 flex items-center justify-between text-[10px] text-slate-500 font-mono">
        <div className="flex items-center gap-2">
          <History className="h-3 w-3" />
          <span>History: {history.length} segments</span>
        </div>
        <span>
          {activeEngine === 'openai-realtime' 
            ? 'Speech-to-Text Powered by OpenAI Realtime (gpt-4o-mini-transcribe)' 
            : activeEngine === 'browser-speech'
            ? 'Speech-to-Text Powered by Web Speech API (Fallback)'
            : 'Speech-to-Text Ready'}
        </span>
      </div>

    </div>
  );
});

TranscriptStream.displayName = 'TranscriptStream';

export default TranscriptStream;