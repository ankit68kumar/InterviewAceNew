/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Core DevOps terms for our domain dictionary
export const CORE_DOMAINS = [
  'Docker',
  'Kubernetes',
  'Terraform',
  'Ansible',
  'Git',
  'Jenkins',
  'Prometheus',
  'Grafana',
  'Linux',
  'AWS',
  'Azure',
  'GCP',
  'CI/CD'
];

// Explicit phonetic / mistranscription maps
export const PHONETIC_MAP: { [key: string]: string } = {
  'doctor': 'Docker',
  'doker': 'Docker',
  'docer': 'Docker',
  'dockers': 'Docker',
  
  'cubenetis': 'Kubernetes',
  'cubenetes': 'Kubernetes',
  'kubernete': 'Kubernetes',
  'kubernetis': 'Kubernetes',
  'kubernets': 'Kubernetes',
  'kubernet': 'Kubernetes',
  'k8s': 'Kubernetes',
  'k8': 'Kubernetes',
  
  'terra form': 'Terraform',
  'terraform': 'Terraform',
  'teraform': 'Terraform',
  
  'ansibel': 'Ansible',
  'ancible': 'Ansible',
  'and civil': 'Ansible',
  'ansable': 'Ansible',
  'ensible': 'Ansible',
  'ansible': 'Ansible',
  
  'jenkin': 'Jenkins',
  'genkins': 'Jenkins',
  'jenkens': 'Jenkins',
  
  'promethius': 'Prometheus',
  'promethese': 'Prometheus',
  'promethus': 'Prometheus',
  
  'grophana': 'Grafana',
  'gravana': 'Grafana',
  'grefana': 'Grafana',
  
  'linus': 'Linux',
  'linix': 'Linux',
  
  'azure': 'Azure',
  'azur': 'Azure',
  
  'ci cd': 'CI/CD',
  'cicd': 'CI/CD',
  
  'aws': 'AWS',
  'gcp': 'GCP'
};

// Multi-word phrase corrections (applied before single word corrections)
const MULTI_WORD_CORRECTIONS = [
  { raw: /^\s*what\s+is\s+and\s+civil\s*[?.!]*\s*$/gi, replacement: 'what is Ansible' },
  { raw: /^\s*what\s+is\s+telephone\s*[?.!]*\s*$/gi, replacement: 'what is Terraform' },
  { raw: /\bcube\s+net\s+is\b/gi, replacement: 'Kubernetes' },
  { raw: /\bcube\s+netes\b/gi, replacement: 'Kubernetes' },
  { raw: /\bkuber\s+netes\b/gi, replacement: 'Kubernetes' },
  { raw: /\bterra\s+form\b/gi, replacement: 'Terraform' },
  { raw: /\bwhat\s+is\s+unstable\b/gi, replacement: 'what is Ansible' },
  { raw: /\bwhat\s+is\s+an\s+stable\b/gi, replacement: 'what is Ansible' },
  { raw: /\bwhat\s+is\s+an\s+civil\b/gi, replacement: 'what is Ansible' },
  { raw: /\bwhat\s+is\s+there\s+a\s+form\b/gi, replacement: 'what is Terraform' },
  { raw: /\bwhat\s+is\s+their\s+form\b/gi, replacement: 'what is Terraform' },
  { raw: /\bci\s+cd\b/gi, replacement: 'CI/CD' },
  { raw: /\bc\s+i\s+c\s+d\b/gi, replacement: 'CI/CD' },
  { raw: /\ba\s+w\s+s\b/gi, replacement: 'AWS' },
  { raw: /\bg\s+c\s+p\b/gi, replacement: 'GCP' },
  { raw: /\bk8\s+s\b/gi, replacement: 'Kubernetes' }
];

/**
 * Normalizes a string for matching (lowercase, removes all non-alphanumeric chars)
 */
export function normalizeString(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Computes Levenshtein distance between two strings
 */
export function levenshteinDistance(s1: string, s2: string): number {
  const len1 = s1.length;
  const len2 = s2.length;
  const matrix: number[][] = [];

  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }
  return matrix[len1][len2];
}

/**
 * Parses a token to separate leading/trailing non-alphanumeric chars (punctuation)
 */
export function parseToken(token: string): { leading: string; word: string; trailing: string } {
  const match = token.match(/^([^a-zA-Z0-9]*)(.*?)([^a-zA-Z0-9]*)$/);
  if (match) {
    return {
      leading: match[1] || '',
      word: match[2] || '',
      trailing: match[3] || '',
    };
  }
  return { leading: '', word: token, trailing: '' };
}

/**
 * Corrects multi-word phrases and individual tokens based on phonetic mappings and fuzzy distance
 */
export function correctTranscriptText(text: string): string {
  if (!text) return '';

  // 1. Apply multi-word corrections first
  let correctedText = text;
  for (const corr of MULTI_WORD_CORRECTIONS) {
    correctedText = correctedText.replace(corr.raw, corr.replacement);
  }

  // 2. Tokenize and apply single word fuzzy corrections
  const tokens = correctedText.split(/\s+/);
  const correctedTokens = tokens.map(token => {
    if (!token) return '';
    const { leading, word, trailing } = parseToken(token);
    if (!word) return token;

    const norm = normalizeString(word);
    if (!norm) return token;

    // Check explicit phonetic map
    if (PHONETIC_MAP[norm]) {
      return leading + PHONETIC_MAP[norm] + trailing;
    }

    // Fuzzy match against Core DevOps dictionary
    let bestMatch: string | null = null;
    let minDistance = Infinity;

    for (const core of CORE_DOMAINS) {
      const coreNorm = normalizeString(core);
      const dist = levenshteinDistance(norm, coreNorm);

      if (dist < minDistance) {
        minDistance = dist;
        bestMatch = core;
      }
    }

    // Threshold logic depending on word length
    if (bestMatch) {
      const bestMatchNorm = normalizeString(bestMatch);
      let allowedThreshold = 0;
      if (bestMatchNorm.length >= 7) {
        allowedThreshold = 2; // e.g. kubernetes, terraform, prometheus
      } else if (bestMatchNorm.length >= 4) {
        allowedThreshold = 1; // e.g. docker, linux, azure
      } else {
        allowedThreshold = 0; // Short words like git, aws, gcp must match exactly
      }

      if (minDistance <= allowedThreshold) {
        return leading + bestMatch + trailing;
      }
    }

    return token;
  });

  return correctedTokens.filter(t => t !== '').join(' ');
}

interface StabilizationSlot {
  displayed: string;
  pending: string;
  count: number;
}

/**
 * SpeechStabilizer manages the live interim speech results
 * to ensure we wait for 2-3 consistent updates before replacing words,
 * preserving punctuation and never overwriting finalized/stabilized words.
 */
export class SpeechStabilizer {
  private tracker: StabilizationSlot[] = [];
  private stabilizedWords: string[] = [];

  /**
   * Resets the stabilizer state completely
   */
  public reset() {
    this.tracker = [];
    this.stabilizedWords = [];
  }

  /**
   * Appends words that are finalized/stabilized. These are locked and never overwritten.
   */
  public addFinalizedText(text: string) {
    if (!text) return;
    const corrected = correctTranscriptText(text);
    const tokens = corrected.split(/\s+/).filter(t => t);
    this.stabilizedWords.push(...tokens);
    // Clear interim tracker since a segment is finalized
    this.tracker = [];
  }

  /**
   * Processes a new raw interim transcript, stabilizes updates, and returns the current combined transcript.
   */
  public processInterimUpdate(rawInterimText: string): string {
    if (!rawInterimText) {
      return this.getStabilizedPrefix();
    }

    // 1. Correct the incoming interim text
    const correctedInterim = correctTranscriptText(rawInterimText);
    const incomingTokens = correctedInterim.split(/\s+/).filter(t => t);

    // 2. Feed into word-level stabilization tracker
    for (let j = 0; j < incomingTokens.length; j++) {
      const token = incomingTokens[j];

      if (j >= this.tracker.length) {
        // New word added: display immediately
        this.tracker.push({
          displayed: token,
          pending: token,
          count: 1
        });
      } else {
        const slot = this.tracker[j];
        if (token === slot.displayed) {
          slot.pending = token;
          slot.count = 0; // Reset count since it matches displayed
        } else if (token === slot.pending) {
          slot.count++;
          // Wait for 2 consistent updates (seen across 3 frames total) before replacing displayed word
          if (slot.count >= 2) {
            slot.displayed = slot.pending;
            slot.count = 0;
          }
        } else {
          // A different pending word candidate is reported
          slot.pending = token;
          slot.count = 1;
        }
      }
    }

    // If the incoming text has fewer words, trim the tracker
    if (incomingTokens.length < this.tracker.length) {
      this.tracker = this.tracker.slice(0, incomingTokens.length);
    }

    // 3. Reconstruct active interim text
    const activeInterimText = this.tracker.map(slot => slot.displayed).join(' ');

    const prefix = this.getStabilizedPrefix();
    if (prefix && activeInterimText) {
      return `${prefix} ${activeInterimText}`;
    }
    return prefix || activeInterimText;
  }

  /**
   * Returns the prefix of already stabilized words
   */
  public getStabilizedPrefix(): string {
    return this.stabilizedWords.join(' ');
  }
}
