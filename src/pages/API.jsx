import React, { useState, useEffect } from 'react';
import { 
  KeyRound, 
  Plus, 
  Trash2, 
  Copy, 
  CheckCircle2, 
  BookOpen
} from 'lucide-react';

export default function APIKeysPage() {
  const [keys, setKeys] = useState([]);
  const [keyName, setKeyName] = useState('');
  const [copiedKey, setCopiedKey] = useState(null);

  useEffect(() => {
    fetchKeys();
  }, []);

  const fetchKeys = async () => {
    const token = localStorage.getItem('geo_token');
    try {
      const res = await fetch('/api/keys/list', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setKeys(data);
      }
    } catch (err) {
      console.error('Failed to fetch keys:', err.message);
    }
  };

  const handleCreateKey = async (e) => {
    e.preventDefault();
    if (!keyName) return;

    const token = localStorage.getItem('geo_token');
    try {
      const res = await fetch('/api/keys/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ key_name: keyName })
      });

      const data = await res.json();
      if (res.ok) {
        setKeys([...keys, data]);
        setKeyName('');
      }
    } catch (err) {
      console.error('Failed to create key:', err.message);
    }
  };

  const copyToClipboard = (keyText) => {
    navigator.clipboard.writeText(keyText);
    setCopiedKey(keyText);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const apiDocs = [
    {
      method: 'POST',
      endpoint: '/api/journey/run',
      desc: 'Triggers a multi-engine GEO audit for a target brand site.',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer gopti_your_api_key'
      },
      body: JSON.stringify({ url: 'example.com' }, null, 2),
      response: JSON.stringify({
        geo_overall_score: 76,
        geo_traits: {
          technical_accessibility: 8.2,
          content_snippability: 7.5,
          semantic_relevance: 6.9,
          topical_authority: 8.0,
          brand_mentions: 7.4
        }
      }, null, 2)
    },
    {
      method: 'POST',
      endpoint: '/api/qa/generate',
      desc: 'Generates fact-checked Q&A pairs for a website.',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer gopti_your_api_key'
      },
      body: JSON.stringify({
        url: 'example.com',
        num_questions: 3,
        languages: ['english']
      }, null, 2),
      response: JSON.stringify({
        qa_pairs: [
          {
            question: "What core features does Example offer?",
            answer: "Example offers secure scaling, custom integrations, and optimized real-time visualizers.",
            category: "product",
            search_intent: "informational"
          }
        ]
      }, null, 2)
    }
  ];

  return (
    <div className="space-y-8 text-left">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <KeyRound className="w-8 h-8 text-primary" />
          Developer API Manager
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Generate secure tokens and integrate GEO OptiQA audit engines directly into your CI/CD pipelines.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
              Provision New Key
            </h3>

            <form onSubmit={handleCreateKey} className="flex gap-3">
              <input
                type="text"
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder="Key label (e.g. Staging Server)"
                className="flex-1 bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl py-2.5 px-4 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                className="bg-primary hover:bg-primary/95 text-white font-semibold text-xs px-4 rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Generate
              </button>
            </form>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
              Your API Keys
            </h3>

            {keys.length === 0 ? (
              <p className="text-xs text-slate-500 italic">No keys provisioned yet.</p>
            ) : (
              <div className="space-y-3">
                {keys.map((k, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-white/5 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">{k.key_name}</span>
                      <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/10">
                        {k.status}
                      </span>
                    </div>

                    <div className="flex gap-2 items-center">
                      <code className="flex-1 bg-slate-100 dark:bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/5 text-[10px] text-slate-800 dark:text-slate-300 font-mono truncate select-all">
                        {k.api_key}
                      </code>
                      <button
                        onClick={() => copyToClipboard(k.api_key)}
                        className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        {copiedKey === k.api_key ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-6 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              REST API Documentation
            </h3>

            <div className="space-y-6">
              {apiDocs.map((doc, idx) => (
                <div key={idx} className="space-y-3 border-b border-slate-200 dark:border-white/5 pb-6 last:border-b-0 last:pb-0">
                  <div className="flex items-center gap-2">
                    <span className="bg-primary/20 text-primary font-extrabold text-[10px] px-2 py-0.5 rounded border border-primary/20">
                      {doc.method}
                    </span>
                    <code className="text-xs font-mono font-bold text-slate-900 dark:text-white">{doc.endpoint}</code>
                  </div>

                  <p className="text-xs text-[#524C66] dark:text-slate-400">{doc.desc}</p>

                  <div className="grid md:grid-cols-2 gap-4 text-[10px]">
                    <div>
                      <span className="font-semibold text-slate-500 block mb-1">Payload Body</span>
                      <pre className="bg-slate-100 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-white/5 text-slate-700 dark:text-slate-300 font-mono overflow-x-auto">
                        {doc.body}
                      </pre>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500 block mb-1">JSON Response</span>
                      <pre className="bg-slate-100 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-white/5 text-slate-700 dark:text-slate-300 font-mono overflow-x-auto">
                        {doc.response}
                      </pre>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
