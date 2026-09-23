import React, { useState } from 'react';
import { 
  ShieldAlert, 
  Search, 
  CheckCircle2, 
  XCircle, 
  Loader2, 
  Plus, 
  Trash2,
  AlertTriangle,
  Play
} from 'lucide-react';
import { useBrandTheme } from '../App';

export default function BrandSafetyScanner() {
  const { activeBrand, updateBrandTheme } = useBrandTheme();
  
  const [url, setUrl] = useState('');
  const [step, setStep] = useState(1); // 1: Input URL, 2: Review Facts, 3: Results
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [facts, setFacts] = useState([
    { question: 'What is the starting price of the core product?', truth: '' },
    { question: 'Where is the company headquartered?', truth: '' },
    { question: 'What is the primary service offered?', truth: '' }
  ]);
  
  const [results, setResults] = useState(null);

  const handleSuggest = async (e) => {
    e.preventDefault();
    if (!url) return;

    setLoading(true);
    setError('');

    try {
      let domain = url.trim().replace(/^https?:\\/\\//i, '').split('/')[0];
      const initialLogo = \`https://www.google.com/s2/favicons?domain=\${domain}&sz=128\`;
      updateBrandTheme(domain, initialLogo, '#7c3aed');

      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/brand-safety/suggest', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': \`Bearer \${token}\`
        },
        body: JSON.stringify({ url })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to suggest facts');

      if (data.facts && data.facts.length > 0) {
        setFacts(data.facts);
      }
      setStep(2);
    } catch (err) {
      setError(err.message);
      // Even on error, let them go to step 2 to manually enter facts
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
      setError('Please add at least one valid question and ground truth fact.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/brand-safety/run', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': \`Bearer \${token}\`
        },
        body: JSON.stringify({ url, facts: validFacts })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run audit');

      setResults(data.results);
      setStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight flex items-center gap-3 text-slate-900 dark:text-white">
            <div className="p-2.5 bg-red-500/10 rounded-xl">
              <ShieldAlert className="w-7 h-7 text-red-500" />
            </div>
            Brand Safety Scanner
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400 max-w-2xl text-lg">
            Detect AI hallucinations and "Data Voids" by cross-checking your ground truth facts against LLM responses.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl text-red-600 dark:text-red-400 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Step 1: URL Input */}
      {step === 1 && (
        <div className="glass-panel rounded-3xl p-8 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-200/50 dark:border-white/5 relative overflow-hidden group">
          <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
          
          <div className="relative z-10">
            <h2 className="text-xl font-bold mb-6 text-slate-900 dark:text-white flex items-center gap-2">
              Step 1: Auto-Discover Brand Facts
            </h2>
            <form onSubmit={handleSuggest} className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="url"
                  placeholder="https://example.com"
                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl py-3.5 pl-12 pr-4 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/50 focus:border-red-500 transition-all shadow-sm"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading || !url}
                className="bg-red-500 hover:bg-red-600 text-white px-8 py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-red-500/20 whitespace-nowrap"
              >
                {loading ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> Analyzing...</>
                ) : (
                  <>Suggest Facts <Search className="w-5 h-5" /></>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Step 2: Review Facts */}
      {step === 2 && (
        <div className="space-y-6 animate-fade-in">
          <div className="glass-panel rounded-3xl p-8 border border-slate-200/50 dark:border-white/5">
            <h2 className="text-xl font-bold mb-2 text-slate-900 dark:text-white flex items-center gap-2">
              Step 2: Review & Edit Ground Truth
            </h2>
            <p className="text-slate-600 dark:text-slate-400 mb-8">
              We generated some suggested facts based on your website. Edit these or add new ones to test if the AI engines hallucinate when asked about them.
            </p>

            <div className="space-y-4 mb-6">
              {facts.map((fact, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row gap-4 items-start sm:items-center bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex-1 space-y-3 w-full">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Probe Question</label>
                      <input
                        type="text"
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-red-500 transition-colors"
                        placeholder="e.g. What is the starting price?"
                        value={fact.question}
                        onChange={(e) => updateFact(idx, 'question', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Ground Truth Fact</label>
                      <input
                        type="text"
                        className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-2 px-3 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-red-500 transition-colors"
                        placeholder="e.g. $49/month"
                        value={fact.truth}
                        onChange={(e) => updateFact(idx, 'truth', e.target.value)}
                      />
                    </div>
                  </div>
                  <button
                    onClick={() => removeFact(idx)}
                    className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors mt-4 sm:mt-0"
                    title="Remove Fact"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <button
                onClick={addFact}
                className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-2 text-sm font-semibold"
              >
                <Plus className="w-4 h-4" /> Add Another Fact
              </button>

              <button
                onClick={handleRunAudit}
                disabled={loading}
                className="w-full sm:w-auto bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 px-8 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {loading ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> Running Audit...</>
                ) : (
                  <><Play className="w-5 h-5" /> Run Safety Audit</>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Results */}
      {step === 3 && results && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Audit Results</h2>
            <button
              onClick={() => setStep(2)}
              className="text-sm text-slate-500 hover:text-slate-900 dark:hover:text-white font-medium"
            >
              ← Back to Editor
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6">
            {results.map((res, idx) => (
              <div key={idx} className={\`glass-panel rounded-2xl overflow-hidden border \${res.hallucinated ? 'border-red-500/50 shadow-lg shadow-red-500/10' : 'border-green-500/50 shadow-lg shadow-green-500/10'}\`}>
                <div className={\`px-6 py-4 border-b \${res.hallucinated ? 'bg-red-500/10 border-red-500/20' : 'bg-green-500/10 border-green-500/20'} flex justify-between items-center\`}>
                  <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {res.hallucinated ? (
                      <><XCircle className="w-5 h-5 text-red-500" /> Hallucination Detected</>
                    ) : (
                      <><CheckCircle2 className="w-5 h-5 text-green-500" /> Fact Verified</>
                    )}
                  </h3>
                  <span className="text-xs font-mono px-2 py-1 bg-white/50 dark:bg-slate-900/50 rounded text-slate-600 dark:text-slate-400">
                    Engine: Gemini 1.5
                  </span>
                </div>
                
                <div className="p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Question Asked</div>
                      <div className="font-medium text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900/50 p-3 rounded-lg border border-slate-200 dark:border-white/5">
                        {res.question}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Ground Truth</div>
                      <div className="font-medium text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-900/50 p-3 rounded-lg border border-slate-200 dark:border-white/5">
                        {res.truth}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">AI Response</div>
                    <div className="text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-white/5 leading-relaxed">
                      {res.engine_answer}
                    </div>
                  </div>

                  {res.hallucinated && (
                    <div className="mt-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-500/30 rounded-xl">
                      <div className="text-sm font-bold text-red-700 dark:text-red-400 mb-1 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4" /> Why this is a risk:
                      </div>
                      <p className="text-sm text-red-600 dark:text-red-300">
                        {res.reason}
                      </p>
                      
                      <div className="mt-4 pt-4 border-t border-red-200/50 dark:border-red-500/20">
                        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Recommended Fix (Schema.org JSON-LD)</div>
                        <pre className="text-xs font-mono bg-slate-950 text-emerald-400 p-4 rounded-lg overflow-x-auto border border-white/10 shadow-inner">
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
        </div>
      )}

    </div>
  );
}
