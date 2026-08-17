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
