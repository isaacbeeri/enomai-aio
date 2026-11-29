import React from 'react';
import { Compass, BrainCircuit, ShieldCheck, User, Check, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import Footer from '../components/Footer';

export default function AboutUs() {
  return (
    <div className="min-h-screen bg-[#FAF8FF] dark:bg-[#0D0A1A] text-[#141026] dark:text-slate-100 flex flex-col font-sans">
      <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#130F24]/90 backdrop-blur-md border-b border-[#EFEAF8] dark:border-white/10 px-4 sm:px-6 flex items-center">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Enomai AIO Logo" width="28" height="28" className="w-7 h-7 rounded-lg object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <span className="font-extrabold text-base tracking-tight text-[#141026] dark:text-white">
              Enomai<span className="text-[#8B5CF6]">AIO</span>
            </span>
          </Link>
          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#524C66] dark:text-slate-300">
            <Link to="/" className="hover:text-[#7C3AED] transition-colors">Home</Link>
            <Link to="/help" className="hover:text-[#7C3AED] transition-colors">Docs</Link>
            <Link to="/research/state-of-geo-2024" className="hover:text-[#7C3AED] transition-colors">Research</Link>
            <Link to="/blog" className="hover:text-[#7C3AED] transition-colors">Blog</Link>
          </nav>
          <Link to="/" className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs shadow-sm transition-colors">
            Open Platform
          </Link>
        </div>
      </header>

      <main className="flex-1 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto space-y-10">

          {/* Header */}
          <div className="text-center space-y-4 border-b border-[#EFEAF8] dark:border-white/10 pb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4ECFD] dark:bg-purple-900/30 border border-[#E9DDFB] dark:border-purple-700/40 text-[#7C3AED] dark:text-purple-300 text-xs font-bold uppercase tracking-wider">
              <Compass className="w-3.5 h-3.5" />
              Empowering Generative AI Search Discovery
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#141026] dark:text-white tracking-tight">
              About Enomai AIO
            </h1>
            <p className="text-[#524C66] dark:text-slate-400 text-sm sm:text-base max-w-2xl mx-auto">
              Enomai AIO is an enterprise-grade Generative Engine Optimization (GEO) audit panel and research platform helping brands measure, fact-check, and optimize their visibility across AI search engines.
            </p>
          </div>

          {/* Content Grid */}
          <div className="space-y-8 text-[#524C66] dark:text-slate-300 text-sm leading-relaxed">

            <section className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 sm:p-7 shadow-sm space-y-3">
              <h2 className="text-xl font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#7C3AED]" />
                Our Mission
              </h2>
              <p>
                As generative search assistants like SearchGPT, Perplexity, Google Gemini, Microsoft Copilot, and Anthropic Claude reshape how users consume information on the web, traditional SEO keywords are no longer enough.
              </p>
              <p>
                Our mission at <strong className="text-[#141026] dark:text-white">Enomai AIO</strong> is to equip businesses, publishers, and marketers with deterministic metrics to audit how Large Language Models (LLMs) summarize, cite, and recommend domain entities.
              </p>
            </section>

            <section className="grid sm:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-2">
                <h3 className="font-bold text-[#141026] dark:text-white flex items-center gap-2">
                  <BrainCircuit className="w-4 h-4 text-[#7C3AED]" />
                  Multi-Engine Consensus
                </h3>
                <p className="text-[#524C66] dark:text-slate-400 text-xs leading-relaxed">
                  We combine model-memory API probes across OpenAI, Google Gemini, and Anthropic Claude with static HTML &amp; schema analysis (plus search grounding where configured) to evaluate multi-model consensus without single-vendor bias.
                </p>
              </div>

              <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-2">
                <h3 className="font-bold text-[#141026] dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#B55FA8]" />
                  5-Trait Evaluation Matrix
                </h3>
                <p className="text-[#524C66] dark:text-slate-400 text-xs leading-relaxed">
                  Our proprietary auditing framework measures domains across Technical Accessibility, Content Snippability, Semantic Relevance, Topical Authority, and Off-Page Brand Mentions.
                </p>
              </div>
            </section>

            {/* Compare GEO Platforms - Semantic Comparison Table */}
            <section id="enomai-aio-geo-comparison-table" className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-[#141026] dark:text-white tracking-tight">
                  Compare Generative Engine Optimization (GEO) Platforms
                </h2>
                <p className="text-xs text-[#524C66] dark:text-slate-400">
                  See how Enomai AIO stands out in optimizing your brand for the new era of AI search and generative answers.
                </p>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E9DDFB] dark:border-white/10 bg-white dark:bg-[#130F24] shadow-sm">
                <table className="w-full text-left text-xs sm:text-sm text-[#524C66] dark:text-slate-300 border-collapse">
                  <thead>
                    <tr className="bg-[#F7F3FE] dark:bg-slate-800/80 border-b border-[#EFEAF8] dark:border-white/10 text-[#141026] dark:text-slate-100">
                      <th className="p-3.5 font-bold">Feature</th>
                      <th className="p-3.5 font-extrabold text-center text-[#5B21B6] dark:text-purple-300 bg-[#F4ECFD] dark:bg-purple-950/40 border-x border-[#E9DDFB] dark:border-white/10">
                        Enomai AIO
                      </th>
                      <th className="p-3.5 font-semibold text-center text-[#524C66] dark:text-slate-400">
                        Traditional SEO Suites
                      </th>
                      <th className="p-3.5 font-semibold text-center text-[#524C66] dark:text-slate-400">
                        Legacy PR &amp; Social Tools
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAF8] dark:divide-white/5 font-sans">
                    {[
                      ['Multi-Model AI Prompt Probes', true, true, false],
                      ['Multi-LLM Coverage (Gemini, ChatGPT, Claude, Copilot Benchmark)', true, false, true],
                      ['Brand Share of Voice (SOV) Analytics', true, true, true],
                      ['Sentiment Analysis', true, false, false],
                      ['Citation Source Verification', true, false, true],
                      ['Actionable Content Recommendations', true, true, false],
                      ['Competitive Benchmarking', true, false, true],
                    ].map(([feat, enomaiHas, seoHas, prHas], idx) => (
                      <tr key={idx} className="hover:bg-[#FAF8FF] dark:hover:bg-white/5 transition-colors">
                        <td className="p-3 font-medium text-[#141026] dark:text-slate-200">{feat}</td>
                        <td className="p-3 text-center bg-[#F4ECFD]/55 dark:bg-purple-950/20 border-x border-[#E9DDFB] dark:border-white/10">
                          {enomaiHas ? <Check className="w-4 h-4 text-[#7C3AED] dark:text-purple-400 inline-block stroke-[3]" /> : <X className="w-4 h-4 text-rose-400 inline-block" />}
                        </td>
                        <td className="p-3 text-center">
                          {seoHas ? <Check className="w-4 h-4 text-emerald-600 inline-block" /> : <X className="w-4 h-4 text-rose-400 inline-block" />}
                        </td>
                        <td className="p-3 text-center">
                          {prHas ? <Check className="w-4 h-4 text-emerald-600 inline-block" /> : <X className="w-4 h-4 text-rose-400 inline-block" />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 sm:p-7 shadow-sm space-y-3">
              <h2 className="text-xl font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                <User className="w-5 h-5 text-[#7C3AED]" />
                Leadership &amp; Founder
              </h2>
              <p>
                Enomai AIO was founded by <strong className="text-[#141026] dark:text-white">Isaac Beeri</strong>, a software architect and digital strategy researcher focused on the intersection of Generative AI, natural language retrieval systems, and digital publishing governance.
              </p>
            </section>
          </div>

          {/* Back Link */}
          <div className="text-center pt-4">
            <Link to="/" className="text-xs font-bold text-[#7C3AED] hover:underline transition-colors">
              &larr; Return to Enomai AIO Homepage
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
