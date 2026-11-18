import React from 'react';
import { Link } from 'react-router-dom';
import { BrainCircuit, Compass, Layers, ArrowRight, HelpCircle, Shield, History, Coins, Mail, MessageSquare, Heart } from 'lucide-react';
import { useAuth } from '../App';

export default function Home() {
  const { user } = useAuth();

  const features = [
    {
      name: 'Q&A Workspace',
      description: 'Generate fact-checked Q&As targeted to satisfy generative engine retrieval indices. Distribute questions evenly across multiple target languages and export structured FAQ Schema markups.',
      path: '/qa',
      icon: BrainCircuit,
      color: 'from-violet-500/20 to-purple-500/20',
      borderColor: 'border-violet-500/30',
      hoverGlow: 'shadow-violet-500/10',
      badge: 'Start here'
    },
    {
      name: 'GEO Journey',
      description: 'Perform multi-model verification audits to measure accessibility and authority scorecards. Instantly evaluate content snippability, topical authority, and semantic relevance.',
      path: '/journey',
      icon: Compass,
      color: 'from-blue-500/20 to-cyan-500/20',
      borderColor: 'border-blue-500/30',
      hoverGlow: 'shadow-blue-500/10',
      badge: 'Audit brand'
    }
  ];

  return (
    <div className="space-y-10 text-left max-w-6xl mx-auto">
      {/* Hero Welcome Section */}      <section aria-labelledby="hero-heading" className="relative overflow-hidden rounded-3xl p-8 md:p-12 glass-panel border border-white/5 bg-gradient-to-r from-primary/10 via-transparent to-transparent">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-6">
            <Shield className="w-3 h-3" /> Welcome Back, {user?.username || 'User'}
          </span>
          <h1 id="hero-heading" className="text-4xl md:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
            Optimize your brand for the <span className="bg-gradient-to-r from-violet-500 to-indigo-500 bg-clip-text text-transparent">AI Search Era</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base mt-4 leading-relaxed">
            Enomai AIO helps you audit, simulate, and optimize your website visibility across major search engines. Analyze visibility scorecards, track competitor citation index, and generate verified FAQ schemas.
          </p>
        </div>
        {/* Subtle background glows */}        <div className="absolute right-0 bottom-0 w-80 h-80 bg-primary/5 rounded-full blur-3xl -z-10" />      </section>

      {/* Main Features Grid */}      <section aria-labelledby="core-modules-heading" className="space-y-6">
        <div>
          <h2 id="core-modules-heading" className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Core Modules
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Select a workspace parameters card below to start your Generative Engine Optimization.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <Link
                key={feat.name}
                to={feat.path}
                className={`group relative flex flex-col justify-between p-6 rounded-2xl glass-panel border border-slate-200 dark:border-white/5 bg-gradient-to-br ${feat.color} hover:scale-[1.02] hover:${feat.hoverGlow} transition-all duration-300`}
              >
                <div className="space-y-4">
                  <div className="flex justify-between items-start">
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-primary group-hover:scale-110 transition-transform">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-white/20 dark:bg-black/20 text-slate-700 dark:text-slate-300">
                      {feat.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-primary transition-colors">
                      {feat.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold text-primary mt-6 group-hover:translate-x-1 transition-transform">
                  <span>Enter Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Support Section */}
      <div className="grid md:grid-cols-2 gap-6 pt-4">
        <Link
          to="/help"
          className="flex gap-4 p-5 rounded-2xl glass-panel border border-slate-200 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
        >
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 h-fit">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Help & System Documentation</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Read our multi-language guides, FAQ documentations, and platform specifications.
            </p>
          </div>
        </Link>

        <Link
          to="/history"
          className="flex gap-4 p-5 rounded-2xl glass-panel border border-slate-200 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
        >
          <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 h-fit">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Audit History Records</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Browse your previously ran GEO Journey Audits and access exported reports.
            </p>
          </div>
        </Link>
      </div>

      {/* Footer */}
      <footer role="contentinfo" className="w-full mt-12 pt-8 pb-4 border-t border-slate-200/50 dark:border-white/5 flex flex-col md:flex-row items-center justify-between gap-4 relative z-10">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="Enomai AIO - Generative Engine Optimization Platform Logo" width="24" height="24" loading="lazy" decoding="async" className="w-6 h-6 rounded object-contain shrink-0" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Enomai AIO</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {/* Partnership Badge with Tooltip Balloon */}
          <div className="relative group flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 dark:bg-white/5 border border-slate-200/50 dark:border-white/5 cursor-pointer transition-colors hover:bg-slate-100 dark:hover:bg-white/10 select-none">
            <img src="/score-logo.png" alt="Score-Worldwide - Enomai AIO Strategic Partner Logo" width="53" height="14" loading="lazy" decoding="async" className="h-3.5 object-contain" />
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Enomai is a proud partner of{' '}
              <a 
                href="https://www.score-worldwide.com/" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-primary hover:underline font-bold"
                onClick={(e) => e.stopPropagation()}
              >
                Score-Worldwide
              </a>
            </span>
            
            {/* Tooltip Balloon */}
            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 w-80 p-3 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md border border-slate-200/50 dark:border-white/15 rounded-xl shadow-2xl opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 transition-all duration-300 ease-out z-50 text-left">
              <p className="text-[11px] leading-relaxed text-slate-200 font-medium">
                Ranking well in Google, Gemini, and ChatGPT is possible when your web pages meet the right criteria. This works up to a certain point, and then your web pages get stuck. From this point on, it is important that you get high-quality, but above all relevant, backlinks that point to your web pages.
              </p>
              <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900/95 dark:border-t-slate-950/95"></div>
            </div>
          </div>

          <a
          href="https://www.jgive.com/new/en/cad/charity-organizations/4565"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 dark:bg-white/5 border border-slate-200/50 dark:border-white/5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-primary hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
        >
          <Heart className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          <span>Donate to the Wolfson Medical Center</span>
        </a>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <a href="mailto:isaacb@teddybear.today" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            <span>isaacb@teddybear.today</span>
          </a>
          <a href="https://wa.me/19406042799" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp Support</span>
          </a>
        </div>
      </footer>
    </div>
  );
}

