import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Shield, BookOpen, Mail, Globe, Lock } from 'lucide-react';

export default function Footer() {
  return (
    <footer role="contentinfo" className="w-full bg-slate-950 border-t border-slate-800 text-slate-400 text-xs py-8 px-6 mt-auto z-20">
      <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 mb-8">
        
        {/* Col 1: Brand Info */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="Enomai Logo" className="w-6 h-6 object-contain rounded" onError={(e) => { e.target.style.display = 'none'; }} />
            <span className="font-extrabold text-white text-sm tracking-tight">Enomai AIO</span>
          </div>
          <p className="text-slate-400 leading-relaxed">
            Enterprise Generative Engine Optimization (GEO) audit panel and search visibility metrics engine.
          </p>
          <p className="text-[11px] text-slate-500">
            © 2026 Enomai AIO. All rights reserved.
          </p>
        </div>

        {/* Col 2: Platform Links */}
        <div className="space-y-2">
          <span className="font-bold text-white uppercase text-[10px] tracking-wider block mb-1">Platform</span>
          <ul className="space-y-1.5">
            <li><Link to="/journey" className="hover:text-white transition-colors">GEO Journey Audit</Link></li>
            <li><Link to="/qa" className="hover:text-white transition-colors">Q&A Workspace</Link></li>
            <li><Link to="/history" className="hover:text-white transition-colors">Audit History</Link></li>
            <li><Link to="/pricing" className="hover:text-white transition-colors">Pricing & Tokens</Link></li>
          </ul>
        </div>

        {/* Col 3: Research & Knowledge */}
        <div className="space-y-2">
          <span className="font-bold text-white uppercase text-[10px] tracking-wider block mb-1">Research & Resources</span>
          <ul className="space-y-1.5">
            <li><Link to="/blog" className="hover:text-white transition-colors">GEO Knowledge Hub</Link></li>
            <li><Link to="/research/state-of-geo-2024" className="hover:text-white transition-colors">State of GEO Report</Link></li>
            <li><Link to="/help" className="hover:text-white transition-colors">Documentation & FAQ</Link></li>
          </ul>
        </div>

        {/* Col 4: Trust & Compliance */}
        <div className="space-y-2">
          <span className="font-bold text-white uppercase text-[10px] tracking-wider block mb-1">Legal & Support</span>
          <ul className="space-y-1.5">
            <li><Link to="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
            <li><Link to="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
            <li><Link to="/about" className="hover:text-white transition-colors">About Us</Link></li>
            <li><Link to="/contact" className="hover:text-white transition-colors">Contact Support</Link></li>
          </ul>
        </div>

      </div>

      <div className="max-w-6xl mx-auto border-t border-slate-900 pt-4 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-2">
        <span>Hosted securely on Google Cloud Run • Protected by 2FA TOTP</span>
        <div className="flex items-center gap-4">
          <Link to="/privacy" className="hover:underline">Privacy</Link>
          <Link to="/terms" className="hover:underline">Terms</Link>
          <Link to="/contact" className="hover:underline">Support</Link>
        </div>
      </div>
    </footer>
  );
}
