/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CandidateProfile, DatasetQAItem } from '../types';
import { SemanticIndex, normalizeTranscript } from './semanticIndex';

export interface MatchResult {
  matched: boolean;
  similarity: number;
  answer: string | null;
  bestMatchId?: string;
}

let cachedSemanticIndex: SemanticIndex | null = null;

/**
 * Initializes and caches the global in-memory semantic index.
 * Ensures the index is built once and never rebuilt during the interview.
 */
export function initializeSemanticIndex(datasetEntries: DatasetQAItem[]): SemanticIndex {
  if (!cachedSemanticIndex) {
    console.log(`Building in-memory semantic index with ${datasetEntries.length} entries...`);
    cachedSemanticIndex = new SemanticIndex(datasetEntries);
  }
  return cachedSemanticIndex;
}

/**
 * Gets the cached semantic index, or builds it if not yet initialized.
 */
export function getCachedSemanticIndex(datasetEntries: DatasetQAItem[]): SemanticIndex {
  if (!cachedSemanticIndex) {
    cachedSemanticIndex = new SemanticIndex(datasetEntries);
  }
  return cachedSemanticIndex;
}

/**
 * Manually sets the global semantic index instance.
 */
export function setCachedSemanticIndex(index: SemanticIndex) {
  cachedSemanticIndex = index;
}

/**
 * Calculates string similarity using Levenshtein distance normalized by length.
 */
function calculateSimilarity(str1: string, str2: string): number {
  const s1 = normalizeTranscript(str1);
  const s2 = normalizeTranscript(str2);

  if (s1 === s2) return 1.0;
  if (!s1 || !s2) return 0.0;

  const m = s1.length;
  const n = s2.length;
  
  // Initialize Levenshtein matrix
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,    // deletion
          dp[i][j - 1] + 1,    // insertion
          dp[i - 1][j - 1] + 1 // substitution
        );
      }
    }
  }

  const distance = dp[m][n];
  const maxLength = Math.max(m, n);
  return (maxLength - distance) / maxLength;
}

/**
 * Personalizes an answer template with variables from the Candidate Profile.
 * Replaces both standard and snake_case style placeholder tokens.
 */
function personalizeAnswer(template: string, profile: CandidateProfile | null): string {
  if (!profile) {
    // If no candidate profile is supplied, scrub off the double-curly delimiters gracefully
    return template.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, "my profile info");
  }

  let result = template;

  const primaryProject = profile.projects?.[0];

  // Map placeholders to profile properties
  const placeholderMap: Record<string, string> = {
    name: profile.name || 'Candidate',
    email: profile.email || '',
    phone: profile.phone || '',
    skills: (profile.skills || []).join(', ') || 'software engineering skills',
    experienceyears: (profile.experienceYears !== undefined) ? profile.experienceYears.toString() : 'some years',
    experience_years: (profile.experienceYears !== undefined) ? profile.experienceYears.toString() : 'some years',
    education: profile.education || 'Computer Science degree',
    bio: profile.bio || 'experienced software professional',
    projectname: primaryProject?.name || 'my latest enterprise project',
    project_name: primaryProject?.name || 'my latest enterprise project',
    projectdescription: primaryProject?.description || 'developing high performance platforms',
    project_description: primaryProject?.description || 'developing high performance platforms',
    projecttechstack: (primaryProject?.techStack || []).join(', ') || 'modern stacks',
    project_tech_stack: (primaryProject?.techStack || []).join(', ') || 'modern stacks',
    projectmetrics: primaryProject?.metricsOrOutcomes || 'improving efficiency and core response systems',
    project_metrics: primaryProject?.metricsOrOutcomes || 'improving efficiency and core response systems',
  };

  // Perform dynamic replacement case-insensitively for keys
  result = result.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key) => {
    const lookupKey = key.toLowerCase();
    if (lookupKey in placeholderMap) {
      return placeholderMap[lookupKey];
    }
    return match; // Keep original if not matched
  });

  return result;
}

export type IntentType =
  | 'Definition'
  | 'Comparison'
  | 'Scenario'
  | 'Troubleshooting'
  | 'Behavioral'
  | 'Opinion'
  | 'HR'
  | 'Leadership';

/**
 * Classifies a text transcript into one of 8 distinct categories.
 */
export function classifyIntent(text: string): IntentType {
  const t = text.toLowerCase();

  const hasAny = (keywords: string[]) => keywords.some(kw => {
    if (kw.startsWith(' ') || kw.endsWith(' ')) {
      return t.includes(kw);
    }
    const escaped = kw.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    return new RegExp('\\b' + escaped + '\\b', 'i').test(t);
  });

  // 1. Comparison
  const comparisonKeywords = [
    'difference',
    'compare',
    'vs',
    'versus',
    'better than',
    'instead of',
    'pros and cons',
    'pros & cons',
    'contrast',
    'comparison',
    'differences',
    'advantages of'
  ];
  if (hasAny(comparisonKeywords)) {
    return 'Comparison';
  }

  // 2. Troubleshooting
  const troubleshootingKeywords = [
    'error',
    'fail',
    'failure',
    'failing',
    'debug',
    'issue',
    'crash',
    'wrong',
    'fix',
    'resolve',
    'broken',
    'troubleshoot',
    'exception',
    'not working',
    'cannot connect',
    'unable to',
    'invalid',
    'fails'
  ];
  if (hasAny(troubleshootingKeywords)) {
    return 'Troubleshooting';
  }

  // 3. Behavioral
  const behavioralKeywords = [
    'tell me about a time',
    'describe a situation',
    'have you ever',
    'past experience',
    'how did you handle',
    'mistake',
    'success',
    'time when you',
    'experienced',
    'dealt with'
  ];
  if (hasAny(behavioralKeywords) || t.includes('time when') || t.includes('describe a situation')) {
    return 'Behavioral';
  }

  // 4. Leadership
  const leadershipKeywords = [
    'lead',
    'leader',
    'leadership',
    'manager',
    'mentor',
    'mentoring',
    'coaching',
    'influence',
    'strategy',
    'vision',
    'guide',
    'delegate',
    'delegating',
    'coordinating',
    'inspired',
    'motivation'
  ];
  if (hasAny(leadershipKeywords)) {
    return 'Leadership';
  }

  // 5. HR
  const hrKeywords = [
    'salary',
    'team',
    'role',
    'background',
    'experience',
    'culture',
    'fit',
    'work ethic',
    'why should we hire',
    'weakness',
    'strength',
    'strengths',
    'weaknesses',
    'tell me about yourself',
    'expectations',
    'notice period',
    'career',
    'hobby',
    'hobbies',
    'introduce yourself',
    'goals',
    'five years'
  ];
  if (hasAny(hrKeywords) || t.includes('about yourself') || t.includes('should we hire')) {
    return 'HR';
  }

  // 6. Opinion
  const opinionKeywords = [
    'what do you think',
    'your opinion',
    'your thoughts',
    'do you prefer',
    'which is better',
    'why do you like',
    'favorite',
    'opinion on',
    'feel about',
    'recommend',
    'perspective'
  ];
  if (hasAny(opinionKeywords) || t.includes('your thoughts') || t.includes('do you prefer')) {
    return 'Opinion';
  }

  // 7. Scenario
  const scenarioKeywords = [
    'how would you',
    'what if',
    'scenario',
    'imagine',
    'design a',
    'how to architect',
    'suppose',
    'if you have to',
    'how do you handle',
    'what would you do',
    'how do we handle',
    'situation where'
  ];
  if (hasAny(scenarioKeywords) || t.includes('how would you') || t.includes('what would you')) {
    return 'Scenario';
  }

  // 8. Definition (default fallback)
  return 'Definition';
}

interface TechDefinition {
  name: string;
  regex: RegExp;
}

const TECHS_LIST: TechDefinition[] = [
  { name: 'Docker', regex: /\bdocker(s)?\b/i },
  { name: 'Kubernetes', regex: /\b(kubernetes|k8s)\b/i },
  { name: 'Terraform', regex: /\bterraform\b/i },
  { name: 'Ansible', regex: /\bansible\b/i },
  { name: 'Git', regex: /\bgit\b/i },
  { name: 'Jenkins', regex: /\bjenkins\b/i },
  { name: 'Prometheus', regex: /\bprometheus\b/i },
  { name: 'Grafana', regex: /\bgrafana\b/i },
  { name: 'Linux', regex: /\blinux\b/i },
  { name: 'AWS', regex: /\baws\b/i },
  { name: 'Azure', regex: /\bazure\b/i },
  { name: 'GCP', regex: /\bgcp\b/i },
  { name: 'CI/CD', regex: /\b(ci[\s/-]?cd|cicd)\b/i }
];

export function detectTechnologies(text: string): string[] {
  if (!text) return [];
  const detected: string[] = [];
  for (const tech of TECHS_LIST) {
    if (tech.regex.test(text)) {
      detected.push(tech.name);
    }
  }
  return detected;
}

export function getIntentTechnologies(entry: DatasetQAItem): string[] {
  const combinedText = [
    entry.question || '',
    ...(entry.variations || []),
    ...(entry.keywords || []),
    ...(entry.aliases || [])
  ].join(' ');
  return detectTechnologies(combinedText);
}

function logSelection(
  queryText: string,
  detectedIntent: string,
  matchedIntent: string,
  similarity: number,
  reason: string,
  selectedEntry: DatasetQAItem | null
) {
  console.log(`[DATASET MATCH LOG][${new Date().toISOString()}]
--------------------------------------------------
Query: "${queryText}"
Detected Intent: ${detectedIntent}
Matched Intent: ${matchedIntent}
Similarity: ${similarity.toFixed(4)}
Reason for selection: ${reason}
Selected Entry: ${selectedEntry ? `"${selectedEntry.question}" (ID: ${selectedEntry.id})` : 'None (Fallback to AI)'}
--------------------------------------------------`);
}

/**
 * Matches an incoming spoken question text against a dataset of Q&As.
 * Strictly requires compatibility of both Intent and Co-occurring Technologies.
 */
export async function matchQuestionInDataset(
  questionText: string,
  candidateProfile: CandidateProfile | null,
  datasetEntries: DatasetQAItem[],
  similarityThreshold = 0.92
): Promise<MatchResult> {
  if (!questionText.trim() || datasetEntries.length === 0) {
    return { matched: false, similarity: 0, answer: null };
  }

  const queryTechs = detectTechnologies(questionText);
  const queryIntent = classifyIntent(questionText);

  // Validator helper function
  function validateCandidate(candidate: DatasetQAItem, rawSimilarity: number): { valid: boolean; reason: string } {
    // 1. Intent Match Check
    const candidateIntent = classifyIntent(candidate.question);
    if (queryIntent !== candidateIntent) {
      return { 
        valid: false, 
        reason: `Intent mismatch: query is "${queryIntent}" but candidate is "${candidateIntent}"` 
      };
    }

    // 2. Technology Co-occurrence Check
    if (queryTechs.length >= 1) {
      const candidateTechs = getIntentTechnologies(candidate);
      if (candidateTechs.length > 0) {
        const hasOverlap = queryTechs.some(tech => candidateTechs.includes(tech));
        if (!hasOverlap) {
          return {
            valid: false,
            reason: `Technology mismatch: query has [${queryTechs.join(', ')}] but candidate has [${candidateTechs.join(', ')}]`
          };
        }
      }
      if (queryTechs.length >= 2) {
        const missingTechs = queryTechs.filter(tech => !candidateTechs.includes(tech));
        if (missingTechs.length > 0) {
          return {
            valid: false,
            reason: `Missing co-occurring technologies: [${missingTechs.join(', ')}] not found in candidate`
          };
        }
      }
    }

    // 3. Similarity Threshold Check
    if (rawSimilarity < similarityThreshold) {
      return {
        valid: false,
        reason: `Similarity score (${rawSimilarity.toFixed(4)}) is below threshold (${similarityThreshold})`
      };
    }

    return { valid: true, reason: 'Valid match' };
  }

  // 1. Try local in-memory SemanticIndex (built once on startup)
  try {
    const index = getCachedSemanticIndex(datasetEntries);
    const searchResult = index.search(questionText);
    if (searchResult.bestMatch) {
      const validation = validateCandidate(searchResult.bestMatch, searchResult.similarity);
      
      logSelection(
        questionText,
        queryIntent,
        classifyIntent(searchResult.bestMatch.question),
        searchResult.similarity,
        validation.valid ? 'Selected via local SemanticIndex' : `Rejected local SemanticIndex candidate: ${validation.reason}`,
        validation.valid ? searchResult.bestMatch : null
      );

      if (validation.valid) {
        const personalized = personalizeAnswer(searchResult.bestMatch.answerTemplate, candidateProfile);
        return {
          matched: true,
          similarity: searchResult.similarity,
          answer: personalized,
          bestMatchId: searchResult.bestMatch.id
        };
      }
    }
  } catch (err) {
    console.warn('Local SemanticIndex search failed, falling back:', err);
  }

  // 2. Try real embedding-based semantic cosine similarity on the server
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    try {
      const oKey = localStorage.getItem('OPENAI_API_KEY') || localStorage.getItem('openai_api_key');
      if (oKey) headers['x-openai-api-key'] = oKey;
    } catch (e) {}
    try {
      const gKey = localStorage.getItem('GEMINI_API_KEY') || localStorage.getItem('gemini_api_key');
      if (gKey) headers['x-gemini-api-key'] = gKey;
    } catch (e) {}

    const response = await fetch('/api/dataset/match', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        questionText,
        datasetEntries,
        similarityThreshold
      })
    });

    if (response.ok) {
      const data = await response.json();
      if (data.success && data.bestMatchId) {
        const bestMatch = datasetEntries.find(item => item.id === data.bestMatchId);
        if (bestMatch) {
          const validation = validateCandidate(bestMatch, data.similarity);

          logSelection(
            questionText,
            queryIntent,
            classifyIntent(bestMatch.question),
            data.similarity,
            validation.valid ? 'Selected via server Embedding-based search' : `Rejected server embedding candidate: ${validation.reason}`,
            validation.valid ? bestMatch : null
          );

          if (validation.valid) {
            const personalized = personalizeAnswer(bestMatch.answerTemplate, candidateProfile);
            return {
              matched: true,
              similarity: data.similarity,
              answer: personalized,
              bestMatchId: bestMatch.id
            };
          }
        }
      }
    }
  } catch (err) {
    console.warn('Embedding-based dataset match failed, falling back to local fuzzy Levenshtein matcher:', err);
  }

  // 3. Fallback: Synchronous Levenshtein Fuzzy Matcher
  const normalizedInput = normalizeTranscript(questionText);
  
  let bestFuzzyMatch: DatasetQAItem | null = null;
  let highestFuzzySimilarity = 0;

  for (const entry of datasetEntries) {
    const normalizedEntryQuestion = normalizeTranscript(entry.question);
    
    // Exact match check
    if (normalizedInput === normalizedEntryQuestion) {
      bestFuzzyMatch = entry;
      highestFuzzySimilarity = 1.0;
      break;
    }

    // Fuzzy similarity check
    const similarity = calculateSimilarity(normalizedInput, normalizedEntryQuestion);
    if (similarity > highestFuzzySimilarity) {
      highestFuzzySimilarity = similarity;
      bestFuzzyMatch = entry;
    }
  }

  if (bestFuzzyMatch) {
    const validation = validateCandidate(bestFuzzyMatch, highestFuzzySimilarity);

    logSelection(
      questionText,
      queryIntent,
      classifyIntent(bestFuzzyMatch.question),
      highestFuzzySimilarity,
      validation.valid ? 'Selected via local Levenshtein matcher' : `Rejected Levenshtein candidate: ${validation.reason}`,
      validation.valid ? bestFuzzyMatch : null
    );

    if (validation.valid) {
      const personalized = personalizeAnswer(bestFuzzyMatch.answerTemplate, candidateProfile);
      return {
        matched: true,
        similarity: highestFuzzySimilarity,
        answer: personalized,
        bestMatchId: bestFuzzyMatch.id
      };
    }
  }

  // 4. Default Fallback if no method found a valid match satisfying intent & co-occurrence
  logSelection(
    questionText,
    queryIntent,
    'None',
    0,
    'No dataset match satisfied both the Intent compatibility and Technology co-occurrence rules.',
    null
  );

  return {
    matched: false,
    similarity: 0,
    answer: null,
    bestMatchId: undefined
  };
}
