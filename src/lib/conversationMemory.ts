/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DatasetQAItem } from '../types';

export interface ConversationTurn {
  id: string;
  interviewerQuestion: string;
  finalTranscript: string;
  datasetMatch: DatasetQAItem | null;
  aiAnswer: string;
  intentId: string | null;
  category: string;
  timestamp: number;
  extractedTopic: string;
  entities: string[]; // Technologies, skills, etc.
  resolvedQuestion?: string; // Resolved version of follow-ups
}

export interface IntentNode {
  intentId: string;
  topic: string;
  relatedIntents: Set<string>;
}

export interface ConversationSummary {
  topicsDiscussed: string[];
  skillsCovered: string[];
  technologiesMentioned: string[];
  briefNotes: string;
}

type MemoryListener = () => void;

class ConversationMemoryEngine {
  private turns: ConversationTurn[] = [];
  private maxTurns = 20;
  private intentGraph: Map<string, IntentNode> = new Map();
  private summary: ConversationSummary = {
    topicsDiscussed: [],
    skillsCovered: [],
    technologiesMentioned: [],
    briefNotes: ''
  };
  private listeners: Set<MemoryListener> = new Set();

  // Follow-up signal indicators
  private followUpKeywords = new Set([
    'why', 'how', 'explain', 'elaborate', 'detail', 'challenge', 'example', 
    'solved', 'solve', 'choose', 'choice', 'next', 'then', 'difference', 'compare'
  ]);

  private pronouns = new Set([
    'it', 'that', 'this', 'they', 'those', 'these', 'them'
  ]);

  constructor() {
    // Bootstrap standard technical intent graph relationships (Requirement 6)
    this.bootstrapIntentGraph();
  }

  public subscribe(listener: MemoryListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => {
      try { l(); } catch (e) { console.error('Error notifying memory listener:', e); }
    });
  }

  /**
   * Bootstraps common software engineering conceptual associations so follow-ups inherit context.
   */
  private bootstrapIntentGraph() {
    const associations: [string, string][] = [
      ['docker', 'containers'],
      ['containers', 'images'],
      ['images', 'volumes'],
      ['volumes', 'networking'],
      ['kubernetes', 'docker'],
      ['kubernetes', 'helm'],
      ['react', 'hooks'],
      ['react', 'redux'],
      ['redux', 'state-management'],
      ['databases', 'sql'],
      ['databases', 'nosql'],
      ['postgres', 'sql'],
      ['mongodb', 'nosql'],
      ['microservices', 'grpc'],
      ['microservices', 'rest-api'],
      ['graphql', 'rest-api'],
      ['aws', 'cloud'],
      ['gcp', 'cloud'],
      ['ci/cd', 'github-actions'],
    ];

    associations.forEach(([topicA, topicB]) => {
      this.addGraphLink(topicA, topicB);
    });
  }

  private addGraphLink(topicA: string, topicB: string) {
    if (!this.intentGraph.has(topicA)) {
      this.intentGraph.set(topicA, { intentId: topicA, topic: topicA, relatedIntents: new Set() });
    }
    if (!this.intentGraph.has(topicB)) {
      this.intentGraph.set(topicB, { intentId: topicB, topic: topicB, relatedIntents: new Set() });
    }
    this.intentGraph.get(topicA)!.relatedIntents.add(topicB);
    this.intentGraph.get(topicB)!.relatedIntents.add(topicA);
  }

  /**
   * Performance Target Check: Updates memory state <2 ms (Requirement 11)
   */
  public addTurn(
    question: string,
    finalTranscript: string,
    datasetMatch: DatasetQAItem | null,
    answer: string,
    intentId: string | null,
    category: string
  ): void {
    const startTime = performance.now();

    const id = Math.random().toString(36).slice(2, 9);
    const extractedTopic = this.extractCoreTopic(question);
    const entities = this.extractEntities(question + ' ' + answer);

    // Pronoun follow-up resolution preprocessing
    const resolvedQuestion = this.resolveFollowUpPronouns(question);

    const newTurn: ConversationTurn = {
      id,
      interviewerQuestion: question,
      finalTranscript,
      datasetMatch,
      aiAnswer: answer,
      intentId,
      category,
      timestamp: Date.now(),
      extractedTopic,
      entities,
      resolvedQuestion: resolvedQuestion !== question ? resolvedQuestion : undefined
    };

    // Push & Evict oldest if exceeding 20 turns (Requirement 2)
    this.turns.unshift(newTurn);
    if (this.turns.length > this.maxTurns) {
      this.turns.pop();
    }

    // Dynamic Intent linking
    if (intentId) {
      const topicLower = extractedTopic.toLowerCase();
      this.addGraphLink(intentId.toLowerCase(), topicLower);
    }

    // Update conversation summary
    this.updateSummaryIncremental(extractedTopic, entities);

    const duration = performance.now() - startTime;
    if (duration > 2) {
      console.warn(`[Memory Engine] Memory update took ${duration.toFixed(2)}ms (Target <2ms)`);
    }

    this.notify();
  }

  /**
   * Helper to extract the most descriptive noun or topic word from a question
   */
  private extractCoreTopic(text: string): string {
    const words = text.toLowerCase()
      .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
      .split(/\s+/);
    
    // Technical buzzwords weight list
    const buzzwords = [
      'docker', 'kubernetes', 'k8s', 'react', 'redux', 'node', 'express', 'databases', 'sql', 'nosql',
      'postgres', 'mongodb', 'graphql', 'rest', 'grpc', 'microservices', 'aws', 'gcp', 'cloud', 'ci/cd',
      'typescript', 'javascript', 'python', 'java', 'go', 'rust', 'redis', 'kafka', 'dockerfile', 'volumes',
      'concurrency', 'multithreading', 'async', 'latency', 'security', 'oauth', 'jwt', 'auth', 'scaling'
    ];

    for (const b of buzzwords) {
      if (words.includes(b)) {
        return b.charAt(0).toUpperCase() + b.slice(1);
      }
    }

    // Fallback to the first capitalized noun or 3rd/4th word
    const nouns = words.filter(w => w.length > 4 && !['about', 'would', 'could', 'should', 'there', 'their', 'where', 'using'].includes(w));
    if (nouns.length > 0) {
      return nouns[0].charAt(0).toUpperCase() + nouns[0].slice(1);
    }

    return 'General';
  }

  private extractEntities(text: string): string[] {
    const lower = text.toLowerCase();
    const commonEntities = [
      'Docker', 'Kubernetes', 'React', 'Redux', 'TypeScript', 'JavaScript', 'PostgreSQL', 'MongoDB',
      'Redis', 'Kafka', 'GraphQL', 'AWS', 'GCP', 'CI/CD', 'REST', 'gRPC', 'Microservices', 'OAuth',
      'State Management', 'Caching', 'Next.js', 'Express', 'Node.js', 'Python', 'Java', 'Golang'
    ];
    return commonEntities.filter(ent => lower.includes(ent.toLowerCase()));
  }

  private updateSummaryIncremental(topic: string, entities: string[]) {
    // Add unique values
    if (topic && topic !== 'General' && !this.summary.topicsDiscussed.includes(topic)) {
      this.summary.topicsDiscussed.push(topic);
    }
    
    entities.forEach(ent => {
      if (!this.summary.technologiesMentioned.includes(ent)) {
        this.summary.technologiesMentioned.push(ent);
      }
    });

    // Extract skills covered based on topics/entities
    const skillsList = ['System Design', 'Frontend Development', 'Backend Engineering', 'Cloud Architecture', 'DevOps', 'Data Modeling'];
    entities.forEach(ent => {
      if (['Docker', 'Kubernetes', 'AWS', 'GCP', 'CI/CD'].includes(ent) && !this.summary.skillsCovered.includes('DevOps')) {
        this.summary.skillsCovered.push('DevOps');
      }
      if (['React', 'Redux', 'Next.js', 'TypeScript'].includes(ent) && !this.summary.skillsCovered.includes('Frontend Development')) {
        this.summary.skillsCovered.push('Frontend Development');
      }
      if (['PostgreSQL', 'MongoDB', 'Redis', 'Kafka'].includes(ent) && !this.summary.skillsCovered.includes('Data Modeling')) {
        this.summary.skillsCovered.push('Data Modeling');
      }
    });

    if (this.summary.topicsDiscussed.length > 0) {
      this.summary.briefNotes = `Currently discussing ${this.summary.topicsDiscussed.join(', ')}. Candidate has demonstrated proficiency in ${this.summary.technologiesMentioned.slice(0, 5).join(', ')}.`;
    }
  }

  /**
   * Performance Target Check: Follow-up resolution <10 ms (Requirement 11)
   * Resolves pronouns dynamically to their correct previous topics (Requirement 4 & 5)
   */
  public resolveFollowUpPronouns(question: string): string {
    const startTime = performance.now();
    const words = question.toLowerCase().split(/\s+/);
    
    // Check if the question is a candidate follow-up
    const hasPronoun = words.some(w => this.pronouns.has(w));
    const isShortFollowUp = words.length <= 6 || words.some(w => this.followUpKeywords.has(w));

    if (!hasPronoun && !isShortFollowUp) {
      return question; // Not a follow-up pronoun question
    }

    // Retrieve previous non-followup topic context
    const previousTurn = this.turns.find(t => t.extractedTopic && t.extractedTopic !== 'General');
    if (!previousTurn) {
      return question;
    }

    const topic = previousTurn.extractedTopic;
    let resolved = question;

    // Pronoun replacement logic
    resolved = resolved.replace(/\bit\b/gi, topic);
    resolved = resolved.replace(/\bthat\b/gi, topic);
    resolved = resolved.replace(/\bthis\b/gi, topic);
    resolved = resolved.replace(/\bthey\b/gi, topic + ' solutions');
    resolved = resolved.replace(/\bthose\b/gi, topic + ' aspects');

    // Case B: If question is just a very short followup like "Why?" or "How?"
    if (words.length <= 3 && words.some(w => this.followUpKeywords.has(w))) {
      resolved = `Can you explain ${words.join(' ')} regarding ${topic}?`;
    }

    const duration = performance.now() - startTime;
    if (duration > 10) {
      console.warn(`[Memory Engine] Follow-up resolution took ${duration.toFixed(2)}ms (Target <10ms)`);
    }

    return resolved;
  }

  /**
   * Performance Target Check: Context retrieval <5 ms (Requirement 11)
   * Selects only the most relevant previous turns using high-speed keyword bag overlap similarity.
   */
  public getRelevantContext(currentQuestion: string): ConversationTurn[] {
    const startTime = performance.now();
    if (this.turns.length === 0) return [];

    const queryWords = new Set(
      currentQuestion.toLowerCase()
        .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
        .split(/\s+/)
        .filter(w => w.length > 3)
    );

    // Calculate semantic similarity via Jaccard token overlap
    const relevant = this.turns.map(turn => {
      const turnWords = new Set(
        (turn.interviewerQuestion + ' ' + turn.extractedTopic)
          .toLowerCase()
          .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
          .split(/\s+/)
          .filter(w => w.length > 3)
      );

      // Compute intersection size
      let intersection = 0;
      queryWords.forEach(w => {
        if (turnWords.has(w)) intersection++;
      });

      const union = queryWords.size + turnWords.size - intersection;
      const score = union > 0 ? intersection / union : 0;

      return { turn, score };
    });

    // Sort by similarity score, keep top 3 turns with positive similarity, plus the absolute immediate last turn
    const sorted = relevant.sort((a, b) => b.score - a.score);
    const selectedTurns: ConversationTurn[] = [];

    // Always include immediate last turn to keep the flow consistent
    selectedTurns.push(this.turns[0]);

    for (const item of sorted) {
      if (item.turn.id !== this.turns[0].id && (item.score > 0.15 || this.isRelatedGraphTopic(item.turn.extractedTopic, this.turns[0].extractedTopic))) {
        selectedTurns.push(item.turn);
        if (selectedTurns.length >= 4) break; // Keep only top relevant 4 turns (Requirement 8)
      }
    }

    const duration = performance.now() - startTime;
    if (duration > 5) {
      console.warn(`[Memory Engine] Context retrieval took ${duration.toFixed(2)}ms (Target <5ms)`);
    }

    return selectedTurns;
  }

  private isRelatedGraphTopic(topicA: string, topicB: string): boolean {
    const node = this.intentGraph.get(topicA.toLowerCase());
    return node ? node.relatedIntents.has(topicB.toLowerCase()) : false;
  }

  public getTurns(): ConversationTurn[] {
    return this.turns;
  }

  public getSummary(): ConversationSummary {
    return this.summary;
  }

  public getMemoryUsage(): string {
    const serialization = JSON.stringify(this.turns) + JSON.stringify(Array.from(this.intentGraph.entries())) + JSON.stringify(this.summary);
    const bytes = serialization.length * 2; // UTF-16 characters are 2 bytes
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / 1048576).toFixed(2)} MB`;
  }

  public clearMemory() {
    this.turns = [];
    this.summary = {
      topicsDiscussed: [],
      skillsCovered: [],
      technologiesMentioned: [],
      briefNotes: ''
    };
    this.notify();
  }
}

export const conversationMemory = new ConversationMemoryEngine();
