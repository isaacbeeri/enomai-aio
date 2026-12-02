import React, { useState, useEffect, useRef } from 'react';
import { useAuth, useBrandTheme } from '../App';
import { generateQaCompliancePdf } from '../utils/qaCompliancePdf';
import { triggerBlobDownload, buildQaAiWebBuilderSpec, downloadQaAiWebBuilderSpec } from '../utils/downloadHelper';
import {
  classifyQaBatch,
  buildAndValidateFaqJsonLd,
  resolveLanguageMeta,
  normalizeLanguageKey,
  SUPPORTED_LANGUAGES
} from '../utils/qaAuditAnalyzer';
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
  Globe,
  Cpu,
  Copy,
  ShieldCheck,
  X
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
  const [liveStage, setLiveStage] = useState('');
  const [liveEngine, setLiveEngine] = useState('');
  const [liveTickerItems, setLiveTickerItems] = useState([]);
  const [qas, setQas] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [skippedQuestions, setSkippedQuestions] = useState([]);
  const [shortfallNote, setShortfallNote] = useState('');
  const [editQuestion, setEditQuestion] = useState('');
  const [editAnswer, setEditAnswer] = useState('');
  const [domainFilterOnly, setDomainFilterOnly] = useState(true);
  const [error, setError] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [siteMeta, setSiteMeta] = useState(null);
  const [customLanguageInput, setCustomLanguageInput] = useState('');
  const [savingEditId, setSavingEditId] = useState(null);
  const [builderScopeLanguage, setBuilderScopeLanguage] = useState('all');
  const [builderHtmlLayout, setBuilderHtmlLayout] = useState('accordion');
  const [aiBuilderSpecInfo, setAiBuilderSpecInfo] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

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
    const normVal = normalizeLanguageKey(val);
    const existingMatch = languages.find((l) => normalizeLanguageKey(l) === normVal);
    if (existingMatch) {
      if (languages.length > 1) {
        setLanguages(languages.filter(l => normalizeLanguageKey(l) !== normVal));
      }
    } else {
      setLanguages([...languages, val]);
    }
  };

  const handleAddCustomLanguage = () => {
    const raw = String(customLanguageInput || '').trim();
    if (!raw) return;
    const norm = normalizeLanguageKey(raw);
    const alreadyAdded = languages.some((l) => normalizeLanguageKey(l) === norm || l.toLowerCase() === raw.toLowerCase());
    if (!alreadyAdded) {
      setLanguages([...languages, raw]);
    }
    setCustomLanguageInput('');
  };

  const customLanguages = React.useMemo(
    () => languages.filter((l) => !SUPPORTED_LANGUAGES.includes(normalizeLanguageKey(l))),
    [languages]
  );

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



  const fetchSavedQas = async (targetUrl = url, filterByDomain = domainFilterOnly, { allowWhileInFlight = false } = {}) => {
    const token = localStorage.getItem('geo_token');
    try {
      const cleaned = (targetUrl || '').trim();
      if (filterByDomain && !cleaned) {
        setQas([]);
        return;
      }
      const params = new URLSearchParams();
      if (filterByDomain && cleaned) {
        params.set('website_url', cleaned);
        params.set('include_meta', '1');
      }
      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/qa/list${query}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        if (inFlightRef.current && !allowWhileInFlight) return [];
        const data = await safeParseJson(res);
        if (inFlightRef.current && !allowWhileInFlight) return [];
        const items = Array.isArray(data) ? data : (data.qas || []);
        setQas(items);
        if (!Array.isArray(data) && data.site_meta) {
          setSiteMeta(data.site_meta);
          if (data.site_meta.company_name && !companyName) setCompanyName(data.site_meta.company_name);
          if (data.site_meta.logo_url && !targetLogo) setTargetLogo(data.site_meta.logo_url);
        }
        return items;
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
    setLiveStage('Initializing Q&A workspace...');
    setLiveEngine('');
    setLiveTickerItems([]);
    setQas([]);
    setError('');
    setShortfallNote('');
    setAiBuilderSpecInfo(null);
    setBuilderScopeLanguage('all');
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
      const seededTicker = [];
      const previewBrand = previewData.company_name || cleanDomain;
      if (previewData.description && String(previewData.description).trim().length > 15) {
        seededTicker.push({
          type: 'company',
          label: previewBrand,
          text: String(previewData.description).trim().slice(0, 180)
        });
      }
      if (previewData.title && String(previewData.title).trim().length > 5) {
        seededTicker.push({
          type: 'company',
          label: 'Brand Snapshot',
          text: String(previewData.title).trim().slice(0, 140)
        });
      }
      if (seededTicker.length > 0) {
        setLiveTickerItems(seededTicker);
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
        if (startData.stage) setLiveStage(startData.stage);
        if (startData.engine) setLiveEngine(startData.engine);
        const qCount = Math.max(1, Number(numQuestions) || 3);
        const hardCapDeadline = Date.now() + Math.max(600000, 360000 + qCount * 12000);
        let pollDeadline = Date.now() + Math.max(300000, 240000 + qCount * 8000);
        let lastSeenStage = startData.stage || '';
        let consecutivePollErrors = 0;

        const mapBackendStageToStep = (stageText = '', engineText = '') => {
          const s = String(stageText || '').toLowerCase();
          const eng = String(engineText || '').toLowerCase();
          if (s.includes('saving') || eng.includes('database')) return 7;
          if (s.includes('citation') || s.includes('fact-check') || eng.includes('validator') || eng.includes('referral')) return 6;
          if (s.includes('drafting') || eng.includes('multi-engine')) return 4;
          if (s.includes('grounding') || s.includes('evidence') || eng.includes('grounding')) return 2;
          return null;
        };

        while (Date.now() < Math.min(pollDeadline, hardCapDeadline)) {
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
            if (consecutivePollErrors >= 5) {
              throw pollErr;
            }
            continue;
          }
          if (!pollRes.ok) {
            throw new Error(pollData.error || 'Failed to check Q&A generation status');
          }
          if (pollData.status === 'running') {
            pollDeadline = Math.min(hardCapDeadline, Math.max(pollDeadline, Date.now() + 120000));
          }
          if (Array.isArray(pollData.ticker_items) && pollData.ticker_items.length > 0) {
            setLiveTickerItems(pollData.ticker_items);
          }
          if (pollData.stage) {
            setLiveStage(pollData.stage);
            if (pollData.stage !== lastSeenStage) {
              lastSeenStage = pollData.stage;
            }
          }
          if (pollData.engine) setLiveEngine(pollData.engine);
          const mappedStep = mapBackendStageToStep(pollData.stage, pollData.engine);
          if (mappedStep !== null) {
            setProgressStep((prev) => Math.max(prev, mappedStep));
          }
          if (pollData.status === 'failed') {
            throw new Error(pollData.error || pollData.result?.error || 'Q&A generation failed');
          }
          if (pollData.status === 'completed') {
            setProgressStep(progressStates.length - 1);
            data = pollData.result || {};
            break;
          }
        }
        if (!data) {
          // Before surfacing a timeout error, check if the backend already persisted the Q&As
          try {
            const recovered = await fetchSavedQas(url, domainFilterOnly, { allowWhileInFlight: true });
            if (Array.isArray(recovered) && recovered.length > 0) {
              return;
            }
          } catch (_) {
            // Fall through to timeout message
          }
          throw new Error('Q&A generation timed out while waiting for completion. Please retry.');
        }
      }

      if (data.meta) {
        setSiteMeta(data.meta);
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
      setLiveStage('');
      setLiveEngine('');
      setLiveTickerItems([]);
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
    setSavingEditId(id);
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
      setAiBuilderSpecInfo(null);
      setEditingId(null);
    } catch (err) {
      setError(err.message || 'Network error while saving Q&A edit.');
    } finally {
      setSavingEditId(null);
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
        setAiBuilderSpecInfo(null);
      }
    } catch (err) {
      console.error('Delete failed:', err.message);
    }
  };

  const classifiedQas = React.useMemo(() => classifyQaBatch(qas), [qas]);

  const verifiedReadyQas = React.useMemo(
    () => classifiedQas.filter((item) => item.editorialApproval === 'ready' && Boolean(String(item.source_quote || '').trim())),
    [classifiedQas]
  );

  const verifiedLanguageGroups = React.useMemo(() => {
    const map = new Map();
    for (const item of verifiedReadyQas) {
      const meta = item.languageMeta || resolveLanguageMeta(item.language, `${item.question} ${item.answer}`);
      if (!map.has(meta.key)) {
        map.set(meta.key, { ...meta, count: 0 });
      }
      map.get(meta.key).count += 1;
    }
    return Array.from(map.values());
  }, [verifiedReadyQas]);

  useEffect(() => {
    if (builderScopeLanguage !== 'all' && !verifiedLanguageGroups.some((g) => g.key === builderScopeLanguage)) {
      setBuilderScopeLanguage('all');
    }
  }, [builderScopeLanguage, verifiedLanguageGroups]);

  const selectedScopeReadyQas = React.useMemo(() => {
    if (builderScopeLanguage === 'all') return verifiedReadyQas;
    return verifiedReadyQas.filter(
      (q) => (q.languageMeta?.key || normalizeLanguageKey(q.language)) === builderScopeLanguage
    );
  }, [verifiedReadyQas, builderScopeLanguage]);

  const selectedScopeSchemaValid = React.useMemo(() => {
    if (selectedScopeReadyQas.length === 0) return false;
    const selectedLangMeta = builderScopeLanguage !== 'all' ? resolveLanguageMeta(builderScopeLanguage) : null;
    const check = buildAndValidateFaqJsonLd(selectedScopeReadyQas, {
      inLanguage: selectedLangMeta ? selectedLangMeta.bcp47 : null,
    });
    return Boolean(check.valid);
  }, [selectedScopeReadyQas, builderScopeLanguage]);

  const getVerifiedQas = () => verifiedReadyQas;

  const copyToClipboard = (text, idKey) => {
    navigator.clipboard.writeText(text);
    setCopiedId(idKey);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportSchema = () => {
    const readyQas = builderScopeLanguage === 'all'
      ? verifiedReadyQas
      : verifiedReadyQas.filter((q) => (q.languageMeta?.key || normalizeLanguageKey(q.language)) === builderScopeLanguage);
    const selectedLangMeta = builderScopeLanguage !== 'all' ? resolveLanguageMeta(builderScopeLanguage) : null;
    const schemaCheck = buildAndValidateFaqJsonLd(readyQas, {
      inLanguage: selectedLangMeta ? selectedLangMeta.bcp47 : null,
    });
    if (!schemaCheck.valid) {
      setError('FAQPage JSON-LD export requires at least one publish-ready Q&A pair (AI-validated, source-grounded, language-verified, and without edit flags).');
      return;
    }

    const blob = new Blob([schemaCheck.jsonString], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, getExportFileName('json'));
  };

  const handleDownloadAiWebBuilder = ({ targetQa = null, copyOnly = false } = {}) => {
    setError('');
    try {
      const effectiveUrl = url || qas[0]?.website_url || siteMeta?.canonical_url || '';
      const effectiveCompany = companyName || siteMeta?.company_name || activeBrand?.name || extractCleanDomain(effectiveUrl);
      const specArgs = {
        qas: targetQa ? [targetQa] : qas,
        allWorkspaceQas: qas,
        url: effectiveUrl,
        companyName: effectiveCompany,
        siteMeta,
        selectedLanguage: targetQa ? 'all' : builderScopeLanguage,
        targetQaId: targetQa ? targetQa.id : null,
        htmlLayout: builderHtmlLayout,
        includeLlmsAppendix: true,
      };

      if (copyOnly) {
        const spec = buildQaAiWebBuilderSpec(specArgs);
        copyToClipboard(JSON.stringify(spec, null, 2), targetQa ? `builder-card-${targetQa.id}` : 'builder-master-json');
        return;
      }

      const { spec, filename } = downloadQaAiWebBuilderSpec(specArgs);
      const jsonString = JSON.stringify(spec, null, 2);
      setAiBuilderSpecInfo({
        filename,
        jsonString,
        verifiedCount: spec.no_fault_verification_gate.verified_items_included,
        excludedCount: spec.no_fault_verification_gate.unverified_or_flagged_items_excluded,
        languagesSummary: spec.language_packages.map((lp) => `${lp.language_label} (${lp.bcp47_lang} · ${lp.text_direction.toUpperCase()})`).join(', '),
        scopeLabel: targetQa ? 'Single Verified Q&A' : (builderScopeLanguage === 'all' ? 'All Verified Languages' : resolveLanguageMeta(builderScopeLanguage).label),
      });
    } catch (err) {
      setError(err?.message || 'Could not generate AI Web Builder JSON file.');
    }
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
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">
                    Target Languages (All Languages Supported)
                  </label>
                  <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {languages.length} Selected
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-1 max-h-36 overflow-y-auto pr-1">
                  {langOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={languages.some((l) => normalizeLanguageKey(l) === opt.value)}
                        onChange={() => handleLanguageChange(opt.value)}
                        className="rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-primary focus:ring-primary w-3.5 h-3.5"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
                <div className="mt-2.5 flex gap-1.5">
                  <input
                    type="text"
                    value={customLanguageInput}
                    onChange={(e) => setCustomLanguageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomLanguage();
                      }
                    }}
                    placeholder="Other language (e.g. Portuguese, Korean, Persian...)"
                    className="flex-1 min-w-0 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomLanguage}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-primary/10 text-primary border border-slate-200 dark:border-white/10 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
                {customLanguages.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {customLanguages.map((cl) => {
                      const meta = resolveLanguageMeta(cl);
                      return (
                        <span
                          key={cl}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[11px] font-semibold"
                        >
                          <span>{meta.label} ({meta.bcp47}{meta.dir === 'rtl' ? ' · RTL' : ''})</span>
                          {languages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleLanguageChange(cl)}
                              className="hover:text-red-500 cursor-pointer"
                              aria-label={`Remove ${meta.label}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}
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
          {!loading && qas.length > 0 && (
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
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                  {qas.length} generated pairs • <span className="text-emerald-600 dark:text-emerald-400 font-bold">{verifiedReadyQas.length} publish-ready</span>
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !domainFilterOnly;
                      setDomainFilterOnly(next);
                      setAiBuilderSpecInfo(null);
                      fetchSavedQas(url, next);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    {domainFilterOnly ? 'Scope: Current Domain' : 'Scope: All Domains'}
                  </button>
                  <button
                    onClick={handleExportSchema}
                    disabled={verifiedReadyQas.length === 0}
                    title={verifiedReadyQas.length === 0 ? 'Requires at least 1 AI-verified Q&A pair before exporting FAQPage JSON-LD' : 'Download Verified FAQPage JSON-LD'}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs transition-colors ${verifiedReadyQas.length === 0 ? 'bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-white/5 text-slate-400 cursor-not-allowed opacity-60' : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-300 hover:text-primary cursor-pointer'}`}
                  >
                    <FileCode className="w-3.5 h-3.5" />
                    <span>Verified FAQ Schema ({verifiedReadyQas.length})</span>
                  </button>
                  <button
                    onClick={handleExportText}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-xs text-slate-600 dark:text-slate-300 hover:text-primary transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>TXT</span>
                  </button>
                  <button
                    onClick={handleDownloadFullReport}
                    disabled={downloadingPdf}
                    title="Download Q&A Compliance Report (PDF)"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/95 text-white text-xs font-bold shadow-md shadow-primary/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{downloadingPdf ? 'Generating PDF...' : 'Download Report'}</span>
                  </button>
                </div>
              </div>

              {shortfallNote && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{shortfallNote}</span>
                </div>
              )}

              {/* Ready for AI Web Builder Control Panel & Next Steps (only rendered once generation & verification are complete) */}
              {!loading && savingEditId === null && verifiedReadyQas.length > 0 && selectedScopeSchemaValid ? (
                <div className="glass-panel rounded-2xl p-5 border border-emerald-500/30 bg-gradient-to-r from-emerald-500/5 to-transparent space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-500/15 pb-3">
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>AI Web Builder Export Hub ({verifiedReadyQas.length} Verified &amp; Source-Grounded)</span>
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                        Includes only 100% verified, language-checked, deduplicated Q&amp;As — paired with visible HTML (<code>dir="rtl|ltr"</code>, <code>lang</code>), validated <code>FAQPage</code> JSON-LD, schema-merge safety rules, and <code>/llms.txt</code> appendix.
                        {classifiedQas.length - verifiedReadyQas.length > 0 && (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            {' '}({classifiedQas.length - verifiedReadyQas.length} unverified/flagged item(s) strictly excluded.)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Language Package Scope
                      </label>
                      <select
                        value={builderScopeLanguage}
                        onChange={(e) => { setBuilderScopeLanguage(e.target.value); setAiBuilderSpecInfo(null); }}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      >
                        <option value="all">
                          All Verified Languages ({verifiedReadyQas.length} items across {verifiedLanguageGroups.length} language{verifiedLanguageGroups.length === 1 ? '' : 's'})
                        </option>
                        {verifiedLanguageGroups.map((grp) => (
                          <option key={grp.key} value={grp.key}>
                            {grp.label} ({grp.bcp47}{grp.dir === 'rtl' ? ' · RTL' : ''}) — {grp.count} verified
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Visible HTML Component Style
                      </label>
                      <select
                        value={builderHtmlLayout}
                        onChange={(e) => { setBuilderHtmlLayout(e.target.value); setAiBuilderSpecInfo(null); }}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl py-2 px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      >
                        <option value="accordion">Expandable Accordion (&lt;details&gt;/&lt;summary&gt;)</option>
                        <option value="article">Visible Q&amp;A Cards (&lt;article&gt; + &lt;h3&gt;)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <button
                        type="button"
                        onClick={() => handleDownloadAiWebBuilder()}
                        disabled={selectedScopeReadyQas.length === 0 || !selectedScopeSchemaValid}
                        title="Download strict, validated No-Fault AI Web Builder JSON specification for your selected scope and component style"
                        className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-xs py-2 px-3 rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Cpu className="w-3.5 h-3.5 shrink-0" />
                        <span>Ready for your AI Web Builder ({selectedScopeReadyQas.length})</span>
                        <Download className="w-3.5 h-3.5 opacity-90 shrink-0" />
                      </button>
                    </div>
                  </div>

                  {aiBuilderSpecInfo && (
                    <div className="p-3.5 rounded-xl bg-emerald-500/10 dark:bg-emerald-950/40 border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-fade-in">
                      <div className="space-y-0.5 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                            <ShieldCheck className="w-3 h-3" />
                            Ready to Upload
                          </span>
                          <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">{aiBuilderSpecInfo.filename}</span>
                        </div>
                        <p className="text-[11px] text-slate-700 dark:text-slate-300">
                          Packaged <strong>{aiBuilderSpecInfo.verifiedCount} verified Q&amp;A(s)</strong> [{aiBuilderSpecInfo.languagesSummary}] ({aiBuilderSpecInfo.excludedCount} unverified/flagged excluded). Upload this <code>.json</code> file into Cursor, Lovable, Bolt, Replit, Claude Code, or Antigravity.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(aiBuilderSpecInfo.jsonString, 'builder-downloaded-json')}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedId === 'builder-downloaded-json' ? 'Copied JSON!' : 'Copy JSON for Agent'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="glass-panel rounded-2xl p-5 border border-amber-500/30 bg-amber-500/5 space-y-2">
                  <h4 className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>No-Fault Export Gated: 0 Publish-Ready Pairs</span>
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Unverified drafts, edited items pending re-verification, or pairs with Brand/Legal/duplicate flags are strictly excluded from AI Web Builder &amp; <code>FAQPage</code> JSON-LD exports so unconfirmed claims never reach your production website.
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
                  
                  {/* Horizontal Live Ticker — previews verified Q&As & company insights while running/saving */}
                  {(() => {
                    const activeBrandLabel = companyName || activeBrand?.name || extractCleanDomain(url) || 'Target Brand';
                    const isSavingStage = progressStep === 7 || String(liveStage || '').toLowerCase().includes('saving');
                    const tickerFeed = liveTickerItems.length > 0
                      ? liveTickerItems
                      : [
                          { type: 'company', label: activeBrandLabel, text: `Analyzing ${extractCleanDomain(url)} for verifiable GEO Q&A signals and structured FAQPage schema.` },
                          { type: 'news', label: 'GEO Tip', text: 'Source-grounded answers with direct citations achieve significantly higher inclusion in AI search engines.' },
                          { type: 'qa', label: 'Pipeline', text: `Preparing ${numQuestions} fact-checked Q&A pair${numQuestions === 1 ? '' : 's'} across ${languages.length} language${languages.length === 1 ? '' : 's'}.` }
                        ];
                    const duplicatedFeed = [...tickerFeed, ...tickerFeed];
                    return (
                      <div className={`w-full overflow-hidden rounded-xl border transition-all ${isSavingStage ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/30 shadow-sm' : 'border-[#EAE2F8] dark:border-white/10 bg-white/80 dark:bg-slate-900/60'}`}>
                        <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200/60 dark:border-white/5 text-[10px] font-bold uppercase tracking-wider">
                          <span className={`flex items-center gap-1.5 ${isSavingStage ? 'text-emerald-700 dark:text-emerald-400' : 'text-primary'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${isSavingStage ? 'bg-emerald-500' : 'bg-primary'}`} />
                            {isSavingStage ? 'Live Preview — Saving Verified Q&As & Brand Insights' : `Live Feed — ${activeBrandLabel}`}
                          </span>
                          <span className="text-slate-400 dark:text-slate-500 font-medium normal-case">Hover to pause</span>
                        </div>
                        <div className="qa-ticker-container relative overflow-hidden py-2.5">
                          <div className="qa-ticker-track gap-4 px-3">
                            {duplicatedFeed.map((item, idx) => {
                              const badgeClass = item.type === 'qa'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : item.type === 'news'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                  : 'bg-primary/15 text-primary border-primary/25';
                              return (
                                <div
                                  key={idx}
                                  className="inline-flex items-center gap-2 shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/10 shadow-xs text-xs text-slate-700 dark:text-slate-200 max-w-[460px]"
                                >
                                  <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold uppercase tracking-wider shrink-0 ${badgeClass}`}>
                                    {item.label || 'Insight'}
                                  </span>
                                  <span className="truncate font-medium">{item.text}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="w-full text-left border border-[#EAE2F8] dark:border-white/5 bg-[#FAF8FF] dark:bg-slate-900/40 p-5 rounded-2xl shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h4 className="text-[10px] font-bold text-[#6E6585] dark:text-slate-500 uppercase tracking-widest">Generation Pipeline Status</h4>
                      {liveEngine && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                          {liveEngine}
                        </span>
                      )}
                    </div>
                    {liveStage && (
                      <div className="mb-3 px-3 py-2 rounded-xl bg-white dark:bg-slate-900/80 border border-primary/20 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 text-primary animate-spin shrink-0" />
                        <span>{liveStage}</span>
                      </div>
                    )}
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

            {loading ? null : (qas.length === 0 ? (
              <div className="glass-panel rounded-2xl p-12 text-center text-[#524C66] dark:text-slate-400">
                <BrainCircuit className="w-12 h-12 text-[#8B5CF6]/50 dark:text-slate-700 mx-auto mb-4" />
                <h4 className="text-base font-bold text-[#141026] dark:text-slate-300">Workspace Empty</h4>
                <p className="text-xs mt-1">Configure your parameters and trigger generation to begin.</p>
              </div>
            ) : (
              classifiedQas.map((qa) => {
                const isEditing = editingId === qa.id;
                const isSavingThis = savingEditId === qa.id;
                const langMeta = qa.languageMeta || resolveLanguageMeta(qa.language, `${qa.question || ''} ${qa.answer || ''}`);
                const isPublishReady = qa.editorialApproval === 'ready' && Boolean(String(qa.source_quote || '').trim());
                const textDir = langMeta.dir === 'rtl' ? 'rtl' : 'ltr';
                return (
                  <div key={qa.id} className={`glass-panel rounded-2xl p-6 space-y-4 transition-colors relative group ${isPublishReady ? 'hover:border-emerald-500/35' : 'hover:border-slate-300/50 dark:hover:border-white/10'}`}>
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isPublishReady ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" /> Verified &amp; Publish-Ready
                          </span>
                        ) : qa.editorialApproval === 'needs_edit' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" /> Needs Brand/Legal Review
                          </span>
                        ) : qa.grounding_status === 'not_found_in_crawl' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                            <AlertCircle className="w-3 h-3" /> Not Found in Crawled Pages (Excluded from Schema)
                          </span>
                        ) : (qa.source_quote || qa.grounding_status === 'site_grounded' || qa.grounding_status === 'search_cited') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                            <AlertCircle className="w-3 h-3" /> {qa.grounding_status === 'edited_unverified' ? 'Edited (Needs Re-Verification)' : 'Source Grounded (Unverified Draft)'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            <AlertCircle className="w-3 h-3" /> Unverified Draft
                          </span>
                        )}
                        <span className="text-[10px] text-[#6E6585] dark:text-slate-400 font-semibold tracking-wider uppercase bg-[#F4ECFD] dark:bg-slate-900 px-2 py-0.5 rounded-lg border border-[#E9DDFB] dark:border-white/5">
                          {qa.category}
                        </span>
                        <span className="text-[10px] text-slate-600 dark:text-slate-300 font-mono font-semibold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-white/10">
                          {langMeta.label} ({langMeta.bcp47}{langMeta.dir === 'rtl' ? ' · RTL' : ''})
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isPublishReady && !isEditing && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDownloadAiWebBuilder({ targetQa: qa })}
                              title="Download single-item No-Fault AI Web Builder JSON for this verified Q&A"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shadow-sm transition-colors cursor-pointer"
                            >
                              <Cpu className="w-3 h-3" />
                              <span>Ready for AI Builder</span>
                              <Download className="w-3 h-3 opacity-90" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadAiWebBuilder({ targetQa: qa, copyOnly: true })}
                              title="Copy single-item No-Fault JSON for AI Agent chat"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{copiedId === `builder-card-${qa.id}` ? 'Copied!' : 'Copy'}</span>
                            </button>
                          </div>
                        )}
                        <div className="flex gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() => saveEdit(qa.id)}
                                title="Save and re-verify against source passage"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold disabled:opacity-60 cursor-pointer"
                              >
                                {isSavingThis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                <span>{isSavingThis ? 'Re-Verifying...' : 'Save & Verify'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() => setEditingId(null)}
                                title="Cancel edit"
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEdit(qa)}
                              title="Edit Q&A (triggers re-verification on save)"
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(qa.id)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-500 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {Array.isArray(qa.issues) && qa.issues.length > 0 && !isPublishReady && (
                      <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Excluded from AI Web Builder until resolved:</span>
                        </div>
                        <ul className="list-disc pl-5 space-y-0.5">
                          {qa.issues.map((iss, issIdx) => (
                            <li key={issIdx}><strong>[{iss.owner}]</strong> {iss.message}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="space-y-3" dir={textDir}>
                      <div>
                        <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">Question</span>
                        {isEditing ? (
                          <input
                            type="text"
                            dir={textDir}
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
                            dir={textDir}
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
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
