import React, { useState, useEffect } from 'react';
import { History, Calendar, Globe, Award, Sparkles, BrainCircuit, Compass, Layers, AlertCircle, CheckCircle2, ChevronRight, HelpCircle } from 'lucide-react';
import { 
  Radar, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  ResponsiveContainer 
} from 'recharts';

export default function HistoryPage() {
  const [history, setHistory] = useState([]);
  const [selectedAudit, setSelectedAudit] = useState(null);
  const [sortBy, setSortBy] = useState('time'); // 'time', 'type', 'brand'

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    const token = localStorage.getItem('geo_token');
    try {
      const hRes = await fetch('/api/audit/history', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (hRes.ok) {
        const data = await hRes.json();
        setHistory(data);
        if (data.length > 0) {
          setSelectedAudit(data[0]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch history:', err.message);
    }
  };

  const getSortedHistory = () => {
    const cloned = [...history];
    if (sortBy === 'time') {
      return cloned.sort((a, b) => new Date(b.analysis_date) - new Date(a.analysis_date));
    }
    if (sortBy === 'brand') {
      return cloned.sort((a, b) => a.website_url.localeCompare(b.website_url));
    }
    if (sortBy === 'type') {
      return cloned.sort((a, b) => a.type.localeCompare(b.type));
    }
    return cloned;
  };

  const getRadarData = (audit) => {
    if (!audit || audit.type !== 'journey') return [];
    const traits = audit.geo_traits || {};
    return [
      { subject: 'Accessibility', score: (traits.technical_accessibility || 0) * 10 },
      { subject: 'Snippability', score: (traits.content_snippability || 0) * 10 },
      { subject: 'Semantic Relevance', score: (traits.semantic_relevance || 0) * 10 },
      { subject: 'Topical Authority', score: (traits.topical_authority || 0) * 10 },
      { subject: 'Brand Mentions', score: (traits.brand_mentions || 0) * 10 }
    ];
  };

  const sortedList = getSortedHistory();

  return (
    <div className="space-y-8 text-left max-w-6xl mx-auto">
      <div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <History className="w-8 h-8 text-primary" />
          Audit History & Activity Logs
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Review your generative engine optimizations, simulated query visible citation probabilities, and target Q&A configurations.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        {/* Left Column: List and Sorting */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex justify-between items-center">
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

            {sortedList.length === 0 ? (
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
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[200px]">
                          {item.website_url}
                        </span>
                        <span className="text-[9px] text-slate-500 flex items-center gap-1 shrink-0">
                          <Calendar className="w-3 h-3" />
                          {new Date(item.analysis_date).toLocaleDateString()}
                        </span>
                      </div>

                      {/* Sub-text indicating content preview */}
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-2 truncate">
                        {item.type === 'journey' && `GEO Overall Score: ${item.geo_overall_score}`}
                        {item.type === 'qa' && `Question: ${item.question}`}
                        {item.type === 'competitive' && `Engine Query: "${item.query}"`}
                      </p>

                      <div className="flex justify-between items-center mt-3 pt-2.5 border-t border-slate-100 dark:border-white/5">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                          {item.type === 'journey' && 'GEO Journey'}
                          {item.type === 'qa' && 'Q&A Workspace'}
                          {item.type === 'competitive' && 'Competitive Track'}
                        </span>
                        
                        {/* Type Icon badge */}
                        <div className={`p-1.5 rounded-lg text-xs ${
                          item.type === 'journey' ? 'bg-violet-500/10 text-violet-500' :
                          item.type === 'qa' ? 'bg-amber-500/10 text-amber-500' :
                          'bg-emerald-500/10 text-emerald-500'
                        }`}>
                          {item.type === 'journey' && <Compass className="w-3.5 h-3.5" />}
                          {item.type === 'qa' && <BrainCircuit className="w-3.5 h-3.5" />}
                          {item.type === 'competitive' && <Layers className="w-3.5 h-3.5" />}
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
        <div className="lg:col-span-7">
          {!selectedAudit ? (
            <div className="glass-panel rounded-2xl p-12 text-center text-slate-500">
              <History className="w-12 h-12 text-slate-400 dark:text-slate-700 mx-auto mb-4" />
              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-400">Select Activity Record</h4>
              <p className="text-xs mt-1">Select an item from the left panel to inspect the results summary.</p>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-6 space-y-6">
              {/* Common Header */}
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-white/5 pb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    selectedAudit.type === 'journey' ? 'bg-violet-500/10 text-violet-500' :
                    selectedAudit.type === 'qa' ? 'bg-amber-500/10 text-amber-500' :
                    'bg-emerald-500/10 text-emerald-500'
                  }`}>
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white truncate max-w-[280px]">
                      {selectedAudit.website_url}
                    </h3>
                    <span className="text-[10px] text-slate-500 uppercase tracking-widest font-bold">
                      {selectedAudit.type === 'journey' && 'GEO Journey Report'}
                      {selectedAudit.type === 'qa' && 'Q&A Verified Variant'}
                      {selectedAudit.type === 'competitive' && 'AI engine simulation'}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[9px] text-slate-500 uppercase font-bold tracking-widest block">TIMESTAMP</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {new Date(selectedAudit.analysis_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {/* RENDER VIEW: GEO JOURNEY REPORT */}
              {selectedAudit.type === 'journey' && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-white/5">
                    <span className="text-xs font-bold text-slate-500">Overall GEO Scorecard</span>
                    <span className="text-2xl font-black text-primary">{selectedAudit.geo_overall_score}</span>
                  </div>

                  <div className="h-64 w-full flex items-center justify-center text-slate-700 dark:text-slate-300">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={getRadarData(selectedAudit)}>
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
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">GEO Trait Breakdown</h4>
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      {Object.entries(selectedAudit.geo_traits || {}).map(([k, v]) => (
                        <div key={k} className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 flex justify-between items-center">
                          <span className="text-slate-550 dark:text-slate-400 capitalize">{k.replace(/_/g, ' ')}</span>
                          <span className="font-extrabold text-slate-900 dark:text-white">{v}/10</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* RENDER VIEW: Q&A WORKSPACE REPORT */}
              {selectedAudit.type === 'qa' && (
                <div className="space-y-5">
                  <div className="flex gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" /> Factual & Validated
                    </span>
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider bg-slate-100 dark:bg-slate-900 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-white/5">
                      Language: {selectedAudit.language}
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 p-4 rounded-xl space-y-2">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">Question</span>
                      <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {selectedAudit.question}
                      </p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-white/5 p-4 rounded-xl space-y-2">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">Answer</span>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {selectedAudit.answer}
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
                      <span className="capitalize font-bold text-slate-800 dark:text-slate-200">{selectedAudit.category}</span>
                    </div>
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5">
                      <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">Search Intent</span>
                      <span className="capitalize font-bold text-slate-800 dark:text-slate-200">{selectedAudit.search_intent}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* RENDER VIEW: COMPETITIVE MONITOR REPORT */}
              {selectedAudit.type === 'competitive' && (
                <div className="space-y-5 text-xs">
                  <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-white/5 space-y-1">
                    <span className="text-[9px] text-slate-500 uppercase font-bold tracking-widest block">Evaluated Query</span>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      "{selectedAudit.query}"
                    </p>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">Multi-Engine Simulation Results</h4>
                    <div className="space-y-3">
                      {Object.entries(selectedAudit.simulations || {}).map(([engine, data]) => {
                        return (
                          <div key={engine} className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-3">
                            <div className="flex justify-between items-center border-b border-slate-200 dark:border-white/5 pb-2">
                              <span className="font-bold text-xs text-primary">{engine} Engine</span>
                              <span className="font-bold text-[10px] uppercase px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
                                Citation probability: {data.target_site_citation_probability}%
                              </span>
                            </div>
                            
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                              {data.simulated_response}
                            </p>

                            <div className="flex justify-between items-center text-[10px]">
                              <span className="text-slate-500">
                                Target Sentiment: <strong className={`capitalize ${
                                  data.target_brand_mention_sentiment === 'positive' ? 'text-emerald-500' :
                                  data.target_brand_mention_sentiment === 'negative' ? 'text-rose-500' :
                                  'text-slate-400'
                                }`}>{data.target_brand_mention_sentiment}</strong>
                              </span>
                              <span className="text-slate-500 font-medium">
                                Competitor count: {selectedAudit.competitor_urls?.length || 0}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
