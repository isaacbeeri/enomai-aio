import React, { useState } from 'react';
import { Mail, MessageSquare, Send, CheckCircle, Globe, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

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
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-3xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="text-center space-y-4 border-b border-slate-800 pb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold uppercase tracking-wider">
            <Mail className="w-3.5 h-3.5" />
            Get in Touch
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Contact Enomai AIO Team
          </h1>
          <p className="text-slate-400 text-sm max-w-xl mx-auto">
            Have questions about Generative Engine Optimization audits, developer API access, or commercial licensing? Reach out to our technical support team.
          </p>
        </div>

        {/* Contact Grid */}
        <div className="grid md:grid-cols-3 gap-6">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-2 text-center">
            <Mail className="w-6 h-6 text-primary mx-auto" />
            <h3 className="text-sm font-bold text-white">Email Support</h3>
            <p className="text-xs text-slate-400">Direct technical inquiry email</p>
            <p className="text-xs font-semibold text-primary">support@enomai.com</p>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-2 text-center">
            <Globe className="w-6 h-6 text-emerald-400 mx-auto" />
            <h3 className="text-sm font-bold text-white">Platform Portal</h3>
            <p className="text-xs text-slate-400">Live web dashboard</p>
            <p className="text-xs font-semibold text-emerald-400">https://enomai.com</p>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-2 text-center">
            <HelpCircle className="w-6 h-6 text-indigo-400 mx-auto" />
            <h3 className="text-sm font-bold text-white">Help & Docs</h3>
            <p className="text-xs text-slate-400">Documentation & FAQs</p>
            <Link to="/help" className="text-xs font-semibold text-indigo-400 hover:underline">View Documentation →</Link>
          </div>
        </div>

        {/* Form Card */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 md:p-8 space-y-6">
          {submitted ? (
            <div className="text-center py-8 space-y-4">
              <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-bold text-white">Message Sent Successfully!</h3>
              <p className="text-sm text-slate-300 max-w-md mx-auto">
                Thank you for contacting Enomai AIO. Our support team will respond to <strong>{email}</strong> within 24 business hours.
              </p>
              <button 
                onClick={() => setSubmitted(false)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded-xl transition-colors"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-primary" />
                Submit Support Inquiry
              </h2>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Your Name</label>
                  <input 
                    type="text" 
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Isaac Beeri"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Your Email Address</label>
                  <input 
                    type="email" 
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="isaac@enomai.com"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Subject</label>
                <input 
                  type="text" 
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="GEO Audit Question / Feature Request"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Message Details</label>
                <textarea 
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Please describe your question or issue in detail..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-primary"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-primary hover:bg-primary/90 text-white font-bold text-xs rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                Submit Inquiry
              </button>
            </form>
          )}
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
