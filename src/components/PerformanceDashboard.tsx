/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Activity, 
  Clock, 
  Cpu, 
  Database, 
  Zap, 
  TrendingUp, 
  XCircle, 
  CheckCircle2, 
  Gauge, 
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { performanceTracker, GlobalStats, ProviderHealth, RequestMetrics } from '../lib/performanceMetrics';

export function PerformanceDashboard() {
  const [stats, setStats] = useState<GlobalStats>(() => performanceTracker.getGlobalStats());
  const [providerHealth, setProviderHealth] = useState<Record<'openai' | 'gemini', ProviderHealth>>(() => performanceTracker.getProviderHealth());
  const [recentRequests, setRecentRequests] = useState<RequestMetrics[]>(() => performanceTracker.getRequestMetrics());
  const [isOpen, setIsOpen] = useState(true);

  useEffect(() => {
    // Subscribe to real-time performance tracker updates
    const unsubscribe = performanceTracker.subscribe(() => {
      setStats(performanceTracker.getGlobalStats());
      setProviderHealth({ ...performanceTracker.getProviderHealth() });
      setRecentRequests([...performanceTracker.getRequestMetrics()]);
    });
    return unsubscribe;
  }, []);

  const handleReset = () => {
    performanceTracker.resetMetrics();
  };

  return (
    <div id="performance-dashboard-container" className="bg-slate-900/60 border border-slate-850 rounded-2xl shadow-xl overflow-hidden mt-6">
      {/* Header section */}
      <div 
        className="px-5 py-4 flex items-center justify-between border-b border-slate-850 bg-slate-950/40 cursor-pointer hover:bg-slate-950/60 transition"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
            <Activity size={16} className="animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Real-Time Performance Engine</h3>
            <p className="text-[10px] text-slate-400 font-mono">Production-grade network request optimization metrics</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={(e) => {
              e.stopPropagation();
              handleReset();
            }}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            title="Reset metrics cache"
          >
            <RefreshCw size={13} />
          </button>
          <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {isOpen ? 'COLLAPSE' : 'EXPAND'}
          </span>
        </div>
      </div>

      {isOpen && (
        <div className="p-5 flex flex-col gap-6">
          {/* Top Level Grid Stats (Requirement 9) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5 flex flex-col justify-between">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider">Avg Latency</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-lg font-bold text-white font-mono">
                  {stats.averageLatency > 0 ? `${stats.averageLatency}` : '--'}
                </span>
                <span className="text-[10px] font-medium text-slate-400 font-mono">ms</span>
              </div>
              <div className="text-[9px] text-indigo-400 font-medium flex items-center gap-1 mt-1">
                <Clock size={10} />
                <span>Target: &lt;300ms</span>
              </div>
            </div>

            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5 flex flex-col justify-between">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider">Cache Hit Ratio</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-lg font-bold text-emerald-400 font-mono">{stats.cacheHitRatio}%</span>
              </div>
              <div className="text-[9px] text-slate-400 font-mono mt-1">
                Hits: {stats.totalCacheHits} / Queries: {stats.totalQueries}
              </div>
            </div>

            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5 flex flex-col justify-between">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider">Dataset Hit Ratio</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-lg font-bold text-violet-400 font-mono">{stats.datasetHitRatio}%</span>
              </div>
              <div className="text-[9px] text-slate-400 font-mono mt-1">
                Matches: {stats.totalDatasetHits}
              </div>
            </div>

            <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-3.5 flex flex-col justify-between">
              <span className="text-[10px] font-bold font-mono text-slate-400 uppercase tracking-wider">Throughput</span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-lg font-bold text-blue-400 font-mono">{stats.requestsPerSec}</span>
                <span className="text-[10px] font-medium text-slate-400 font-mono">req/s</span>
              </div>
              <div className="text-[9px] text-slate-400 font-mono mt-1">
                10-second rolling average
              </div>
            </div>
          </div>

          {/* Provider Health Grid (Requirement 10) */}
          <div>
            <h4 className="text-xs font-bold text-white mb-3 uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Cpu size={12} className="text-slate-400" />
              Provider Health &amp; Automatic Failover routing
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* OpenAI Card */}
              <div className="bg-slate-950/30 border border-slate-850 rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">OpenAI Endpoint</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold font-mono uppercase ${
                    providerHealth.openai.failureRate > 0.3 
                      ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' 
                      : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  }`}>
                    {providerHealth.openai.failureRate > 0.3 ? 'Degraded' : 'Healthy'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center py-1">
                  <div className="bg-slate-900/60 p-2 rounded-lg">
                    <div className="text-[9px] font-bold text-slate-400 font-mono">LATENCY</div>
                    <div className="text-xs font-bold text-white font-mono mt-0.5">
                      {providerHealth.openai.avgLatency > 0 ? `${Math.round(providerHealth.openai.avgLatency)}ms` : '--'}
                    </div>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded-lg">
                    <div className="text-[9px] font-bold text-slate-400 font-mono">FAIL RATE</div>
                    <div className="text-xs font-bold text-white font-mono mt-0.5">
                      {Math.round(providerHealth.openai.failureRate * 100)}%
                    </div>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded-lg">
                    <div className="text-[9px] font-bold text-slate-400 font-mono">SPEED</div>
                    <div className="text-xs font-bold text-white font-mono mt-0.5">
                      {providerHealth.openai.streamingSpeed > 0 ? `${Math.round(providerHealth.openai.streamingSpeed)} c/s` : '--'}
                    </div>
                  </div>
                </div>

                {providerHealth.openai.timeoutCount > 0 && (
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-rose-400 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                    <AlertTriangle size={12} />
                    <span>{providerHealth.openai.timeoutCount} request timeouts recorded</span>
                  </div>
                )}
              </div>

              {/* Gemini Card */}
              <div className="bg-slate-950/30 border border-slate-850 rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">Gemini (text-embedding-004 &amp; 3.5-flash)</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold font-mono uppercase ${
                    providerHealth.gemini.failureRate > 0.3 
                      ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' 
                      : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  }`}>
                    {providerHealth.gemini.failureRate > 0.3 ? 'Degraded' : 'Healthy'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center py-1">
                  <div className="bg-slate-900/60 p-2 rounded-lg">
                    <div className="text-[9px] font-bold text-slate-400 font-mono">LATENCY</div>
                    <div className="text-xs font-bold text-white font-mono mt-0.5">
                      {providerHealth.gemini.avgLatency > 0 ? `${Math.round(providerHealth.gemini.avgLatency)}ms` : '--'}
                    </div>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded-lg">
                    <div className="text-[9px] font-bold text-slate-400 font-mono">FAIL RATE</div>
                    <div className="text-xs font-bold text-white font-mono mt-0.5">
                      {Math.round(providerHealth.gemini.failureRate * 100)}%
                    </div>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded-lg">
                    <div className="text-[9px] font-bold text-slate-400 font-mono">SPEED</div>
                    <div className="text-xs font-bold text-white font-mono mt-0.5">
                      {providerHealth.gemini.streamingSpeed > 0 ? `${Math.round(providerHealth.gemini.streamingSpeed)} c/s` : '--'}
                    </div>
                  </div>
                </div>

                {providerHealth.gemini.timeoutCount > 0 && (
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-rose-400 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
                    <AlertTriangle size={12} />
                    <span>{providerHealth.gemini.timeoutCount} request timeouts recorded</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Micro-timing breakdown of recent requests (Requirement 9) */}
          <div>
            <h4 className="text-xs font-bold text-white mb-2.5 uppercase tracking-wider font-mono flex items-center gap-1.5">
              <Gauge size={12} className="text-slate-400" />
              Detailed Request Latency Breakdown (Recent Triggers)
            </h4>

            {recentRequests.length === 0 ? (
              <div className="text-center py-6 border border-dashed border-slate-800 rounded-xl text-xs text-slate-500 font-mono">
                No pipeline request telemetry recorded yet. Speak or simulate a question above.
              </div>
            ) : (
              <div className="flex flex-col gap-3 max-h-[220px] overflow-y-auto pr-2 scrollbar-thin">
                {recentRequests.map((req, idx) => (
                  <div key={req.id || idx} className="bg-slate-950/40 border border-slate-850 rounded-xl p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[11px] font-bold text-white truncate max-w-[280px] sm:max-w-[400px]">
                        "{req.questionText.replace(/The interviewer is currently asking: |The interviewer just asked: /g, '').slice(0, 75)}..."
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[8px] font-mono font-bold uppercase ${
                        req.source === 'dataset' ? 'bg-violet-500/10 text-violet-400' :
                        req.source === 'cache' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-blue-500/10 text-blue-400'
                      }`}>
                        {req.source}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10px] font-mono text-slate-400">
                      <div>
                        Dataset match: <span className="text-white font-bold">{Math.round(req.datasetSearchTime)}ms</span>
                      </div>
                      <div>
                        Cache lookup: <span className="text-white font-bold">{Math.round(req.cacheLookupTime)}ms</span>
                      </div>
                      {req.source !== 'dataset' && req.source !== 'cache' && (
                        <>
                          <div>
                            Network: <span className="text-white font-bold">{Math.round(req.networkTime)}ms</span>
                          </div>
                          <div>
                            First Token: <span className="text-white font-bold">{Math.round(req.firstTokenTime)}ms</span>
                          </div>
                          <div>
                            Stream: <span className="text-white font-bold">{Math.round(req.streamingTime)}ms</span>
                          </div>
                        </>
                      )}
                      <div className="col-span-2 sm:col-span-1 sm:text-right font-bold text-indigo-400">
                        Total: {Math.round(req.totalResponseTime)}ms
                      </div>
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
