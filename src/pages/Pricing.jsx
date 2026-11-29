import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';
import { 
  Coins, 
  Check, 
  Sparkles, 
  ShieldCheck, 
  ArrowRight,
  Lock,
  Mail,
  MessageSquare
} from 'lucide-react';

export default function PricingPage() {
  const { user } = useAuth();
  const [billingStatus, setBillingStatus] = useState(null);
  const purchasingDisabled = billingStatus?.checkout_enabled !== true;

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
        'Competitive Share-of-Voice Tracking (Coming Soon)',
        'Priority Support'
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
        'Multi-Model Prompt & Citation Probes',
        'Competitive Share-of-Voice Tracking (Coming Soon)',
        'On-Demand Code & Schema Fix Generator',
        'Priority Support',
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
        'Multi-Model Prompt & Citation Probes',
        'Competitive Share-of-Voice Tracking (Coming Soon)',
        'Priority Support',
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
        'On-Demand Code & Schema Fix Generator',
        'Bulk Domain Crawling (Coming Soon)',
        'Priority Support',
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
              : 'During the initial deploy phases, there is no additional charge — users receive 5 starter tokens to try the platform (plus 1 token on the 1st of each month).'}
          </p>
        </div>
      </div>

      {purchasingDisabled && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">Initial Deploy Phase — No Additional Charge</span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                Invite-Only Beta Billing Mode
              </span>
            </div>
            <p className="text-xs leading-relaxed opacity-90">
              {billingStatus?.message || 'During the initial deploy phases, there is no additional charge and all purchasing options are paused. Every account receives 5 starter tokens to try the platform, and WAF-blocked crawls cost 0 tokens.'}
            </p>
          </div>
        </div>
      )}

      {/* Subscription Plans Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className={`w-5.5 h-5.5 ${purchasingDisabled ? 'text-slate-400' : 'text-primary'}`} />
            1. Unlimited Premium Subscriptions
          </h2>
          {purchasingDisabled && (
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300/70 dark:border-white/10">
              Purchasing Paused (5 Free Starter Tokens Active)
            </span>
          )}
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          {subscriptions.map((sub) => (
            <div 
              key={sub.id} 
              aria-disabled={purchasingDisabled}
              className={`glass-panel rounded-2xl p-6 flex flex-col justify-between relative transition-all ${
                purchasingDisabled
                  ? 'opacity-60 grayscale bg-slate-100/80 dark:bg-slate-900/40 border border-[#EAE2F8] dark:border-white/5 cursor-not-allowed select-none'
                  : `hover:border-[#D5C3F7] dark:hover:border-white/15 ${sub.popular ? 'ring-2 ring-[#7C3AED] bg-[#FAF8FF]' : ''}`
              }`}
            >
              {sub.popular && (
                <span className={`absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-sm ${
                  purchasingDisabled
                    ? 'bg-slate-400 dark:bg-slate-700 text-white'
                    : 'bg-primary text-white shadow-md'
                }`}>
                  Best Value
                </span>
              )}

              <div className="space-y-4">
                <div>
                  <h4 className={`font-bold text-base ${purchasingDisabled ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>{sub.name}</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{sub.description}</p>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className={`text-3xl font-black ${purchasingDisabled ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>${sub.price}</span>
                  <span className="text-xs font-bold text-slate-400">/ {sub.period}</span>
                </div>

                <ul className="space-y-2 border-t border-slate-200/50 dark:border-white/5 pt-4">
                  {sub.features.map((feat, i) => (
                    <li key={i} className={`flex gap-2 text-xs ${purchasingDisabled ? 'text-slate-500 dark:text-slate-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      <Check className={`w-4 h-4 shrink-0 mt-0.5 ${purchasingDisabled ? 'text-slate-400' : 'text-emerald-500'}`} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {purchasingDisabled ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-slate-200 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border border-slate-300/70 dark:border-white/10 cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Unavailable — Initial Deploy (Free 5-Token Trial)</span>
                </button>
              ) : (
                <a
                  href={`mailto:isaacb@teddybear.today?subject=${encodeURIComponent(`Enomai AIO Subscription Request: ${sub.name}`)}`}
                  className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-primary hover:bg-primary/90 text-white shadow-sm shadow-primary/20 transition-all flex items-center justify-center gap-1.5"
                >
                  <span>Request Subscription Access</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Credit Top-up Packs Section */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Coins className={`w-5.5 h-5.5 ${purchasingDisabled ? 'text-slate-400' : 'text-primary'}`} />
            2. One-Time Token Packs
          </h2>
          {purchasingDisabled && (
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300/70 dark:border-white/10">
              Top-Ups Grayed Out (No Charge in Initial Deploy)
            </span>
          )}
        </div>
        <div className="grid lg:grid-cols-3 gap-6">
          {packages.map((pkg) => (
            <div 
              key={pkg.id} 
              aria-disabled={purchasingDisabled}
              className={`glass-panel rounded-2xl p-6 flex flex-col justify-between relative transition-all ${
                purchasingDisabled
                  ? 'opacity-60 grayscale bg-slate-100/80 dark:bg-slate-900/40 border border-[#EAE2F8] dark:border-white/5 cursor-not-allowed select-none'
                  : `hover:border-[#D5C3F7] dark:hover:border-white/15 ${pkg.popular ? 'ring-2 ring-[#7C3AED] bg-[#FAF8FF]' : ''}`
              }`}
            >
              {pkg.popular && (
                <span className={`absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-sm ${
                  purchasingDisabled
                    ? 'bg-slate-400 dark:bg-slate-700 text-white'
                    : 'bg-primary text-white shadow-md'
                }`}>
                  Most Popular
                </span>
              )}

              <div className="space-y-4">
                <div>
                  <h4 className={`font-bold text-base ${purchasingDisabled ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>{pkg.name}</h4>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{pkg.description}</p>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className={`text-3xl font-black ${purchasingDisabled ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>${pkg.price}</span>
                  <span className="text-xs font-bold text-slate-400">/ single buy</span>
                </div>

                <div className={`text-2xl font-extrabold flex items-center gap-1.5 ${purchasingDisabled ? 'text-slate-500 dark:text-slate-400' : 'text-primary'}`}>
                  <Coins className="w-5 h-5" />
                  <span>{pkg.tokens} Credits</span>
                </div>

                <ul className="space-y-2 border-t border-slate-200/50 dark:border-white/5 pt-4">
                  {pkg.features.map((feat, i) => (
                    <li key={i} className={`flex gap-2 text-xs ${purchasingDisabled ? 'text-slate-500 dark:text-slate-400' : 'text-slate-700 dark:text-slate-300'}`}>
                      <Check className={`w-4 h-4 shrink-0 mt-0.5 ${purchasingDisabled ? 'text-slate-400' : 'text-emerald-500'}`} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {purchasingDisabled ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-slate-200 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border border-slate-300/70 dark:border-white/10 cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Unavailable — Initial Deploy (Free 5-Token Trial)</span>
                </button>
              ) : (
                <a
                  href={`mailto:isaacb@teddybear.today?subject=${encodeURIComponent(`Enomai AIO Token Pack Request: ${pkg.name}`)}`}
                  className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-primary hover:bg-primary/90 text-white shadow-sm shadow-primary/20 transition-all flex items-center justify-center gap-1.5"
                >
                  <span>Request Token Pack</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              )}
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
        <p className="text-[10px] text-slate-500 dark:text-slate-400">
          &copy; 2026 Enomai AIO. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
