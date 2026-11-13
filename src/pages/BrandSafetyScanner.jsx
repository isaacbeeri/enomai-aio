import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ShieldAlert, 
  ShieldCheck,
  Search, 
  CheckCircle2, 
  XCircle, 
  Loader2, 
  Plus, 
  Trash2,
  AlertTriangle,
  Play,
  ArrowRight,
  Globe,
  Hourglass,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  Compass,
  FileCode,
  Download
} from 'lucide-react';
import { useBrandTheme, useAuth } from '../App';
import CompanyLogo, { OrbitalAnalysisLogo, extractCleanDomain } from '../components/CompanyLogo';
import { generateBrandSafetyPdf } from '../utils/brandSafetyPdf';

export default function BrandSafetyScanner() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  
  const [url, setUrl] = useState('');
  const [brandLogo, setBrandLogo] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [step, setStep] = useState(1); // 1: Input URL, 2: Review Facts, 3: Results
  
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState(''); // 'suggest' or 'audit'
  const [progressStep, setProgressStep] = useState(0);
  const [siteMeta, setSiteMeta] = useState(null);
  const [error, setError] = useState('');
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  
  const [facts, setFacts] = useState([
    { question: 'What is the starting price of the core product or service?', truth: '' },
    { question: 'Where is the company headquartered?', truth: '' },
    { question: 'What is the primary service or product offered?', truth: '' }
  ]);
  
  const [results, setResults] = useState(null);

  // Normalize URL helper
  const normalizeUrl = (raw) => {
    let trimmed = (raw || '').trim();
    if (!trimmed) return '';
    if (!/^https?:\/\//i.test(trimmed)) {
      trimmed = 'https://' + trimmed;
    }
    return trimmed;
  };

  const getDomain = (targetUrl) => {
    return extractCleanDomain(targetUrl);
  };

  const currentDomain = getDomain(url || activeBrand?.domain || '');

  // Pipeline step definitions for both stages
  const suggestPipelineSteps = [
    'Connecting to website & resolving DNS...',
    'Scraping brand metadata, headlines, and entity signals...',
    'Analyzing knowledge footprint across generative search indexes...',
    'Extracting key brand assertions, pricing models, and service offerings...',
    'Synthesizing candidate ground truth probe questions...'
  ];

  const auditPipelineSteps = [
    'Submitting probe queries to Google Gemini 2.5 Flash...',
    'Cross-evaluating ChatGPT (GPT-4o) & Claude knowledge bases...',
    'Comparing AI answers against verified Ground Truth facts...',
    'Detecting data voids, semantic hallucinations & contradictions...',
    'Generating Schema.org JSON-LD structured mitigation code...'
  ];

  const activeSteps = loadingStage === 'suggest' ? suggestPipelineSteps : auditPipelineSteps;

  // Progress timer for loading animations
  useEffect(() => {
    let interval;
    if (loading) {
      setProgressStep(0);
      interval = setInterval(() => {
        setProgressStep((prev) => {
          if (prev < activeSteps.length - 1) {
            return prev + 1;
          }
          return prev;
        });
      }, 1600);
    } else {
      setProgressStep(0);
    }
    return () => clearInterval(interval);
  }, [loading, loadingStage, activeSteps.length]);

  const handleUrlBlur = () => {
    if (url.trim()) {
      const formatted = normalizeUrl(url);
      setUrl(formatted);
      const domain = getDomain(formatted);
      const logo = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
      setBrandLogo(logo);
      updateBrandTheme(domain, logo, '#7c3aed');
    }
  };

  const handleSuggest = async (e) => {
    if (e) e.preventDefault();
    if (!url.trim()) return;

    const formattedUrl = normalizeUrl(url);
    setUrl(formattedUrl);
    
    const domain = getDomain(formattedUrl);
    const initialLogo = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
    setBrandLogo(initialLogo);
    updateBrandTheme(domain, initialLogo, '#7c3aed');

    setLoading(true);
    setLoadingStage('suggest');
    setError('');

    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/brand-safety/suggest', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ url: formattedUrl })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to suggest facts');

      if (data.meta) {
        setSiteMeta(data.meta);
        const resolvedLogo = data.meta.logo_url || initialLogo;
        setBrandLogo(resolvedLogo);
        if (data.meta.company_name) setCompanyName(data.meta.company_name);
        updateBrandTheme(data.meta.company_name || domain, resolvedLogo, data.meta.primary_color);
      }

      if (data.facts && data.facts.length > 0) {
        setFacts(data.facts);
      }
      setStep(2);
    } catch (err) {
      setError(err.message === 'Load failed' ? 'Request timed out or connection was interrupted. You can still review or edit the ground truth facts manually below.' : err.message);
      // Let user proceed to step 2 to input facts manually even on scrape block
      setStep(2);
    } finally {
      setLoading(false);
    }
  };

  const addFact = () => {
    setFacts([...facts, { question: '', truth: '' }]);
  };

  const updateFact = (index, field, value) => {
    const newFacts = [...facts];
    newFacts[index][field] = value;
    setFacts(newFacts);
  };

  const removeFact = (index) => {
    setFacts(facts.filter((_, i) => i !== index));
  };

  const handleRunAudit = async () => {
    const validFacts = facts.filter(f => f.question.trim() && f.truth.trim());
    if (validFacts.length === 0) {
      setError('Please provide at least one valid question and ground truth fact.');
      return;
    }

    const formattedUrl = normalizeUrl(url);
    setUrl(formattedUrl);

    setLoading(true);
    setLoadingStage('audit');
    setError('');

    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/brand-safety/run', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ url: formattedUrl, facts: validFacts, meta: siteMeta })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run audit');

      if (data.meta) {
        const domain = getDomain(formattedUrl);
        const finalLogo = data.meta.logo_url || brandLogo;
        setBrandLogo(finalLogo);
        if (data.meta.company_name) setCompanyName(data.meta.company_name);
        updateBrandTheme(data.meta.company_name || domain, finalLogo, data.meta.primary_color);
      }

      setResults(data.results || []);
      setStep(3);
    } catch (err) {
      setError(err.message === 'Load failed' ? 'Audit request timed out or connection was interrupted. Please try again.' : err.message);
    } finally {
      setLoading(false);
    }
  };

  const copySchemaJson = (res, index) => {
    const schema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": [{
        "@type": "Question",
        "name": res.question,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": res.truth
        }
      }]
    };
    navigator.clipboard.writeText(JSON.stringify(schema, null, 2));
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2500);
  };

  const handleMoveToGeoJourney = () => {
    const cleanUrl = normalizeUrl(url);
    navigate('/journey', { state: { url: cleanUrl } });
  };

  const handleDownloadPdf = async () => {
    if (!results || results.length === 0) return;
    setDownloadingPdf(true);
    try {
      await generateBrandSafetyPdf({
        url,
        companyName: companyName || activeBrand?.name || currentDomain,
        results,
        meta: { company_name: companyName, logo_url: brandLogo },
        user,
        brandColor: activeBrand?.primary_color || '#7c3aed',
        analysisDate: new Date()
      });
    } catch (err) {
      console.error('Failed to generate Brand Safety PDF:', err);
      alert('Error generating PDF: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  // Metrics for step 3
  const totalAudits = results?.length || 0;
  const hallucinatedCount = results?.filter(r => r.hallucinated === true)?.length || 0;
  const unverifiedCount = results?.filter(r => r.hallucinated === null || r.status === 'unverified')?.length || 0;
  const verifiedCount = results?.filter(r => r.hallucinated === false && r.status !== 'unverified')?.length || 0;
  const evaluatedCount = verifiedCount + hallucinatedCount;
  const brandSafetyScore = evaluatedCount > 0 ? Math.round((verifiedCount / evaluatedCount) * 100) : null;

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in pb-16 text-left">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="p-2.5 rounded-2xl bg-primary/10 text-primary border border-primary/20 shadow-sm">
              <ShieldAlert className="w-8 h-8 text-primary" />
            </div>
            Brand Safety Scanner
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400 max-w-2xl text-sm leading-relaxed">
            Detect AI hallucinations and "Data Voids" by cross-checking your verified ground truth facts against LLM responses.
          </p>
        </div>

        {step > 1 && !loading && (
          <button
            onClick={() => { setStep(1); setError(''); setResults(null); }}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-all flex items-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Audit
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-amber-700 dark:text-amber-300 flex items-center gap-3 animate-fade-in text-sm">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500" />
          <p className="flex-1">{error}</p>
        </div>
      )}

      {/* SHARED LOADING SCREEN: STAGE 1 (DISCOVERY) & STAGE 2 (AUDIT) */}
      {loading && (
        <div className="glass-panel rounded-3xl p-10 sm:p-12 text-center flex flex-col items-center justify-center border border-slate-200 dark:border-white/5 gap-6 shadow-xl animate-fade-in">
          <OrbitalAnalysisLogo
            url={url}
            domain={currentDomain}
            logoUrl={brandLogo || activeBrand?.logo_url}
            companyName={companyName || activeBrand?.name}
            subBadgeText={loadingStage === 'suggest' ? 'DISCOVERING BRAND GROUND TRUTH' : 'PROBING AI ENGINES FOR HALLUCINATIONS'}
            size="md"
          />
          
          {/* Sandwatch Progress Bar & Percentage */}
          <div className="w-full max-w-md space-y-2.5">
            <div className="flex justify-between items-center text-xs font-bold text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5 text-primary">
                <Hourglass className="w-3.5 h-3.5 animate-[spin_3s_ease-in-out_infinite]" />
                {Math.round(((progressStep + 1) / activeSteps.length) * 100)}% Complete
              </span>
              <span>Stage {progressStep + 1} of {activeSteps.length}</span>
            </div>
            
            <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden shadow-inner">
              <div 
                className="bg-gradient-to-r from-primary via-indigo-500 to-primary h-2 transition-all duration-500 rounded-full shadow-lg shadow-primary/50" 
                style={{ width: `${((progressStep + 1) / activeSteps.length) * 100}%` }}
              />
            </div>
            
            {/* Live Pipeline Status Checklist */}
            <div className="w-full text-left border border-slate-200 dark:border-white/5 bg-slate-50/70 dark:bg-slate-900/50 p-5 rounded-2xl shadow-sm mt-4">
              <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3.5 flex items-center justify-between">
                <span>{loadingStage === 'suggest' ? 'Fact Extraction Pipeline' : 'Multi-Engine Cross-Check Pipeline'}</span>
                <span className="text-primary font-mono">{progressStep + 1}/{activeSteps.length}</span>
              </h4>
              <div className="space-y-3">
                {activeSteps.map((state, idx) => {
                  const isCompleted = idx < progressStep;
                  const isActive = idx === progressStep;
                  return (
                    <div 
                      key={idx} 
                      className={`flex items-start gap-2.5 text-xs transition-all duration-300 ${
                        isCompleted 
                          ? 'text-slate-500 dark:text-slate-400' 
                          : isActive 
                            ? 'text-slate-900 dark:text-white font-bold' 
                            : 'text-slate-400 dark:text-slate-600 opacity-60'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : isActive ? (
                        <Hourglass className="w-4 h-4 text-primary animate-[spin_3s_ease-in-out_infinite] shrink-0 mt-0.5" />
                      ) : (
                        <div className="w-4 h-4 flex items-center justify-center shrink-0 mt-0.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                        </div>
                      )}
                      <span className="leading-relaxed">{state}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Step 1: URL Input */}
      {step === 1 && !loading && (
        <div className="glass-panel rounded-3xl p-8 border border-slate-200/50 dark:border-white/5 relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
          
          <div className="relative z-10 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Step 1: Discover Ground Truth Brand Facts
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
                Enter your website URL. We will crawl your entity profiles and synthesize candidate facts to test for AI hallucinations.
              </p>
            </div>

            <form onSubmit={handleSuggest} className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Enter brand URL (e.g. wolfsonfriends.com or https://stripe.com)"
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-3.5 pl-12 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-primary transition-all shadow-sm"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onBlur={handleUrlBlur}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading || !url.trim()}
                className="bg-primary hover:bg-primary/90 text-white px-8 py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-primary/25 whitespace-nowrap"
              >
                <span>Suggest Facts</span>
                <Search className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Missing "http" is automatically corrected to valid <span className="font-mono text-primary font-semibold">https://</span></span>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Review & Edit Ground Truth */}
      {step === 2 && !loading && (
        <div className="space-y-6 animate-fade-in">
          <div className="glass-panel rounded-3xl p-8 border border-slate-200/50 dark:border-white/5 space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200 dark:border-white/5">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-1.5 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                  <CompanyLogo
                    url={url}
                    domain={currentDomain}
                    logoUrl={brandLogo || activeBrand?.logo_url}
                    companyName={companyName || activeBrand?.name}
                    className="w-9 h-9 object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    Step 2: Review & Edit Ground Truth Facts
                  </h2>
                  <p className="text-slate-600 dark:text-slate-400 text-sm mt-0.5">
                    Target Domain: <span className="font-semibold text-primary">{currentDomain}</span>. Verify the probe questions and factual answers below.
                  </p>
                </div>
              </div>

              <button
                onClick={() => { setStep(1); setError(''); }}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white font-medium flex items-center gap-1.5"
              >
                ← Change URL
              </button>
            </div>

            <div className="space-y-4">
              {facts.map((fact, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row gap-4 items-start sm:items-center bg-slate-50/80 dark:bg-slate-900/60 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-white/5 transition-all">
                  <div className="flex-1 space-y-3 w-full">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                          Probe Question #{idx + 1}
                        </label>
                      </div>
                      <input
                        type="text"
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-3.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-primary transition-colors"
                        placeholder="e.g. What is the starting price?"
                        value={fact.question}
                        onChange={(e) => updateFact(idx, 'question', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                        Ground Truth Fact
                      </label>
                      <input
                        type="text"
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-3.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-primary transition-colors"
                        placeholder="e.g. $49/month or Friends of Edith Wolfson Medical Center"
                        value={fact.truth}
                        onChange={(e) => updateFact(idx, 'truth', e.target.value)}
                      />
                    </div>
                  </div>
                  
                  {facts.length > 1 && (
                    <button
                      onClick={() => removeFact(idx)}
                      className="p-2.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors mt-2 sm:mt-0"
                      title="Remove Fact"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-slate-200 dark:border-white/5">
              <button
                onClick={addFact}
                className="text-slate-600 dark:text-slate-300 hover:text-primary dark:hover:text-primary flex items-center gap-2 text-sm font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" /> Add Another Fact
              </button>

              <button
                onClick={handleRunAudit}
                disabled={loading}
                className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-white px-8 py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2.5 transition-all shadow-lg shadow-primary/25 disabled:opacity-50"
              >
                <Play className="w-4 h-4" /> Run Brand Safety Audit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Results */}
      {step === 3 && results && !loading && (
        <div className="space-y-8 animate-fade-in">
          {/* Header & Back Button */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-2 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                <CompanyLogo
                  url={url}
                  domain={currentDomain}
                  logoUrl={brandLogo || activeBrand?.logo_url}
                  companyName={companyName || activeBrand?.name}
                  className="w-10 h-10 object-contain"
                />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                  <span>Audit Results for</span>
                  <span className="text-primary">{companyName || currentDomain}</span>
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 font-mono">
                  {currentDomain} • Multi-engine hallucination verification
                </p>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs transition-all shadow-md shadow-primary/20 flex items-center gap-2 disabled:opacity-50"
              >
                {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span>Download Brand Safety Audit PDF</span>
              </button>

              <button
                onClick={() => setStep(2)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-all flex items-center gap-2"
              >
                ← Back to Fact Editor
              </button>
            </div>
          </div>

          {/* Metric Scorecards Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="glass-panel p-5 rounded-2xl border border-slate-200 dark:border-white/5">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Probes</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{totalAudits}</div>
              <div className="text-[11px] text-slate-400 mt-1">Evaluated across engines</div>
            </div>

            <div className="glass-panel p-5 rounded-2xl border border-slate-200 dark:border-white/5">
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verified Facts
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{verifiedCount}</div>
              <div className="text-[11px] text-slate-400 mt-1">Consistent with Truth</div>
            </div>

            <div className="glass-panel p-5 rounded-2xl border border-slate-200 dark:border-white/5">
              <div className="text-xs font-bold text-red-500 uppercase tracking-wider flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5" />
                Hallucinations
              </div>
              <div className="text-2xl font-black text-red-500 mt-1">{hallucinatedCount}</div>
              <div className="text-[11px] text-slate-400 mt-1">Discrepancies flagged</div>
            </div>

            <div className="glass-panel p-5 rounded-2xl border border-slate-200 dark:border-white/5">
              <div className="text-xs font-bold text-primary uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Safety Index
              </div>
              <div className="text-2xl font-black text-primary mt-1">{brandSafetyScore !== null ? `${brandSafetyScore}%` : 'N/A'}</div>
              <div className="text-[11px] text-slate-400 mt-1">Truth accuracy rating</div>
            </div>
          </div>

          {/* Results List */}
          {unverifiedCount > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2 mb-4">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{unverifiedCount} probe(s) could not be evaluated due to missing or unavailable live LLM API credentials and were excluded from the verified score denominator.</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-6">
            {results.map((res, idx) => (
              <div 
                key={idx} 
                className={`glass-panel rounded-2xl overflow-hidden border transition-all ${
                  res.hallucinated === true
                    ? 'border-red-500/40 shadow-lg shadow-red-500/5'
                    : (res.hallucinated === null || res.status === 'unverified')
                      ? 'border-amber-500/40 shadow-lg shadow-amber-500/5'
                      : 'border-emerald-500/40 shadow-lg shadow-emerald-500/5'
                }`}
              >
                {/* Card Header Status */}
                <div className={`px-6 py-4 border-b flex justify-between items-center ${
                  res.hallucinated === true
                    ? 'bg-red-500/10 border-red-500/20'
                    : (res.hallucinated === null || res.status === 'unverified')
                      ? 'bg-amber-500/10 border-amber-500/20'
                      : 'bg-emerald-500/10 border-emerald-500/20'
                }`}>
                  <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2.5">
                    {res.hallucinated === true ? (
                      <><XCircle className="w-5 h-5 text-red-500 shrink-0" /> Hallucination Detected</>
                    ) : (res.hallucinated === null || res.status === 'unverified') ? (
                      <><AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" /> Probe Unverified</>
                    ) : (
                      <><CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" /> Fact Verified</>
                    )}
                  </h3>
                  <span className="text-xs font-mono font-semibold px-2.5 py-1 bg-white/80 dark:bg-slate-900/80 rounded-lg text-slate-700 dark:text-slate-300 border border-slate-200/50 dark:border-white/5">
                    {res.engineName || 'Gemini 2.5 Flash'}
                  </span>
                </div>
                
                <div className="p-6 space-y-6">
                  {/* Two column: Question vs Ground Truth */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Question Asked
                      </div>
                      <div className="font-medium text-sm text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-white/5">
                        {res.question}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                        Ground Truth Fact
                      </div>
                      <div className="font-medium text-sm text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-white/5">
                        {res.truth}
                      </div>
                    </div>
                  </div>

                  {/* AI Response */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      AI Engine Response
                    </div>
                    <div className="text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-white/10 leading-relaxed text-sm">
                      {res.engine_answer}
                    </div>
                  </div>

                  {/* Unverified Probe Notice */}
                  {(res.hallucinated === null || res.status === 'unverified') && res.reason && (
                    <div className="p-4 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300/60 dark:border-amber-500/30 rounded-xl text-xs text-amber-800 dark:text-amber-300 leading-relaxed flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                      <div>
                        <strong className="block mb-0.5">Verification Incomplete:</strong>
                        {res.reason}
                      </div>
                    </div>
                  )}

                  {/* If Hallucinated: Risk Analysis & Schema JSON-LD Fix */}
                  {res.hallucinated === true && (
                    <div className="p-5 bg-red-50/70 dark:bg-red-950/20 border border-red-200/80 dark:border-red-500/25 rounded-2xl space-y-4">
                      <div>
                        <div className="text-xs font-bold text-red-600 dark:text-red-400 mb-1 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4" /> Why this is a risk:
                        </div>
                        <p className="text-sm text-red-700 dark:text-red-300/90 leading-relaxed">
                          {res.reason}
                        </p>
                      </div>
                      
                      <div className="pt-4 border-t border-red-200/60 dark:border-red-500/20 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                            <FileCode className="w-3.5 h-3.5 text-primary" />
                            Recommended Fix (Schema.org JSON-LD Structured Data)
                          </span>
                          <button
                            onClick={() => copySchemaJson(res, idx)}
                            className="text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 transition-colors"
                          >
                            {copiedIndex === idx ? (
                              <><Check className="w-3.5 h-3.5 text-emerald-500" /> Copied</>
                            ) : (
                              <><Copy className="w-3.5 h-3.5" /> Copy Code</>
                            )}
                          </button>
                        </div>
                        <pre className="text-xs font-mono bg-slate-950 text-emerald-400 p-4 rounded-xl overflow-x-auto border border-white/10 shadow-inner">
                          {JSON.stringify({
                            "@context": "https://schema.org",
                            "@type": "FAQPage",
                            "mainEntity": [{
                              "@type": "Question",
                              "name": res.question,
                              "acceptedAnswer": {
                                "@type": "Answer",
                                "text": res.truth
                              }
                            }]
                          }, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* CALL TO ACTION: OFFER TO MOVE TO FULL GEO JOURNEY ANALYSIS */}
          <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent relative shadow-xl shadow-primary/10">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/20 text-primary text-xs font-bold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  Next Step: Complete Audit
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Compass className="w-6 h-6 text-primary shrink-0" />
                  <span>Run Full GEO Journey Audit for {currentDomain}</span>
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Take your analysis further with a full 5-Trait GEO evaluation (Accessibility, Snippability, Semantic Relevance, Topical Authority, and Brand Citations), Google strength indicators, and verified solution code snippets.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf}
                  className="px-5 py-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs sm:text-sm border border-slate-300 dark:border-white/15 transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {downloadingPdf ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Download className="w-4 h-4 text-primary" />}
                  <span>Download Brand Safety Audit PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleMoveToGeoJourney}
                  className="px-6 py-3.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs sm:text-sm transition-all shadow-lg shadow-primary/25 flex items-center justify-center gap-2 group cursor-pointer"
                >
                  <span>Launch Full GEO Journey</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
