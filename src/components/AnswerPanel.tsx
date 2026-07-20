/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect } from 'react';
import { 
  Lock, 
  Unlock, 
  Database, 
  Sparkles, 
  Brain, 
  AlertCircle, 
  Loader2, 
  Trash2, 
  CheckCircle2, 
  HelpCircle 
} from 'lucide-react';

export type PanelId = 'panel-A' | 'panel-B' | 'panel-C';
export type PanelStatus = 'idle' | 'evaluating' | 'generating' | 'resolved' | 'error';

export interface AnswerPanelProps {
  panel: {
    id: PanelId;
    status: PanelStatus;
    pipelineState?: 'listening' | 'transcribing' | 'question_detected' | 'matching_dataset' | 'generating' | 'resolved' | 'error';
    questionText: string;
    answerText: string;
    isLocked?: boolean;
    timestamp?: number;
    source?: 'dataset' | 'openai' | 'gemini';
    similarity?: number;
    confidenceScore?: number;
    cacheStatus?: 'hit' | 'miss' | 'saving' | null;
    streamingState?: 'connecting' | 'generating' | 'streaming' | 'complete' | null;
  };
  onToggleLock?: (id: PanelId) => void;
  onClear?: (id: PanelId) => void;
}

/**
 * AnswerPanel renders a single real-time interview copilot response panel.
 * It provides crisp visualization of the live transcription pipeline stage,
 * exact/fuzzy local match similarity indicators, and fallback LLM sources.
 */
export default function AnswerPanel({ panel, onToggleLock, onClear }: AnswerPanelProps) {
  const { 
    id, 
    status, 
    pipelineState = 'listening', 
    questionText, 
    answerText, 
    isLocked = false, 
    source, 
    similarity, 
    confidenceScore,
    cacheStatus,
    streamingState
  } = panel;

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 15: AnswerPanel rendered. id: ${id}, status: ${status}, pipelineState: ${pipelineState}, answerText length: ${answerText?.length || 0}`);
  });

  // Format panel ID to friendly display title (e.g. 'panel-A' -> 'Panel A')
  const displayTitle = id.replace('panel-', 'Panel ');

  // Define status badge configuration
  const getStatusBadgeConfig = (status: PanelStatus) => {
    switch (status) {
      case 'idle':
        return {
          bg: 'bg-slate-50 border-slate-200 text-slate-500',
          icon: <HelpCircle size={14} className="text-slate-400" />,
          label: 'Idle',
        };
      case 'evaluating':
        return {
          bg: 'bg-amber-50 border-amber-200 text-amber-700 animate-pulse',
          icon: <Loader2 size={14} className="text-amber-500 animate-spin" />,
          label: 'Evaluating',
        };
      case 'generating':
        return {
          bg: 'bg-indigo-50 border-indigo-200 text-indigo-700',
          icon: <Loader2 size={14} className="text-indigo-500 animate-spin" />,
          label: 'Generating',
        };
      case 'resolved':
        return {
          bg: 'bg-emerald-50 border-emerald-200 text-emerald-700',
          icon: <CheckCircle2 size={14} className="text-emerald-500" />,
          label: 'Resolved',
        };
      case 'error':
        return {
          bg: 'bg-rose-50 border-rose-200 text-rose-700',
          icon: <AlertCircle size={14} className="text-rose-500" />,
          label: 'Error',
        };
      default:
        return {
          bg: 'bg-slate-50 border-slate-200 text-slate-500',
          icon: <HelpCircle size={14} className="text-slate-400" />,
          label: status,
        };
    }
  };

  const statusConfig = getStatusBadgeConfig(status);

  // Map pipelineState and status to the exact required status indicators
  const getStatusDisplay = () => {
    if (status === 'idle') {
      return {
        bg: 'bg-slate-50 border-slate-200 text-slate-500',
        icon: <HelpCircle size={14} className="text-slate-400" />,
        label: 'Listening',
      };
    }

    if (status === 'error') {
      return {
        bg: 'bg-rose-50 border-rose-200 text-rose-700',
        icon: <AlertCircle size={14} className="text-rose-500" />,
        label: 'Error',
      };
    }

    switch (pipelineState) {
      case 'listening':
        return {
          bg: 'bg-slate-50 border-slate-200 text-slate-500',
          icon: <HelpCircle size={14} className="text-slate-400" />,
          label: 'Listening',
        };
      case 'question_detected':
        return {
          bg: 'bg-blue-50 border-blue-200 text-blue-700 animate-pulse',
          icon: <Loader2 size={14} className="text-blue-500 animate-spin" />,
          label: 'Detecting Question',
        };
      case 'matching_dataset':
        return {
          bg: 'bg-amber-50 border-amber-200 text-amber-700 animate-pulse',
          icon: <Loader2 size={14} className="text-amber-500 animate-spin" />,
          label: 'Matching Dataset',
        };
      case 'generating':
        return {
          bg: 'bg-indigo-50 border-indigo-200 text-indigo-700 animate-pulse',
          icon: <Loader2 size={14} className="text-indigo-500 animate-spin" />,
          label: 'Preparing AI Answer',
        };
      case 'resolved':
        return {
          bg: 'bg-emerald-50 border-emerald-200 text-emerald-700',
          icon: <CheckCircle2 size={14} className="text-emerald-500" />,
          label: 'Ready',
        };
      default:
        return statusConfig;
    }
  };

  const currentStatusDisplay = getStatusDisplay();

  // Render the corresponding AI source badge
  const renderSourceBadge = () => {
    if (!source || status === 'idle' || status === 'evaluating') return null;

    switch (source) {
      case 'dataset':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 border border-blue-150 text-blue-700">
            <Database size={12} className="text-blue-500" />
            Local Q&A
          </span>
        );
      case 'openai':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-violet-50 border border-violet-150 text-violet-700">
            <Brain size={12} className="text-violet-500" />
            GPT-4o
          </span>
        );
      case 'gemini':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-teal-50 border border-teal-150 text-teal-700">
            <Sparkles size={12} className="text-teal-500" />
            Gemini
          </span>
        );
      default:
        return null;
    }
  };

  // Render similarity indicator if present
  const renderSimilarityBadge = () => {
    if (similarity === undefined || similarity <= 0 || status === 'idle') return null;

    const percentage = Math.round(similarity * 100);
    const isHighMatch = percentage >= 92;
    const colorClass = isHighMatch
      ? 'bg-emerald-50 border-emerald-100 text-emerald-700'
      : 'bg-slate-50 border-slate-100 text-slate-600';

    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${colorClass}`}>
        {percentage}% similarity
      </span>
    );
  };

  // Render confidence indicator if present
  const renderConfidenceBadge = () => {
    if (confidenceScore === undefined || confidenceScore <= 0 || status === 'idle' || status === 'evaluating' || status === 'generating') return null;

    const colorClass = confidenceScore >= 80 
      ? 'bg-emerald-50 border-emerald-100 text-emerald-700'
      : confidenceScore >= 60 
        ? 'bg-amber-50 border-amber-100 text-amber-700'
        : 'bg-rose-50 border-rose-100 text-rose-700';

    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${colorClass}`}>
        Confidence: {confidenceScore}%
      </span>
    );
  };

  // Render cache status indicator
  const renderCacheStatusBadge = () => {
    if (!cacheStatus || status === 'idle' || status === 'evaluating') return null;

    switch (cacheStatus) {
      case 'hit':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 border border-emerald-100 text-emerald-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            🟢 Cache Hit
          </span>
        );
      case 'miss':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 border border-amber-100 text-amber-700">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            🟡 Cache Miss
          </span>
        );
      case 'saving':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 border border-blue-100 text-blue-700">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
            🔵 Saving Response
          </span>
        );
      default:
        return null;
    }
  };

  // Render horizontal AI pipeline state machine stepper
  const renderPipelineStepper = () => {
    const steps = [
      { key: 'listening', label: 'Listening' },
      { key: 'question_detected', label: 'Detecting Question' },
      { key: 'matching_dataset', label: 'Matching Dataset' },
      { key: 'generating', label: 'Preparing AI Answer' },
      { key: 'resolved', label: 'Ready' }
    ];

    const currentIdx = steps.findIndex(s => s.key === pipelineState);
    const activeIdx = currentIdx !== -1 ? currentIdx : (status === 'evaluating' ? 2 : (status === 'generating' ? 3 : (status === 'resolved' ? 4 : 0)));

    return (
      <div className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
          AI Pipeline State Machine
        </span>
        <div className="flex items-center justify-between relative w-full gap-1">
          {steps.map((step, idx) => {
            const isCompleted = idx < activeIdx;
            const isActive = idx === activeIdx;
            return (
              <React.Fragment key={step.key}>
                <div className="flex flex-col items-center flex-1">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold border transition-all duration-300 ${
                    isCompleted 
                      ? 'bg-emerald-500 border-emerald-500 text-white' 
                      : isActive 
                        ? 'bg-indigo-600 border-indigo-600 text-white animate-pulse' 
                        : 'bg-white border-slate-200 text-slate-400'
                  }`}>
                    {isCompleted ? '✓' : idx + 1}
                  </div>
                  <span className={`text-[9px] font-medium mt-1 text-center truncate w-full transition-all duration-300 ${
                    isActive ? 'text-indigo-600 font-bold' : isCompleted ? 'text-emerald-600' : 'text-slate-400'
                  }`}>
                    {step.label}
                  </span>
                </div>
                {idx < steps.length - 1 && (
                  <div className={`h-0.5 flex-1 -mt-4 transition-all duration-300 ${
                    idx < activeIdx ? 'bg-emerald-500' : 'bg-slate-200'
                  }`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div 
      id={`answer-panel-${id}`}
      className={`flex flex-col h-full rounded-2xl border transition-all duration-300 bg-white ${
        status === 'idle' 
          ? 'border-slate-200' 
          : status === 'generating' || status === 'evaluating'
            ? 'border-indigo-300 ring-2 ring-indigo-50 shadow-md'
            : status === 'error'
              ? 'border-rose-300 ring-2 ring-rose-50 shadow-sm'
              : 'border-slate-250 shadow-sm hover:shadow-md'
      }`}
    >
      {/* Header section */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/50 rounded-t-2xl">
        <div className="flex items-center gap-3">
          <h3 className="font-semibold text-slate-800 text-base tracking-tight">
            {displayTitle}
          </h3>
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${currentStatusDisplay.bg}`}>
            {currentStatusDisplay.icon}
            {currentStatusDisplay.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Lock/Unlock action button */}
          {onToggleLock && (
            <button
              id={`btn-lock-${id}`}
              onClick={() => onToggleLock(id)}
              disabled={status === 'idle'}
              className={`p-2 rounded-lg border transition-all ${
                status === 'idle'
                  ? 'bg-slate-100 border-transparent text-slate-300 cursor-not-allowed'
                  : isLocked
                    ? 'bg-amber-50 border-amber-200 text-amber-600 hover:bg-amber-100/70'
                    : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700'
              }`}
              title={isLocked ? 'Unlock Panel (Allow Replacement)' : 'Lock Panel (Prevent Replacement)'}
            >
              {isLocked ? <Lock size={15} /> : <Unlock size={15} />}
            </button>
          )}

          {/* Clear action button */}
          {onClear && (
            <button
              id={`btn-clear-${id}`}
              onClick={() => onClear(id)}
              disabled={status === 'idle' || isLocked}
              className={`p-2 rounded-lg border transition-all ${
                status === 'idle' || isLocked
                  ? 'bg-slate-100 border-transparent text-slate-300 cursor-not-allowed'
                  : 'bg-white border-slate-200 text-slate-500 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600'
              }`}
              title="Clear Panel"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 flex flex-col p-5 overflow-y-auto">
        {status === 'idle' ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
            <HelpCircle size={40} className="text-slate-300 mb-3 stroke-1" />
            <p className="text-slate-500 font-medium text-sm">Listening for questions...</p>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              When the interviewer asks a question, this panel will automatically capture the transcript and generate real-time speaking points.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 flex-1">
            {/* Question Text Box */}
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Interviewer Question
              </span>
              <p className="text-sm font-medium text-slate-700 leading-relaxed">
                {questionText || 'Transcribing spoken question...'}
              </p>
            </div>

            {/* Answer Text Box */}
            <div className="flex-1 flex flex-col min-h-[160px]">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Suggested Speaking Points
              </span>

              {status === 'evaluating' || (status === 'generating' && !answerText) ? (
                <div className="flex-1 flex flex-col justify-center items-center py-4 min-h-[160px]">
                  <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-100 px-4 py-2.5 rounded-full text-indigo-700 text-sm font-medium animate-pulse shadow-sm mb-4">
                    <Loader2 size={16} className="animate-spin text-indigo-500" />
                    <span>
                      {status === 'evaluating' 
                        ? 'Analyzing transcript intent...' 
                        : streamingState === 'connecting'
                          ? 'Connecting to AI...'
                          : streamingState === 'generating'
                            ? 'Generating response...'
                            : 'Synthesizing real-time talking points...'}
                    </span>
                  </div>
                  {renderPipelineStepper()}
                </div>
              ) : status === 'error' ? (
                <div className="flex-1 bg-rose-50/50 border border-rose-100 rounded-xl p-4 flex gap-3 min-h-[160px]">
                  <AlertCircle size={18} className="text-rose-500 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-semibold text-rose-800 text-sm">Synthesis Failed</h4>
                    <p className="text-xs text-rose-600 mt-1 leading-relaxed">
                      {answerText || 'An error occurred during real-time answer synthesis. Please check your network connection or try clearing this panel.'}
                    </p>
                  </div>
                </div>
              ) : (
                <div 
                  ref={scrollRef}
                  className="flex-1 prose prose-slate max-w-none text-slate-700 text-sm leading-relaxed bg-slate-50/30 border border-slate-100/50 rounded-xl p-4 overflow-y-auto min-h-[160px] relative"
                >
                  {/* Streaming State Banner */}
                  {status === 'generating' && (
                    <div className="flex items-center gap-1.5 mb-2 text-[10px] font-bold text-indigo-600 uppercase tracking-wider">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-ping" />
                      {streamingState === 'streaming' ? 'Streaming Live...' : 'Connecting...'}
                    </div>
                  )}

                  <div className="markdown-body">
                    {renderMarkdown(answerText)}
                    
                    {/* Blinking Typing Cursor */}
                    {status === 'generating' && (
                      <span className="inline-block w-2.5 h-4 ml-1 bg-indigo-600 animate-pulse rounded" />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer / Metadata area */}
      {status !== 'idle' && (source || similarity !== undefined || confidenceScore !== undefined || cacheStatus) && (
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/30 rounded-b-2xl flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Pipeline Info:
          </span>
          {renderSourceBadge()}
          {renderSimilarityBadge()}
          {renderConfidenceBadge()}
          {renderCacheStatusBadge()}
        </div>
      )}
    </div>
  );
}

// Custom, lightweight, safe Markdown parser that parses lists, headings, bold text, and inline code block styles.
function renderMarkdown(text: string) {
  if (!text) return null;
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    // 1. Check if it's a heading
    if (line.startsWith('### ')) {
      return (
        <h3 key={lineIdx} className="font-bold text-slate-900 text-sm sm:text-base mt-3 mb-1">
          {renderInlineMarkdown(line.slice(4))}
        </h3>
      );
    }
    if (line.startsWith('## ')) {
      return (
        <h2 key={lineIdx} className="font-bold text-slate-900 text-base sm:text-lg mt-4 mb-2">
          {renderInlineMarkdown(line.slice(3))}
        </h2>
      );
    }
    if (line.startsWith('# ')) {
      return (
        <h1 key={lineIdx} className="font-bold text-slate-900 text-lg sm:text-xl mt-4 mb-2">
          {renderInlineMarkdown(line.slice(2))}
        </h1>
      );
    }

    // 2. Check if it's a bullet point
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      const content = line.trim().startsWith('- ') ? line.trim().slice(2) : line.trim().slice(2);
      return (
        <li key={lineIdx} className="ml-4 list-disc text-slate-700 leading-relaxed mb-1">
          {renderInlineMarkdown(content)}
        </li>
      );
    }

    // 3. Otherwise a normal paragraph
    return (
      <p key={lineIdx} className="text-slate-700 leading-relaxed mb-2 min-h-[1em]">
        {renderInlineMarkdown(line)}
      </p>
    );
  });
}

function renderInlineMarkdown(text: string) {
  // Split by bold (**bold**) and code (`code`) patterns
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="font-bold text-slate-900">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx} className="font-mono bg-slate-100 px-1 py-0.5 rounded text-xs text-rose-600">{part.slice(1, -1)}</code>;
    }
    return part;
  });
}
