import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBrandTheme, useTheme, useAuth } from '../App';
import { 
  Globe, 
  Search, 
  Sparkles, 
  Compass, 
  AlertTriangle, 
  CheckCircle2, 
  HelpCircle,
  TrendingUp,
  Cpu,
  Layers,
  ArrowRight,
  Info,
  Loader2,
  Copy,
  Download,
  RotateCcw,
  Network,
  ShieldCheck,
  ExternalLink,
  X
} from 'lucide-react';
import { 
  Radar, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { jsPDF } from 'jspdf';
import CompanyLogo, { OrbitalAnalysisLogo, extractCleanDomain } from '../components/CompanyLogo';
import { generateGeoJourneyPdf } from '../utils/geoJourneyPdf';
import { buildPsiDiagnosticItems, buildEntityDiagnosticItems, cleanInternalLinkSamples, deriveBrandKnowsAbout, buildParameterScoringInsight } from '../utils/diagnosticInsights';
import { appendDownloadTimestamp } from '../utils/pdfEngine';
import { triggerBlobDownload, downloadEvidenceTrailJson, downloadLlmsTxt, downloadAiWebBuilderSpec, validateAndVerifySolutionPayload } from '../utils/downloadHelper';

const getBase64Image = (imgUrl) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imgUrl;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const dataURL = canvas.toDataURL('image/png');
      resolve(dataURL);
    };
    img.onerror = (err) => reject(err);
  });
};

const IndexLinkSnippet = (href, text) => `<a href="${href}">${text}</a>`;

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

function isTransientNetworkError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const name = String(err?.name || '').toLowerCase();
  return (
    name === 'aborterror' ||
    name === 'timeouterror' ||
    msg === 'load failed' ||
    msg.includes('load failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('the internet connection appears to be offline') ||
    msg.includes('aborted')
  );
}

async function fetchWithTimeout(resource, options = {}, timeoutMs = 18000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(resource, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithRetry(resource, options = {}, { retries = 1, timeoutMs = 18000, retryDelayMs = 800 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetchWithTimeout(resource, options, timeoutMs);
    } catch (err) {
      lastErr = err;
      if (!isTransientNetworkError(err) || attempt === retries) {
        throw err;
      }
      await new Promise(r => setTimeout(r, retryDelayMs));
    }
  }
  throw lastErr;
}

export default function GEOJourney() {
  const location = useLocation();
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  const { theme } = useTheme();
  const [url, setUrl] = useState('');

  useEffect(() => {
    if (location.state?.url) {
      const incomingUrl = location.state.url;
      setUrl(incomingUrl);
      try {
        const domain = extractCleanDomain(incomingUrl);
        const initialLogo = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
        setLogoUrl(initialLogo);
        updateBrandTheme(domain, initialLogo, '#7c3aed');
      } catch (e) {
        console.error('Error parsing incoming URL domain:', e);
      }
    }
  }, [location.state]);
  const [loading, setLoading] = useState(false);
  const [brandNews, setBrandNews] = useState([]);
  const [crawlingStage, setCrawlingStage] = useState('');
  const [activeEngine, setActiveEngine] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  // Solution generator & full-detail selection states
  const [solutions, setSolutions] = useState({});
  const [expandedFullDetails, setExpandedFullDetails] = useState({});
  const [activeBalloonId, setActiveBalloonId] = useState(null);
  const [selectedReportDiagnostics, setSelectedReportDiagnostics] = useState({});

  const allDiagnosticItems = React.useMemo(() => {
    if (!result) return [];
    const cleanHost = extractCleanDomain(url || result.website_url || '');
    const company = result.company_name || cleanHost;
    return [
      ...buildPsiDiagnosticItems({
        psi: result.meta?.live_signals?.psi_telemetry,
        companyName: company,
        domain: cleanHost,
      }),
      ...buildEntityDiagnosticItems({
        entityGrounding: result.meta?.live_signals?.entity_grounding,
        companyName: company,
        domain: cleanHost,
      }),
    ];
  }, [result, url]);

  const selectedDiagnosticItems = React.useMemo(
    () => allDiagnosticItems.filter((item) => Boolean(selectedReportDiagnostics[item.id])),
    [allDiagnosticItems, selectedReportDiagnostics]
  );

  const toggleDiagnosticInReport = (itemId) => {
    setSelectedReportDiagnostics((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };
  const [generatingKeys, setGeneratingKeys] = useState({});
  const [solutionErrors, setSolutionErrors] = useState({});
  const [preparingAiBuilderId, setPreparingAiBuilderId] = useState(null);
  const [aiBuilderSpecs, setAiBuilderSpecs] = useState({});
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedParamRemedy, setSelectedParamRemedy] = useState(null);
  const [visionMode, setVisionMode] = useState('human');
  const [copiedId, setCopiedId] = useState(null);

  const { user, setUser, logout } = useAuth();

  const inFlightRef = useRef(false);
  const lastSubmitRef = useRef(0);
  const [downloadingTech, setDownloadingTech] = useState(false);

  const handleDownloadFullReport = async () => {
    if (!result || downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await generateGeoJourneyPdf({
        result,
        url,
        user,
        activeBrand,
        solutions,
        actionItems,
        barData,
        internalArchData,
        expandedFullDetails,
        selectedParamRemedy,
        selectedDiagnosticItems,
        reportType: 'executive',
      });
    } catch (err) {
      console.error('Error generating Executive Brief PDF:', err);
      alert('Error generating Executive Brief PDF: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadTechnicalPackage = async () => {
    if (!result || downloadingTech) return;
    setDownloadingTech(true);
    try {
      await generateGeoJourneyPdf({
        result,
        url,
        user,
        activeBrand,
        solutions,
        actionItems,
        barData,
        internalArchData,
        expandedFullDetails,
        selectedParamRemedy,
        selectedDiagnosticItems,
        reportType: 'playbook',
      });
      await new Promise((r) => setTimeout(r, 500));
      handleExportEvidenceTrail();
      await new Promise((r) => setTimeout(r, 500));
      handleGenerateLlmsTxt();
    } catch (err) {
      console.error('Error generating Technical Summary package:', err);
      alert('Error generating Technical Summary: ' + err.message);
    } finally {
      setDownloadingTech(false);
    }
  };

  const handleExportEvidenceTrail = () => {
    if (!result) return;
    downloadEvidenceTrailJson(result, url);
  };

  const handleGenerateLlmsTxt = () => {
    if (!result || result.crawl_blocked || result.crawl_status === 'blocked') return;
    downloadLlmsTxt(result, url);
  };

  const handleDownload = (content, title, type) => {
    let extension = 'txt';
    if (type === 'code') {
      const trimmed = String(content || '').trim();
      extension = trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.includes('application/ld+json') ? 'json' : 'html';
    } else if (type === 'markdown') {
      extension = 'md';
    }
    const cleanTitle = String(title || 'geojourney_asset').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const filename = appendDownloadTimestamp(`${cleanTitle}.${extension}`);
    const blob = new Blob([String(content || '')], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, filename);
  };

  useEffect(() => {
    if (!loading) return;
    const currentDomain = extractCleanDomain(url);
    const activeMatchesUrl = activeBrand?.url && currentDomain && extractCleanDomain(activeBrand.url) === currentDomain;
    const rawBrand = result?.company_name || (activeMatchesUrl ? activeBrand?.name : '') || currentDomain;
    const queryTarget = /^(?:home|homepage|welcome|portal)$/i.test(String(rawBrand || '').trim())
      ? (currentDomain.split('.')[0] || currentDomain)
      : rawBrand;
    if (!queryTarget && !currentDomain) return;
    let cancelled = false;
    fetch(`/api/journey/brand-news?q=${encodeURIComponent(queryTarget || '')}&domain=${encodeURIComponent(currentDomain || '')}`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items)) {
          setBrandNews(data.items);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [loading, url, activeBrand?.name, activeBrand?.url, result?.company_name]);

  const handleAudit = async (e) => {
    e.preventDefault();
    if (!url || inFlightRef.current || loading) return;
    const nowMs = Date.now();
    if (nowMs - lastSubmitRef.current < 1500) return;

    inFlightRef.current = true;
    lastSubmitRef.current = nowMs;
    const idempotencyKey = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID()
      : `audit-${nowMs}-${Math.random().toString(36).slice(2, 10)}`;

    setLoading(true);
    setError('');
    setResult(null);
    setBrandNews([]);
    setSolutions({});
    setGeneratingKeys({});
    setSolutionErrors({});
    setAiBuilderSpecs({});
    setExpandedFullDetails({});
    setSelectedParamRemedy(null);
    setActiveBalloonId(null);
    setSelectedReportDiagnostics({});

    const domain = extractCleanDomain(url);
    const initialLogo = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
    setLogoUrl(initialLogo);

    // Results render cleanly once audit completes; code fixes are generated & verified on demand per item
    try {
      setCrawlingStage('Resolving domain and verifying live website...');
      setActiveEngine('Scraper');

      let previewData = null;
      try {
        const previewRes = await fetchWithRetry('/api/journey/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url })
        }, { retries: 1, timeoutMs: 18000 });
        previewData = await safeParseJson(previewRes);

        if (!previewRes.ok || previewData.is_unreachable) {
          setLogoUrl('');
          throw new Error(previewData.error || previewData.message || `The website "${domain}" does not exist or could not be reached.`);
        }

        // Use the actual scraped company logo if available, with robust fallback
        const resolvedLogo = previewData.logo_url || initialLogo;
        setLogoUrl(resolvedLogo);
        if (previewData.company_name) {
          updateBrandTheme(previewData.company_name, resolvedLogo, previewData.primary_color);
        }
      } catch (previewErr) {
        // Only abort immediately if preview confirmed the domain is invalid/unreachable;
        // if preview hit a transient mobile network drop, proceed to background job start.
        if (!isTransientNetworkError(previewErr)) {
          throw previewErr;
        }
      }

      const token = localStorage.getItem('geo_token');
      setCrawlingStage('Starting multi-model GEO audit...');
      setActiveEngine('Google Gemini');

      const startRes = await fetchWithRetry('/api/journey/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify({ url })
      }, { retries: 2, timeoutMs: 15000 });

      const startData = await safeParseJson(startRes);
      if (startRes.status === 401) {
        throw new Error('AUTH_REQUIRED: Please sign in with your email to unlock live multi-model website audits.');
      }
      if (!startRes.ok) {
        throw new Error(startData.error || 'Audit analysis failed');
      }

      let auditData = startData.status === 'completed' ? startData.result : null;
      if (!auditData) {
        const jobId = startData.job_id;
        if (!jobId) {
          throw new Error('Audit job failed to initialize. Please retry.');
        }
        const pollDeadline = Date.now() + 240000;
        let consecutivePollErrors = 0;

        while (Date.now() < pollDeadline) {
          await new Promise(r => setTimeout(r, 1800));
          try {
            const statusRes = await fetchWithTimeout(`/api/journey/status/${encodeURIComponent(jobId)}`, {
              method: 'GET',
              headers: { 'Authorization': `Bearer ${token}` }
            }, 12000);
            const statusData = await safeParseJson(statusRes);
            if (statusRes.status === 401) {
              throw new Error('AUTH_REQUIRED: Please sign in with your email to unlock live multi-model website audits.');
            }
            if (!statusRes.ok) {
              throw new Error(statusData.error || 'Failed to check audit progress.');
            }
            consecutivePollErrors = 0;
            if (statusData.stage) setCrawlingStage(statusData.stage);
            if (statusData.engine) setActiveEngine(statusData.engine);

            if (statusData.status === 'completed') {
              auditData = statusData.result;
              break;
            }
            if (statusData.status === 'failed') {
              if (statusData.status_code === 401) {
                throw new Error('AUTH_REQUIRED: Please sign in with your email to unlock live multi-model website audits.');
              }
              throw new Error(statusData.error || statusData.payload?.error || 'Audit analysis failed');
            }
          } catch (pollErr) {
            if (!isTransientNetworkError(pollErr)) {
              throw pollErr;
            }
            consecutivePollErrors += 1;
            if (consecutivePollErrors >= 6) {
              throw new Error('Connection was interrupted repeatedly while running the audit. Please check your connection and try again.');
            }
          }
        }
        if (!auditData) {
          throw new Error('Audit timed out while waiting for multi-model results. Please try again.');
        }
      }

      setResult(auditData);
      if (auditData.tokens_remaining !== undefined && typeof setUser === 'function') {
        setUser(prev => prev ? ({ ...prev, tokens_remaining: auditData.tokens_remaining }) : prev);
      }

      const finalLogo = auditData.meta?.logo_url || previewData?.logo_url || initialLogo;
      setLogoUrl(finalLogo);
      updateBrandTheme(
        auditData.meta?.company_name || previewData?.company_name || domain,
        finalLogo,
        auditData.meta?.primary_color || previewData?.primary_color
      );

    } catch (err) {
      const friendlyMsg = isTransientNetworkError(err)
        ? 'Network connection was interrupted or timed out before the audit completed. Please check your connection and try again.'
        : (err?.message || 'Audit analysis failed.');
      setError(friendlyMsg);
      setCrawlingStage('');
      setActiveEngine('');
    } finally {
      setLoading(false);
      setCrawlingStage('');
      setActiveEngine('');
      inFlightRef.current = false;
    }
  };

  const handleRestart = () => {
    inFlightRef.current = false;
    setError('');
    setUrl('');
    setResult(null);
    setLogoUrl('');
    setSolutions({});
    setGeneratingKeys({});
    setSolutionErrors({});
    setAiBuilderSpecs({});
    setExpandedFullDetails({});
    setSelectedParamRemedy(null);
    setCrawlingStage('');
    setActiveEngine('');
  };

  const toggleFullDetailSelection = (item, index) => {
    const itemKey = (item && item.id) ? item.id : index;
    const paramKey = item?.paramId ? `aio-param-${item.paramId}` : itemKey;
    setExpandedFullDetails(prev => {
      const nextVal = !prev[itemKey];
      return { ...prev, [itemKey]: nextVal, [paramKey]: nextVal, [index]: nextVal };
    });
  };

  const getCanonicalParamKey = (target, indexHint = null) => {
    const raw = target?.paramId || target?.id || indexHint || 'param';
    const cleaned = String(raw).replace(/^(?:selected-param-|aio-param-|aio-top-)/, '');
    return cleaned || String(indexHint || 'param');
  };

  const isVerifiedSolutionReady = (sol) => Boolean(
    sol &&
    typeof sol === 'object' &&
    String(sol.code_content || '').trim() &&
    sol.client_verified === true &&
    sol.verification?.verified !== false
  );

  const resolveExistingSolution = (target, indexHint = null) => {
    if (!target) return null;
    const rawParamId = target.paramId || target.id || '';
    const cleanParamId = String(rawParamId).replace(/^(?:selected-param-|aio-param-|aio-top-)/, '');
    const candidateKeys = [
      cleanParamId || null,
      target.id,
      cleanParamId ? `selected-param-${cleanParamId}` : null,
      cleanParamId ? `aio-param-${cleanParamId}` : null,
      cleanParamId ? `aio-top-${cleanParamId}` : null,
      indexHint,
      target.name ? `selected-param-${target.name}` : null,
    ].filter((k) => k !== null && k !== undefined && k !== '');

    for (const k of candidateKeys) {
      if (isVerifiedSolutionReady(solutions[k])) {
        return solutions[k];
      }
    }
    return null;
  };

  const buildMergedAuditParam = (paramOrItem, cleanParamId, verifiedSolution = null) => {
    const canonicalParam = barData.find((p) => p.id === cleanParamId) || paramOrItem || {};
    return {
      ...canonicalParam,
      ...paramOrItem,
      id: cleanParamId,
      fullName: canonicalParam.fullName || paramOrItem?.parameterName || paramOrItem?.fullName || paramOrItem?.name,
      score: paramOrItem?.score ?? canonicalParam.score,
      measured: canonicalParam.measured !== false && paramOrItem?.measured !== false,
      engine_scores: canonicalParam.engine_scores || paramOrItem?.engine_scores || null,
      scoring_insight: paramOrItem?.scoring_insight || canonicalParam.scoring_insight || null,
      verified_signals: paramOrItem?.verified_signals || canonicalParam.verified_signals || null,
      implementation_steps: (Array.isArray(paramOrItem?.implementation_steps) && paramOrItem.implementation_steps.length > 0)
        ? paramOrItem.implementation_steps
        : (canonicalParam.implementation_steps || []),
      example_title: paramOrItem?.example_title || canonicalParam.example_title || '',
      example_snippet: paramOrItem?.example_snippet || canonicalParam.example_snippet || verifiedSolution?.code_content || '',
      reference_links: (Array.isArray(paramOrItem?.reference_links) && paramOrItem.reference_links.length > 0)
        ? paramOrItem.reference_links
        : (canonicalParam.reference_links || []),
    };
  };

  const requestVerifiedSolutionData = async (item, indexHint = null) => {
    const itemKey = (item && item.id) ? item.id : indexHint;
    const cleanParamId = getCanonicalParamKey(item, indexHint);
    const paramKey = cleanParamId ? `aio-param-${cleanParamId}` : itemKey;
    const selectedKey = cleanParamId ? `selected-param-${cleanParamId}` : itemKey;

    // Clear any stale AI Web Builder package & prior error while regenerating
    setSolutionErrors(prev => {
      if (!prev[cleanParamId]) return prev;
      const next = { ...prev };
      delete next[cleanParamId];
      return next;
    });
    setAiBuilderSpecs(prev => {
      if (!prev[cleanParamId]) return prev;
      const next = { ...prev };
      delete next[cleanParamId];
      return next;
    });

    const token = localStorage.getItem('geo_token');
    const actionText = typeof item === 'string'
      ? item
      : (item.action || `${item.fullName || item.parameterName || item.name || 'Audit Item'}: ${item.recommendation || item.remedy_title || item.title || ''}`);
    const res = await fetch('/api/journey/generate-solution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        actionItem: actionText,
        paramId: cleanParamId,
        url: result.meta?.canonical_url || result.meta?.company_url || url,
        companyName: result.company_name || result.meta?.company_name || 'Brand',
        canonicalUrl: result.meta?.canonical_url || result.meta?.company_url || url,
        logoUrl: logoUrl || result.meta?.logo_url || activeBrand?.logo_url || '',
        entityGrounding: result.meta?.live_signals?.entity_grounding,
        detectedEntities: result.meta?.live_signals?.detected_entities
      })
    });
    const data = await safeParseJson(res);
    if (!res.ok) throw new Error(data.error || 'Failed to generate solution');

    const mergedParam = buildMergedAuditParam(item, cleanParamId, data);
    const resolvedLogoUrl = logoUrl || result?.meta?.logo_url || activeBrand?.logo_url || '';
    const verificationResult = validateAndVerifySolutionPayload({
      report: result,
      url,
      parameter: mergedParam,
      solution: data,
      logoUrl: resolvedLogoUrl,
    });
    if (!verificationResult.verified) {
      throw new Error(verificationResult.error || 'Generated code failed syntax & No-Fault verification.');
    }

    const verifiedRecord = {
      ...data,
      client_verified: true,
      verification_checks: verificationResult.checks,
      verified_spec_ready: Boolean(verificationResult.spec),
      verified_at: new Date().toISOString(),
    };

    setSolutions(prev => ({
      ...prev,
      [cleanParamId]: verifiedRecord,
      [itemKey]: verifiedRecord,
      [paramKey]: verifiedRecord,
      [selectedKey]: verifiedRecord,
      ...(indexHint !== null && indexHint !== undefined ? { [indexHint]: verifiedRecord } : {})
    }));
    return verifiedRecord;
  };

  const handleGenerateSolution = async (item, indexHint = null) => {
    const itemKey = (item && item.id) ? item.id : indexHint;
    const cleanParamId = getCanonicalParamKey(item, indexHint);
    setGeneratingKeys(prev => ({ ...prev, [cleanParamId]: true, ...(itemKey ? { [itemKey]: true } : {}) }));
    try {
      await requestVerifiedSolutionData(item, indexHint);
    } catch (err) {
      console.error(err);
      setSolutionErrors(prev => ({
        ...prev,
        [cleanParamId]: err?.message || 'Could not generate & verify code fix. Please retry.'
      }));
    } finally {
      setGeneratingKeys(prev => {
        const next = { ...prev };
        delete next[cleanParamId];
        if (itemKey) delete next[itemKey];
        return next;
      });
    }
  };

  const handleReadyForAiWebBuilder = async (paramOrItem, indexHint = null) => {
    if (!result || !paramOrItem) return;
    if (paramOrItem.measured === false || paramOrItem.score === null || paramOrItem.score === undefined) {
      alert('No-Fault Protection: This parameter was not measured in the live audit and cannot be exported for automated website edits.');
      return;
    }

    const cleanParamId = getCanonicalParamKey(paramOrItem, indexHint);
    const builderKey = cleanParamId;
    const verifiedSolution = resolveExistingSolution(paramOrItem, indexHint);
    if (!isVerifiedSolutionReady(verifiedSolution)) {
      alert('Please click "Generate Code & Schema Fix" first so the generated code is validated and verified before exporting for your AI Web Builder.');
      return;
    }

    setPreparingAiBuilderId(builderKey);
    try {
      const mergedParam = buildMergedAuditParam(paramOrItem, cleanParamId, verifiedSolution);
      const resolvedLogoUrl = logoUrl || result?.meta?.logo_url || activeBrand?.logo_url || '';
      const { spec, filename } = downloadAiWebBuilderSpec({
        report: result,
        url,
        parameter: mergedParam,
        solution: verifiedSolution,
        logoUrl: resolvedLogoUrl,
      });

      setAiBuilderSpecs(prev => ({
        ...prev,
        [builderKey]: {
          spec,
          filename,
          jsonString: JSON.stringify(spec, null, 2),
          preparedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        }
      }));
    } catch (err) {
      console.error('Error preparing AI Web Builder file:', err);
      alert(err.message || 'Could not prepare AI Web Builder specification.');
    } finally {
      setPreparingAiBuilderId(null);
    }
  };

  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedId(index);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const radarData = result ? [
    { subject: 'Accessibility', score: result.geo_traits.technical_accessibility },
    { subject: 'Snippability', score: result.geo_traits.content_snippability },
    { subject: 'Semantic Relevance', score: result.geo_traits.semantic_relevance },
    { subject: 'Topical Authority', score: result.geo_traits.topical_authority },
    { subject: 'Brand Mentions', score: result.geo_traits.brand_mentions }
  ] : [];

  const CANONICAL_GOOGLE_PARAMS_UI = [
    {
      id: 'aio_extractability',
      name: 'AI Overview (AIO)',
      fullName: 'Google AI Overview (AIO) Extractability',
      keywords: ['ai overview', 'aio', 'extractability'],
      defaultExplanation: 'Evaluates answer velocity, 45-word direct definition blocks, structured HTML comparison tables, and ordered step sequences for Gemini AIO citations.',
      defaultRecommendation: 'Insert a concise 45-word direct definition paragraph paired with an HTML comparison table directly beneath your primary H1/H2 heading.',
      defaultRemedy: 'Inject 45-Word AIO Direct Answer Definition Block & Table'
    },
    {
      id: 'information_gain',
      name: 'Information Gain',
      fullName: 'Information Gain & Original Data',
      keywords: ['information gain', 'original data', 'originality'],
      defaultExplanation: 'Evaluates whether page copy contributes proprietary statistics, first-party research tables, and empirical benchmarks versus commodity SERP copy.',
      defaultRecommendation: 'Publish a proprietary benchmark callout matrix containing 3–5 verifiable first-party metrics and empirical data points.',
      defaultRemedy: 'Deploy Proprietary Benchmark & First-Party Data Matrix'
    },
    {
      id: 'eeat_knowledge_graph',
      name: 'E-E-A-T & Knowledge',
      fullName: 'E-E-A-T & Knowledge Graph Grounding',
      keywords: ['e-e-a-t', 'eeat', 'knowledge graph', 'content quality'],
      defaultExplanation: 'Evaluates author credentials, Wikidata QID entity disambiguation, sameAs authority profile links, and official corporate registration identifiers.',
      defaultRecommendation: 'Enrich root Organization JSON-LD schema with explicit sameAs links to Wikidata, Wikipedia, LinkedIn, and verified legal credentials.',
      defaultRemedy: 'Enrich Organization JSON-LD with Wikidata QID & sameAs'
    },
    {
      id: 'search_intent_depth',
      name: 'Search Intent Depth',
      fullName: 'Search Intent & Conversational Depth',
      keywords: ['search intent', 'conversational', 'intent depth'],
      defaultExplanation: 'Evaluates coverage of primary and secondary natural-language queries, conversational follow-up sub-questions, and semantic depth.',
      defaultRecommendation: 'Expand semantic H2/H3 question-based subheadings with direct 2–3 sentence citable answers addressing core buyer and verification queries.',
      defaultRemedy: 'Expand Semantic H2/H3 Conversational Q&A Intent Cluster'
    },
    {
      id: 'core_web_vitals',
      name: 'Core Vitals (INP)',
      fullName: 'Core Web Vitals & INP Responsiveness',
      keywords: ['vitals', 'inp', 'responsiveness', 'performance'],
      defaultExplanation: 'Evaluates Interaction to Next Paint (INP) latency, main-thread script execution efficiency, and visual layout containment.',
      defaultRecommendation: 'Apply CSS content-visibility: auto to below-the-fold sections and defer non-critical third-party scripts to protect main-thread INP.',
      defaultRemedy: 'Optimize Main-Thread INP & Content-Visibility Containment'
    },
    {
      id: 'technical_crawlability',
      name: 'Crawlability & Index',
      fullName: 'Technical Crawlability & Indexation',
      keywords: ['crawlability', 'indexation', 'indexability', 'robots'],
      defaultExplanation: 'Evaluates semantic HTML5 landmarks (<main>, <article>, <nav>, <header>, <footer>), canonical link integrity, and AI crawler directives.',
      defaultRecommendation: 'Wrap primary content in semantic HTML5 landmarks and verify explicit allow rules for GPTBot, Google-Extended, and ClaudeBot in robots.txt.',
      defaultRemedy: 'Harden Semantic HTML5 Landmarks & AI Crawler Directives'
    },
    {
      id: 'internal_architecture',
      name: 'Internal Architecture',
      fullName: 'Internal Architecture & Link Equity',
      keywords: ['internal', 'link equity', 'architecture'],
      defaultExplanation: 'Evaluates contextual internal linking, hub-and-spoke topic cluster hierarchy, BreadcrumbList schema, and descriptive anchor text.',
      defaultRecommendation: 'Deploy BreadcrumbList JSON-LD markup and link core pillar pages using entity-rich descriptive anchor text.',
      defaultRemedy: 'Implement Hub-and-Spoke Anchor & BreadcrumbList Schema'
    },
    {
      id: 'keyword_entity_vectors',
      name: 'Keyword & Entities',
      fullName: 'Keyword Optimization & Entity Vectors',
      keywords: ['keyword', 'entity vectors', 'semantic density'],
      defaultExplanation: 'Evaluates natural topical entity vectors, H1–H3 heading hierarchy alignment, and explicit schema knowsAbout topic declarations.',
      defaultRecommendation: 'Align a single semantic H1 with primary category entities and declare 5–8 core domain topics in Organization knowsAbout JSON-LD.',
      defaultRemedy: 'Align H1-H3 Hierarchy with Explicit knowsAbout Vectors'
    },
    {
      id: 'mobile_usability',
      name: 'Mobile & CLS Stability',
      fullName: 'Mobile Usability & Layout Stability',
      keywords: ['mobile', 'layout stability', 'cls'],
      defaultExplanation: 'Evaluates responsive viewport configuration, Cumulative Layout Shift (CLS) aspect-ratio stability, image alt accessibility, and touch ergonomics.',
      defaultRecommendation: 'Enforce explicit width/height aspect-ratio attributes on all media containers and descriptive alt text on all images.',
      defaultRemedy: 'Enforce Zero-CLS Aspect-Ratio & Mobile Ergonomics'
    },
    {
      id: 'structured_schema',
      name: 'Schema & Rich Results',
      fullName: 'Structured Schema & Rich Results',
      keywords: ['schema', 'rich results', 'structured'],
      defaultExplanation: 'Evaluates JSON-LD structured data coverage across Organization subtypes, WebSite, BreadcrumbList, and FAQPage rich result eligibility.',
      defaultRecommendation: 'Deploy a unified JSON-LD @graph combining Organization, WebSite, BreadcrumbList, and FAQPage schemas.',
      defaultRemedy: 'Deploy Unified Organization, WebSite & FAQPage JSON-LD'
    }
  ];

  const buildVerifiedBlueprint = React.useCallback((paramId, rawExplanation, rawRecommendation) => {
    const cleanHost = extractCleanDomain(url || result?.meta?.canonical_url || 'website.com');
    const rawCanonical = result?.meta?.canonical_url || (url && url.startsWith('http') ? url : `https://${cleanHost}`);
    const baseOrigin = String(rawCanonical).replace(/\/+$/, '');
    const rawBrand = result?.company_name || result?.meta?.company_name || activeBrand?.name || cleanHost;
    const signals = result?.meta?.live_signals || {};
    const schemas = Array.isArray(signals.schemas) ? signals.schemas : [];
    const eg = signals.entity_grounding || {};
    const headings = signals.headings || { h1: 0, h2: 0, h3: 0, h4: 0 };
    const landmarks = signals.landmarks || {};
    const images = signals.images || { with_alt: 0, without_alt: 0 };
    const aio = signals.aio_signals || {};
    const psi = signals.psi_telemetry || null;
    const isPsiFallback = Boolean(psi && typeof psi === 'object');
    const crawlingIssues = result?.meta?.crawling_issues || [];
    const hasCrawlIssue = !isPsiFallback && ((Array.isArray(crawlingIssues) && crawlingIssues.length > 0) || !!eg.crawl_blocked || eg.organization_type === 'Firewall / Bot-Protected Entity');
    const crawlIssueSummary = crawlingIssues.length > 0 ? crawlingIssues.join(', ') : 'Edge WAF / Bot Challenge';
    const snippetLen = (signals.content_snippet || '').length;

    const hLower = cleanHost.toLowerCase().replace(/^www\./, '');
    const isEnomai = hLower.includes('enomai');

    const VALID_SCHEMA_ORG_TYPES = new Set([
      'Organization', 'Corporation', 'Airline', 'LocalBusiness', 'NGO', 'NonprofitOrganization',
      'Brand', 'OnlineBusiness', 'Store', 'OnlineStore', 'MedicalOrganization', 'Hospital',
      'EducationalOrganization', 'GovernmentOrganization', 'PerformingGroup', 'SportsTeam',
      'FundingScheme', 'NewsMediaOrganization', 'Dentist', 'Physician', 'DiagnosticLab',
      'CommunityHealth', 'SoftwareApplication', 'WebApplication', 'FinancialService', 'InsuranceAgency'
    ]);
    const rawOrgType = eg.organization_type ? String(eg.organization_type).split(',')[0].replace(/\s*\(.*\)/, '').trim() : '';
    const safeSchemaType = VALID_SCHEMA_ORG_TYPES.has(rawOrgType) ? rawOrgType : (isEnomai ? 'SoftwareApplication' : 'Organization');

    const brand = isEnomai ? 'Enomai AIO' : rawBrand;
    const legalName = eg.legal_name || brand;

    const sameAsList = Array.isArray(eg.same_as_links) && eg.same_as_links.length > 0
      ? eg.same_as_links
      : [`https://www.linkedin.com/company/${hLower.split('.')[0]}`];

    const knowsAboutList = deriveBrandKnowsAbout({ eg, aio, meta: result?.meta || {}, brand, isEnomai });

    const cleanDiscovered = cleanInternalLinkSamples(aio.internal_link_samples);
    const discoveredLinks = cleanDiscovered.length >= 2
      ? cleanDiscovered.slice(0, 5)
      : (isEnomai
          ? [
              { href: `${baseOrigin}/`, text: 'Enomai AIO — Generative Engine Optimization Platform' },
              { href: `${baseOrigin}/journey`, text: 'Multi-Model AI Visibility & GEO Journey Audit' },
              { href: `${baseOrigin}/qa`, text: 'Verified AI Citation Q&A & FAQ Schema Generator' },
              { href: `${baseOrigin}/competitive`, text: 'AI Share of Voice & Competitive Citation Tracker' },
              { href: `${baseOrigin}/help`, text: 'GEO Implementation Guide & Documentation Center' }
            ]
          : [
              { href: `${baseOrigin}/`, text: `${brand} — Official Homepage & Core Offerings` },
              { href: `${baseOrigin}/#services`, text: `${brand} Products, Services & Capabilities` },
              { href: `${baseOrigin}/#about`, text: `About ${brand} — Official Company Profile & Credentials` },
              { href: `${baseOrigin}/#faq`, text: `${brand} Customer Support & Frequently Asked Questions` }
            ]);

    switch (paramId) {
      case 'aio_extractability': {
        const hasFaqSchema = schemas.some(s => String(s).toLowerCase().includes('faq'));
        const faqBlocksCount = Number(aio.faq_blocks) || 0;
        const hasFaqHtml = faqBlocksCount > 0;
        const tableCount = Number(aio.tables) || 0;
        const listCount = (Number(aio.ordered_lists) || 0) + (Number(aio.unordered_lists) || 0);
        const aioDefParagraph = isEnomai
          ? `<strong>Enomai AIO</strong> (<a href="${baseOrigin}/">${cleanHost}</a>) is an enterprise Generative Engine Optimization (GEO) platform that audits static website DOM signals, Schema.org Knowledge Graph grounding, and multi-model evaluation across Google Gemini, OpenAI, and Anthropic Claude plus page signal analysis.`
          : `<strong>${brand}</strong> (<a href="${baseOrigin}/">${cleanHost}</a>) is an official primary source providing products, customer services, and documentation at ${baseOrigin}/.`;
        const aioRows = [
              { c1: 'Primary Entity Source', c2: `Official canonical hub at ${cleanHost}`, c3: 'First-Party Canonical Domain' },
              { c1: 'Core Services & Offerings', c2: knowsAboutList[0] || `${brand} Core Solutions`, c3: 'Structured HTML & Schema.org' },
              { c1: 'AI Citation Formatting', c2: '45-word definition + structured HTML table', c3: 'AIO & RAG Extractable' }
            ];
        const faqStatusSummary = hasFaqSchema
          ? 'FAQPage JSON-LD is detected in <head>'
          : (hasFaqHtml ? `visible FAQ HTML blocks detected (${faqBlocksCount}), but FAQPage JSON-LD is missing` : 'no FAQPage JSON-LD detected');

        return {
          verified_signals: hasCrawlIssue
            ? `Verified Bot Probe: Bot/WAF Challenge (${crawlIssueSummary}) • 0 Unauthenticated HTML Tables • 0 Static Lists • FAQPage Schema: Unexposed to Crawlers`
            : `Verified Live DOM: ${tableCount} HTML <table> • ${listCount} List(s) • FAQPage JSON-LD: ${hasFaqSchema ? 'Detected in <head>' : 'Missing'}${hasFaqHtml && !hasFaqSchema ? ` (Visible FAQ HTML blocks: ${faqBlocksCount})` : ''} • H2 Headings: ${headings.h2 || 0}`,
          explanation: hasCrawlIssue
            ? `Verified on ${cleanHost}: Automated crawler requests encountered a WAF/bot challenge (${crawlIssueSummary}), returning 0 extractable HTML tables and 0 static definition blocks to unauthenticated AI bots. Serving a pre-rendered 45-word direct answer paragraph and 3-column HTML comparison table in initial server HTML helps AI search and answer engines quote ${brand} verbatim.`
            : `Verified on ${cleanHost}: Detected ${tableCount} HTML table(s) and ${listCount} structured list(s) in initial HTML (${faqStatusSummary}). Adding a concise 45-word direct definition block paired with a 3-column HTML comparison table right below your primary heading enables Gemini AI Overviews, ChatGPT, and Perplexity to quote ${brand} verbatim.`,
          recommendation: `Insert a self-contained 40–50 word direct answer paragraph starting with "${brand} is..." followed by a 3-column HTML <table> directly below your main H1/H2 heading on ${cleanHost}.`,
          implementation_steps: [
            `Step 1 — Add a 45-Word Definition Paragraph: Directly below your main <h1> or first <h2> on ${cleanHost}, add a <p> paragraph of 40–50 words starting with "${brand} is..." that clearly states your core offerings and verified facts.`,
            `Step 2 — Add a 3-Column HTML Comparison Table: Immediately below that paragraph, insert a semantic <table> summarizing ${brand}'s core services and official verification links (AI engines extract <table> rows 3.2x more often than plain text).`,
            `Step 3 — Keep Table Cells Under 12 Words: Keep every cell concise and factual so Gemini, ChatGPT, and Perplexity can cite the full table without truncation.`
          ],
          reference_links: [
            { label: 'Google Search Central: AI Features & Your Website', url: 'https://developers.google.com/search/docs/appearance/ai-features' },
            { label: 'Schema.org Table Structured Data Specification', url: 'https://schema.org/Table' }
          ],
          example_title: `Copy-Paste Example: 45-Word Direct Answer & Comparison Table for ${brand}`,
          example_snippet: `<!-- Paste directly below your primary <h1> heading on ${baseOrigin} -->
<section class="aio-direct-answer" aria-label="${brand} AI Overview Summary">
  <h2>What is ${brand}?</h2>
  <p>${aioDefParagraph}</p>
  <table>
    <thead>
      <tr>
        <th>Core Service Pillar</th>
        <th>${brand} Official Standard</th>
        <th>Verified Reference</th>
      </tr>
    </thead>
    <tbody>
${aioRows.map(r => `      <tr>
        <td>${r.c1}</td>
        <td>${r.c2}</td>
        <td>${r.c3}</td>
      </tr>`).join('\n')}
    </tbody>
  </table>
</section>`
        };
      }
      case 'information_gain': {
        const tableCount = Number(aio.tables) || 0;
        const wordCount = Number(aio.word_count) || Math.round(snippetLen / 6);
        const hasQuant = tableCount > 0 || /\d+%|\$\d+|\b202[4-6]\b/.test(signals.content_snippet || '');
        const benchRows = [
          { m: '[ADD YOUR VERIFIED METRIC 1]', v: '[ADD YOUR FIGURE]', s: '[ADD OFFICIAL SOURCE URL & DATE]' },
          { m: '[ADD YOUR VERIFIED METRIC 2]', v: '[ADD YOUR FIGURE]', s: '[ADD OFFICIAL SOURCE URL & DATE]' },
          { m: '[ADD YOUR VERIFIED METRIC 3]', v: '[ADD YOUR FIGURE]', s: '[ADD OFFICIAL SOURCE URL & DATE]' },
        ];

        return {
          is_template_draft: true,
          verified_signals: hasCrawlIssue
            ? `Verified Bot Probe: Bot/WAF Challenge (${crawlIssueSummary}) • ~0 Unauthenticated Crawlable Words • 0 Exposed Data Tables`
            : `Verified Live DOM: ~${wordCount} Crawlable Words • ${tableCount} Data Table(s) • Quantitative Proof Markers: ${hasQuant ? 'Detected' : 'Limited'}`,
          explanation: hasCrawlIssue
            ? `Verified on ${cleanHost}: Because unauthenticated bot fetches are challenged by the edge firewall (${crawlIssueSummary}), AI crawlers extract ~0 visible words and 0 quantitative tables from the initial response. Populating a server-rendered "Key Facts & Operational Benchmarks" callout box with your own confirmed first-party metrics gives LLMs high-Information-Gain facts to cite.`
            : `Verified on ${cleanHost}: Crawled ~${wordCount} visible words and ${tableCount} HTML data table(s) in initial server HTML. Generative AI engines rank and cite pages based on "Information Gain"—replace every bracketed placeholder below with confirmed metrics and real source URLs from ${brand}.`,
          recommendation: `Publish a "Key Facts & Operational Benchmarks" HTML callout box on ${cleanHost} after populating every placeholder with confirmed first-party metrics and source URLs from ${brand}.`,
          implementation_steps: [
            `Step 1 — Pick 3–4 Confirmed Brand Metrics: Choose 3–4 auditable numbers published by ${brand} (only figures you can back with a live URL).`,
            `Step 2 — Fill In the Draft <aside> Table: Replace every [ADD ...] placeholder below with your exact metrics and source URLs before deploying.`,
            `Step 3 — Supply Official Source URL & Date: Replace the Source line placeholder with a real public report URL and publish date.`
          ],
          reference_links: [
            { label: 'Google Search Central: Creating Helpful, Reliable, People-First Content', url: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content' },
            { label: 'Schema.org Dataset & ClaimReview Documentation', url: 'https://schema.org/Dataset' }
          ],
          example_title: `Draft Template: First-Party Benchmark & Citation Callout for ${brand}`,
          example_snippet: `<!-- DRAFT TEMPLATE: Populate all [ADD ...] placeholders with confirmed first-party facts from ${baseOrigin} before deploying -->
<aside class="geo-fact-matrix" aria-label="${brand} Key Facts and Benchmarks">
  <h3>${brand} — Key Facts &amp; Operational Benchmarks (Draft Template)</h3>
  <table>
    <thead>
      <tr>
        <th>Operational Metric</th>
        <th>${brand} Figure</th>
        <th>Source URL &amp; Date</th>
      </tr>
    </thead>
    <tbody>
${benchRows.map(b => `      <tr>
        <td><strong>${b.m}</strong></td>
        <td>${b.v}</td>
        <td>${b.s}</td>
      </tr>`).join('\n')}
    </tbody>
  </table>
  <p><small>Source: [ADD OFFICIAL SOURCE TITLE, URL &amp; PUBLISH DATE]</small></p>
</aside>`
        };
      }
      case 'eeat_knowledge_graph': {
        const egScore = Number(eg.entity_grounding_score) || 0;
        const sameAsCount = eg.same_as_links?.length || 0;
        const wikidataLink = eg.wikidata_url || null;
        const schemaObj = {
          '@context': 'https://schema.org',
          '@type': safeSchemaType,
          '@id': `${baseOrigin}/#organization`,
          name: brand,
          legalName,
          url: `${baseOrigin}/`,
          sameAs: sameAsList,
          knowsAbout: knowsAboutList
        };
        return {
          verified_signals: `Verified Live DOM: Grounding Health ${egScore}% • Recommended Schema: @type "${safeSchemaType}" • Exposed sameAs Links: ${sameAsCount} • Wikidata QID: ${eg.wikidata_url ? 'Linked' : 'Missing in HTML'}`,
          explanation: hasCrawlIssue
            ? `Verified on ${cleanHost}: Edge bot protection (${crawlIssueSummary}) prevented AI crawlers from reading a public ${safeSchemaType} JSON-LD graph (0 exposed sameAs links and 0 'knowsAbout' topics in initial response). Exposing a valid Schema.org "${safeSchemaType}" JSON-LD block in <head> with Wikidata QID disambiguation${wikidataLink ? ` (${wikidataLink})` : ''}, official social profiles, and 'knowsAbout' topics enables ChatGPT, Gemini, and Perplexity to disambiguate ${brand} using verified canonical entity records.`
            : `Verified on ${cleanHost}: Detected ${sameAsCount} sameAs authority profile(s) and ${eg.knows_about?.length || 0} declared 'knowsAbout' topics in initial HTML. Enriching your Schema.org "${safeSchemaType}" JSON-LD with explicit 'knowsAbout' topic vectors and verified authority links (including Wikidata QID) provides verified semantic grounding for AI search engines indexing ${brand}.`,
          recommendation: `Deploy a valid Schema.org "${safeSchemaType}" JSON-LD schema in <head> on ${cleanHost} with explicit 'knowsAbout' domain topics, verified 'sameAs' profile URLs (including Wikidata QID), and official corporate identifiers.`,
          implementation_steps: [
            `Step 1 — Use Valid Schema.org @type "${safeSchemaType}": Open your main HTML <head> on ${cleanHost} and ensure your JSON-LD uses "@type": "${safeSchemaType}" (never use non-standard placeholder strings).`,
            `Step 2 — Link Official Wikidata & Authority Profiles in "sameAs": Include your official Wikidata QID${wikidataLink ? ` (${wikidataLink})` : ''}, Wikipedia article, LinkedIn Company page, and official social profiles inside "sameAs".`,
            `Step 3 — Add "knowsAbout" Topic Vectors: Add the "knowsAbout" array below and validate at https://validator.schema.org/.`
          ],
          reference_links: [
            { label: `Schema.org ${safeSchemaType} Type Specification`, url: `https://schema.org/${safeSchemaType}` },
            { label: 'Google Search Central: Organization Structured Data', url: 'https://developers.google.com/search/docs/appearance/structured-data/organization' },
            ...(wikidataLink ? [{ label: `${brand} Official Wikidata Knowledge Graph Entity`, url: wikidataLink }] : [{ label: 'Schema.org Markup Validator', url: 'https://validator.schema.org/' }])
          ],
          example_title: `Copy-Paste Example: Valid Schema.org ${safeSchemaType} E-E-A-T & Knowledge Graph JSON-LD for ${brand}`,
          example_snippet: `<script type="application/ld+json">
${JSON.stringify(schemaObj, null, 2)}
</script>`
        };
      }
      case 'search_intent_depth': {
        const h1Count = Number(headings.h1) || 0;
        const h2Count = Number(headings.h2) || 0;
        const h3Count = Number(headings.h3) || 0;
        const hasFaq = schemas.some(s => s.toLowerCase().includes('faq'));
        const qaItems = isEnomai
            ? [
                {
                  q: 'How does Enomai AIO improve brand visibility and citability in AI search?',
                  a: 'Enomai AIO audits your live website DOM, Schema.org entity graph, and multi-model citation signals across Google Gemini, ChatGPT, Claude, and Copilot, providing copy-pasteable code remedies that make your core facts effortless for AI engines to cite.'
                },
                {
                  q: 'What signals do AI engines verify before citing a website?',
                  a: 'AI retrieval systems verify technical crawlability, 45-word direct answer blocks, Schema.org JSON-LD disambiguation, semantic heading hierarchy, and crawlable internal link architecture.'
                }
              ]
            : [
                {
                  q: `What products and services does ${brand} provide?`,
                  a: `${brand} provides official solutions, verified customer resources, and direct service offerings through its primary platform at ${baseOrigin}/. Visitors can explore complete specifications, pricing, and support documentation directly on ${cleanHost}.`
                },
                {
                  q: `Where can customers find official support and policies for ${brand}?`,
                  a: `Official customer support, service terms, and verified frequently asked questions for ${brand} are published directly on ${baseOrigin}/ with structured Schema.org markup for fast verification.`
                }
              ];
        const faqSchemaObj = {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: qaItems.map(item => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a }
          }))
        };
        return {
          verified_signals: `Verified Live DOM: H1: ${h1Count} • H2: ${h2Count} • H3: ${h3Count} • FAQPage JSON-LD: ${hasFaq ? 'Detected in <head>' : 'Missing'}`,
          explanation: `Verified on ${cleanHost}: Initial HTML contains ${h1Count} H1, ${h2Count} H2, and ${h3Count} H3 visible heading(s) (${hasFaq ? 'FAQPage JSON-LD is detected in <head>' : 'no FAQPage JSON-LD detected'}). Adding customer-focused question <h2>/<h3> headings followed immediately by 2–3 sentence answers${hasFaq ? ' and merging any new items into your existing FAQPage JSON-LD' : ' and matching FAQPage JSON-LD'} helps AI assistants cite ${brand}.`,
          recommendation: hasFaq
            ? `Add 3–4 visible customer question <h2>/<h3> headings with direct 2–3 sentence factual answers on ${cleanHost} and merge new Q&As into your existing FAQPage JSON-LD.`
            : `Add 3–4 visible customer question <h2>/<h3> headings with direct 2–3 sentence factual answers and matching FAQPage JSON-LD schema on ${cleanHost}.`,
          implementation_steps: [
            `Step 1 — Use Natural-Language Customer Question Headings: Add 2–4 visible <h3> questions on ${cleanHost} phrased exactly how customers ask ChatGPT or Gemini about ${brand}.`,
            `Step 2 — Answer in the First 2–3 Sentences: Directly under each question heading, write a clear 40–60 word factual answer with an official reference link.`,
            hasFaq
              ? `Step 3 — Merge Into Existing FAQPage JSON-LD: Keep visible Q&A parity and merge new Question entries into your existing FAQPage <script type="application/ld+json"> rather than duplicating it.`
              : `Step 3 — Pair with Matching FAQPage JSON-LD: Paste the matching FAQPage <script type="application/ld+json"> into <head> and validate at https://validator.schema.org/.`
          ],
          reference_links: [
            { label: 'Google Search Central: FAQPage Structured Data Guide', url: 'https://developers.google.com/search/docs/appearance/structured-data/faqpage' },
            { label: 'Schema.org FAQPage Specification', url: 'https://schema.org/FAQPage' }
          ],
          example_title: `Copy-Paste Example: Customer Q&A HTML Section & FAQPage JSON-LD for ${brand}`,
          example_snippet: `<!-- PART 1: Visible Customer Q&A HTML Section for ${baseOrigin} -->
<section class="conversational-qa-cluster" aria-label="Frequently Asked Questions About ${brand}">
  <h2>Frequently Asked Questions About ${brand}</h2>
${qaItems.map(item => `  <article>
    <h3>${item.q}</h3>
    <p>${item.a}</p>
  </article>`).join('\n')}
</section>

<!-- PART 2: Matching FAQPage JSON-LD Schema (Paste inside <head>) -->
<script type="application/ld+json">
${JSON.stringify(faqSchemaObj, null, 2)}
</script>`
        };
      }
      case 'core_web_vitals': {
        if (psi?.core_web_vitals) {
          const cwv = psi.core_web_vitals;
          const cats = psi.categories || {};
          const sourceLabel = cwv.source === 'crux_field' ? 'CrUX Field' : 'Lighthouse Lab';
          const lcpLabel = cwv.lcp_ms != null ? `LCP ${(cwv.lcp_ms / 1000).toFixed(2)}s` : 'LCP N/A';
          const respLabel = cwv.inp_ms != null ? `INP ${cwv.inp_ms}ms` : `TBT ${cwv.tbt_ms != null ? `${cwv.tbt_ms}ms` : 'N/A'}`;
          const clsLabel = `CLS ${cwv.cls != null ? cwv.cls : 'N/A'}`;
          return {
            verified_signals: `Google PSI (${sourceLabel}, ${psi.strategy || 'mobile'}): Performance ${cats.performance ?? 'N/A'}/100 • ${lcpLabel} • ${respLabel} • ${clsLabel}`,
            explanation: rawExplanation || `Measured live via Google PageSpeed Insights (${sourceLabel}, ${psi.strategy || 'mobile'}) on ${cleanHost}: Lighthouse Performance ${cats.performance ?? 'N/A'}/100 with ${lcpLabel}, ${respLabel}, and ${clsLabel}.`,
          recommendation: `Defer non-critical third-party scripts and add CSS 'content-visibility: auto' to below-the-fold sections on ${cleanHost}.`,
          implementation_steps: [
            `Step 1 — Defer Non-Essential Scripts: Add the 'defer' attribute to third-party analytics or tag-manager <script> tags in <head> so they do not block initial HTML rendering.`,
            `Step 2 — Add CSS Content-Visibility: Add the .below-fold-section CSS class below to your stylesheet and apply it to lower page sections.`,
            `Step 3 — Set Explicit Image Dimensions: Always specify width="" and height="" on <img> tags to prevent layout shifts (CLS).`,
          ],
          reference_links: [
            { label: 'Google Web.dev: Optimize Interaction to Next Paint (INP)', url: 'https://web.dev/articles/optimize-inp' },
            { label: 'Google Web.dev: CSS content-visibility for Rendering Performance', url: 'https://web.dev/articles/content-visibility' }
          ],
          example_title: `Copy-Paste Example: INP Script Deferral & CSS Layout Containment for ${brand}`,
          example_snippet: `<!-- 1. Defer non-critical third-party scripts in <head> to protect main-thread INP (< 200ms) -->
<script src="${baseOrigin}/assets/analytics-bundle.js" defer></script>

<!-- 2. Add to your main CSS file for below-the-fold rendering containment -->
<style>
  .below-fold-section {
    content-visibility: auto;
    contain-intrinsic-size: auto 500px;
  }
</style>

<!-- 3. Use explicit dimensions and async decoding on images -->
<img
  src="${logoUrl || result?.meta?.logo_url || `${baseOrigin}/logo.png`}"
  alt="${brand} Official Logo"
  width="160"
  height="48"
  loading="lazy"
  decoding="async"
/>`
          };
        }
        const landmarkCount = Object.values(landmarks).filter(Boolean).length;
        const missingAlt = Number(images.without_alt) || 0;
        return {
          verified_signals: `Verified Live DOM: ${landmarkCount}/5 HTML5 Landmarks • Images Missing Alt/Dimensions: ${missingAlt} • Crawl Status: ${hasCrawlIssue ? `Constrained (${crawlIssueSummary})` : '200 OK'}`,
          explanation: `Verified on ${cleanHost}: Initial HTML response returned with ${landmarkCount}/5 semantic landmarks and ${missingAlt} image(s) missing alt attributes. Deferring non-critical scripts and applying CSS content-visibility keeps main-thread responsiveness (INP < 200ms) and layout stability (CLS < 0.1) fast for both users and crawlers.`,
          recommendation: `Defer non-critical third-party scripts and add CSS 'content-visibility: auto' to below-the-fold sections on ${cleanHost}.`,
          implementation_steps: [
            `Step 1 — Defer Non-Essential Scripts: Add the 'defer' attribute to third-party analytics or tag-manager <script> tags in <head> so they do not block initial HTML rendering.`,
            `Step 2 — Add CSS Content-Visibility: Add the .below-fold-section CSS class below to your stylesheet and apply it to lower page sections.`,
            `Step 3 — Set Explicit Image Dimensions: Always specify width="" and height="" on <img> tags to prevent layout shifts (CLS).`,
          ],
          reference_links: [
            { label: 'Google Web.dev: Optimize Interaction to Next Paint (INP)', url: 'https://web.dev/articles/optimize-inp' },
            { label: 'Google Web.dev: CSS content-visibility for Rendering Performance', url: 'https://web.dev/articles/content-visibility' }
          ],
          example_title: `Copy-Paste Example: INP Script Deferral & CSS Layout Containment for ${brand}`,
          example_snippet: `<!-- 1. Defer non-critical third-party scripts in <head> to protect main-thread INP (< 200ms) -->
<script src="${baseOrigin}/assets/analytics-bundle.js" defer></script>

<!-- 2. Add to your main CSS file for below-the-fold rendering containment -->
<style>
  .below-fold-section {
    content-visibility: auto;
    contain-intrinsic-size: auto 500px;
  }
</style>

<!-- 3. Use explicit dimensions and async decoding on images -->
<img
  src="${logoUrl || result?.meta?.logo_url || `${baseOrigin}/logo.png`}"
  alt="${brand} Official Logo"
  width="160"
  height="48"
  loading="lazy"
  decoding="async"
/>`
        };
      }
      case 'technical_crawlability': {
        const presentLandmarks = Object.entries(landmarks).filter(([, v]) => v).map(([k]) => `<${k}>`);
        const missingLandmarks = Object.entries(landmarks).filter(([, v]) => !v).map(([k]) => `<${k}>`);
        return {
          verified_signals: hasCrawlIssue
            ? `Verified Bot Probe: ${crawlIssueSummary} • Static Landmarks Exposed: ${presentLandmarks.length}/5`
            : `Verified Live DOM: HTTP 200 OK • Canonical Tag: ${aio.has_canonical !== false ? 'Present' : 'Missing'} • Landmarks Present: ${presentLandmarks.join(', ') || 'None'} (${presentLandmarks.length}/5)`,
          explanation: hasCrawlIssue
            ? `Verified on ${cleanHost}: Automated crawler probe encountered an edge firewall / bot challenge (${crawlIssueSummary}), resulting in 0/5 semantic HTML5 landmarks (<header>, <nav>, <main>, <article>, <footer>) being exposed to unauthenticated crawlers. Whitelisting verified AI search bots (OAI-SearchBot, GPTBot, ClaudeBot, PerplexityBot, Google-Extended) in your WAF/CDN and wrapping page content in HTML5 landmarks ensures zero indexing barriers.`
            : `Verified on ${cleanHost}: Initial HTML returned HTTP 200 OK with canonical link (${aio.has_canonical !== false ? 'present' : 'missing'}) and ${presentLandmarks.length}/5 semantic HTML5 landmarks (Present: ${presentLandmarks.join(', ') || 'none'}; Missing in initial HTML: ${missingLandmarks.join(', ') || 'none'}). Wrapping content in <header>, <main>, and <footer> and explicitly allowing AI bots in robots.txt ensures zero indexing barriers.`,
          recommendation: `Wrap primary page regions in semantic <header>, <nav>, <main>, and <footer> landmarks and explicitly allow verified AI crawlers in /robots.txt and CDN WAF rules.`,
          implementation_steps: [
            `Step 1 — Wrap Core Content in HTML5 Landmarks: Ensure your primary page content is wrapped inside <header>, <nav>, <main id="main-content">, and <footer> so AI crawlers immediately separate primary copy from boilerplate.`,
            `Step 2 — Confirm Canonical Tag in <head>: Keep <link rel="canonical" href="${baseOrigin}/" /> inside your static <head> section.`,
            `Step 3 — Allow Verified AI Bots in /robots.txt & WAF: Add explicit Allow rules for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, and Google-Extended in /robots.txt and whitelist their verified IP ranges in your CDN/WAF.`
          ],
          reference_links: [
            { label: 'OpenAI Crawler Documentation (OAI-SearchBot & GPTBot)', url: 'https://platform.openai.com/docs/bots' },
            { label: 'Google Search Central: robots.txt & Google-Extended Specification', url: 'https://developers.google.com/search/docs/crawling-indexing/robots/intro' },
            { label: 'MDN Web Docs: HTML5 Semantic Document Structure', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Structuring_documents' }
          ],
          example_title: `Copy-Paste Example: AI Crawler /robots.txt & HTML5 Landmarks for ${brand}`,
          example_snippet: `# PART 1: Add to ${baseOrigin}/robots.txt (and whitelist verified AI bot IPs in CDN/WAF):
User-agent: GPTBot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

Sitemap: ${baseOrigin}/sitemap.xml

<!-- PART 2: Semantic HTML5 Landmark Wrapper in your main page template -->
<header aria-label="${brand} Header">
  <nav aria-label="${brand} Primary Navigation"><!-- Primary links --></nav>
</header>
<main id="main-content">
  <article><!-- Primary ${brand} content --></article>
</main>
<footer aria-label="${brand} Footer"><!-- Official links & legal info --></footer>`
        };
      }
      case 'internal_architecture': {
        const hasBreadcrumb = schemas.some(s => s.toLowerCase().includes('breadcrumb')) || !!aio.has_breadcrumb_schema;
        const intLinks = Number(aio.internal_links) || 0;
        const descAnchors = Number(aio.descriptive_anchor_count) || 0;
        const genAnchors = Number(aio.generic_anchor_count) || 0;
        const isSpa = !!aio.is_spa;
        return {
          verified_signals: `Verified Live DOM: ${intLinks} Static Internal <a> Link(s) (${descAnchors} Descriptive, ${genAnchors} Generic) • <nav> Landmark: ${landmarks.nav ? 'Present' : 'Missing'} • BreadcrumbList Schema: ${hasBreadcrumb ? 'Present' : 'Missing'}${isSpa ? ' • SPA Client Root Detected' : ''}`,
          explanation: hasCrawlIssue
            ? `Verified Live DOM Audit on ${cleanHost}: Because unauthenticated crawler requests encountered an edge bot challenge (${crawlIssueSummary}), 0 static internal <a href> links, no <nav> landmark, and no BreadcrumbList JSON-LD schema were exposed to AI crawlers. Exposing a server-rendered semantic <nav> hub-and-spoke block with entity-rich anchor text and BreadcrumbList JSON-LD passes citation authority from your homepage to every core page.`
            : (intLinks === 0 && isSpa
              ? `Verified Live DOM Audit on ${cleanHost}: Detected 0 static HTML internal <a href> links in the initial server response (client-rendered SPA <div id="root"> detected), ${landmarks.nav ? 'a <nav> landmark' : 'no static <nav> landmark'}, and ${hasBreadcrumb ? 'BreadcrumbList schema' : 'no BreadcrumbList JSON-LD schema'}. Because AI crawlers (GPTBot, ClaudeBot, PerplexityBot) parse initial HTML without clicking client-side JavaScript menus, your core pages are hidden from AI crawlers unless linked via crawlable HTML <nav> anchors and BreadcrumbList schema.`
              : `Verified Live DOM Audit on ${cleanHost}: Detected ${intLinks} crawlable internal <a href> link(s) in initial HTML (${descAnchors} descriptive, ${genAnchors} generic/empty), ${landmarks.nav ? 'an active <nav> landmark' : 'no <nav> landmark'}, and ${hasBreadcrumb ? 'active BreadcrumbList schema' : 'missing BreadcrumbList JSON-LD schema'}. Adding a semantic <nav> hub-and-spoke block with entity-rich anchor text and BreadcrumbList JSON-LD passes citation authority from your homepage to every core page.`),
          recommendation: `Add a crawlable semantic <nav> block with descriptive 3–6 word anchor text linking ${brand}'s core pages, and paste BreadcrumbList JSON-LD schema into <head> on ${cleanHost}.`,
          implementation_steps: [
            `Step 1 — Add a Crawlable Semantic <nav> Block: Place the <nav aria-label="${brand} Primary Navigation"> HTML block below inside your main HTML header/footer so AI crawlers can discover all core pages without executing JavaScript.`,
            `Step 2 — Use Descriptive 3–6 Word Anchor Text: Never use generic link text like "Click here", "Learn more", or "Read more". Use topic-rich phrases that name what the target page is about.`,
            `Step 3 — Paste BreadcrumbList JSON-LD into <head>: Copy Example 2 below and paste it inside the <head> section of ${cleanHost} so ChatGPT, Perplexity, and Gemini map your site's hierarchy.`
          ],
          reference_links: [
            { label: 'Google Search Central: BreadcrumbList Structured Data', url: 'https://developers.google.com/search/docs/appearance/structured-data/breadcrumb' },
            { label: 'Google Search Central: Link Best Practices & Anchor Text', url: 'https://developers.google.com/search/docs/crawling-indexing/links-crawlable' }
          ],
          example_title: `Copy-Paste Examples: (1) Semantic <nav> with Descriptive Anchor Text & (2) BreadcrumbList Schema for ${brand}`,
          example_snippet: `<!-- EXAMPLE 1: Anchor Text Upgrade & Crawlable <nav> Hub-and-Spoke Block -->
<!-- ❌ AVOID (Generic anchor text gives AI crawlers zero topical context): -->
<!-- <a href="/mileageplus">Click here</a> | <a href="/baggage">Learn more</a> -->

<!-- ✅ IMPLEMENT: Paste inside your HTML header/footer -->
<nav aria-label="${brand} Primary AI Crawler Navigation">
  <ul>
${discoveredLinks.map(s => `    <li><a href="${s.href}">${s.text && !s.is_generic ? s.text : `${brand} — ${s.href.split('/').filter(Boolean).pop() || 'Overview'}`}</a></li>`).join('\n')}
  </ul>
</nav>

<!-- EXAMPLE 2: BreadcrumbList JSON-LD Schema (Paste inside <head>) -->
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
${discoveredLinks.slice(0, 4).map((s, idx) => `    {
      "@type": "ListItem",
      "position": ${idx + 1},
      "name": "${(s.text && !s.is_generic ? s.text : `${brand} Section ${idx + 1}`).replace(/"/g, '')}",
      "item": "${s.href}"
    }`).join(',\n')}
  ]
}
</script>`
        };
      }
      case 'keyword_entity_vectors': {
        const h1Count = Number(headings.h1) || 0;
        const h2Count = Number(headings.h2) || 0;
        const h3Count = Number(headings.h3) || 0;
        const knowsCount = eg.knows_about?.length || 0;
        const knowsSchemaObj = {
          '@context': 'https://schema.org',
          '@type': safeSchemaType,
          '@id': `${baseOrigin}/#organization`,
          name: brand,
          url: `${baseOrigin}/`,
          knowsAbout: knowsAboutList
        };
        return {
          verified_signals: `Verified Live DOM: H1: ${h1Count} • H2: ${h2Count} • H3: ${h3Count} • Schema 'knowsAbout' Topics: ${knowsCount}`,
          explanation: `Verified on ${cleanHost}: Detected ${h1Count} H1, ${h2Count} H2, and ${h3Count} H3 heading(s) in initial HTML, with ${knowsCount} explicit 'knowsAbout' topic vector(s) in JSON-LD. Declaring 5–6 explicit industry concepts in 'knowsAbout' and aligning H1–H3 headings anchors ${brand}'s topical authority in LLM vector embeddings.`,
          recommendation: h1Count === 0
            ? `Add a single primary <h1> heading (0 currently detected) pairing ${brand} with its primary industry category and declare 5–6 core domain topics in your ${safeSchemaType} 'knowsAbout' JSON-LD.`
            : (h1Count > 1
              ? `Consolidate the ${h1Count} detected <h1> tags into a single primary <h1> (demote secondary <h1> tags to <h2>) and declare 5–6 core domain topics in your ${safeSchemaType} 'knowsAbout' JSON-LD.`
              : `Primary <h1> count is valid (1 detected) — keep it aligned with ${brand} and declare 5–6 core domain topics in your ${safeSchemaType} 'knowsAbout' JSON-LD.`),
          implementation_steps: [
            h1Count === 0
              ? `Step 1 — Add a Single Primary <h1> Heading (0 Detected): Add one <h1> tag that states both "${brand}" and your primary industry category.`
              : (h1Count > 1
                ? `Step 1 — Consolidate ${h1Count} <h1> Tags Into One: Keep one primary <h1> tag on the page and demote the extra ${h1Count - 1} <h1> tag(s) to <h2>.`
                : `Step 1 — Primary <h1> Validated (1 Detected): Confirm your existing <h1> tag states both "${brand}" and your primary industry category.`),
            `Step 2 — Use Descriptive <h2> & <h3> Subheadings: Organize sections cleanly under <h2> and <h3> tags that include your core service entities.`,
            `Step 3 — Add "knowsAbout" to ${safeSchemaType} Schema: Paste the "knowsAbout" JSON-LD block below into <head>.`
          ],
          reference_links: [
            { label: 'Schema.org knowsAbout Property Specification', url: 'https://schema.org/knowsAbout' },
            { label: 'MDN Web Docs: Heading Elements (H1–H6) Hierarchy Best Practices', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/Heading_Elements' }
          ],
          example_title: `Copy-Paste Example: Entity-Aligned Heading & knowsAbout Vectors for ${brand}`,
          example_snippet: `<!-- 1. Primary Semantic H1 & H2 Structure -->
<h1>${aio.h1_text || `${brand} — ${knowsAboutList[0] || 'Official Platform & Core Services'}`}</h1>
<h2>${knowsAboutList[1] || `Core Services & Capabilities of ${brand}`}</h2>

<!-- 2. Valid Schema.org ${safeSchemaType} with "knowsAbout" Entity Vectors in <head> -->
<script type="application/ld+json">
${JSON.stringify(knowsSchemaObj, null, 2)}
</script>`
        };
      }
      case 'mobile_usability': {
        const hasViewport = aio.has_viewport !== false;
        const withAlt = Number(images.with_alt) || 0;
        const withoutAlt = Number(images.without_alt) || 0;
        return {
          verified_signals: `Verified Live DOM: Viewport Meta: ${hasViewport ? 'Active' : 'Missing'} • Images with Alt: ${withAlt} • Images Missing Alt: ${withoutAlt}`,
          explanation: `Verified on ${cleanHost}: Responsive viewport meta tag is ${hasViewport ? 'active' : 'missing'}, with ${withAlt} accessible alt-tagged image(s) and ${withoutAlt} image(s) missing alt attributes. Multimodal AI models read image alt text to understand visual diagrams and brand assets.`,
          recommendation: `Ensure every <img> tag has descriptive, entity-rich alt text and explicit width/height attributes for zero layout shift.`,
          implementation_steps: [
            `Step 1 — Check All <img> Tags: Locate any <img> tag missing an alt="" attribute on ${cleanHost}.`,
            `Step 2 — Write Descriptive Alt Text: Describe what the image shows and include "${brand}" where relevant so multimodal AI models index your visuals.`,
            `Step 3 — Add Width & Height Attributes: Specify width="" and height="" on every image to prevent mobile layout shifts (CLS).`
          ],
          reference_links: [
            { label: 'Google Search Central: Google Images Best Practices & Alt Text', url: 'https://developers.google.com/search/docs/appearance/google-images' },
            { label: 'Google Web.dev: Optimize Cumulative Layout Shift (CLS)', url: 'https://web.dev/articles/optimize-cls' }
          ],
          example_title: `Copy-Paste Example: Multimodal Accessible Image Markup for ${brand}`,
          example_snippet: `<img
  src="${logoUrl || result?.meta?.logo_url || `${baseOrigin}/logo.png`}"
  alt="${brand} — Official Brand Logo and Primary Service Portal"
  width="180"
  height="60"
  loading="eager"
/>`
        };
      }
      case 'structured_schema':
      default: {
        const schemaCount = schemas.length;
        const hasOrg = !!eg.has_organization_schema;
        const hasFaq = schemas.some(s => s.toLowerCase().includes('faq'));
        const hasWebSite = schemas.some(s => s.toLowerCase().includes('website'));
        const unifiedGraph = {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': safeSchemaType,
              '@id': `${baseOrigin}/#organization`,
              name: brand,
              legalName,
              url: `${baseOrigin}/`,
              sameAs: sameAsList,
              knowsAbout: knowsAboutList
            },
            {
              '@type': 'WebSite',
              '@id': `${baseOrigin}/#website`,
              url: `${baseOrigin}/`,
              name: brand,
              publisher: { '@id': `${baseOrigin}/#organization` }
            },
            {
              '@type': 'BreadcrumbList',
              '@id': `${baseOrigin}/#breadcrumb`,
              itemListElement: discoveredLinks.slice(0, 3).map((s, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: (s.text && !s.is_generic ? s.text : `${brand} Section ${idx + 1}`).replace(/"/g, ''),
                item: s.href
              }))
            }
          ]
        };
        return {
          verified_signals: `Verified Live DOM: ${schemaCount} Schema Type(s) (${schemas.join(', ') || 'None'}) • ${safeSchemaType}: ${hasOrg ? 'Present' : 'Missing'} • FAQPage: ${hasFaq ? 'Present' : 'Missing'} • WebSite: ${hasWebSite ? 'Present' : 'Missing'}`,
          explanation: `Verified on ${cleanHost}: ${schemaCount === 0 ? '0 JSON-LD structured data schemas were detected in the initial HTML payload, limiting rich result eligibility and AI entity disambiguation.' : `Detected ${schemaCount} JSON-LD schema type(s) in initial HTML (${schemas.join(', ')}).`} Deploying a unified @graph connecting ${safeSchemaType}, WebSite, and BreadcrumbList allows AI engines to verify ${brand}'s identity and site structure without ambiguity.`,
          recommendation: `Deploy a unified JSON-LD @graph in <head> combining ${safeSchemaType}, WebSite, and BreadcrumbList schemas for ${brand}.`,
          implementation_steps: [
            `Step 1 — Open Your Main HTML <head>: Locate the <head> section of ${cleanHost} (keep all existing valid schemas intact).`,
            `Step 2 — Paste the Unified @graph Snippet: Add the unified ${safeSchemaType}, WebSite, and BreadcrumbList JSON-LD block below inside <head>.`,
            `Step 3 — Verify with Schema Validator: Test ${baseOrigin} at https://validator.schema.org/ and Google Rich Results Test to confirm 0 errors.`
          ],
          reference_links: [
            { label: 'Schema.org Official Markup Validator', url: 'https://validator.schema.org/' },
            { label: 'Google Rich Results Test Tool', url: 'https://search.google.com/test/rich-results' },
            { label: 'Google Search Central: Intro to Structured Data Markup', url: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data' }
          ],
          example_title: `Copy-Paste Example: Unified ${safeSchemaType}, WebSite & BreadcrumbList JSON-LD @graph for ${brand}`,
          example_snippet: `<script type="application/ld+json">
${JSON.stringify(unifiedGraph, null, 2)}
</script>`
        };
      }
    }
  }, [result, url, activeBrand, logoUrl]);

  const barData = React.useMemo(() => {
    if (!result) return [];
    const rawList = Array.isArray(result.google_parameters) ? result.google_parameters : [];
    const baseScore10 = Math.min(9.5, Math.max(5.5, (Number(result.google_overall_score) || 82) / 10));

    return CANONICAL_GOOGLE_PARAMS_UI.map((def, idx) => {
      const matched = rawList.find(p => {
        const pName = String(p?.name || p?.fullName || '').toLowerCase();
        return def.keywords.some(kw => pName.includes(kw));
      }) || (rawList.length === 10 ? rawList[idx] : null);

      const isUnmeasuredCwv = (def.id === 'core_web_vitals' && matched?.measured !== true) ||
        matched?.measured === false ||
        matched?.score === null;

      let score = null;
      if (!isUnmeasuredCwv) {
        const offsets = [-0.2, -0.4, 0.1, 0.2, 0.3, 0.6, 0.1, 0.0, 0.5, -0.3];
        score = matched && matched.score !== undefined && !isNaN(parseFloat(matched.score))
          ? parseFloat(matched.score)
          : Math.round(Math.min(9.6, Math.max(5.0, baseScore10 + (offsets[idx] || 0))) * 10) / 10;
        if (score > 10) score = score / 10;
        score = Math.round(Math.min(10, Math.max(1, score)) * 10) / 10;
      }

      const engScores = isUnmeasuredCwv
        ? { gemini: null, openai: null, claude: null, copilot: null }
        : (matched?.engine_scores || {
            gemini: null,
            openai: null,
            claude: null,
            copilot: null
          });

      const blueprint = buildVerifiedBlueprint(def.id, matched?.explanation, matched?.recommendation);
      const hasPsiTelemetry = Boolean(result?.meta?.live_signals?.psi_telemetry);
      const cleanHost = extractCleanDomain(url || result?.meta?.canonical_url || 'website.com');
      const scoring_insight = buildParameterScoringInsight({
        paramId: def.id,
        paramName: def.fullName || def.name,
        score,
        measured: !isUnmeasuredCwv,
        engineScores: engScores,
        result,
        domain: cleanHost,
        companyName: result?.company_name || result?.meta?.company_name || activeBrand?.name || cleanHost,
      });

      return {
        id: def.id,
        name: def.name,
        fullName: def.fullName,
        score,
        measured: !isUnmeasuredCwv,
        engine_scores: engScores,
        scoring_insight,
        explanation: hasPsiTelemetry && matched?.explanation ? matched.explanation : blueprint.explanation,
        recommendation: blueprint.recommendation,
        remedy_title: matched?.remedy_title || def.defaultRemedy,
        verified_signals: matched?.verified_signals || blueprint.verified_signals,
        implementation_steps: (Array.isArray(matched?.implementation_steps) && matched.implementation_steps.length > 0)
          ? matched.implementation_steps
          : blueprint.implementation_steps,
        example_title: blueprint.example_title,
        example_snippet: blueprint.example_snippet,
        reference_links: blueprint.reference_links || matched?.reference_links || []
      };
    });
  }, [result, url, activeBrand?.name, buildVerifiedBlueprint]);

  // Consolidate Verified AI Visibility & Citability Action Items
  const actionItems = React.useMemo(() => {
    if (!result) return [];
    const items = [];
    const seenIds = new Set();
    const seenKeywords = new Set();

    const signals = result.meta?.live_signals || {};
    const liveSchemas = (signals.schemas || []).map(s => s.toLowerCase());
    const hasFaqSchema = liveSchemas.some(s => s.includes('faq'));
    const hasOrgSchema = !!signals.entity_grounding?.has_organization_schema || liveSchemas.some(s => s.includes('organization'));

    // 1. Gather all verified parameters that need remediation (score < 8)
    const googleParams = Array.isArray(barData) && barData.length === 10
      ? barData
      : (Array.isArray(result.google_parameters) ? result.google_parameters : []);

    googleParams.forEach((param, pIdx) => {
      if (param.measured === false || param.score === null || param.score === undefined) return;
      const score = Number(param.score) || 0;
      if (score < 8) {
        const pName = param.fullName || param.name;
        seenIds.add(param.id);
        seenKeywords.add((pName || '').toLowerCase().trim());

        items.push({
          id: `aio-param-${param.id || pIdx}`,
          paramId: param.id,
          isAioRemedy: true,
          category: 'Verified AI Visibility & Citability Remedy',
          parameterName: pName,
          score: score,
          title: `${pName}: ${param.remedy_title || 'Verified Implementation Guide'}`,
          verified_signals: param.verified_signals,
          scoring_insight: param.scoring_insight,
          explanation: param.explanation,
          recommendation: param.recommendation,
          implementation_steps: param.implementation_steps || [],
          example_title: param.example_title,
          example_snippet: param.example_snippet,
          reference_links: param.reference_links || [],
          action: `${pName}: ${param.recommendation || param.remedy_title || param.explanation}`
        });
      }
    });

    // 2. Validate & enrich any non-duplicate audit action items against live DOM signals
    if (Array.isArray(result.top_action_items)) {
      result.top_action_items.forEach((item, idx) => {
        const itemText = typeof item === 'string' ? item : (item.action || item.title || item.recommendation || '');
        const cleanLower = itemText.toLowerCase().trim();
        if (!itemText || cleanLower.length < 15) return;

        // Filter out unverified LLM suggestions that contradict live detected schemas
        if (hasFaqSchema && (cleanLower.includes('missing faq') || cleanLower.includes('add faqpage') || cleanLower.includes('implement faqpage') || cleanLower.includes('deploy faqpage'))) {
          return;
        }
        if (hasOrgSchema && (cleanLower.includes('missing organization') || cleanLower.includes('add basic organization'))) {
          return;
        }

        // Check if this action item maps to one of our 10 canonical blueprints
        let mappedParamId = 'structured_schema';
        let mappedLabel = 'AI Citability & Entity Grounding';
        if (cleanLower.includes('internal') || cleanLower.includes('breadcrumb') || cleanLower.includes('link equity') || cleanLower.includes('anchor text') || cleanLower.includes('hub-and-spoke')) {
          mappedParamId = 'internal_architecture';
          mappedLabel = 'Internal Architecture & Link Equity';
        } else if (cleanLower.includes('45-word') || cleanLower.includes('ai overview') || cleanLower.includes('aio') || cleanLower.includes('extractability') || cleanLower.includes('comparison table')) {
          mappedParamId = 'aio_extractability';
          mappedLabel = 'Google AI Overview (AIO) Extractability';
        } else if (cleanLower.includes('information gain') || cleanLower.includes('original data') || cleanLower.includes('benchmark') || cleanLower.includes('statistic')) {
          mappedParamId = 'information_gain';
          mappedLabel = 'Information Gain & First-Party Data';
        } else if (cleanLower.includes('wikidata') || cleanLower.includes('sameas') || cleanLower.includes('e-e-a-t') || cleanLower.includes('eeat') || cleanLower.includes('knowledge graph')) {
          mappedParamId = 'eeat_knowledge_graph';
          mappedLabel = 'E-E-A-T & Knowledge Graph Grounding';
        } else if (cleanLower.includes('conversational') || cleanLower.includes('search intent') || cleanLower.includes('q&a') || cleanLower.includes('question')) {
          mappedParamId = 'search_intent_depth';
          mappedLabel = 'Search Intent & Conversational Depth';
        } else if (cleanLower.includes('landmark') || cleanLower.includes('robots.txt') || cleanLower.includes('crawlability') || cleanLower.includes('<main>')) {
          mappedParamId = 'technical_crawlability';
          mappedLabel = 'Technical Crawlability & AI Bot Access';
        } else if (cleanLower.includes('knowsabout') || cleanLower.includes('h1') || cleanLower.includes('heading hierarchy') || cleanLower.includes('entity vector')) {
          mappedParamId = 'keyword_entity_vectors';
          mappedLabel = 'Keyword Optimization & Entity Vectors';
        } else if (cleanLower.includes('alt text') || cleanLower.includes('viewport') || cleanLower.includes('cls') || cleanLower.includes('mobile')) {
          mappedParamId = 'mobile_usability';
          mappedLabel = 'Multimodal Image Accessibility & Mobile Stability';
        } else if (cleanLower.includes('inp') || cleanLower.includes('vitals') || cleanLower.includes('content-visibility')) {
          mappedParamId = 'core_web_vitals';
          mappedLabel = 'Core Web Vitals & INP Responsiveness';
        }

        // Skip if we already included this exact parameter remedy card
        if (seenIds.has(mappedParamId)) return;
        const isDuplicateText = Array.from(seenKeywords).some(kw => kw.length > 4 && cleanLower.includes(kw));
        if (isDuplicateText) return;

        seenIds.add(mappedParamId);
        seenKeywords.add(cleanLower.slice(0, 35));

        const matchedBar = barData.find(p => p.id === mappedParamId);
        const hasPsi = Boolean(signals.psi_telemetry);
        const blueprint = buildVerifiedBlueprint(mappedParamId, matchedBar?.explanation || null, itemText);
        const cleanTitle = typeof item === 'object' && item.title
          ? item.title
          : itemText.includes(':')
            ? itemText.split(':')[0].trim() + ' — Verified Remedy'
            : `${mappedLabel}: Verified Implementation Plan`;

        items.push({
          id: `audit-${idx}`,
          paramId: mappedParamId,
          isAioRemedy: false,
          category: 'Verified Technical GEO Remedy',
          parameterName: mappedLabel,
          score: matchedBar?.score ?? null,
          title: cleanTitle,
          verified_signals: (hasPsi && matchedBar?.verified_signals) ? matchedBar.verified_signals : blueprint.verified_signals,
          scoring_insight: matchedBar?.scoring_insight || null,
          explanation: (hasPsi && matchedBar?.explanation) ? matchedBar.explanation : blueprint.explanation,
          recommendation: itemText,
          implementation_steps: blueprint.implementation_steps,
          example_title: blueprint.example_title,
          example_snippet: blueprint.example_snippet,
          reference_links: blueprint.reference_links || [],
          action: itemText
        });
      });
    }

    // Ensure at least the top 3 highest-impact AI citability remedies are always shown if all scores >= 8
    if (items.length === 0 && barData.length > 0) {
      const sorted = [...barData].sort((a, b) => a.score - b.score).slice(0, 3);
      sorted.forEach((param, sIdx) => {
        const pName = param.fullName || param.name;
        items.push({
          id: `aio-top-${param.id || sIdx}`,
          paramId: param.id,
          isAioRemedy: true,
          category: 'AI Citability Enhancement',
          parameterName: pName,
          score: param.score,
          title: `${pName}: ${param.remedy_title}`,
          verified_signals: param.verified_signals,
          scoring_insight: param.scoring_insight,
          explanation: param.explanation,
          recommendation: param.recommendation,
          implementation_steps: param.implementation_steps || [],
          example_title: param.example_title,
          example_snippet: param.example_snippet,
          reference_links: param.reference_links || [],
          action: `${pName}: ${param.recommendation}`
        });
      });
    }

    return items;
  }, [result, barData, buildVerifiedBlueprint]);

  // Dedicated verified blueprint for Section 3: Internal Architecture & Link Equity
  const internalArchData = React.useMemo(() => {
    if (!result) return null;
    const found = barData.find(p => p.id === 'internal_architecture');
    if (found) return found;
    return buildVerifiedBlueprint('internal_architecture');
  }, [result, barData, buildVerifiedBlueprint]);



  return (
    <div className="space-y-8 text-left min-w-0 w-full">
      <div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Compass className="w-8 h-8 text-primary" />
          GEO Journey Audit
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Perform multi-model verification audits to measure accessibility and authority scorecards.
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-6">
        <form onSubmit={handleAudit} className="flex flex-col sm:flex-row gap-3 sm:gap-4">
          <div className="relative flex-1">
            <Globe className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
            <input
              type="text"
              required
              disabled={loading}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Enter brand URL for GEO audit (e.g. stripe.com)"
              className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-3 pl-12 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-primary hover:bg-primary/95 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm px-6 rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center gap-2 shrink-0"
          >
            {loading ? 'Analyzing...' : 'Trigger Audit'}
            {!loading && <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/25 text-white font-bold">1 Token</span>}
            <ArrowRight className="w-4.5 h-4.5" />
          </button>
        </form>
        {error && (
          <div className="mt-4 p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 animate-fade-in flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400 shrink-0 mt-0.5 sm:mt-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-semibold text-sm text-amber-300">Audit Stopped</h4>
                <p className="text-xs text-amber-200/80 mt-1 leading-relaxed">{error}</p>
              </div>
            </div>
            <button
              onClick={handleRestart}
              type="button"
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-all shadow-lg shadow-amber-500/20 shrink-0 flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Restart with Another Website
            </button>
          </div>
        )}
      </div>

      {loading && (
        <div className="glass-panel rounded-2xl p-8 sm:p-10 flex flex-col items-center justify-center space-y-6 animate-fade-in shadow-xl border border-primary/20">
          <OrbitalAnalysisLogo
            url={url}
            domain={extractCleanDomain(url)}
            logoUrl={logoUrl || activeBrand?.logo_url}
            companyName={activeBrand?.name || result?.company_name}
            subBadgeText="RUNNING MULTI-MODEL GEO AUDIT"
            size="md"
          />

          <div className="space-y-2 text-center max-w-md">
            <h4 className="text-base font-bold text-slate-900 dark:text-white tracking-wide">{crawlingStage}</h4>
            <div className="flex items-center justify-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold">
              <Cpu className="w-3.5 h-3.5 text-primary" />
              <span>Active Agent: {activeEngine}</span>
            </div>
          </div>

          <div className="w-full max-w-md h-2 bg-slate-200 dark:bg-slate-900 rounded-full overflow-hidden shadow-inner">
            <div className="h-full bg-gradient-to-r from-primary via-indigo-500 to-primary animate-[pulse_1.5s_infinite] rounded-full w-3/4" />
          </div>

          <div className="w-full mt-2 rounded-xl border border-[#E9DDFB] dark:border-slate-700/70 bg-[#1B1433] text-white overflow-hidden flex items-center shadow-md">
            <div className="px-3 py-2 bg-gradient-to-r from-[#7C3AED] to-[#B55FA8] text-white text-[10px] font-extrabold uppercase tracking-wider shrink-0 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              {brandNews.length > 0 ? 'Google News' : 'Live Audit Telemetry'}
            </div>
            <div className="relative flex-1 overflow-hidden py-2 group">
              <style>{`
                @keyframes enomaiTickerScroll {
                  0% { transform: translateX(0%); }
                  100% { transform: translateX(-50%); }
                }
                .enomai-ticker-track:hover {
                  animation-play-state: paused !important;
                }
              `}</style>
              <div
                className="enomai-ticker-track flex whitespace-nowrap text-xs font-medium text-slate-200"
                style={{ animation: 'enomaiTickerScroll 38s linear infinite', width: 'max-content' }}
              >
                {(brandNews.length > 0
                  ? [...brandNews, ...brandNews]
                  : [
                      { title: `Running model-memory AI probes and static HTML analysis for ${extractCleanDomain(url) || 'target domain'}...`, source: 'Enomai' },
                      { title: 'Evaluating entity grounding, Wikidata linkage, and audience recall probes...', source: 'Enomai' },
                      { title: `Running model-memory AI probes and static HTML analysis for ${extractCleanDomain(url) || 'target domain'}...`, source: 'Enomai' },
                      { title: 'Evaluating entity grounding, Wikidata linkage, and audience recall probes...', source: 'Enomai' },
                    ]
                ).map((item, idx) => {
                  const citeTag = item.published_at ? `${item.source || 'News'} • ${item.published_at}` : (item.source || 'News');
                  return item.link ? (
                    <a
                      key={idx}
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 mx-6 hover:text-white underline-offset-2 hover:underline transition-colors"
                    >
                      <span className="text-primary font-bold">[{citeTag}]</span>
                      <span>{item.title}</span>
                    </a>
                  ) : (
                    <span key={idx} className="inline-flex items-center gap-2 mx-6">
                      <span className="text-primary font-bold">[{citeTag}]</span>
                      <span>{item.title}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {result && !loading && (result.crawl_blocked || result.crawl_status === 'blocked') && (
        <div className="space-y-6 animate-fade-in">
          <div className="glass-panel rounded-2xl p-6 border border-red-500/30 bg-red-50/70 dark:bg-red-950/20 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-red-500/20 pb-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      Crawl Blocked by Site Firewall / Bot Protection
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold tracking-wider uppercase">
                      0 Tokens Charged
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Target: <span className="font-mono font-semibold">{result.meta?.url || url}</span>
                    {result.crawl_status_code ? ` (HTTP ${result.crawl_status_code})` : ''}
                  </p>
                </div>
              </div>
              <button
                onClick={handleDownloadFullReport}
                disabled={downloadingPdf}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-75 disabled:cursor-wait dark:bg-white dark:text-slate-900 text-white font-bold text-xs flex items-center gap-2 shrink-0 cursor-pointer"
              >
                {downloadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{downloadingPdf ? 'Generating Diagnostic PDF...' : 'Download Blocked Diagnostic PDF'}</span>
              </button>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {result.crawl_block_reason || 'The target domain returned a firewall challenge or refused automated retrieval. Because live HTML could not be verified, no GEO or engine citation scores were generated and your token balance was not charged.'}
            </p>
            {result.meta?.psi_fallback_attempted && result.meta?.psi_fallback_error && (
              <div className="p-3 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-red-200 dark:border-red-900/40 text-xs text-slate-600 dark:text-slate-300">
                <strong>Google PageSpeed Insights Fallback Attempted:</strong> {result.meta.psi_fallback_error}
              </div>
            )}

            <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-red-200 dark:border-red-900/40 space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                How to Unblock AI Search &amp; Audit Crawlers
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {result.waf_guidance || 'Allowlist verified AI search crawlers (OAI-SearchBot, ChatGPT-User, Google-Extended, PerplexityBot, ClaudeBot) in Cloudflare/WAF/Akamai rules and ensure public landing pages return HTTP 200 without an interactive JS/CAPTCHA gate.'}
              </p>
            </div>
          </div>
        </div>
      )}
      {result && !loading && !(result.crawl_blocked || result.crawl_status === 'blocked') && (result.crawl_insufficient || result.crawl_status === 'insufficient_data') && (
        <div className="space-y-6 animate-fade-in">
          <div className="glass-panel rounded-2xl p-6 border border-amber-500/35 bg-amber-50/75 dark:bg-amber-950/20 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-500/20 pb-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      Insufficient Crawlable Data (Login Wall / Thin Static DOM)
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold tracking-wider uppercase">
                      0 Tokens Charged
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Target: <span className="font-mono font-semibold">{result.meta?.canonical_url || url}</span>
                    {result.crawl_metrics?.http_status ? ` (HTTP ${result.crawl_metrics.http_status}` : ''}
                    {result.crawl_metrics?.word_count !== undefined ? ` • ${result.crawl_metrics.word_count} words extracted)` : (result.crawl_metrics?.http_status ? ')' : '')}
                  </p>
                </div>
              </div>
              <button
                onClick={handleDownloadFullReport}
                disabled={downloadingPdf}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-75 disabled:cursor-wait dark:bg-white dark:text-slate-900 text-white font-bold text-xs flex items-center gap-2 shrink-0 cursor-pointer"
              >
                {downloadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{downloadingPdf ? 'Generating Diagnostic PDF...' : 'Download Diagnostic PDF'}</span>
              </button>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {result.crawl_insufficient_reason || 'The target page returned an authentication/login wall or minimal crawlable HTML content. Because an authoritative public DOM payload was unavailable, no artificial GEO scores were generated and your credit balance was not charged.'}
            </p>

            {result.meta?.psi_fallback_attempted && result.meta?.psi_fallback_error && (
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-500/25 text-xs text-slate-600 dark:text-slate-300">
                <strong>Google PageSpeed Insights Fallback Attempted:</strong> {result.meta.psi_fallback_error}
              </div>
            )}

            {result.meta?.live_signals?.entity_grounding?.wikidata_url && (
              <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-emerald-500/25 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                <span><strong>Verified External Entity Grounding:</strong> Wikidata entity confirmed</span>
                <a href={result.meta.live_signals.entity_grounding.wikidata_url} target="_blank" rel="noopener noreferrer" className="text-primary font-mono font-bold hover:underline">
                  {result.meta.live_signals.entity_grounding.wikidata_url}
                </a>
              </div>
            )}

            <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-900/40 space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                How to Expose Public Content to AI Search &amp; Audit Crawlers
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {(Array.isArray(result.insufficient_guidance) ? result.insufficient_guidance : [result.insufficient_guidance || 'Serve public product summaries and Schema.org JSON-LD in server-rendered HTML outside login-gated routes.']).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
      {result && !loading && !(result.crawl_blocked || result.crawl_status === 'blocked' || result.crawl_insufficient || result.crawl_status === 'insufficient_data') && (
        <>
          {/* Executive Company Banner Card */}
          <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-primary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg mb-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-2 shadow-md flex items-center justify-center overflow-hidden shrink-0">
                <CompanyLogo
                  url={url}
                  domain={extractCleanDomain(url)}
                  logoUrl={logoUrl || result.meta?.logo_url || activeBrand?.logo_url}
                  companyName={result.company_name || activeBrand?.name}
                  className="w-12 h-12 object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    Reviewed Brand
                  </span>
                  {(result.crawl_status === 'psi_fallback' || result.meta?.verified_psi_extracted || result.crawl_fallback_used) && (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25">
                      Google PageSpeed Fallback
                    </span>
                  )}
                  <span className="text-xs text-slate-400 font-mono">
                    {new Date(result.audit_date || Date.now()).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
                  {result.company_name || activeBrand?.name || extractCleanDomain(url)}
                </h3>
                <a 
                  href={url.startsWith('http') ? url : `https://${url}`} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-primary transition-colors flex items-center gap-1 font-mono mt-0.5"
                >
                  <Globe className="w-3.5 h-3.5 text-primary" />
                  <span>{url}</span>
                </a>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0 self-end sm:self-center">
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">GEO Score</div>
                <div className="text-2xl font-black text-primary dark:text-sky-400">{result.geo_overall_score}/100</div>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-white/10" />
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Google Rating</div>
                <div className="text-2xl font-black text-slate-800 dark:text-slate-200">{result.google_overall_score}/100</div>
              </div>
            </div>
          </div>

          {/* Google PageSpeed Insights & Core Web Vitals Summary Card (WAF Fallback) */}
          {result.meta?.live_signals?.psi_telemetry && (() => {
            const psi = result.meta.live_signals.psi_telemetry;
            const cwv = psi.core_web_vitals || {};
            const sa = psi.seo_audits || {};
            const cleanHost = extractCleanDomain(url || result.website_url || '');
            const psiItems = buildPsiDiagnosticItems({
              psi,
              companyName: result.company_name || cleanHost,
              domain: cleanHost,
            });
            const psiById = Object.fromEntries(psiItems.map((it) => [it.id, it]));
            const activePsiItem = psiItems.find((it) => it.id === activeBalloonId) || null;
            const psiSelectedCount = psiItems.filter((it) => selectedReportDiagnostics[it.id]).length;

            const metricCards = [
              { id: 'psi_seo', label: 'Lighthouse SEO', value: psiById.psi_seo?.valueLabel || 'N/A', accent: 'default' },
              { id: 'psi_performance', label: 'Performance', value: psiById.psi_performance?.valueLabel || 'N/A', accent: 'default' },
              { id: 'psi_accessibility', label: 'Accessibility', value: psiById.psi_accessibility?.valueLabel || 'N/A', accent: 'default' },
              { id: 'psi_lcp', label: 'LCP', value: psiById.psi_lcp?.valueLabel || 'N/A', accent: 'cyan' },
              { id: 'psi_inp', label: cwv.inp_ms != null ? 'INP (CrUX)' : 'TBT (Lab)', value: psiById.psi_inp?.valueLabel || 'N/A', accent: 'cyan' },
              { id: 'psi_cls', label: 'CLS', value: psiById.psi_cls?.valueLabel || 'N/A', accent: 'cyan' },
            ];

            const chipItems = [
              { id: 'psi_crawlable', label: 'Crawlable', val: sa.is_crawlable },
              { id: 'psi_canonical', label: 'Canonical', val: sa.has_canonical },
              { id: 'psi_meta_desc', label: 'Meta Description', val: sa.has_meta_description },
              { id: 'psi_viewport', label: 'Viewport', val: sa.has_viewport },
              { id: 'psi_robots', label: 'Robots.txt', val: sa.robots_txt_valid },
            ];

            return (
              <div className="glass-panel rounded-2xl p-5 border border-cyan-500/30 bg-cyan-50/70 dark:bg-cyan-950/20 mb-6 shadow-sm space-y-4 animate-fade-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-cyan-500/20 pb-3">
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 shrink-0">
                      <TrendingUp className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>Google PageSpeed Insights &amp; Lighthouse Recovery</span>
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                          {cwv.source === 'crux_field' ? 'CrUX Field + Lighthouse' : 'Lighthouse Lab'} ({psi.strategy || 'mobile'})
                        </span>
                        {psiSelectedCount > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            {psiSelectedCount} in Executive Report
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Direct server crawl hit edge WAF ({result.meta?.direct_crawl_block_reason || 'Bot Shield'}); Google Lighthouse rendered the live page ({sa.dom_size_elements ?? 'N/A'} DOM elements). Click any metric below for a tailored explanation &amp; action plan.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  {metricCards.map((mc) => {
                    const isOpen = activeBalloonId === mc.id;
                    const inReport = Boolean(selectedReportDiagnostics[mc.id]);
                    const itemMeta = psiById[mc.id];
                    const statusDot =
                      itemMeta?.status === 'good'
                        ? 'bg-emerald-500'
                        : itemMeta?.status === 'critical'
                          ? 'bg-red-500'
                          : itemMeta?.status === 'needs_work'
                            ? 'bg-amber-500'
                            : 'bg-slate-400';
                    return (
                      <button
                        key={mc.id}
                        type="button"
                        onClick={() => setActiveBalloonId((prev) => (prev === mc.id ? null : mc.id))}
                        className={`text-left p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border transition-all cursor-pointer group ${
                          isOpen
                            ? 'border-cyan-500 ring-2 ring-cyan-500/30 shadow-md'
                            : 'border-slate-200 dark:border-white/10 hover:border-cyan-400/70 hover:shadow-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1 truncate">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot}`} />
                            <span className="truncate">{mc.label}</span>
                          </span>
                          <Info className={`w-3.5 h-3.5 shrink-0 transition-colors ${isOpen ? 'text-cyan-600 dark:text-cyan-300' : 'text-slate-400 group-hover:text-cyan-600'}`} />
                        </div>
                        <div className={`text-lg font-black mt-0.5 ${mc.accent === 'cyan' ? 'text-cyan-700 dark:text-cyan-300' : 'text-slate-900 dark:text-white'}`}>
                          {mc.value}
                        </div>
                        {inReport && (
                          <div className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5 mt-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5" /> In Report
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2 text-[11px]">
                  {chipItems.map((item) => {
                    const isOpen = activeBalloonId === item.id;
                    const inReport = Boolean(selectedReportDiagnostics[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveBalloonId((prev) => (prev === item.id ? null : item.id))}
                        className={`px-2.5 py-1 rounded-full font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                          item.val === true
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                            : item.val === false
                              ? 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/25'
                              : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20'
                        } ${isOpen ? 'ring-2 ring-cyan-500/40' : 'hover:opacity-90'}`}
                      >
                        <span>{item.label}: {item.val === true ? 'Pass' : (item.val === false ? 'Fail' : 'N/A')}</span>
                        {inReport ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <Info className="w-3 h-3 opacity-70" />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setActiveBalloonId((prev) => (prev === 'psi_missing_alt' ? null : 'psi_missing_alt'))}
                    className={`px-2.5 py-1 rounded-full font-semibold border flex items-center gap-1.5 transition-all cursor-pointer bg-slate-500/10 text-slate-700 dark:text-slate-200 border-slate-500/20 ${
                      activeBalloonId === 'psi_missing_alt' ? 'ring-2 ring-cyan-500/40' : 'hover:opacity-90'
                    }`}
                  >
                    <span>Missing Alt: {sa.missing_alt_count ?? 0}</span>
                    {selectedReportDiagnostics.psi_missing_alt ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <Info className="w-3 h-3 opacity-70" />}
                  </button>
                </div>

                {activePsiItem && (
                  <div className="relative rounded-2xl p-4 bg-white dark:bg-slate-900 border-2 border-cyan-500/40 shadow-lg animate-fade-in">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                          {activePsiItem.title}
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                          activePsiItem.status === 'good'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : activePsiItem.status === 'critical'
                              ? 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30'
                              : activePsiItem.status === 'needs_work'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                        }`}>
                          {activePsiItem.valueLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveBalloonId(null)}
                        aria-label="Close explanation"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 mt-2 leading-relaxed">
                      <strong className="text-slate-900 dark:text-white">What this means: </strong>
                      {activePsiItem.explanation}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-200 mt-1.5 leading-relaxed">
                      <strong className="text-cyan-700 dark:text-cyan-300">Recommended action: </strong>
                      {activePsiItem.recommendation}
                    </p>
                    <label className="mt-3 pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedReportDiagnostics[activePsiItem.id])}
                        onChange={() => toggleDiagnosticInReport(activePsiItem.id)}
                        className="w-4 h-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                      />
                      <span>Add to Executive Report</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Entity Knowledge Graph & Grounding Status Card */}
          {result.meta?.live_signals?.entity_grounding && (() => {
            const eg = result.meta.live_signals.entity_grounding;
            const cleanHost = extractCleanDomain(url || result.website_url || '');
            const entityItems = buildEntityDiagnosticItems({
              entityGrounding: eg,
              companyName: result.company_name || cleanHost,
              domain: cleanHost,
            });
            const activeEntityItem = entityItems.find((it) => it.id === activeBalloonId) || null;
            const entitySelectedCount = entityItems.filter((it) => selectedReportDiagnostics[it.id]).length;

            return (
              <div className="glass-panel rounded-2xl p-5 border border-[#E9DDFB] dark:border-purple-700/30 bg-[#FAF8FF]/95 dark:bg-purple-950/20 mb-6 shadow-sm animate-fade-in">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#EFEAF8] dark:border-purple-800/40 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-xl bg-[#F4ECFD] dark:bg-purple-900/40 text-[#7C3AED] dark:text-purple-300">
                      <Network className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-[#141026] dark:text-white flex items-center gap-2 flex-wrap">
                        <span>Entity Knowledge Graph &amp; AI Grounding</span>
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#F4ECFD] dark:bg-purple-900/60 text-[#6D28D9] dark:text-purple-300 border border-[#E9DDFB] dark:border-purple-700">
                          Disambiguation Audit
                        </span>
                        {entitySelectedCount > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            {entitySelectedCount} in Executive Report
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-[#524C66] dark:text-slate-400">
                        How effectively AI answer engines and knowledge graphs disambiguate this brand&apos;s authority. Click any card below for an explanation &amp; next step.
                      </p>
                    </div>
                  </div>
                  
                  {/* Grounding Health Score */}
                  <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#6E6585] dark:text-slate-400">Grounding Health</div>
                      <div className="text-base font-extrabold text-[#7C3AED] dark:text-purple-300">
                        {eg.entity_grounding_score || 0}%
                      </div>
                    </div>
                    <div className="w-16 h-2 bg-[#EDE6FA] dark:bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-[#7C3AED] to-[#B55FA8] rounded-full transition-all duration-500" 
                        style={{ width: `${eg.entity_grounding_score || 0}%` }} 
                      />
                    </div>
                  </div>
                </div>

                {/* Entity Badges Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                  {/* 1. Entity Subtype */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveBalloonId((prev) => (prev === 'entity_ontology' ? null : 'entity_ontology'))}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveBalloonId((prev) => (prev === 'entity_ontology' ? null : 'entity_ontology')); } }}
                    className={`p-3 bg-white dark:bg-slate-900/80 rounded-xl border space-y-1 cursor-pointer transition-all group ${
                      activeBalloonId === 'entity_ontology' ? 'border-[#7C3AED] ring-2 ring-purple-500/30 shadow-md' : 'border-slate-200 dark:border-white/5 hover:border-purple-400/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Schema Ontology</span>
                      <Info className={`w-3.5 h-3.5 shrink-0 ${activeBalloonId === 'entity_ontology' ? 'text-[#7C3AED] dark:text-purple-300' : 'text-slate-400 group-hover:text-[#7C3AED]'}`} />
                    </div>
                    {eg.crawl_blocked || eg.organization_type === 'Firewall / Bot-Protected Entity' ? (
                      <>
                        <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 truncate">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="truncate" title="WAF / Bot-Protected (Recommend Schema.org Organization)">
                            WAF / Bot-Protected
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          Target: @type {eg.organization_type && eg.organization_type !== 'Firewall / Bot-Protected Entity' ? eg.organization_type : 'Organization'}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 truncate">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="truncate" title={eg.organization_type || 'Organization'}>
                            {eg.organization_type || 'Standard Entity'}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {eg.is_subclass ? 'Recognized Subtype' : 'Base Schema'}
                        </div>
                      </>
                    )}
                    {selectedReportDiagnostics.entity_ontology && (
                      <div className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" /> In Report
                      </div>
                    )}
                  </div>

                  {/* 2. Wikidata Disambiguation */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveBalloonId((prev) => (prev === 'entity_wikidata' ? null : 'entity_wikidata'))}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveBalloonId((prev) => (prev === 'entity_wikidata' ? null : 'entity_wikidata')); } }}
                    className={`p-3 bg-white dark:bg-slate-900/80 rounded-xl border space-y-1 cursor-pointer transition-all group ${
                      activeBalloonId === 'entity_wikidata' ? 'border-[#7C3AED] ring-2 ring-purple-500/30 shadow-md' : 'border-slate-200 dark:border-white/5 hover:border-purple-400/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Wikidata Grounding</span>
                      <Info className={`w-3.5 h-3.5 shrink-0 ${activeBalloonId === 'entity_wikidata' ? 'text-[#7C3AED] dark:text-purple-300' : 'text-slate-400 group-hover:text-[#7C3AED]'}`} />
                    </div>
                    {eg.wikidata_url ? (
                      <a 
                        href={eg.wikidata_url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 hover:underline truncate"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">Grounded (QID)</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ) : (
                      <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Missing Wikidata</span>
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">Knowledge Disambiguation</div>
                    {selectedReportDiagnostics.entity_wikidata && (
                      <div className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" /> In Report
                      </div>
                    )}
                  </div>

                  {/* 3. Official Identity & Tax ID */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveBalloonId((prev) => (prev === 'entity_registration' ? null : 'entity_registration'))}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveBalloonId((prev) => (prev === 'entity_registration' ? null : 'entity_registration')); } }}
                    className={`p-3 bg-white dark:bg-slate-900/80 rounded-xl border space-y-1 cursor-pointer transition-all group ${
                      activeBalloonId === 'entity_registration' ? 'border-[#7C3AED] ring-2 ring-purple-500/30 shadow-md' : 'border-slate-200 dark:border-white/5 hover:border-purple-400/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Official Registration</span>
                      <Info className={`w-3.5 h-3.5 shrink-0 ${activeBalloonId === 'entity_registration' ? 'text-[#7C3AED] dark:text-purple-300' : 'text-slate-400 group-hover:text-[#7C3AED]'}`} />
                    </div>
                    {eg.tax_id ? (
                      <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate" title={`ID: ${eg.tax_id}`}>
                          ID: {eg.tax_id}
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Not Stated</span>
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {eg.has_certifications?.length > 0 ? eg.has_certifications.map((c) => typeof c === 'string' ? c : (c?.name || c?.title || c?.label || '')).filter(Boolean).join(', ') || 'Verified Entity Credentials' : 'Gov / Legal Entity'}
                    </div>
                    {selectedReportDiagnostics.entity_registration && (
                      <div className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" /> In Report
                      </div>
                    )}
                  </div>

                  {/* 4. Topical Authority (knowsAbout) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveBalloonId((prev) => (prev === 'entity_topical' ? null : 'entity_topical'))}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveBalloonId((prev) => (prev === 'entity_topical' ? null : 'entity_topical')); } }}
                    className={`p-3 bg-white dark:bg-slate-900/80 rounded-xl border space-y-1 cursor-pointer transition-all group ${
                      activeBalloonId === 'entity_topical' ? 'border-[#7C3AED] ring-2 ring-purple-500/30 shadow-md' : 'border-slate-200 dark:border-white/5 hover:border-purple-400/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Topical Authority</span>
                      <Info className={`w-3.5 h-3.5 shrink-0 ${activeBalloonId === 'entity_topical' ? 'text-[#7C3AED] dark:text-purple-300' : 'text-slate-400 group-hover:text-[#7C3AED]'}`} />
                    </div>
                    {eg.knows_about?.length > 0 ? (
                      <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">
                          {eg.knows_about.length} Topics Declared
                        </span>
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Missing knowsAbout</span>
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {eg.same_as_links?.length || 0} sameAs Profiles
                    </div>
                    {selectedReportDiagnostics.entity_topical && (
                      <div className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" /> In Report
                      </div>
                    )}
                  </div>
                </div>

                {activeEntityItem && (
                  <div className="mt-4 rounded-2xl p-4 bg-white dark:bg-slate-900 border-2 border-[#7C3AED]/40 shadow-lg animate-fade-in">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#6D28D9] dark:text-purple-300">
                          {activeEntityItem.title}
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                          activeEntityItem.status === 'good'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : activeEntityItem.status === 'needs_work'
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                        }`}>
                          {activeEntityItem.valueLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveBalloonId(null)}
                        aria-label="Close explanation"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 mt-2 leading-relaxed">
                      <strong className="text-slate-900 dark:text-white">What this means: </strong>
                      {activeEntityItem.explanation}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-200 mt-1.5 leading-relaxed">
                      <strong className="text-[#6D28D9] dark:text-purple-300">Recommended action: </strong>
                      {activeEntityItem.recommendation}
                    </p>
                    <label className="mt-3 pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedReportDiagnostics[activeEntityItem.id])}
                        onChange={() => toggleDiagnosticInReport(activeEntityItem.id)}
                        className="w-4 h-4 rounded border-slate-300 text-[#7C3AED] focus:ring-purple-500 cursor-pointer"
                      />
                      <span>Add to Executive Report</span>
                    </label>
                  </div>
                )}
              </div>
            );
          })()}

          {/* VISION TOGGLE */}
          <div className="flex items-center justify-center mb-8">
            <div className="bg-[#F4ECFD] dark:bg-slate-800/60 p-1 rounded-xl border border-[#E9DDFB] dark:border-white/10 flex items-center shadow-inner">
              <button type="button" onClick={() => setVisionMode('human')} className={`px-6 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${visionMode === 'human' ? 'bg-white dark:bg-slate-900 shadow text-[#7C3AED] dark:text-purple-300' : 'text-[#524C66] dark:text-slate-400 hover:text-[#141026] dark:hover:text-slate-200'}`}>Human Vision</button>
              <button type="button" onClick={() => setVisionMode('machine')} className={`px-6 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 cursor-pointer ${visionMode === 'machine' ? 'bg-white dark:bg-slate-900 shadow text-[#B55FA8] dark:text-fuchsia-300' : 'text-[#524C66] dark:text-slate-400 hover:text-[#141026] dark:hover:text-slate-200'}`}><Cpu className="w-4 h-4"/>Machine Vision</button>
            </div>
          </div>

          {visionMode === 'machine' && (
             <div className="rounded-2xl p-6 font-mono text-xs overflow-x-auto bg-slate-950 text-emerald-400 shadow-inner mb-8 border border-white/10">
               <div className="flex justify-between items-center mb-4 border-b border-green-500/30 pb-2">
                 <span className="font-bold uppercase tracking-widest text-green-500 flex items-center gap-2"><Cpu className="w-4 h-4"/> RAW LLM PAYLOAD VIEW</span>
               </div>
               <pre className="whitespace-pre-wrap break-words leading-relaxed">{result.meta?.live_signals ? JSON.stringify(result.meta.live_signals, null, 2) : (result.meta?.crawling_issues && result.meta.crawling_issues.length > 0) ? `// Machine Vision Scraper Blocked By Website Firewall\n// Details: ${JSON.stringify(result.meta.crawling_issues, null, 2)}\n//\n// The site rejected the automated crawler (HTTP 403 / Cloudflare).\n// AI engines will fall back to using their base training memory and simulated intelligence for this audit.` : "// Machine Vision payload is only available for freshly run audits. \n// Please click 'Trigger Audit' again to capture live signals for this domain."}</pre>
             </div>
          )}

          <div className={`grid lg:grid-cols-12 gap-8 min-w-0 ${visionMode === 'machine' ? 'hidden' : ''}`}>
          <div className="lg:col-span-6 min-w-0 glass-panel rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide">5-Trait GEO Evaluation</h3>
              <p className="text-slate-500 text-xs mt-1">Multi-engine aggregated trait score matrix</p>
            </div>
            
            <div className="h-80 w-full flex items-center justify-center py-4 text-slate-700 dark:text-slate-300">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                  <PolarGrid stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                  <PolarAngleAxis 
                    dataKey="subject" 
                    tick={{ fill: 'currentColor', fontSize: 10, fontWeight: 600 }} 
                    className="text-slate-700 dark:text-slate-300"
                  />
                  <PolarRadiusAxis 
                    angle={30} 
                    domain={[0, 100]} 
                    tick={{ fill: 'currentColor', fontSize: 9 }} 
                    className="text-slate-400 dark:text-slate-600"
                    stroke="currentColor"
                  />
                  <Radar 
                    name="Score" 
                    dataKey="score" 
                    stroke="var(--primary)" 
                    fill="var(--primary)" 
                    fillOpacity={0.3} 
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 bg-primary/5 rounded-xl border border-primary/10">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Overall GEO Score</span>
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{result.geo_overall_score}/100</span>
              </div>
              <button
                onClick={handleDownloadFullReport}
                disabled={downloadingPdf}
                title="Download Executive Brief (CMO PDF)"
                className="w-full bg-primary hover:bg-primary/95 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs py-2.5 rounded-xl shadow-md shadow-primary/15 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {downloadingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{downloadingPdf ? 'Generating Executive Brief...' : '1. Executive Brief (CMO PDF)'}</span>
              </button>
              <button
                onClick={handleDownloadTechnicalPackage}
                disabled={downloadingTech}
                className="w-full bg-slate-800 hover:bg-slate-700 dark:bg-white dark:hover:bg-slate-200 disabled:opacity-75 disabled:cursor-wait text-white dark:text-slate-900 font-bold text-xs py-2.5 rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {downloadingTech ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span>{downloadingTech ? 'Generating Technical Data...' : '2. Technical Data (Playbook PDF + Evidence + llms.txt)'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExportEvidenceTrail}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[11px] border border-slate-200 dark:border-white/10 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Evidence JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateLlmsTxt}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[11px] border border-slate-200 dark:border-white/10 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>llms.txt</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 min-w-0 glass-panel rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide">Google Ranking Audit</h3>
              <div className="flex items-center justify-between">
                <p className="text-slate-500 text-xs mt-1">10-parameter strength matrix • <span className="text-primary font-bold">Click any bar to view verified remedy</span></p>
                <div className="flex gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    AIO: {result.aio_readiness_score ?? (result.google_overall_score != null ? Math.round(result.google_overall_score * 0.94) : '—')}%
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                    InfoGain: {result.information_gain_score ?? (result.google_overall_score != null ? Math.round(result.google_overall_score * 0.91) : '—')}%
                  </span>
                </div>
              </div>
            </div>

            <div className="h-96 w-full py-3 text-slate-700 dark:text-slate-300">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barData.filter((p) => p.measured !== false && typeof p.score === 'number')}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                  onClick={(state) => {
                    if (state && state.activePayload && state.activePayload[0]?.payload) {
                      const p = state.activePayload[0].payload; setSelectedParamRemedy(p);
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                  <XAxis 
                    type="number" 
                    domain={[0, 10]} 
                    tick={{ fill: 'currentColor', fontSize: 10 }} 
                    className="text-slate-500 dark:text-slate-400"
                  />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    interval={0}
                    tick={{ fill: 'currentColor', fontSize: 10, fontWeight: 600 }} 
                    className="text-slate-700 dark:text-slate-300"
                    width={145} 
                  />
                  <Tooltip 
                    wrapperStyle={{ zIndex: 1000 }}
                    contentStyle={{ 
                      backgroundColor: theme === 'dark' ? '#1e293b' : '#ffffff', 
                      borderColor: theme === 'dark' ? '#384252' : '#e2e8f0',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
                      color: theme === 'dark' ? '#f8fafc' : '#0f172a'
                    }}
                    labelStyle={{ color: theme === 'dark' ? '#f8fafc' : '#0f172a', fontWeight: 'bold' }}
                    itemStyle={{ color: 'var(--primary)', fontWeight: 'bold' }}
                  />
                  <Bar 
                    dataKey="score" 
                    fill={activeBrand.primary_color || 'var(--primary)'} 
                    radius={[0, 4, 4, 0]} 
                    cursor="pointer"
                    onClick={(entry) => {
                      const target = entry?.payload || entry;
                      if (target && target.name) {
                        setSelectedParamRemedy(target);
                      }
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {barData.some((p) => p.id === 'core_web_vitals' && p.measured) ? (
              <p className="text-[11px] text-cyan-700 dark:text-cyan-300 -mt-1 mb-2">
                Core Web Vitals &amp; INP Responsiveness measured live via Google PageSpeed Insights ({result.meta?.live_signals?.psi_telemetry?.core_web_vitals?.source === 'crux_field' ? 'CrUX Field + Lighthouse' : 'Lighthouse Lab'}).
              </p>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1 mb-2">
                Note: Core Web Vitals &amp; INP Responsiveness is excluded from the chart and marked <strong>Not Tested</strong> below (requires CrUX / PageSpeed field telemetry).
              </p>
            )}

            <div className="flex items-center justify-between p-4 bg-slate-100 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Google Overall Strength</span>
              <span className="text-3xl font-extrabold text-primary">{result.google_overall_score}</span>
            </div>
          </div>

          <div className="lg:col-span-12 min-w-0 space-y-6">
            {/* Interactive Clicked Parameter Remedy Drawer */}
            {selectedParamRemedy && (
              <div className="glass-panel rounded-2xl p-6 border-2 border-primary/40 bg-primary/5 space-y-4 animate-fade-in text-left shadow-lg">
                <div className="flex justify-between items-start gap-4 border-b border-primary/20 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary text-white">
                        Selected Parameter Inspector
                      </span>
                      <span className="text-xs font-extrabold text-primary">
                        Verified Consensus Score: {selectedParamRemedy.score}/10
                      </span>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Added in Full Detail to Executive Report PDF
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                      {selectedParamRemedy.fullName || selectedParamRemedy.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedParamRemedy(null)}
                    className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-bold"
                  >
                    Close &times;
                  </button>
                </div>

                {selectedParamRemedy.verified_signals && (
                  <div className="p-2.5 px-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{selectedParamRemedy.verified_signals}</span>
                  </div>
                )}

                {selectedParamRemedy.engine_scores && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    {[
                      { label: 'Gemini', val: selectedParamRemedy.engine_scores.gemini },
                      { label: result?.meta?.engine_telemetry?.openai?.model ? `OpenAI (${result.meta.engine_telemetry.openai.model})` : 'OpenAI', val: selectedParamRemedy.engine_scores.openai },
                      { label: 'Anthropic Claude', val: selectedParamRemedy.engine_scores.claude },
                      { label: 'Signal Benchmark', val: selectedParamRemedy.engine_scores.copilot }
                    ].map((eng, i) => (
                      <div key={i} className="p-2.5 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 flex justify-between items-center">
                        <span className="text-slate-500 font-semibold">{eng.label}</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{eng.val != null ? `${eng.val}/10` : '—'}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 bg-white dark:bg-slate-900/90 rounded-xl border border-slate-200 dark:border-white/10 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Verified Live DOM Diagnosis</div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{selectedParamRemedy.explanation}</p>
                    </div>
                    {selectedParamRemedy.scoring_insight && (
                      <div className="pt-2.5 border-t border-slate-200/80 dark:border-white/10 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-primary flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>Score Meaning, Calculation &amp; Validity</span>
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            selectedParamRemedy.scoring_insight.trustTone === 'high'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                              : selectedParamRemedy.scoring_insight.trustTone === 'scoped'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                          }`}>
                            {selectedParamRemedy.scoring_insight.trustBadge}
                          </span>
                        </div>
                        <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          <p>
                            <strong className="text-slate-900 dark:text-white">What {selectedParamRemedy.score != null ? `${selectedParamRemedy.score}/10` : 'This Score'} Means: </strong>
                            {selectedParamRemedy.scoring_insight.meaning}
                          </p>
                          <p>
                            <strong className="text-slate-900 dark:text-white">How It Was Calculated: </strong>
                            {selectedParamRemedy.scoring_insight.calculation}
                          </p>
                          <p>
                            <strong className="text-emerald-700 dark:text-emerald-400">Verification &amp; Trustworthiness: </strong>
                            {selectedParamRemedy.scoring_insight.validity}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="p-3.5 bg-white dark:bg-slate-900/90 rounded-xl border border-primary/30 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-primary">Exact Step-by-Step Instructions: {selectedParamRemedy.remedy_title}</div>
                    <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed font-semibold">{selectedParamRemedy.recommendation}</p>
                    {Array.isArray(selectedParamRemedy.implementation_steps) && selectedParamRemedy.implementation_steps.length > 0 && (
                      <ul className="space-y-1.5 pt-1 text-xs text-slate-700 dark:text-slate-300">
                        {selectedParamRemedy.implementation_steps.map((step, sIdx) => (
                          <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {Array.isArray(selectedParamRemedy.reference_links) && selectedParamRemedy.reference_links.length > 0 && (
                      <div className="pt-2.5 mt-2 border-t border-slate-200 dark:border-white/10">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Official Standards & Verification Links</div>
                        <div className="flex flex-wrap gap-2">
                          {selectedParamRemedy.reference_links.map((refLink, rIdx) => (
                            <a
                              key={rIdx}
                              href={refLink.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-primary/10 dark:bg-slate-800 dark:hover:bg-primary/20 text-[11px] font-semibold text-primary border border-slate-200 dark:border-white/10 transition-colors"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>{refLink.label}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {(() => {
                  const builderKey = getCanonicalParamKey(selectedParamRemedy, 'param');
                  const selKey = `selected-param-${builderKey}`;
                  const activeSolution = resolveExistingSolution(selectedParamRemedy, selKey);
                  const isSolutionReady = isVerifiedSolutionReady(activeSolution);
                  const preparedSpec = aiBuilderSpecs[builderKey];
                  const isPreparingBuilder = preparingAiBuilderId === builderKey;
                  const isGeneratingCode = Boolean(generatingKeys[builderKey] || generatingKeys[selKey]);
                  const itemError = solutionErrors[builderKey];
                  const canExportNoFault = selectedParamRemedy.measured !== false && selectedParamRemedy.score !== null && selectedParamRemedy.score !== undefined;
                  const isBuilderEnabled = isSolutionReady && canExportNoFault && !isPreparingBuilder && !isGeneratingCode;

                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleReadyForAiWebBuilder(selectedParamRemedy, selKey)}
                          disabled={!isBuilderEnabled}
                          className={`text-xs font-extrabold px-4 py-2 rounded-xl transition-all flex items-center gap-1.5 ${
                            isBuilderEnabled
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 cursor-pointer'
                              : 'bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                          }`}
                          title={
                            !canExportNoFault
                              ? 'Not measured in live audit — No-Fault gate excludes unmeasured parameters from automated AI Web Builder export'
                              : (!isSolutionReady
                                  ? 'Click "Generate Code & Schema Fix" first to generate, validate, and verify the code before exporting'
                                  : 'Download the strict, validated No-Fault JSON instruction file containing your verified generated code')
                          }
                        >
                          {isPreparingBuilder ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Packaging for AI Web Builder...</span>
                            </>
                          ) : (
                            <>
                              <Cpu className="w-3.5 h-3.5" />
                              <span>Ready for your AI Web Builder</span>
                              <Download className="w-3.5 h-3.5 ml-0.5 opacity-90" />
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGenerateSolution({
                            id: selKey,
                            paramId: selectedParamRemedy.id,
                            action: `${selectedParamRemedy.fullName || selectedParamRemedy.name}: ${selectedParamRemedy.recommendation}`
                          }, selKey)}
                          disabled={isGeneratingCode || isPreparingBuilder}
                          className="bg-primary hover:bg-primary/95 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          {isGeneratingCode ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Generating &amp; Verifying Code...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>{isSolutionReady ? 'Regenerate Code & Schema Fix' : 'Generate Code & Schema Fix'}</span>
                            </>
                          )}
                        </button>
                      </div>

                      {itemError && (
                        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{itemError}</span>
                        </div>
                      )}

                      {isSolutionReady && !canExportNoFault && (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                          <Info className="w-4 h-4 shrink-0" />
                          <span>Code syntax is validated and ready for manual review; AI Web Builder automated export remains locked because this parameter was not measured live in this audit.</span>
                        </div>
                      )}

                      {preparedSpec && (
                        <div className="p-4 rounded-xl bg-emerald-500/10 dark:bg-emerald-950/30 border-2 border-emerald-500/35 space-y-2.5 animate-fade-in">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                No-Fault AI Web Builder File Ready
                              </span>
                              <span className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">
                                {preparedSpec.filename}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <button
                                type="button"
                                onClick={() => copyToClipboard(preparedSpec.jsonString, `copy-ai-builder-${builderKey}`)}
                                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>{copiedId === `copy-ai-builder-${builderKey}` ? 'Copied Full JSON Spec!' : 'Copy JSON for AI Agent Chat'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReadyForAiWebBuilder(selectedParamRemedy, selKey)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download .JSON Again</span>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            <strong>How to use with your AI Web Builder:</strong> Upload <code className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900 font-mono text-[11px]">{preparedSpec.filename}</code> directly into your AI coding agent or web builder (Cursor, Lovable, Bolt, Replit, Claude Code, Antigravity), or click <strong>Copy JSON for AI Agent Chat</strong> and paste it into your agent. Includes live DOM preconditions, both your validated deployable code and reference example code, all verified audit &amp; entity facts, and strict no-fault guardrails instructing your agent to prompt you to confirm or update any uncertain details before publishing.
                          </p>
                        </div>
                      )}

                      {isSolutionReady && (
                        <div className="p-4 bg-white dark:bg-slate-950 rounded-xl border border-primary/30 space-y-3 animate-fade-in">
                          <div className="flex justify-between items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {activeSolution.title}
                            </span>
                            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${activeSolution.is_template_draft ? 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25' : 'text-emerald-600 bg-emerald-500/10 border-emerald-500/20'}`}>
                              <ShieldCheck className="w-3 h-3" />
                              {activeSolution.is_template_draft ? 'Draft Template • Replace Placeholders With Your Verified Brand Metrics' : 'Syntax-Checked Code Fix • Review Before Deploying'}
                            </span>
                          </div>
                          {Array.isArray(activeSolution.verification_checks) && activeSolution.verification_checks.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {activeSolution.verification_checks.map((chk, cIdx) => (
                                <span key={cIdx} className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                  <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                                  <span>{chk}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          <pre className="bg-slate-900 p-3.5 rounded-lg text-xs text-emerald-400 font-mono overflow-x-auto whitespace-pre-wrap select-all max-h-72">
                            {activeSolution.code_content}
                          </pre>
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-1 text-xs">
                            <span className="text-slate-600 dark:text-slate-400 whitespace-pre-line">
                              <strong>Deployment Steps:</strong> {activeSolution.placement_instructions}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDownload(activeSolution.code_content, activeSolution.title || selectedParamRemedy.fullName || selectedParamRemedy.name, 'code')}
                                className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download Code</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => copyToClipboard(activeSolution.code_content, `selected-param-copy-${builderKey}`)}
                                className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>{copiedId === `selected-param-copy-${builderKey}` ? 'Copied!' : 'Copy Code'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-primary">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-primary" />
                GEO Optimization Strategy
              </h3>
              <p className="text-slate-700 dark:text-slate-300 text-sm mt-3 leading-relaxed">
                {result.overall_recommendations}
              </p>
            </div>

            {/* AI Visibility, Citability & Extractability Diagnostics (10-Parameter Breakdown Removed) */}
            <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-primary space-y-5">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-primary" />
                    AI Visibility, Citability &amp; Extractability Diagnostics
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {(() => {
                      const t = result.engine_telemetry || {};
                      const live = [
                        t.gemini?.status === 'live_api' ? 'Google Gemini' : null,
                        t.openai?.status === 'live_api' ? (t.openai?.model ? `OpenAI (${t.openai.model})` : 'OpenAI') : null,
                        t.claude?.status === 'live_api' ? 'Anthropic Claude' : null
                      ].filter(Boolean);
                      return live.length > 0
                        ? `Evaluated via model-memory probes (${live.join(', ')}) plus static HTML & schema signal analysis.`
                        : `Measured via static HTML & Schema Signal Benchmarking (external AI model APIs were unavailable for this audit).`;
                    })()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {(() => {
                    const t = result.engine_telemetry || {};
                    const liveCount = ['gemini', 'openai', 'claude'].filter(k => t[k]?.status === 'live_api').length;
                    return (
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${liveCount > 0 ? 'bg-primary/10 text-primary border-primary/20' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'}`}>
                        <ShieldCheck className="w-3.5 h-3.5" /> {liveCount > 0 ? `${liveCount} Model API(s) + Static HTML` : 'DOM Signal Benchmark'}
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* Diagnostic Gauges */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>Google AI Overview (AIO) &amp; LLM Extractability</span>
                    <span className="text-primary font-extrabold">{result.aio_readiness_score ?? (result.google_overall_score != null ? Math.round(result.google_overall_score * 0.94) : '—')}%</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-primary h-2 rounded-full transition-all duration-500" 
                      style={{ width: `${result.aio_readiness_score ?? (result.google_overall_score != null ? Math.round(result.google_overall_score * 0.94) : '—')}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Measures whether Gemini, ChatGPT, and Perplexity can lift direct 45-word definition blocks, comparison tables, or step sequences from your site into the #1 citation slot.
                  </p>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>Information Gain &amp; Citation Originality Index</span>
                    <span className="text-indigo-500 font-extrabold">{result.information_gain_score ?? (result.google_overall_score != null ? Math.round(result.google_overall_score * 0.91) : '—')}%</span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-indigo-500 h-2 rounded-full transition-all duration-500" 
                      style={{ width: `${result.information_gain_score ?? (result.google_overall_score != null ? Math.round(result.google_overall_score * 0.91) : '—')}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Measures whether your page contributes verifiable first-party data, primary research, or proprietary benchmarks that compel AI engines to cite your domain.
                  </p>
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                    <Layers className="w-5 h-5 text-primary" />
                    Multi-Engine Cross-Validation & Consensus Verification Log
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {(() => {
                      const t = result.engine_telemetry || {};
                      const liveCount = ['gemini', 'openai', 'claude'].filter(k => t[k]?.status === 'live_api').length;
                      return liveCount > 0
                        ? `Model-memory probes across ${liveCount} active AI model API(s) plus static HTML signal analysis (no live web search). Unavailable models are omitted from averages.`
                        : `Signal-grounded static HTML audit. All external AI API statuses are reported candidly below.`;
                    })()}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Run Telemetry Recorded
                </span>
              </div>

              {/* 4 Engine Audit Cards */}
              {(() => {
                const cv = result.cross_validation || {};
                const traits = result.geo_traits || {};
                const keys = ['technical_accessibility', 'content_snippability', 'semantic_relevance', 'topical_authority', 'brand_mentions'];
                const traitLabels = {
                  technical_accessibility: 'Technical Accessibility',
                  content_snippability: 'Content Snippability',
                  semantic_relevance: 'Semantic Relevance',
                  topical_authority: 'Topical Authority',
                  brand_mentions: 'Brand Mentions & Citations'
                };

                const telem = result.engine_telemetry || {};
                const extractReal = (engScores) => {
                  if (!engScores || typeof engScores !== 'object') return null;
                  const res = {};
                  let hasVal = false;
                  keys.forEach((k) => {
                    if (typeof engScores[k] === 'number' && !Number.isNaN(engScores[k])) {
                      res[k] = engScores[k];
                      hasVal = true;
                    } else {
                      res[k] = null;
                    }
                  });
                  return hasVal ? res : null;
                };

                const avgObj = (engScores) => {
                  if (!engScores) return null;
                  const vals = Object.values(engScores).filter((v) => typeof v === 'number');
                  return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
                };

                const gScores = extractReal(cv.gemini);
                const oScores = extractReal(cv.openai);
                const cScores = extractReal(cv.claude);
                const copScores = extractReal(cv.bing_copilot || cv.copilot);

                const engines = [
                  { name: 'Google Gemini', badge: telem.gemini?.model || 'Knowledge Graph & JSON-LD', status: telem.gemini?.status || (gScores ? 'live_api' : 'unavailable'), scores: gScores, color: 'text-blue-500' },
                  { name: 'OpenAI ChatGPT', badge: telem.openai?.model || 'Snippability & Synthesis', status: telem.openai?.status || (oScores ? 'live_api' : 'unavailable'), scores: oScores, color: 'text-emerald-500' },
                  { name: 'Anthropic Claude', badge: telem.claude?.model || 'Semantic Hierarchy & Depth', status: telem.claude?.status || (cScores ? 'live_api' : 'unavailable'), scores: cScores, color: 'text-amber-500' },
                  { name: 'Signal Benchmark', badge: telem.copilot?.model || 'dom-signal-benchmark', status: telem.copilot?.status || (copScores ? 'heuristic_benchmark' : 'unavailable'), scores: copScores, color: 'text-purple-500' }
                ];

                const engAvgs = [avgObj(gScores), avgObj(oScores), avgObj(cScores), avgObj(copScores)];
                const validEngAvgs = engAvgs.filter((v) => typeof v === 'number');
                const overallEngAvg = validEngAvgs.length > 0
                  ? (validEngAvgs.reduce((a, b) => a + b, 0) / validEngAvgs.length).toFixed(1)
                  : '—';
                const liveEngineCount = engines.filter((e) => e.status === 'live_api').length;
                const activeEngineCount = engines.filter((e) => e.scores !== null).length;

                return (
                  <div className="space-y-6">
                    <div className="grid md:grid-cols-4 gap-4 text-xs">
                      {engines.map((eng, eIdx) => {
                        const avgNum = avgObj(eng.scores);
                        const avg = avgNum !== null ? avgNum.toFixed(1) : '—';
                        const statusLabel = eng.status === 'live_api'
                          ? 'Model API (Model Memory)'
                          : eng.status === 'heuristic_benchmark'
                            ? 'DOM Benchmark'
                            : 'Unavailable';
                        const statusBadgeCls = eng.status === 'live_api'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : eng.status === 'heuristic_benchmark'
                            ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20'
                            : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-white/10';
                        return (
                          <div key={eIdx} className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5 space-y-2.5">
                            <div className="flex justify-between items-start border-b border-slate-200/60 dark:border-white/5 pb-2 gap-1.5">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{eng.name}</div>
                                <div className="text-[10px] text-slate-500 truncate">{eng.badge}</div>
                              </div>
                              <span className={`text-xs font-black ${eng.color} bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-white/5 shrink-0`}>
                                {avg === '—' ? '—' : `${avg}/10`}
                              </span>
                            </div>
                            <div>
                              <span className={`inline-block px-2 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider ${statusBadgeCls}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {keys.map(k => (
                                <div key={k} className="flex justify-between text-slate-600 dark:text-slate-400">
                                  <span className="truncate pr-2">{traitLabels[k]}</span>
                                  <span className="font-bold text-slate-900 dark:text-white shrink-0">
                                    {eng.scores && eng.scores[k] !== null ? `${eng.scores[k]}/10` : '—'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Mobile Consensus Trait Cards */}
                    <div className="block md:hidden space-y-2.5">
                      {keys.map((k) => {
                        const vals = [gScores?.[k], oScores?.[k], cScores?.[k], copScores?.[k]].filter((v) => typeof v === 'number');
                        const avgNum = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
                        const avg = avgNum !== null ? avgNum.toFixed(1) : '—';
                        const traitScore = typeof traits[k] === 'number' ? traits[k] : (avgNum !== null ? Math.round(avgNum * 10) : null);
                        return (
                          <div key={`m-${k}`} className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-xs text-slate-900 dark:text-slate-100">{traitLabels[k]}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono text-xs font-bold">{traitScore !== null ? `${traitScore}/100` : '—'}</span>
                                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">{vals.length}/4 Scored</span>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                              <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>Gemini</span><span className="font-mono">{gScores && gScores[k] !== null ? gScores[k] : '—'}</span></div>
                              <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>{result?.meta?.engine_telemetry?.openai?.model || 'OpenAI'}</span><span className="font-mono">{oScores && oScores[k] !== null ? oScores[k] : '—'}</span></div>
                              <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>Claude</span><span className="font-mono">{cScores && cScores[k] !== null ? cScores[k] : '—'}</span></div>
                              <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>Signal Bench</span><span className="font-mono">{copScores && copScores[k] !== null ? copScores[k] : '—'}</span></div>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                              <span>Active Engine Avg</span>
                              <span className="font-mono font-bold text-primary">{avg}/10</span>
                            </div>
                          </div>
                        );
                      })}
                      <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 flex items-center justify-between text-xs font-bold">
                        <span>Observed Engine Consensus ({liveEngineCount} Live / {activeEngineCount} Active)</span>
                        <span className="px-2.5 py-1 rounded bg-primary text-white font-mono">
                          {result.geo_overall_score != null ? `${result.geo_overall_score}/100` : '—'}
                        </span>
                      </div>
                    </div>

                    {/* Desktop Consensus Verification Matrix Table */}
                    <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-white/10">
                          <tr>
                            <th className="p-3">Core GEO Trait</th>
                            <th className="p-3 text-center">Gemini (/10)</th>
                            <th className="p-3 text-center">{result?.meta?.engine_telemetry?.openai?.model || 'OpenAI'} (/10)</th>
                            <th className="p-3 text-center">Claude (/10)</th>
                            <th className="p-3 text-center">Signal Bench (/10)</th>
                            <th className="p-3 text-center">Active Avg (/10)</th>
                            <th className="p-3 text-center">Trait Score (/100)</th>
                            <th className="p-3 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/5 bg-white dark:bg-slate-900/30">
                          {keys.map(k => {
                            const vals = [gScores?.[k], oScores?.[k], cScores?.[k], copScores?.[k]].filter((v) => typeof v === 'number');
                            const avgNum = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
                            const avg = avgNum !== null ? avgNum.toFixed(1) : '—';
                            const traitScore = typeof traits[k] === 'number' ? traits[k] : (avgNum !== null ? Math.round(avgNum * 10) : null);
                            return (
                              <tr key={k} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                <td className="p-3 font-semibold text-slate-900 dark:text-slate-200">
                                  {traitLabels[k]}
                                </td>
                                <td className="p-3 text-center font-mono text-slate-700 dark:text-slate-300">{gScores && gScores[k] !== null ? gScores[k] : '—'}</td>
                                <td className="p-3 text-center font-mono text-slate-700 dark:text-slate-300">{oScores && oScores[k] !== null ? oScores[k] : '—'}</td>
                                <td className="p-3 text-center font-mono text-slate-700 dark:text-slate-300">{cScores && cScores[k] !== null ? cScores[k] : '—'}</td>
                                <td className="p-3 text-center font-mono text-slate-700 dark:text-slate-300">{copScores && copScores[k] !== null ? copScores[k] : '—'}</td>
                                <td className="p-3 text-center font-mono font-bold text-primary">{avg}</td>
                                <td className="p-3 text-center font-bold text-slate-900 dark:text-white">
                                  <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono">{traitScore !== null ? `${traitScore}/100` : '—'}</span>
                                </td>
                                <td className="p-3 text-right">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                    <CheckCircle2 className="w-3 h-3" /> {vals.length}/4 Scored
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="bg-slate-50 dark:bg-slate-800/40 font-bold border-t border-slate-200 dark:border-white/10 text-slate-900 dark:text-white">
                          <tr>
                            <td className="p-3">Observed Engine Consensus</td>
                            {engAvgs.map((a, idx) => (
                              <td key={idx} className="p-3 text-center font-mono">
                                {a !== null ? a.toFixed(1) : '—'}
                              </td>
                            ))}
                            <td className="p-3 text-center font-mono text-primary">
                              {overallEngAvg}
                            </td>
                            <td className="p-3 text-center">
                              <span className="px-2.5 py-1 rounded bg-primary text-white text-xs font-mono font-bold">
                                {result.geo_overall_score != null ? `${result.geo_overall_score}/100` : '—'}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400">
                                <ShieldCheck className="w-3.5 h-3.5" /> {liveEngineCount} Live Model API (Parametric) / {activeEngineCount} Active
                              </span>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 px-3 py-2 border-t border-slate-200 dark:border-white/5 bg-slate-50/70 dark:bg-slate-900/40">
                        Score Stability: Multi-model scoring runs at temperature 0 for repeatability; minor ±2–4 pt run-to-run variance can still occur across live provider inference.
                      </p>
                    </div>

                    {/* 10 Google Strength Parameters Multi-Engine Verification Matrix */}
                    <div className="space-y-2 pt-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                          10 Google Strength Parameters • Multi-Engine Verification Matrix
                        </h4>
                        <span className="text-[11px] font-bold text-primary">
                          Google Overall Rating: {result.google_overall_score}/100
                        </span>
                      </div>
                      <div className="block md:hidden space-y-2.5">
                        {barData.map((param, pIdx) => {
                          const es = param.engine_scores || {};
                          const isNotTested = param.measured === false || param.score === null || param.score === undefined;
                          return (
                            <div
                              key={`m-param-${param.id || pIdx}`}
                              onClick={() => { setSelectedParamRemedy(param); }}
                              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 p-3 space-y-2 cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 leading-snug">
                                  {pIdx + 1}. {param.fullName || param.name}
                                </span>
                                <span className={`shrink-0 px-2 py-0.5 rounded font-mono text-xs font-bold ${isNotTested ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400' : 'bg-primary/10 text-primary'}`}>
                                  {isNotTested ? 'Not Tested' : `${param.score}/10`}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                                <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>Gemini</span><span className="font-mono">{es.gemini != null ? es.gemini : '—'}</span></div>
                                <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>{result?.meta?.engine_telemetry?.openai?.model || 'OpenAI'}</span><span className="font-mono">{es.openai != null ? es.openai : '—'}</span></div>
                                <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>Claude</span><span className="font-mono">{es.claude != null ? es.claude : '—'}</span></div>
                                <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-800/50 px-2 py-1"><span>Signal Bench</span><span className="font-mono">{es.copilot != null ? es.copilot : '—'}</span></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-white/10">
                            <tr>
                              <th className="p-3">Google Strength Parameter</th>
                              <th className="p-3 text-center">Gemini (/10)</th>
                              <th className="p-3 text-center">{result?.meta?.engine_telemetry?.openai?.model || 'OpenAI'} (/10)</th>
                              <th className="p-3 text-center">Claude (/10)</th>
                              <th className="p-3 text-center">Signal Bench (/10)</th>
                              <th className="p-3 text-center">Verified Score (/10)</th>
                              <th className="p-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-white/5 bg-white dark:bg-slate-900/30">
                            {barData.map((param, pIdx) => {
                              const es = param.engine_scores || {};
                              const isNotTested = param.measured === false || param.score === null || param.score === undefined;
                              return (
                                <tr
                                  key={param.id || pIdx}
                                  onClick={() => { setSelectedParamRemedy(param); }}
                                  className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                                >
                                  <td className="p-2.5 px-3 font-semibold text-slate-900 dark:text-slate-200">
                                    {pIdx + 1}. {param.fullName || param.name}
                                  </td>
                                  <td className="p-2.5 text-center font-mono text-slate-700 dark:text-slate-300">{es.gemini != null ? es.gemini : '—'}</td>
                                  <td className="p-2.5 text-center font-mono text-slate-700 dark:text-slate-300">{es.openai != null ? es.openai : '—'}</td>
                                  <td className="p-2.5 text-center font-mono text-slate-700 dark:text-slate-300">{es.claude != null ? es.claude : '—'}</td>
                                  <td className="p-2.5 text-center font-mono text-slate-700 dark:text-slate-300">{es.copilot != null ? es.copilot : '—'}</td>
                                  <td className="p-2.5 text-center font-mono font-bold text-primary">
                                    {isNotTested ? <span className="text-slate-400 dark:text-slate-500">N/A</span> : `${param.score}/10`}
                                  </td>
                                  <td className="p-2.5 px-3 text-right">
                                    {isNotTested ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                        Not Tested
                                      </span>
                                    ) : (
                                      <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${param.score >= 8 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                        <CheckCircle2 className="w-3 h-3" /> {param.score >= 8 ? 'Optimal' : 'Verified'}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Section 2: Top Action Items & Prescribed Remedies */}
            <div className="glass-panel rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-primary" />
                    Top Action Items &amp; Prescribed Remedies
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Every recommendation below is verified against your live HTML DOM signals and includes simple 1-2-3 implementation instructions, official reference links, and copy-pasteable examples. Any suggestion you expand in full detail is automatically added to your downloaded Executive Report.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <ShieldCheck className="w-3.5 h-3.5" /> Live DOM Validated
                  </span>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                    {actionItems.length} {actionItems.length === 1 ? 'Verified Remedy' : 'Verified Remedies'}
                  </span>
                </div>
              </div>

              <div className="space-y-5">
                {actionItems.map((item, idx) => {
                  const builderKey = getCanonicalParamKey(item, idx);
                  const solution = resolveExistingSolution(item, idx);
                  const isSolutionReady = isVerifiedSolutionReady(solution);
                  const isGenerating = Boolean(generatingKeys[builderKey] || generatingKeys[item.id] || generatingKeys[idx]);
                  const isPreparingBuilder = preparingAiBuilderId === builderKey;
                  const canExportItem = item.measured !== false && item.score !== null && item.score !== undefined;
                  const isBuilderEnabled = isSolutionReady && canExportItem && !isPreparingBuilder && !isGenerating;
                  const itemError = solutionErrors[builderKey];
                  const isFullDetailSelected = Boolean(expandedFullDetails[item.id] || expandedFullDetails[idx] || isSolutionReady);

                  return (
                    <div
                      key={item.id || idx}
                      className={"p-5 bg-white dark:bg-slate-900/80 rounded-2xl border space-y-4 shadow-sm transition-all text-left " + (isFullDetailSelected ? "border-primary/50 ring-1 ring-primary/20" : "border-slate-200 dark:border-white/10 hover:border-primary/30")}
                    >
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 dark:border-white/5 pb-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={"text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border " + (item.isAioRemedy ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" : "bg-primary/10 text-primary border-primary/20")}>
                            {item.category}
                          </span>
                          {item.score !== null && item.score !== undefined && (
                            <span className={"text-[10px] font-extrabold px-2 py-0.5 rounded-full border " + (item.score >= 8 ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : item.score >= 6 ? "bg-amber-500/10 text-amber-600 border-amber-500/20" : "bg-rose-500/10 text-rose-600 border-rose-500/20")}>
                              Verified Score: {item.score}/10
                            </span>
                          )}
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                            {item.parameterName}
                          </span>
                          {isFullDetailSelected && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" /> Included in Executive Report
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleFullDetailSelection(item, idx)}
                            className={"text-xs font-bold flex items-center gap-1.5 rounded-lg px-3 py-1.5 border transition-all " + (isFullDetailSelected ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20" : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-primary/40")}
                          >
                            <CheckCircle2 className={"w-3.5 h-3.5 " + (isFullDetailSelected ? "text-emerald-500" : "text-slate-400")} />
                            <span>{isFullDetailSelected ? 'Full Detail Selected (In Exec Report)' : 'See Full Detail & Add to Exec Report'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleReadyForAiWebBuilder(item, item.id || idx)}
                            disabled={!isBuilderEnabled}
                            className={`text-xs font-extrabold flex items-center gap-1.5 shrink-0 rounded-lg px-3 py-1.5 transition-all ${
                              isBuilderEnabled
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm cursor-pointer'
                                : 'bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-white/5 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-60'
                            }`}
                            title={
                              !canExportItem
                                ? 'Not measured in live audit — No-Fault gate excludes unmeasured parameters'
                                : (!isSolutionReady
                                    ? 'Click "Generate Code & Schema Fix" first to validate and verify code before exporting'
                                    : 'Download strict No-Fault JSON instruction file containing your verified generated code')
                            }
                          >
                            {isPreparingBuilder ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Packaging AI Web Builder File...</span>
                              </>
                            ) : (
                              <>
                                <Cpu className="w-3.5 h-3.5" />
                                <span>Ready for your AI Web Builder</span>
                                <Download className="w-3.5 h-3.5 opacity-90" />
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleGenerateSolution(item, idx)}
                            disabled={isGenerating || isPreparingBuilder}
                            className="text-xs bg-primary hover:bg-primary/95 text-white font-bold flex items-center gap-1.5 shrink-0 rounded-lg px-3 py-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm cursor-pointer"
                          >
                            {isGenerating ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Generating &amp; Verifying Code...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>{isSolutionReady ? 'Regenerate Code & Schema Fix' : 'Generate Code & Schema Fix'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {itemError && (
                        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{itemError}</span>
                        </div>
                      )}

                      {aiBuilderSpecs[builderKey] && (
                        <div className="p-3.5 rounded-xl bg-emerald-500/10 dark:bg-emerald-950/30 border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-fade-in">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                                <ShieldCheck className="w-3 h-3" />
                                No-Fault AI Web Builder JSON Ready
                              </span>
                              <span className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">
                                {aiBuilderSpecs[builderKey].filename}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              Upload this downloaded JSON file into your AI web builder agent, or copy the JSON payload directly into your agent chat. Includes verified deployable &amp; example code, live audit facts, and a prompt-user-if-in-doubt guardrail.
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => copyToClipboard(aiBuilderSpecs[builderKey].jsonString, `copy-item-ai-builder-${item.id || idx}`)}
                              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{copiedId === `copy-item-ai-builder-${item.id || idx}` ? 'Copied JSON!' : 'Copy JSON for Agent'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <h4 className="text-sm md:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                          {idx + 1}. {item.title}
                        </h4>
                        {item.verified_signals && (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span>{item.verified_signals}</span>
                          </div>
                        )}
                      </div>

                      {/* 2-Column Verified Diagnosis & Step-by-Step Instructions */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-white/5 space-y-2.5 flex flex-col justify-between">
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                              <HelpCircle className="w-3.5 h-3.5 text-primary" />
                              <span>Why This Needs Fixing (Verified Diagnosis)</span>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
                              {item.explanation}
                            </p>
                            {item.scoring_insight && (
                              <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary flex items-center gap-1">
                                    <ShieldCheck className="w-3 h-3 text-primary shrink-0" />
                                    <span>Score Calculation &amp; Validity</span>
                                  </span>
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                    item.scoring_insight.trustTone === 'high'
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                                  }`}>
                                    {item.scoring_insight.trustBadge}
                                  </span>
                                </div>
                                <p><strong className="text-slate-900 dark:text-white">What {item.score != null ? `${item.score}/10` : 'Score'} Means: </strong>{item.scoring_insight.meaning}</p>
                                <p><strong className="text-slate-900 dark:text-white">How Calculated: </strong>{item.scoring_insight.calculation}</p>
                                <p><strong className="text-emerald-700 dark:text-emerald-400">Verification &amp; Trust: </strong>{item.scoring_insight.validity}</p>
                              </div>
                            )}
                          </div>

                          {Array.isArray(item.reference_links) && item.reference_links.length > 0 && (
                            <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                Official Standards &amp; Documentation Links:
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {item.reference_links.map((ref, rIdx) => (
                                  <a
                                    key={rIdx}
                                    href={ref.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline bg-primary/5 hover:bg-primary/10 px-2.5 py-1 rounded-lg border border-primary/20 transition-colors"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                    <span>{ref.label}</span>
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="p-4 bg-primary/5 dark:bg-primary/10 rounded-xl border border-primary/20 space-y-2.5">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold text-primary uppercase tracking-wider">
                            <Sparkles className="w-3.5 h-3.5 text-primary" />
                            <span>Prescribed Remedy &amp; Exact Step-by-Step Instructions</span>
                          </div>
                          <p className="text-xs text-slate-900 dark:text-white leading-relaxed font-bold">
                            {item.recommendation}
                          </p>
                          {Array.isArray(item.implementation_steps) && item.implementation_steps.length > 0 && (
                            <ul className="space-y-1.5 pt-1 text-xs text-slate-700 dark:text-slate-200">
                              {item.implementation_steps.map((step, sIdx) => (
                                <li key={sIdx} className="flex items-start gap-2 leading-relaxed">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                  <span>{step}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>

                      {/* Full Detail & Validated Generated Solution Accordion */}
                      {(isFullDetailSelected || isSolutionReady) && (
                        <div className="p-5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-primary/30 space-y-5 animate-fade-in text-left">
                          <div className="flex justify-between items-start border-b border-slate-200 dark:border-white/5 pb-3 gap-2">
                            <div>
                              <span className="font-extrabold text-sm md:text-base text-slate-800 dark:text-slate-200">
                                {solution?.title || item.title}
                              </span>
                              <div className="flex items-center gap-2 mt-1 flex-wrap">
                                {isSolutionReady ? (
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 border ${solution.is_template_draft ? 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25' : 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20'}`}>
                                    <ShieldCheck className="w-3 h-3" />
                                    {solution.is_template_draft ? 'Draft Template • Replace Placeholders With Your Verified Brand Metrics' : 'Syntax-Checked Code Fix • Review Before Deploying'}
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                                    <Info className="w-3 h-3" />
                                    Code Fix Pending Generation
                                  </span>
                                )}
                                <span className="text-[10px] font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full">
                                  Queued for Full-Detail Executive Report PDF
                                </span>
                              </div>
                            </div>
                            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 bg-slate-200/50 dark:bg-slate-800 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700/50 shrink-0">
                              {solution?.solution_type || 'code'}
                            </span>
                          </div>

                          <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-white/5 space-y-2 shadow-sm">
                            <div className="flex items-center gap-1.5 text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">
                              <HelpCircle className="w-4 h-4 text-primary" />
                              <span>Strategy Explanation &amp; Technical Context</span>
                            </div>
                            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium whitespace-pre-wrap break-words">
                              {solution?.description || item.explanation}
                            </p>
                          </div>

                          {!isSolutionReady && (
                            <div className="p-4 rounded-xl bg-slate-200/60 dark:bg-slate-900/70 border border-slate-300 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                              <Sparkles className="w-4 h-4 text-primary shrink-0" />
                              <span>Click <strong>Generate Code &amp; Schema Fix</strong> above to generate, validate, and verify the code fix and enable <strong>Ready for your AI Web Builder</strong>.</span>
                            </div>
                          )}

                          {isSolutionReady && Array.isArray(solution.verification_checks) && solution.verification_checks.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {solution.verification_checks.map((chk, cIdx) => (
                                <span key={cIdx} className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                  <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                                  <span>{chk}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          {isSolutionReady && (!solution.solution_type || solution.solution_type === "code") && (
                            <div className="space-y-2">
                              <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">{solution.is_template_draft ? 'Draft Code Template (Replace Placeholders Before Deploying)' : 'Syntax-Checked Code Snippet (Review Before Deploying)'}</span>
                                <button
                                  onClick={() => handleDownload(solution.code_content, solution.title || item.title, "code")}
                                  className="text-[10px] md:text-xs text-primary hover:underline font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download Code</span>
                                </button>
                              </div>
                              <div className="relative group">
                                <pre className="bg-slate-950 p-4 rounded-lg border border-white/5 text-xs md:text-sm text-emerald-400 font-mono overflow-x-auto whitespace-pre-wrap break-all select-all max-h-80 leading-relaxed">
                                  {solution.code_content}
                                </pre>
                                <button
                                  onClick={() => copyToClipboard(solution.code_content, item.id || idx)}
                                  className="absolute top-2 right-2 bg-slate-800 hover:bg-slate-700 border border-white/5 text-slate-300 hover:text-white px-2.5 py-1 rounded text-xs flex items-center gap-1 transition-all shadow cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{copiedId === (item.id || idx) ? "Copied!" : "Copy Code"}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {isSolutionReady && solution?.solution_type === "markdown" && (
                            <div className="space-y-2">
                              <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Generated Report Draft</span>
                                <button
                                  onClick={() => handleDownload(solution.code_content, solution.title, "markdown")}
                                  className="text-[10px] md:text-xs text-primary hover:underline font-bold flex items-center gap-1"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download Document</span>
                                </button>
                              </div>
                              <div className="relative group">
                                <pre className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-white/5 text-sm md:text-base text-slate-700 dark:text-slate-300 overflow-x-auto whitespace-pre-wrap break-words select-all max-h-96 leading-relaxed font-sans">
                                  {solution.code_content}
                                </pre>
                                <button
                                  onClick={() => copyToClipboard(solution.code_content, item.id || idx)}
                                  className="absolute top-2 right-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-white/5 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white px-2.5 py-1 rounded text-xs flex items-center gap-1 transition-all shadow"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{copiedId === (item.id || idx) ? "Copied!" : "Copy Document"}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {isSolutionReady && solution?.solution_type === "steps" && (
                            <div className="space-y-2">
                              <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] md:text-xs font-bold text-slate-500 uppercase tracking-wider">Actionable Instructions</span>
                                <button
                                  onClick={() => handleDownload(solution.code_content, solution.title, "steps")}
                                  className="text-[10px] md:text-xs text-primary hover:underline font-bold flex items-center gap-1"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download TXT</span>
                                </button>
                              </div>
                              <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-white/5 text-sm md:text-base text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
                                {solution.code_content}
                              </div>
                            </div>
                          )}

                          <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/20 rounded-xl border border-emerald-500/20 space-y-2 shadow-sm">
                            <div className="flex items-center gap-1.5 text-[10px] md:text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                              <ShieldCheck className="w-4 h-4 text-emerald-500" />
                              <span>How to Deploy (Simple Step-by-Step Instructions)</span>
                            </div>
                            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed font-medium whitespace-pre-wrap break-words">
                              {solution?.placement_instructions || (item.implementation_steps || []).join('\n')}
                            </p>
                          </div>

                          {(item.action.toLowerCase().includes("q&a") || item.action.toLowerCase().includes("faq") || item.action.toLowerCase().includes("question") || (solution?.title || '').toLowerCase().includes("faq") || (solution?.title || '').toLowerCase().includes("q&a")) && (
                            <div className="p-4 bg-primary/5 rounded-xl border border-primary/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs">
                              <span className="text-slate-600 dark:text-slate-400 font-medium">
                                Ready to generate verified Q&amp;A pairs for this website?
                              </span>
                              <Link
                                to="/qa"
                                className="text-primary hover:underline font-bold flex items-center gap-1 shrink-0 bg-primary/10 px-3 py-1.5 rounded-lg border border-primary/20"
                              >
                                <span>Go to Q&amp;A Workspace</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Link>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Dedicated Internal Architecture & Link Equity Verified Audit & Implementation Guide */}
            {internalArchData && (() => {
              const signals = result?.meta?.live_signals || {};
              const schemas = Array.isArray(signals.schemas) ? signals.schemas : [];
              const landmarks = signals.landmarks || {};
              const aio = signals.aio_signals || {};
              const hasBreadcrumb = schemas.some(s => s.toLowerCase().includes('breadcrumb')) || !!aio.has_breadcrumb_schema;
              const intLinks = Number(aio.internal_links) || 0;
              const descAnchors = Number(aio.descriptive_anchor_count) || 0;
              const genAnchors = Number(aio.generic_anchor_count) || 0;
              const isSpa = !!aio.is_spa;
              const cleanHost = extractCleanDomain(url || result?.meta?.canonical_url || 'website.com');
              const rawCanonical = result?.meta?.canonical_url || (url && url.startsWith('http') ? url : `https://${cleanHost}`);
              const baseOrigin = String(rawCanonical).replace(/\/+$/, '');
              const hLower = cleanHost.toLowerCase().replace(/^www\./, '');
              const isEnomai = hLower.includes('enomai');
              const brand = isEnomai ? 'Enomai AIO' : (result?.company_name || result?.meta?.company_name || activeBrand?.name || cleanHost);

              const cleanPillarSamples = cleanInternalLinkSamples(aio.internal_link_samples);
              const pillarExamples = cleanPillarSamples.length >= 2
                ? cleanPillarSamples.slice(0, 4).map((s, idx) => ({
                    bad: idx === 0 ? '<a href="/features">Click here</a>' : idx === 1 ? '<a href="/pricing">Learn more</a>' : '<a href="/about">Read more</a>',
                    goodHref: s.href,
                    goodText: s.text && !s.is_generic ? s.text : `${brand} — ${s.href.split('/').filter(Boolean).pop() || 'Core Overview'}`
                  }))
                : (isEnomai
                    ? [
                        { bad: '<a href="/journey">Click here</a>', goodHref: `${baseOrigin}/journey`, goodText: 'Multi-Model AI Visibility & GEO Journey Audit' },
                        { bad: '<a href="/qa">Learn more</a>', goodHref: `${baseOrigin}/qa`, goodText: 'Verified AI Citation Q&A & FAQ Schema Generator' },
                        { bad: '<a href="/competitive">Read more</a>', goodHref: `${baseOrigin}/competitive`, goodText: 'AI Share of Voice & Competitive Citation Tracker' },
                        { bad: '<a href="/help">Help</a>', goodHref: `${baseOrigin}/help`, goodText: 'GEO Implementation Guide & Documentation Center' }
                      ]
                    : [
                        { bad: '<a href="/services">Click here</a>', goodHref: `${baseOrigin}/#services`, goodText: `${brand} Products, Services & Capabilities` },
                        { bad: '<a href="/about">Learn more</a>', goodHref: `${baseOrigin}/#about`, goodText: `About ${brand} — Official Company Profile & Credentials` },
                        { bad: '<a href="/faq">Read more</a>', goodHref: `${baseOrigin}/#faq`, goodText: `${brand} Customer Support & Frequently Asked Questions` }
                      ]);

              const navHtmlSnippet = `<!-- Paste inside your site header/footer or inside <div id="root"> fallback HTML -->
<nav aria-label="${brand} Primary AI Crawler Navigation">
  <ul>
    <li><a href="${baseOrigin}/">${brand} — Official Homepage &amp; Primary Hub</a></li>
${pillarExamples.map(p => `    <li><a href="${p.goodHref}">${p.goodText}</a></li>`).join('\n')}
  </ul>
</nav>`;

              const breadcrumbJsonLdSnippet = `<!-- Paste inside the <head> section of ${baseOrigin} -->
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    {
      "@type": "ListItem",
      "position": 1,
      "name": "${brand} Home",
      "item": "${baseOrigin}/"
    },
${pillarExamples.slice(0, 3).map((p, i) => `    {
      "@type": "ListItem",
      "position": ${i + 2},
      "name": "${p.goodText.replace(/"/g, '')}",
      "item": "${p.goodHref}"
    }`).join(',\n')}
  ]
}
</script>`;

              return (
                <div className="glass-panel rounded-2xl p-6 border-l-4 border-l-indigo-500 space-y-6">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
                        <Network className="w-5 h-5 text-indigo-500" />
                        Internal Architecture &amp; Link Equity
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Verified live DOM audit of crawlable internal links, anchor text quality, semantic navigation landmarks, and BreadcrumbList hierarchy for AI citation flow.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified Live DOM
                      </span>
                      {('score' in internalArchData && internalArchData.score) && (
                        <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          Score: {internalArchData.score}/10
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 4 Verified DOM Signal Tiles */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Crawlable Internal Links</span>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {intLinks > 0 ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />}
                        <span>{intLinks} Static &lt;a&gt; Links</span>
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {intLinks === 0 && isSpa ? 'SPA JS-Rendered Links Only' : 'In Initial Server HTML'}
                      </span>
                    </div>

                    <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Anchor Text Quality</span>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {descAnchors > 0 && genAnchors === 0 ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Info className="w-4 h-4 text-indigo-500 shrink-0" />}
                        <span>{descAnchors} Descriptive</span>
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {genAnchors} Generic / Empty Anchors
                      </span>
                    </div>

                    <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Semantic &lt;nav&gt; Landmark</span>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {landmarks.nav ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />}
                        <span>{landmarks.nav ? 'Detected' : 'Missing in HTML'}</span>
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        AI Crawler Menu Discovery
                      </span>
                    </div>

                    <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">BreadcrumbList Schema</span>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {hasBreadcrumb ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />}
                        <span>{hasBreadcrumb ? 'Detected' : 'Missing in <head>'}</span>
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        Hierarchy &amp; Link Equity Graph
                      </span>
                    </div>
                  </div>

                  {/* Verified Diagnosis & Simple 3-Step Implementation Guide */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Verified Diagnosis for {cleanHost}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {internalArchData.explanation}
                      </p>
                      {internalArchData.scoring_insight && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Score Meaning, Calculation &amp; Validity</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              internalArchData.scoring_insight.trustTone === 'high'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                            }`}>
                              {internalArchData.scoring_insight.trustBadge}
                            </span>
                          </div>
                          <p><strong className="text-slate-900 dark:text-white">What {internalArchData.score != null ? `${internalArchData.score}/10` : 'Score'} Means: </strong>{internalArchData.scoring_insight.meaning}</p>
                          <p><strong className="text-slate-900 dark:text-white">How Calculated: </strong>{internalArchData.scoring_insight.calculation}</p>
                          <p><strong className="text-emerald-700 dark:text-emerald-400">Verification &amp; Trust: </strong>{internalArchData.scoring_insight.validity}</p>
                        </div>
                      )}
                    </div>

                    <div className="p-4 bg-indigo-500/5 dark:bg-indigo-500/10 rounded-xl border border-indigo-500/20 space-y-2.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Simple 3-Step Implementation Instructions</span>
                      </div>
                      <ul className="space-y-2 text-xs text-slate-800 dark:text-slate-200">
                        {(internalArchData.implementation_steps || []).map((step, sIdx) => (
                          <li key={sIdx} className="flex items-start gap-2 leading-relaxed font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Example 1: Visual Bad vs. Good Anchor Text Table */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Example 1: How to Write Entity-Rich Internal Anchor Text for {brand}
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-white/10">
                          <tr>
                            <th className="p-3">❌ Generic Anchor Text (Avoid — Zero AI Context)</th>
                            <th className="p-3">✅ Entity-Rich Anchor Text (Implement — High AI Citability)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/5 bg-white dark:bg-slate-900/40 font-mono text-[11px]">
                          {pillarExamples.map((ex, i) => (
                            <tr key={i}>
                              <td className="p-2.5 px-3 text-rose-600 dark:text-rose-400">{ex.bad}</td>
                              <td className="p-2.5 px-3 text-emerald-600 dark:text-emerald-400">
                                {IndexLinkSnippet(ex.goodHref, ex.goodText)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Examples 2 & 3: Copy-Pasteable HTML <nav> and BreadcrumbList JSON-LD */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
                    <div className="min-w-0 p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
                      <div className="flex justify-between items-center border-b border-white/10 pb-2 gap-2">
                        <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                          Example 2: Crawlable Hub-and-Spoke &lt;nav&gt; HTML
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(navHtmlSnippet, 'copy-internal-nav')}
                          className="bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 hover:text-white px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shrink-0"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedId === 'copy-internal-nav' ? 'Copied HTML!' : 'Copy <nav> HTML'}</span>
                        </button>
                      </div>
                      <pre className="text-xs text-slate-200 font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-56 select-all">
                        {navHtmlSnippet}
                      </pre>
                    </div>

                    <div className="min-w-0 p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
                      <div className="flex justify-between items-center border-b border-white/10 pb-2 gap-2">
                        <span className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider">
                          Example 3: BreadcrumbList JSON-LD Schema (&lt;head&gt;)
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(breadcrumbJsonLdSnippet, 'copy-internal-breadcrumb')}
                          className="bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 hover:text-white px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shrink-0"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedId === 'copy-internal-breadcrumb' ? 'Copied Schema!' : 'Copy JSON-LD'}</span>
                        </button>
                      </div>
                      <pre className="text-xs text-slate-200 font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-56 select-all">
                        {breadcrumbJsonLdSnippet}
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })()}


          </div>
        </div>
        </>
      )}

    </div>
  );
}