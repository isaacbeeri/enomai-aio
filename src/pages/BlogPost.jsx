import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { BLOG_POSTS } from './Blog';
import { Clock, User, ArrowLeft } from 'lucide-react';
import Footer from '../components/Footer';

export default function BlogPost() {
  const { slug } = useParams();
  const post = BLOG_POSTS.find(p => p.slug === slug) || BLOG_POSTS[0];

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
            <Link to="/blog" className="hover:text-[#7C3AED] transition-colors font-semibold text-[#7C3AED]">Blog</Link>
          </nav>
          <Link to="/" className="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs shadow-sm transition-colors">
            Open Platform
          </Link>
        </div>
      </header>

      <main className="flex-1 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto space-y-8 text-left">

          <Link to="/blog" className="inline-flex items-center gap-2 text-xs font-bold text-[#7C3AED] hover:underline transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Knowledge Hub
          </Link>

          {/* Article Header */}
          <div className="space-y-4 border-b border-[#EFEAF8] dark:border-white/10 pb-8">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-[#F4ECFD] dark:bg-purple-900/30 text-[#6D28D9] dark:text-purple-300 border border-[#E9DDFB] dark:border-purple-700/40 font-bold">
                {post.category}
              </span>
              <span className="text-[#6E6585] dark:text-slate-400">{post.date}</span>
              <span className="text-[#6E6585] dark:text-slate-400">&bull;</span>
              <span className="text-[#6E6585] dark:text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" /> {post.readTime}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#141026] dark:text-white tracking-tight leading-snug">
              {post.title}
            </h1>

            <div className="flex items-center gap-2 text-xs text-[#6E6585] dark:text-slate-400 pt-1">
              <User className="w-4 h-4 text-[#7C3AED]" />
              <span>Written by <strong className="text-[#141026] dark:text-white">{post.author}</strong></span>
            </div>
          </div>

          {/* Article Body */}
          <div className="bg-white dark:bg-[#130F24] border border-[#EAE2F8] dark:border-white/10 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 text-[#3F3952] dark:text-slate-300 text-sm leading-relaxed whitespace-pre-line">
            {post.content}
          </div>

          {/* Article Footer */}
          <div className="flex items-center justify-between border-t border-[#EFEAF8] dark:border-white/10 pt-6 text-xs text-[#6E6585] dark:text-slate-400">
            <span>Published on Enomai AIO Research</span>
            <Link to="/blog" className="text-[#7C3AED] font-bold hover:underline">
              Explore More Research Articles &rarr;
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
