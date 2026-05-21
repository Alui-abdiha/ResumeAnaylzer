import React, { useState, useRef } from 'react';
import { 
  Upload, FileText, CheckCircle2, AlertCircle, ArrowRight, Loader2,
  Mail, MapPin, ChevronRight, X, BarChart3, FileCheck, BookOpen,
  Target, Briefcase, ExternalLink, TrendingUp, Check, Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function App() {
  const [file, setFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('analysis');
  const [jobMatches, setJobMatches] = useState(null);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.size > 5 * 1024 * 1024) {
        setError('File size exceeds 5MB limit.');
        return;
      }
      setFile(selectedFile);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setAnalyzing(true);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append('resume', file);

    try {
      const response = await fetch('/api/analyze-resume', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Analysis failed. Please try again.');
      }

      const data = await response.json();
      setResult(data);
      fetchJobMatches(data);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setAnalyzing(false);
    }
  };

  const fetchJobMatches = async (analysisResult) => {
    setLoadingJobs(true);
    try {
      const response = await fetch('/api/match-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skills: analysisResult?.extractedData?.skills || [],
          experience: analysisResult?.extractedData?.experience?.length || 0,
          currentRole: analysisResult?.jobMatching?.suitableRoles?.[0]
        })
      });
      
      const data = await response.json();
      setJobMatches(data);
      
      if (data.matches) {
        console.log(`Found ${data.matches.length} job matches`);
      }
    } catch (error) {
      console.error('Job fetch failed:', error);
    } finally {
      setLoadingJobs(false);
    }
  };

  const openJobPost = (url, title, company) => {
    if (url && url !== '#' && url !== null) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      const searchQuery = `${title} ${company} job`;
      const googleJobsUrl = `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}&ibp=htl;jobs`;
      window.open(googleJobsUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const QualityMetrics = ({ metrics }) => {
    const metricItems = [
      { name: 'ATS Compatibility', score: metrics?.atsScore || 0, icon: <FileCheck className="w-3 h-3" /> },
      { name: 'Readability', score: metrics?.readabilityScore || 0, icon: <BookOpen className="w-3 h-3" /> },
      { name: 'Formatting', score: metrics?.formatScore || 0, icon: <FileText className="w-3 h-3" /> },
      { name: 'Keyword Optimization', score: metrics?.keywordScore || 0, icon: <Target className="w-3 h-3" /> }
    ];
    
    const getScoreColor = (score) => {
      if (score >= 80) return 'bg-green-500';
      if (score >= 60) return 'bg-yellow-500';
      return 'bg-red-500';
    };
    
    const getScoreTextColor = (score) => {
      if (score >= 80) return 'text-green-400';
      if (score >= 60) return 'text-yellow-400';
      return 'text-red-400';
    };
    
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="label-caps text-[#9A8452]">Quality Metrics</h3>
          <BarChart3 className="w-3 h-3 text-[#666]" />
        </div>
        
        {metricItems.map((metric, i) => (
          <div key={i} className="space-y-1 group">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="text-[#9A8452]">{metric.icon}</span>
                <span className="text-[10px] font-medium text-white">{metric.name}</span>
              </div>
              <span className={`text-[11px] font-mono font-bold ${getScoreTextColor(metric.score)}`}>
                {metric.score}%
              </span>
            </div>
            <div className="h-2 bg-[#1A1A1A] rounded-full overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${metric.score}%` }}
                transition={{ duration: 1, delay: i * 0.1 }}
                className={`h-full rounded-full ${getScoreColor(metric.score)}`}
              />
            </div>
          </div>
        ))}
        
        <div className="mt-4 pt-3 border-t border-[#1A1A1A]">
          <div className="flex justify-between items-center">
            <span className="text-[9px] text-[#666]">Overall CV Health</span>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${
                (metrics?.atsScore + metrics?.readabilityScore + metrics?.formatScore + metrics?.keywordScore) / 4 >= 70 
                  ? 'bg-green-500' : 'bg-yellow-500'
              }`} />
              <span className="text-[10px] text-white font-bold">
                {Math.round((metrics?.atsScore + metrics?.readabilityScore + metrics?.formatScore + metrics?.keywordScore) / 4)}%
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    setJobMatches(null);
    setActiveTab('analysis');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="h-screen w-full bg-[#0A0A0A] text-[#E0E0E0] flex flex-col font-sans overflow-hidden">
      <header className="h-16 border-b border-[#1A1A1A] flex items-center justify-between px-8 bg-[#050505] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#9A8452] rounded flex items-center justify-center">
            <span className="text-black font-bold text-xs">SC</span>
          </div>
          <h1 className="font-serif text-xl tracking-wide font-light italic text-white">SyncCV <span className="text-[#9A8452] opacity-70">AI</span></h1>
        </div>
        <div className="flex items-center gap-6">
          <div className="text-[10px] uppercase tracking-[0.2em] text-[#666] hidden sm:block">
            <Globe className="w-3 h-3 inline mr-1" />
            Global Job Search
          </div>
          {result && (
            <button 
              onClick={reset}
              className="text-[10px] uppercase tracking-widest text-[#666] hover:text-[#9A8452] transition-colors border border-[#1A1A1A] px-4 py-1 rounded-sm"
            >
              New Scan
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <AnimatePresence mode="wait">
          {!result ? (
            <motion.div 
              key="upload-view"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-1 flex flex-col items-center justify-center p-8 bg-[#0A0A0A] overflow-y-auto"
            >
              <div className="max-w-2xl text-center mb-12">
                <h2 className="text-4xl sm:text-5xl font-serif italic text-white mb-6">Talent Intelligence <span className="text-[#9A8452]">Extraction</span></h2>
                <p className="text-[#888] tracking-wide font-light max-w-lg mx-auto leading-relaxed">
                  Upload your resume for AI-powered analysis and global job matching.
                </p>
                <div className="mt-4 flex justify-center gap-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#1A1A1A] rounded-full">
                    <BarChart3 className="w-3 h-3 text-[#9A8452]" />
                    <span className="text-[9px] text-[#9A8452]">Quality Metrics</span>
                  </div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#1A1A1A] rounded-full">
                    <Globe className="w-3 h-3 text-[#9A8452]" />
                    <span className="text-[9px] text-[#9A8452]">Global Jobs</span>
                  </div>
                </div>
              </div>

              <div 
                onClick={() => !analyzing && fileInputRef.current?.click()}
                className={`w-full max-w-lg p-12 border-2 border-dashed rounded-sm cursor-pointer transition-all duration-500 bg-[#050505] relative overflow-hidden ${
                  file ? 'border-[#9A8452] bg-[#0D0D0D]' : 'border-[#1A1A1A] hover:border-[#333]'
                }`}
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleFileChange} 
                  className="hidden" 
                  accept=".pdf,.txt,.docx"
                />
                
                <div className="flex flex-col items-center gap-4 relative z-10">
                  <div className={`p-4 bg-[#0D0D0D] rounded-full transition-colors ${file ? 'text-[#9A8452]' : 'text-[#666]'}`}>
                    {file ? <CheckCircle2 className="w-8 h-8" /> : <Upload className="w-6 h-6" />}
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-[#CCC] font-medium">
                      {file ? file.name : 'Select your resume'}
                    </p>
                    <p className="text-[10px] text-[#666] uppercase mt-1 tracking-widest">PDF, Word, or Text (Max 5MB)</p>
                  </div>
                </div>
              </div>

              {error && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mt-6 flex items-center gap-2 text-red-400 bg-red-950/20 border border-red-900/30 px-4 py-2 rounded-sm text-xs font-mono"
                >
                  <AlertCircle className="w-3 h-3" />
                  <span>{error}</span>
                  <button onClick={() => setError(null)} className="ml-2 hover:text-red-300">
                    <X className="w-3 h-3" />
                  </button>
                </motion.div>
              )}

              <button
                disabled={!file || analyzing}
                onClick={handleUpload}
                className="mt-12 w-full max-w-sm py-4 bg-[#9A8452] text-black text-xs font-bold tracking-[0.2em] uppercase rounded-sm disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#B59D65] transition-all flex items-center justify-center gap-3 active:scale-[0.98]"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    Start Analysis
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </motion.div>
          ) : (
            <>
              <aside className="w-[320px] shrink-0 border-r border-[#1A1A1A] p-6 flex flex-col gap-6 bg-[#050505] overflow-y-auto">
                <div className="space-y-4">
                  <label className="label-caps">Current Resume</label>
                  <div className="p-4 rounded-lg bg-[#0A0A0A] border border-[#1A1A1A] flex flex-col items-center gap-3">
                    <div className="p-3 bg-[#0D0D0D] rounded-full text-[#9A8452]">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm text-[#CCC] font-medium truncate max-w-[240px]">{file?.name || 'Resume'}</p>
                      <p className="text-[10px] text-[#666] uppercase tracking-wider">Processed</p>
                    </div>
                  </div>
                </div>

                <QualityMetrics metrics={result?.detailedMetrics} />

                <div className="flex-1 space-y-8">
                  <div className="space-y-3">
                    <label className="label-caps">Extracted Info</label>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-[#0A0A0A] p-3 rounded-md border border-[#1A1A1A]">
                        <div className="text-[#666] text-[9px] uppercase tracking-wider">Skills</div>
                        <div className="font-mono text-lg text-[#9A8452]">{result.extractedData?.skills?.length || 0}</div>
                      </div>
                      <div className="bg-[#0A0A0A] p-3 rounded-md border border-[#1A1A1A]">
                        <div className="text-[#666] text-[9px] uppercase tracking-wider">Experience</div>
                        <div className="font-mono text-lg text-[#9A8452]">{result.extractedData?.experience?.length || 0}</div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <label className="label-caps">Top Skills</label>
                    <div className="flex flex-wrap gap-2">
                      {(result.extractedData?.skills || []).slice(0, 8).map((skill, i) => (
                        <span key={i} className="px-2 py-1 bg-[#0D0D0D] border border-[#1A1A1A] text-[10px] text-[#AAA] rounded-sm capitalize">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1A1A1A]">
                  <p className="text-[11px] leading-relaxed text-[#666] italic font-light">
                    "{result.evaluation?.score >= 70 ? 'Strong profile' : 'Room for improvement'}"
                  </p>
                </div>
              </aside>

              <main className="flex-1 p-6 bg-[#0A0A0A] overflow-y-auto">
                <div className="flex gap-1 border-b border-[#1A1A1A] mb-6">
                  <button
                    onClick={() => setActiveTab('analysis')}
                    className={`px-4 py-2 text-[10px] uppercase tracking-wider transition-colors ${
                      activeTab === 'analysis' 
                        ? 'text-[#9A8452] border-b-2 border-[#9A8452]' 
                        : 'text-[#666] hover:text-white'
                    }`}
                  >
                    <FileText className="w-3 h-3 inline mr-1" />
                    Analysis
                  </button>
                  <button
                    onClick={() => setActiveTab('jobs')}
                    className={`px-4 py-2 text-[10px] uppercase tracking-wider transition-colors ${
                      activeTab === 'jobs' 
                        ? 'text-[#9A8452] border-b-2 border-[#9A8452]' 
                        : 'text-[#666] hover:text-white'
                    }`}
                  >
                    <Globe className="w-3 h-3 inline mr-1" />
                    Job Matches {jobMatches?.matches?.length ? `(${jobMatches.matches.length})` : ''}
                    {jobMatches?.jobsWithDirectLinks > 0 && (
                      <span className="ml-1 text-[8px] text-green-500">({jobMatches.jobsWithDirectLinks} direct)</span>
                    )}
                  </button>
                </div>

                {activeTab === 'analysis' && (
                  <div className="space-y-6">
                    <section className="flex flex-col md:flex-row items-center gap-10">
                      <div className="relative flex items-center justify-center w-32 h-32 shrink-0">
                        <svg className="w-full h-full transform -rotate-90">
                          <circle cx="64" cy="64" r="58" stroke="#1A1A1A" strokeWidth="2" fill="transparent" />
                          <motion.circle 
                            cx="64" cy="64" r="58" 
                            stroke="#9A8452" strokeWidth="2" fill="transparent" 
                            strokeDasharray="364.4"
                            initial={{ strokeDashoffset: 364.4 }}
                            animate={{ strokeDashoffset: 364.4 - (364.4 * (result.evaluation?.score || 0)) / 100 }}
                            transition={{ duration: 1.5 }}
                          />
                        </svg>
                        <div className="absolute text-center">
                          <span className="text-4xl font-light font-serif text-white">{result.evaluation?.score || 0}</span>
                          <p className="text-[9px] uppercase tracking-tighter text-[#666]">Score</p>
                        </div>
                      </div>
                      <div className="flex-1 space-y-2 text-center md:text-left">
                        <h2 className="text-3xl font-serif italic text-white">{result.candidateInfo?.name || 'Candidate'}</h2>
                        <p className="text-[#888] text-sm leading-relaxed max-w-xl font-light">
                          {result.evaluation?.qualityAnalysis || 'Analysis complete'}
                        </p>
                        <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 pt-1">
                          {result.candidateInfo?.email && result.candidateInfo.email !== 'Not specified' && (
                            <span className="flex items-center gap-1 text-[10px] font-mono text-[#9A8452] uppercase">
                              <Mail className="w-3 h-3"/> {result.candidateInfo.email}
                            </span>
                          )}
                          {result.candidateInfo?.location && result.candidateInfo.location !== 'Not specified' && (
                            <span className="flex items-center gap-1 text-[10px] font-mono text-[#9A8452] uppercase">
                              <MapPin className="w-3 h-3"/> {result.candidateInfo.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </section>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div className="elegant-card p-5">
                        <h3 className="label-caps !text-[#9A8452] mb-4">Work Experience</h3>
                        <div className="space-y-6">
                          {(result.extractedData?.experience || []).slice(0, 3).map((exp, i) => (
                            <div key={i} className="space-y-1 relative pl-4 border-l border-[#1A1A1A]">
                              <div className="flex items-start justify-between">
                                <h4 className="text-xs font-bold text-white tracking-wide uppercase">{exp.role || 'Role'}</h4>
                                <span className="text-[10px] font-mono text-[#666]">{exp.duration || 'Date'}</span>
                              </div>
                              <p className="text-[10px] text-[#9A8452] uppercase tracking-tighter">{exp.company || 'Company'}</p>
                              <p className="text-[11px] text-[#888] leading-relaxed pt-1 italic font-light">
                                {exp.description || 'No description'}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="elegant-card p-5">
                        <h3 className="label-caps !text-[#9A8452] mb-4">Improvement Tips</h3>
                        <ul className="space-y-3">
                          {(result.suggestions || []).slice(0, 5).map((sug, i) => (
                            <li key={i} className="flex items-start gap-3 text-[11px] text-[#BBB] leading-relaxed">
                              <span className="text-[#9A8452] font-serif tracking-tighter">0{i+1}</span>
                              {sug}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="elegant-card p-5">
                        <h3 className="label-caps !text-[#9A8452] mb-4">Skills to Develop</h3>
                        <div className="flex flex-wrap gap-2">
                          {(result.careerGrowth?.missingSkills || []).map((skill, i) => (
                            <span key={i} className="text-[10px] border border-red-900/30 px-2 py-1 bg-red-950/20 rounded-sm text-red-400">
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="elegant-card p-5">
                        <h3 className="label-caps !text-[#9A8452] mb-4">Recommended Certs</h3>
                        <div className="flex flex-wrap gap-2">
                          {(result.careerGrowth?.recommendedCertifications || []).map((cert, i) => (
                            <span key={i} className="text-[10px] border border-[#1A1A1A] px-2 py-1 bg-[#0D0D0D] rounded-sm text-[#9A8452]">
                              {cert}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'jobs' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <Globe className="w-4 h-4 text-[#9A8452]" />
                        <h3 className="text-sm font-bold text-white">Global Job Matches</h3>
                      </div>
                      <div className="flex gap-2">
                        {jobMatches?.source && (
                          <span className="text-[8px] text-[#666]">Source: {jobMatches.source}</span>
                        )}
                      </div>
                    </div>
                    
                    {loadingJobs ? (
                      <div className="flex items-center justify-center py-12">
                        <Loader2 className="w-8 h-8 animate-spin text-[#9A8452]" />
                        <span className="ml-3 text-[#666]">Finding jobs for you...</span>
                      </div>
                    ) : jobMatches?.matches?.length > 0 ? (
                      <div className="space-y-4">
                        {jobMatches.matches.map((job, idx) => (
                          <motion.div
                            key={idx}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.1 }}
                            className={`elegant-card p-5 transition-all group cursor-pointer ${
                              job.hasValidUrl 
                                ? 'hover:border-green-500/50 hover:shadow-lg hover:shadow-green-500/10' 
                                : 'hover:border-[#9A8452]/30'
                            }`}
                            onClick={() => openJobPost(job.url, job.title, job.company)}
                          >
                            <div className="flex justify-between items-start mb-3">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <h4 className="text-sm font-bold text-white">{job.title}</h4>
                                  {job.matchScore && (
                                    <span className={`text-[9px] px-2 py-0.5 rounded-full ${
                                      job.matchScore >= 80 ? 'bg-green-500/20 text-green-400' :
                                      job.matchScore >= 60 ? 'bg-yellow-500/20 text-yellow-400' :
                                      'bg-red-500/20 text-red-400'
                                    }`}>
                                      {job.matchScore}% Match
                                    </span>
                                  )}
                                  {job.hasValidUrl && (
                                    <span className="text-[8px] px-1.5 py-0.5 bg-green-500/20 text-green-400 rounded flex items-center gap-0.5">
                                      <Check className="w-2 h-2" />
                                      Direct Link
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#9A8452]">{job.company}</p>
                                <p className="text-[10px] text-[#666] mt-1 flex items-center gap-2">
                                  <MapPin className="w-3 h-3" />
                                  {job.location || 'Remote / Global'}
                                </p>
                              </div>
                              <div className="flex flex-col items-end gap-2">
                                <div className="flex items-center gap-1 text-[#9A8452] opacity-0 group-hover:opacity-100 transition-opacity">
                                  <span className="text-[8px]">Apply</span>
                                  <ExternalLink className="w-3 h-3" />
                                </div>
                              </div>
                            </div>
                            
                            {job.description && (
                              <p className="text-[10px] text-[#888] leading-relaxed mb-3 line-clamp-2">
                                {job.description}
                              </p>
                            )}
                            
                            {job.salary && job.salary !== 'Not specified' && (
                              <div className="flex items-center gap-2 mb-3">
                                <TrendingUp className="w-3 h-3 text-[#9A8452]" />
                                <span className="text-[10px] text-[#9A8452]">{job.salary}</span>
                              </div>
                            )}
                            
                            {job.missingSkills && job.missingSkills.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-[#1A1A1A]">
                                <p className="text-[8px] text-[#666] mb-2">Skills to learn:</p>
                                <div className="flex flex-wrap gap-1">
                                  {job.missingSkills.slice(0, 3).map((skill, i) => (
                                    <span key={i} className="text-[8px] px-1.5 py-0.5 bg-red-950/20 text-red-400 rounded">
                                      {skill}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            
                            {job.matchReason && (
                              <div className="mt-2">
                                <p className="text-[9px] text-[#666] italic">{job.matchReason}</p>
                              </div>
                            )}

                            <div className="mt-3 pt-2 text-right">
                              <span className="text-[7px] text-[#444] group-hover:text-[#666] transition-colors">
                                Click to view job posting
                              </span>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12">
                        <Briefcase className="w-12 h-12 text-[#666] mx-auto mb-3 opacity-50" />
                        <p className="text-sm text-[#666]">No matching jobs found</p>
                        <p className="text-[10px] text-[#666] mt-1">Try adding more skills to your resume</p>
                      </div>
                    )}
                    
                    {jobMatches?.totalFound && (
                      <div className="text-center pt-4">
                        <p className="text-[9px] text-[#666]">Found {jobMatches.totalFound} matching jobs worldwide</p>
                        <p className="text-[8px] text-[#666] mt-1">Click any job to apply</p>
                      </div>
                    )}
                  </div>
                )}
              </main>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}