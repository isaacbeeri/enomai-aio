import React from 'react';
import { Link } from 'react-router-dom';
import { BrainCircuit, Compass, ArrowRight, HelpCircle, Shield, History, Mail, MessageSquare, Heart } from 'lucide-react';
import { useAuth } from '../App';

export default function Home() {
  const { user } = useAuth();

  const features = [
    {
      name: 'Q&A Workspace',
      description: 'Generate fact-checked Q&As targeted to satisfy generative engine retrieval indices. Distribute questions evenly across multiple target languages and export structured FAQ Schema markups.',
      path: '/qa',
      icon: BrainCircuit,
      iconBg: 'bg-[#F4ECFD] dark:bg-purple-900/40 text-[#7C3AED] dark:text-purple-300 border-[#E9DDFB] dark:border-purple-700/40',
      badgeBg: 'bg-[#F4ECFD] dark:bg-purple-900/40 text-[#6D28D9] dark:text-purple-300 border-[#E9DDFB] dark:border-purple-700/40',
      badge: 'Start here'
    },
    {
      name: 'GEO Journey',
      description: 'Perform multi-model verification audits to measure accessibility and authority scorecards. Instantly evaluate content snippability, topical authority, and semantic relevance.',
      path: '/journey',
      icon: Compass,
      iconBg: 'bg-[#FCEEF8] dark:bg-fuchsia-950/40 text-[#B55FA8] dark:text-fuchsia-300 border-[#F3D7EC] dark:border-fuchsia-700/40',
      badgeBg: 'bg-[#FCEEF8] dark:bg-fuchsia-950/40 text-[#9D3B8E] dark:text-fuchsia-300 border-[#F3D7EC] dark:border-fuchsia-700/40',
      badge: 'Audit brand'
    }
  ];

  return (
    <div className="space-y-8 text-left max-w-6xl mx-auto">
      {/* Hero Welcome Section */}
      <section aria-labelledby="hero-heading" className="relative overflow-hidden rounded-3xl glass-panel">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#7C3AED] via-[#9D4EDD] to-[#B55FA8]" />
        <div className="p-8 md:p-11 relative z-10 max-w-3xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#F4ECFD] dark:bg-purple-900/40 text-[#6D28D9] dark:text-purple-300 border border-[#E9DDFB] dark:border-purple-700/40 mb-5">
            <Shield className="w-3.5 h-3.5 text-[#7C3AED]" /> Welcome Back, {user?.username || 'User'}
          </span>
          <h1 id="hero-heading" className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[#141026] dark:text-white tracking-tight leading-tight">
            Optimize your brand for the{' '}
            <span className="bg-gradient-to-r from-[#7C3AED] via-[#9D4EDD] to-[#B55FA8] bg-clip-text text-transparent">
              AI Search Era
            </span>
          </h1>
          <p className="text-[#524C66] dark:text-slate-400 text-sm sm:text-base mt-4 leading-relaxed max-w-2xl">
            Enomai AIO helps you audit, simulate, and optimize your website visibility across major search engines. Analyze visibility scorecards, evaluate knowledge graph grounding, and generate verified FAQ schemas.
          </p>
        </div>
        <div className="absolute right-0 bottom-0 w-72 h-72 bg-gradient-to-tl from-[#B55FA8]/10 to-[#7C3AED]/5 rounded-full blur-3xl pointer-events-none" />
      </section>

      {/* Main Features Grid */}
      <section aria-labelledby="core-modules-heading" className="space-y-5">
        <div>
          <h2 id="core-modules-heading" className="text-xl font-extrabold text-[#141026] dark:text-white tracking-tight">
            Core Modules
          </h2>
          <p className="text-xs text-[#6E6585] dark:text-slate-400 mt-1">
            Select a workspace below to start your Generative Engine Optimization workflow.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <Link
                key={feat.name}
                to={feat.path}
                className="group relative flex flex-col justify-between p-6 rounded-2xl glass-panel glass-panel-hover hover:-translate-y-0.5 transition-all duration-300"
              >
                <div className="space-y-4">
                  <div className="flex justify-between items-start">
                    <div className={`p-3 rounded-xl border ${feat.iconBg} group-hover:scale-105 transition-transform`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className={`text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-full border ${feat.badgeBg}`}>
                      {feat.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold text-[#141026] dark:text-white group-hover:text-[#7C3AED] transition-colors">
                      {feat.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#524C66] dark:text-slate-400 mt-2 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7C3AED] dark:text-purple-400 mt-6 group-hover:translate-x-1 transition-transform">
                  <span>Enter Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Support Section */}
      <div className="grid md:grid-cols-2 gap-6 pt-2">
        <Link
          to="/help"
          className="flex gap-4 p-5 rounded-2xl glass-panel glass-panel-hover"
        >
          <div className="p-2.5 rounded-xl bg-[#F4ECFD] dark:bg-purple-900/30 text-[#7C3AED] dark:text-purple-300 h-fit">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#141026] dark:text-white">Help &amp; System Documentation</h3>
            <p className="text-xs text-[#524C66] dark:text-slate-400 mt-1 leading-relaxed">
              Read our multi-language guides, FAQ documentation, and platform specifications.
            </p>
          </div>
        </Link>

        <Link
          to="/history"
          className="flex gap-4 p-5 rounded-2xl glass-panel glass-panel-hover"
        >
          <div className="p-2.5 rounded-xl bg-[#FCEEF8] dark:bg-fuchsia-950/30 text-[#B55FA8] dark:text-fuchsia-300 h-fit">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#141026] dark:text-white">Audit History Records</h3>
            <p className="text-xs text-[#524C66] dark:text-slate-400 mt-1 leading-relaxed">
              Browse your previously run GEO Journey Audits and download exported deliverables.
            </p>
          </div>
        </Link>
      </div>

      {/* Footer */}
      <footer role="contentinfo" className="w-full mt-10 pt-8 pb-4 border-t border-[#EFEAF8] dark:border-white/10 flex flex-col md:flex-row items-center justify-between gap-4 relative z-10">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="Enomai AIO - Generative Engine Optimization Platform Logo" width="24" height="24" loading="lazy" decoding="async" className="w-6 h-6 rounded object-contain shrink-0" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          <span className="text-xs font-extrabold text-[#141026] dark:text-slate-200">Enomai AIO</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {/* Partnership Badge with Tooltip Balloon */}
          <div className="relative group flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-white/5 border border-[#E9DDFB] dark:border-white/10 cursor-pointer transition-colors hover:bg-[#F4ECFD] dark:hover:bg-white/10 select-none">
            <img src="/score-logo.png" alt="Score-Worldwide - Enomai AIO Strategic Partner Logo" width="53" height="14" loading="lazy" decoding="async" className="h-3.5 object-contain" />
            <span className="text-[11px] font-medium text-[#524C66] dark:text-slate-300">
              Enomai is a proud partner of{' '}
              <a
                href="https://www.score-worldwide.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#7C3AED] hover:underline font-bold"
                onClick={(e) => e.stopPropagation()}
              >
                Score-Worldwide
              </a>
            </span>

            {/* Tooltip Balloon */}
            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 w-80 p-3 bg-[#141026] border border-[#E9DDFB]/20 rounded-xl shadow-2xl opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 transition-all duration-300 ease-out z-50 text-left">
              <p className="text-[11px] leading-relaxed text-white font-medium">
                Ranking well in Google, Gemini, and ChatGPT is possible when your web pages meet the right criteria. This works up to a certain point, and then your web pages get stuck. From this point on, it is important that you get high-quality, but above all relevant, backlinks that point to your web pages.
              </p>
              <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#141026]"></div>
            </div>
          </div>

          <a
            href="https://www.jgive.com/new/en/cad/charity-organizations/4565"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-white/5 border border-[#E9DDFB] dark:border-white/10 text-[11px] font-medium text-[#524C66] dark:text-slate-300 hover:text-[#7C3AED] hover:bg-[#F4ECFD] dark:hover:bg-white/10 transition-colors"
          >
            <Heart className="w-3.5 h-3.5 text-[#B55FA8] shrink-0" />
            <span>Donate to the Wolfson Medical Center</span>
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-[#524C66] dark:text-slate-400">
          <a href="mailto:isaacb@teddybear.today" className="hover:text-[#7C3AED] transition-colors flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            <span>isaacb@teddybear.today</span>
          </a>
          <a href="https://wa.me/19406042799" target="_blank" rel="noopener noreferrer" className="hover:text-[#7C3AED] transition-colors flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>WhatsApp Support</span>
          </a>
        </div>
      </footer>
    </div>
  );
}
