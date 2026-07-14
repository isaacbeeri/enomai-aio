import React, { useState, useEffect } from 'react';
import { History, Calendar, Globe, Award, Sparkles } from 'lucide-react';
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

  const getRadarData = (audit) => {
    if (!audit) return [];
    const traits = JSON.parse(audit.geo_traits || '{}');
    return [
      { subject: 'Accessibility', score: (traits.technical_accessibility || 0) * 10 },
      { subject: 'Snippability', score: (traits.content_snippability || 0) * 10 },
      { subject: 'Semantic Relevance', score: (traits.semantic_relevance || 0) * 10 },
      { subject: 'Topical Authority', score: (traits.topical_authority || 0) * 10 },
      { subject: 'Brand Mentions', score: (traits.brand_mentions || 0) * 10 }
    ];
  };

  return (
    <div className="space-y-8 text-left">
      <div>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <History className="w-8 h-8 text-primary" />
          Audit History
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Review previously generated reports and track your GEO optimization journey over time.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
              Previous Analyses
            </h3>

            {history.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-xs">
                No past audits found. Visit the GEO Journey tab to run your first audit.
              </div>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedAudit(item)}
                    className={`w-full text-left p-4 rounded-xl border transition-all duration-200 ${
                      selectedAudit?.id === item.id 
                        ? 'bg-primary/10 border-primary' 
                        : 'bg-white dark:bg-slate-900/40 border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/10'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[200px]">{item.website_url}</span>
                      <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(item.analysis_date).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex justify-between items-center mt-3">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">GEO Overall</span>
                      <span className="text-base font-extrabold text-primary">{item.geo_overall_score}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          {!selectedAudit ? (
            <div className="glass-panel rounded-2xl p-12 text-center text-slate-500">
              <History className="w-12 h-12 text-slate-450 dark:text-slate-700 mx-auto mb-4" />
              <h4 className="text-base font-semibold text-slate-650 dark:text-slate-400">Select an Audit</h4>
              <p className="text-xs mt-1">Select an item from the left pane to visualize its full scorecards.</p>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-6 space-y-6">
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-white/5 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white">{selectedAudit.website_url}</h3>
                    <span className="text-[10px] text-slate-500">Analyzed by: {selectedAudit.user_name}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Overall GEO</span>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{selectedAudit.geo_overall_score}</div>
                </div>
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
                  {Object.entries(JSON.parse(selectedAudit.geo_traits || '{}')).map(([k, v]) => (
                    <div key={k} className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-slate-200 dark:border-white/5 flex justify-between items-center">
                      <span className="text-slate-550 dark:text-slate-400 capitalize">{k.replace('_', ' ')}</span>
                      <span className="font-bold text-slate-900 dark:text-white">{v}/10</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
