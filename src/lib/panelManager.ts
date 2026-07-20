/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type PanelId = 'panel-A' | 'panel-B' | 'panel-C';
export type PanelStatus = 'idle' | 'evaluating' | 'generating' | 'resolved' | 'error';

export interface CopilotPanel {
  id: PanelId;
  status: PanelStatus;
  pipelineState?: 'listening' | 'transcribing' | 'question_detected' | 'matching_dataset' | 'generating' | 'resolved' | 'error';
  questionText: string;
  answerText: string;
  isLocked: boolean;
  timestamp: number; // millisecond timestamp of last status change/assignment
  confidenceScore?: number;
  source?: 'dataset' | 'openai' | 'gemini';
  cacheStatus?: 'hit' | 'miss' | 'saving' | null;
  streamingState?: 'connecting' | 'generating' | 'streaming' | 'complete' | null;
}

export class InterviewPanelManager {
  private panels: Record<PanelId, CopilotPanel>;

  constructor(initialPanels?: Record<PanelId, CopilotPanel>) {
    if (initialPanels) {
      this.panels = { ...initialPanels };
    } else {
      this.panels = {
        'panel-A': {
          id: 'panel-A',
          status: 'idle',
          pipelineState: 'listening',
          questionText: '',
          answerText: '',
          isLocked: false,
          timestamp: 0,
        },
        'panel-B': {
          id: 'panel-B',
          status: 'idle',
          pipelineState: 'listening',
          questionText: '',
          answerText: '',
          isLocked: false,
          timestamp: 0,
        },
        'panel-C': {
          id: 'panel-C',
          status: 'idle',
          pipelineState: 'listening',
          questionText: '',
          answerText: '',
          isLocked: false,
          timestamp: 0,
        },
      };
    }
  }

  /**
   * Assigns a new question to the most appropriate panel.
   * Rules:
   * 1. New question goes to the first idle panel.
   * 2. If all panels are occupied, replace the oldest RESOLVED unlocked panel.
   * 3. Never replace locked panels.
   * 4. Never replace panels in 'generating' state.
   * 
   * Returns the assigned panel ID, or null if no panels are available.
   */
  public assignQuestion(questionText: string): PanelId | null {
    const now = Date.now();
    const panelIds: PanelId[] = ['panel-A', 'panel-B', 'panel-C'];

    // Rule 1: Find first idle panel
    for (const id of panelIds) {
      if (this.panels[id].status === 'idle') {
        this.panels[id] = {
          id,
          status: 'evaluating',
          pipelineState: 'question_detected',
          questionText,
          answerText: '',
          isLocked: false,
          timestamp: now,
        };
        return id;
      }
    }

    // Rule 2 & 3 & 4: If all occupied, find oldest resolved unlocked panel to replace
    let oldestPanelId: PanelId | null = null;
    let oldestTimestamp = Infinity;

    for (const id of panelIds) {
      const panel = this.panels[id];
      
      // Can only replace if 'resolved' (or 'error'), NOT locked, NOT generating, NOT evaluating
      const isReplaceable = 
        (panel.status === 'resolved' || panel.status === 'error') && 
        !panel.isLocked;

      if (isReplaceable && panel.timestamp < oldestTimestamp) {
        oldestTimestamp = panel.timestamp;
        oldestPanelId = id;
      }
    }

    if (oldestPanelId) {
      this.panels[oldestPanelId] = {
        id: oldestPanelId,
        status: 'evaluating',
        pipelineState: 'question_detected',
        questionText,
        answerText: '',
        isLocked: false,
        timestamp: now,
      };
      return oldestPanelId;
    }

    // No available panel could be assigned
    return null;
  }

  /**
   * Updates the answer text of a specific panel and sets its state to 'resolved'.
   */
  public updateAnswer(panelId: PanelId, answer: string): void {
    if (this.panels[panelId]) {
      this.panels[panelId].answerText = answer;
      this.panels[panelId].status = 'resolved';
      this.panels[panelId].pipelineState = 'resolved';
      this.panels[panelId].timestamp = Date.now();
    }
  }

  /**
   * Set a panel status manually (e.g. to 'generating' or 'error')
   */
  public setPanelStatus(panelId: PanelId, status: PanelStatus): void {
    if (this.panels[panelId]) {
      this.panels[panelId].status = status;
      this.panels[panelId].timestamp = Date.now();
      if (status === 'error') {
        this.panels[panelId].pipelineState = 'error';
      } else if (status === 'generating') {
        this.panels[panelId].pipelineState = 'generating';
      } else if (status === 'evaluating') {
        this.panels[panelId].pipelineState = 'matching_dataset';
      }
    }
  }

  /**
   * Set a panel's detailed pipeline state
   */
  public setPanelPipelineState(panelId: PanelId, pipelineState: 'listening' | 'transcribing' | 'question_detected' | 'matching_dataset' | 'generating' | 'resolved' | 'error'): void {
    if (this.panels[panelId]) {
      this.panels[panelId].pipelineState = pipelineState;
    }
  }

  /**
   * Set confidence score for a panel
   */
  public setPanelConfidenceScore(panelId: PanelId, score: number): void {
    if (this.panels[panelId]) {
      this.panels[panelId].confidenceScore = score;
    }
  }

  /**
   * Set source of the answer (dataset / openai / gemini)
   */
  public setPanelSource(panelId: PanelId, source: 'dataset' | 'openai' | 'gemini'): void {
    if (this.panels[panelId]) {
      this.panels[panelId].source = source;
    }
  }

  /**
   * Set cache status of the answer (hit / miss / saving)
   */
  public setPanelCacheStatus(panelId: PanelId, cacheStatus: 'hit' | 'miss' | 'saving' | null): void {
    if (this.panels[panelId]) {
      this.panels[panelId].cacheStatus = cacheStatus;
    }
  }

  /**
   * Set the streaming state of the answer generator (connecting, generating, streaming, complete)
   */
  public setPanelStreamingState(panelId: PanelId, streamingState: 'connecting' | 'generating' | 'streaming' | 'complete' | null): void {
    if (this.panels[panelId]) {
      this.panels[panelId].streamingState = streamingState;
    }
  }

  /**
   * Appends or updates streamed text into a panel.
   */
  public streamAnswerChunk(panelId: PanelId, answerText: string, status: PanelStatus = 'generating'): void {
    if (this.panels[panelId]) {
      this.panels[panelId].answerText = answerText;
      this.panels[panelId].status = status;
      this.panels[panelId].timestamp = Date.now();
    }
  }

  /**
   * Locks the panel from being replaced by new questions.
   */
  public lockPanel(panelId: PanelId): void {
    if (this.panels[panelId]) {
      this.panels[panelId].isLocked = true;
    }
  }

  /**
   * Unlocks the panel, allowing it to be replaced when oldest and resolved.
   */
  public unlockPanel(panelId: PanelId): void {
    if (this.panels[panelId]) {
      this.panels[panelId].isLocked = false;
    }
  }

  /**
   * Resets a panel back to its idle state.
   */
  public clearPanel(panelId: PanelId): void {
    if (this.panels[panelId]) {
      this.panels[panelId] = {
        id: panelId,
        status: 'idle',
        pipelineState: 'listening',
        questionText: '',
        answerText: '',
        isLocked: false,
        timestamp: Date.now(),
      };
    }
  }

  /**
   * Returns a copy of the active panels list.
   */
  public getActivePanels(): CopilotPanel[] {
    return [
      { ...this.panels['panel-A'] },
      { ...this.panels['panel-B'] },
      { ...this.panels['panel-C'] },
    ];
  }
}
