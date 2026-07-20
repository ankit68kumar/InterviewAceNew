/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Mic, 
  MicOff, 
  Lock, 
  Unlock, 
  Trash2, 
  Sparkles, 
  Brain, 
  Cpu, 
  AlertCircle, 
  Loader2, 
  CheckCircle2, 
  User, 
  Clock, 
  Plus, 
  X, 
  ChevronDown, 
  ChevronUp, 
  Upload, 
  FileText, 
  Database,
  HelpCircle,
  Volume2,
  Info,
  Check,
  Send,
  Sliders,
  Eye,
  EyeOff,
  Settings,
  Briefcase
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useInterviewCopilot } from './hooks/useInterviewCopilot';
import { SetupPage } from './components/SetupPage';
import TranscriptStream, { TranscriptStreamRef } from './components/TranscriptStream';
import AnswerPanel, { PanelId } from './components/AnswerPanel';
import { PerformanceDashboard } from './components/PerformanceDashboard';
import { ConversationMemoryPanel } from './components/ConversationMemoryPanel';
import { CandidateProfile, DatasetQAItem, TranscriptItem } from './types';

// Cast components to any to avoid strict JSX type incompatibility in some build environments
const AnswerPanelComponent = AnswerPanel as any;
const TranscriptStreamComponent = TranscriptStream as any;

export default function App() {
  // -------------------------------------------------------------
  // Copilot State & Integration Hook
  // -------------------------------------------------------------
  const {
    panels,
    processQuestion,
    updateStreamingTranscript,
    lockPanel,
    unlockPanel,
    clearPanel,
    isReadingAnswer,
    setIsReadingAnswer
  } = useInterviewCopilot();

  const transcriptRef = useRef<TranscriptStreamRef>(null);

  // -------------------------------------------------------------
  // Local States: Dashboard Management
  // -------------------------------------------------------------
  const [currentPage, setCurrentPage] = useState<'setup' | 'dashboard'>('setup');
  const [isListeningState, setIsListeningState] = useState(false);
  const [selectedControlPanelId, setSelectedControlPanelId] = useState<PanelId>('panel-A');
  const [previousQuestions, setPreviousQuestions] = useState<string[]>([]);
  const [manualInputText, setManualInputText] = useState('');
  const [isProcessingManual, setIsProcessingManual] = useState(false);

  // Collapsible containers (preserved for reference if needed)
  const [isProfileOpen, setIsProfileOpen] = useState(true);
  const [isJobOpen, setIsJobOpen] = useState(false);
  const [isDatasetOpen, setIsDatasetOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(true);

  // Pipeline Settings
  const [similarityThreshold, setSimilarityThreshold] = useState(0.92);
  const [aiModel, setAiModel] = useState('gemini-3.5-flash');
  const [autoLockAnswers, setAutoLockAnswers] = useState(false);
  const [answerLength, setAnswerLength] = useState<'concise' | 'medium' | 'detailed'>('concise');

  // Candidate Profile fields
  const [candidateName, setCandidateName] = useState('Alex Mercer');
  const [experienceYears, setExperienceYears] = useState(5);
  const [skillsInput, setSkillsInput] = useState('React, TypeScript, Tailwind CSS, Node.js, Express, Go, Redis');
  const [currentRole, setCurrentRole] = useState('Senior Software Engineer');
  const [bioText, setBioText] = useState('Versatile engineering lead with 5+ years shipping performant, user-centric React architectures and reliable microservices.');

  // Job Description
  const [jobDescription, setJobDescription] = useState(
    `We are seeking a Senior Frontend Engineer to build interactive next-generation user interfaces. Candidates should have rich experience in React, TypeScript, and modern styling solutions. Experience with high-performance real-time streaming, speech recognition, or AI integrations is a major plus.`
  );

  // Resume Upload & Extraction State
  const [uploadedResume, setUploadedResume] = useState<{
    name: string;
    size: string;
    type: string;
    uploadedAt: string;
  } | null>({
    name: 'alex_mercer_senior_engineer_resume.pdf',
    size: '142 KB',
    type: 'application/pdf',
    uploadedAt: 'June 2026'
  });
  const [isDraggingResume, setIsDraggingResume] = useState(false);
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Local Dataset entries (for over 92% similarity matching)
  const [datasetEntries, setDatasetEntries] = useState<DatasetQAItem[]>([
    {
      id: 'qa-1',
      category: 'Technical',
      question: 'What is your experience with React and hooks?',
      keywords: ['react', 'hooks', 'experience', 'frontend'],
      answerTemplate: 'I have over 5 years of professional experience building React apps. I use hooks extensively, including custom hooks to encapsulate reusable stateful logic, and I optimize component rendering using useMemo, useCallback, and React.memo.',
      difficulty: 'Intermediate'
    },
    {
      id: 'qa-2',
      category: 'Technical',
      question: 'How do you optimize web application performance?',
      keywords: ['optimize', 'performance', 'performance', 'lighthouse', 'speed'],
      answerTemplate: 'I start by profiling using Lighthouse and Chrome DevTools. Key strategies include dynamic code-splitting via React.lazy/dynamic imports, optimizing images, utilizing efficient CSS, minimizing bundle sizes, and implementing strict caching policies.',
      difficulty: 'Advanced'
    },
    {
      id: 'qa-3',
      category: 'Behavioral',
      question: 'Tell me about a time you handled a difficult technical challenge.',
      keywords: ['difficult', 'technical', 'challenge', 'solved', 'problem'],
      answerTemplate: 'In my previous project, we faced major performance lag during real-time data streaming. I implemented virtualized lists to only render visible rows and set up a web worker to offload heavy calculations from the main UI thread, reducing frame drops to 0.',
      difficulty: 'Intermediate'
    }
   ]);

  // Loading state for the production-grade dataset
  const [isDatasetLoading, setIsDatasetLoading] = useState(true);
  const [datasetLoadProgress, setDatasetLoadProgress] = useState(0);
  const [datasetLoadStatusText, setDatasetLoadStatusText] = useState('Initializing local database...');

  // Dataset form state
  const [newQuestionText, setNewQuestionText] = useState('');
  const [newAnswerText, setNewAnswerText] = useState('');
  const [newCategory, setNewCategory] = useState('Technical');
  const [showAddSuccess, setShowAddSuccess] = useState(false);

  // -------------------------------------------------------------
  // API Key Management State & Handlers
  // -------------------------------------------------------------
  const [openaiKeyInput, setOpenaiKeyInput] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [showOpenaiKey, setShowOpenaiKey] = useState(false);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [openaiConfigured, setOpenaiConfigured] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Load keys and all other setup values from localStorage on mount
  useEffect(() => {
    const oKey = localStorage.getItem('OPENAI_API_KEY') || localStorage.getItem('openai_api_key') || '';
    const gKey = localStorage.getItem('GEMINI_API_KEY') || localStorage.getItem('gemini_api_key') || '';
    setOpenaiKeyInput(oKey);
    setGeminiKeyInput(gKey);
    setOpenaiConfigured(!!oKey);
    setGeminiConfigured(!!gKey);

    const savedName = localStorage.getItem('co_pilot_candidate_name');
    if (savedName !== null) setCandidateName(savedName);

    const savedExperience = localStorage.getItem('co_pilot_experience_years');
    if (savedExperience !== null) setExperienceYears(Number(savedExperience) || 0);

    const savedSkills = localStorage.getItem('co_pilot_skills');
    if (savedSkills !== null) setSkillsInput(savedSkills);

    const savedRole = localStorage.getItem('co_pilot_current_role');
    if (savedRole !== null) setCurrentRole(savedRole);

    const savedBio = localStorage.getItem('co_pilot_bio');
    if (savedBio !== null) setBioText(savedBio);

    const savedResume = localStorage.getItem('co_pilot_uploaded_resume');
    if (savedResume !== null) {
      try {
        setUploadedResume(JSON.parse(savedResume));
      } catch (e) {
        console.error('Error parsing saved resume', e);
      }
    }

    const savedJobDescription = localStorage.getItem('co_pilot_job_description');
    if (savedJobDescription !== null) setJobDescription(savedJobDescription);

    const savedThreshold = localStorage.getItem('co_pilot_similarity_threshold');
    if (savedThreshold !== null) setSimilarityThreshold(Number(savedThreshold) || 0.92);

    const savedModel = localStorage.getItem('co_pilot_ai_model');
    if (savedModel !== null) setAiModel(savedModel);

    const savedAutoLock = localStorage.getItem('co_pilot_auto_lock');
    if (savedAutoLock !== null) setAutoLockAnswers(savedAutoLock === 'true');

    const savedAnswerLength = localStorage.getItem('co_pilot_answer_length');
    if (savedAnswerLength !== null) setAnswerLength(savedAnswerLength as 'concise' | 'medium' | 'detailed');
  }, []);

  // Load and index the production-grade dataset on startup
  useEffect(() => {
    async function loadAllDatasets() {
      setIsDatasetLoading(true);
      setDatasetLoadProgress(0);
      setDatasetLoadStatusText('Preparing local matching index...');

      try {
        // Use Vite's Glob import to find all JSON files in the datasets directory
        const datasetModules = (import.meta as any).glob('/src/data/datasets/*.json');
        const keys = Object.keys(datasetModules);
        const totalCategories = keys.length;
        
        let loadedEntries: DatasetQAItem[] = [];

        if (totalCategories === 0) {
          console.warn('No dataset files found in /src/data/datasets/');
          setIsDatasetLoading(false);
          return;
        }

        for (let i = 0; i < totalCategories; i++) {
          const key = keys[i];
          // Get category name from filename, e.g., 'system_design' from '/src/data/datasets/system_design.json'
          const filename = key.split('/').pop() || '';
          const categoryName = filename.replace('.json', '').replace('_', ' ').toUpperCase();
          
          setDatasetLoadStatusText(`Loading ${categoryName} datasets...`);
          setDatasetLoadProgress(Math.round((i / totalCategories) * 100));

          // Resolve/Import the module
          const module = (await datasetModules[key]()) as any;
          const items = module.default || module;
          
          if (Array.isArray(items)) {
            loadedEntries = [...loadedEntries, ...items];
          }
          
          // Introduce a tiny, realistic delay so the loading progress is visually pleasing and reliable
          await new Promise(resolve => setTimeout(resolve, 30));
        }

        setDatasetLoadProgress(100);
        setDatasetLoadStatusText('Optimizing semantic search index...');

        // Now load custom entries from localStorage
        const savedDataset = localStorage.getItem('co_pilot_dataset_entries');
        if (savedDataset !== null) {
          try {
            const parsedCustom: DatasetQAItem[] = JSON.parse(savedDataset);
            // Append any custom ones that aren't already in the loadedEntries (by ID)
            const loadedIds = new Set(loadedEntries.map(item => item.id));
            const uniqueCustom = parsedCustom.filter(item => !loadedIds.has(item.id));
            loadedEntries = [...loadedEntries, ...uniqueCustom];
          } catch (e) {
            console.error('Error parsing saved custom dataset', e);
          }
        }

        // Set state
        setDatasetEntries(loadedEntries);

        // Build the in-memory semantic index once
        const { initializeSemanticIndex } = await import('./lib/datasetMatcher');
        initializeSemanticIndex(loadedEntries);

        setDatasetLoadStatusText('Local semantic matching engine is active!');
        console.log(`Successfully loaded and indexed ${loadedEntries.length} items across ${totalCategories} domains.`);
        
        // Hide loading after a short success display
        setTimeout(() => {
          setIsDatasetLoading(false);
        }, 500);

      } catch (err) {
        console.error('Failed to load local datasets on startup:', err);
        setDatasetLoadStatusText('Error loading database. Falling back to default list.');
        setIsDatasetLoading(false);
      }
    }

    loadAllDatasets();
  }, []);

  const handleStartInterview = () => {
    // Validate required fields
    const errors: string[] = [];
    if (!candidateName.trim()) errors.push('Candidate Name is required.');
    if (!currentRole.trim()) errors.push('Current Role is required.');
    if (!skillsInput.trim()) errors.push('Skills are required.');
    if (!jobDescription.trim()) errors.push('Job Description is required.');

    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);

    // Save all to localStorage
    localStorage.setItem('co_pilot_candidate_name', candidateName);
    localStorage.setItem('co_pilot_experience_years', experienceYears.toString());
    localStorage.setItem('co_pilot_skills', skillsInput);
    localStorage.setItem('co_pilot_current_role', currentRole);
    localStorage.setItem('co_pilot_bio', bioText);
    if (uploadedResume) {
      localStorage.setItem('co_pilot_uploaded_resume', JSON.stringify(uploadedResume));
    } else {
      localStorage.removeItem('co_pilot_uploaded_resume');
    }
    localStorage.setItem('co_pilot_job_description', jobDescription);
    localStorage.setItem('co_pilot_dataset_entries', JSON.stringify(datasetEntries));
    localStorage.setItem('co_pilot_similarity_threshold', similarityThreshold.toString());
    localStorage.setItem('co_pilot_ai_model', aiModel);
    localStorage.setItem('co_pilot_auto_lock', autoLockAnswers.toString());
    localStorage.setItem('co_pilot_answer_length', answerLength);

    // Save API keys as well
    const trimmedOpenai = openaiKeyInput.trim();
    const trimmedGemini = geminiKeyInput.trim();
    localStorage.setItem('OPENAI_API_KEY', trimmedOpenai);
    localStorage.setItem('GEMINI_API_KEY', trimmedGemini);
    setOpenaiConfigured(!!trimmedOpenai);
    setGeminiConfigured(!!trimmedGemini);

    setCurrentPage('dashboard');
  };

  const handleSaveKeys = () => {
    const trimmedOpenai = openaiKeyInput.trim();
    const trimmedGemini = geminiKeyInput.trim();
    localStorage.setItem('OPENAI_API_KEY', trimmedOpenai);
    localStorage.setItem('GEMINI_API_KEY', trimmedGemini);
    localStorage.removeItem('openai_api_key');
    localStorage.removeItem('gemini_api_key');
    
    setOpenaiConfigured(!!trimmedOpenai);
    setGeminiConfigured(!!trimmedGemini);
    setSaveSuccessMessage('API Keys Saved Successfully');
    setTimeout(() => setSaveSuccessMessage(''), 3000);
  };

  const handleClearKeys = () => {
    localStorage.removeItem('OPENAI_API_KEY');
    localStorage.removeItem('GEMINI_API_KEY');
    localStorage.removeItem('openai_api_key');
    localStorage.removeItem('gemini_api_key');
    setOpenaiKeyInput('');
    setGeminiKeyInput('');
    setOpenaiConfigured(false);
    setGeminiConfigured(false);
    setSaveSuccessMessage('API Keys cleared!');
    setTimeout(() => setSaveSuccessMessage(''), 3000);
  };

  const handleSaveOpenaiKey = () => {
    const trimmed = openaiKeyInput.trim();
    localStorage.setItem('OPENAI_API_KEY', trimmed);
    localStorage.removeItem('openai_api_key');
    setOpenaiConfigured(!!trimmed);
    setSaveSuccessMessage('API Keys Saved Successfully');
    setTimeout(() => setSaveSuccessMessage(''), 3000);
  };

  const handleSaveGeminiKey = () => {
    const trimmed = geminiKeyInput.trim();
    localStorage.setItem('GEMINI_API_KEY', trimmed);
    localStorage.removeItem('gemini_api_key');
    setGeminiConfigured(!!trimmed);
    setSaveSuccessMessage('API Keys Saved Successfully');
    setTimeout(() => setSaveSuccessMessage(''), 3000);
  };

  // -------------------------------------------------------------
  // Computed Candidate Profile Object
  // -------------------------------------------------------------
  const getCandidateProfile = useCallback((): CandidateProfile => {
    return {
      name: candidateName,
      email: 'alex.mercer@gmail.com',
      phone: '+1 (555) 019-2834',
      skills: skillsInput.split(',').map(s => s.trim()).filter(Boolean),
      experienceYears: Number(experienceYears) || 0,
      education: 'B.S. in Computer Science',
      projects: [
        {
          name: 'Real-time Analytics Dashboard',
          description: 'A low-latency dashboard processing continuous streaming events.',
          techStack: ['React', 'TypeScript', 'Tailwind', 'WebSocket'],
          metricsOrOutcomes: 'Improved load speed by 40% and reduced CPU usage by 25%.'
        }
      ],
      bio: bioText,
      rawResumeText: `Alex Mercer - ${currentRole}. Experience: ${experienceYears} years. Skills: ${skillsInput}. Bio: ${bioText}. Job interest: ${jobDescription}`
    };
  }, [candidateName, experienceYears, skillsInput, currentRole, bioText, jobDescription]);

  // -------------------------------------------------------------
  // Resume File Drag & Drop & ATS Extraction Handlers
  // -------------------------------------------------------------
  const processResumeFile = async (file: File) => {
    setIsParsingResume(true);
    setParseError(null);
    
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const dataUrl = reader.result as string;
          const commaIdx = dataUrl.indexOf(',');
          if (commaIdx === -1) {
            throw new Error('Invalid file content format.');
          }
          const base64 = dataUrl.substring(commaIdx + 1);
          const mimeType = file.type || 'application/pdf';

          const headers: Record<string, string> = {
            'Content-Type': 'application/json'
          };
          const oKey = localStorage.getItem('OPENAI_API_KEY') || localStorage.getItem('openai_api_key');
          if (oKey) headers['x-openai-api-key'] = oKey;
          const gKey = localStorage.getItem('GEMINI_API_KEY') || localStorage.getItem('gemini_api_key');
          if (gKey) headers['x-gemini-api-key'] = gKey;

          const response = await fetch('/api/resume/parse', {
            method: 'POST',
            headers,
            body: JSON.stringify({ base64, mimeType })
          });

          if (!response.ok) {
            throw new Error(`ATS parsing server returned error status: ${response.status}`);
          }

          const data = await response.json();
          if (data.success && data.profile) {
            const profile = data.profile;
            if (profile.name) setCandidateName(profile.name);
            if (profile.experienceYears !== undefined) setExperienceYears(Number(profile.experienceYears) || 5);
            if (Array.isArray(profile.skills) && profile.skills.length > 0) setSkillsInput(profile.skills.join(', '));
            if (profile.bio) setBioText(profile.bio);
            
            setUploadedResume({
              name: file.name,
              size: file.size > 1024 * 1024 
                ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                : `${Math.round(file.size / 1024)} KB`,
              type: mimeType,
              uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            });
          } else {
            throw new Error(data.error || 'The profile structure could not be parsed.');
          }
        } catch (innerErr: any) {
          console.error('Error processing parsed data:', innerErr);
          setParseError(innerErr.message || 'ATS Parse failed.');
        } finally {
          setIsParsingResume(false);
        }
      };
      reader.onerror = () => {
        setParseError('Failed to read document contents.');
        setIsParsingResume(false);
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      console.error('Error in processResumeFile:', err);
      setParseError(err.message || 'ATS Extraction failed.');
      setIsParsingResume(false);
    }
  };

  // -------------------------------------------------------------
  // Pipeline Syncing and Handlers
  // -------------------------------------------------------------
  const handleTranscriptAdded = useCallback(async (item: TranscriptItem) => {
    if (!item.text || !item.text.trim()) return;

    try {
      console.log('Detected final transcript segment. Running through Copilot classifier...');
      const profile = getCandidateProfile();
      const jobDescObj = {
        title: currentRole,
        companyName: 'Target Company',
        requiredSkills: skillsInput.split(',').map(s => s.trim()).filter(Boolean),
        targetStack: [],
        descriptionText: jobDescription
      };
      
      const copilotSettings = {
        similarityThreshold,
        aiModel,
        autoLockAnswers,
        answerLength
      };

      // Invoke processQuestion pipeline
      const res = await processQuestion(
        item.text,
        profile,
        datasetEntries,
        previousQuestions,
        jobDescObj,
        copilotSettings,
        false,
        item.rawText
      );

      if (res.success && res.panelId) {
        // Track in previousQuestions history (max 20)
        setPreviousQuestions(prev => {
          const updated = [...prev, item.text];
          if (updated.length > 20) {
            updated.shift();
          }
          return updated;
        });
      }
    } catch (error) {
      console.error('Failed to process transcript segment through Copilot:', error);
    }
  }, [getCandidateProfile, datasetEntries, previousQuestions, processQuestion, currentRole, skillsInput, jobDescription, similarityThreshold, aiModel, autoLockAnswers, answerLength]);

  const handleTranscriptStreaming = useCallback(async (text: string, isFinal: boolean) => {
    if (!text || !text.trim()) return;

    try {
      const profile = getCandidateProfile();
      const jobDescObj = {
        title: currentRole,
        companyName: 'Target Company',
        requiredSkills: skillsInput.split(',').map(s => s.trim()).filter(Boolean),
        targetStack: [],
        descriptionText: jobDescription
      };
      
      const copilotSettings = {
        similarityThreshold,
        aiModel,
        autoLockAnswers,
        answerLength
      };

      await updateStreamingTranscript(
        text,
        isFinal,
        profile,
        datasetEntries,
        previousQuestions,
        jobDescObj,
        copilotSettings
      );
    } catch (error) {
      console.error('Failed to stream pre-compute transcript:', error);
    }
  }, [getCandidateProfile, datasetEntries, previousQuestions, updateStreamingTranscript, currentRole, skillsInput, jobDescription, similarityThreshold, aiModel, autoLockAnswers, answerLength]);

  // Sync listening state dynamically with transcript stream
  const handleHistoryChange = useCallback((history: TranscriptItem[]) => {
    if (transcriptRef.current) {
      setIsListeningState(transcriptRef.current.isListening());
    }
  }, []);

  // Sync status interval checks
  useEffect(() => {
    const timer = setInterval(() => {
      if (transcriptRef.current) {
        setIsListeningState(transcriptRef.current.isListening());
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // -------------------------------------------------------------
  // Control Bar Action Triggers
  // -------------------------------------------------------------
  const triggerStartListening = () => {
    if (transcriptRef.current) {
      transcriptRef.current.startListening();
      setIsListeningState(true);
      setIsReadingAnswer(false);
    }
  };

  const triggerStopListening = () => {
    if (transcriptRef.current) {
      transcriptRef.current.stopListening();
      setIsListeningState(false);
    }
  };

  const triggerClearAllPanels = () => {
    if (window.confirm('Clear all panels back to listening mode?')) {
      clearPanel('panel-A');
      clearPanel('panel-B');
      clearPanel('panel-C');
    }
  };

  const triggerLockPanel = () => {
    lockPanel(selectedControlPanelId);
  };

  const triggerUnlockPanel = () => {
    unlockPanel(selectedControlPanelId);
  };

  const handleToggleLock = (id: PanelId) => {
    const p = panels.find(item => item.id === id);
    if (!p) return;
    if (p.isLocked) {
      unlockPanel(id);
    } else {
      lockPanel(id);
    }
  };

  // -------------------------------------------------------------
  // Simulated / Manual Question Entry
  // -------------------------------------------------------------
  const handleManualQuestionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInputText || !manualInputText.trim() || isProcessingManual) return;

    const textToSubmit = manualInputText.trim();
    console.log(`[DEBUG LOG][${new Date().toISOString()}] Stage 1: User submits question. Input text: "${textToSubmit}"`);
    setIsProcessingManual(true);
    setManualInputText('');

    try {
      const profile = getCandidateProfile();
      const jobDescObj = {
        title: currentRole,
        companyName: 'Target Company',
        requiredSkills: skillsInput.split(',').map(s => s.trim()).filter(Boolean),
        targetStack: [],
        descriptionText: jobDescription
      };

      const copilotSettings = {
        similarityThreshold,
        aiModel,
        autoLockAnswers,
        answerLength
      };

      await processQuestion(
        textToSubmit,
        profile,
        datasetEntries,
        previousQuestions,
        jobDescObj,
        copilotSettings,
        true
      );

      setPreviousQuestions(prev => {
        const updated = [...prev, textToSubmit];
        if (updated.length > 20) {
          updated.shift();
        }
        return updated;
      });
    } catch (error) {
      console.error('Error simulating manual question:', error);
    } finally {
      setIsProcessingManual(false);
    }
  };

  // -------------------------------------------------------------
  // Local Dataset Handlers
  // -------------------------------------------------------------
  const handleAddDatasetItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText.trim() || !newAnswerText.trim()) return;

    const keywords = newQuestionText.trim().toLowerCase()
      .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "")
      .split(/\s+/)
      .filter(w => w.length > 2);

    const newItem: DatasetQAItem = {
      id: `qa-${Date.now()}`,
      question: newQuestionText.trim(),
      keywords,
      answerTemplate: newAnswerText.trim(),
      category: newCategory,
      difficulty: 'Intermediate'
    };

    setDatasetEntries(prev => {
      const updated = [...prev, newItem];
      localStorage.setItem('co_pilot_dataset_entries', JSON.stringify(updated));
      return updated;
    });
    setNewQuestionText('');
    setNewAnswerText('');
    setShowAddSuccess(true);
    setTimeout(() => setShowAddSuccess(false), 3000);
  };

  const handleDeleteDatasetItem = (id: string) => {
    setDatasetEntries(prev => {
      const updated = prev.filter(item => item.id !== id);
      localStorage.setItem('co_pilot_dataset_entries', JSON.stringify(updated));
      return updated;
    });
  };

  // -------------------------------------------------------------
  // Resume File Drag & Drop Handlers
  // -------------------------------------------------------------
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingResume(true);
  };

  const handleDragLeave = () => {
    setIsDraggingResume(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingResume(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processResumeFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processResumeFile(e.target.files[0]);
    }
  };

  return (
    <div id="app-workspace-root" className="min-h-screen bg-slate-950 text-slate-150 flex flex-col font-sans">
      
      {/* ============================================================= */}
      {/* DATASET PROGRESSIVE LOADING OVERLAY */}
      {/* ============================================================= */}
      {isDatasetLoading && (
        <div className="fixed inset-0 bg-slate-950/95 z-50 flex flex-col items-center justify-center p-6 text-center backdrop-blur-md">
          <div className="max-w-md w-full bg-slate-900/60 border border-slate-800 rounded-3xl p-8 shadow-2xl flex flex-col items-center">
            {/* Animated Logo / Icon */}
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-violet-500/20 rounded-full blur-xl animate-pulse" />
              <div className="relative bg-slate-950 border border-slate-800 p-4 rounded-2xl">
                <Database size={32} className="text-violet-400 animate-pulse" />
              </div>
            </div>

            {/* Title */}
            <h2 className="text-lg font-bold text-white mb-2 tracking-tight">
              Loading Interview Copilot Engine
            </h2>
            <p className="text-xs text-slate-400 mb-6 font-mono">
              Production-Grade Q&A Dataset Version 1.0
            </p>

            {/* Progress Bar Container */}
            <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden mb-3 border border-slate-850">
              <div 
                className="bg-gradient-to-r from-violet-600 to-indigo-500 h-full transition-all duration-300 ease-out rounded-full"
                style={{ width: `${datasetLoadProgress}%` }}
              />
            </div>

            {/* Progress Percentage and Status */}
            <div className="w-full flex items-center justify-between text-[10px] font-bold font-mono text-slate-500 mb-4">
              <span>PROGRESS</span>
              <span className="text-violet-400">{datasetLoadProgress}%</span>
            </div>

            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-850 text-[11px] font-medium text-slate-300">
              <Loader2 size={13} className="animate-spin text-violet-400" />
              <span>{datasetLoadStatusText}</span>
            </div>
          </div>
        </div>
      )}
      
      {/* ============================================================= */}
      {/* TOP HEADER */}
      {/* ============================================================= */}
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40 px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        
        {/* Brand identity */}
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
            <Sparkles size={18} className="animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">Interview Copilot</h1>
            <p className="text-[11px] text-slate-400 font-medium">
              {currentPage === 'setup' 
                ? 'Configuration & Preparation Phase' 
                : 'Real-time interviewer transcript processing pipeline'}
            </p>
          </div>
        </div>

        {/* Global Pipeline Status Indicators */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          
          {currentPage === 'dashboard' && (
            <button
              onClick={() => setCurrentPage('setup')}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-750 transition font-bold text-[10px] uppercase tracking-wider font-mono cursor-pointer"
            >
              <Settings size={13} className="text-violet-400" />
              ⚙ Edit Setup
            </button>
          )}

          {/* Mic Status */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800">
            <span className="relative flex h-2 w-2">
              {isListeningState ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                </>
              ) : (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-600"></span>
              )}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              MIC: {isListeningState ? 'Active' : 'Muted'}
            </span>
          </div>

          {/* Transcript Status */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800">
            <span className="relative flex h-2 w-2">
              {isListeningState ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </>
              ) : (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-600"></span>
              )}
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              STT Stream: {isListeningState ? 'Syncing' : 'Idle'}
            </span>
          </div>

          {/* AI Synthesis Pipeline Status */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-800">
            <Cpu size={13} className="text-violet-400" />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
              AI: {aiModel}
            </span>
          </div>

          {/* API Key Status Header Badge */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border ${
            openaiConfigured || geminiConfigured 
              ? 'border-emerald-500/20 text-emerald-400 font-medium' 
              : 'border-amber-500/20 text-amber-400 animate-pulse font-medium'
          }`}>
            <Brain size={13} className={openaiConfigured || geminiConfigured ? 'text-emerald-400' : 'text-amber-400 animate-bounce'} />
            <span className="text-[10px] font-bold uppercase tracking-wider font-mono">
              Keys: {openaiConfigured || geminiConfigured ? 'Active' : 'Missing'}
            </span>
          </div>

        </div>
      </header>

      {/* ============================================================= */}
      {/* MAIN LAYOUT / PAGE CONDITIONAL */}
      {/* ============================================================= */}
      {currentPage === 'setup' ? (
        <SetupPage
          candidateName={candidateName}
          setCandidateName={setCandidateName}
          currentRole={currentRole}
          setCurrentRole={setCurrentRole}
          experienceYears={experienceYears}
          setExperienceYears={setExperienceYears}
          skillsInput={skillsInput}
          setSkillsInput={setSkillsInput}
          bioText={bioText}
          setBioText={setBioText}
          jobDescription={jobDescription}
          setJobDescription={setJobDescription}
          aiModel={aiModel}
          setAiModel={setAiModel}
          answerLength={answerLength}
          setAnswerLength={setAnswerLength}
          similarityThreshold={similarityThreshold}
          setSimilarityThreshold={setSimilarityThreshold}
          autoLockAnswers={autoLockAnswers}
          setAutoLockAnswers={setAutoLockAnswers}
          openaiKeyInput={openaiKeyInput}
          setOpenaiKeyInput={setOpenaiKeyInput}
          geminiKeyInput={geminiKeyInput}
          setGeminiKeyInput={setGeminiKeyInput}
          openaiConfigured={openaiConfigured}
          geminiConfigured={geminiConfigured}
          showOpenaiKey={showOpenaiKey}
          setShowOpenaiKey={setShowOpenaiKey}
          showGeminiKey={showGeminiKey}
          setShowGeminiKey={setShowGeminiKey}
          handleSaveOpenaiKey={handleSaveOpenaiKey}
          handleSaveGeminiKey={handleSaveGeminiKey}
          handleSaveKeys={handleSaveKeys}
          handleClearKeys={handleClearKeys}
          saveSuccessMessage={saveSuccessMessage}
          datasetEntries={datasetEntries}
          newQuestionText={newQuestionText}
          setNewQuestionText={setNewQuestionText}
          newCategory={newCategory}
          setNewCategory={setNewCategory}
          newAnswerText={newAnswerText}
          setNewAnswerText={setNewAnswerText}
          showAddSuccess={showAddSuccess}
          handleAddDatasetItem={handleAddDatasetItem}
          handleDeleteDatasetItem={handleDeleteDatasetItem}
          uploadedResume={uploadedResume}
          setUploadedResume={setUploadedResume}
          isParsingResume={isParsingResume}
          parseError={parseError}
          handleDragOver={handleDragOver}
          handleDragLeave={handleDragLeave}
          handleDrop={handleDrop}
          fileInputRef={fileInputRef}
          handleFileSelect={handleFileSelect}
          isDraggingResume={isDraggingResume}
          validationErrors={validationErrors}
          handleStartInterview={handleStartInterview}
        />
      ) : (
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-10 gap-6">

          {/* LEFT COLUMN: Transcript Stream / Speech Stream Panel (4 columns / 40%) */}
          <section className="lg:col-span-4 flex flex-col gap-6 lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto pr-2 scrollbar-thin">
            
            {/* Transcript Section Container */}
            <div className="flex flex-col h-full bg-slate-900/40 border border-slate-850 rounded-2xl p-5 shadow-sm min-h-[500px]">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Volume2 size={16} className="text-violet-400" />
                  Speech Stream Panel
                </h2>
                {isReadingAnswer ? (
                  <button
                    onClick={() => setIsReadingAnswer(false)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[9px] font-bold uppercase tracking-wider bg-violet-500/20 border border-violet-500/40 text-violet-300 animate-pulse hover:bg-violet-500/30 transition cursor-pointer"
                    title="Reading block is active to prevent self-transcription. Click to resume listening."
                  >
                    <span>Reading Blocked (Resume)</span>
                  </button>
                ) : isListeningState && (
                  <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-rose-500/10 border border-rose-500/20 text-rose-400 animate-pulse">
                    Listening
                  </span>
                )}
              </div>

              {/* Embedded Reusable TranscriptStream */}
              <div className="flex-1 min-h-[350px] flex flex-col">
                <TranscriptStreamComponent
                  ref={transcriptRef}
                  onTranscriptAdded={handleTranscriptAdded}
                  onTranscriptStreaming={handleTranscriptStreaming}
                  onHistoryChange={handleHistoryChange}
                />
              </div>
            </div>

          </section>

          {/* RIGHT COLUMN: Workspace and Controls (6 columns / 60%) */}
          <section className="lg:col-span-6 flex flex-col gap-6">

            {/* CONTROL BAR */}
            <div className="bg-slate-900/40 border border-slate-850 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm">
              
              {/* Listening Controls */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={triggerStartListening}
                  disabled={isListeningState}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer ${
                    isListeningState
                      ? 'bg-slate-950 text-slate-500 cursor-not-allowed border border-transparent'
                      : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-950/25'
                  }`}
                >
                  <Mic size={14} />
                  Start Listening
                </button>

                <button
                  onClick={triggerStopListening}
                  disabled={!isListeningState}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer ${
                    !isListeningState
                      ? 'bg-slate-950 text-slate-500 cursor-not-allowed border border-transparent'
                      : 'bg-rose-600 hover:bg-rose-500 text-white'
                  }`}
                >
                  <MicOff size={14} />
                  Stop Listening
                </button>

                <button
                  onClick={triggerClearAllPanels}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white transition flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 size={13} />
                  Clear Panels
                </button>
              </div>

              {/* Smart Lock/Unlock Selected Panel */}
              <div className="flex items-center gap-2 bg-slate-950/60 p-1.5 rounded-xl border border-slate-850">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 font-mono">
                  Selected:
                </span>
                <select
                  value={selectedControlPanelId}
                  onChange={(e) => setSelectedControlPanelId(e.target.value as PanelId)}
                  className="bg-slate-900 border border-slate-800 rounded-lg text-xs text-white px-2 py-1 focus:outline-none"
                >
                  <option value="panel-A">Panel A</option>
                  <option value="panel-B">Panel B</option>
                  <option value="panel-C">Panel C</option>
                </select>

                <button
                  onClick={triggerLockPanel}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-300 hover:text-amber-400 transition cursor-pointer"
                  title="Lock selected panel"
                >
                  <Lock size={13} />
                </button>

                <button
                  onClick={triggerUnlockPanel}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 border border-slate-800 text-slate-300 hover:text-indigo-400 transition cursor-pointer"
                  title="Unlock selected panel"
                >
                  <Unlock size={13} />
                </button>
              </div>

            </div>

            {/* SIMULATED / TESTING INPUT BAR */}
            <form
              onSubmit={handleManualQuestionSubmit}
              className="bg-slate-900/40 border border-slate-850 rounded-2xl p-4 flex gap-3 shadow-sm"
            >
              <input
                type="text"
                value={manualInputText}
                onChange={(e) => setManualInputText(e.target.value)}
                placeholder="Simulate a spoken interviewer question here (e.g. 'How do you structure microservices?')...."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none transition"
                disabled={isProcessingManual}
              />
              <button
                type="submit"
                disabled={!manualInputText.trim() || isProcessingManual}
                className={`px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                  !manualInputText.trim() || isProcessingManual
                    ? 'bg-slate-950 border border-slate-850 text-slate-500 cursor-not-allowed'
                    : 'bg-violet-600 hover:bg-violet-500 text-white cursor-pointer'
                }`}
              >
                {isProcessingManual ? (
                  <Loader2 size={13} className="animate-spin text-white" />
                ) : (
                  <Send size={13} />
                )}
                <span>Simulate</span>
              </button>
            </form>

            {/* THREE RESPONSIVE WORKSPACE ANSWER PANELS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {panels.map((panel) => (
                <AnswerPanelComponent
                  key={panel.id}
                  panel={panel}
                  onToggleLock={handleToggleLock}
                  onClear={clearPanel}
                />
              ))}
            </div>

            {/* MULTI-TURN CONVERSATION MEMORY ENGINE PANEL */}
            <ConversationMemoryPanel />

            {/* DEVELOPER PERFORMANCE ENGINE METRICS DASHBOARD */}
            <PerformanceDashboard />

          </section>

        </main>
      )}

    </div>
  );
}
