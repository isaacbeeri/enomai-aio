import React from 'react';
import { Shield, Lock, Eye, FileText, Mail, Globe } from 'lucide-react';
import { Link } from 'react-router-dom';
import Footer from '../components/Footer';

export default function PrivacyPolicy() {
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
        <div className="max-w-4xl mx-auto space-y-8 text-left">

          {/* Header */}
          <div className="text-center space-y-4 border-b border-[#EFEAF8] dark:border-white/10 pb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4ECFD] dark:bg-purple-900/30 border border-[#E9DDFB] dark:border-purple-700/40 text-[#7C3AED] dark:text-purple-300 text-xs font-bold uppercase tracking-wider">
              <Shield className="w-3.5 h-3.5" />
              Compliance &amp; Data Privacy
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#141026] dark:text-white tracking-tight">
              Privacy Policy
            </h1>
            <p className="text-[#524C66] dark:text-slate-400 text-sm max-w-2xl mx-auto">
              Last updated: August 17, 2026. This policy outlines how Enomai AIO collects, uses, and safeguards information when you use our Generative Engine Optimization platform.
            </p>
          </div>

          {/* Policy Body */}
          <div className="space-y-6 text-[#524C66] dark:text-slate-300 text-sm leading-relaxed">

            <section className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                <Eye className="w-5 h-5 text-[#7C3AED]" />
                1. Information We Collect
              </h2>
              <p>
                Enomai AIO collects minimal data required to provide generative engine optimization, analytics, and authentication services:
              </p>
              <ul className="list-disc list-inside space-y-1 text-[#524C66] dark:text-slate-400 pl-2">
                <li><strong className="text-[#141026] dark:text-white">Account Data:</strong> Username, email address, and hashed passwords when registering an account.</li>
                <li><strong className="text-[#141026] dark:text-white">Usage &amp; Audit Data:</strong> Submitted domain URLs, target search queries, and public website metadata processed during GEO audits.</li>
                <li><strong className="text-[#141026] dark:text-white">Technical Identifiers:</strong> IP addresses, browser user-agent types, and session tokens stored in localized JWT cookies or local storage.</li>
              </ul>
            </section>

            <section className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                <Lock className="w-5 h-5 text-[#7C3AED]" />
                2. Cookies &amp; Advertising Practices (Google AdSense)
              </h2>
              <p>
                We use Cookies, local storage, and third-party vendor tags to analyze site traffic and deliver relevant advertising content:
              </p>
              <ul className="list-disc list-inside space-y-2 text-[#524C66] dark:text-slate-400 pl-2">
                <li>
                  <strong className="text-[#141026] dark:text-white">Google AdSense &amp; Third-Party Advertising:</strong> Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior visits to Enomai AIO or other websites.
                </li>
                <li>
                  <strong className="text-[#141026] dark:text-white">DART Cookies:</strong> Google&apos;s use of advertising cookies enables it and its partners to serve ads to users based on their visit to our site and/or other sites on the Internet.
                </li>
                <li>
                  <strong className="text-[#141026] dark:text-white">Opt-Out Options:</strong> Users may opt out of personalized advertising by visiting <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] font-semibold hover:underline">Google Ad Settings</a> or visiting <a href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] font-semibold hover:underline">www.aboutads.info</a>.
                </li>
              </ul>
            </section>

            <section className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#9333EA]" />
                3. Analytics &amp; Third-Party Services
              </h2>
              <p>
                We utilize privacy-compliant analytics tools (such as Google Analytics 4 and Ahrefs Webmaster Tools) to measure platform traffic and optimize system performance. These services operate under strict data processing agreements and do not sell personal information.
              </p>
            </section>

            <section className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#B55FA8]" />
                4. Data Protection &amp; User Rights (GDPR / CCPA)
              </h2>
              <p>
                Under the General Data Protection Regulation (GDPR) and California Consumer Privacy Act (CCPA), you maintain full rights regarding your data:
              </p>
              <ul className="list-disc list-inside space-y-1 text-[#524C66] dark:text-slate-400 pl-2">
                <li>The right to request access to the personal data we store about you.</li>
                <li>The right to request immediate erasure of your account and audit history.</li>
                <li>The right to withdraw consent for analytical or marketing communications.</li>
              </ul>
            </section>

            <section className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                <Mail className="w-5 h-5 text-[#7C3AED]" />
                5. Contact Information
              </h2>
              <p>
                If you have any questions regarding this Privacy Policy or wish to submit a data request, please contact our privacy compliance team at:
              </p>
              <p className="text-[#7C3AED] font-bold">
                Email: <a href="mailto:support@enomai.com" className="hover:underline">support@enomai.com</a>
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
