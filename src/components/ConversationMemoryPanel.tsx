/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Layers, 
  Network, 
  HelpCircle, 
  CheckCircle2, 
  FileText, 
  Compass, 
  Activity,
  History,
  Trash2,
  GitCommit,
  Link2
} from 'lucide-react';
import { conversationMemory, ConversationTurn, ConversationSummary } from '../lib/conversationMemory';

export function ConversationMemoryPanel() {
  const [turns, setTurns] = useState<ConversationTurn[]>(() => conversationMemory.getTurns());
  const [summary, setSummary] = useState<ConversationSummary>(() => conversationMemory.getSummary());
  const [memoryUsage, setMemoryUsage] = useState<string>(() => conversationMemory.getMemoryUsage());
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    const unsubscribe = conversationMemory.subscribe(() => {
      setTurns([...conversationMemory.getTurns()]);
      setSummary({ ...conversationMemory.getSummary() });
      setMemoryUsage(conversationMemory.getMemoryUsage());
    });
    return unsubscribe;
  }, []);

  const handleClear = () => {
    conversationMemory.clearMemory();
  };

  const currentTopic = turns.length > 0 ? turns[0].extractedTopic : 'None';
  const previousTopic = turns.length > 1 ? turns[1].extractedTopic : 'None';
  const conversationDepth = turns.length;
  const lastResolvedFollowUp = turns.find(t => t.resolvedQuestion);

  return (
    <div id="conversation-memory-panel-container" className="bg-slate-900/60 border border-slate-850 rounded-2xl shadow-xl overflow-hidden mt-6">
      {/* Header section */}
      <div 
        className="px-5 py-4 flex items-center justify-between border-b border-slate-850 bg-slate-950/40 cursor-pointer hover:bg-slate-950/60 transition"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-violet-500/10 text-violet-400">
            <Network size={16} className="animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Multi-Turn Conversation Memory Engine</h3>
            <p className="text-[10px] text-slate-400 font-mono">Real-time context chaining, pronoun resolution &amp; intent graphs</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          {turns.length > 0 && (
            <button 
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-rose-400 transition cursor-pointer"
              title="Clear memory"
            >
              <Trash2 size={13} />
            </button>
          )}
          <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {isOpen ? 'COLLAPSE' : 'EXPAND'}
          </span>
        </div>
      </div>

      {isOpen && (
        <div className="p-5 flex flex-col gap-6">
          {/* Top Level Grid Stats (Requirement 12) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider block">Current Topic</span>
              <span className="text-sm font-bold text-white block mt-1.5 truncate font-mono">
                {currentTopic}
              </span>
              <span className="text-[9px] text-slate-500 block mt-0.5 font-mono">Active Focus</span>
            </div>

            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider block">Previous Topic</span>
              <span className="text-sm font-bold text-slate-300 block mt-1.5 truncate font-mono">
                {previousTopic}
              </span>
              <span className="text-[9px] text-slate-500 block mt-0.5 font-mono">Prior Context</span>
            </div>

            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider block">Conversation Depth</span>
              <div className="flex items-baseline gap-1 mt-1.5 font-mono">
                <span className="text-base font-bold text-violet-400">{conversationDepth}</span>
                <span className="text-[10px] text-slate-500">/ 20 turns</span>
              </div>
              <span className="text-[9px] text-slate-500 block mt-0.5 font-mono">Rolling Cache</span>
            </div>

            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider block">RAM Memory Usage</span>
              <span className="text-sm font-bold text-emerald-400 block mt-1.5 font-mono">
                {memoryUsage}
              </span>
              <span className="text-[9px] text-slate-500 block mt-0.5 font-mono">No GC pressure</span>
            </div>
          </div>

          {/* Active Context Graph & Continuous Summary Section (Requirement 6, 7 & 12) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Active Context Graph */}
            <div className="bg-slate-950/30 border border-slate-850 rounded-xl p-4 flex flex-col gap-3">
              <h4 className="text-[11px] font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                <GitCommit size={13} className="text-violet-400 animate-pulse" />
                Context-aware Intent Graph
              </h4>

              <div className="flex flex-wrap gap-2 py-1">
                {summary.topicsDiscussed.length === 0 ? (
                  <span className="text-[10px] font-mono text-slate-500">No active context nodes mapped yet.</span>
                ) : (
                  summary.topicsDiscussed.map((topic, idx) => (
                    <div key={idx} className="flex items-center gap-1">
                      <span className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-750 text-[10px] font-mono font-bold text-slate-300">
                        {topic}
                      </span>
                      {idx < summary.topicsDiscussed.length - 1 && (
                        <Link2 size={10} className="text-slate-600" />
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="mt-2 pt-2 border-t border-slate-850/60">
                <div className="text-[9px] font-bold font-mono text-slate-400 mb-1.5 uppercase">Covered Skills &amp; Technologies</div>
                <div className="flex flex-wrap gap-1.5">
                  {summary.technologiesMentioned.map((tech, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[9px] font-mono">
                      {tech}
                    </span>
                  ))}
                  {summary.skillsCovered.map((skill, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20 text-[9px] font-mono">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Conversation Summary */}
            <div className="bg-slate-950/30 border border-slate-850 rounded-xl p-4 flex flex-col gap-3">
              <h4 className="text-[11px] font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                <FileText size={13} className="text-indigo-400" />
                Continuously Updated Summary
              </h4>

              <div className="bg-slate-900/40 border border-slate-850 rounded-lg p-3 min-h-[90px] flex flex-col justify-between">
                <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
                  {summary.briefNotes || 'Listening to conversation... Topics, skills, and technologies discussed will appear here as you speak to guide contextual answers.'}
                </p>
                <span className="text-[8px] font-mono font-bold text-slate-500 uppercase mt-2 block text-right">
                  Context injection: Minimal payload mode active
                </span>
              </div>
            </div>
          </div>

          {/* Resolved Follow-up & Pronoun Chaining Visualization (Requirement 3, 4 & 5) */}
          {lastResolvedFollowUp && (
            <div className="bg-slate-950/40 border border-slate-850/80 rounded-xl p-4 flex flex-col gap-2">
              <h4 className="text-[11px] font-bold text-white uppercase tracking-wider font-mono flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-400" />
                Resolved Pronoun or Short Follow-up
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-1">
                <div className="bg-slate-900/50 p-2.5 rounded-lg border border-slate-850">
                  <div className="text-[8px] font-bold font-mono text-slate-500 uppercase">Spoken Follow-up</div>
                  <div className="text-[11px] font-mono text-slate-300 mt-1">"{lastResolvedFollowUp.interviewerQuestion}"</div>
                </div>
                <div className="bg-violet-950/20 p-2.5 rounded-lg border border-violet-900/30">
                  <div className="text-[8px] font-bold font-mono text-violet-400 uppercase">Resolved Context Question</div>
                  <div className="text-[11px] font-mono text-violet-300 mt-1 font-bold">"{lastResolvedFollowUp.resolvedQuestion}"</div>
                </div>
              </div>
            </div>
          )}

          {/* Rolling Memory Timeline */}
          <div>
            <h4 className="text-[11px] font-bold text-white mb-2.5 uppercase tracking-wider font-mono flex items-center gap-1.5">
              <History size={13} className="text-slate-400" />
              Rolling Memory Turns (Latest First)
            </h4>

            {turns.length === 0 ? (
              <div className="text-center py-6 border border-dashed border-slate-800 rounded-xl text-[10px] text-slate-500 font-mono">
                Conversation timeline is empty. Turns are updated automatically.
              </div>
            ) : (
              <div className="flex flex-col gap-3 max-h-[220px] overflow-y-auto pr-2 scrollbar-thin">
                {turns.map((turn, idx) => (
                  <div key={turn.id || idx} className="bg-slate-950/40 border border-slate-850 rounded-xl p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[11px] font-bold text-white truncate max-w-[280px] sm:max-w-[400px]">
                        "{turn.interviewerQuestion}"
                      </span>
                      <span className="px-2 py-0.5 rounded text-[8px] font-mono font-bold uppercase bg-slate-800 text-slate-400">
                        {turn.category}
                      </span>
                    </div>

                    {turn.resolvedQuestion && (
                      <div className="text-[9px] font-mono text-violet-400">
                        Resolved pronoun topic: <span className="text-white font-bold">"{turn.resolvedQuestion}"</span>
                      </div>
                    )}

                    <div className="text-[10px] font-sans text-slate-400 leading-relaxed bg-slate-900/20 p-2 rounded border border-slate-850/40">
                      <strong>Speak Points:</strong> {turn.aiAnswer.slice(0, 150)}...
                    </div>

                    <div className="flex items-center gap-3 text-[8px] font-mono text-slate-500">
                      <span>Topic: <strong>{turn.extractedTopic}</strong></span>
                      {turn.datasetMatch && <span className="text-emerald-400 font-bold">Dataset Matched</span>}
                      <span>{new Date(turn.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
