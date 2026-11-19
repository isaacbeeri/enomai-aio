import React, { useState } from 'react';
import { Mail, MessageSquare, Send, CheckCircle, Globe, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import Footer from '../components/Footer';

export default function ContactUs() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name || !email || !message) return;
    setSubmitted(true);
  };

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
        <div className="max-w-3xl mx-auto space-y-8">

          {/* Header */}
          <div className="text-center space-y-4 border-b border-[#EFEAF8] dark:border-white/10 pb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F4ECFD] dark:bg-purple-900/30 border border-[#E9DDFB] dark:border-purple-700/40 text-[#7C3AED] dark:text-purple-300 text-xs font-bold uppercase tracking-wider">
              <Mail className="w-3.5 h-3.5" />
              Get in Touch
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#141026] dark:text-white tracking-tight">
              Contact Enomai AIO Team
            </h1>
            <p className="text-[#524C66] dark:text-slate-400 text-sm sm:text-base max-w-xl mx-auto">
              Have questions about Generative Engine Optimization audits, developer API access, or commercial licensing? Reach out to our technical support team.
            </p>
          </div>

          {/* Contact Grid */}
          <div className="grid md:grid-cols-3 gap-5">
            <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-5 shadow-sm space-y-2 text-center">
              <div className="w-10 h-10 rounded-xl bg-[#F4ECFD] dark:bg-purple-900/30 flex items-center justify-center mx-auto text-[#7C3AED]">
                <Mail className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#141026] dark:text-white">Email Support</h3>
              <p className="text-xs text-[#6E6585] dark:text-slate-400">Direct technical inquiry email</p>
              <p className="text-xs font-bold text-[#7C3AED] dark:text-purple-300">support@enomai.com</p>
            </div>

            <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-5 shadow-sm space-y-2 text-center">
              <div className="w-10 h-10 rounded-xl bg-[#F4ECFD] dark:bg-purple-900/30 flex items-center justify-center mx-auto text-[#9333EA]">
                <Globe className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#141026] dark:text-white">Platform Portal</h3>
              <p className="text-xs text-[#6E6585] dark:text-slate-400">Live web dashboard</p>
              <p className="text-xs font-bold text-[#9333EA] dark:text-purple-300">https://enomai.com</p>
            </div>

            <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-5 shadow-sm space-y-2 text-center">
              <div className="w-10 h-10 rounded-xl bg-[#FCEEF8] dark:bg-fuchsia-950/30 flex items-center justify-center mx-auto text-[#B55FA8]">
                <HelpCircle className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-[#141026] dark:text-white">Help &amp; Docs</h3>
              <p className="text-xs text-[#6E6585] dark:text-slate-400">Documentation &amp; FAQs</p>
              <Link to="/help" className="text-xs font-bold text-[#B55FA8] hover:underline inline-block">View Documentation &rarr;</Link>
            </div>
          </div>

          {/* Form Card */}
          <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
            {submitted ? (
              <div className="text-center py-8 space-y-4">
                <CheckCircle className="w-12 h-12 text-[#7C3AED] mx-auto" />
                <h3 className="text-lg font-extrabold text-[#141026] dark:text-white">Message Sent Successfully!</h3>
                <p className="text-sm text-[#524C66] dark:text-slate-300 max-w-md mx-auto">
                  Thank you for contacting Enomai AIO. Our support team will respond to <strong className="text-[#141026] dark:text-white">{email}</strong> within 24 business hours.
                </p>
                <button
                  onClick={() => setSubmitted(false)}
                  className="px-5 py-2.5 bg-[#FAF8FF] hover:bg-[#F4ECFD] border border-[#E9DDFB] text-[#6D28D9] text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 text-left">
                <h2 className="text-lg font-extrabold text-[#141026] dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#7C3AED]" />
                  Submit Support Inquiry
                </h2>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] dark:text-slate-300 mb-1.5">Your Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Isaac Beeri"
                      className="w-full bg-[#FAF8FF] dark:bg-slate-900 border border-[#E4DBF5] dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-[#141026] dark:text-white placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] dark:text-slate-300 mb-1.5">Your Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="isaac@enomai.com"
                      className="w-full bg-[#FAF8FF] dark:bg-slate-900 border border-[#E4DBF5] dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-[#141026] dark:text-white placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#524C66] dark:text-slate-300 mb-1.5">Subject</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="GEO Audit Question / Feature Request"
                    className="w-full bg-[#FAF8FF] dark:bg-slate-900 border border-[#E4DBF5] dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-[#141026] dark:text-white placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#524C66] dark:text-slate-300 mb-1.5">Message Details</label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Please describe your question or issue in detail..."
                    className="w-full bg-[#FAF8FF] dark:bg-slate-900 border border-[#E4DBF5] dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-[#141026] dark:text-white placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-[#7C3AED]/20 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  Submit Inquiry
                </button>
              </form>
            )}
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
