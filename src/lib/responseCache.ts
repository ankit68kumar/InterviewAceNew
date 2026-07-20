/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CachedResponse } from '../types';
import { normalizeTranscript } from './semanticIndex';

// Standard 53-bit fast string hash algorithm to compute stable embeddingHash
function cyrb53(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0, ch; i < str.length; i++) {
    ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334903);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

// Stop words to exclude from Cache TF-IDF calculations
const STOP_WORDS = new Set([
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

function tokenize(normalizedText: string): string[] {
  if (!normalizedText) return [];
  return normalizedText
    .split(/\s+/)
    .map(term => term.trim())
    .filter(term => term.length > 1 && !STOP_WORDS.has(term));
}

/**
 * High-speed in-memory semantic TF-IDF cosine similarity index for cache responses.
 */
class CacheSemanticIndex {
  private documents: CachedResponse[] = [];
  private idfs: Map<string, number> = new Map();
  private docVectors: Map<string, Map<string, number>> = new Map(); // id -> (term -> tf-idf)
  private docLengths: Map<string, number> = new Map(); // id -> Euclidean length

  constructor(documents: CachedResponse[]) {
    this.buildIndex(documents);
  }

  public buildIndex(documents: CachedResponse[]) {
    this.documents = [...documents];
    this.idfs.clear();
    this.docVectors.clear();
    this.docLengths.clear();

    const totalDocs = this.documents.length;
    if (totalDocs === 0) return;

    // Count doc frequency
    const termDocCounts = new Map<string, number>();
    for (const doc of this.documents) {
      const tokens = tokenize(doc.normalizedQuestion);
      const uniqueTerms = new Set(tokens);
      for (const term of uniqueTerms) {
        termDocCounts.set(term, (termDocCounts.get(term) || 0) + 1);
      }
    }

    // Compute global IDF
    for (const [term, count] of termDocCounts.entries()) {
      const idf = Math.log(1 + (totalDocs - count + 0.5) / (count + 0.5));
      this.idfs.set(term, idf);
    }

    // Build vector for each doc
    for (const doc of this.documents) {
      this.indexDocVector(doc);
    }
  }

  private indexDocVector(doc: CachedResponse) {
    const tokens = tokenize(doc.normalizedQuestion);
    const termTfs = new Map<string, number>();
    for (const term of tokens) {
      termTfs.set(term, (termTfs.get(term) || 0) + 1);
    }

    const vector = new Map<string, number>();
    let sumSquares = 0;

    for (const [term, tf] of termTfs.entries()) {
      const idf = this.idfs.get(term) || Math.log(1 + this.documents.length);
      const tfIdf = tf * idf;
      vector.set(term, tfIdf);
      sumSquares += tfIdf * tfIdf;
    }

    this.docVectors.set(doc.id, vector);
    this.docLengths.set(doc.id, Math.sqrt(sumSquares));
  }

  /**
   * Adds a brand new document to the index incrementally.
   * Satisfies "Never rebuild the cache index during the interview".
   */
  public addDocument(doc: CachedResponse) {
    this.documents.push(doc);
    
    // For any terms that are new, assign an IDF
    const tokens = tokenize(doc.normalizedQuestion);
    for (const term of tokens) {
      if (!this.idfs.has(term)) {
        const count = 1;
        const idf = Math.log(1 + (this.documents.length - count + 0.5) / (count + 0.5));
        this.idfs.set(term, idf);
      }
    }

    this.indexDocVector(doc);
  }

  /**
   * Removes a document from the index.
   */
  public removeDocument(id: string) {
    this.documents = this.documents.filter(d => d.id !== id);
    this.docVectors.delete(id);
    this.docLengths.delete(id);
  }

  /**
   * Semantically search the index. Returns the best match and its cosine similarity.
   */
  public search(queryText: string): { bestMatch: CachedResponse | null; similarity: number } {
    const start = performance.now();
    const queryNorm = normalizeTranscript(queryText);
    if (!queryNorm || this.documents.length === 0) {
      return { bestMatch: null, similarity: 0 };
    }

    // Exact match optimization
    for (const doc of this.documents) {
      if (doc.normalizedQuestion === queryNorm) {
        return { bestMatch: doc, similarity: 1.0 };
      }
    }

    const queryTokens = tokenize(queryNorm);
    if (queryTokens.length === 0) {
      return { bestMatch: null, similarity: 0 };
    }

    // Compute query vector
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
      return { bestMatch: null, similarity: 0 };
    }

    let bestDoc: CachedResponse | null = null;
    let highestSimilarity = 0;

    for (const doc of this.documents) {
      const vVector = this.docVectors.get(doc.id);
      const vLength = this.docLengths.get(doc.id);
      if (!vVector || !vLength) continue;

      let dotProduct = 0;
      for (const [term, queryTfIdf] of queryVector.entries()) {
        const vTfIdf = vVector.get(term) || 0;
        dotProduct += queryTfIdf * vTfIdf;
      }

      const similarity = dotProduct / (queryLength * vLength);
      if (similarity > highestSimilarity) {
        highestSimilarity = similarity;
        bestDoc = doc;
      }
    }

    const elapsed = performance.now() - start;
    if (elapsed > 5) {
      console.warn(`[CacheSemanticIndex] Search took ${elapsed.toFixed(2)}ms (limit is 5ms)`);
    }

    return {
      bestMatch: bestDoc,
      similarity: highestSimilarity
    };
  }
}

export class ResponseCacheManager {
  private db: IDBDatabase | null = null;
  private semanticIndex: CacheSemanticIndex | null = null;
  private items: CachedResponse[] = [];
  private isLoaded = false;
  private initPromise: Promise<void> | null = null;

  constructor() {}

  public async initialize(): Promise<void> {
    if (this.isLoaded) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        this.db = await this.openDatabase();
        const rawItems = await this.getAll();
        const validItems: CachedResponse[] = [];
        const invalidIds: string[] = [];
        
        for (const item of rawItems) {
          if (item && item.answer && item.answer.trim() !== '' && item.answer !== 'No response generated.' && !item.answer.toLowerCase().includes('error: failed') && !item.answer.toLowerCase().includes('failed to generate') && !item.answer.toLowerCase().includes('error generating response')) {
            validItems.push(item);
          } else {
            invalidIds.push(item.id);
          }
        }
        
        this.items = validItems;
        for (const id of invalidIds) {
          this.delete(id).catch(() => {});
        }

        this.semanticIndex = new CacheSemanticIndex(this.items);
        this.isLoaded = true;
        console.log(`[ResponseCacheManager] Initialized and validated. ${this.items.length} cached items. Purged ${invalidIds.length} invalid items.`);
      } catch (err) {
        console.error('[ResponseCacheManager] Failed to initialize response cache database:', err);
      }
    })();

    return this.initPromise;
  }

  private openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('AICopilotResponseCacheDB', 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('ai_responses')) {
          db.createObjectStore('ai_responses', { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  private getAll(): Promise<CachedResponse[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) return resolve([]);
      const transaction = this.db.transaction('ai_responses', 'readonly');
      const store = transaction.objectStore('ai_responses');
      const request = store.getAll();

      request.onsuccess = () => {
        resolve(request.result || []);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  }

  private put(item: CachedResponse): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) return resolve();
      const transaction = this.db.transaction('ai_responses', 'readwrite');
      const store = transaction.objectStore('ai_responses');
      const request = store.put(item);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  private delete(id: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) return resolve();
      const transaction = this.db.transaction('ai_responses', 'readwrite');
      const store = transaction.objectStore('ai_responses');
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  public getStats() {
    const hits = parseInt(localStorage.getItem('co_pilot_cache_hits') || '0', 10);
    const misses = parseInt(localStorage.getItem('co_pilot_cache_misses') || '0', 10);
    const total = hits + misses;
    const ratio = total > 0 ? (hits / total) : 0;

    return {
      totalCached: this.items.length,
      hits,
      misses,
      hitRatio: `${(ratio * 100).toFixed(1)}%`,
      storageUsed: this.calculateStorageSize()
    };
  }

  private calculateStorageSize(): string {
    const jsonStr = JSON.stringify(this.items);
    const bytes = jsonStr.length * 2; // ~2 bytes per UTF-16 character in memory representation
    if (bytes < 1024) {
      return `${bytes} B`;
    } else if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(2)} KB`;
    } else {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
  }

  public incrementStats(type: 'hit' | 'miss') {
    const key = type === 'hit' ? 'co_pilot_cache_hits' : 'co_pilot_cache_misses';
    const current = parseInt(localStorage.getItem(key) || '0', 10);
    localStorage.setItem(key, (current + 1).toString());
  }

  public clearStats() {
    localStorage.setItem('co_pilot_cache_hits', '0');
    localStorage.setItem('co_pilot_cache_misses', '0');
  }

  /**
   * Search the semantic response cache.
   */
  public async lookup(questionText: string): Promise<{ item: CachedResponse | null; similarity: number }> {
    await this.initialize();
    if (!this.semanticIndex) return { item: null, similarity: 0 };

    const { bestMatch, similarity } = this.semanticIndex.search(questionText);
    
    if (bestMatch && similarity >= 0.95) {
      // Validate the retrieved item's answer to ensure it's not empty, placeholder, or a failure
      if (
        !bestMatch.answer || 
        bestMatch.answer.trim() === '' || 
        bestMatch.answer === 'No response generated.' || 
        bestMatch.answer.toLowerCase().includes('error: failed') || 
        bestMatch.answer.toLowerCase().includes('failed to generate') || 
        bestMatch.answer.toLowerCase().includes('error generating response')
      ) {
        console.warn('[ResponseCacheManager] Purging invalid cache entry found during lookup:', bestMatch.id);
        this.delete(bestMatch.id).catch(() => {});
        this.items = this.items.filter(item => item.id !== bestMatch.id);
        if (this.semanticIndex) {
          this.semanticIndex.removeDocument(bestMatch.id);
        }
        this.incrementStats('miss');
        return { item: null, similarity: 0 };
      }

      this.incrementStats('hit');

      // Update metadata (lastUsed and usageCount)
      const updatedItem: CachedResponse = {
        ...bestMatch,
        lastUsed: Date.now(),
        usageCount: bestMatch.usageCount + 1
      };

      // Update in memory
      const idx = this.items.findIndex(item => item.id === bestMatch.id);
      if (idx !== -1) {
        this.items[idx] = updatedItem;
      }

      // Update in DB
      this.put(updatedItem).catch(err => {
        console.error('[ResponseCacheManager] Failed to update cache usage stats:', err);
      });

      return { item: updatedItem, similarity };
    }

    this.incrementStats('miss');
    return { item: null, similarity: 0 };
  }

  /**
   * Save a newly generated AI response to the cache.
   */
  public async save(
    questionText: string,
    intentId: string | null,
    provider: 'openai' | 'gemini',
    model: string,
    answer: string
  ): Promise<void> {
    if (
      !answer || 
      answer.trim() === '' || 
      answer === 'No response generated.' || 
      answer.toLowerCase().includes('error: failed') || 
      answer.toLowerCase().includes('failed to generate') || 
      answer.toLowerCase().includes('error generating response')
    ) {
      console.warn('[ResponseCacheManager] Skipping cache save: invalid, empty, or failed response.', { answer });
      return;
    }

    await this.initialize();
    
    const normalizedQuestion = normalizeTranscript(questionText);
    if (!normalizedQuestion) return;

    const embeddingHash = cyrb53(normalizedQuestion);
    const id = `cache-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;

    const newItem: CachedResponse = {
      id,
      intentId,
      normalizedQuestion,
      embeddingHash,
      provider,
      model,
      answer,
      createdAt: Date.now(),
      lastUsed: Date.now(),
      usageCount: 1
    };

    // LRU Eviction if full (max 1000)
    if (this.items.length >= 1000) {
      const sorted = [...this.items].sort((a, b) => a.lastUsed - b.lastUsed);
      const oldest = sorted[0];
      if (oldest) {
        await this.delete(oldest.id).catch(err => {
          console.error('[ResponseCacheManager] Eviction failed:', err);
        });
        
        this.items = this.items.filter(item => item.id !== oldest.id);
        if (this.semanticIndex) {
          this.semanticIndex.removeDocument(oldest.id);
        }
      }
    }

    // Save to database
    await this.put(newItem).catch(err => {
      console.error('[ResponseCacheManager] Save failed:', err);
    });

    // Save to memory & index
    this.items.push(newItem);
    if (this.semanticIndex) {
      this.semanticIndex.addDocument(newItem);
    }
  }

  public async clearAll(): Promise<void> {
    await this.initialize();
    this.items = [];
    if (this.semanticIndex) {
      this.semanticIndex.buildIndex([]);
    }
    this.clearStats();

    if (this.db) {
      return new Promise((resolve, reject) => {
        const transaction = this.db!.transaction('ai_responses', 'readwrite');
        const store = transaction.objectStore('ai_responses');
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }
  }
}

export const aiResponseCache = new ResponseCacheManager();
