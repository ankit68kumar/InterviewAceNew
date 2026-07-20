import React from 'react';
import { 
  Sparkles, 
  AlertCircle, 
  User, 
  Upload, 
  Loader2, 
  FileText, 
  Briefcase, 
  Sliders, 
  EyeOff, 
  Eye, 
  CheckCircle2, 
  Database, 
  Trash2, 
  Info, 
  Plus 
} from 'lucide-react';
import { DatasetQAItem } from '../types';
import { aiResponseCache } from '../lib/responseCache';

interface SetupPageProps {
  candidateName: string;
  setCandidateName: (val: string) => void;
  currentRole: string;
  setCurrentRole: (val: string) => void;
  experienceYears: number;
  setExperienceYears: (val: number) => void;
  skillsInput: string;
  setSkillsInput: (val: string) => void;
  bioText: string;
  setBioText: (val: string) => void;
  
  jobDescription: string;
  setJobDescription: (val: string) => void;
  
  aiModel: string;
  setAiModel: (val: string) => void;
  answerLength: 'concise' | 'medium' | 'detailed';
  setAnswerLength: (val: 'concise' | 'medium' | 'detailed') => void;
  similarityThreshold: number;
  setSimilarityThreshold: (val: number) => void;
  autoLockAnswers: boolean;
  setAutoLockAnswers: (val: boolean) => void;
  
  openaiKeyInput: string;
  setOpenaiKeyInput: (val: string) => void;
  geminiKeyInput: string;
  setGeminiKeyInput: (val: string) => void;
  openaiConfigured: boolean;
  geminiConfigured: boolean;
  showOpenaiKey: boolean;
  setShowOpenaiKey: (val: boolean) => void;
  showGeminiKey: boolean;
  setShowGeminiKey: (val: boolean) => void;
  handleSaveOpenaiKey: () => void;
  handleSaveGeminiKey: () => void;
  handleSaveKeys: () => void;
  handleClearKeys: () => void;
  saveSuccessMessage: string;
  
  datasetEntries: DatasetQAItem[];
  newQuestionText: string;
  setNewQuestionText: (val: string) => void;
  newCategory: string;
  setNewCategory: (val: string) => void;
  newAnswerText: string;
  setNewAnswerText: (val: string) => void;
  showAddSuccess: boolean;
  handleAddDatasetItem: (e: React.FormEvent) => void;
  handleDeleteDatasetItem: (id: string) => void;
  
  uploadedResume: { name: string; size: string; uploadedAt: string } | null;
  setUploadedResume: (val: any) => void;
  isParsingResume: boolean;
  parseError: string;
  handleDragOver: (e: React.DragEvent) => void;
  handleDragLeave: () => void;
  handleDrop: (e: React.DragEvent) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isDraggingResume: boolean;
  
  validationErrors: string[];
  handleStartInterview: () => void;
}

export const SetupPage: React.FC<SetupPageProps> = ({
  candidateName,
  setCandidateName,
  currentRole,
  setCurrentRole,
  experienceYears,
  setExperienceYears,
  skillsInput,
  setSkillsInput,
  bioText,
  setBioText,
  jobDescription,
  setJobDescription,
  aiModel,
  setAiModel,
  answerLength,
  setAnswerLength,
  similarityThreshold,
  setSimilarityThreshold,
  autoLockAnswers,
  setAutoLockAnswers,
  openaiKeyInput,
  setOpenaiKeyInput,
  geminiKeyInput,
  setGeminiKeyInput,
  openaiConfigured,
  geminiConfigured,
  showOpenaiKey,
  setShowOpenaiKey,
  showGeminiKey,
  setShowGeminiKey,
  handleSaveOpenaiKey,
  handleSaveGeminiKey,
  handleSaveKeys,
  handleClearKeys,
  saveSuccessMessage,
  datasetEntries,
  newQuestionText,
  setNewQuestionText,
  newCategory,
  setNewCategory,
  newAnswerText,
  setNewAnswerText,
  showAddSuccess,
  handleAddDatasetItem,
  handleDeleteDatasetItem,
  uploadedResume,
  setUploadedResume,
  isParsingResume,
  parseError,
  handleDragOver,
  handleDragLeave,
  handleDrop,
  fileInputRef,
  handleFileSelect,
  isDraggingResume,
  validationErrors,
  handleStartInterview
}) => {
  const [cacheStats, setCacheStats] = React.useState({
    totalCached: 0,
    hits: 0,
    misses: 0,
    hitRatio: '0.0%',
    storageUsed: '0 B'
  });

  React.useEffect(() => {
    let active = true;
    const loadStats = async () => {
      await aiResponseCache.initialize();
      if (active) {
        setCacheStats(aiResponseCache.getStats());
      }
    };
    loadStats();
    return () => {
      active = false;
    };
  }, []);

  const handleClearCache = async () => {
    await aiResponseCache.clearAll();
    setCacheStats(aiResponseCache.getStats());
  };

  return (
    <main id="setup-page" className="flex-1 p-6 max-w-6xl w-full mx-auto flex flex-col gap-8 scrollbar-thin overflow-y-auto">
      
      {/* Setup Title Card */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-850 p-6 rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="text-violet-500 animate-pulse" size={24} />
            <h2 className="text-2xl font-bold text-white tracking-tight">Interview Setup</h2>
          </div>
          <p className="text-slate-400 text-xs">
            Configure your profiles, job specifications, AI parameters, and custom templates once to prepare the pipeline.
          </p>
        </div>
        <button
          onClick={handleStartInterview}
          className="px-6 py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-500/20 hover:scale-[1.02] active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>🚀 Start Interview</span>
        </button>
      </div>

      {/* Validation Errors banner */}
      {validationErrors.length > 0 && (
        <div className="bg-rose-500/10 border-2 border-rose-500 rounded-2xl p-5 text-rose-400 space-y-2">
          <h4 className="text-sm font-bold flex items-center gap-2">
            <AlertCircle size={16} /> Setup Validation Unsuccessful
          </h4>
          <ul className="list-disc pl-5 text-xs space-y-1 font-medium">
            {validationErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Form grid layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* COLUMN 1: CANDIDATE PROFILE & RESUME */}
        <div className="space-y-8 flex flex-col">
          
          {/* 1. Candidate Profile */}
          <div className="bg-slate-900/40 border-2 border-blue-500 rounded-3xl p-6 shadow-sm space-y-4 flex-1">
            <div className="flex items-center gap-2.5 border-b border-slate-800/60 pb-3">
              <User className="text-blue-400" size={18} />
              <span className="text-xs font-bold text-white tracking-wide uppercase">Candidate Profile</span>
            </div>
            
            {/* Name */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Candidate Name</label>
              <input
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:border-violet-500 focus:outline-none transition"
                placeholder="Candidate Name"
              />
            </div>

            {/* Current Role */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Current Role Title</label>
              <input
                type="text"
                value={currentRole}
                onChange={(e) => setCurrentRole(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:border-violet-500 focus:outline-none transition"
                placeholder="e.g. Senior Software Engineer"
              />
            </div>

            {/* Years of Experience */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Years of Relevant Experience</label>
              <input
                type="number"
                value={experienceYears || ''}
                onChange={(e) => setExperienceYears(Number(e.target.value) || 0)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:border-violet-500 focus:outline-none transition"
                placeholder="e.g. 5"
              />
            </div>

            {/* Core Skills Input */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Core Technical Skills (Comma Separated)</label>
              <input
                type="text"
                value={skillsInput}
                onChange={(e) => setSkillsInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:border-violet-500 focus:outline-none transition"
                placeholder="e.g. React, TypeScript, Node.js"
              />
            </div>

            {/* Professional summary / bio */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Professional Summary Bio</label>
              <textarea
                value={bioText}
                onChange={(e) => setBioText(e.target.value)}
                rows={4}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-white focus:border-violet-500 focus:outline-none transition resize-none leading-relaxed"
                placeholder="Provide a professional summary or profile highlight details..."
              />
            </div>
          </div>

          {/* 2. Resume Context Reference */}
          <div className="bg-slate-900/40 border-2 border-yellow-500 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800/60 pb-3">
              <FileText className="text-yellow-400" size={18} />
              <span className="text-xs font-bold text-white tracking-wide uppercase">Resume Context Reference</span>
            </div>

            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                isDraggingResume 
                  ? 'border-violet-500 bg-violet-500/10' 
                  : 'border-slate-800 bg-slate-950/40 hover:border-slate-750 hover:bg-slate-950/60'
              }`}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                className="hidden"
                accept=".pdf,.txt,.docx"
              />
              <Upload className="mx-auto text-slate-500 mb-2.5" size={24} />
              <p className="text-xs font-semibold text-slate-300">Drag & drop candidate resume here, or click to browse</p>
              <p className="text-[10px] text-slate-500 mt-1.5 font-mono">Supports PDF, DOCX, TXT. Full semantic profile auto-extracted via Gemini parser.</p>
            </div>

            {isParsingResume && (
              <div className="p-3 bg-slate-950 border border-slate-850 rounded-xl flex items-center justify-center gap-2.5">
                <Loader2 className="animate-spin text-violet-500" size={16} />
                <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider animate-pulse">Running ATS Extractor...</span>
              </div>
            )}

            {parseError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-xs text-rose-400 font-medium">
                Error: {parseError}
              </div>
            )}

            {uploadedResume && (
              <div className="p-4 bg-slate-950 border border-slate-850 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5 uppercase font-mono">
                    <CheckCircle2 size={13} /> ATS Parsing Successful
                  </span>
                  <button
                    onClick={() => setUploadedResume(null)}
                    className="text-[10px] text-slate-500 hover:text-slate-300 transition"
                  >
                    Clear File
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-center text-slate-400">
                    <FileText size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white truncate">{uploadedResume.name}</p>
                    <div className="flex gap-2 text-[10px] text-slate-500 font-mono">
                      <span>Size: {uploadedResume.size}</span>
                      <span>•</span>
                      <span>Extracted: {uploadedResume.uploadedAt}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

        </div>

        {/* COLUMN 2: JOB DESCRIPTION & PIPELINE SETTINGS */}
        <div className="space-y-8 flex flex-col">
          
          {/* 3. Job Description */}
          <div className="bg-slate-900/40 border-2 border-green-500 rounded-3xl p-6 shadow-sm space-y-4 flex-1 flex flex-col justify-between">
            <div className="flex items-center gap-2.5 border-b border-slate-800/60 pb-3">
              <Briefcase className="text-green-400" size={18} />
              <span className="text-xs font-bold text-white tracking-wide uppercase">Job Description</span>
            </div>
            <div className="flex-1 flex flex-col justify-end">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Role Specifications</label>
              <textarea
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-white focus:border-violet-500 focus:outline-none transition resize-y leading-relaxed min-h-[300px] flex-1"
                placeholder="Paste target job specification details here to contextually steer AI synthesis answers..."
              />
            </div>
          </div>

          {/* 4. Pipeline Settings & API Keys */}
          <div className="bg-slate-900/40 border-2 border-red-500 rounded-3xl p-6 shadow-sm space-y-6">
            <div className="flex items-center gap-2.5 border-b border-slate-800/60 pb-3">
              <Sliders className="text-red-400" size={18} />
              <span className="text-xs font-bold text-white tracking-wide uppercase">Pipeline Settings & API Keys</span>
            </div>

            {/* Model Select */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">AI Synthesis Model</label>
              <select
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-violet-500 transition"
              >
                <option value="gemini-3.5-flash">Gemini 3.5 Flash (Recommended: Ultra-fast, low-latency)</option>
                <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
                <option value="gemini-1.5-pro">Gemini 1.5 Pro</option>
                <option value="gpt-4o-mini">GPT-4o Mini</option>
                <option value="gpt-4o">GPT-4o Standard</option>
              </select>
            </div>

            {/* Answer Length */}
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Synthesis Detail Level</label>
              <div className="grid grid-cols-3 gap-2">
                {(['concise', 'medium', 'detailed'] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setAnswerLength(len)}
                    className={`py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition ${
                      answerLength === len
                        ? 'bg-violet-600 text-white font-bold'
                        : 'bg-slate-950 border border-slate-850 text-slate-400 hover:text-slate-300'
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>

            {/* Similarity Threshold */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Similarity Matching Threshold</label>
                <span className="text-[10px] font-mono font-bold text-violet-400">{(similarityThreshold * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min="0.70"
                max="0.98"
                step="0.01"
                value={similarityThreshold}
                onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
                className="w-full accent-violet-500"
              />
            </div>

            {/* Auto Lock Toggle */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-850">
              <div>
                <span className="block text-xs font-bold text-slate-300">Auto-lock active panels</span>
                <span className="block text-[10px] text-slate-500">Locks generation if custom text overrides template matching</span>
              </div>
              <button
                type="button"
                onClick={() => setAutoLockAnswers(!autoLockAnswers)}
                className={`w-9 h-5 rounded-full p-0.5 transition-colors ${autoLockAnswers ? 'bg-violet-600' : 'bg-slate-800'}`}
              >
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${autoLockAnswers ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
            </div>

            {/* API Key Management Box */}
            <div className="border-t border-slate-800 pt-4 space-y-4 bg-red-500/5 p-3.5 rounded-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-red-400 uppercase tracking-wider font-mono">
                  🔑 API Key Credentials
                </h3>
                <div className="flex flex-col items-end gap-0.5 text-[8px] font-mono text-slate-500">
                  <span className={openaiConfigured ? 'text-emerald-400' : 'text-rose-400'}>
                    OpenAI: {openaiConfigured ? 'Active' : 'Missing'}
                  </span>
                  <span className={geminiConfigured ? 'text-emerald-400' : 'text-rose-400'}>
                    Gemini: {geminiConfigured ? 'Active' : 'Missing'}
                  </span>
                </div>
              </div>

              {/* OpenAI API Key Input */}
              <div className="space-y-1.5 p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium text-slate-400">OpenAI API Key</span>
                  <span className="text-[9px] font-medium text-slate-500 font-mono">Primary Provider</span>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showOpenaiKey ? 'text' : 'password'}
                      value={openaiKeyInput}
                      onChange={(e) => setOpenaiKeyInput(e.target.value)}
                      placeholder="sk-..."
                      className="w-full bg-slate-900 border border-slate-850 rounded-lg pl-3 pr-10 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none transition font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOpenaiKey(!showOpenaiKey)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
                    >
                      {showOpenaiKey ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveOpenaiKey}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg font-bold text-[10px] uppercase tracking-wide transition cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>

              {/* Gemini API Key Input */}
              <div className="space-y-1.5 p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-medium text-slate-400">Gemini API Key</span>
                  <span className="text-[9px] font-medium text-slate-500 font-mono">Fallback Provider</span>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showGeminiKey ? 'text' : 'password'}
                      value={geminiKeyInput}
                      onChange={(e) => setGeminiKeyInput(e.target.value)}
                      placeholder="AIza..."
                      className="w-full bg-slate-900 border border-slate-850 rounded-lg pl-3 pr-10 py-1.5 text-xs text-white focus:border-violet-500 focus:outline-none transition font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGeminiKey(!showGeminiKey)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition"
                    >
                      {showGeminiKey ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveGeminiKey}
                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg font-bold text-[10px] uppercase tracking-wide transition cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>

              {/* Keys Save / Clear */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSaveKeys}
                  className="py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] uppercase transition shadow-sm cursor-pointer tracking-wider font-mono"
                >
                  Save API Keys
                </button>
                <button
                  type="button"
                  onClick={handleClearKeys}
                  className="py-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-300 font-bold text-[10px] uppercase transition cursor-pointer tracking-wider font-mono"
                >
                  Clear Saved Keys
                </button>
              </div>

              {/* Toast */}
              {saveSuccessMessage && (
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center gap-1.5 animate-pulse">
                  <CheckCircle2 size={12} className="text-emerald-400" />
                  <span className="text-[10px] font-bold text-emerald-400 font-sans tracking-wide">
                    {saveSuccessMessage}
                  </span>
                </div>
              )}
            </div>

          </div>

        </div>

      </div>

      {/* ROW 3: DATASET MANAGEMENT / INTERVIEW TEMPLATES */}
      <div className="bg-slate-900/40 border border-slate-850 rounded-3xl p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Database size={18} className="text-emerald-400" />
            <span className="text-xs font-bold text-white tracking-wide uppercase">Local Interview Templates (Similarity Matching)</span>
          </div>
          <span className="bg-emerald-500/10 text-emerald-400 text-[10px] font-mono px-2.5 py-1 rounded border border-emerald-500/20 font-bold">
            {datasetEntries.length} templates configured
          </span>
        </div>

        {/* Explanation */}
        <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-850 flex gap-2.5 text-xs text-slate-400 leading-relaxed">
          <Info size={16} className="text-emerald-400 shrink-0 mt-0.5" />
          <p>
            Adding items here enables the <strong>Smart Template Pipeline</strong>. When the interviewer's spoken question is classified, the system checks for semantic similarities. If similarity is <strong>above 92%</strong>, it automatically serves your templated response below instead of querying LLM fallbacks, providing instantaneous answers.
          </p>
        </div>

        {/* Dataset Statistics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Total Domains</span>
            <span className="text-xl font-extrabold text-violet-400 font-mono">
              {new Set(datasetEntries.map(e => e.category)).size}
            </span>
          </div>
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Canonical Questions</span>
            <span className="text-xl font-extrabold text-indigo-400 font-mono">
              {datasetEntries.length}
            </span>
          </div>
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Expanded Variations</span>
            <span className="text-xl font-extrabold text-emerald-400 font-mono">
              {datasetEntries.reduce((acc, item) => acc + (item.variations?.length || 0), 0)}
            </span>
          </div>
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Avg Variations/Question</span>
            <span className="text-xl font-extrabold text-teal-400 font-mono">
              {datasetEntries.length > 0 
                ? (datasetEntries.reduce((acc, item) => acc + (item.variations?.length || 0), 0) / datasetEntries.length).toFixed(1)
                : "0.0"
              }
            </span>
          </div>
        </div>

        {/* Template items list */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {datasetEntries.map((item) => (
            <div key={item.id} className="p-4 bg-slate-950 border border-slate-850 rounded-xl flex flex-col justify-between hover:border-slate-750 transition relative">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="bg-slate-900 text-slate-300 text-[9px] font-mono font-bold uppercase tracking-wide px-2 py-0.5 rounded border border-slate-800">
                    {item.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteDatasetItem(item.id)}
                    className="p-1 rounded text-slate-500 hover:text-rose-400 transition cursor-pointer"
                    title="Delete Template"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <p className="text-xs font-semibold text-slate-200 leading-snug mb-1.5">{item.question}</p>
                <p className="text-[11px] text-slate-400 leading-relaxed italic whitespace-pre-line bg-slate-900/30 p-2.5 rounded border border-slate-900">{item.answerTemplate}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Add template form */}
        <form onSubmit={handleAddDatasetItem} className="bg-slate-950 border border-slate-850 rounded-xl p-4 space-y-4">
          <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wide">Add Custom Q&A Matching Template</h4>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Question phrase */}
            <div className="md:col-span-2">
              <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">Target Question Phrase</label>
              <input
                type="text"
                value={newQuestionText}
                onChange={(e) => setNewQuestionText(e.target.value)}
                placeholder="e.g. What is your experience with continuous delivery?"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-violet-500 transition text-xs"
                required
              />
            </div>

            {/* Category selector */}
            <div>
              <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">QA Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-slate-300 focus:outline-none focus:border-violet-500 transition text-xs"
              >
                <option value="Technical">Technical</option>
                <option value="Behavioral">Behavioral</option>
                <option value="System Design">System Design</option>
                <option value="General">General</option>
              </select>
            </div>
          </div>

          {/* Templated Script */}
          <div className="text-xs">
            <label className="block text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">Templated Answer Script</label>
            <textarea
              value={newAnswerText}
              onChange={(e) => setNewAnswerText(e.target.value)}
              rows={3}
              placeholder="Provide the exact wording or script points to show instantly when similarity matches..."
              className="w-full bg-slate-900 border border-slate-800 rounded-lg p-3 text-white focus:outline-none focus:border-violet-500 transition resize-none leading-relaxed text-xs"
              required
            />
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-between pt-2">
            {showAddSuccess ? (
              <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                <CheckCircle2 size={14} />
                <span>Template registered!</span>
              </div>
            ) : (
              <div />
            )}

            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
            >
              <Plus size={14} />
              Register Template
            </button>
          </div>
        </form>
      </div>

      {/* ROW 4: SEMANTIC AI RESPONSE CACHE */}
      <div className="bg-slate-900/40 border border-slate-850 rounded-3xl p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles size={18} className="text-teal-400" />
            <span className="text-xs font-bold text-white tracking-wide uppercase">Semantic AI Response Cache</span>
          </div>
          <button
            type="button"
            onClick={handleClearCache}
            className="px-3 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[10px] font-mono rounded border border-rose-500/20 font-bold transition flex items-center gap-1 cursor-pointer"
          >
            <Trash2 size={11} />
            Clear Cache
          </button>
        </div>

        {/* Explanation */}
        <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-850 flex gap-2.5 text-xs text-slate-400 leading-relaxed">
          <Info size={16} className="text-teal-400 shrink-0 mt-0.5" />
          <p>
            The <strong>Semantic Response Cache</strong> stores all successfully synthesized AI answers locally in a highly performant IndexedDB instance. Subsequent questions with <strong>&ge; 95% semantic similarity</strong> resolve immediately, bypassing external LLM providers entirely to achieve ultra-low response latencies (&lt; 5 ms).
          </p>
        </div>

        {/* Cache Statistics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Total Cached Answers</span>
            <span className="text-xl font-extrabold text-teal-400 font-mono">
              {cacheStats.totalCached}
            </span>
          </div>
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono font-bold">Cache Hits</span>
            <span className="text-xl font-extrabold text-emerald-400 font-mono">
              {cacheStats.hits}
            </span>
          </div>
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono font-bold">Cache Misses</span>
            <span className="text-xl font-extrabold text-rose-400 font-mono">
              {cacheStats.misses}
            </span>
          </div>
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono font-bold">Hit Ratio</span>
            <span className="text-xl font-extrabold text-indigo-400 font-mono">
              {cacheStats.hitRatio}
            </span>
          </div>
          <div className="p-4 bg-slate-950 border border-slate-850 rounded-2xl flex flex-col gap-1 col-span-2 md:col-span-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono font-bold">Storage Used</span>
            <span className="text-xl font-extrabold text-violet-400 font-mono">
              {cacheStats.storageUsed}
            </span>
          </div>
        </div>
      </div>

      {/* Setup Action Bottom Panel */}
      <div className="flex justify-center pt-4 pb-12">
        <button
          onClick={handleStartInterview}
          className="px-12 py-5 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-lg shadow-xl shadow-indigo-500/20 hover:scale-[1.02] active:scale-[0.98] transition flex items-center justify-center gap-3 cursor-pointer"
        >
          <span>🚀 Start Interview</span>
        </button>
      </div>

    </main>
  );
};
