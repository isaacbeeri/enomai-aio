import React from 'react';
import { useAuth } from '../App';
import { 
  CreditCard, 
  Coins, 
  Check, 
  Sparkles, 
  ShieldCheck, 
  ArrowRight,
  Info,
  Mail,
  MessageSquare
} from 'lucide-react';

export default function PricingPage() {
  const { user } = useAuth();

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
        'Gemini 3.5 Consensus Cross-checks',
        'Instant FAQ JSON-LD Generator',
        'Competitive Share-of-Voice Tracking',
        'Priority API Support'
      ],
      // PayPal Subscription button form code:
      paypalFormCode: `
        <form action="https://www.paypal.com/cgi-bin/webscr" method="post" target="_top">
          <input type="hidden" name="cmd" value="_s-xclick" />
          <input type="hidden" name="hosted_button_id" value="SBUVS83RE5BNE" />
          <input type="hidden" name="currency_code" value="USD" />
          <input type="image" src="https://enomai.com/logo.png" border="0" name="submit" title="PayPal - The safer, easier way to pay online!" alt="Subscribe" />
        </form>
      `
    },
    {
      id: 'premium-yearly',
      name: 'Premium Yearly Subscription',
      price: 240,
      period: 'year',
      description: 'Best value option. Remove limit constraints for a whole year.',
      features: [
        'Unlimited GEO Analysis Credits',
        'Complete SERP Simulation Metrics',
        'Competitive Share-of-Voice Tracking',
        'Automated Action-item Schema Fixer',
        'Priority API Bandwidth (Dedicated Support)',
        'Equivalent to only $20/month'
      ],
      popular: true,
      // PayPal Subscription button form code:
      paypalFormCode: `
        <form action="https://www.paypal.com/cgi-bin/webscr" method="post" target="_top">
          <input type="hidden" name="cmd" value="_s-xclick" />
          <input type="hidden" name="hosted_button_id" value="5XMGEKHSRBESJ" />
          <input type="hidden" name="currency_code" value="USD" />
          <input type="image" src="https://enomai.com/logo.png" border="0" name="submit" title="PayPal - The safer, easier way to pay online!" alt="Subscribe" />
        </form>
      `
    }
  ];

  // Token Credit packs (PayPal payment link details)
  const packages = [
    {
      id: 'tokens-5',
      name: '5 Enomai Tokens Pack',
      tokens: 5,
      price: 10,
      paypalLink: 'https://www.paypal.com/ncp/payment/ABTG82KSPR6HL',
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
      name: '10 Enomai Tokens Pack',
      tokens: 10,
      price: 15,
      paypalLink: 'https://www.paypal.com/ncp/payment/7UKRFU2LEX5JJ',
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
      paypalLink: 'https://www.paypal.com/ncp/payment/ZZNM2J7JTKTHE',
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

      {/* Draft Warning Banner */}
      <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-3">
        <Info className="w-5 h-5 shrink-0" />
        <div className="leading-relaxed">
          <strong>Draft pricing sheet under review:</strong> PayPal subscription forms and token links have been integrated into the code. The purchase buttons below are currently greyed out and set to draft state.
        </div>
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

              {/* Disabled PayPal subscribe form visual wrapper */}
              <button
                disabled={true}
                className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/5 text-slate-400 cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                <span>Subscribe with PayPal (Draft)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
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

              {/* Disabled PayPal link purchase visual wrapper */}
              <button
                disabled={true}
                className="w-full mt-6 py-2.5 rounded-xl font-bold text-xs bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/5 text-slate-400 cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                <span>Buy Credits via PayPal (Draft)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Production Billing Architecture Section */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-primary" />
          Production PayPal Billing Architecture
        </h3>
        <p className="text-xs text-slate-655 dark:text-slate-400 leading-relaxed">
          To transition this pricing plan to production with your active PayPal accounts:
        </p>

        <div className="grid md:grid-cols-2 gap-6 text-xs">
          <div className="space-y-2 bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary" />
              1. Webhook Notification Fulfillment
            </h4>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Register a secure HTTPS endpoint (e.g. `/api/billing/paypal-webhook`) with PayPal Developer portal. Set it to listen for `PAYMENT.SALE.COMPLETED` and `BILLING.SUBSCRIPTION.CREATED` webhook events.
            </p>
            <ul className="space-y-1.5 pl-3 list-disc text-slate-550 mt-2">
              <li>Webhooks verify transaction signatures to prevent spoofing.</li>
              <li>Fulfillment handler increments tokens or sets `is_premium` = 1 in SQLite database based on the metadata custom fields.</li>
            </ul>
          </div>

          <div className="space-y-2 bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200 dark:border-white/5">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary" />
              2. PayPal JavaScript SDK Option
            </h4>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              For a highly responsive user experience, use the `@paypal/react-paypal-js` library. This renders native PayPal buttons inline and completes transactions in a pop-up window without redirecting users away from the dashboard page.
            </p>
          </div>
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
