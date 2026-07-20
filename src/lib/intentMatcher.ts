/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface IntentDatasetEntry {
  intent: string;
  patterns: string[];
  answerTemplate: string;
}

export interface IntentMatchResult {
  matched: boolean;
  intent: string | null;
  similarity: number;
}

// Map common interview abbreviation expansions
const ABBREVIATIONS_MAP: Record<string, string> = {
  'k8s': 'kubernetes',
  'ci/cd': 'continuous integration and continuous deployment',
  'cicd': 'continuous integration and continuous deployment',
  'js': 'javascript',
  'ts': 'typescript',
  'aws': 'amazon web services',
  'gcp': 'google cloud platform',
  'api': 'application programming interface',
  'db': 'database',
  'sql': 'structured query language',
  'pr': 'pull request',
  'mr': 'merge request',
  'oop': 'object oriented programming',
  'rest': 'representational state transfer',
  'ui': 'user interface',
  'ux': 'user experience',
  'jd': 'job description',
  'qa': 'questions and answers',
};

// Map equivalent synonyms or prefixes to simplify intent mapping
const PHRASE_SYNONYMS = [
  { match: /\b(explain|what is|tell me about|walk me through|describe|can you explain|could you tell me about|how does|what are the basics of)\b/g, replace: 'explain' },
  { match: /\b(how do you compare|difference between|versus|vs|compared to|comparison between)\b/g, replace: 'compare' },
  { match: /\b(challenges did you face|difficult situation|conflict on your team|mistake you made|time you failed|overcome a difficulty)\b/g, replace: 'challenge' },
];

/**
 * Normalizes text to simplify synonym matching and expand common abbreviations.
 */
function normalizeTextForIntent(text: string): string {
  let cleaned = text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  // Expand known technical abbreviations
  const words = cleaned.split(' ');
  const expandedWords = words.map(word => {
    return ABBREVIATIONS_MAP[word] || word;
  });
  cleaned = expandedWords.join(' ');

  // Standardize common question structures/phrasing styles
  for (const synonym of PHRASE_SYNONYMS) {
    cleaned = cleaned.replace(synonym.match, synonym.replace);
  }

  return cleaned;
}

/**
 * Calculates Jaccard similarity index based on overlapping word tokens.
 * This is highly robust for keyword-driven intent matching.
 */
function calculateJaccardSimilarity(str1: string, str2: string): number {
  const s1 = normalizeTextForIntent(str1);
  const s2 = normalizeTextForIntent(str2);

  if (s1 === s2) return 1.0;

  const set1 = new Set(s1.split(' ').filter(w => w.length > 2));
  const set2 = new Set(s2.split(' ').filter(w => w.length > 2));

  if (set1.size === 0 || set2.size === 0) return 0.0;

  const intersection = new Set([...set1].filter(x => set2.has(x)));
  const union = new Set([...set1, ...set2]);

  return intersection.size / union.size;
}

/**
 * Calculates string edit distance similarity (Levenshtein based)
 */
function calculateEditSimilarity(str1: string, str2: string): number {
  const s1 = normalizeTextForIntent(str1);
  const s2 = normalizeTextForIntent(str2);

  if (s1 === s2) return 1.0;
  if (!s1 || !s2) return 0.0;

  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + 1
        );
      }
    }
  }

  const distance = dp[m][n];
  const maxLength = Math.max(m, n);
  return (maxLength - distance) / maxLength;
}

/**
 * Maps an incoming interviewer question to a reusable intent utilizing synonym,
 * abbreviation, and fuzzy similarity heuristics.
 */
export function matchIntent(
  questionText: string,
  datasetEntries: IntentDatasetEntry[],
  similarityThreshold = 0.75
): IntentMatchResult {
  if (!questionText.trim() || datasetEntries.length === 0) {
    return { matched: false, intent: null, similarity: 0 };
  }

  const normalizedInput = normalizeTextForIntent(questionText);
  let bestIntent: string | null = null;
  let highestSimilarity = 0;

  for (const entry of datasetEntries) {
    for (const pattern of entry.patterns) {
      const normalizedPattern = normalizeTextForIntent(pattern);

      // Check Jaccard Token Overlap Similarity (great for synonym matching)
      const jaccardSim = calculateJaccardSimilarity(normalizedInput, normalizedPattern);

      // Check edit distance similarity (great for typographical differences/shorter phrases)
      const editSim = calculateEditSimilarity(normalizedInput, normalizedPattern);

      // Take the max similarity calculated for this pattern
      const patternMaxSim = Math.max(jaccardSim, editSim);

      if (patternMaxSim > highestSimilarity) {
        highestSimilarity = patternMaxSim;
        bestIntent = entry.intent;
      }
    }
  }

  if (bestIntent && highestSimilarity >= similarityThreshold) {
    return {
      matched: true,
      intent: bestIntent,
      similarity: highestSimilarity
    };
  }

  return {
    matched: false,
    intent: null,
    similarity: highestSimilarity
  };
}
