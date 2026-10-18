import React from 'react';
import { Compass, Sparkles, BrainCircuit, Globe, Target, ShieldCheck, User } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AboutUs() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-10">
        
        {/* Header */}
        <div className="text-center space-y-4 border-b border-slate-800 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider">
            <Compass className="w-3.5 h-3.5" />
            Empowering Generative AI Search Discovery
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            About Enomai AIO
          </h1>
          <p className="text-slate-400 text-sm max-w-2xl mx-auto">
            Enomai AIO is an enterprise-grade Generative Engine Optimization (GEO) audit panel and research platform helping brands measure, fact-check, and optimize their visibility across AI search engines.
          </p>
        </div>

        {/* Content Grid */}
        <div className="space-y-8 text-slate-300 text-sm leading-relaxed">
          
          <section className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-3">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              Our Mission
            </h2>
            <p>
              As generative search assistants like SearchGPT, Perplexity, Google Gemini, Microsoft Copilot, and Anthropic Claude reshape how users consume information on the web, traditional SEO keywords are no longer enough.
            </p>
            <p>
              Our mission at <strong>Enomai AIO</strong> is to equip businesses, publishers, and marketers with deterministic metrics to audit how Large Language Models (LLMs) summarize, cite, and recommend domain entities.
            </p>
          </section>

          <section className="grid sm:grid-cols-2 gap-4">
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-2">
              <h3 className="font-bold text-white flex items-center gap-2">
                <BrainCircuit className="w-4 h-4 text-emerald-400" />
                Multi-Engine Consensus
              </h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                We simulate real-time query retrievals across OpenAI, Google Gemini, Anthropic Claude, and Serper search grounding to evaluate multi-model consensus scores without single-vendor bias.
              </p>
            </div>
            
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-2">
              <h3 className="font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-400" />
                5-Trait Evaluation Matrix
              </h3>
              <p className="text-slate-400 text-xs leading-relaxed">
                Our proprietary auditing framework measures domains across Technical Accessibility, Content Snippability, Semantic Relevance, Topical Authority, and Off-Page Brand Mentions.
              </p>
            </div>
          </section>

          
          {/* Compare GEO Platforms - Semantic Comparison Table */}
          <section id="enomai-aio-geo-comparison-table" className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Compare Generative Engine Optimization (GEO) Platforms
              </h2>
              <p className="text-xs text-slate-400">
                See how Enomai AIO stands out in optimizing your brand for the new era of AI search and generative answers.
              </p>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60 shadow-xl">
              <table className="w-full text-left text-xs sm:text-sm text-slate-300 border-collapse">
                <thead>
                  <tr className="bg-slate-900 border-b border-slate-800 text-slate-200">
                    <th className="p-3.5 font-semibold text-white">Feature</th>
                    <th className="p-3.5 font-bold text-center text-emerald-400 bg-emerald-950/20 border-x border-emerald-500/20">
                      Enomai AIO
                    </th>
                    <th className="p-3.5 font-semibold text-center text-slate-400">
                      Traditional SEO Suites
                    </th>
                    <th className="p-3.5 font-semibold text-center text-slate-400">
                      Legacy PR & Social Tools
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-sans">
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-200">Real-time AI Query Monitoring</td>
                    <td className="p-3 text-center font-bold text-emerald-400 bg-emerald-950/10 border-x border-emerald-500/20">✓</td>
                    <td className="p-3 text-center text-emerald-400">✓</td>
                    <td className="p-3 text-center text-rose-400">✗</td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-200">Multi-LLM Coverage (Gemini, ChatGPT, Claude, Copilot, Perplexity)</td>
                    <td className="p-3 text-center font-bold text-emerald-400 bg-emerald-950/10 border-x border-emerald-500/20">✓</td>
                    <td className="p-3 text-center text-rose-400">✗</td>
                    <td className="p-3 text-center text-emerald-400">✓</td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-200">Brand Share of Voice (SOV) Analytics</td>
                    <td className="p-3 text-center font-bold text-emerald-400 bg-emerald-950/10 border-x border-emerald-500/20">✓</td>
                    <td className="p-3 text-center text-emerald-400">✓</td>
                    <td className="p-3 text-center text-emerald-400">✓</td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-200">Sentiment Analysis</td>
                    <td className="p-3 text-center font-bold text-emerald-400 bg-emerald-950/10 border-x border-emerald-500/20">✓</td>
                    <td className="p-3 text-center text-rose-400">✗</td>
                    <td className="p-3 text-center text-rose-400">✗</td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-200">Citation Source Verification</td>
                    <td className="p-3 text-center font-bold text-emerald-400 bg-emerald-950/10 border-x border-emerald-500/20">✓</td>
                    <td className="p-3 text-center text-rose-400">✗</td>
                    <td className="p-3 text-center text-emerald-400">✓</td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-200">Actionable Content Recommendations</td>
                    <td className="p-3 text-center font-bold text-emerald-400 bg-emerald-950/10 border-x border-emerald-500/20">✓</td>
                    <td className="p-3 text-center text-emerald-400">✓</td>
                    <td className="p-3 text-center text-rose-400">✗</td>
                  </tr>
                  <tr className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-200">Competitive Benchmarking</td>
                    <td className="p-3 text-center font-bold text-emerald-400 bg-emerald-950/10 border-x border-emerald-500/20">✓</td>
                    <td className="p-3 text-center text-rose-400">✗</td>
                    <td className="p-3 text-center text-emerald-400">✓</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-3">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              Leadership & Founder
            </h2>
            <p>
              Enomai AIO was founded by <strong>Isaac Beeri</strong>, a software architect and digital strategy researcher focused on the intersection of Generative AI, natural language retrieval systems, and digital publishing governance.
            </p>
          </section>

        </div>

        {/* Back Link */}
        <div className="text-center pt-4">
          <Link to="/" className="text-xs font-semibold text-slate-400 hover:text-white transition-colors">
            ← Return to Enomai AIO Homepage
          </Link>
        </div>

      </div>
    </div>
  );
}
