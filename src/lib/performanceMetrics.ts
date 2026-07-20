/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DatasetQAItem } from '../types';

export interface RequestMetrics {
  id: string;
  questionText: string;
  datasetSearchTime: number; // ms
  cacheLookupTime: number; // ms
  aiQueueTime: number; // ms
  networkTime: number; // ms
  firstTokenTime: number; // ms
  streamingTime: number; // ms
  totalResponseTime: number; // ms
  source: 'dataset' | 'cache' | 'openai' | 'gemini' | 'none';
  success: boolean;
  timestamp: number;
}

export interface ProviderHealth {
  provider: 'openai' | 'gemini';
  avgLatency: number; // ms
  failureRate: number; // 0 to 1
  timeoutCount: number;
  streamingSpeed: number; // chars per second
  requestHistory: { success: boolean; latency: number; timestamp: number; isTimeout: boolean; charCount: number; duration: number }[];
}

export interface GlobalStats {
  totalQueries: number;
  totalCacheHits: number;
  totalDatasetHits: number;
  cacheHitRatio: number; // %
  datasetHitRatio: number; // %
  averageLatency: number; // ms
  requestsPerSec: number;
}

type MetricsListener = () => void;

class PerformanceTracker {
  private requestMetrics: RequestMetrics[] = [];
  private listeners: Set<MetricsListener> = new Set();
  
  private providerHealth: Record<'openai' | 'gemini', ProviderHealth> = {
    openai: {
      provider: 'openai',
      avgLatency: 0,
      failureRate: 0,
      timeoutCount: 0,
      streamingSpeed: 0,
      requestHistory: [],
    },
    gemini: {
      provider: 'gemini',
      avgLatency: 0,
      failureRate: 0,
      timeoutCount: 0,
      streamingSpeed: 0,
      requestHistory: [],
    }
  };

  private requestTimestamps: number[] = [];

  constructor() {
    // Periodically clean up old timestamps for requests/sec calculation
    if (typeof window !== 'undefined') {
      setInterval(() => {
        const now = Date.now();
        this.requestTimestamps = this.requestTimestamps.filter(t => now - t < 10000); // 10s window
        this.notify();
      }, 2000);
    }
  }

  public subscribe(listener: MetricsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => {
      try {
        l();
      } catch (e) {
        console.error('Error notifying performance listener:', e);
      }
    });
  }

  public addRequestTimestamp() {
    this.requestTimestamps.push(Date.now());
    this.notify();
  }

  public recordRequestMetrics(metrics: RequestMetrics) {
    this.requestMetrics.unshift(metrics);
    if (this.requestMetrics.length > 50) {
      this.requestMetrics.pop();
    }

    // Update global search counters
    this.addRequestTimestamp();
    this.notify();
  }

  public recordProviderResult(
    provider: 'openai' | 'gemini',
    success: boolean,
    latency: number,
    isTimeout: boolean,
    charCount: number,
    durationMs: number
  ) {
    const health = this.providerHealth[provider];
    
    health.requestHistory.unshift({
      success,
      latency,
      timestamp: Date.now(),
      isTimeout,
      charCount,
      duration: durationMs
    });

    if (health.requestHistory.length > 10) {
      health.requestHistory.pop();
    }

    if (isTimeout) {
      health.timeoutCount += 1;
    }

    // Recompute average latency of last 5 successful requests
    const recentSuccs = health.requestHistory.filter(h => h.success).slice(0, 5);
    if (recentSuccs.length > 0) {
      health.avgLatency = recentSuccs.reduce((acc, h) => acc + h.latency, 0) / recentSuccs.length;
    } else if (!success && latency > 0) {
      health.avgLatency = latency;
    }

    // Recompute failure rate of last 10 requests
    const totalRecent = health.requestHistory.length;
    if (totalRecent > 0) {
      const failures = health.requestHistory.filter(h => !h.success).length;
      health.failureRate = failures / totalRecent;
    }

    // Recompute streaming speed (chars per second)
    const recentStreamed = health.requestHistory.filter(h => h.charCount > 0 && h.duration > 0).slice(0, 5);
    if (recentStreamed.length > 0) {
      const totalChars = recentStreamed.reduce((acc, h) => acc + h.charCount, 0);
      const totalDurSec = recentStreamed.reduce((acc, h) => acc + h.duration, 0) / 1000;
      health.streamingSpeed = totalDurSec > 0 ? totalChars / totalDurSec : 0;
    }

    this.notify();
  }

  public getGlobalStats(): GlobalStats {
    const total = this.requestMetrics.length;
    if (total === 0) {
      return {
        totalQueries: 0,
        totalCacheHits: 0,
        totalDatasetHits: 0,
        cacheHitRatio: 0,
        datasetHitRatio: 0,
        averageLatency: 0,
        requestsPerSec: this.requestTimestamps.length / 10
      };
    }

    const cacheHits = this.requestMetrics.filter(m => m.source === 'cache').length;
    const datasetHits = this.requestMetrics.filter(m => m.source === 'dataset').length;
    const avgLatency = this.requestMetrics.reduce((acc, m) => acc + m.totalResponseTime, 0) / total;

    return {
      totalQueries: total,
      totalCacheHits: cacheHits,
      totalDatasetHits: datasetHits,
      cacheHitRatio: Math.round((cacheHits / total) * 100),
      datasetHitRatio: Math.round((datasetHits / total) * 100),
      averageLatency: Math.round(avgLatency),
      requestsPerSec: Math.round((this.requestTimestamps.length / 10) * 10) / 10
    };
  }

  public getProviderHealth(): Record<'openai' | 'gemini', ProviderHealth> {
    return this.providerHealth;
  }

  public getRequestMetrics(): RequestMetrics[] {
    return this.requestMetrics;
  }

  /**
   * Adaptive Provider Selection (Requirement 10)
   * Decides which provider is currently the healthier one.
   * If both are healthy or un-used, defaults to the user's selected provider.
   */
  public getHealthierProvider(selectedModel: string): 'openai' | 'gemini' {
    const oHealth = this.providerHealth.openai;
    const gHealth = this.providerHealth.gemini;

    // If one provider is experience high failures (> 30% in recent history) or timeouts, prefer the other
    if (oHealth.failureRate > 0.3 && gHealth.failureRate <= 0.3) {
      console.log('OpenAI failure rate is high. Routing to healthier Gemini...', oHealth.failureRate);
      return 'gemini';
    }
    if (gHealth.failureRate > 0.3 && oHealth.failureRate <= 0.3) {
      console.log('Gemini failure rate is high. Routing to healthier OpenAI...', gHealth.failureRate);
      return 'openai';
    }

    // Compare average latencies if we have metrics for both and failure rates are similar
    if (oHealth.avgLatency > 0 && gHealth.avgLatency > 0) {
      if (oHealth.avgLatency > 2000 && gHealth.avgLatency < oHealth.avgLatency - 500) {
        console.log('Gemini is significantly faster than OpenAI. Routing to Gemini.');
        return 'gemini';
      }
      if (gHealth.avgLatency > 2000 && oHealth.avgLatency < gHealth.avgLatency - 500) {
        console.log('OpenAI is significantly faster than Gemini. Routing to OpenAI.');
        return 'openai';
      }
    }

    // Default based on the selectedModel naming
    return selectedModel.startsWith('gpt') ? 'openai' : 'gemini';
  }

  /**
   * Resets all metric history
   */
  public resetMetrics() {
    this.requestMetrics = [];
    this.requestTimestamps = [];
    this.providerHealth.openai = {
      provider: 'openai',
      avgLatency: 0,
      failureRate: 0,
      timeoutCount: 0,
      streamingSpeed: 0,
      requestHistory: [],
    };
    this.providerHealth.gemini = {
      provider: 'gemini',
      avgLatency: 0,
      failureRate: 0,
      timeoutCount: 0,
      streamingSpeed: 0,
      requestHistory: [],
    };
    this.notify();
  }
}

export const performanceTracker = new PerformanceTracker();
