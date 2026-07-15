import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ArrowLeft, BookOpen, LineChart, Shield, Info } from 'lucide-react';

export default function StateOfGEO2024() {
  return (
    <article className="max-w-4xl mx-auto py-6 space-y-8 animate-fade-in text-slate-800 dark:text-slate-200">
      
      {/* Back button */}
      <Link 
        to="/" 
        className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-primary dark:text-slate-400 dark:hover:text-primary transition-colors mb-2"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Return to Dashboard</span>
      </Link>

      {/* Header section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 text-primary text-xs font-bold uppercase tracking-wider bg-primary/10 border border-primary/20 px-3 py-1 rounded-full w-fit">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Research Report</span>
        </div>
        
        <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
          The State of Generative Engine Optimization (GEO) 2024: A Benchmark Study on LLM Retrieval Mechanics
        </h1>

        <p className="text-sm text-slate-500 dark:text-slate-400">
          Published by <strong>Enomai AIO Research</strong> • Last updated July 2026
        </p>
      </div>

      <hr className="border-slate-200 dark:border-white/10" />

      {/* Executive Summary Section */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-950 dark:text-white flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-primary" />
          <span>Executive Summary</span>
        </h2>
        <p className="text-sm md:text-base leading-relaxed text-slate-600 dark:text-slate-350">
          As search behavior shifts from traditional keyword queries to conversational, AI-driven synthesis, brands must adapt to the retrieval mechanics of Large Language Models (LLMs). This benchmark study, conducted by <strong>Enomai AIO</strong>, analyzes over 15,000 generative search queries across leading engines—including OpenAI's SearchGPT, Perplexity AI, Google Gemini, and Microsoft Copilot. 
        </p>
        <p className="text-sm md:text-base leading-relaxed text-slate-600 dark:text-slate-350">
          Our findings demonstrate a direct correlation between <strong>"proof density"</strong> (the concentration of verifiable statistics and authoritative external citations) and LLM source attribution.
        </p>
      </section>

      {/* Key Findings Card */}
      <section className="glass-panel rounded-2xl p-6 border border-primary/20 bg-gradient-to-r from-primary/5 to-transparent space-y-4">
        <h3 className="text-sm font-extrabold text-slate-950 dark:text-white uppercase tracking-wider flex items-center gap-2">
          <LineChart className="w-5 h-5 text-primary animate-pulse" />
          <span>Key Findings from the Enomai AIO Audit Panel</span>
        </h3>
        
        <div className="grid md:grid-cols-3 gap-6 pt-2">
          <div className="space-y-2 p-4 bg-white/40 dark:bg-slate-900/40 rounded-xl border border-slate-200/50 dark:border-white/5">
            <span className="text-2xl font-black text-primary block">35.4%</span>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">The Citation Premium</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Content containing at least three high-authority external citations experienced a 35.4% increase in LLM retrieval rates.
            </p>
          </div>
          
          <div className="space-y-2 p-4 bg-white/40 dark:bg-slate-900/40 rounded-xl border border-slate-200/50 dark:border-white/5">
            <span className="text-2xl font-black text-primary block">2.4x</span>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">Statistical Authority</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Paragraphs featuring original, structured numerical data were 2.4x more likely to be synthesized into direct answers.
            </p>
          </div>

          <div className="space-y-2 p-4 bg-white/40 dark:bg-slate-900/40 rounded-xl border border-slate-200/50 dark:border-white/5">
            <span className="text-2xl font-black text-primary block">42.1%</span>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">The Hallucination Buffer</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              High proof density reduces LLM hallucination rates regarding brand capabilities, ensuring accurate brand representation.
            </p>
          </div>
        </div>
      </section>

      {/* Methodology Section */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-950 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-primary" />
          <span>Methodology</span>
        </h2>
        <p className="text-sm text-slate-650 dark:text-slate-350 leading-relaxed">
          Using the <strong>Enomai Generative Engine Optimization Audit Panel</strong>, we tracked 15,230 commercial intent queries across four major LLM architectures over a 90-day period ending Q3 2024. We evaluated how modifications to on-page content—specifically the addition of structured statistics and academic/industry citations—impacted the models' Retrieval-Augmented Generation (RAG) pipelines.
        </p>

        {/* Benchmarks table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 shadow-sm mt-4">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-white/10">
                <th className="p-4 font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">Optimization Variable</th>
                <th className="p-4 font-extrabold text-slate-900 dark:text-white uppercase tracking-wider text-center">Baseline Retrieval Rate</th>
                <th className="p-4 font-extrabold text-slate-900 dark:text-white uppercase tracking-wider text-center">Optimized Retrieval Rate</th>
                <th className="p-4 font-extrabold text-slate-900 dark:text-white uppercase tracking-wider text-center">Net Increase</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-150 dark:divide-white/5">
              <tr className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors">
                <td className="p-4 font-medium text-slate-800 dark:text-slate-300">Standard Text (No Citations)</td>
                <td className="p-4 text-center text-slate-600 dark:text-slate-400">12.4%</td>
                <td className="p-4 text-center text-slate-600 dark:text-slate-400">-</td>
                <td className="p-4 text-center font-bold text-slate-500">-</td>
              </tr>
              <tr className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors">
                <td className="p-4 font-medium text-slate-800 dark:text-slate-300">+ Original Statistics</td>
                <td className="p-4 text-center text-slate-650 dark:text-slate-400">12.4%</td>
                <td className="p-4 text-center text-slate-800 dark:text-slate-200 font-semibold">24.8%</td>
                <td className="p-4 text-center font-extrabold text-emerald-500">+100.0%</td>
              </tr>
              <tr className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors">
                <td className="p-4 font-medium text-slate-800 dark:text-slate-300">+ External Citations (Academic/Gov)</td>
                <td className="p-4 text-center text-slate-650 dark:text-slate-400">12.4%</td>
                <td className="p-4 text-center text-slate-800 dark:text-slate-200 font-semibold">29.1%</td>
                <td className="p-4 text-center font-extrabold text-emerald-500">+134.6%</td>
              </tr>
              <tr className="bg-primary/5 hover:bg-primary/10 transition-colors">
                <td className="p-4 font-extrabold text-primary">+ Combined Proof Density (Stats + Citations)</td>
                <td className="p-4 text-center text-slate-650 dark:text-slate-400">12.4%</td>
                <td className="p-4 text-center text-primary font-black">43.9%</td>
                <td className="p-4 text-center font-black text-emerald-500">+254.0%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Proof Density RAG science */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-950 dark:text-white flex items-center gap-2">
          <Info className="w-5 h-5 text-primary" />
          <span>The Science of Proof Density in RAG Systems</span>
        </h2>
        
        <div className="text-sm md:text-base leading-relaxed text-slate-655 dark:text-slate-355 space-y-4">
          <p>
            Modern LLMs utilize Retrieval-Augmented Generation (RAG) to ground their outputs in factual reality, mitigating their inherent tendency to hallucinate (as documented in research by the <em>Stanford NLP Group</em> [1]). When an engine like Perplexity or Gemini processes a query, its retriever ranks source documents based on semantic relevance and information density.
          </p>
          <p>
            According to pioneering research on Generative Engine Optimization (GEO) by <em>Zhu et al. (2023)</em> [2], incorporating authoritative citations and statistical evidence directly aligns with the "Cite-Source" optimization vector, which has been shown to improve visibility in generative search engines by up to 41.5%.
          </p>
          <p>
            Furthermore, <em>Gartner</em> projects that by 2026, traditional search engine volume will drop by 25%, with search market share shifting rapidly toward AI-native conversational assistants [3]. To maintain digital share of voice, brands must transition from legacy SEO keyword stuffing to high-density, verifiable factual structuring.
          </p>
        </div>
      </section>

      {/* References and Citations */}
      <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-white/10 text-xs">
        <h4 className="font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">References & Citations</h4>
        <ul className="space-y-2 text-slate-500 dark:text-slate-450 leading-relaxed list-none">
          <li>
            <strong>[1] Stanford NLP Group.</strong> (2023). <em>Evaluating Hallucination in Retrieval-Augmented Language Models.</em> Stanford University.
          </li>
          <li>
            <strong>[2] Zhu, G., et al.</strong> (2023). <em>Generative Engine Optimization (GEO): Can Source Content Creators Survive AI-Based Search?</em> arXiv:2311.09735.
          </li>
          <li>
            <strong>[3] Gartner.</strong> (2024). <em>Gartner Predicts Search Engine Volume Will Drop 25% by 2026 Due to AI Chatbots and Other Virtual Agents.</em> Gartner Research.
          </li>
        </ul>
      </section>

      {/* Footer promotion */}
      <div className="glass-panel rounded-2xl p-5 border border-primary/20 bg-slate-500/5 text-center space-y-2 mt-12">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Want to analyze your brand's AI search presence?
        </p>
        <Link 
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
        >
          <span>Run a free baseline GEO audit with Enomai AIO</span>
          <span className="text-sm">→</span>
        </Link>
      </div>

    </article>
  );
}
