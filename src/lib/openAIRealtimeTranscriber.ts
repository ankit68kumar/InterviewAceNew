/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * OpenAI Realtime Transcription Engine
 * 
 * Uses gpt-4o-mini-transcribe with server-side VAD for accurate transcription
 * of technical interview vocabulary.
 */

import { TranscriptItem } from '../types';

export type TranscriptCallback = (item: TranscriptItem) => void;
export type StatusCallback = (status: 'idle' | 'listening' | 'error' | 'reconnecting') => void;
export type FatalErrorCallback = () => void;

interface SessionResponse {
  sessionId: string | null;
  ephemeralKey: string;
  expiresAt?: string;
}

/**
 * OpenAI Realtime Transcriber using gpt-4o-mini-transcribe
 * 
 * Compatible with InterviewSpeechRecognizer lifecycle:
 * - start(onTranscript, onStatus, onFatalError)
 * - stop()
 * - abort()
 * - setLanguage()
 * - getLanguage()
 */
export class OpenAIRealtimeTranscriber {
  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private mediaStream: MediaStream | null = null;
  private onTranscriptUpdate: TranscriptCallback | null = null;
  private onStatusChange: StatusCallback | null = null;
  private onFatalError: FatalErrorCallback | null = null;
  private isActive = false;
  private lang = 'en';
  private sessionId: string | null = null;
  
  // Track processed transcripts to prevent duplicates
  private processedItemIds = new Set<string>();
  
  // Accumulate delta events per item
  private deltaAccumulator = new Map<string, string>();

  constructor() {
    console.log('[TRANSCRIPTION] OpenAI Realtime Transcriber initialized');
  }

  /**
   * Set the transcription language
   */
  public setLanguage(lang: string) {
    // Extract base language code (en-US -> en)
    this.lang = lang.split('-')[0].toLowerCase();
  }

  /**
   * Get current language
   */
  public getLanguage(): string {
    return this.lang;
  }

  /**
   * Check if OpenAI Realtime transcription can be used
   */
  public static isAvailable(): boolean {
    // Check for browser support only - do not request microphone here
    if (typeof window === 'undefined') return false;
    if (!window.RTCPeerConnection) {
      console.warn('[TRANSCRIPTION] RTCPeerConnection not supported');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      console.warn('[TRANSCRIPTION] getUserMedia not supported');
      return false;
    }
    return true;
  }

  /**
   * Start listening to the microphone stream with OpenAI Realtime
   */
  public async start(
    onTranscript: TranscriptCallback,
    onStatus: StatusCallback,
    onFatalError?: FatalErrorCallback
  ): Promise<void> {
    if (this.isActive) {
      console.warn('[TRANSCRIPTION] OpenAI Realtime already active');
      return;
    }

    this.onTranscriptUpdate = onTranscript;
    this.onStatusChange = onStatus;
    this.onFatalError = onFatalError || null;
    this.isActive = true;
    this.processedItemIds.clear();
    this.deltaAccumulator.clear();

    try {
      console.log('[TRANSCRIPTION] OpenAI Realtime active');
      onStatus('listening');

      // Get ephemeral session token from backend
      const sessionData = await this.getSessionToken();
      this.sessionId = sessionData.sessionId;

      // Set up WebRTC connection
      await this.setupWebRTCConnection(sessionData.ephemeralKey);

    } catch (error: any) {
      console.error('[TRANSCRIPTION] OpenAI setup failed', error);
      this.isActive = false;
      this.cleanup();
      onStatus('error');
      throw error; // Let caller handle fallback
    }
  }

  /**
   * Get ephemeral session token from backend
   */
  private async getSessionToken(): Promise<SessionResponse> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };

      // Try to get OpenAI key from localStorage
      try {
        const oKey = localStorage.getItem('OPENAI_API_KEY') || localStorage.getItem('openai_api_key');
        if (oKey) headers['x-openai-api-key'] = oKey;
      } catch (e) {
        console.warn('[TRANSCRIPTION] Could not access localStorage for API key');
      }

      const response = await fetch('/api/realtime/session', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: 'gpt-4o-mini-transcribe',
          language: this.lang
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Session endpoint returned ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      if (!data.ephemeralKey) {
        throw new Error('Invalid session response: missing ephemeralKey');
      }

      return {
        sessionId: data.sessionId || null,
        ephemeralKey: data.ephemeralKey,
        expiresAt: data.expiresAt
      };
    } catch (error) {
      console.error('[TRANSCRIPTION] Failed to get session token:', error);
      throw error;
    }
  }

  /**
   * Set up WebRTC peer connection for audio streaming
   */
  private async setupWebRTCConnection(ephemeralKey: string): Promise<void> {
    // Create peer connection
    this.peerConnection = new RTCPeerConnection();

    // Set up connection state monitoring for fatal errors
    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection?.connectionState;
      console.log('[TRANSCRIPTION] Connection state:', state);
      
      if (state === 'failed' || state === 'closed') {
        console.error('[TRANSCRIPTION] Connection failed or closed unexpectedly');
        this.handleFatalError();
      }
    };

    // Get microphone stream
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: 24000
      }
    });

    // Add audio track to peer connection
    this.mediaStream.getTracks().forEach(track => {
      if (this.peerConnection && this.mediaStream) {
        this.peerConnection.addTrack(track, this.mediaStream);
      }
    });

    // Create data channel for receiving events
    this.dataChannel = this.peerConnection.createDataChannel('oai-events');
    
    // Wait for data channel to open before considering connection ready
    await new Promise<void>((resolve, reject) => {
      if (!this.dataChannel) {
        reject(new Error('Data channel not created'));
        return;
      }

      this.dataChannel.onopen = () => {
        console.log('[TRANSCRIPTION] Data channel opened - connection ready');
        resolve();
      };

      this.dataChannel.onmessage = (event) => {
        this.handleRealtimeEvent(event.data);
      };

      this.dataChannel.onerror = (error) => {
        console.error('[TRANSCRIPTION] Data channel error:', error);
        reject(error);
      };

      this.dataChannel.onclose = () => {
        console.log('[TRANSCRIPTION] Data channel closed unexpectedly');
        if (this.isActive) {
          this.handleFatalError();
        }
      };

      // Create and set local offer
      this.peerConnection!.createOffer()
        .then(offer => this.peerConnection!.setLocalDescription(offer))
        .then(() => {
          // Send offer to OpenAI and get answer
          return fetch('https://api.openai.com/v1/realtime/calls', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${ephemeralKey}`,
              'Content-Type': 'application/sdp'
            },
            body: this.peerConnection!.localDescription!.sdp
          });
        })
        .then(response => {
          if (!response.ok) {
            throw new Error(`Realtime API returned ${response.status}`);
          }
          return response.text();
        })
        .then(answerSdp => {
          return this.peerConnection!.setRemoteDescription({
            type: 'answer',
            sdp: answerSdp
          });
        })
        .then(() => {
          console.log('[TRANSCRIPTION] WebRTC SDP exchange complete');
          // Connection will be fully ready when data channel opens
        })
        .catch(error => {
          reject(error);
        });
    });

    console.log('[TRANSCRIPTION] WebRTC connection fully established');
  }

  /**
   * Handle fatal error by triggering fallback
   */
  private handleFatalError() {
    if (!this.isActive) return; // Already handled
    
    console.log('[TRANSCRIPTION] Fatal error detected, triggering fallback');
    this.isActive = false;
    this.cleanup();
    
    if (this.onStatusChange) {
      this.onStatusChange('error');
    }
    
    if (this.onFatalError) {
      this.onFatalError();
    }
  }

  /**
   * Handle incoming events from OpenAI Realtime API
   */
  private handleRealtimeEvent(data: string) {
    try {
      const event = JSON.parse(data);
      
      // Handle transcription delta events (interim)
      if (event.type === 'conversation.item.input_audio_transcription.delta') {
        const delta = event.delta || '';
        const itemId = event.item_id || '';
        const contentIndex = event.content_index || 0;
        const accumulatorKey = `${itemId}:${contentIndex}`;
        
        if (delta) {
          // Accumulate deltas
          const existing = this.deltaAccumulator.get(accumulatorKey) || '';
          const accumulated = existing + delta;
          this.deltaAccumulator.set(accumulatorKey, accumulated);
          
          // Emit accumulated interim transcript
          if (this.onTranscriptUpdate) {
            const uniqueId = `openai-interim-${accumulatorKey}-${Date.now()}`;
            this.onTranscriptUpdate({
              id: uniqueId,
              text: accumulated,
              rawText: accumulated,
              isFinal: false,
              timestamp: new Date().toLocaleTimeString([], { 
                hour: '2-digit', 
                minute: '2-digit', 
                second: '2-digit' 
              })
            });
          }
        }
      }
      
      // Handle transcription completed events (final)
      if (event.type === 'conversation.item.input_audio_transcription.completed') {
        const transcript = event.transcript || '';
        const itemId = event.item_id || '';
        const contentIndex = event.content_index || 0;
        const accumulatorKey = `${itemId}:${contentIndex}`;
        
        // Create stable ID to prevent duplicates
        const uniqueId = `openai-final-${itemId}-${contentIndex}`;
        
        // Prevent duplicate final events
        if (this.processedItemIds.has(uniqueId)) {
          console.log('[TRANSCRIPTION] Skipping duplicate final event:', uniqueId);
          return;
        }
        
        // Use completed transcript if available, otherwise use accumulated buffer
        let finalText = transcript.trim();
        if (!finalText) {
          finalText = (this.deltaAccumulator.get(accumulatorKey) || '').trim();
        }
        
        // Clean up accumulator for this item
        this.deltaAccumulator.delete(accumulatorKey);
        
        if (finalText && this.onTranscriptUpdate) {
          this.processedItemIds.add(uniqueId);
          
          // Send final transcript - do NOT apply aggressive correction
          // OpenAI Realtime transcription is accurate and should be trusted
          this.onTranscriptUpdate({
            id: uniqueId,
            text: finalText,
            rawText: finalText,
            isFinal: true,
            timestamp: new Date().toLocaleTimeString([], { 
              hour: '2-digit', 
              minute: '2-digit', 
              second: '2-digit' 
            })
          });
          
          console.log('[TRANSCRIPTION] Final transcript:', finalText);
        }
      }
      
      // Handle transcription failure
      if (event.type === 'conversation.item.input_audio_transcription.failed') {
        console.error('[TRANSCRIPTION] Transcription failed:', event);
        this.handleFatalError();
      }
      
      // Handle general errors
      if (event.type === 'error') {
        console.error('[TRANSCRIPTION] OpenAI error event:', event);
        this.handleFatalError();
      }
      
    } catch (error) {
      console.error('[TRANSCRIPTION] Failed to parse event:', error);
    }
  }

  /**
   * Stop the microphone streaming gracefully
   */
  public stop() {
    console.log('[TRANSCRIPTION] Stopping OpenAI Realtime');
    this.isActive = false;
    this.cleanup();
    
    if (this.onStatusChange) {
      this.onStatusChange('idle');
    }
  }

  /**
   * Terminate active sessions immediately
   */
  public abort() {
    console.log('[TRANSCRIPTION] Aborting OpenAI Realtime');
    this.isActive = false;
    this.cleanup();
    
    if (this.onStatusChange) {
      this.onStatusChange('idle');
    }
  }

  /**
   * Clean up all resources
   */
  private cleanup() {
    // Close data channel
    if (this.dataChannel) {
      try {
        this.dataChannel.close();
      } catch (e) {
        console.warn('[TRANSCRIPTION] Error closing data channel:', e);
      }
      this.dataChannel = null;
    }

    // Close peer connection
    if (this.peerConnection) {
      try {
        this.peerConnection.close();
      } catch (e) {
        console.warn('[TRANSCRIPTION] Error closing peer connection:', e);
      }
      this.peerConnection = null;
    }

    // Stop all media stream tracks
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => {
        try {
          track.stop();
        } catch (e) {
          console.warn('[TRANSCRIPTION] Error stopping track:', e);
        }
      });
      this.mediaStream = null;
    }

    this.sessionId = null;
    this.processedItemIds.clear();
    this.deltaAccumulator.clear();
  }
}
