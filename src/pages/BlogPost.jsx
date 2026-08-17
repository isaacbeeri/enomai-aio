import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { BLOG_POSTS } from './Blog';
import { Clock, User, ArrowLeft, BookOpen, Share2 } from 'lucide-react';

export default function BlogPost() {
  const { slug } = useParams();
  const post = BLOG_POSTS.find(p => p.slug === slug) || BLOG_POSTS[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-3xl mx-auto space-y-8">
        
        {/* Navigation */}
        <Link to="/blog" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Knowledge Hub
        </Link>

        {/* Article Header */}
        <div className="space-y-4 border-b border-slate-800 pb-8">
          <div className="flex items-center gap-3 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold">
              {post.category}
            </span>
            <span className="text-slate-400">{post.date}</span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3" /> {post.readTime}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-snug">
            {post.title}
          </h1>

          <div className="flex items-center gap-2 text-xs text-slate-400 pt-2">
            <User className="w-4 h-4 text-primary" />
            <span>Written by <strong>{post.author}</strong></span>
          </div>
        </div>

        {/* Article Body */}
        <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6 text-slate-300 text-sm leading-relaxed whitespace-pre-line">
          {post.content}
        </div>

        {/* Article Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 pt-6 text-xs text-slate-400">
          <span>Published on Enomai AIO Research</span>
          <Link to="/blog" className="text-primary font-semibold hover:underline">
            Explore More Research Articles →
          </Link>
        </div>

      </div>
    </div>
  );
}
