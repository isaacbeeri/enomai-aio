import React, { useState, useEffect } from 'react';
import { useAuth } from '../App';
import { Link } from 'react-router-dom';
import { 
  Mail, 
  Lock, 
  Sparkles, 
  ArrowRight, 
  Compass, 
  BrainCircuit, 
  Layers, 
  ShieldCheck,
  Globe,
  Loader2,
  X,
  BookOpen,
  MessageSquare,
  Play,
  Image
} from 'lucide-react';

const GoogleIcon = () => (
  <svg className="w-4 h-4 mr-2" viewBox="0 0 24 24" fill="currentColor">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
  </svg>
);

const MicrosoftIcon = () => (
  <svg className="w-4 h-4 mr-2" viewBox="0 0 23 23" fill="currentColor">
    <path d="M0 0h11v11H0z" fill="#F25022"/>
    <path d="M12 0h11v11H12z" fill="#7FBA00"/>
    <path d="M0 12h11v11H0z" fill="#00A4EF"/>
    <path d="M12 12h11v11H12z" fill="#FFB900"/>
  </svg>
);

const WALKTHROUGH_VIDEOS = [
  'oE4yEWatnXY',
  'HqrZHIeGFV4',
  'SljkubwGT1c',
  '4hD9ybp4ioU',
  'SfZY4_qtdrg'
];

export default function Landing() {
  const { login } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // MFA Flow States
  const [mfaStep, setMfaStep] = useState(null); // null | 'setup' | 'challenge'
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaUserId, setMfaUserId] = useState(null);

  // SSO authorization popup mock state
  const [oauthPopup, setOauthPopup] = useState(null); // { provider: 'google' | 'microsoft' }
  const [oauthEmail, setOauthEmail] = useState('');
  const [oauthLoading, setOauthLoading] = useState(false);

  // Forgot / Reset Password States
  const [forgotMode, setForgotMode] = useState(false); // false | 'request' | 'reset'
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetSuccessMessage, setResetSuccessMessage] = useState('');

  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [activeVideoId] = useState(() => {
    const randomIndex = Math.floor(Math.random() * WALKTHROUGH_VIDEOS.length);
    return WALKTHROUGH_VIDEOS[randomIndex];
  });
  
  const [recentAudits, setRecentAudits] = useState([]);
  const [currentAuditIndex, setCurrentAuditIndex] = useState(0);

  // Interactive Showcase Audit States
  const [showcaseUrl, setShowcaseUrl] = useState('');
  const [showcaseLoading, setShowcaseLoading] = useState(false);
  const [showcaseStage, setShowcaseStage] = useState('');
  const [showcaseFavicon, setShowcaseFavicon] = useState('/logo.png');
  const [showcaseResult, setShowcaseResult] = useState(null);
  const [showcaseError, setShowcaseError] = useState('');
  const usernameInputRef = React.useRef(null);

    useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    const emailParam = params.get('email');
    const codeParam = params.get('code');
    if (modeParam === 'reset' || codeParam) {
      setForgotMode('reset');
      if (emailParam) setResetEmail(emailParam);
      if (codeParam) setResetCode(codeParam);
    }
  }, []);

  useEffect(() => {
    const fetchRecentAudits = async () => {
      try {
        const res = await fetch('/api/public/recent-audits');
        if (res.ok) {
          const data = await res.json();
          setRecentAudits(data);
        }
      } catch (err) {
        console.error('Failed to fetch public recent audits:', err);
      }
    };
    fetchRecentAudits();
  }, []);

  useEffect(() => {
    if (recentAudits.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentAuditIndex((prev) => (prev + 1) % recentAudits.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [recentAudits]);

  useEffect(() => {
    const slideInterval = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % 3);
    }, 5000);
    return () => clearInterval(slideInterval);
  }, []);

  const handleRunShowcaseAudit = async (e) => {
    if (e) e.preventDefault();
    if (!showcaseUrl || !showcaseUrl.trim()) return;

    setShowcaseLoading(true);
    setShowcaseError('');
    setShowcaseResult(null);

    const cleanDomain = showcaseUrl.trim().replace(/^https?:\/\//i, '').split('/')[0];
    const initialFavicon = `https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=128`;
    setShowcaseFavicon(initialFavicon);

    try {
      setShowcaseStage('Resolving domain and inspecting web parameters...');
      await new Promise(r => setTimeout(r, 700));

      setShowcaseStage('Crawling site HTML and semantic structure...');
      await new Promise(r => setTimeout(r, 900));

      setShowcaseStage('Evaluating technical accessibility & E-E-A-T credentials...');
      await new Promise(r => setTimeout(r, 800));

      setShowcaseStage('Calculating multi-engine consensus across Gemini, ChatGPT, Claude, and Copilot...');

      const res = await fetch('/api/public/journey-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: showcaseUrl.trim() })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || errData.message || 'Audit failed. Please check the website URL.');
      }

      const data = await res.json();
      setShowcaseResult(data);
      if (data.logo_url) setShowcaseFavicon(data.logo_url);
    } catch (err) {
      setShowcaseError(err.message || 'Failed to run audit.');
    } finally {
      setShowcaseLoading(false);
      setShowcaseStage('');
    }
  };

    const handleRequestPasswordReset = async (e) => {
    e.preventDefault();
    setError('');
    setResetSuccessMessage('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Password reset request failed.');

      setResetSuccessMessage(data.message || 'Reset link & code sent to your email.');
      setForgotMode('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResetSuccessMessage('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail, code: resetCode, newPassword })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Password reset failed.');

      setResetSuccessMessage('Password reset successfully! Please sign in with your new password.');
      setForgotMode(false);
      setIsLogin(true);
      setPassword(newPassword);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const openAuthModal = (loginMode = true) => {
    setIsLogin(loginMode);
    setMfaStep(null);
    setForgotMode(false);
    setError('');
    setResetSuccessMessage('');
    if (email && !usernameOrEmail) {
      setUsernameOrEmail(email);
    } else if (usernameOrEmail && !email) {
      setEmail(usernameOrEmail);
    }
    setAuthModalOpen(true);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const loginIdentifier = isLogin ? (usernameOrEmail || email).trim() : email.trim();

    try {
      if (isLogin) {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ usernameOrEmail: loginIdentifier, password })
        });
        const data = await res.json();

        if (!res.ok) throw new Error(data.error || 'Login failed');

        if (data.mfa_required) {
          setMfaStep('challenge');
          setMfaUserId(data.userId);

          if (data.mfa_setup_needed || data.mfa_secret) {
            setMfaStep('setup');
            setMfaSecret(data.mfa_secret);
            setEmail(data.email || loginIdentifier);
          }
          setLoading(false);
          return;
        }

        login(data.token, data.user);
        setAuthModalOpen(false);
      } else {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), email: email.trim(), password })
        });
        const data = await res.json();

        if (!res.ok) throw new Error(data.error || 'Registration failed');

        if (data.mfa_required) {
          setMfaStep('setup');
          setMfaSecret(data.mfa_secret);
          setMfaUserId(data.userId);
          setLoading(false);
          return;
        }

        setIsLogin(true);
        setError('');
        alert('Registration successful! Please sign in.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfaSetup = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/mfa/setup-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: mfaUserId, code: mfaCode })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'MFA Setup failed');

      login(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfaChallenge = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: mfaUserId, code: mfaCode })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'MFA Verification failed');

      login(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOauthSubmit = async (e) => {
    e.preventDefault();
    if (!oauthEmail) return;

    setOauthLoading(true);
    try {
      const res = await fetch('/api/auth/oauth-mock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: oauthEmail, provider: oauthPopup?.provider })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'SSO authentication failed');

      login(data.token, data.user);
      setOauthPopup(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setOauthLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-between p-4 md:p-8 relative overflow-hidden bg-slate-950 text-slate-100 font-sans">
      {/* Background Decorative Glows */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/10 rounded-full blur-3xl -z-10 pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-indigo-500/10 rounded-full blur-3xl -z-10 pointer-events-none" />

      {/* Top Header Bar with Brand Logo and Action Buttons */}
      <header role="banner" className="w-full max-w-5xl mx-auto flex items-center justify-between py-4 relative z-20 border-b border-white/10 mb-6">
        <nav aria-label="Main Navigation" className="w-full flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3" aria-label="Enomai AIO Home">
            <img src="/logo.png" alt="Logo" className="w-9 h-9 object-contain rounded-xl shadow-lg" onError={(e) => { e.target.style.display = 'none'; }} />
            <span className="text-xl font-black text-white tracking-tight">Enomai AIO</span>
          </Link>

          <div className="flex items-center gap-3">
            <button
              onClick={() => openAuthModal(false)}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold rounded-xl transition-all shadow-sm cursor-pointer"
            >
              Register
            </button>
            <button
              onClick={() => openAuthModal(true)}
              className="px-5 py-2 bg-primary hover:bg-primary/90 text-white text-xs font-extrabold rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center gap-2 cursor-pointer"
            >
              <span>Sign In</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </nav>
      </header>

      {/* Full-Width Hero Explanation Section */}
      <main id="main-content" tabIndex={-1} className="w-full max-w-5xl mx-auto text-center space-y-6 relative z-10 py-6">
        <article itemScope itemType="https://schema.org/TechArticle" className="space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-extrabold uppercase tracking-widest">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Next-Generation Generative Search Engine Intelligence
          </div>

          <h1 id="hero-heading" itemProp="headline" className="text-4xl sm:text-5xl md:text-6xl font-black text-white tracking-tight leading-tight max-w-4xl mx-auto">
            Generative Engine <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-primary via-indigo-400 to-cyan-400 bg-clip-text text-transparent">
              Optimization (GEO)
            </span> Workspace
          </h1>

          <p itemProp="description" className="text-slate-300 text-base md:text-lg leading-relaxed max-w-3xl mx-auto font-normal">
            Empower your brand for the post-search era. Audit content accessibility, simulate AI retrieval indices across Gemini, ChatGPT, Claude, & Copilot, and deploy optimized Q&A schemas.
          </p>
        </article>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => openAuthModal(true)}
            className="px-6 py-3 bg-gradient-to-r from-primary via-indigo-600 to-violet-600 hover:opacity-95 text-white font-extrabold text-xs rounded-xl shadow-xl shadow-primary/25 transition-all flex items-center gap-2 cursor-pointer"
          >
            <span>Sign In to Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <Link
            to="/help"
            className="inline-flex items-center gap-2 px-5 py-3 text-xs font-bold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded-xl transition-all shadow-sm"
          >
            <BookOpen className="w-4 h-4" />
            <span>Browse Help & System Documentation</span>
          </Link>
          <Link
            to="/research/state-of-geo-2024"
            className="inline-flex items-center gap-2 px-5 py-3 text-xs font-bold text-primary hover:text-primary/95 bg-primary/10 hover:bg-primary/20 border border-primary/30 rounded-xl transition-all shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>Read Latest Research</span>
          </Link>
        </div>
      </main>

      {/* Auth Modal Dialog Popup Frame */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-white/20 rounded-3xl p-6 sm:p-8 shadow-2xl relative text-left text-white space-y-4">
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            {forgotMode === 'request' ? (
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-base font-extrabold text-white">Reset Password</h2>
                  <button
                    type="button"
                    onClick={() => { setForgotMode(false); setError(''); }}
                    className="text-xs font-bold text-slate-400 hover:text-white"
                  >
                    &larr; Back to Sign In
                  </button>
                </div>

                <p className="text-xs text-slate-300">
                  Enter your registered account email address. We will verify your account and send a password reset link & security code.
                </p>

                {error && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400 text-center">
                    {error}
                  </div>
                )}

                <form onSubmit={handleRequestPasswordReset} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Email Address</label>
                    <input
                      type="email"
                      name="email"
                      autoComplete="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full bg-slate-950 border border-white/10 rounded-xl py-2.5 px-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-primary hover:bg-primary/95 text-white font-bold text-xs py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
                  >
                    {loading ? 'Sending Code...' : 'Send Reset Link & Code'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            ) : forgotMode === 'reset' ? (
              <div className="space-y-4 text-left">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h2 className="text-base font-extrabold text-white">Enter Security Code</h2>
                  <button
                    type="button"
                    onClick={() => { setForgotMode(false); setError(''); setResetSuccessMessage(''); }}
                    className="text-xs font-bold text-slate-400 hover:text-white"
                  >
                    &larr; Back to Sign In
                  </button>
                </div>

                {resetSuccessMessage && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 text-center">
                    {resetSuccessMessage}
                  </div>
                )}

                {error && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400 text-center">
                    {error}
                  </div>
                )}

                <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Account Email</label>
                    <input
                      type="email"
                      name="email"
                      autoComplete="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full bg-slate-950 border border-white/10 rounded-xl py-2 px-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Security Code</label>
                    <input
                      type="text"
                      name="code"
                      required
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                      placeholder="e.g. AB12CD"
                      className="w-full text-center font-mono font-extrabold bg-slate-950 border border-white/10 rounded-xl py-2 px-3 text-xs text-white uppercase placeholder-slate-500 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">New Password</label>
                    <input
                      type="password"
                      name="newPassword"
                      autoComplete="new-password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-950 border border-white/10 rounded-xl py-2 px-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-primary hover:bg-primary/95 text-white font-bold text-xs py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 mt-2"
                  >
                    {loading ? 'Updating Password...' : 'Update Password & Sign In'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-3">
                  <h2 className="text-lg font-bold text-white">
                    {isLogin ? 'Sign In' : 'Create Account (+5 Tokens)'}
                  </h2>
                  <button
                    onClick={() => { setIsLogin(!isLogin); setError(''); }}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    {isLogin ? 'Need an account?' : 'Already registered?'}
                  </button>
                </div>

                {error && (
                  <div className="p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400 text-center">
                    {error}
                  </div>
                )}

                <form onSubmit={handleAuthSubmit} className="space-y-4 text-left">
                  {!isLogin && (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Username</label>
                      <input
                        type="text"
                        name="username"
                        autoComplete="username"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Choose username"
                        className="w-full bg-slate-950 border border-white/10 rounded-xl py-2 px-3 text-xs text-white placeholder-slate-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      {isLogin ? 'Username or Email' : 'Email Address'}
                    </label>
                    <input
                      type={isLogin ? 'text' : 'email'}
                      name={isLogin ? 'username' : 'email'}
                      autoComplete={isLogin ? 'username' : 'email'}
                      required
                      value={isLogin ? usernameOrEmail : email}
                      onChange={(e) => {
                        const val = e.target.value;
                        setUsernameOrEmail(val);
                        setEmail(val);
                      }}
                      placeholder={isLogin ? 'Username or email' : 'name@company.com'}
                      className="w-full bg-slate-950 border border-white/10 rounded-xl py-2 px-3 text-xs text-white placeholder-slate-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Password</label>
                      {isLogin && (
                        <button
                          type="button"
                          onClick={() => { setForgotMode('request'); setError(''); setResetSuccessMessage(''); }}
                          className="text-[10px] font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer bg-transparent border-0 p-0 shadow-none outline-none"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      name="password"
                      autoComplete={isLogin ? "current-password" : "new-password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-950 border border-white/10 rounded-xl py-2 px-3 text-xs text-white placeholder-slate-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-primary hover:bg-primary/95 text-white font-bold text-xs py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 mt-2 cursor-pointer"
                  >
                    {loading ? 'Processing...' : (isLogin ? 'Sign In to Workspace' : 'Register & Claim 5 Free Tokens')}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* Interactive Showcase Audit & Live Brand GEO Audits Carousel */}
      <div className="w-full max-w-5xl space-y-6 relative z-10 my-8 animate-fade-in">
        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Real-Time Brand GEO Performance</h2>
          <p className="text-xs text-slate-500">Explore live and simulated search visibility audits across five core retrieval traits.</p>
        </div>

        {/* Interactive Showcase Prompt Field */}
        <div className="glass-panel p-5 md:p-6 rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-slate-900/60 to-slate-900/60 shadow-xl space-y-4">
          <div className="text-left">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-primary block mb-1"><Sparkles className="w-3 h-3 text-primary inline-block mr-1" /> Instant Brand Audit Showcase</span>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Test your Brand's score &mdash; enter your website URL
            </h3>
          </div>

          <form onSubmit={handleRunShowcaseAudit} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              required
              value={showcaseUrl}
              onChange={(e) => setShowcaseUrl(e.target.value)}
              placeholder="Enter your website URL (e.g. https://yourcompany.com)"
              className="flex-1 bg-slate-900/80 border border-white/15 rounded-xl py-3 px-4 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
            <button
              type="submit"
              disabled={showcaseLoading || !showcaseUrl.trim()}
              className="px-6 py-3 bg-gradient-to-r from-primary via-indigo-600 to-violet-600 hover:opacity-95 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 shrink-0"
            >
              {showcaseLoading ? 'Auditing...' : 'Run your GEO Journey Audit'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Background Audit Progress with Target Company's Rotating Logo */}
          {showcaseLoading && (
            <div className="p-8 rounded-2xl bg-slate-950/90 border border-primary/40 flex flex-col items-center justify-center text-center space-y-4 animate-fade-in my-4 shadow-2xl">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-primary/40 animate-ping" />
                <div className="w-20 h-20 rounded-full bg-white dark:bg-slate-900 border-2 border-primary shadow-xl flex items-center justify-center overflow-hidden p-2 z-10">
                  <img
                    src={showcaseFavicon}
                    alt="Company Logo"
                    className="w-14 h-14 object-contain animate-spin"
                    style={{ animationDuration: '4s' }}
                    onError={(e) => { e.target.src = '/logo.png'; }}
                  />
                </div>
              </div>
              <div className="space-y-1.5 max-w-md">
                <span className="text-sm font-black text-white block">Evaluating Brand GEO Footprint...</span>
                <span className="text-xs font-semibold text-primary block animate-pulse">
                  {showcaseStage}
                </span>
              </div>
            </div>
          )}

          {showcaseError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400 text-center">
              {showcaseError}
            </div>
          )}

          {/* Results Frame Window with Full Spider Graph */}
          {showcaseResult && !showcaseLoading && (
            <div className="p-6 md:p-8 rounded-2xl bg-slate-950/95 border border-primary/40 shadow-2xl space-y-6 animate-fade-in text-left">
              {/* Header Row */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <img
                    src={showcaseResult.logo_url}
                    alt={showcaseResult.company_name}
                    className="w-12 h-12 object-contain rounded-xl bg-white p-1 border border-white/20 shadow-md"
                    onError={(e) => { e.target.src = '/logo.png'; }}
                  />
                  <div>
                    <h4 className="text-lg font-black text-white">{showcaseResult.company_name}</h4>
                    <a href={showcaseResult.website_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline font-semibold block">
                      {showcaseResult.website_url}
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-3 px-5 py-2.5 rounded-xl bg-primary/20 border border-primary/40 text-primary shadow-inner">
                  <span className="text-xs font-bold uppercase tracking-wider">GEO Overall Score:</span>
                  <span className="text-2xl font-black">{showcaseResult.geo_overall_score}/100</span>
                </div>
              </div>

              {/* Main Results Grid: Left Spider Graph, Right Trait Cards */}
              <div className="grid md:grid-cols-12 gap-6 items-center">
                {/* Left Column: Interactive 5-Axis Spider Radar Graph */}
                <div className="md:col-span-6 flex flex-col items-center justify-center p-4 bg-slate-900/60 rounded-2xl border border-white/10 relative overflow-hidden">
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-2">5-Trait Spider Graph</span>
                  <div className="relative w-[260px] h-[260px] flex items-center justify-center select-none">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white dark:bg-slate-900 border border-primary/40 shadow-lg flex items-center justify-center overflow-hidden p-1 z-20">
                      <img 
                        src={showcaseResult.logo_url} 
                        alt={showcaseResult.company_name} 
                        className="w-9 h-9 object-contain"
                        onError={(e) => { e.target.src = '/logo.png'; }}
                      />
                    </div>

                    <svg width="260" height="260" className="w-full h-full text-slate-400">
                      {[2.5, 5, 7.5, 10].map((level) => {
                        const points = Array.from({ length: 5 }).map((_, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const x = 130 + Math.cos(angle) * 85 * (level / 10);
                          const y = 130 + Math.sin(angle) * 85 * (level / 10);
                          return `${x},${y}`;
                        }).join(' ');
                        return (
                          <polygon
                            key={level}
                            points={points}
                            fill="none"
                            stroke="currentColor"
                            className="text-white/10"
                            strokeWidth="1"
                          />
                        );
                      })}

                      {Array.from({ length: 5 }).map((_, idx) => {
                        const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                        const x = 130 + Math.cos(angle) * 85;
                        const y = 130 + Math.sin(angle) * 85;
                        return (
                          <line
                            key={idx}
                            x1="130"
                            y1="130"
                            x2={x}
                            y2={y}
                            stroke="currentColor"
                            className="text-white/10"
                            strokeWidth="1"
                          />
                        );
                      })}

                      {(() => {
                        const traitVals = [
                          showcaseResult.geo_traits?.technical_accessibility || 7.5,
                          showcaseResult.geo_traits?.content_snippability || 7.0,
                          showcaseResult.geo_traits?.semantic_relevance || 8.0,
                          showcaseResult.geo_traits?.topical_authority || 7.2,
                          showcaseResult.geo_traits?.brand_mentions || 6.8
                        ];
                        const polyPoints = traitVals.map((val, idx) => {
                          const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                          const norm = Math.min(10, Math.max(1, val));
                          const x = 130 + Math.cos(angle) * 85 * (norm / 10);
                          const y = 130 + Math.sin(angle) * 85 * (norm / 10);
                          return `${x},${y}`;
                        }).join(' ');

                        return (
                          <polygon
                            points={polyPoints}
                            fill="rgba(124, 58, 237, 0.35)"
                            stroke="#7c3aed"
                            strokeWidth="2.5"
                          />
                        );
                      })()}

                      {['Technical', 'Snippability', 'Relevance', 'Authority', 'Mentions'].map((label, idx) => {
                        const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                        const x = 130 + Math.cos(angle) * 106;
                        const y = 130 + Math.sin(angle) * 106;
                        let textAnchor = 'middle';
                        if (Math.cos(angle) > 0.1) textAnchor = 'start';
                        else if (Math.cos(angle) < -0.1) textAnchor = 'end';
                        
                        return (
                          <text
                            key={idx}
                            x={x}
                            y={y + 3}
                            textAnchor={textAnchor}
                            className="text-[8.5px] font-bold fill-slate-300 uppercase font-sans"
                          >
                            {label}
                          </text>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                <div className="md:col-span-6 space-y-2.5">
                  {[
                    { label: 'Technical Accessibility', val: showcaseResult.geo_traits?.technical_accessibility, desc: 'Mobile responsiveness & Lighthouse index' },
                    { label: 'Content Snippability', val: showcaseResult.geo_traits?.content_snippability, desc: 'LLM snippet extraction readiness' },
                    { label: 'Semantic Relevance', val: showcaseResult.geo_traits?.semantic_relevance, desc: 'Entity graph alignment density' },
                    { label: 'Topical Authority', val: showcaseResult.geo_traits?.topical_authority, desc: 'E-E-A-T credentials & citation trust' },
                    { label: 'Brand Mentions', val: showcaseResult.geo_traits?.brand_mentions, desc: 'Cross-engine referral citation frequency' }
                  ].map((t) => (
                    <div key={t.label} className="p-3 rounded-xl bg-slate-900 border border-white/10 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-white block">{t.label}</span>
                        <span className="text-[10px] text-slate-400 block">{t.desc}</span>
                      </div>
                      <div className="px-2.5 py-1 rounded-lg bg-primary/20 border border-primary/30 text-primary font-black text-xs shrink-0">
                        {t.val ? `${t.val}/10` : '7.5/10'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Conversion Invitation Banner */}
              <div className="p-5 rounded-xl bg-gradient-to-r from-violet-600/30 via-primary/30 to-indigo-600/30 border border-primary/50 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary text-white mb-1.5"><Sparkles className="w-3 h-3 text-white inline-block" /> Exclusive Offer</span>
                  <h5 className="text-sm font-extrabold text-white">
                    Enroll now to unlock your full detailed report & get 5 FREE tokens!
                  </h5>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Gain access to Q&A Schema generation, multi-engine tracking, and PDF exports.
                  </p>
                </div>

                <button
                  onClick={() => {
                      setIsLogin(false);
                      const regForm = document.getElementById('hero-heading') || document.querySelector('form');
                      if (regForm) regForm.scrollIntoView({ behavior: 'smooth' });
                      setTimeout(() => {
                        if (usernameInputRef.current) {
                          usernameInputRef.current.focus();
                        }
                      }, 350);
                    }}
                  className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white font-bold text-xs rounded-xl shadow-lg transition-all shrink-0 flex items-center gap-1.5"
                >
                  <span>Create Free Account (+5 Tokens)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Brand GEO Audits Carousel (with Purple Filled Spider Polygon drawn!) */}
        {recentAudits.length > 0 && (
          <div className="glass-panel rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-around gap-8 bg-slate-900/40 border border-slate-200/50 dark:border-white/10 shadow-2xl relative overflow-hidden">
            <div className="relative w-[300px] h-[300px] flex items-center justify-center shrink-0 select-none">
              <div 
                key={currentAuditIndex}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-white dark:bg-slate-900 border border-slate-250 dark:border-white/10 shadow-lg flex items-center justify-center overflow-hidden z-20"
              >
                {recentAudits[currentAuditIndex].logo_url ? (
                  <img 
                    src={recentAudits[currentAuditIndex].logo_url} 
                    alt={recentAudits[currentAuditIndex].company_name} 
                    className="w-12 h-12 object-contain animate-spin" style={{ animationDuration: '8s' }}
                    onError={(e) => {
                      e.target.style.display = 'none';
                      const initialsDiv = e.target.nextSibling;
                      if (initialsDiv) initialsDiv.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div 
                  className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-indigo-500 text-white font-extrabold text-lg flex items-center justify-center shadow-inner animate-spin"
                  style={{ display: recentAudits[currentAuditIndex].logo_url ? 'none' : 'flex', animationDuration: '8s' }}
                >
                  {(recentAudits[currentAuditIndex].company_name || 'E')[0].toUpperCase()}
                </div>
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-primary text-white text-[9px] font-black tracking-tight shadow-md border border-white dark:border-slate-900 leading-none">
                  {Math.round(recentAudits[currentAuditIndex].geo_overall_score)}
                </span>
              </div>

              <svg width="300" height="300" className="w-full h-full text-slate-400 dark:text-slate-350">
                {[2.5, 5, 7.5, 10].map((level) => {
                  const points = Array.from({ length: 5 }).map((_, idx) => {
                    const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                    const x = 150 + Math.cos(angle) * 100 * (level / 10);
                    const y = 150 + Math.sin(angle) * 100 * (level / 10);
                    return `${x},${y}`;
                  }).join(' ');
                  return (
                    <polygon
                      key={level}
                      points={points}
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-200 dark:text-white/5"
                      strokeWidth="1"
                    />
                  );
                })}
                {Array.from({ length: 5 }).map((_, idx) => {
                  const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                  const x = 150 + Math.cos(angle) * 100;
                  const y = 150 + Math.sin(angle) * 100;
                  return (
                    <line
                      key={idx}
                      x1="150"
                      y1="150"
                      x2={x}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-white/5"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Score polygon for changing demo sample! */}
                {(() => {
                  const traits = recentAudits[currentAuditIndex].geo_traits || {};
                  const keys = ['technical_accessibility', 'content_snippability', 'semantic_relevance', 'topical_authority', 'brand_mentions'];
                  const scorePoints = keys.map((key, idx) => {
                    let val = (traits[key] || 7);
                    if (val > 10) val = val / 10;
                    const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                    const x = 150 + Math.cos(angle) * 100 * (val / 10);
                    const y = 150 + Math.sin(angle) * 100 * (val / 10);
                    return `${x},${y}`;
                  }).join(' ');
                  return (
                    <polygon
                      points={scorePoints}
                      fill="rgba(124, 58, 237, 0.35)"
                      stroke="#7c3aed"
                      strokeWidth="2.5"
                      className="transition-all duration-700 ease-in-out"
                    />
                  );
                })()}

                {['Technical', 'Snippability', 'Relevance', 'Authority', 'Mentions'].map((label, idx) => {
                  const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                  const x = 150 + Math.cos(angle) * 122;
                  const y = 150 + Math.sin(angle) * 122;
                  let textAnchor = 'middle';
                  if (Math.cos(angle) > 0.1) textAnchor = 'start';
                  else if (Math.cos(angle) < -0.1) textAnchor = 'end';
                  
                  return (
                    <text
                      key={idx}
                      x={x}
                      y={y + 4}
                      textAnchor={textAnchor}
                      className="text-[9px] font-bold fill-slate-500 dark:fill-slate-400 font-sans tracking-wide uppercase"
                    >
                      {label}
                    </text>
                  );
                })}
              </svg>
            </div>

            <div className="space-y-4 text-left max-w-md">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-primary">Live Audit Sample</span>
                <h3 className="text-2xl font-black text-white">{recentAudits[currentAuditIndex].company_name}</h3>
                <a href={recentAudits[currentAuditIndex].website_url} target="_blank" rel="noopener noreferrer" className="text-xs text-slate-400 hover:text-primary transition-colors">
                  {recentAudits[currentAuditIndex].website_url}
                </a>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-900 border border-white/5">
                  <span className="text-[9px] text-slate-400 block uppercase font-bold">Overall GEO Score</span>
                  <span className="text-base font-black text-primary">{Math.round(recentAudits[currentAuditIndex].geo_overall_score)}/100</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900 border border-white/5">
                  <span className="text-[9px] text-slate-400 block uppercase font-bold">Topical Authority</span>
                  <span className="text-base font-black text-white">{recentAudits[currentAuditIndex].geo_traits?.topical_authority || 7}/10</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Video Walkthrough & Guide */}
      <div className="w-full max-w-4xl space-y-4 relative z-10 mt-8">
        <div className="text-center">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Video Walkthrough & Guide</h2>
          <p className="text-xs text-slate-500 mt-1">Watch our comprehensive platform demonstration to get started.</p>
        </div>
        <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-slate-200/50 dark:border-white/10 shadow-2xl">
          <iframe
            src={`https://www.youtube.com/embed/${activeVideoId}`}
            title="Enomai Video Guide"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      </div>

      {/* 4. Platform Preview & Features Slideshow (Carousel) */}
      <div className="w-full max-w-4xl space-y-4 relative z-10 mt-8">
        <div className="text-center">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200">Platform Preview & Features</h2>
          <p className="text-xs text-slate-500 mt-1">Take a closer look at our Generative Engine Optimization interface.</p>
        </div>
        
        <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-2xl overflow-hidden bg-slate-900/40 border border-slate-200/50 dark:border-white/10 shadow-2xl p-4 flex flex-col justify-between group">
          <div className="flex items-center justify-between border-b border-slate-200/10 dark:border-white/5 pb-2 mb-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/85" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/85" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/85" />
            </div>
            <span className="text-[10px] text-slate-500 font-mono">https://enomai.com/dashboard/preview</span>
            <div className="w-10" />
          </div>

          <div className="relative flex-1 w-full overflow-hidden rounded-xl bg-slate-950/20 flex items-center justify-center">
            {[
              '/slide-2.png',
              '/slide-3.png',
              '/slide-4.png'
            ].map((slideSrc, idx) => (
              <div
                key={idx}
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out flex items-center justify-center p-2 ${
                  currentSlideIndex === idx ? 'opacity-100 z-10' : 'opacity-0 z-0'
                }`}
              >
                <img
                  src={slideSrc}
                  alt={`Slideshow Screen ${idx + 2}`}
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center gap-2 mt-4">
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setCurrentSlideIndex(idx)}
                className={`w-2 h-2 rounded-full transition-all ${
                  currentSlideIndex === idx ? 'bg-primary w-4' : 'bg-slate-500 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full max-w-5xl mt-12 pt-8 pb-4 border-t border-slate-200/50 dark:border-white/5 flex flex-col items-center gap-6 relative z-10">
        <div className="w-full flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="Logo" className="w-6 h-6 rounded object-contain shrink-0" onError={(e) => { e.target.style.display = 'none'; }} />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Enomai AIO</span>
          </div>

          {/* Partnership Badge with Tooltip Balloon */}
          <div className="relative group flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-50 dark:bg-white/5 border border-slate-200/50 dark:border-white/5 cursor-pointer transition-colors hover:bg-slate-100 dark:hover:bg-white/10 select-none">
            <img src="/score-logo.png" alt="Score Logo" className="h-3.5 object-contain" />
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Enomai is a proud partner of{' '}
              <a 
                href="https://www.score-worldwide.com/" 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-primary hover:underline font-bold"
                onClick={(e) => e.stopPropagation()}
              >
                Score-Worldwide
              </a>
            </span>
            
            {/* Tooltip Balloon */}
            <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 w-80 p-3 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md border border-slate-200/50 dark:border-white/15 rounded-xl shadow-2xl opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 transition-all duration-300 ease-out z-50 text-left">
              <p className="text-[11px] leading-relaxed text-slate-200 font-medium">
                Ranking well in Google, Gemini, and ChatGPT is possible when your web pages meet the right criteria. This works up to a certain point, and then your web pages get stuck. From this point on, it is important that you get high-quality, but above all relevant, backlinks that point to your web pages.
              </p>
              <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900/95 dark:border-t-slate-950/95"></div>
            </div>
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
        </div>

        <div className="w-full flex items-center justify-center border-t border-slate-200/10 dark:border-white/5 pt-4">
          <p className="text-[10px] text-slate-400 dark:text-slate-650">
            &copy; 2026 Enomai AIO. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}





