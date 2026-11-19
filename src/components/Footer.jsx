import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer role="contentinfo" className="w-full bg-white dark:bg-[#130F24] border-t border-[#EFEAF8] dark:border-white/10 text-[#524C66] dark:text-slate-400 text-xs py-9 px-6 mt-auto z-20 transition-colors">
      <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 mb-8">

        {/* Col 1: Brand Info */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="Enomai AIO - Generative Engine Optimization Platform Logo" width="24" height="24" loading="lazy" decoding="async" className="w-6 h-6 object-contain rounded" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <span className="font-extrabold text-[#141026] dark:text-white text-sm tracking-tight">
              Enomai<span className="text-[#8B5CF6]">AIO</span>
            </span>
          </div>
          <p className="text-[#524C66] dark:text-slate-400 leading-relaxed">
            Enterprise Generative Engine Optimization (GEO) audit panel and AI search visibility platform.
          </p>
          <p className="text-[11px] text-[#6E6585] dark:text-slate-500">
            &copy; {new Date().getFullYear()} Enomai AIO. All rights reserved.
          </p>
        </div>

        {/* Col 2: Platform Links */}
        <nav aria-label="Enomai AIO Platform Navigation" className="space-y-2">
          <span className="font-bold text-[#141026] dark:text-white uppercase text-[10px] tracking-wider block mb-1">Platform</span>
          <ul className="space-y-1.5">
            <li><Link to="/" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">Enomai AIO — Official Homepage &amp; Core Platform</Link></li>
            <li><Link to="/journey" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">Multi-Model AI Visibility &amp; GEO Journey Audit</Link></li>
            <li><Link to="/qa" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">Verified AI Citation Q&amp;A &amp; FAQ Schema Generator</Link></li>
            <li><Link to="/competitive" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">AI Share of Voice &amp; Competitive Citation Tracker</Link></li>
            <li><Link to="/pricing" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">GEO Audit Pricing &amp; Token Plans</Link></li>
          </ul>
        </nav>

        {/* Col 3: Research & Knowledge */}
        <nav aria-label="Enomai AIO Research and Documentation Navigation" className="space-y-2">
          <span className="font-bold text-[#141026] dark:text-white uppercase text-[10px] tracking-wider block mb-1">Research &amp; Resources</span>
          <ul className="space-y-1.5">
            <li><Link to="/help" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">GEO Implementation Guide &amp; Documentation Center</Link></li>
            <li><Link to="/research/state-of-geo-2024" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">State of GEO Research &amp; AI Citation Report</Link></li>
            <li><Link to="/blog" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">Generative Engine Optimization (GEO) Knowledge Hub</Link></li>
          </ul>
        </nav>

        {/* Col 4: Trust & Compliance */}
        <div className="space-y-2">
          <span className="font-bold text-[#141026] dark:text-white uppercase text-[10px] tracking-wider block mb-1">Legal &amp; Support</span>
          <ul className="space-y-1.5">
            <li><Link to="/privacy" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">Privacy Policy</Link></li>
            <li><Link to="/terms" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">Terms of Service</Link></li>
            <li><Link to="/about" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">About Us</Link></li>
            <li><Link to="/contact" className="hover:text-[#7C3AED] dark:hover:text-purple-300 transition-colors">Contact Support</Link></li>
          </ul>
        </div>

      </div>

      <div className="max-w-6xl mx-auto border-t border-[#EFEAF8] dark:border-white/10 pt-4 flex flex-col sm:flex-row items-center justify-between text-[11px] text-[#6E6585] dark:text-slate-500 gap-2">
        <span>Hosted securely on Google Cloud Run &bull; Protected by 2FA TOTP</span>
        <div className="flex items-center gap-4">
          <Link to="/privacy" className="hover:text-[#7C3AED] hover:underline">Privacy</Link>
          <Link to="/terms" className="hover:text-[#7C3AED] hover:underline">Terms</Link>
          <Link to="/contact" className="hover:text-[#7C3AED] hover:underline">Support</Link>
        </div>
      </div>
    </footer>
  );
}
