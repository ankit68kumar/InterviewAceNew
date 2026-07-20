/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DatasetQAItem } from '../types';

/**
 * Common filler phrases and words spoken during live interviews.
 * They are stripped or ignored to prevent semantic noise.
 */
const FILLER_PHRASES = [
  "can you just",
  "you know",
  "i mean",
  "let's say",
  "suppose i ask you",
  "imagine a scenario where"
];

const FILLER_WORDS = new Set([
  "so",
  "okay",
  "basically",
  "actually",
  "like",
  "alright",
  "hmm",
  "uh",
  "uhm",
  "right",
  "well",
  "just",
  "basically",
  "literally"
]);

/**
 * Clean and normalize spoken transcripts.
 * - Converts to lowercase.
 * - Strips punctuation.
 * - Eliminates filler phrases and words.
 * - Removes consecutive duplicate word repetitions (speech recognition stutter).
 * - Collapses redundant whitespace.
 */
export function normalizeTranscript(text: string): string {
  if (!text) return "";
  let cleaned = text.toLowerCase();

  // 1. Strip punctuation
  cleaned = cleaned.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?\"'\\`~]/g, " ");

  // 2. Remove multi-word filler phrases
  for (const phrase of FILLER_PHRASES) {
    cleaned = cleaned.replace(new RegExp(`\\b${phrase}\\b`, 'g'), " ");
  }

  // 3. Remove single filler words, collapse spaces, handle stutters
  const rawWords = cleaned.split(/\s+/).map(w => w.trim()).filter(Boolean);
  const processedWords: string[] = [];

  for (let i = 0; i < rawWords.length; i++) {
    const word = rawWords[i];

    // Ignore single-word fillers
    if (FILLER_WORDS.has(word)) {
      continue;
    }

    // Remove speech recognition stutter artifacts (consecutive identical words)
    if (processedWords.length > 0 && processedWords[processedWords.length - 1] === word) {
      continue;
    }

    processedWords.push(word);
  }

  return processedWords.join(" ");
}

/**
 * Representation of a single cached variation in the TF-IDF space.
 */
interface IndexedVariation {
  id: string; // unique variation sub-id
  rawText: string;
  normalizedText: string;
  tokens: string[];
  parentIntentId: string;
}

export class SemanticIndex {
  private intents: DatasetQAItem[] = [];
  private intentMap: Map<string, DatasetQAItem> = new Map();
  
  // Flat index of variations
  private variations: IndexedVariation[] = [];
  
  // TF-IDF structures
  private idfs: Map<string, number> = new Map();
  private varVectors: Map<string, Map<string, number>> = new Map(); // variationId -> (term -> tf-idf)
  private varLengths: Map<string, number> = new Map(); // variationId -> Euclidean length

  constructor(documents: DatasetQAItem[]) {
    this.buildIndex(documents);
  }

  /**
   * Tokenizes normalized text into individual words, filtering out any stop words.
   */
  private tokenizeNormalized(normalizedText: string): string[] {
    // Stop words to exclude from TF-IDF
    const stopWords = new Set([
      'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'arent', 'as', 'at',
      'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'cant', 'cannot', 'could',
      'did', 'didnt', 'do', 'does', 'doesnt', 'doing', 'dont', 'down', 'during', 'each', 'few', 'for', 'from', 'further',
      'had', 'hadnt', 'has', 'hasnt', 'have', 'havent', 'having', 'he', 'hed', 'hell', 'hes', 'her', 'here', 'heres',
      'hers', 'herself', 'him', 'himself', 'his', 'how', 'hows', 'i', 'id', 'ill', 'im', 'ive', 'if', 'in', 'into',
      'is', 'isnt', 'it', 'its', 'itself', 'lets', 'me', 'more', 'most', 'mustnt', 'my', 'myself', 'no', 'nor', 'not',
      'of', 'off', 'on', 'once', 'only', 'or', 'other', 'ought', 'our', 'ours', 'ourselves', 'out', 'over', 'own',
      'same', 'shant', 'she', 'shed', 'shell', 'shes', 'should', 'shouldnt', 'so', 'some', 'such', 'than', 'that',
      'thats', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'theres', 'these', 'they', 'theyd',
      'theyll', 'theyre', 'theyve', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was',
      'wasnt', 'we', 'wed', 'well', 'were', 'weve', 'werent', 'what', 'whats', 'when', 'whens', 'where', 'wheres',
      'which', 'while', 'who', 'whos', 'whom', 'why', 'whys', 'with', 'wont', 'would', 'wouldnt', 'you', 'youd',
      'youll', 'youre', 'youve', 'your', 'yours', 'yourself', 'yourselves'
    ]);

    return normalizedText
      .split(/\s+/)
      .map(term => term.trim())
      .filter(term => term.length > 1 && !stopWords.has(term));
  }

  /**
   * Pre-normalizes, caches, and indexes every variation of each intent.
   * This is computed ONCE on startup.
   */
  private buildIndex(documents: DatasetQAItem[]) {
    this.intents = documents;
    this.intentMap.clear();
    this.variations = [];
    this.idfs.clear();
    this.varVectors.clear();
    this.varLengths.clear();

    // Map each intent for quick lookup
    for (const intent of documents) {
      this.intentMap.set(intent.id, intent);

      // Collect all raw forms (the canonical question plus variations)
      const rawForms = new Set<string>();
      if (intent.question) rawForms.add(intent.question);
      if (intent.variations && Array.isArray(intent.variations)) {
        intent.variations.forEach(v => rawForms.add(v));
      }

      // Add to indexed variations list
      let varCounter = 0;
      for (const raw of rawForms) {
        const normalized = normalizeTranscript(raw);
        if (!normalized) continue;

        const tokens = this.tokenizeNormalized(normalized);
        const varId = `${intent.id}-v-${varCounter++}`;
        
        this.variations.push({
          id: varId,
          rawText: raw,
          normalizedText: normalized,
          tokens,
          parentIntentId: intent.id
        });
      }
    }

    const totalVariationsCount = this.variations.length;
    if (totalVariationsCount === 0) return;

    // Count term frequencies across variations to calculate global IDF
    const termDocCounts = new Map<string, number>();
    for (const v of this.variations) {
      const uniqueTerms = new Set(v.tokens);
      for (const term of uniqueTerms) {
        termDocCounts.set(term, (termDocCounts.get(term) || 0) + 1);
      }
    }

    // Compute IDF values
    for (const [term, count] of termDocCounts.entries()) {
      const idf = Math.log(1 + (totalVariationsCount - count + 0.5) / (count + 0.5));
      this.idfs.set(term, idf);
    }

    // Build vector representations for each variation
    for (const v of this.variations) {
      const termTfs = new Map<string, number>();
      for (const term of v.tokens) {
        termTfs.set(term, (termTfs.get(term) || 0) + 1);
      }

      const vector = new Map<string, number>();
      let sumSquares = 0;

      for (const [term, tf] of termTfs.entries()) {
        const idf = this.idfs.get(term) || 0;
        const tfIdf = tf * idf;
        vector.set(term, tfIdf);
        sumSquares += tfIdf * tfIdf;
      }

      this.varVectors.set(v.id, vector);
      this.varLengths.set(v.id, Math.sqrt(sumSquares));
    }

    console.log(`[SemanticIndex] Fully initialized intent-level index with ${this.intents.length} intents and ${totalVariationsCount} cached variations.`);
  }

  /**
   * Search the intent-level index for the best matching Q&A item.
   * Features:
   * - High-speed normalized query vector comparison in memory
   * - Prefix check for incomplete spoken questions
   * - Intelligent confidence boosting (keywords, aliases, important terms, negative terms)
   */
  public search(queryText: string): { bestMatch: DatasetQAItem | null; similarity: number } {
    const normalizedQuery = normalizeTranscript(queryText);
    if (!normalizedQuery) {
      return { bestMatch: null, similarity: 0 };
    }

    const queryTokens = this.tokenizeNormalized(normalizedQuery);
    if (queryTokens.length === 0) {
      // Check if we can do fallback exact prefix-matching on keywords or variations
      return this.findFallbackPrefixMatch(normalizedQuery);
    }

    // Compute query TF-IDF vector
    const queryTfs = new Map<string, number>();
    for (const term of queryTokens) {
      queryTfs.set(term, (queryTfs.get(term) || 0) + 1);
    }

    const queryVector = new Map<string, number>();
    let querySumSquares = 0;

    for (const [term, tf] of queryTfs.entries()) {
      const idf = this.idfs.get(term) || 0;
      const tfIdf = tf * idf;
      queryVector.set(term, tfIdf);
      querySumSquares += tfIdf * tfIdf;
    }

    const queryLength = Math.sqrt(querySumSquares);
    if (queryLength === 0) {
      return this.findFallbackPrefixMatch(normalizedQuery);
    }

    let bestVariation: IndexedVariation | null = null;
    let highestSimilarity = 0;

    // Compare with all indexed variations
    for (const v of this.variations) {
      const vVector = this.varVectors.get(v.id);
      const vLength = this.varLengths.get(v.id);
      if (!vVector || !vLength) continue;

      let dotProduct = 0;
      for (const [term, queryTfIdf] of queryVector.entries()) {
        const vTfIdf = vVector.get(term) || 0;
        dotProduct += queryTfIdf * vTfIdf;
      }

      const similarity = dotProduct / (queryLength * vLength);
      
      // Exact normalized text match gives absolute confidence
      const finalSim = (normalizedQuery === v.normalizedText) ? 1.0 : similarity;

      if (finalSim > highestSimilarity) {
        highestSimilarity = finalSim;
        bestVariation = v;
      }
    }

    if (!bestVariation) {
      return { bestMatch: null, similarity: 0 };
    }

    const matchedIntent = this.intentMap.get(bestVariation.parentIntentId);
    if (!matchedIntent) {
      return { bestMatch: null, similarity: 0 };
    }

    // Apply confidence boosting based on Keywords, Aliases, Important Terms, and Negative Terms
    let finalScore = highestSimilarity;

    // Only apply boosting if there is some initial signal to prevent random queries from triggering
    if (finalScore >= 0.2) {
      const queryWords = new Set(normalizedQuery.split(/\s+/));
      
      let importantMatches = 0;
      let negativeMatches = 0;

      // Check keywords (boost slightly if matched)
      if (matchedIntent.keywords) {
        for (const kw of matchedIntent.keywords) {
          const kwNorm = kw.toLowerCase().trim();
          if (queryWords.has(kwNorm) || normalizedQuery.includes(kwNorm)) {
            importantMatches++;
          }
        }
      }

      // Check aliases (boost more if matched)
      if (matchedIntent.aliases) {
        for (const alias of matchedIntent.aliases) {
          const aliasNorm = alias.toLowerCase().trim();
          if (normalizedQuery.includes(aliasNorm)) {
            importantMatches += 2; // heavier weight for full alias match
          }
        }
      }

      // Check importantTerms (boost if matched)
      if (matchedIntent.importantTerms) {
        for (const term of matchedIntent.importantTerms) {
          const termNorm = term.toLowerCase().trim();
          if (queryWords.has(termNorm) || normalizedQuery.includes(termNorm)) {
            importantMatches++;
          }
        }
      }

      // Boost calculation: up to +0.25 max boost
      const boost = Math.min(0.25, importantMatches * 0.05);
      finalScore += boost;

      // Check negativeTerms (severe penalty if competitor/unrelated technology terms appear)
      if (matchedIntent.negativeTerms) {
        for (const neg of matchedIntent.negativeTerms) {
          const negNorm = neg.toLowerCase().trim();
          if (queryWords.has(negNorm) || normalizedQuery.includes(negNorm)) {
            negativeMatches++;
          }
        }
      }

      // Penalty: -0.35 per negative term match
      if (negativeMatches > 0) {
        finalScore -= (negativeMatches * 0.35);
      }

      // Keep score bounded between 0 and 1
      finalScore = Math.max(0, Math.min(1.0, finalScore));
    }

    // Double check if this is truly an exact match of the canonical question or any variations
    const canonicalNormalized = normalizeTranscript(matchedIntent.question);
    const variationTexts = (matchedIntent.variations || []).map(vText => normalizeTranscript(vText));
    const isTrueExactMatch = (normalizedQuery === canonicalNormalized || variationTexts.includes(normalizedQuery));

    if (isTrueExactMatch) {
      finalScore = 1.0;
    } else {
      // Keep boosted score bounded below 0.95 to keep confidence honest for non-exact matches
      finalScore = Math.max(0, Math.min(0.95, finalScore));
    }

    return {
      bestMatch: matchedIntent,
      similarity: finalScore
    };
  }

  /**
   * Helper for incomplete spoken questions / streaming transcripts prefix matching.
   * Checks if the query starts one of our variations or keywords,
   * returning high similarity if a strong prefix match is found.
   */
  private findFallbackPrefixMatch(normalizedQuery: string): { bestMatch: DatasetQAItem | null; similarity: number } {
    if (normalizedQuery.length < 3) {
      return { bestMatch: null, similarity: 0 };
    }

    let bestMatch: DatasetQAItem | null = null;
    let highestScore = 0;

    for (const intent of this.intents) {
      // 1. Check if the query is a direct prefix of the canonical question or variations
      const rawForms = [intent.question, ...(intent.variations || [])];
      for (const raw of rawForms) {
        const norm = normalizeTranscript(raw);
        if (norm.startsWith(normalizedQuery)) {
          const score = normalizedQuery.length / norm.length;
          if (score > highestScore) {
            highestScore = score;
            bestMatch = intent;
          }
        }
      }

      // 2. Check if the query matches a prefix of keywords or aliases
      const terms = [...(intent.keywords || []), ...(intent.aliases || [])];
      for (const term of terms) {
        const normTerm = term.toLowerCase().trim();
        if (normTerm.startsWith(normalizedQuery) || normalizedQuery.startsWith(normTerm)) {
          const score = Math.min(normalizedQuery.length, normTerm.length) / Math.max(normalizedQuery.length, normTerm.length);
          // Scale it down slightly so full question prefix is preferred
          const adjustedScore = score * 0.8;
          if (adjustedScore > highestScore) {
            highestScore = adjustedScore;
            bestMatch = intent;
          }
        }
      }
    }

    // We only trigger this if the match is reasonably long or confident
    if (highestScore >= 0.6) {
      return {
        bestMatch,
        similarity: highestScore
      };
    }

    return { bestMatch: null, similarity: 0 };
  }
}
