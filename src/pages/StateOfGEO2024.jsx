import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ArrowLeft, Loader2, Calendar, FileText } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { useAuth } from '../App';

export default function StateOfGEO2024() {
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchLatestReport() {
      try {
        const token = localStorage.getItem('geo_token');
        const response = await fetch('/api/research/latest', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP ${response.status}: Failed to fetch research report`);
        }
        const data = await response.json();
        setReport(data);
      } catch (err) {
        console.error(err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    fetchLatestReport();
  }, []);

  return (
    <article className="max-w-4xl mx-auto py-6 space-y-8 animate-fade-in text-[#141026] dark:text-slate-200 text-left">

      {/* Back button */}
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-xs font-bold text-[#7C3AED] hover:underline transition-colors mb-2"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{user ? 'Return to Dashboard' : 'Return to Home Page'}</span>
      </Link>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-[#7C3AED]" />
          <p className="text-xs text-[#6E6585] dark:text-slate-400 font-bold uppercase tracking-wider">
            Research Agent scanning web &amp; synthesizing latest insights...
          </p>
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs flex items-center gap-3">
          <FileText className="w-5 h-5 shrink-0" />
          <div>
            <strong>Error Loading Research Report:</strong> {error}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-3xl p-6 sm:p-10 shadow-sm space-y-6">
          {/* Header section */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-[#7C3AED] dark:text-purple-300 text-xs font-bold uppercase tracking-wider bg-[#F4ECFD] dark:bg-purple-900/30 border border-[#E9DDFB] dark:border-purple-700/40 px-3 py-1 rounded-full w-fit">
              <Sparkles className="w-3.5 h-3.5" />
              <span>GEO Research Report</span>
            </div>

            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#141026] dark:text-white leading-tight">
              {report.title}
            </h1>

            <div className="flex items-center gap-2 text-xs text-[#6E6585] dark:text-slate-400 font-semibold">
              <Calendar className="w-3.5 h-3.5 text-[#7C3AED]" />
              <span>Published by Enomai AIO Agent &bull; Updated: {new Date(report.created_at + ' UTC').toLocaleDateString()}</span>
            </div>
          </div>

          <hr className="border-[#EFEAF8] dark:border-white/10" />

          {/* Render Markdown Content with Custom Styling Components */}
          <ReactMarkdown
            components={{
              h1: ({node, ...props}) => <h1 className="hidden" {...props} />,
              h2: ({node, ...props}) => <h2 className="text-xl font-extrabold text-[#141026] dark:text-white flex items-center gap-2 mt-8 mb-4 border-b border-[#EFEAF8] dark:border-white/10 pb-2" {...props} />,
              h3: ({node, ...props}) => <h3 className="text-sm font-bold text-[#141026] dark:text-white mt-6 mb-3" {...props} />,
              p: ({node, ...props}) => <p className="text-sm md:text-base leading-relaxed text-[#524C66] dark:text-slate-300 mb-4" {...props} />,
              ul: ({node, ...props}) => <ul className="list-disc pl-6 space-y-2 text-xs md:text-sm text-[#524C66] dark:text-slate-300 mb-4" {...props} />,
              ol: ({node, ...props}) => <ol className="list-decimal pl-6 space-y-2 text-xs md:text-sm text-[#524C66] dark:text-slate-300 mb-4" {...props} />,
              li: ({node, ...props}) => <li className="leading-relaxed" {...props} />,
              table: ({node, ...props}) => <div className="overflow-x-auto rounded-xl border border-[#EAE2F8] dark:border-white/10 shadow-sm my-6"><table className="w-full text-left border-collapse text-xs" {...props} /></div>,
              thead: ({node, ...props}) => <thead className="bg-[#F7F3FE] dark:bg-slate-900 border-b border-[#EFEAF8] dark:border-white/10" {...props} />,
              tbody: ({node, ...props}) => <tbody className="divide-y divide-[#EFEAF8] dark:divide-white/5" {...props} />,
              tr: ({node, ...props}) => <tr className="hover:bg-[#FAF8FF] dark:hover:bg-white/5 transition-colors" {...props} />,
              th: ({node, ...props}) => <th className="p-4 font-extrabold text-[#141026] dark:text-white uppercase tracking-wider" {...props} />,
              td: ({node, ...props}) => <td className="p-4 font-medium text-[#524C66] dark:text-slate-300" {...props} />,
              a: ({node, ...props}) => <a className="text-[#7C3AED] hover:underline font-bold" target="_blank" rel="noopener noreferrer" {...props} />,
              blockquote: ({node, ...props}) => <blockquote className="border-l-4 border-[#7C3AED] pl-4 italic text-[#6E6585] dark:text-slate-400 my-4" {...props} />
            }}
          >
            {report.content}
          </ReactMarkdown>

          {/* Footer promotion */}
          <div className="rounded-2xl p-5 border border-[#E9DDFB] dark:border-white/10 bg-[#FAF8FF] dark:bg-white/5 text-center space-y-2 mt-10">
            <p className="text-xs text-[#524C66] dark:text-slate-400">
              Want to analyze your brand&apos;s AI search presence?
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7C3AED] hover:underline"
            >
              <span>Run a free baseline GEO audit with Enomai AIO</span>
              <span className="text-sm">&rarr;</span>
            </Link>
          </div>
        </div>
      )}

    </article>
  );
}
