import React, { useState } from 'react';
import { useAuth } from '../App';
import { 
  CreditCard, 
  Coins, 
  Check, 
  Sparkles, 
  Loader2, 
  ShieldCheck, 
  ArrowRight,
  TrendingUp,
  X,
  HelpCircle,
  HelpCircle as InfoIcon,
  Mail,
  MessageSquare
} from 'lucide-react';

export default function PricingPage() {
  const { user, setUser } = useAuth();
  const [loadingPkg, setLoadingPkg] = useState(null);
  const [checkoutModal, setCheckoutModal] = useState(null); // 'tokens-5' | 'tokens-10' | 'tokens-50' | 'premium'
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const packages = [
    {
      id: 'tokens-5',
      name: 'Starter Token Pack',
      tokens: 5,
      price: 10,
      description: 'Ideal for occasional audits or small marketing landing page reviews.',
      features: [
        '5 GEO Analysis Credits',
        'Gemini 3.5 Consensus Cross-checks',
        'Instant FAQ JSON-LD Generator',
        'Credits Never Expire'
      ]
    },
    {
      id: 'tokens-10',
      name: 'Professional Pack',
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
      name: 'Agency Growth Pack',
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

  const handleCheckout = async (pkgId) => {
    setLoadingPkg(pkgId);
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ pkg: pkgId })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Simulated checkout failed');
      }

      // Update frontend user context dynamically
      setUser(prev => ({
        ...prev,
        tokens_remaining: data.user.tokens_remaining,
        is_premium: data.user.is_premium
      }));

      setPaymentSuccess(true);
      setTimeout(() => {
        setPaymentSuccess(false);
        setCheckoutModal(null);
      }, 2500);

    } catch (err) {
      alert(err.message);
    } finally {
      setLoadingPkg(null);
    }
  };

  return (
    <div className="space-y-8 text-left">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Coins className="w-8 h-8 text-primary" />
          Pricing & Token Management
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
          Top up your token balance or upgrade to unlimited premium access to keep your GEO workflows running.
        </p>
      </div>

      {/* Draft Warning Banner */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-650 dark:text-amber-400 text-xs flex items-center gap-3">
        <InfoIcon className="w-5 h-5 shrink-0" />
        <div className="leading-relaxed">
          <strong>Draft Pricing Sheet under Review:</strong> The payment options and purchase buttons below are for evaluation purposes only and are disabled. No live transactions will be processed.
        </div>
      </div>

      {/* Account Credit Status Banner */}
      <div className="glass-panel rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-l-4 border-l-primary relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Your Subscription Status</h3>
          <div className="flex items-baseline gap-2">
            {user?.is_premium ? (
              <span className="text-2xl font-extrabold text-emerald-650 dark:text-emerald-400 flex items-center gap-2">
                <ShieldCheck className="w-6.5 h-6.5 text-emerald-500" />
                Premium Unlimited Active
              </span>
            ) : (
              <span className="text-3xl font-black text-slate-900 dark:text-white">
                {user?.tokens_remaining} <span className="text-lg font-bold text-slate-500">Tokens Left</span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {user?.is_premium 
              ? 'You have unlimited access to multi-engine audit analyses, Q&A optimizations, and competitor tracks.' 
              : 'Registered users receive 5 starter tokens, plus 1 additional token granted on the 1st of every month.'}
          </p>
        </div>

        {!user?.is_premium && (
          <button
            onClick={() => setCheckoutModal('premium')}
            disabled={true}
            className="flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-200 dark:bg-slate-900 text-slate-400 cursor-not-allowed text-sm shrink-0"
          >
            <Sparkles className="w-4.5 h-4.5" />
            <span>Go Premium for $20/mo</span>
          </button>
        )}
      </div>

      {/* Main Pricing Grids */}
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

            <button
              disabled={true}
              className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-slate-200 dark:bg-slate-900 text-slate-400 cursor-not-allowed flex items-center justify-center gap-1.5"
            >
              <span>Get Credits</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Premium Membership Tier (Billed Yearly) */}
      <div className="glass-panel rounded-2xl p-6 md:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 border-2 border-primary/20 relative">
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-primary/10 border border-primary/25 text-primary text-[10px] font-extrabold uppercase tracking-wider">
            Enterprise / Pro Tier
          </div>
          <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-5.5 h-5.5 text-primary" />
            Yearly Premium Membership
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Unlock the absolute maximum potential of GEO for your business. For **$20/month** (billed annually at $240), remove all credits limits, enjoy priority multi-engine parsing speeds, and experience completely ad-free workspaces.
          </p>
          <div className="grid md:grid-cols-2 gap-x-6 gap-y-2 mt-4 text-xs">
            <div className="flex gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Unlimited website audits & crawls</span>
            </div>
            <div className="flex gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Parallel cross-checks (GPT-4o-mini & Claude)</span>
            </div>
            <div className="flex gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Unlimited competitive search simulations</span>
            </div>
            <div className="flex gap-2">
              <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <span>Dedicated customer service & schema assistance</span>
            </div>
          </div>
        </div>

        <div className="lg:border-l lg:border-slate-200 dark:lg:border-white/5 lg:pl-8 flex flex-col justify-center items-center shrink-0 w-full lg:w-auto text-center lg:text-left">
          <div className="flex items-baseline gap-1 mb-1">
            <span className="text-4xl font-black text-slate-900 dark:text-white">$240</span>
            <span className="text-xs font-bold text-slate-400">/ year</span>
          </div>
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-4">Equivalent to $20/month</span>
          
          <button
            disabled={true}
            className="w-full lg:w-48 py-3 rounded-xl bg-slate-200 dark:bg-slate-900 text-slate-400 cursor-not-allowed flex items-center justify-center gap-1.5"
          >
            <span>{user?.is_premium ? 'Renew Subscription' : 'Upgrade Now'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Production Billing Architecture Section */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-primary" />
          Production Payment Systems (Google Environment)
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          To integrate this pricing schema in a production-ready Google/GCP cloud environment, we recommend two key architectural patterns:
        </p>

        <div className="grid md:grid-cols-2 gap-6 text-xs">
          <div className="space-y-2 bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary" />
              1. Stripe + Google Pay Integration (SaaS B2C)
            </h4>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Use **Stripe Elements** with **Google Pay** enabled. Stripe handles the token packages ($10, $15, $30) and the monthly subscriptions ($20/mo yearly) out-of-the-box. Google Pay allows users to click once, authorize with bio-authentication, and pay without entering card details.
            </p>
            <ul className="space-y-1.5 pl-3 list-disc text-slate-500 mt-2">
              <li>Deploy Stripe webhooks on the backend to receive `checkout.session.completed` events.</li>
              <li>Webhook captures the user's ID and increments `tokens_remaining` or toggles `is_premium` accordingly.</li>
            </ul>
          </div>

          <div className="space-y-2 bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary" />
              2. Google Cloud Marketplace SaaS (B2B Enterprise)
            </h4>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              If selling directly to business accounts, list Enomai AIO on the **Google Cloud Marketplace**. Businesses subscribe to your platform using their existing Google Cloud Billing account, deducting credits directly from their annual GCP contract commits.
            </p>
            <ul className="space-y-1.5 pl-3 list-disc text-slate-500 mt-2">
              <li>Use GCP Partner Portal to integrate Google's Pub/Sub and Marketplace Entitlement API.</li>
              <li>Sync GCP active entitlements with the `users.is_premium` database flags.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Checkout Simulated Modal / Drawer */}
      {checkoutModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-md p-6 relative shadow-2xl animate-scale-up text-left">
            <button 
              onClick={() => {
                if (!loadingPkg) setCheckoutModal(null);
              }}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {paymentSuccess ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-4 animate-fade-in">
                <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-full flex items-center justify-center shadow-xl shadow-emerald-500/10">
                  <Check className="w-8 h-8" />
                </div>
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">Payment Received!</h4>
                <p className="text-xs text-slate-500 max-w-xs">
                  Your billing account has been updated in the SQLite database. Enjoy your new GEO credits!
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-primary uppercase tracking-widest block">Checkout Simulation</span>
                  <h4 className="text-lg font-black text-slate-900 dark:text-white">
                    {checkoutModal === 'premium' 
                      ? 'Upgrade to Yearly Premium' 
                      : `Purchase ${packages.find(p => p.id === checkoutModal)?.tokens} Credits`}
                  </h4>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/5 rounded-xl flex justify-between items-center text-xs">
                  <span className="font-semibold text-slate-500">Amount Due:</span>
                  <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {checkoutModal === 'premium' ? '$240.00 / year' : `$${packages.find(p => p.id === checkoutModal)?.price}.00`}
                  </span>
                </div>

                <div className="space-y-3.5 pt-2">
                  {/* Google Pay Simulation Button */}
                  <button
                    onClick={() => handleCheckout(checkoutModal)}
                    disabled={loadingPkg !== null}
                    className="w-full h-11 bg-black text-white hover:bg-neutral-900 font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 relative overflow-hidden"
                  >
                    {loadingPkg ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <>
                        {/* Custom Google Pay logo container */}
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-sm tracking-tight text-white">Google Pay</span>
                        </div>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => handleCheckout(checkoutModal)}
                    disabled={loadingPkg !== null}
                    className="w-full h-11 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-250 dark:border-white/10 text-slate-700 dark:text-slate-200 font-semibold rounded-xl transition-all text-xs flex items-center justify-center gap-2"
                  >
                    {loadingPkg ? (
                      <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4 text-slate-500" />
                        <span>Pay with Debit/Credit Card</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="text-[10px] text-slate-500 text-center flex items-center justify-center gap-1.5 mt-2 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-white/5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>Secure checkout. Triggers updates inside users table in enomai_aio.db</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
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
