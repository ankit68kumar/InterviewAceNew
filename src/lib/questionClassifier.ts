/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ClassificationResult {
  isQuestion: boolean;
  confidence: number;
  category: 'technical' | 'behavioral' | 'hr' | 'followup' | 'statement' | 'greeting' | 'filler';
  normalizedQuestion: string;
}

/**
 * Classifies interview transcripts using robust heuristic scoring and keyword analysis.
 * Does not rely solely on question marks. Handles imperatives (e.g., "Tell me about yourself")
 * and filters out greetings, statements, and fillers.
 * Supports contextual follow-up detection based on previous questions.
 */
export function classifyTranscript(text: string, previousQuestions: string[] = []): ClassificationResult {
  const trimmed = text.trim();
  const cleaned = trimmed.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").replace(/\s{2,}/g, " ");
  
  const hasQuestionMark = trimmed.endsWith('?');
  const wordCount = cleaned.split(' ').filter(Boolean).length;

  // 0. CANDIDATE RESPONSE DETECTOR (Ignore candidate's own explanations/replies)
  const candidatePatterns = [
    /^(i did|i have|i am|in my previous|for my project|so i decided|we used|we built|my team|i worked on|in my experience|i think|i believe|for me|my approach|usually i|i would say|as a developer|yes i have|no i havent|that is how i|when i was|my last role)/i
  ];
  const isCandidateResponse = candidatePatterns.some(pattern => pattern.test(cleaned));
  
  // We classify candidate speaking patterns as statements so they are ignored by the pipeline
  if (isCandidateResponse && !cleaned.includes("what do you") && !cleaned.includes("how do you") && !cleaned.includes("can you explain")) {
    return {
      isQuestion: false,
      confidence: 0.96,
      category: 'statement',
      normalizedQuestion: ''
    };
  }

  // 1. GREETING CHECK
  const greetingPatterns = [
    /^hello/i, /^hi\b/i, /^hey\b/i, /^good morning/i, /^good afternoon/i, /^good evening/i,
    /^howdy/i, /^welcome/i, /^nice to meet/i, /^pleasure to meet/i, /^how are you/i
  ];
  const isGreeting = greetingPatterns.some(pattern => pattern.test(cleaned));
  if (isGreeting && wordCount <= 6) {
    return {
      isQuestion: false,
      confidence: 0.95,
      category: 'greeting',
      normalizedQuestion: ''
    };
  }

  // 2. FILLER CHECK
  const fillerWords = new Set([
    'ok', 'okay', 'got it', 'makes sense', 'understood', 'perfect', 'great', 'cool', 
    'awesome', 'sure', 'alright', 'uh', 'um', 'hmm', 'yeah', 'yep', 'yes', 'no', 'right'
  ]);
  const isSingleFiller = wordCount <= 3 && (fillerWords.has(cleaned) || /^(ok|okay|got it|makes sense|understood|perfect|great|cool|awesome|sure|alright|uh|um|hmm|yeah|yep|yes|no|right)\b/i.test(cleaned));
  if (isSingleFiller) {
    return {
      isQuestion: false,
      confidence: 0.98,
      category: 'filler',
      normalizedQuestion: ''
    };
  }

  // 3. QUESTION HEURISTICS & KEYWORDS
  const questionIndicators = [
    /^what/i, /^how/i, /^why/i, /^where/i, /^who/i, /^when/i, /^which/i, /^whose/i, /^whom/i,
    /^can you/i, /^could you/i, /^would you/i, /^should we/i, /^do you/i, /^did you/i, /^have you/i,
    /^is there/i, /^are you/i, /^does this/i, /^will it/i,
    /^tell me about/i, /^walk me through/i, /^explain/i, /^describe/i, /^give me an/i, /^how would you/i,
    /^what are the/i, /^what is/i, /^how do we/i, /^elaborate on/i, /^can you share/i
  ];

  const contextualQuestionIndicator =
    /\b(?:walk me through|tell me about|explain|describe|how would you|what would you|when would you|when should you|how do you)\b/i.test(cleaned);
  const matchIndicator = questionIndicators.some(pattern => pattern.test(cleaned)) || contextualQuestionIndicator;
  
  // Calculate question probability
  let questionScore = 0;
  if (matchIndicator) questionScore += 0.5;
  if (hasQuestionMark) questionScore += 0.4;
  if (cleaned.includes("tell me") || cleaned.includes("walk me through") || cleaned.includes("explain to me")) {
    questionScore += 0.3;
  }
  
  // A lone word longer than a few characters is often a truncated technical term
  // (e.g. speech recognition clipping "what is polymorphism" down to just "morphism").
  // Treat these as valid single-word follow-up questions instead of rejecting them,
  // since dev interview copilots frequently receive partial technical term fragments.
  const isSingleTechnicalTerm = wordCount === 1 && cleaned.length >= 4;

  // High-level filter against long statements that are just explaining things
  const isQuestion = (questionScore >= 0.5 && wordCount >= 2) || isSingleTechnicalTerm;

  if (!isQuestion) {
    return {
      isQuestion: false,
      confidence: 0.85,
      category: 'statement',
      normalizedQuestion: ''
    };
  }

  // 4. CATEGORY CLASSIFICATION (FOR QUESTIONS)
  let technicalScore = 0;
  let behavioralScore = 0;
  let hrScore = 0;
  let followupScore = 0;

  // Technical keyword detection
  const techKeywords = [
    'kubernetes', 'docker', 'react', 'redux', 'sql', 'database', 'api', 'system', 'architecture',
    'performance', 'scaling', 'cache', 'microservices', 'git', 'ci/cd', 'concurrency', 'async',
    'promise', 'garbage collection', 'memory', 'algorithm', 'data structure', 'rest', 'graphql',
    'grpc', 'framework', 'cloud', 'aws', 'gcp', 'index', 'query', 'threading', 'latency', 'load balancer',
    'typescript', 'node', 'express', 'css', 'html', 'deployment', 'pipeline', 'devops', 'security', 'token'
  ];
  techKeywords.forEach(word => {
    if (cleaned.includes(word)) technicalScore += 1;
  });

  // Behavioral keyword detection
  const behavioralKeywords = [
    'conflict', 'disagreement', 'mistake', 'failure', 'success', 'situation', 'star', 'time you',
    'difficult customer', 'deadline', 'pressure', 'how did you handle', 'tell me about a time',
    'challenge', 'overcome', 'team', 'leader', 'manage', 'colleague', 'resolved', 'influence',
    'prioritize', 'difficult decision', 'growth', 'feedback', 'mistake', 'failed'
  ];
  behavioralKeywords.forEach(word => {
    if (cleaned.includes(word)) behavioralScore += 1;
  });

  // HR & Logistics keyword detection
  const hrKeywords = [
    'salary', 'compensation', 'package', 'visa', 'relocation', 'notice period', 'start date',
    'background check', 'expected', 'benefits', 'remote', 'hybrid', 'culture', 'values', 'align',
    'career goals', 'why do you want', 'why join', 'company', 'office', 'equity'
  ];
  hrKeywords.forEach(word => {
    if (cleaned.includes(word)) hrScore += 1;
  });

  // Follow-up keyword detection
  const followupKeywords = [
    'elaborate', 'go deeper', 'follow up', 'clarify', 'add to that', 'expand on',
    'why did you choose', 'instead of', 'earlier you mentioned', 'regarding that',
    'what about', 'could you explain more'
  ];
  followupKeywords.forEach(word => {
    if (cleaned.includes(word)) followupScore += 1;
  });

  // Contextual Follow-up checking based on previousQuestions history
  if (previousQuestions && previousQuestions.length > 0) {
    const lastQuestion = previousQuestions[previousQuestions.length - 1].toLowerCase();
    
    // Check if last question was about Kubernetes, and current is about Pods or container concepts
    const isK8sContext = lastQuestion.includes('kubernetes') || lastQuestion.includes('k8s');
    const isK8sFollowup = isK8sContext && (
      cleaned.includes('pod') || 
      cleaned.includes('container') || 
      cleaned.includes('service') || 
      cleaned.includes('replica') || 
      cleaned.includes('deployment') ||
      cleaned.includes('node')
    );

    // Check if last question was about project, and current is about challenges, role, or team
    const isProjectContext = lastQuestion.includes('project') || lastQuestion.includes('experience') || lastQuestion.includes('portfolio') || lastQuestion.includes('work');
    const isProjectFollowup = isProjectContext && (
      cleaned.includes('challenge') || 
      cleaned.includes('faced') || 
      cleaned.includes('problem') || 
      cleaned.includes('difficult') || 
      cleaned.includes('team') || 
      cleaned.includes('role') || 
      cleaned.includes('contribute') ||
      cleaned.includes('outcome')
    );

    // Check if last question was about Docker, and current is comparative, container-focused, or referencing Podman
    const isDockerContext = lastQuestion.includes('docker') || lastQuestion.includes('container');
    const isDockerFollowup = isDockerContext && (
      cleaned.includes('compare') || 
      cleaned.includes('podman') || 
      cleaned.includes('kubernetes') || 
      cleaned.includes('image') || 
      cleaned.includes('it') || 
      cleaned.includes('difference')
    );

    // Generic relative reference detection
    const hasRelativeReference = /\b(it|its|they|them|these|those|this|there|that|compare|difference|challenges|difficulty|faced)\b/i.test(cleaned);

    if (isK8sFollowup || isProjectFollowup || isDockerFollowup || hasRelativeReference) {
      followupScore += 3.0; // Boost follow-up score significantly to make it the dominant category
    }
  }

  // Determine final category based on highest score
  let finalCategory: 'technical' | 'behavioral' | 'hr' | 'followup' = 'technical'; // default to technical in a dev interview copilot
  let maxScore = Math.max(technicalScore, behavioralScore, hrScore, followupScore);

  if (maxScore > 0) {
    if (maxScore === followupScore) finalCategory = 'followup';
    else if (maxScore === technicalScore) finalCategory = 'technical';
    else if (maxScore === behavioralScore) finalCategory = 'behavioral';
    else if (maxScore === hrScore) finalCategory = 'hr';
  } else {
    // If no keywords matched, try mapping sentence starters
    if (/^(explain|kubernetes|how do you|what is|how does)/i.test(cleaned)) {
      finalCategory = 'technical';
    } else if (/^(tell me about a time|give me an example of a time|have you ever)/i.test(cleaned)) {
      finalCategory = 'behavioral';
    } else if (/^(what are your salary|when can you start|are you open to)/i.test(cleaned)) {
      finalCategory = 'hr';
    } else if (/^(can you elaborate|why did you|what about)/i.test(cleaned)) {
      finalCategory = 'followup';
    }
  }

  // Calculate normalized version (capitalize first word, ensure it ends with single question mark if it's a question)
  let normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  if (!normalized.endsWith('?')) {
    normalized += '?';
  }

  // Confidence is proportional to structural pattern matches
  const confidence = Math.min(0.7 + (maxScore * 0.05) + (hasQuestionMark ? 0.1 : 0), 0.99);

  return {
    isQuestion: true,
    confidence,
    category: finalCategory,
    normalizedQuestion: normalized
  };
}
