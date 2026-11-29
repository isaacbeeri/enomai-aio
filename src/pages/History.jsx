import { useState, useEffect } from 'react';
import { 
  History, 
  Calendar, 
  BrainCircuit, 
  Compass, 
  Layers, 
  AlertCircle, 
  CheckCircle2, 
  ShieldAlert, 
  Download, 
  Loader2, 
  XCircle 
} from 'lucide-react';
import { 
  Radar, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  ResponsiveContainer 
} from 'recharts';
import { useAuth } from '../App';
import CompanyLogo, { extractCleanDomain } from '../components/CompanyLogo';
import { generateBrandSafetyPdf } from '../utils/brandSafetyPdf';
import { generateGeoJourneyPdf } from '../utils/geoJourneyPdf';
import { downloadEvidenceTrailJson, downloadLlmsTxt } from '../utils/downloadHelper';
import { generateQaCompliancePdf } from '../utils/qaCompliancePdf';

export default function HistoryPage() {
  const { user } = useAuth();
  const [history, setHistory] = useState([]);
  const [selectedAudit, setSelectedAudit] = useState(null);
  const [sortBy, setSortBy] = useState('time'); // 'time', 'type', 'brand'
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    const token = localStorage.getItem('geo_token');
    setLoading(true);
    setError('');
    try {
      const hRes = await fetch('/api/journey/history', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!hRes.ok) {
        const errData = await hRes.json().catch(() => ({}));
        throw new Error(errData.error || `Failed to load audit history (HTTP ${hRes.status})`);
      }
      const data = await hRes.json();
      setHistory(Array.isArray(data) ? data : []);
      if (Array.isArray(data) && data.length > 0) {
        setSelectedAudit(data[0]);
      }
    } catch (err) {
      console.error('Failed to fetch history:', err.message);
      setError(err.message || 'Unable to load audit history.');
    } finally {
      setLoading(false);
    }
  };

  const hasJourneyData = (audit) => {
    if (!audit) return false;
    const score = Number(audit.geo_overall_score);
    const hasValidScore = !isNaN(score) && score > 0;
    const traits = audit.geo_traits;
    const hasTraits = traits && typeof traits === 'object' && Object.values(traits).some(v => Number(v) > 0);
    return Boolean(hasValidScore || hasTraits);
  };

  const hasBrandSafetyData = (audit) => {
    if (!audit) return false;
    return Array.isArray(audit.results) && audit.results.length > 0;
  };

  const hasQaData = (audit) => {
    if (!audit) return false;
    return Boolean(audit.question && audit.answer);
  };

  const handleDownloadHistoryBrandSafetyPdf = async (audit) => {
    if (!hasBrandSafetyData(audit)) {
      alert('No probe evaluation data available for this report.');
      return;
    }
    setDownloadingPdf(true);
    try {
      await generateBrandSafetyPdf({
        url: audit.website_url,
        companyName: audit.company_name,
        results: audit.results,
        user,
        analysisDate: audit.analysis_date
      });
    } catch (err) {
      console.error('Failed to download Brand Safety PDF:', err);
      alert('Error downloading PDF: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadHistoryJourneyPdf = async (audit) => {
    const isBlockedAudit = Boolean(audit?.crawl_blocked || audit?.crawl_status === 'blocked');
    const isInsufficientAudit = Boolean(audit?.crawl_insufficient || audit?.crawl_status === 'insufficient_data');
    if (!hasJourneyData(audit) && !isBlockedAudit && !isInsufficientAudit) {
      alert('No audit scorecard data available for this report.');
      return;
    }
    setDownloadingPdf(true);
    try {
      await generateGeoJourneyPdf({
        result: normalizeAudit(audit),
        url: audit.website_url,
        user
      });
    } catch (err) {
      console.error('Failed to download GEO Journey PDF:', err);
      alert('Error downloading PDF: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadHistoryQaPdf = async (audit) => {
    if (!hasQaData(audit)) {
      alert('No Q&A data available for this report.');
      return;
    }
    setDownloadingPdf(true);
    try {
      await generateQaCompliancePdf({
        url: audit.website_url,
        companyName: extractCleanDomain(audit.website_url),
        brandLogoUrl: audit.logo_url || '',
        qas: [audit],
        user,
        brandColor: '#7c3aed'
      });
    } catch (err) {
      console.error('Failed to download Q&A PDF:', err);
      alert('Error downloading PDF: ' + err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const getSortedHistory = () => {
    const cloned = [...history];
    if (sortBy === 'time') {
      return cloned.sort((a, b) => new Date(b.analysis_date).getTime() - new Date(a.analysis_date).getTime());
    }
    if (sortBy === 'brand') {
      return cloned.sort((a, b) => (a.website_url || '').localeCompare(b.website_url || ''));
    }
    if (sortBy === 'type') {
      return cloned.sort((a, b) => (a.type || '').localeCompare(b.type || ''));
    }
    return cloned;
  };

  const normalizeAudit = (audit) => {
    if (!audit || audit.type !== 'journey') return audit;
    
    // Check if it is an older record (where overall score was stored > 100)
    const isOld = audit.geo_overall_score > 100;
    
    if (isOld) {
      const normalizedTraits = {};
      for (const [k, v] of Object.entries(audit.geo_traits || {})) {
        normalizedTraits[k] = Math.round(v * 2.5); // convert sum out of 40 to out of 100
      }
      return {
        ...audit,
        geo_overall_score: Math.round(audit.geo_overall_score / 4), // scale down overall aggregate to average
        geo_traits: normalizedTraits
      };
    }
    
    // For newer records, if the values are out of 10, scale them up to 100
    const traits = { ...audit.geo_traits };
    let needsScaling = false;
    for (const k in traits) {
      if (traits[k] <= 10) {
        needsScaling = true;
        traits[k] = Math.round(traits[k] * 10);
      }
    }
    
    return {
      ...audit,
      geo_overall_score: needsScaling && audit.geo_overall_score <= 10 
        ? Math.round(audit.geo_overall_score * 10) 
        : audit.geo_overall_score,
      geo_traits: traits
    };
  };

  const getRadarData = (audit) => {
    if (!audit || audit.type !== 'journey') return [];
    const traits = audit.geo_traits || {};
    return [
      { subject: 'Accessibility', score: traits.technical_accessibility || 0 },
      { subject: 'Snippability', score: traits.content_snippability || 0 },
      { subject: 'Semantic Relevance', score: traits.semantic_relevance || 0 },
      { subject: 'Topical Authority', score: traits.topical_authority || 0 },
      { subject: 'Brand Mentions', score: traits.brand_mentions || 0 }
    ];
  };

  const sortedList = getSortedHistory();
  const activeAudit = normalizeAudit(selectedAudit);

  return (
    <div className="space-y-8 text-left max-w-6xl mx-auto min-w-0 w-full">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <History className="w-8 h-8 text-primary" />
          Audit History & Activity Logs
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Review your generative engine optimizations, simulated query visible citation probabilities, and target Q&A configurations.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        {/* Left Column: List and Sorting */}
        <div className="lg:col-span-5 min-w-0 space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                User Activity
              </h3>
              
              {/* Sorting selectors */}
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200/50 dark:border-white/5">
                {['time', 'type', 'brand'].map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setSortBy(opt)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${
                      sortBy === opt
                        ? 'bg-white dark:bg-slate-900 text-primary shadow-sm'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="mb-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs flex items-center justify-between gap-2">
                <span className="font-medium">{error}</span>
                <button
                  onClick={fetchHistory}
                  className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 font-bold shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}
            {loading ? (
              <div className="text-center py-8 text-slate-500 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span>Loading audit history...</span>
              </div>
            ) : sortedList.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-xs">
                No past activities found. Run Q&A runs, Journeys, or Competitive simulations to begin.
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[550px] overflow-y-auto pr-1">
                {sortedList.map((item) => {
                  const isSelected = selectedAudit?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setSelectedAudit(item)}
                      className={`w-full text-left p-4 rounded-xl border transition-all duration-200 ${
                        isSelected 
                          ? 'bg-primary/10 border-primary shadow-lg shadow-primary/5' 
                          : 'bg-white dark:bg-slate-900/40 border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/10'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CompanyLogo
                            url={item.website_url}
                            domain={extractCleanDomain(item.website_url)}
                            className="w-5 h-5 rounded-md object-contain shrink-0"
                          />
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[180px]">
                            {item.website_url}
                          </span>
                        </div>
                        <span className="text-[9px] text-slate-500 flex items-center gap-1 shrink-0">
                          <Calendar className="w-3 h-3" />
                          {new Date(item.analysis_date).toLocaleDateString()}
                        </span>
                      </div>

                      {/* Sub-text indicating content preview */}
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-2 truncate">
                        {item.type === 'journey' && ((item.crawl_blocked || item.crawl_status === 'blocked')
                          ? 'Crawl Blocked — 0 Tokens Charged'
                          : (item.crawl_insufficient || item.crawl_status === 'insufficient_data')
                            ? 'Insufficient Crawlable Data — 0 Tokens Charged'
                            : `GEO Overall Score: ${normalizeAudit(item).geo_overall_score != null ? `${normalizeAudit(item).geo_overall_score}/100` : '—'}${(item.crawl_status === 'psi_fallback' || item.meta?.verified_psi_extracted) ? ' • PSI Fallback' : ''}`)}
                        {item.type === 'qa' && `Question: ${item.question}`}
                        {item.type === 'competitive' && `Engine Query: "${item.query}"`}
                        {item.type === 'brand_safety' && `Safety Score: ${item.safety_score != null ? `${item.safety_score}%` : 'N/A'} (${item.hallucinations_detected} hallucinations)`}
                      </p>

                      <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-slate-100 dark:border-white/5">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                          {item.type === 'journey' && 'GEO Journey'}
                          {item.type === 'qa' && 'Q&A Workspace'}
                          {item.type === 'competitive' && 'Competitive Track'}
                          {item.type === 'brand_safety' && 'Brand Safety Scanner'}
                        </span>
                        
                        {/* Type Icon badge */}
                        <div className={`p-1.5 rounded-lg text-xs ${
                          item.type === 'journey' ? 'bg-violet-500/10 text-violet-500' :
                          item.type === 'qa' ? 'bg-amber-500/10 text-amber-500' :
                          item.type === 'brand_safety' ? 'bg-rose-500/10 text-rose-500' :
                          'bg-emerald-500/10 text-emerald-500'
                        }`}>
                          {item.type === 'journey' && <Compass className="w-3.5 h-3.5" />}
                          {item.type === 'qa' && <BrainCircuit className="w-3.5 h-3.5" />}
                          {item.type === 'competitive' && <Layers className="w-3.5 h-3.5" />}
                          {item.type === 'brand_safety' && <ShieldAlert className="w-3.5 h-3.5" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Dynamic Scorecard Presentation Panel */}
        <div className="lg:col-span-7 min-w-0">
          {loading ? (
            <div className="glass-panel rounded-2xl p-12 text-center text-slate-500 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-300">Loading Audit History...</h4>
              <p className="text-xs">Fetching your saved audits, Q&amp;As, and reports.</p>
            </div>
          ) : !selectedAudit ? (
            <div className="glass-panel rounded-2xl p-12 text-center text-slate-500">
              <History className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto mb-4" />
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-400">Select Activity Record</h4>
              <p className="text-xs mt-1">Select an item from the left panel to inspect the results summary.</p>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-6 space-y-6">
              {/* Common Header */}
              <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-200 dark:border-white/5 pb-4">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-1.5 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                    <CompanyLogo
                      url={selectedAudit.website_url}
                      domain={extractCleanDomain(selectedAudit.website_url)}
                      className="w-8 h-8 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-base text-slate-900 dark:text-white truncate block">
                      {selectedAudit.website_url}
                    </h3>
                    <span className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">
                      {selectedAudit.type === 'journey' && 'GEO Journey Report'}
                      {selectedAudit.type === 'qa' && 'Q&A Verified Variant'}
                      {selectedAudit.type === 'competitive' && 'AI engine simulation'}
                      {selectedAudit.type === 'brand_safety' && 'Brand Safety Scanner Audit'}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[9px] text-slate-500 uppercase font-bold tracking-widest block">TIMESTAMP</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {new Date(selectedAudit.analysis_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {/* RENDER VIEW: BLOCKED CRAWL REPORT */}
              {activeAudit.type === 'journey' && (activeAudit.crawl_blocked || activeAudit.crawl_status === 'blocked') && (
                <div className="space-y-4 p-5 rounded-2xl bg-red-50/70 dark:bg-red-950/25 border border-red-500/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-bold text-sm">
                      <AlertCircle className="w-5 h-5 shrink-0" />
                      <span>Crawl Blocked by Site Firewall / Bot Protection</span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                      0 TOKENS CHARGED
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeAudit.crawl_block_reason || 'The target domain returned a firewall challenge or refused automated retrieval. No GEO scores were fabricated for this run.'}
                  </p>
                  {activeAudit.waf_guidance && (
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-red-200 dark:border-red-900/40 text-xs text-slate-600 dark:text-slate-300">
                      <strong className="block text-slate-800 dark:text-slate-200 mb-1">Remediation Steps:</strong>
                      {activeAudit.waf_guidance}
                    </div>
                  )}
                  <button
                    onClick={() => handleDownloadHistoryJourneyPdf(activeAudit)}
                    disabled={downloadingPdf}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 text-white font-bold text-xs transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>Download Blocked Diagnostic PDF</span>
                  </button>
                </div>
              )}

              {/* RENDER VIEW: INSUFFICIENT DATA CRAWL REPORT */}
              {activeAudit.type === 'journey' && !(activeAudit.crawl_blocked || activeAudit.crawl_status === 'blocked') && (activeAudit.crawl_insufficient || activeAudit.crawl_status === 'insufficient_data') && (
                <div className="space-y-4 p-5 rounded-2xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-500/35">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-sm">
                      <AlertCircle className="w-5 h-5 shrink-0" />
                      <span>Insufficient Crawlable Data (Login Wall / Thin Static DOM)</span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                      0 TOKENS CHARGED
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeAudit.crawl_insufficient_reason || activeAudit.meta?.crawl_insufficient_reason || 'The target domain returned an authentication wall or minimal static DOM. No GEO scores were fabricated for this run.'}
                  </p>
                  {activeAudit.crawl_metrics?.word_count !== undefined && (
                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-900/40 text-xs text-slate-600 dark:text-slate-300">
                      HTTP {activeAudit.crawl_metrics.http_status || 200} • {activeAudit.crawl_metrics.word_count} words • {activeAudit.crawl_metrics.headings_count || 0} headings
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleDownloadHistoryJourneyPdf(activeAudit)}
                      disabled={downloadingPdf}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 text-white font-bold text-xs transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      <span>Download Diagnostic PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadEvidenceTrailJson(activeAudit, activeAudit.website_url)}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Evidence JSON</span>
                    </button>
                  </div>
                </div>
              )}

              {/* RENDER VIEW: GEO JOURNEY REPORT */}
              {activeAudit.type === 'journey' && !(activeAudit.crawl_blocked || activeAudit.crawl_status === 'blocked' || activeAudit.crawl_insufficient || activeAudit.crawl_status === 'insufficient_data') && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-white/5 gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-500">Overall GEO Scorecard</span>
                        {(activeAudit.crawl_status === 'psi_fallback' || activeAudit.meta?.verified_psi_extracted) && (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 text-[10px] font-bold uppercase tracking-wider">
                            Google PSI Fallback
                          </span>
                        )}
                      </div>
                      <span className="text-2xl font-black text-primary block mt-0.5">
                        {hasJourneyData(activeAudit) ? `${activeAudit.geo_overall_score}/100` : 'N/A'}
                      </span>
                    </div>
                    {hasJourneyData(activeAudit) && (() => {
                      return (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => handleDownloadHistoryJourneyPdf(activeAudit)}
                            disabled={downloadingPdf}
                            title="Download Report (PDF)"
                            className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs transition-all shadow-md flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                            <span>Download Report (PDF)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadEvidenceTrailJson(activeAudit, activeAudit.website_url)}
                            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Evidence JSON</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadLlmsTxt(activeAudit, activeAudit.website_url)}
                            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>llms.txt</span>
                          </button>
                        </div>
                      );
                    })()}
                  </div>

                  {!hasJourneyData(activeAudit) && (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>No scorecard data available for this journey report.</span>
                    </div>
                  )}

                  <div className="h-64 w-full flex items-center justify-center text-slate-700 dark:text-slate-300">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={getRadarData(activeAudit)}>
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
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">GEO Trait Breakdown (5 Core Traits)</h4>
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      {Object.entries(activeAudit.geo_traits || {}).map(([k, v]) => (
                        <div key={k} className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 flex justify-between items-center">
                          <span className="text-[#524C66] dark:text-slate-400 capitalize">{k.replace(/_/g, ' ')}</span>
                          <span className="font-extrabold text-slate-900 dark:text-white">{v}/100</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 10 Google Ranking Parameters Breakdown */}
                  <div className="space-y-3 pt-2">
                    <div className="flex justify-between items-center">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">10 Google Strength & AIO Parameters</h4>
                      <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
                        Google Score: {activeAudit.google_overall_score ?? '—'}/100
                      </span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                      {(() => {
                        const defaultNames = [
                          'Google AI Overview (AIO) Extractability',
                          'Information Gain & Original Data',
                          'E-E-A-T & Knowledge Graph Grounding',
                          'Search Intent & Conversational Depth',
                          'Core Web Vitals & INP Responsiveness',
                          'Technical Crawlability & Indexation',
                          'Internal Architecture & Link Equity',
                          'Keyword Optimization & Entity Vectors',
                          'Mobile Usability & Layout Stability',
                          'Structured Schema & Rich Results'
                        ];
                        const raw = Array.isArray(activeAudit.google_parameters) ? activeAudit.google_parameters : [];
                        const base = activeAudit.google_overall_score != null ? Math.round((activeAudit.google_overall_score / 10) * 10) / 10 : null;
                        const items = defaultNames.map((name, idx) => {
                          const found = raw.find(p => p?.name && p.name.toLowerCase().includes(name.toLowerCase().split(' ')[0])) || raw[idx];
                          const isCwv = idx === 4 || found?.id === 'core_web_vitals' || /core web vitals/i.test(found?.name || name);
                          const isNotTested = isCwv ? (found?.measured !== true || found?.score == null) : (found?.measured === false || found?.score === null);
                          return {
                            name: found?.name || name,
                            score: isNotTested ? null : (found?.score !== undefined ? found.score : (base !== null ? base : null)),
                            notTested: isNotTested
                          };
                        });
                        return items.map((param, idx) => (
                          <div key={idx} className="p-2.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 flex justify-between items-center gap-2">
                            <span className="text-slate-600 dark:text-slate-400 truncate font-medium">{idx + 1}. {param.name}</span>
                            <span className={`font-extrabold shrink-0 ${param.notTested ? 'text-slate-400 dark:text-slate-500 font-semibold' : 'text-slate-900 dark:text-white'}`}>
                              {param.notTested ? 'Not Tested' : (param.score !== null ? `${param.score}/10` : '—/10')}
                            </span>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>

                  {/* Multi-Engine Cross-Validation Log */}
                  <div className="space-y-3 pt-2">
                    <div className="flex justify-between items-center">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-primary" />
                        Multi-Engine Cross-Validation Log
                      </h4>
                      {(() => {
                        const telem = activeAudit.engine_telemetry || {};
                        const liveCount = Object.values(telem).filter((t) => t?.status === 'live_api').length;
                        const benchCount = Object.values(telem).filter((t) => t?.status === 'heuristic_benchmark').length;
                        const label = liveCount > 0 ? `${liveCount} Live Model API${benchCount ? ` + ${benchCount} Benchmark` : ''}` : 'Engine Telemetry';
                        return (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                            <CheckCircle2 className="w-3 h-3" /> {label}
                          </span>
                        );
                      })()}
                    </div>

                    {(() => {
                      const traits = activeAudit.geo_traits || {};
                      const cv = activeAudit.cross_validation || {};
                      const keys = ['technical_accessibility', 'content_snippability', 'semantic_relevance', 'topical_authority', 'brand_mentions'];
                      const traitLabels = {
                        technical_accessibility: 'Technical Accessibility',
                        content_snippability: 'Content Snippability',
                        semantic_relevance: 'Semantic Relevance',
                        topical_authority: 'Topical Authority',
                        brand_mentions: 'Brand Mentions'
                      };

                      const telem = activeAudit.engine_telemetry || {};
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

                      const engines = [
                        { name: 'Gemini', scores: extractReal(cv.gemini), telemetry: telem.gemini },
                        { name: telem.openai?.model ? `OpenAI (${telem.openai.model})` : 'OpenAI', scores: extractReal(cv.openai), telemetry: telem.openai },
                        { name: 'Claude Sonnet', scores: extractReal(cv.claude), telemetry: telem.claude },
                        { name: 'Signal Benchmark', scores: extractReal(cv.bing_copilot || cv.copilot), telemetry: telem.copilot },
                      ];

                      return (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                            {engines.map((eng, eIdx) => {
                              const vals = eng.scores ? Object.values(eng.scores).filter((v) => typeof v === 'number') : [];
                              const avg = vals.length > 0 ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—';
                              const statusTag = eng.telemetry?.status === 'live_api'
                                ? 'Model API (Model Memory)'
                                : eng.telemetry?.status === 'heuristic_benchmark'
                                  ? 'DOM Bench'
                                  : (eng.scores ? 'Recorded' : 'Unavailable');
                              return (
                                <div key={eIdx} className="p-2.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-1.5">
                                  <div className="flex justify-between items-center border-b border-slate-200/60 dark:border-white/5 pb-1 font-bold text-slate-800 dark:text-slate-200 text-[11px] gap-1">
                                    <span className="truncate">{eng.name}</span>
                                    <span className="text-primary font-mono shrink-0">{avg === '—' ? '—' : `${avg}/10`}</span>
                                  </div>
                                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                                    {statusTag}
                                  </div>
                                  {keys.map((k) => (
                                    <div key={k} className="flex justify-between text-[10px] text-slate-500">
                                      <span className="truncate pr-1">{traitLabels[k]}</span>
                                      <span className="font-bold text-slate-800 dark:text-slate-200 shrink-0">
                                        {eng.scores && eng.scores[k] !== null ? eng.scores[k] : '—'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* RENDER VIEW: BRAND SAFETY SCANNER REPORT */}
              {selectedAudit.type === 'brand_safety' && (
                <div className="space-y-6">
                  {/* Scorecard banner with download button */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-white/5 gap-3">
                    <div>
                      <span className="text-xs font-bold text-slate-500 block">Brand Safety Index</span>
                      <span className="text-2xl font-black text-primary">
                        {hasBrandSafetyData(selectedAudit) ? `${selectedAudit.safety_score}%` : 'N/A'}
                      </span>
                    </div>
                    {hasBrandSafetyData(selectedAudit) && (
                      <button
                        onClick={() => handleDownloadHistoryBrandSafetyPdf(selectedAudit)}
                        disabled={downloadingPdf}
                        className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs transition-all shadow-md shadow-primary/20 flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        <span>Download Brand Safety Audit PDF</span>
                      </button>
                    )}
                  </div>

                  {!hasBrandSafetyData(selectedAudit) && (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>No evaluated AI probe data available for this brand safety report.</span>
                    </div>
                  )}

                  {/* 4 KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
                      <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">Total Probes</span>
                      <span className="text-lg font-black text-slate-900 dark:text-white">{selectedAudit.total_probes}</span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold block uppercase mb-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </span>
                      <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">{selectedAudit.verified_facts}</span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
                      <span className="text-[10px] text-red-500 font-bold block uppercase mb-1 flex items-center gap-1">
                        <XCircle className="w-3 h-3" /> Hallucinated
                      </span>
                      <span className="text-lg font-black text-red-500">{selectedAudit.hallucinations_detected}</span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
                      <span className="text-[10px] text-primary font-bold block uppercase mb-1 flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5" /> Safety Rating
                      </span>
                      <span className="text-lg font-black text-primary">{selectedAudit.safety_score != null ? `${selectedAudit.safety_score}%` : 'N/A'}</span>
                    </div>
                  </div>

                  {/* Probes list */}
                  <div className="space-y-4 pt-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Evaluated AI Probes ({selectedAudit.results?.length || 0})
                    </h4>
                    <div className="space-y-3.5 max-h-[420px] overflow-y-auto pr-1">
                      {(selectedAudit.results || []).map((probe, pIdx) => (
                        <div
                          key={pIdx}
                          className={`p-4 rounded-xl border text-xs space-y-2.5 transition-all ${
                            probe.hallucinated === true
                              ? 'bg-red-50/40 dark:bg-red-950/20 border-red-500/30'
                              : (probe.hallucinated === null || probe.status === 'unverified')
                                ? 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-500/30'
                                : 'bg-emerald-50/30 dark:bg-emerald-950/15 border-emerald-500/30'
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              probe.hallucinated === true
                                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                                : (probe.hallucinated === null || probe.status === 'unverified')
                                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            }`}>
                              {probe.hallucinated === true
                                ? <XCircle className="w-3 h-3" />
                                : (probe.hallucinated === null || probe.status === 'unverified')
                                  ? <AlertCircle className="w-3 h-3" />
                                  : <CheckCircle2 className="w-3 h-3" />}
                              {probe.hallucinated === true
                                ? 'Hallucination Detected'
                                : (probe.hallucinated === null || probe.status === 'unverified')
                                  ? 'Probe Unverified'
                                  : 'Fact Verified'}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 font-semibold bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-white/5">
                              {probe.engineName || 'AI Engine'}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Question</span>
                            <p className="font-semibold text-slate-900 dark:text-white mt-0.5">{probe.question}</p>
                          </div>

                          <div>
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">Ground Truth Fact</span>
                            <p className="font-medium text-emerald-700 dark:text-emerald-300 mt-0.5">{probe.truth}</p>
                          </div>

                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">AI Response</span>
                            <p className="text-slate-700 dark:text-slate-300 bg-white/70 dark:bg-slate-900/60 p-2.5 rounded-lg border border-slate-200/60 dark:border-white/5 mt-0.5 leading-relaxed">
                              {probe.engine_answer}
                            </p>
                          </div>

                          {probe.hallucinated && probe.reason && (
                            <div className="p-2.5 bg-red-100/60 dark:bg-red-900/30 border border-red-200 dark:border-red-800/40 rounded-lg text-red-700 dark:text-red-300 text-[11px] leading-relaxed">
                              <strong>Why this is a risk:</strong> {probe.reason}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* RENDER VIEW: Q&A WORKSPACE REPORT */}
              {selectedAudit.type === 'qa' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-white/5 gap-3">
                    <div className="flex gap-2 items-center flex-wrap">
                      {(selectedAudit.validated === true || selectedAudit.validated === 1) ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Factual & Validated
                        </span>
                      ) : selectedAudit.grounding_status === 'extractive_draft' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                          <AlertCircle className="w-3 h-3" /> Extractive Draft (Unverified)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                          <AlertCircle className="w-3 h-3" /> Unverified Draft
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider bg-slate-100 dark:bg-slate-900 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-white/5">
                        Language: {selectedAudit.language || 'English'}
                      </span>
                    </div>
                    {hasQaData(selectedAudit) && (
                      <button
                        onClick={() => handleDownloadHistoryQaPdf(selectedAudit)}
                        disabled={downloadingPdf}
                        className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-xs transition-all shadow-md flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {downloadingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        <span>Download Q&A Audit PDF</span>
                      </button>
                    )}
                  </div>

                  {!hasQaData(selectedAudit) && (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>No Q&A data available for this report.</span>
                    </div>
                  )}

                  <div className="space-y-4">
                    <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 p-4 rounded-xl space-y-2">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">Question</span>
                      <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {selectedAudit.question || 'No question recorded'}
                      </p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 p-4 rounded-xl space-y-2">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">Answer</span>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {selectedAudit.answer || 'No answer recorded'}
                      </p>
                    </div>
                  </div>

                  {selectedAudit.referral_check && selectedAudit.referral_check.is_referring_target === false && (
                    <div className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-500/10 p-4 rounded-xl border border-amber-500/20 flex flex-col gap-1.5 leading-relaxed">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>Competitor Citation Warning</span>
                      </div>
                      <span>
                        {selectedAudit.referral_check.alert_message} (Simulated queries reference: <strong>{selectedAudit.referral_check.referred_entities?.join(', ') || 'Competitors'}</strong> instead of your site).
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs pt-2">
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
                      <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">Focus Pillar</span>
                      <span className="capitalize font-bold text-slate-800 dark:text-slate-200">{selectedAudit.category || 'General'}</span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
                      <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">Search Intent</span>
                      <span className="capitalize font-bold text-slate-800 dark:text-slate-200">{selectedAudit.search_intent || 'Informational'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* RENDER VIEW: COMPETITIVE SIMULATION REPORT */}
              {selectedAudit.type === 'competitive' && (
                <div className="space-y-5">
                  <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 p-4 rounded-xl space-y-2">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">Engine Query</span>
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      "{selectedAudit.query}"
                    </p>
                  </div>

                  {selectedAudit.competitor_urls && selectedAudit.competitor_urls.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Tracked Competitors</span>
                      <div className="flex flex-wrap gap-2">
                        {selectedAudit.competitor_urls.map((comp, cIdx) => (
                          <span key={cIdx} className="text-xs bg-slate-100 dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/5 font-mono">
                            {comp}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedAudit.simulations && Object.keys(selectedAudit.simulations).length > 0 ? (
                    <div className="space-y-3 pt-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">AI Simulation Outputs</span>
                      <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                        {Object.entries(selectedAudit.simulations).map(([engine, text]) => (
                          <div key={engine} className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 text-xs space-y-1">
                            <span className="font-bold text-primary capitalize">{engine}</span>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-[11px] whitespace-pre-line">
                              {typeof text === 'string' ? text : JSON.stringify(text, null, 2)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>No AI simulation data recorded for this competitive audit.</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
