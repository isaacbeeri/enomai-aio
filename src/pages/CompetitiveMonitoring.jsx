import React, { useState, useEffect } from 'react';
import { 
  Layers, 
  Plus, 
  Trash2, 
  Play, 
  Loader2, 
  CheckCircle2, 
  Globe, 
  BarChart2,
  AlertCircle
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer 
} from 'recharts';
import CompanyLogo, { OrbitalAnalysisLogo, extractCleanDomain } from '../components/CompanyLogo';

const getBrandColor = (urlOrDomain) => {
  if (!urlOrDomain) return '#635BFF';
  const domain = urlOrDomain.toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
  
  const brandColors = {
    'google.com': '#4285F4',
    'microsoft.com': '#00A4EF',
    'nvidia.com': '#76B900',
    'apple.com': '#555555',
    'amazon.com': '#FF9900',
    'netflix.com': '#E50914',
    'meta.com': '#0668E1',
    'facebook.com': '#0668E1',
    'stripe.com': '#635BFF',
    'paypal.com': '#003087',
    'adyen.com': '#0abf53',
    'github.com': '#24292e',
    'openai.com': '#10a37f',
    'x.com': '#000000',
    'twitter.com': '#1da1f2'
  };
  
  if (brandColors[domain]) {
    return brandColors[domain];
  }
  
  for (const [key, color] of Object.entries(brandColors)) {
    if (domain.includes(key.split('.')[0])) {
      return color;
    }
  }

  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = domain.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 70%, 50%)`;
};

export default function CompetitiveMonitoring() {
  const [monitors, setMonitors] = useState([]);
  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [competitorsText, setCompetitorsText] = useState('');
  const [query, setQuery] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [activeMonitor, setActiveMonitor] = useState(null);
  const [progressStep, setProgressStep] = useState(0);
  const [activeResults, setActiveResults] = useState(null);
  const [error, setError] = useState('');

  const progressStates = [
    "Scraping organic search snippets from Google Serper API...",
    "Initializing target website entity & structure profiles...",
    "Simulating retrieval answers across Google Gemini...",
    "Running contextual response validation for OpenAI ChatGPT...",
    "Modeling Bing integration links for Microsoft Copilot...",
    "Simulating real-time feed extraction for xAI Grok...",
    "Fact-checking simulations against crawled search snippets...",
    "Compiling competitor share index & final citation probabilities..."
  ];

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
    fetchMonitors();
  }, []);

  const fetchMonitors = async () => {
    const token = localStorage.getItem('geo_token');
    try {
      const res = await fetch('/api/monitors/list', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setMonitors(data);
      }
    } catch (err) {
      console.error('Failed to fetch monitors:', err.message);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name || !targetUrl) return;

    const competitors = competitorsText.split(/[\n,]+/).map(c => c.trim()).filter(Boolean);
    const token = localStorage.getItem('geo_token');

    try {
      const res = await fetch('/api/monitors/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name,
          target_url: targetUrl,
          competitor_urls: competitors
        })
      });

      const data = await res.json();
      if (res.ok) {
        setMonitors([...monitors, { ...data, competitor_urls: competitors, last_run_results: {} }]);
        setName('');
        setTargetUrl('');
        setCompetitorsText('');
      }
    } catch (err) {
      console.error('Failed to create monitor:', err.message);
    }
  };

  const handleRunSimulation = async (monitor) => {
    if (!query) {
      setError('Please provide a target search query to simulate.');
      return;
    }
    setError('');
    setLoading(true);
    setActiveMonitor(monitor);
    setActiveResults(null);

    const token = localStorage.getItem('geo_token');

    try {
      const res = await fetch('/api/search/simulate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          query,
          target_url: monitor.target_url,
          competitor_urls: monitor.competitor_urls
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Search simulation failed');
      }

      setActiveResults({
        monitor,
        data
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getChartData = () => {
    if (!activeResults) return [];
    const sims = activeResults.data.simulations;
    
    return Object.entries(sims).map(([engine, details]) => {
      const row = {
        name: engine,
        'Your Site': details.target_site_probability || details.target_site_citation_probability
      };
      
      const compProbs = details.competitors_citation_probabilities || details.competitors_citation_probability || [];
      compProbs.forEach((comp) => {
        row[comp.url] = comp.probability;
      });

      return row;
    });
  };

  const chartData = getChartData();
  const competitorKeys = activeResults ? activeResults.monitor.competitor_urls : [];
  const palette = ['#818cf8', '#fb7185', '#34d399', '#fbbf24', '#a78bfa'];

  return (
    <div className="space-y-8 text-left">
      <div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Layers className="w-8 h-8 text-primary" />
          Competitive Monitoring
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Monitor your brand's AI citation probability side-by-side with industry competitors.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
              New Competitive Track
            </h3>

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-555 dark:text-slate-400 mb-2 uppercase">
                  Campaign Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Payments Market Analysis"
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-555 dark:text-slate-400 mb-2 uppercase">
                  Your Target URL
                </label>
                <input
                  type="text"
                  required
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="e.g. stripe.com"
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-555 dark:text-slate-400 mb-2 uppercase">
                  Competitor URLs (one per line or comma separated)
                </label>
                <textarea
                  value={competitorsText}
                  onChange={(e) => setCompetitorsText(e.target.value)}
                  rows={3}
                  placeholder="e.g. paypal.com, adyen.com"
                  className="w-full bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-primary resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center bg-primary hover:bg-primary/95 text-white font-semibold text-sm py-2.5 rounded-xl transition-all shadow-lg shadow-primary/20"
              >
                <Plus className="w-4 h-4 mr-2" />
                <span>Create Campaign</span>
              </button>
            </form>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
              Active Tracks
            </h3>

            {monitors.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No active monitors created yet.</p>
            ) : (
              <div className="space-y-4">
                {monitors.map((item) => (
                  <div key={item.id} className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-200 dark:border-white/5 space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{item.name}</span>
                      <span className="text-[10px] text-primary uppercase font-bold tracking-wider">{item.schedule}</span>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                      <div className="flex justify-between">
                        <span>Target:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{item.target_url}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Competitors:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{item.competitor_urls.join(', ')}</span>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-white/5">
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Simulated query (e.g. best payments api)"
                        className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/5 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none"
                      />
                      <button
                        onClick={() => handleRunSimulation(item)}
                        className="p-2 rounded-lg bg-primary hover:bg-primary/95 text-white flex items-center justify-center shrink-0 shadow-sm"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-400">
              {error}
            </div>
          )}

          {loading && (
            <div className="glass-panel rounded-2xl p-8 sm:p-10 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-6 shadow-xl animate-fade-in border border-primary/20">
              <OrbitalAnalysisLogo
                url={activeMonitor?.target_url}
                domain={extractCleanDomain(activeMonitor?.target_url)}
                companyName={activeMonitor?.name}
                subBadgeText="SIMULATING COMPETITIVE CITATIONS"
                size="md"
              />

              {/* Competitors being compared */}
              {activeMonitor?.competitor_urls?.length > 0 && (
                <div className="space-y-2 text-center w-full">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                    Benchmarked Against Competitors
                  </span>
                  <div className="flex items-center justify-center gap-3 flex-wrap">
                    {activeMonitor.competitor_urls.map(comp => (
                      <div key={comp} className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/5 shadow-sm">
                        <CompanyLogo
                          url={comp}
                          domain={extractCleanDomain(comp)}
                          className="w-5 h-5 rounded-full object-contain"
                        />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono">
                          {extractCleanDomain(comp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Progress Bar & Log */}
              <div className="w-full max-w-md space-y-2 text-center">
                <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden shadow-inner">
                  <div 
                    className="bg-gradient-to-r from-primary via-indigo-500 to-primary h-2 transition-all duration-500 rounded-full shadow-md shadow-primary/30" 
                    style={{ width: `${((progressStep + 1) / progressStates.length) * 100}%` }}
                  ></div>
                </div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 animate-pulse">
                  {progressStates[progressStep]}
                </p>
                <span className="text-[10px] text-slate-400 uppercase tracking-widest block">
                  Step {progressStep + 1} of {progressStates.length}
                </span>
              </div>
            </div>
          )}

          {!loading && !activeResults && (
            <div className="glass-panel rounded-2xl p-12 text-center text-slate-500">
              <BarChart2 className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto mb-4" />
              <h4 className="text-base font-semibold text-slate-605 dark:text-slate-400">Track Visualizer</h4>
              <p className="text-xs mt-1">Enter a query and run a monitor simulation to compare engine scores.</p>
            </div>
          )}

          {activeResults && !loading && (
            <div className="space-y-6">
              {/* Reviewed Target Brand Header */}
              <div className="glass-panel rounded-2xl p-5 border-l-4 border-l-primary flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-2 shadow-sm flex items-center justify-center overflow-hidden shrink-0">
                    <CompanyLogo
                      url={activeResults.monitor.target_url}
                      domain={extractCleanDomain(activeResults.monitor.target_url)}
                      companyName={activeResults.monitor.name}
                      className="w-10 h-10 object-contain"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                      Reviewed Target Website
                    </span>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                      {activeResults.monitor.name || extractCleanDomain(activeResults.monitor.target_url)}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">
                      Target Query: "{query}"
                    </p>
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide">Comparative Citation Probabilities</h3>
                  <p className="text-slate-500 text-xs mt-1">Simulated metrics across Gemini, ChatGPT, Copilot, Grok</p>
                </div>

                <div className="h-80 w-full mt-6 text-slate-700 dark:text-slate-300">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                      <XAxis 
                        dataKey="name" 
                        tick={{ fill: 'currentColor', fontSize: 10 }} 
                        className="text-slate-550 dark:text-slate-400"
                      />
                      <YAxis 
                        tick={{ fill: 'currentColor', fontSize: 9 }} 
                        className="text-slate-550 dark:text-slate-400"
                        label={{ value: 'Citation Prob %', angle: -90, position: 'insideLeft', fill: 'currentColor', style: { textAnchor: 'middle', fontSize: 10 } }} 
                      />
                      <Tooltip 
                        contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)' }}
                        labelStyle={{ color: 'var(--foreground)' }}
                      />
                      <Legend />
                      <Bar dataKey="Your Site" fill={getBrandColor(activeResults.monitor.target_url)} />
                      {competitorKeys.map((c) => (
                        <Bar key={c} dataKey={c} fill={getBrandColor(c)} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-4">
                {Object.entries(activeResults.data.simulations).map(([engine, details]) => (
                  <div key={engine} className="glass-panel rounded-2xl p-6 space-y-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{engine} Engine Audit</span>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {/* Sentiment Tag */}
                          {details.target_brand_mention_sentiment === 'positive' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                              Mention: Positive
                            </span>
                          )}
                          {details.target_brand_mention_sentiment === 'neutral' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-emerald-500/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold">
                              Mention: Neutral
                            </span>
                          )}
                          {details.target_brand_mention_sentiment === 'negative' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-emerald-500/20 text-rose-650 dark:text-rose-450 text-[10px] font-bold">
                              Mention: Negative
                            </span>
                          )}
                          {details.target_brand_mention_sentiment === 'omitted' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-500/10 border border-emerald-500/20 text-slate-550 dark:text-slate-400 text-[10px] font-bold">
                              Mention: Not Cited / Omitted
                            </span>
                          )}

                          {/* Cited Status */}
                          {details.is_target_cited ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                              Target Cited
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-emerald-500/20 text-rose-650 dark:text-rose-455 text-[10px] font-bold">
                              Target Not Cited
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">Citation Share</span>
                        <span className="text-sm font-black text-primary">{details.target_site_citation_probability}%</span>
                      </div>
                    </div>

                    {/* Factual Verification details */}
                    {details.verification_details && (
                      <div className="bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 p-3.5 rounded-xl text-xs space-y-1">
                        <span className="font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wide text-[9px] block">
                          Factual Verification & Audit
                        </span>
                        <p className="text-slate-700 dark:text-slate-300 italic leading-relaxed">
                          {details.verification_details}
                        </p>
                      </div>
                    )}

                    {/* Actionable Engine Recommendation */}
                    {details.improvement_recommendation && (
                      <div className="bg-indigo-500/5 dark:bg-indigo-500/10 border border-indigo-500/20 p-3.5 rounded-xl text-xs space-y-1">
                        <span className="font-bold text-indigo-800 dark:text-indigo-400 uppercase tracking-wide text-[9px] block">
                          Improvement Recommendation for {engine}
                        </span>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
                          {details.improvement_recommendation}
                        </p>
                      </div>
                    )}

                    {/* Simulated output from AI engine */}
                    <div className="space-y-1">
                      <span className="text-[9px] font-semibold text-slate-450 dark:text-slate-400 uppercase tracking-wider block">
                        Real Simulated Response
                      </span>
                      <p className="text-xs text-slate-705 dark:text-slate-350 bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5 leading-relaxed font-mono whitespace-pre-wrap">
                        {details.simulated_response}
                      </p>
                    </div>

                    {details.citations_list?.length > 0 && (
                      <div className="text-[10px] text-slate-500 flex gap-2">
                        <span className="font-semibold text-slate-450 dark:text-slate-400">Cited Domains:</span>
                        <span>{details.citations_list.join(', ')}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
