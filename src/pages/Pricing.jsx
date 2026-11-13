import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';
import { 
  Coins, 
  Check, 
  Sparkles, 
  ShieldCheck, 
  ArrowRight,
  Mail,
  MessageSquare
} from 'lucide-react';

export default function PricingPage() {
  const { user } = useAuth();
  const [billingStatus, setBillingStatus] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/billing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setBillingStatus(data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // Premium Unlimited Subscriptions (PayPal integration details in code)
  const subscriptions = [
    {
      id: 'premium-monthly',
      name: 'Premium Monthly Subscription',
      price: 20,
      period: 'month',
      description: 'Ideal for marketing professionals needing unlimited ongoing GEO audits.',
      features: [
        'Unlimited GEO Analysis Credits',
        'Multi-Model Consensus Cross-checks',
        'Instant FAQ JSON-LD Generator',
        'Competitive Share-of-Voice Tracking',
        'Priority API Support'
      ]
    },
    {
      id: 'premium-yearly',
      name: 'Premium Yearly Subscription',
      price: 192,
      period: 'year',
      description: 'Save 20% with annual billing ($16/month). Remove limit constraints for a full year.',
      features: [
        'Unlimited GEO Analysis Credits',
        'Complete SERP Simulation Metrics',
        'Competitive Share-of-Voice Tracking',
        'Automated Action-item Schema Fixer',
        'Priority API Bandwidth (Dedicated Support)',
        'Equivalent to $16/month (20% savings)'
      ],
      popular: true
    }
  ];

  // Token Credit packs (PayPal payment link details)
  const packages = [
    {
      id: 'tokens-5',
      name: '5 Enomai Tokens Pack',
      tokens: 5,
      price: 10,
      description: 'Ideal for occasional audits or small marketing landing page reviews.',
      features: [
        '5 GEO Analysis Credits',
        'Multi-Model Consensus Cross-checks',
        'Instant FAQ JSON-LD Generator',
        'Credits Never Expire'
      ]
    },
    {
      id: 'tokens-10',
      name: '10 Enomai Tokens Pack',
      tokens: 10,
      price: 15,
      description: 'Perfect for tracking campaigns and benchmarking competitors.',
      features: [
        '10 GEO Analysis Credits',
        'Complete SERP Simulation Metrics',
        'Competitive Share-of-Voice Tracking',
        'Dedicated API Key Support',
        'Credits Never Expire'
      ],
      popular: true
    },
    {
      id: 'tokens-50',
      name: '50 Enomai Tokens Pack',
      tokens: 50,
      price: 30,
      description: 'Best for digital agencies looking to optimize multiple client portals.',
      features: [
        '50 GEO Analysis Credits',
        'Full Multi-model Consensus Scores',
        'Automated Action-item Schema Fixer',
        'Bulk Domain Crawling',
        'Priority API Bandwidth',
        'Credits Never Expire'
      ]
    }
  ];

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Coins className="w-8 h-8 text-primary" />
          Pricing & Subscriptions
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Top up your token balance or upgrade to unlimited premium access to keep your GEO optimization active.
        </p>
      </div>

      {/* Account Credit Status Banner */}
      <div className="glass-panel rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-l-4 border-l-primary relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Your Status</h3>
          <div className="flex items-baseline gap-2">
            {user?.is_premium ? (
              <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                <ShieldCheck className="w-6.5 h-6.5 text-emerald-500" />
                Premium Unlimited Active
              </span>
            ) : (
              <span className="text-3xl font-black text-slate-900 dark:text-white">
                {user?.tokens_remaining} <span className="text-lg font-bold text-slate-500">Tokens Remaining</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {user?.is_premium 
              ? 'You have unlimited access to multi-engine audit analyses, Q&A optimizations, and competitor tracks.' 
              : 'Registered users receive 5 starter tokens, plus 1 additional token granted on the 1st of every month.'}
          </p>
        </div>
      </div>

      {billingStatus?.checkout_enabled === false && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
          <div className="space-y-1">
            <div className="font-bold">Invite-Only Beta Billing Mode</div>
            <p className="text-xs leading-relaxed opacity-90">
              {billingStatus.message || 'Automated card checkout is disabled during controlled beta. Workspace token top-ups and plan upgrades are provisioned directly upon request.'}
            </p>
          </div>
        </div>
      )}

      {/* Subscription Plans Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="w-5.5 h-5.5 text-primary" />
          1. Unlimited Premium Subscriptions
        </h2>
        <div className="grid md:grid-cols-2 gap-6">
          {subscriptions.map((sub) => (
            <div 
              key={sub.id} 
              className={`glass-panel rounded-2xl p-6 flex flex-col justify-between relative hover:border-slate-350 dark:hover:border-white/10 transition-all ${
                sub.popular ? 'ring-2 ring-primary bg-primary/[0.02]' : ''
              }`}
            >
              {sub.popular && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold uppercase tracking-widest shadow-md">
                  Best Value
                </span>
              )}

              <div className="space-y-4">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-base">{sub.name}</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{sub.description}</p>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">${sub.price}</span>
                  <span className="text-xs font-bold text-slate-400">/ {sub.period}</span>
                </div>

                <ul className="space-y-2 border-t border-slate-200/50 dark:border-white/5 pt-4">
                  {sub.features.map((feat, i) => (
                    <li key={i} className="flex gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href={`mailto:isaacb@teddybear.today?subject=${encodeURIComponent(`Enomai AIO Subscription Request: ${sub.name}`)}`}
                className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-primary hover:bg-primary/90 text-white shadow-sm shadow-primary/20 transition-all flex items-center justify-center gap-1.5"
              >
                <span>Request Subscription Access</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* Credit Top-up Packs Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Coins className="w-5.5 h-5.5 text-primary" />
          2. One-Time Token Packs
        </h2>
        <div className="grid lg:grid-cols-3 gap-6">
          {packages.map((pkg) => (
            <div 
              key={pkg.id} 
              className={`glass-panel rounded-2xl p-6 flex flex-col justify-between relative hover:border-slate-350 dark:hover:border-white/10 transition-all ${
                pkg.popular ? 'ring-2 ring-primary bg-primary/[0.02]' : ''
              }`}
            >
              {pkg.popular && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold uppercase tracking-widest shadow-md">
                  Most Popular
                </span>
              )}

              <div className="space-y-4">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white text-base">{pkg.name}</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{pkg.description}</p>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">${pkg.price}</span>
                  <span className="text-xs font-bold text-slate-400">/ single buy</span>
                </div>

                <div className="text-2xl font-extrabold text-primary flex items-center gap-1.5">
                  <Coins className="w-5 h-5" />
                  <span>{pkg.tokens} Credits</span>
                </div>

                <ul className="space-y-2 border-t border-slate-200/50 dark:border-white/5 pt-4">
                  {pkg.features.map((feat, i) => (
                    <li key={i} className="flex gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href={`mailto:isaacb@teddybear.today?subject=${encodeURIComponent(`Enomai AIO Token Pack Request: ${pkg.name}`)}`}
                className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-primary hover:bg-primary/90 text-white shadow-sm shadow-primary/20 transition-all flex items-center justify-center gap-1.5"
              >
                <span>Request Token Pack</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 pt-8 pb-4 border-t border-slate-200/50 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 w-full">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-primary flex items-center justify-center font-black text-white text-xs shadow-md shadow-primary/25">E</div>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Enomai AIO</span>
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
        <p className="text-[10px] text-slate-400 dark:text-slate-655">
          &copy; 2026 Enomai AIO. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
