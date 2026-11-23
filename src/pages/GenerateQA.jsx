import React, { useState, useEffect, useRef } from 'react';
import { useAuth, useBrandTheme } from '../App';
import { generateQaCompliancePdf } from '../utils/qaCompliancePdf';
import { hasHebrewContent } from '../utils/pdfEngine';
import { triggerBlobDownload } from '../utils/downloadHelper';
import { classifyQaItem, buildAndValidateFaqJsonLd } from '../utils/qaAuditAnalyzer';
import { 
  BrainCircuit, 
  Plus, 
  Trash2, 
  Sparkles, 
  Loader2, 
  CheckCircle2, 
  XCircle, 
  Download, 
  Edit2, 
  Save, 
  AlertCircle,
  AlertTriangle,
  RotateCcw,
  FileCode,
  FileText,
  Globe
} from 'lucide-react';
import CompanyLogo, { OrbitalAnalysisLogo, extractCleanDomain } from '../components/CompanyLogo';

async function safeParseJson(res) {
  const raw = await res.text();
  try {
    return JSON.parse(raw);
  } catch {
    const trimmed = String(raw || '').trim();
    const statusHint = res.status ? ` (HTTP ${res.status})` : '';
    throw new Error(trimmed ? `${trimmed.slice(0, 120)}${statusHint} — please retry in a moment.` : `Server returned non-JSON response${statusHint}.`);
  }
}

export default function GenerateQA() {
  const { user, setUser } = useAuth();
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  
  const isPremium = user?.is_premium === 1;
  const maxQuestions = isPremium ? 50 : 30;

  const inFlightRef = useRef(false);
  const [url, setUrl] = useState('');
  const [targetLogo, setTargetLogo] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [numQuestions, setNumQuestions] = useState(3);
  const [focusAreas, setFocusAreas] = useState(['general']);
  const [languages, setLanguages] = useState(['english']);
  const [targetQueries, setTargetQueries] = useState(['']);
  
  const [loading, setLoading] = useState(false);
  const [progressStep, setProgressStep] = useState(0);
  const [qas, setQas] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [skippedQuestions, setSkippedQuestions] = useState([]);
  const [shortfallNote, setShortfallNote] = useState('');
  const [editQuestion, setEditQuestion] = useState('');
  const [editAnswer, setEditAnswer] = useState('');
  const [domainFilterOnly, setDomainFilterOnly] = useState(true);
  const [error, setError] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const progressStates = [
    "Crawling website metadata and main landing content...",
    "Extracting E-E-A-T entity signals and brand authority markers...",
    "Analyzing semantic keyword hierarchies and user intents...",
    "Simulating query visibility gaps on generative search engines...",
    "Drafting GEO-targeted questions and citable answers across active AI models...",
    "Distributing Q&A counts evenly across selected target languages...",
    "Fact-checking answers & verifying Schema compatibility...",
    "Saving verified Q&A pairs to database ledger..."
  ];

  const [validationSubStep, setValidationSubStep] = useState(0);

  useEffect(() => {
    const savedActiveUrl = sessionStorage.getItem('qa_active_url') || '';
    if (savedActiveUrl && !url) {
      setUrl(savedActiveUrl);
    }
    fetchSavedQas(savedActiveUrl || url, domainFilterOnly);
  }, []);

  useEffect(() => {
    let interval;
    if (loading) {
      setProgressStep(0);
      interval = setInterval(() => {
        setProgressStep((prev) => Math.min(prev + 1, progressStates.length - 1));
      }, 1500);
    } else {
      setProgressStep(0);
    }
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    let subInterval;
    if (loading && progressStep === 6) {
      setValidationSubStep(1);
      subInterval = setInterval(() => {
        setValidationSubStep((prev) => Math.min(prev + 1, numQuestions));
      }, 1800);
    } else {
      setValidationSubStep(0);
    }
    return () => clearInterval(subInterval);
  }, [loading, progressStep, numQuestions]);

  const focusOptions = [
    { value: 'general', label: 'Overview / General' },
    { value: 'product', label: 'Product Features' },
    { value: 'service', label: 'Service Offerings' },
    { value: 'support', label: 'Support / FAQs' },
    { value: 'about', label: 'About / Company' }
  ];

  const langOptions = [
    { value: 'english', label: 'English' },
    { value: 'french', label: 'French' },
    { value: 'german', label: 'German' },
    { value: 'dutch', label: 'Dutch' },
    { value: 'japanese', label: 'Japanese' },
    { value: 'mandarin', label: 'Mandarin' },
    { value: 'hebrew', label: 'Hebrew' },
    { value: 'arabic', label: 'Arabic' },
    { value: 'spanish', label: 'Spanish' }
  ];

  const handleLanguageChange = (val) => {
    if (languages.includes(val)) {
      if (languages.length > 1) {
        setLanguages(languages.filter(l => l !== val));
      }
    } else {
      setLanguages([...languages, val]);
    }
  };

  const getExportFileName = (extension) => {
    const userClean = (user?.username || user?.email?.split('@')[0] || 'user').toLowerCase().replace(/[^a-z0-9]/g, '_');
    
    let siteClean = 'website';
    try {
      const targetUrl = url || qas[0]?.website_url || 'website';
      const parsedUrl = targetUrl.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
      siteClean = parsedUrl.replace(/[^a-z0-9]/g, '_');
    } catch (e) {
      siteClean = 'website';
    }

    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const dateStr = `${day}${month}${year}${hours}${minutes}`;

    return `${userClean}_${siteClean}_qa_${dateStr}.${extension}`;
  };



  const fetchSavedQas = async (targetUrl = url, filterByDomain = domainFilterOnly) => {
    const token = localStorage.getItem('geo_token');
    try {
      const cleaned = (targetUrl || '').trim();
      if (filterByDomain && !cleaned) {
        setQas([]);
        return;
      }
      const query = filterByDomain && cleaned ? `?website_url=${encodeURIComponent(cleaned)}` : '';
      const res = await fetch(`/api/qa/list${query}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await safeParseJson(res);
        const items = Array.isArray(data) ? data : (data.qas || []);
        setQas(items);
      }
    } catch (err) {
      console.error('Failed to fetch Q&As', err);
    }
  };

    const handleAddQuery = () => {
    setTargetQueries([...targetQueries, '']);
  };

  const handleQueryChange = (index, value) => {
    const updated = [...targetQueries];
    updated[index] = value;
    setTargetQueries(updated);
  };

  const handleRemoveQuery = (index) => {
    setTargetQueries(targetQueries.filter((_, i) => i !== index));
  };

  const handleFocusChange = (val) => {
    if (focusAreas.includes(val)) {
      setFocusAreas(focusAreas.filter(f => f !== val));
    } else {
      setFocusAreas([...focusAreas, val]);
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!url || inFlightRef.current || loading) return;
    inFlightRef.current = true;
    const idempotencyKey = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : `qa-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    setLoading(true);
    setQas([]);
    setError('');
    setShortfallNote('');
    if (url && url.trim()) {
      sessionStorage.setItem('qa_active_url', url.trim());
    }

    const cleanDomain = extractCleanDomain(url);
    const initialLogo = `https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=128`;
    setTargetLogo(initialLogo);

    const token = localStorage.getItem('geo_token');
    const filteredTargets = targetQueries.filter(q => q.trim() !== '');

    try {
      // Pre-validate website reachability and fetch brand theme before running LLM Q&A generation
      const previewRes = await fetch('/api/journey/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      const previewData = await safeParseJson(previewRes);
      if (!previewRes.ok || previewData.is_unreachable) {
        setTargetLogo('');
        throw new Error(previewData.error || previewData.message || `The website "${cleanDomain}" does not exist or could not be reached.`);
      }
      const resolvedLogo = previewData.logo_url || initialLogo;
      setTargetLogo(resolvedLogo);
      if (previewData.company_name) {
        setCompanyName(previewData.company_name);
        updateBrandTheme(previewData.company_name, resolvedLogo, previewData.primary_color);
      }

      const startRes = await fetch('/api/qa/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify({
          url,
          num_questions: numQuestions,
          focus_areas: focusAreas,
          languages,
          target_questions: filteredTargets
        })
      });

      const startData = await safeParseJson(startRes);
      if (!startRes.ok && startRes.status !== 202) {
        throw new Error(startData.error || startData.message || 'Q&A generation failed');
      }

      let data;
      if (startData.status === 'completed' && startData.result) {
        data = startData.result;
      } else {
        const jobId = startData.job_id;
        if (!jobId) {
          throw new Error('Q&A job failed to initialize.');
        }
        const pollDeadline = Date.now() + 240000;
        let consecutivePollErrors = 0;
        while (Date.now() < pollDeadline) {
          await new Promise((r) => setTimeout(r, 1800));
          let pollRes;
          let pollData;
          try {
            pollRes = await fetch(`/api/qa/status/${encodeURIComponent(jobId)}`, {
              headers: { 'Authorization': `Bearer ${token}` }
            });
            pollData = await safeParseJson(pollRes);
            consecutivePollErrors = 0;
          } catch (pollErr) {
            consecutivePollErrors += 1;
            if (consecutivePollErrors >= 4) {
              throw pollErr;
            }
            continue;
          }
          if (!pollRes.ok) {
            throw new Error(pollData.error || 'Failed to check Q&A generation status');
          }
          if (pollData.status === 'failed') {
            throw new Error(pollData.error || pollData.result?.error || 'Q&A generation failed');
          }
          if (pollData.status === 'completed') {
            data = pollData.result || {};
            break;
          }
        }
        if (!data) {
          throw new Error('Q&A generation timed out while waiting for completion. Please retry.');
        }
      }

      if (data.meta) {
        const finalLogo = data.meta.logo_url || targetLogo || initialLogo;
        setTargetLogo(finalLogo);
        if (data.meta.company_name) setCompanyName(data.meta.company_name);
        updateBrandTheme(data.meta.company_name || cleanDomain, finalLogo, data.meta.primary_color);
      }

      if (Array.isArray(data.skipped_target_questions) && data.skipped_target_questions.length > 0) {
        setSkippedQuestions(data.skipped_target_questions);
      } else {
        setSkippedQuestions([]);
      }
      setShortfallNote(data.shortfall_reason || '');

      if (data.tokens_remaining !== undefined && setUser) {
        setUser((prev) => (prev ? { ...prev, tokens_remaining: data.tokens_remaining } : prev));
      }
      if (!data.qa_pairs || data.qa_pairs.length === 0) {
        throw new Error('No new unique Q&A pairs were returned for this configuration. Try different target questions or focus areas.');
      }
      setQas(data.qa_pairs);
    } catch (err) {
      setError(err.message);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  const startEdit = (qa) => {
    setEditingId(qa.id);
    setEditQuestion(qa.question);
    setEditAnswer(qa.answer);
  };

  const saveEdit = async (id) => {
    const token = localStorage.getItem('geo_token');
    setError('');
    try {
      const res = await fetch(`/api/qa/update/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ question: editQuestion, answer: editAnswer })
      });
      const data = await safeParseJson(res).catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to save Q&A edit.');
        return;
      }
      const savedRow = data.qa || data;
      const updated = qas.map(q => {
        if (q.id === id) {
          return {
            ...q,
            ...savedRow,
            question: savedRow.question || editQuestion,
            answer: savedRow.answer || editAnswer
          };
        }
        return q;
      });
      setQas(updated);
      setEditingId(null);
    } catch (err) {
      setError(err.message || 'Network error while saving Q&A edit.');
    }
  };

  const handleDelete = async (id) => {
    const token = localStorage.getItem('geo_token');
    try {
      const res = await fetch(`/api/qa/delete/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setQas(qas.filter(q => q.id !== id));
      }
    } catch (err) {
      console.error('Delete failed:', err.message);
    }
  };

  const getVerifiedQas = (list) => (Array.isArray(list) ? list : []).filter(
    (q, idx) => classifyQaItem(q, idx).editorialApproval === 'ready'
  );

  const handleExportSchema = () => {
    const readyQas = getVerifiedQas(qas);
    const schemaCheck = buildAndValidateFaqJsonLd(readyQas);
    if (!schemaCheck.valid) {
      setError('FAQPage JSON-LD export requires at least one publish-ready Q&A pair (grounded, language-verified, and without brand/legal edit flags).');
      return;
    }

    const blob = new Blob([schemaCheck.jsonString], { type: 'application/json' });
    triggerBlobDownload(blob, getExportFileName('json'));
  };

  const handleExportText = () => {
    const content = qas.map((q, idx) => `Q${idx+1}: ${q.question}\nA${idx+1}: ${q.answer}\n`).join('\n---\n\n');
    const blob = new Blob([content], { type: 'text/plain' });
    triggerBlobDownload(blob, getExportFileName('txt'));
  };

  const handleDownloadFullReport = async () => {
    if (qas.length === 0) return;
    setDownloadingPdf(true);
    try {
      const effectiveUrl = url || qas[0]?.website_url || '';
      const effectiveCompany = companyName || activeBrand?.name || (effectiveUrl ? effectiveUrl.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0].toUpperCase() : '');
      await generateQaCompliancePdf({
        url: effectiveUrl,
        companyName: effectiveCompany,
        brandLogoUrl: targetLogo || activeBrand?.logo_url || '',
        qas,
        user,
        brandColor: activeBrand?.primary_color || '#7c3aed',
        languages: languages
      });
    } catch (err) {
      console.error('Error generating Q&A Compliance PDF:', err);
      alert('Error generating PDF: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-8 text-left">
      <div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <BrainCircuit className="w-8 h-8 text-primary" />
          GEO Q&A Workspace
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Generate fact-checked Q&As targeted to satisfy generative engine retrieval indices.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 min-w-0 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
              Workspace Parameters
            </h3>

            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Website URL
                </label>
                <input
                  type="text"
                  required
                  disabled={loading}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="e.g. stripe.com"
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-primary disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Questions to Generate
                </label>
                <input
                  type="number"
                  min="1"
                  max={maxQuestions}
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(Math.min(maxQuestions, Math.max(1, parseInt(e.target.value) || 1)))}
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-primary"
                />
                <span className="text-[9px] text-slate-500 mt-1 block">Limit: {isPremium ? '50 Q&As (Premium Account)' : '30 Q&As (Standard / Beta Account)'}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Focus Pillars
                </label>
                <div className="space-y-2 mt-1">
                  {focusOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={focusAreas.includes(opt.value)}
                        onChange={() => handleFocusChange(opt.value)}
                        className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-primary focus:ring-primary w-3.5 h-3.5"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 uppercase">
                  Target Languages (distributed evenly)
                </label>
                <div className="grid grid-cols-2 gap-2 mt-1 max-h-36 overflow-y-auto pr-1">
                  {langOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={languages.includes(opt.value)}
                        onChange={() => handleLanguageChange(opt.value)}
                        className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-primary focus:ring-primary w-3.5 h-3.5"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                    Target Semantic Queries
                  </label>
                  <button
                    type="button"
                    onClick={handleAddQuery}
                    className="text-[10px] font-bold text-primary hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    + Add Question
                  </button>
                </div>
                
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {targetQueries.map((q, idx) => (
                    <div key={idx} className="flex gap-2 min-w-0">
                      <input
                        type="text"
                        value={q}
                        onChange={(e) => handleQueryChange(idx, e.target.value)}
                        placeholder={`e.g. how does ${url || 'brand'} scale?`}
                        className="flex-1 min-w-0 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-primary"
                      />
                      {targetQueries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveQuery(idx)}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-500 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary/95 text-white font-semibold text-sm py-3 rounded-xl transition-all shadow-lg shadow-primary/20 hover:shadow-primary/30 mt-6 flex items-center justify-center"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2" />
                    <span>Generate & Validate</span>
                  </>
                )}
              </button>

              {error && (
                <div className="mt-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 animate-fade-in flex flex-col gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-semibold text-xs text-amber-300">Generation Stopped</h4>
                      <p className="text-xs text-amber-200/80 mt-0.5 leading-relaxed">{String(error).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => { setError(''); setUrl(''); }}
                    type="button"
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-sm flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restart with Another Website
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>

        <div className="lg:col-span-8 min-w-0 space-y-6">
          {qas.length > 0 && (
            <div className="space-y-4">
              {/* Reviewed Company Brand Header */}
              <div className="glass-panel rounded-2xl p-5 border-l-4 border-l-primary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-2 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                    <CompanyLogo
                      url={url || qas[0]?.website_url || ''}
                      domain={extractCleanDomain(url || qas[0]?.website_url || '')}
                      logoUrl={targetLogo || activeBrand?.logo_url || (extractCleanDomain(url || qas[0]?.website_url || '') ? `https://www.google.com/s2/favicons?domain=${extractCleanDomain(url || qas[0]?.website_url || '')}&sz=128` : '')}
                      companyName={companyName || activeBrand?.name || (extractCleanDomain(url || qas[0]?.website_url || '') ? (extractCleanDomain(url || qas[0]?.website_url || '').split('.')[0].charAt(0).toUpperCase() + extractCleanDomain(url || qas[0]?.website_url || '').split('.')[0].slice(1)) : 'Saved Q&A Workspace')}
                      className="w-10 h-10 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                      Reviewed Website
                    </span>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                      {companyName || activeBrand?.name || (extractCleanDomain(url || qas[0]?.website_url || '') ? (extractCleanDomain(url || qas[0]?.website_url || '').split('.')[0].charAt(0).toUpperCase() + extractCleanDomain(url || qas[0]?.website_url || '').split('.')[0].slice(1)) : 'Saved Q&A Workspace')}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">{url || qas[0]?.website_url || 'Saved Workspace'}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
                    {getVerifiedQas(qas).length} Verified / {qas.length} Total Pairs
                  </span>
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">{qas.length} generated pairs</span>
                <div className="flex flex-wrap gap-2">
                  <button
                type="button"
                onClick={() => {
                  const next = !domainFilterOnly;
                  setDomainFilterOnly(next);
                  fetchSavedQas(url, next);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
              >
                {domainFilterOnly ? 'Scope: Current Domain' : 'Scope: All Domains'}
              </button>
              <button
                    onClick={handleExportSchema}
                    disabled={getVerifiedQas(qas).length === 0}
                    title={getVerifiedQas(qas).length === 0 ? 'Requires at least 1 AI-verified Q&A pair before exporting FAQPage JSON-LD' : 'Download Verified FAQPage JSON-LD'}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs transition-colors ${getVerifiedQas(qas).length === 0 ? 'bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-white/5 text-slate-400 cursor-not-allowed opacity-60' : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-300 hover:text-primary cursor-pointer'}`}
                  >
                    <FileCode className="w-3.5 h-3.5" />
                    <span>Verified FAQ Schema ({getVerifiedQas(qas).length})</span>
                  </button>
                  <button
                    onClick={handleExportText}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-xs text-slate-600 dark:text-slate-300 hover:text-primary transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>TXT</span>
                  </button>
                  {(() => {
                    const hasHebrewQas = qas.some((q) => String(q?.language || '').toLowerCase() === 'hebrew' || hasHebrewContent([q?.question, q?.answer, q?.category]));
                    return (
                      <button
                        onClick={() => !hasHebrewQas && handleDownloadFullReport()}
                        disabled={downloadingPdf || hasHebrewQas}
                        title={hasHebrewQas ? 'Hebrew PDF export is temporarily gated while RTL PDF text-layer encoding is upgraded' : 'Download Q&A Compliance Report (PDF)'}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/95 text-white text-xs font-bold shadow-md shadow-primary/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        <span>{hasHebrewQas ? 'PDF Gated (Hebrew RTL)' : (downloadingPdf ? 'Generating PDF...' : 'Download Report')}</span>
                      </button>
                    );
                  })()}
                </div>
              </div>

              {shortfallNote && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{shortfallNote}</span>
                </div>
              )}

              {/* Next Steps Placement Instructions — gated behind verified pairs */}
              {getVerifiedQas(qas).length > 0 ? (
                <div className="glass-panel rounded-2xl p-5 border border-primary/20 bg-gradient-to-r from-primary/5 to-transparent space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <FileCode className="w-4 h-4 text-primary" />
                    <span>Next Steps: How to Implement your Q&amp;A Schema ({getVerifiedQas(qas).length} Verified)</span>
                  </h4>
                  <div className="text-xs text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
                    <p>
                      1. Click the <strong>Verified FAQ Schema</strong> button above to download your validated structured JSON-LD markup file.
                    </p>
                    <p>
                      2. Open the downloaded <code>.json</code> file and copy its contents.
                    </p>
                    <p>
                      3. Paste the code block inside the <strong><code>&lt;head&gt;</code></strong> or at the bottom of the body tag of your website's main page.
                    </p>
                    <p>
                      4. Verify that search engines can read it by pasting your live URL into Google's public <a href="https://search.google.com/test/rich-results" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-semibold">Rich Results Test Tool</a>.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="glass-panel rounded-2xl p-5 border border-amber-500/30 bg-amber-500/5 space-y-2">
                  <h4 className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Schema Deployment Gated: 0 AI-Verified Pairs</span>
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Unverified drafts are intentionally excluded from publishable <code>FAQPage</code> JSON-LD so unconfirmed claims are not injected into production markup. Review drafts or rerun when AI verification is online before exporting schema.
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="space-y-4">
            {loading && (
              <div className="glass-panel rounded-2xl p-10 sm:p-12 text-center flex flex-col items-center justify-center border border-slate-200 dark:border-white/5 gap-6 shadow-xl animate-fade-in">
                <OrbitalAnalysisLogo
                  url={url}
                  domain={extractCleanDomain(url)}
                  logoUrl={targetLogo || activeBrand?.logo_url}
                  companyName={companyName || activeBrand?.name}
                  subBadgeText="GENERATING FACT-CHECKED Q&AS"
                  size="md"
                />
                
                {/* Progress bar and checklist */}
                <div className="w-full max-w-md space-y-4">
                  <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-primary h-1.5 transition-all duration-500 rounded-full" 
                      style={{ width: `${((progressStep + 1) / progressStates.length) * 100}%` }}
                    ></div>
                  </div>
                  
                  <div className="w-full text-left border border-[#EAE2F8] dark:border-white/5 bg-[#FAF8FF] dark:bg-slate-900/40 p-5 rounded-2xl shadow-sm">
                    <h4 className="text-[10px] font-bold text-[#6E6585] dark:text-slate-500 uppercase tracking-widest mb-3">Generation Pipeline Status</h4>
                    <div className="space-y-3">
                      {progressStates.map((state, idx) => {
                        const isCompleted = idx < progressStep;
                        const isActive = idx === progressStep;
                        return (
                          <div key={idx} className={`flex items-start gap-2.5 text-xs transition-all duration-300 ${isCompleted ? 'text-[#524C66] dark:text-slate-400' : isActive ? 'text-[#141026] dark:text-slate-100 font-bold' : 'text-slate-400 dark:text-slate-600 opacity-60'}`}>
                            {isCompleted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            ) : isActive ? (
                              <Loader2 className="w-4 h-4 text-primary animate-spin shrink-0 mt-0.5" />
                            ) : (
                              <div className="w-4 h-4 flex items-center justify-center shrink-0 mt-0.5">
                                <div className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700"></div>
                              </div>
                            )}
                            <span className="leading-relaxed">
                              {isActive && idx === 6 && validationSubStep > 0
                                ? `${state} (Verifying Q&A ${validationSubStep} of ${numQuestions})`
                                : state}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!loading && qas.length === 0 ? (
              <div className="glass-panel rounded-2xl p-12 text-center text-[#524C66] dark:text-slate-400">
                <BrainCircuit className="w-12 h-12 text-[#8B5CF6]/50 dark:text-slate-700 mx-auto mb-4" />
                <h4 className="text-base font-bold text-[#141026] dark:text-slate-300">Workspace Empty</h4>
                <p className="text-xs mt-1">Configure your parameters and trigger generation to begin.</p>
              </div>
            ) : (
              qas.map((qa) => {
                const isEditing = editingId === qa.id;
                return (
                  <div key={qa.id} className="glass-panel rounded-2xl p-6 space-y-4 hover:border-slate-300/50 dark:hover:border-white/10 transition-colors relative group">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        {(qa.validated === true || qa.validated === 1) ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> {qa.source_quote || qa.grounding_status === 'site_grounded' || qa.grounding_status === 'search_cited' ? 'AI Verified & Source Grounded' : 'AI Verified'}
                          </span>
                        ) : (qa.source_quote || qa.grounding_status === 'site_grounded' || qa.grounding_status === 'search_cited') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                            <AlertCircle className="w-3 h-3" /> Source Grounded (Unverified Draft)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            <AlertCircle className="w-3 h-3" /> Unverified Draft
                          </span>
                        )}
                        <span className="text-[10px] text-[#6E6585] dark:text-slate-400 font-semibold tracking-wider uppercase bg-[#F4ECFD] dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-[#E9DDFB] dark:border-white/5">
                          {qa.category}
                        </span>
                      </div>

                      <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        {isEditing ? (
                          <button
                            onClick={() => saveEdit(qa.id)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/5 dark:hover:bg-emerald-500/10"
                          >
                            <Save className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => startEdit(qa)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(qa.id)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-500 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">Question</span>
                        {isEditing ? (
                          <input
                            type="text"
                            value={editQuestion}
                            onChange={(e) => setEditQuestion(e.target.value)}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm text-slate-900 dark:text-slate-100 mt-1 focus:outline-none focus:border-primary"
                          />
                        ) : (
                          <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 leading-snug">{qa.question}</p>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">Answer</span>
                        {isEditing ? (
                          <textarea
                            value={editAnswer}
                            onChange={(e) => setEditAnswer(e.target.value)}
                            rows={3}
                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-sm text-slate-900 dark:text-slate-100 mt-1 focus:outline-none focus:border-primary resize-y"
                          />
                        ) : (
                          <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">{qa.answer}</p>
                        )}
                      </div>
                    </div>

                    {(qa.source_url || qa.source_quote) && (
                      <div className="p-2.5 rounded-lg bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200 dark:border-white/5 text-[11px] space-y-1">
                        {qa.source_url && (
                          <div className="font-mono text-[10px] text-primary truncate">
                            Source: {qa.source_url}
                          </div>
                        )}
                        {qa.source_quote && (
                          <blockquote className="text-slate-600 dark:text-slate-300 italic border-l-2 border-primary/40 pl-2">
                            "{qa.source_quote}"
                          </blockquote>
                        )}
                      </div>
                    )}
                    {qa.validation_note && (
                      <div className="text-[10px] text-slate-500 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200 dark:border-white/5 flex gap-2">
                        <span className="font-bold text-slate-400 shrink-0">Validation Notes:</span>
                        <span>{qa.validation_note}</span>
                      </div>
                    )}

                    {qa.referral_check && qa.referral_check.is_referring_target === true && qa.referral_check.simulated_response && (
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20 flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span><strong>Simulated Answer Preview:</strong> Simulated model response references your brand (not a live public search citation).</span>
                      </div>
                    )}

                    {qa.referral_check && qa.referral_check.is_referring_target === false && (
                      <div className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20 flex flex-col gap-1.5 leading-relaxed">
                        <div className="flex items-center gap-1.5 font-bold">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Competitor Citation Warning</span>
                        </div>
                        <span>{qa.referral_check.alert_message} (Simulated answers reference: <strong>{qa.referral_check.referred_entities?.join(', ') || 'Competitors'}</strong> instead of your site).</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
