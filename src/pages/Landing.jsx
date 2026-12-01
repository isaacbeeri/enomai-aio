import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../App';
import { Link } from 'react-router-dom';
import LocalQrCode from '../components/LocalQrCode';
import {
  Mail,
  Lock,
  Sparkles,
  ArrowRight,
  Compass,
  BrainCircuit,
  Layers,
  Shield,
  ShieldCheck,
  Globe,
  Loader2,
  X,
  BookOpen,
  MessageSquare,
  Play,
  Heart,
  Check,
  Menu,
  AlertTriangle,
  Search,
  BarChart3,
  FileCode,
  Download,
  CheckCircle2,
  Zap
} from 'lucide-react';

const GoogleIcon = () => (
  <svg className="w-4 h-4 mr-2 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
  </svg>
);

const MicrosoftIcon = () => (
  <svg className="w-4 h-4 mr-2 shrink-0" viewBox="0 0 23 23" fill="currentColor" aria-hidden="true">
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
  'SfZY4_qtdrg',
  'jY_Tyvnq5DA'
];

const getBrandColor = (domain) => {
  const d = (domain || '').toLowerCase();
  if (d.includes('apple')) return '#1e1e1e';
  if (d.includes('google')) return '#4285f4';
  if (d.includes('microsoft')) return '#f25022';
  if (d.includes('facebook') || d.includes('meta')) return '#0668e1';
  if (d.includes('amazon')) return '#ff9900';
  if (d.includes('netflix')) return '#e50914';
  if (d.includes('spotify')) return '#1db954';
  if (d.includes('adobe')) return '#ff0000';
  if (d.includes('github')) return '#24292e';
  if (d.includes('nike')) return '#111111';
  if (d.includes('tesla')) return '#cc0000';
  if (d.includes('stripe')) return '#635bff';
  if (d.includes('datadog')) return '#7c3aed';
  return '#7C3AED';
};

export default function Landing() {
  const { login } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState('screens'); // 'screens' | 'video'

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // MFA Flow States
  const [mfaStep, setMfaStep] = useState(null);
  const [pendingOptionalAuth, setPendingOptionalAuth] = useState(null);
  const [agreeTc, setAgreeTc] = useState(false);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaOtpAuthUrl, setMfaOtpAuthUrl] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaUserId, setMfaUserId] = useState(null);
  const [mfaToken, setMfaToken] = useState('');
  const [oauthProviders, setOauthProviders] = useState({ google: false, microsoft: false, loaded: false });

  // Forgot / Reset Password States
  const [inviteMode, setInviteMode] = useState(false);
  const [inviteToken, setInviteToken] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteNotice, setInviteNotice] = useState('');
  const [forgotMode, setForgotMode] = useState(/** @type {boolean | 'request' | 'reset'} */ (false));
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

  const [showcaseUrl, setShowcaseUrl] = useState('');
  const [showcaseLoading, setShowcaseLoading] = useState(false);
  const [showcaseStage, setShowcaseStage] = useState('');
  const [showcaseResult, setShowcaseResult] = useState(null);
  const [showcaseError, setShowcaseError] = useState('');
  const [showcaseFavicon, setShowcaseFavicon] = useState('');
  const showcaseInputRef = useRef(null);

  const openAuthModal = (mode = 'login') => {
    setIsLogin(mode === 'login');
    setInviteMode(mode === 'invite');
    if (mode !== 'invite') {
      setInviteToken('');
      setConfirmPassword('');
      setInviteNotice('');
    }
    setForgotMode(false);
    setMfaStep(null);
    setMfaOtpAuthUrl('');
    setMfaToken('');
    setError('');
    setResetSuccessMessage('');
    setMobileMenuOpen(false);
    setAuthModalOpen(true);
  };

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (ev) => {
      if (ev.key === 'Escape' && !loading) {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, loading]);

  useEffect(() => {
    const fetchRecentAudits = async () => {
      try {
        const res = await fetch('/api/public/recent-audits');
        if (res.ok) {
          const data = await res.json();
          setRecentAudits(Array.isArray(data) ? data : []);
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
    }, 4500);
    return () => clearInterval(interval);
  }, [recentAudits]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % 3);
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  // Helper to store email in a persistent cookie (30 days)
  const rememberEmail = (emailVal) => {
    if (!emailVal) return;
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `enomai_remembered_email=${encodeURIComponent(emailVal)}; max-age=${30 * 24 * 60 * 60}; path=/; SameSite=Strict${secureFlag}`;
    localStorage.setItem('enomai_last_email', emailVal);
  };

  // Helper to read cookie by name
  const getCookie = (name) => {
    const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
    return match ? decodeURIComponent(match[2]) : null;
  };

  // Pre-fill email prompt from cookie on load
  useEffect(() => {
    const remembered = getCookie('enomai_remembered_email') || localStorage.getItem('enomai_last_email');
    if (remembered) {
      setUsernameOrEmail(remembered);
      setEmail(remembered);
      setResetEmail(remembered);
    }
  }, []);

  // Check which verified server-side OAuth providers are configured
  useEffect(() => {
    let active = true;
    fetch('/api/auth/oauth/providers')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setOauthProviders({
            google: Boolean(data.google),
            microsoft: Boolean(data.microsoft),
            loaded: true,
          });
        }
      })
      .catch(() => {
        if (active) setOauthProviders((prev) => ({ ...prev, loaded: true }));
      });
    return () => { active = false; };
  }, []);

  // Handle deep links such as OAuth callbacks (?oauth_code=...), password reset emails (?mode=reset), or ?mode=login / register
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const mode = (params.get('mode') || '').toLowerCase();
      const paramEmail = params.get('email');
      const paramCode = params.get('code');
      const paramToken = params.get('token');
      const oauthCode = params.get('oauth_code');
      const oauthError = params.get('oauth_error');

      if (oauthCode) {
        window.history.replaceState({}, '', window.location.pathname);
        setAuthModalOpen(true);
        setLoading(true);
        setError('');
        fetch('/api/auth/oauth/exchange', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: oauthCode }),
        })
          .then(async (res) => {
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'OAuth sign-in failed');
            return data;
          })
          .then((data) => {
            if (data.mfa_required) {
              setMfaUserId(data.userId);
              setMfaToken(data.mfa_token || '');
              if (data.email) setEmail(data.email);
              if (data.mfa_secret) {
                setMfaSecret(data.mfa_secret);
                setMfaOtpAuthUrl(data.otpauth_url || '');
                setMfaStep('setup');
              } else {
                setMfaOtpAuthUrl('');
                setMfaStep('challenge');
              }
            } else if (data.mfa_recommended && data.mfa_setup && data.token) {
              rememberEmail(data.user?.email || '');
              setPendingOptionalAuth({ token: data.token, user: data.user });
              setMfaUserId(data.mfa_setup.userId);
              setMfaToken(data.mfa_setup.mfa_token || '');
              if (data.mfa_setup.email) setEmail(data.mfa_setup.email);
              setMfaSecret(data.mfa_setup.mfa_secret || '');
              setMfaOtpAuthUrl(data.mfa_setup.otpauth_url || '');
              setMfaStep('setup');
            } else if (data.token && data.user) {
              rememberEmail(data.user.email);
              login(data.token, data.user);
            } else {
              throw new Error('Unexpected OAuth response');
            }
          })
          .catch((err) => {
            setError(err.message || 'OAuth sign-in failed. Please try again.');
          })
          .finally(() => {
            setLoading(false);
          });
      } else if (oauthError) {
        openAuthModal(mode === 'register' ? 'register' : 'login');
        setError(oauthError);
        window.history.replaceState({}, '', window.location.pathname);
      } else if (mode === 'invite') {
        if (paramEmail) {
          setEmail(paramEmail.trim());
          setUsernameOrEmail(paramEmail.trim());
        }
        if (paramToken) setInviteToken(paramToken.trim());
        setInviteMode(true);
        setIsLogin(false);
        setForgotMode(false);
        setMfaStep(null);
        setPassword('');
        setConfirmPassword('');
        setAgreeTc(true);
        setInviteNotice('Your Enomai AIO account has been pre-provisioned with 5 free audit credits. Set your password below, then optionally configure 2FA to sign in.');
        setError('');
        setResetSuccessMessage('');
        setAuthModalOpen(true);
        window.history.replaceState({}, '', window.location.pathname);
      } else if (mode === 'reset') {
        if (paramEmail) setResetEmail(paramEmail);
        if (paramCode) setResetCode(paramCode.trim().toUpperCase());
        setIsLogin(true);
        setInviteMode(false);
        setMfaStep(null);
        setForgotMode('reset');
        setError('');
        setResetSuccessMessage('');
        setAuthModalOpen(true);
        window.history.replaceState({}, '', window.location.pathname);
      } else if (mode === 'login' || mode === 'register') {
        openAuthModal(mode);
        if (paramEmail) {
          setEmail(paramEmail.trim());
          setUsernameOrEmail(paramEmail.trim());
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignore malformed query strings
    }
  }, []);

  const handleOauthClick = (provider) => {
    setError('');
    const label = provider === 'google' ? 'Google' : 'Microsoft';
    if (oauthProviders.loaded && !oauthProviders[provider]) {
      setError(`${label} Sign-In requires ${provider.toUpperCase()}_CLIENT_ID and ${provider.toUpperCase()}_CLIENT_SECRET to be configured in GCP Secret Manager. Meanwhile, sign in with Email & Password or click "Forgot Password?" below.`);
      return;
    }
    window.location.assign(`/api/auth/${provider}`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if ((!isLogin || inviteMode) && !agreeTc) {
      setError('You must accept the Terms & Conditions to continue.');
      setLoading(false);
      return;
    }

    if (inviteMode) {
      if (String(password).length < 6) {
        setError('Password must be at least 6 characters long.');
        setLoading(false);
        return;
      }
      if (confirmPassword && password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter.');
        setLoading(false);
        return;
      }
    }

    const endpoint = inviteMode
      ? '/api/auth/accept-invite'
      : isLogin
        ? '/api/auth/login'
        : '/api/auth/register';
    const body = inviteMode
      ? { email: email || usernameOrEmail, password, agree_tc: agreeTc, token: inviteToken }
      : isLogin
        ? { usernameOrEmail, password }
        : { email, password, agree_tc: agreeTc };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      if (data.invite_claim_required) {
        const targetEmail = data.email || usernameOrEmail || email;
        setEmail(targetEmail);
        setUsernameOrEmail(targetEmail);
        setInviteMode(true);
        setIsLogin(false);
        setPassword('');
        setConfirmPassword('');
        setAgreeTc(true);
        setInviteNotice(data.message || 'Your account was pre-invited! Choose a password below to activate your account.');
        setError('');
        setLoading(false);
        return;
      }

      setInviteMode(false);
      setInviteToken('');
      setConfirmPassword('');
      setInviteNotice('');

      if (data.mfa_required) {
        setMfaUserId(data.userId);
        setMfaToken(data.mfa_token || '');
        if (data.email) {
          setEmail(data.email);
        }
        if (data.mfa_secret) {
          setMfaSecret(data.mfa_secret);
          setMfaOtpAuthUrl(data.otpauth_url || '');
          setMfaStep('setup');
        } else {
          setMfaOtpAuthUrl('');
          setMfaStep('challenge');
        }
      } else if (data.mfa_recommended && data.mfa_setup && data.token) {
        rememberEmail(data.user?.email || email);
        setPendingOptionalAuth({ token: data.token, user: data.user });
        setMfaUserId(data.mfa_setup.userId);
        setMfaToken(data.mfa_setup.mfa_token || '');
        if (data.mfa_setup.email) setEmail(data.mfa_setup.email);
        setMfaSecret(data.mfa_setup.mfa_secret || '');
        setMfaOtpAuthUrl(data.mfa_setup.otpauth_url || '');
        setMfaStep('setup');
      } else if (data.pending_approval || !data.token) {
        if (data.email || data.user?.email) {
          setEmail(data.email || data.user.email);
        }
        setMfaStep('pending_approval');
      } else {
        rememberEmail(
          data.user?.email || (isLogin && usernameOrEmail.includes('@') ? usernameOrEmail : email)
        );
        login(data.token, data.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRunShowcaseAudit = async (e, overrideUrl = null) => {
    if (e) e.preventDefault();
    const targetUrl = String(overrideUrl !== null ? overrideUrl : showcaseUrl).trim();
    if (!targetUrl) return;
    if (overrideUrl !== null) {
      setShowcaseUrl(overrideUrl);
    }

    setShowcaseLoading(true);
    setShowcaseError('');
    setShowcaseResult(null);

    const cleanDomain = targetUrl.replace(/^https?:\/\//i, '').split('/')[0];
    const initialFavicon = `https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=128`;
    setShowcaseFavicon(initialFavicon);

    try {
      setShowcaseStage('Resolving domain and inspecting web parameters...');
      await new Promise(r => setTimeout(r, 150));

      setShowcaseStage('Crawling site HTML and semantic structure...');
      await new Promise(r => setTimeout(r, 150));

      setShowcaseStage('Evaluating technical accessibility & E-E-A-T credentials...');
      await new Promise(r => setTimeout(r, 150));

      setShowcaseStage('Calculating consensus across Gemini, ChatGPT, Claude, and Copilot...');

      const startRes = await fetch('/api/public/journey-audit/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl })
      });

      const startData = await startRes.json();
      if (!startRes.ok && startRes.status !== 202) {
        throw new Error(startData.error || startData.message || 'Audit failed. Please check the website URL.');
      }

      let data;
      if (startData.status === 'completed' && startData.result) {
        data = startData.result;
      } else {
        const jobId = startData.job_id;
        if (!jobId) {
          throw new Error('Audit failed to initialize.');
        }
        const pollDeadline = Date.now() + 180000;
        let consecutiveErrors = 0;
        while (Date.now() < pollDeadline) {
          await new Promise((r) => setTimeout(r, 1500));
          let pollRes;
          let pollData;
          try {
            pollRes = await fetch(`/api/public/journey-audit/status/${encodeURIComponent(jobId)}`);
            pollData = await pollRes.json();
            consecutiveErrors = 0;
          } catch (pollErr) {
            consecutiveErrors += 1;
            if (consecutiveErrors >= 4) throw pollErr;
            continue;
          }
          if (!pollRes.ok) {
            throw new Error(pollData.error || 'Failed to check audit status.');
          }
          if (pollData.stage) {
            setShowcaseStage(pollData.stage);
          }
          if (pollData.status === 'failed') {
            throw new Error(pollData.error || pollData.result?.error || 'Audit failed. Please check the website URL.');
          }
          if (pollData.status === 'completed') {
            data = pollData.result || {};
            break;
          }
        }
        if (!data) {
          throw new Error('Audit timed out while waiting for completion. Please try again.');
        }
      }
      setShowcaseResult(data);
      if (data.logo_url) setShowcaseFavicon(data.logo_url);
    } catch (err) {
      setShowcaseError(err.message || 'Failed to run audit.');
    } finally {
      setShowcaseLoading(false);
      setShowcaseStage('');
    }
  };

  const handleVerifyMfaSetup = async (e) => {
    e.preventDefault();
    if (!mfaCode) return;
    setLoading(true);
    setError('');

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (pendingOptionalAuth?.token) {
        headers['Authorization'] = `Bearer ${pendingOptionalAuth.token}`;
      }
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: mfaUserId, code: mfaCode, mfa_token: mfaToken })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'MFA Setup verification failed');
      }

      setMfaCode('');
      setMfaSecret('');
      setMfaOtpAuthUrl('');
      setMfaToken('');
      if (data.pending_approval || !data.token) {
        if (data.email || data.user?.email) {
          setEmail(data.email || data.user.email);
        }
        setMfaStep('pending_approval');
        return;
      }
      setMfaStep(null);
      rememberEmail(data.user?.email);
      login(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfaChallenge = async (e) => {
    e.preventDefault();
    if (!mfaCode) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login-mfa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ userId: mfaUserId, code: mfaCode, mfa_token: mfaToken })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'MFA Code verification failed');
      }

      setMfaStep(null);
      setMfaCode('');
      setMfaToken('');
      rememberEmail(data.user?.email);
      login(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordRequest = async (e) => {
    e.preventDefault();
    const trimmed = resetEmail.trim();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    setResetSuccessMessage('');

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to request reset code');
      }
      if (data.email) {
        setResetEmail(data.email);
      }
      setResetSuccessMessage(data.message);
      setForgotMode('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = resetEmail.trim();
    const trimmedCode = resetCode.trim();
    if (!trimmedEmail || !trimmedCode || !newPassword) return;
    setLoading(true);
    setError('');
    setResetSuccessMessage('');

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, code: trimmedCode, newPassword })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset password');
      }
      rememberEmail(trimmedEmail);
      setUsernameOrEmail(trimmedEmail);
      setResetSuccessMessage(data.message);
      setTimeout(() => {
        setForgotMode(false);
        setResetCode('');
        setNewPassword('');
        setResetSuccessMessage('');
        setIsLogin(true);
      }, 2500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };



  const activeRecentAudit = recentAudits.length > 0 ? recentAudits[currentAuditIndex] : null;
  const scrollToLiveAudit = () => {
    const el = document.getElementById('live-audit');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTimeout(() => {
      showcaseInputRef.current?.focus();
    }, 350);
  };

  return (
    <div className="min-h-screen bg-white text-[#141026] font-sans antialiased selection:bg-[#7C3AED] selection:text-white">
      {/* Top Sticky Light Navigation Bar */}
      <header className="sticky top-0 z-40 w-full bg-white/90 backdrop-blur-md border-b border-[#EFEAF8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 hover:opacity-90 transition-opacity"
          >
            <img
              src="/logo.png"
              alt="Enomai AIO - Generative Engine Optimization Platform Logo"
              width="32"
              height="32"
              loading="eager"
              decoding="async"
              className="w-8 h-8 rounded-lg object-contain"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <span className="font-extrabold text-lg tracking-tight text-[#141026]">
              Enomai<span className="text-[#8B5CF6]">AIO</span>
            </span>
          </Link>

          <nav aria-label="Landing Navigation" className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#524C66]">
            <a href="#live-audit" className="hover:text-[#7C3AED] transition-colors">Live Audit</a>
            <a href="#platform-preview" className="hover:text-[#7C3AED] transition-colors">Platform</a>
            <a href="#web-builder-files" className="hover:text-[#7C3AED] transition-colors">Web Builder Files</a>
            <a href="#capabilities" className="hover:text-[#7C3AED] transition-colors">Capabilities</a>
            <a href="#compare" className="hover:text-[#7C3AED] transition-colors">Compare</a>
            <Link to="/research/state-of-geo-2024" className="hover:text-[#7C3AED] transition-colors">Research</Link>
            <Link to="/help" className="hover:text-[#7C3AED] transition-colors">Docs</Link>
            <Link to="/blog" className="hover:text-[#7C3AED] transition-colors">Blog</Link>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-xl border border-[#E4DBF5] bg-white hover:bg-[#FAF8FF] text-[#141026] font-semibold text-sm transition-colors cursor-pointer"
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm shadow-sm shadow-[#7C3AED]/25 transition-all cursor-pointer"
            >
              Start Free Account
            </button>
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-xl border border-[#E4DBF5] text-[#141026] hover:bg-[#FAF8FF] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#EFEAF8] bg-white px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-2 text-sm font-medium text-[#524C66]">
              <a href="#live-audit" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Live Audit</a>
              <a href="#platform-preview" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Platform</a>
              <a href="#web-builder-files" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Web Builder Files</a>
              <a href="#capabilities" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Capabilities</a>
              <a href="#compare" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Compare</a>
              <Link to="/research/state-of-geo-2024" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Research</Link>
              <Link to="/help" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Docs</Link>
              <Link to="/blog" onClick={() => setMobileMenuOpen(false)} className="py-1.5 hover:text-[#7C3AED]">Blog</Link>
            </div>
            <div className="pt-2 border-t border-[#EFEAF8] flex gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="flex-1 py-2.5 rounded-xl border border-[#E4DBF5] text-[#141026] font-semibold text-sm cursor-pointer"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="flex-1 py-2.5 rounded-xl bg-[#7C3AED] text-white font-semibold text-sm cursor-pointer"
              >
                Start Free Account
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" role="main" className="w-full">
        {/* 1. Centered Airy Editorial Hero */}
        <section aria-label="Enomai AIO Overview" className="w-full bg-white pt-12 sm:pt-16 pb-12 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            {/* 3 Capability Micro-Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE2F8] bg-[#FAF8FF] text-xs font-semibold text-[#4C3F6B]">
                <Compass className="w-3.5 h-3.5 text-[#7C3AED]" />
                Multi-Model GEO Audits
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE2F8] bg-[#FAF8FF] text-xs font-semibold text-[#4C3F6B]">
                <FileCode className="w-3.5 h-3.5 text-[#9333EA]" />
                Auto Web Builder Files
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE2F8] bg-[#FAF8FF] text-xs font-semibold text-[#4C3F6B]">
                <BrainCircuit className="w-3.5 h-3.5 text-[#B55FA8]" />
                Fact-Checked Q&amp;A &amp; Schema
              </span>
            </div>

            {/* Confident Display Headline */}
            <h1
              id="hero-heading"
              className="text-4xl sm:text-5xl md:text-[3.75rem] font-extrabold tracking-[-0.03em] leading-[1.08] text-[#141026]"
            >
              Your brand,{' '}
              <span className="bg-gradient-to-r from-[#7C3AED] via-[#9D4EDD] to-[#B55FA8] bg-clip-text text-transparent">
                unmissably cited
              </span>{' '}
              <br className="hidden sm:inline" />
              on every AI Search
            </h1>

            {/* Direct Answer Subtitle (Preserved AIO class) */}
            <p className="aio-direct-answer text-base sm:text-lg text-[#524C66] max-w-2xl mx-auto leading-relaxed font-normal">
              <strong className="font-semibold text-[#141026]">Enomai AIO is</strong> the Generative Engine Optimization (GEO) platform that audits how your brand is understood across Google Gemini, OpenAI, and Anthropic Claude alongside live HTML &amp; schema signals—and automatically prepares ready-to-send implementation files for your AI web builder or web developer.
            </p>

            {/* Primary Dual CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToLiveAudit}
                className="w-full sm:w-auto px-6 py-3 rounded-xl border border-[#E4DBF5] bg-white hover:bg-[#FAF8FF] text-[#141026] font-semibold text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#7C3AED]" />
                <span>Try Instant Audit</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm transition-all shadow-md shadow-[#7C3AED]/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Start Free Account (+5 Credits)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Honest Technical Credibility Strip */}
            <div className="pt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#6E6585]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#7C3AED]" />
                Multi-Model &amp; Static DOM Grounded
              </span>
              <span className="inline-flex items-center gap-1.5">
                <FileCode className="w-3.5 h-3.5 text-[#9333EA]" />
                Auto-Prepared Web Builder JSON &amp; /llms.txt
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#B55FA8]" />
                0-Token WAF Protection
              </span>
            </div>
          </div>
        </section>

        {/* 2. Signature Purple-to-Mauve Framed Interactive Product Stage */}
        <section id="live-audit" aria-label="Interactive Brand GEO Audit Showcase" className="w-full px-3 sm:px-6 pb-16 bg-white">
          <div className="max-w-6xl mx-auto rounded-3xl bg-gradient-to-br from-[#6D28D9] via-[#8B47C7] to-[#B868A6] p-4 sm:p-8 md:p-10 shadow-xl shadow-[#7C3AED]/15">
            {/* Elevated Crisp White Product App Window */}
            <div className="bg-white rounded-2xl border border-white/60 shadow-2xl overflow-hidden">
              {/* App Window Chrome */}
              <div className="px-4 sm:px-6 py-3 bg-[#FAF8FF] border-b border-[#EFEAF8] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D8B4FE]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#C084FC]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#A855A7]" />
                  </div>
                  <span className="ml-2 text-[11px] font-mono text-[#6E6585]">enomai.com/geo-audit</span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F4ECFD] border border-[#E9DDFB] text-[#6D28D9] text-[10px] font-bold uppercase tracking-wider">
                  <Sparkles className="w-3 h-3" />
                  Interactive Live Audit
                </span>
              </div>

              <div className="p-4 sm:p-6 md:p-8 space-y-6">
                {/* Domain Audit Form Header */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                  <div className="space-y-1 text-left">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#141026] tracking-tight">
                      Run an Instant GEO Readiness Check
                    </h2>
                    <p className="text-xs sm:text-sm text-[#524C66]">
                      Inspect any domain’s live HTML signals, entity grounding, and simulated multi-engine consensus—no login required.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[#6E6585] font-medium mr-1">Try:</span>
                    {['stripe.com', 'datadoghq.com', 'enomai.com'].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        disabled={showcaseLoading}
                        onClick={() => handleRunShowcaseAudit(null, sample)}
                        className="px-2.5 py-1 rounded-lg bg-[#FAF8FF] hover:bg-[#F4ECFD] border border-[#EAE2F8] text-[#5B21B6] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search / Audit Bar */}
                <form onSubmit={(e) => handleRunShowcaseAudit(e)} className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Globe className="absolute left-4 top-3.5 w-4 h-4 text-[#8B7FA8]" />
                    <input
                      ref={showcaseInputRef}
                      type="text"
                      required
                      value={showcaseUrl}
                      onChange={(e) => setShowcaseUrl(e.target.value)}
                      placeholder="e.g. stripe.com, datadoghq.com, or yourcompany.com"
                      disabled={showcaseLoading}
                      className="w-full bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-3 pl-11 pr-4 text-sm text-[#141026] placeholder-[#8B7FA8] focus:outline-none focus:border-[#7C3AED] focus:bg-white transition-colors"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={showcaseLoading}
                    className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-sm py-3 px-6 rounded-xl transition-all shadow-md shadow-[#7C3AED]/20 flex items-center justify-center gap-2 cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {showcaseLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Auditing...</span>
                      </>
                    ) : (
                      <>
                        <span>Run Audit</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                {showcaseError && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center font-medium">
                    {showcaseError}
                  </div>
                )}

                {/* Showcase Loading Animation */}
                {showcaseLoading && (
                  <div className="p-8 rounded-2xl bg-[#FAF8FF] border border-[#EFEAF8] flex flex-col items-center justify-center gap-5 text-center">
                    <div className="relative w-20 h-20 flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#8B5CF6]/50 animate-spin" style={{ animationDuration: '6s' }} />
                      <div className="absolute inset-0 animate-spin flex items-start justify-center" style={{ animationDuration: '3s' }}>
                        <div className="w-3 h-3 rounded-full bg-[#7C3AED] shadow-md -mt-1.5" />
                      </div>
                      <div className="w-14 h-14 rounded-full bg-white border border-[#E9DDFB] shadow-md flex items-center justify-center overflow-hidden p-1 z-10">
                        <img
                          src={showcaseFavicon || '/logo.png'}
                          alt="Enomai AIO - Brand Audit Loading Icon"
                          width="40"
                          height="40"
                          decoding="async"
                          className="w-10 h-10 object-contain"
                          onError={(e) => { e.currentTarget.src = '/logo.png'; }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-sm font-bold text-[#141026]">{showcaseStage}</p>
                      <span className="text-[11px] text-[#6E6585] uppercase tracking-widest block">
                        Inspecting Live HTML &amp; Search Consensus...
                      </span>
                    </div>
                  </div>
                )}

                {/* Live Audit Showcase Outcome */}
                {showcaseResult && !showcaseLoading && (showcaseResult.crawl_blocked || showcaseResult.crawl_status === 'blocked' || showcaseResult.crawl_insufficient || showcaseResult.crawl_status === 'insufficient_data') && (
                  <div className="p-6 rounded-2xl bg-[#FAF8FF] border border-amber-200 space-y-4 text-left">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700">
                          <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-extrabold text-[#141026]">
                            {showcaseResult.crawl_blocked ? 'Crawl Blocked by WAF / Bot Mitigation' : 'Insufficient Public Crawlable Data'}
                          </h3>
                          <p className="text-xs text-[#6E6585] font-mono">{showcaseResult.url || showcaseUrl}</p>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#141026] text-white text-[10px] font-bold uppercase tracking-wider">
                        0 Tokens Charged
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#524C66] leading-relaxed">
                      {showcaseResult.crawl_block_reason || showcaseResult.crawl_insufficient_reason || 'Target did not return enough public static DOM for an authoritative GEO score, so Enomai refused to fabricate synthetic scores.'}
                    </p>
                  </div>
                )}

                {showcaseResult && !showcaseLoading && !(showcaseResult.crawl_blocked || showcaseResult.crawl_status === 'blocked' || showcaseResult.crawl_insufficient || showcaseResult.crawl_status === 'insufficient_data') && (
                  <div
                    className="p-5 sm:p-6 rounded-2xl bg-[#FAF8FF] border border-[#E9DDFB] space-y-6 text-left"
                    style={/** @type {React.CSSProperties} */ ({
                      '--brand-accent': showcaseResult.primary_color || getBrandColor(showcaseResult.website_url || showcaseUrl),
                      borderLeftColor: 'var(--brand-accent)',
                      borderLeftWidth: '4px'
                    })}
                  >
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-[#EFEAF8] pb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl border border-[#E9DDFB] p-1.5 bg-white flex items-center justify-center shadow-sm">
                          <img
                            src={showcaseFavicon || '/logo.png'}
                            alt={`${showcaseResult.company_name} - GEO Brand Visibility Logo`}
                            width="36"
                            height="36"
                            decoding="async"
                            className="w-9 h-9 object-contain"
                            onError={(e) => { e.currentTarget.src = '/logo.png'; }}
                          />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-extrabold text-[#141026] uppercase tracking-wide">{showcaseResult.company_name}</h3>
                            {(showcaseResult.crawl_status === 'psi_fallback' || showcaseResult.crawl_fallback_used) && (
                              <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-700 border border-cyan-500/25 text-[10px] font-bold uppercase tracking-wider">
                                Recovered via Google PSI
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6E6585] font-mono">{showcaseResult.website_url}</p>
                        </div>
                      </div>
                      <div className="text-left sm:text-right">
                        <span className="text-[10px] text-[#6E6585] font-bold uppercase tracking-wider block">GEO Readiness Score</span>
                        <div className="text-2xl font-black" style={{ color: 'var(--brand-accent)' }}>
                          {showcaseResult.geo_overall_score != null ? `${Math.round(showcaseResult.geo_overall_score)}/100` : '—'}
                        </div>
                      </div>
                    </div>

                    {/* Radar + Bars */}
                    <div className="grid md:grid-cols-12 gap-8 items-center">
                      <div className="md:col-span-5 flex flex-col items-center justify-center">
                        <div className="relative w-56 h-56 flex items-center justify-center shrink-0 select-none">
                          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-white border border-[#E9DDFB] shadow-md flex items-center justify-center overflow-hidden z-20">
                            <img
                              src={showcaseFavicon || '/logo.png'}
                              alt={`${showcaseResult.company_name} - GEO Radar Center Logo`}
                              width="40"
                              height="40"
                              decoding="async"
                              className="w-10 h-10 object-contain"
                              onError={(e) => { e.currentTarget.src = '/logo.png'; }}
                            />
                          </div>

                          <svg width="224" height="224" className="w-full h-full">
                            {[2.5, 5, 7.5, 10].map((level) => {
                              const points = Array.from({ length: 5 }).map((_, idx) => {
                                const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                                const x = 112 + Math.cos(angle) * 64 * (level / 10);
                                const y = 112 + Math.sin(angle) * 64 * (level / 10);
                                return `${x},${y}`;
                              }).join(' ');
                              return (
                                <polygon
                                  key={level}
                                  points={points}
                                  fill="none"
                                  stroke="#E4DBF5"
                                  strokeWidth="1"
                                />
                              );
                            })}
                            {Array.from({ length: 5 }).map((_, idx) => {
                              const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                              const x = 112 + Math.cos(angle) * 64;
                              const y = 112 + Math.sin(angle) * 64;
                              return (
                                <line
                                  key={idx}
                                  x1="112"
                                  y1="112"
                                  x2={x}
                                  y2={y}
                                  stroke="#E4DBF5"
                                  strokeWidth="1"
                                />
                              );
                            })}
                            {(() => {
                              const labels = ['Technical', 'Snippability', 'Relevance', 'Authority', 'Mentions'];
                              return labels.map((label, idx) => {
                                const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                                const x = 112 + Math.cos(angle) * 81;
                                const y = 112 + Math.sin(angle) * 81;
                                /** @type {'start' | 'end' | 'middle'} */ let textAnchor = 'middle';
                                if (Math.cos(angle) > 0.1) textAnchor = 'start';
                                else if (Math.cos(angle) < -0.1) textAnchor = 'end';
                                return (
                                  <text
                                    key={idx}
                                    x={x}
                                    y={y + 3}
                                    textAnchor={textAnchor}
                                    fill="#524C66"
                                    className="text-[9px] font-bold font-sans tracking-wide uppercase"
                                  >
                                    {label}
                                  </text>
                                );
                              });
                            })()}
                            {(() => {
                              const traits = [
                                showcaseResult.geo_traits?.technical_accessibility || 5,
                                showcaseResult.geo_traits?.content_snippability || 5,
                                showcaseResult.geo_traits?.semantic_relevance || 5,
                                showcaseResult.geo_traits?.topical_authority || 5,
                                showcaseResult.geo_traits?.brand_mentions || 5
                              ];
                              const points = traits.map((val, idx) => {
                                const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                                const x = 112 + Math.cos(angle) * 64 * (val / 10);
                                const y = 112 + Math.sin(angle) * 64 * (val / 10);
                                return `${x},${y}`;
                              }).join(' ');
                              return (
                                <polygon
                                  points={points}
                                  fill="var(--brand-accent)"
                                  fillOpacity="0.16"
                                  stroke="var(--brand-accent)"
                                  strokeWidth="2.5"
                                />
                              );
                            })()}
                          </svg>
                        </div>
                      </div>

                      <div className="md:col-span-7 space-y-5">
                        <div className="space-y-3">
                          {[
                            { name: 'Technical Accessibility', val: showcaseResult.geo_traits?.technical_accessibility || 0 },
                            { name: 'Content Snippability', val: showcaseResult.geo_traits?.content_snippability || 0 },
                            { name: 'Semantic Relevance', val: showcaseResult.geo_traits?.semantic_relevance || 0 },
                            { name: 'Topical Authority', val: showcaseResult.geo_traits?.topical_authority || 0 },
                            { name: 'Brand Mentions', val: showcaseResult.geo_traits?.brand_mentions || 0 }
                          ].map((item, idx) => (
                            <div key={idx} className="space-y-1">
                              <div className="flex justify-between text-xs font-bold text-[#141026]">
                                <span>{item.name}</span>
                                <span style={{ color: 'var(--brand-accent)' }}>{Math.round(item.val * 10)}%</span>
                              </div>
                              <div className="w-full bg-[#EDE6FA] rounded-full h-2 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-1000 ease-out"
                                  style={{
                                    width: `${item.val * 10}%`,
                                    backgroundColor: 'var(--brand-accent)'
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="text-xs sm:text-sm text-[#524C66] bg-white p-4 rounded-xl border border-[#EFEAF8] leading-relaxed">
                          <span className="font-bold text-[#141026] block mb-1">GEO Audit Summary</span>
                          {showcaseResult.insights || 'Consensus analysis shows strong entity foundation with clear opportunities to boost structured Q&A extractability and citation rate.'}
                        </div>
                      </div>
                    </div>

                    {/* Invite CTA */}
                    <div className="p-5 rounded-xl bg-[#F4ECFD]/70 border border-[#E9DDFB] flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="text-center sm:text-left">
                        <h4 className="text-sm font-bold text-[#141026] flex items-center justify-center sm:justify-start gap-1.5">
                          <Sparkles className="w-4 h-4 text-[#7C3AED]" />
                          <span>Unlock Full Audits &amp; Automatic Web Builder Implementation Files</span>
                        </h4>
                        <p className="text-xs text-[#524C66] mt-0.5">
                          Download ready-to-send AI Web Builder JSON packages, Evidence JSON, /llms.txt, Fact-Checked Q&amp;As, and 10-page Executive Brief PDFs with a free account.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAuthModal('register')}
                        className="px-5 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs rounded-xl transition-all shadow-sm cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                      >
                        <span>Register Free Account (+5 Credits)</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Default Populated Preview Inside Stage: Live Recent Brand GEO Audits Carousel or 3-Pillar Preview */}
                {!showcaseResult && !showcaseLoading && activeRecentAudit && (
                  <div className="pt-2 border-t border-[#EFEAF8]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C3AED]">
                          Brand GEO Readiness Benchmark
                        </span>
                        <h3 className="text-base font-extrabold text-[#141026]">
                          Live Audited Visibility Across Five Core AI Traits
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {recentAudits.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            aria-label={`View audited brand ${idx + 1}`}
                            onClick={() => setCurrentAuditIndex(idx)}
                            className={`h-2 rounded-full transition-all cursor-pointer ${
                              currentAuditIndex === idx ? 'bg-[#7C3AED] w-6' : 'bg-[#E4DBF5] hover:bg-[#C4B5FD] w-2'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="p-5 sm:p-6 rounded-2xl bg-[#FAF8FF] border border-[#EFEAF8] flex flex-col md:flex-row items-center justify-around gap-8">
                      {/* Radar */}
                      <div className="relative w-[270px] h-[270px] flex items-center justify-center shrink-0 select-none">
                        <div
                          key={currentAuditIndex}
                          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full bg-white border border-[#E9DDFB] shadow-md flex items-center justify-center overflow-hidden z-20"
                        >
                          {activeRecentAudit.logo_url ? (
                            <img
                              src={activeRecentAudit.logo_url}
                              alt={`${activeRecentAudit.company_name} - Audited Brand Logo`}
                              width="40"
                              height="40"
                              decoding="async"
                              className="w-10 h-10 object-contain"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const initialsDiv = /** @type {HTMLElement | null} */ (e.currentTarget.nextSibling);
                                if (initialsDiv) initialsDiv.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div
                            className="w-10 h-10 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#B55FA8] text-white font-extrabold text-base flex items-center justify-center"
                            style={{ display: activeRecentAudit.logo_url ? 'none' : 'flex' }}
                          >
                            {(activeRecentAudit.company_name || 'E')[0].toUpperCase()}
                          </div>

                          <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-[#7C3AED] text-white text-[9px] font-black shadow-sm border border-white leading-none">
                            {activeRecentAudit.geo_overall_score != null ? Math.round(activeRecentAudit.geo_overall_score) : '—'}
                          </span>
                        </div>

                        <svg width="270" height="270" className="w-full h-full">
                          <defs>
                            <linearGradient id="enomaiShowcasePolygon" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.22" />
                              <stop offset="100%" stopColor="#B55FA8" stopOpacity="0.22" />
                            </linearGradient>
                          </defs>
                          {[2.5, 5, 7.5, 10].map((level) => {
                            const points = Array.from({ length: 5 }).map((_, idx) => {
                              const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                              const x = 135 + Math.cos(angle) * 86 * (level / 10);
                              const y = 135 + Math.sin(angle) * 86 * (level / 10);
                              return `${x},${y}`;
                            }).join(' ');
                            return (
                              <polygon key={level} points={points} fill="none" stroke="#E4DBF5" strokeWidth="1" />
                            );
                          })}
                          {Array.from({ length: 5 }).map((_, idx) => {
                            const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                            const x = 135 + Math.cos(angle) * 86;
                            const y = 135 + Math.sin(angle) * 86;
                            return (
                              <line key={idx} x1="135" y1="135" x2={x} y2={y} stroke="#E4DBF5" strokeWidth="1" />
                            );
                          })}
                          {(() => {
                            const labels = ['Technical', 'Snippability', 'Relevance', 'Authority', 'Mentions'];
                            return labels.map((label, idx) => {
                              const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                              const x = 135 + Math.cos(angle) * 108;
                              const y = 135 + Math.sin(angle) * 108;
                              /** @type {'start' | 'end' | 'middle'} */ let textAnchor = 'middle';
                              if (Math.cos(angle) > 0.1) textAnchor = 'start';
                              else if (Math.cos(angle) < -0.1) textAnchor = 'end';
                              return (
                                <text
                                  key={idx}
                                  x={x}
                                  y={y + 4}
                                  textAnchor={textAnchor}
                                  fill="#524C66"
                                  className="text-[9px] font-bold font-sans tracking-wide uppercase"
                                >
                                  {label}
                                </text>
                              );
                            });
                          })()}
                          {(() => {
                            const keys = ['technical_accessibility', 'content_snippability', 'semantic_relevance', 'topical_authority', 'brand_mentions'];
                            const scorePoints = keys.map((key, idx) => {
                              const val = (activeRecentAudit.geo_traits?.[key] || 0) / 10;
                              const angle = (Math.PI * 2 / 5) * idx - Math.PI / 2;
                              const x = 135 + Math.cos(angle) * 86 * (val / 10);
                              const y = 135 + Math.sin(angle) * 86 * (val / 10);
                              return `${x},${y}`;
                            }).join(' ');
                            return (
                              <polygon
                                points={scorePoints}
                                fill="url(#enomaiShowcasePolygon)"
                                stroke="#7C3AED"
                                strokeWidth="2.5"
                                className="transition-all duration-700 ease-in-out"
                              />
                            );
                          })()}
                        </svg>
                      </div>

                      {/* Metric Bars */}
                      <div className="flex-1 w-full max-w-md space-y-4 text-left">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h4 className="text-lg font-extrabold text-[#141026]">
                              {activeRecentAudit.company_name}
                            </h4>
                            <p className="text-xs font-mono text-[#6E6585]">{activeRecentAudit.website_url}</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-[#F4ECFD] text-[#6D28D9] text-xs font-extrabold">
                            GEO {activeRecentAudit.geo_overall_score != null ? Math.round(activeRecentAudit.geo_overall_score) : '—'}/100
                          </span>
                        </div>

                        <div className="space-y-3 pt-1">
                          {[
                            { name: 'Technical Accessibility', key: 'technical_accessibility' },
                            { name: 'Content Snippability', key: 'content_snippability' },
                            { name: 'Semantic Relevance', key: 'semantic_relevance' },
                            { name: 'Topical Authority', key: 'topical_authority' },
                            { name: 'Brand Mentions', key: 'brand_mentions' }
                          ].map((metric) => {
                            const val = activeRecentAudit.geo_traits?.[metric.key] || 0;
                            return (
                              <div key={metric.key} className="space-y-1">
                                <div className="flex justify-between text-xs font-semibold">
                                  <span className="text-[#524C66]">{metric.name}</span>
                                  <span className="text-[#7C3AED] font-bold">{Math.round(val)}%</span>
                                </div>
                                <div className="h-2 w-full bg-[#EDE6FA] rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#7C3AED] to-[#B55FA8] rounded-full transition-all duration-700 ease-out"
                                    style={{ width: `${val}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {!showcaseResult && !showcaseLoading && !activeRecentAudit && (
                  <div className="grid sm:grid-cols-3 gap-4 pt-2 border-t border-[#EFEAF8]">
                    {[
                      {
                        icon: Compass,
                        title: '5-Trait GEO Audits',
                        desc: 'Combine model-memory probes with live HTML/schema signals and Google PSI fallback recovery.'
                      },
                      {
                        icon: FileCode,
                        title: 'Auto Web Builder Files',
                        desc: 'Download No-Fault JSON implementation files with code, Schema.org JSON-LD, and agent guardrails ready to send to Lovable, Cursor, Bolt, v0, Replit, or your developer.'
                      },
                      {
                        icon: BrainCircuit,
                        title: 'Fact-Checked Q&A & Executive PDFs',
                        desc: 'Generate 9-language verified FAQPage JSON-LD, /llms.txt, Evidence JSON, and 10-page Executive Brief PDFs.'
                      }
                    ].map((card, i) => {
                      const IconComp = card.icon;
                      return (
                        <div key={i} className="p-4 rounded-xl bg-[#FAF8FF] border border-[#EFEAF8] space-y-2 text-left">
                          <div className="w-9 h-9 rounded-lg bg-[#F4ECFD] flex items-center justify-center text-[#7C3AED]">
                            <IconComp className="w-4 h-4" />
                          </div>
                          <h3 className="text-sm font-bold text-[#141026]">{card.title}</h3>
                          <p className="text-xs text-[#524C66] leading-relaxed">{card.desc}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Platform Preview & Video Walkthrough (Soft Lilac-Snow Section) */}
        <section id="platform-preview" className="w-full bg-[#FAF8FF] border-y border-[#EFEAF8] py-14 sm:py-16 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-center sm:text-left">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C3AED]">
                  Inside Enomai AIO
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#141026] tracking-tight mt-1">
                  Platform Preview &amp; Video Walkthrough
                </h2>
                <p className="text-xs sm:text-sm text-[#524C66] mt-1">
                  Explore the workspace or watch a quick end-to-end demonstration.
                </p>
              </div>

              <div className="inline-flex p-1 rounded-xl bg-white border border-[#E4DBF5] shadow-sm">
                <button
                  type="button"
                  onClick={() => setPreviewTab('screens')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    previewTab === 'screens'
                      ? 'bg-[#7C3AED] text-white shadow-sm'
                      : 'text-[#524C66] hover:text-[#141026]'
                  }`}
                >
                  Dashboard Screens
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('video')}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    previewTab === 'video'
                      ? 'bg-[#7C3AED] text-white shadow-sm'
                      : 'text-[#524C66] hover:text-[#141026]'
                  }`}
                >
                  <Play className="w-3 h-3" />
                  <span>Video Guide</span>
                </button>
              </div>
            </div>

            {previewTab === 'screens' ? (
              <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-2xl overflow-hidden bg-white border border-[#E9DDFB] shadow-xl p-4 sm:p-5 flex flex-col justify-between">
                {/* Clean Light Window Bar */}
                <div className="flex items-center justify-between border-b border-[#EFEAF8] pb-2.5 mb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E9DDFB]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#D8B4FE]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[#C084FC]" />
                  </div>
                  <span className="text-[11px] text-[#6E6585] font-mono">https://enomai.com/dashboard/preview</span>
                  <div className="w-10" />
                </div>

                {/* Slides Container */}
                <div className="relative flex-1 w-full overflow-hidden rounded-xl bg-[#FAF8FF] border border-[#EFEAF8] flex items-center justify-center">
                  {['/slide-2.png', '/slide-3.png', '/slide-4.png'].map((slideSrc, idx) => (
                    <div
                      key={idx}
                      className={`absolute inset-0 transition-opacity duration-700 ease-in-out flex items-center justify-center p-2 ${
                        currentSlideIndex === idx ? 'opacity-100 z-10' : 'opacity-0 z-0'
                      }`}
                    >
                      <img
                        src={slideSrc}
                        alt={`Enomai AIO Platform Preview Screen ${idx + 2} - Generative Engine Optimization Dashboard`}
                        width="640"
                        height="400"
                        loading="lazy"
                        decoding="async"
                        className="max-w-full max-h-full object-contain rounded-lg"
                      />
                    </div>
                  ))}
                </div>

                {/* Navigation Indicators */}
                <div className="flex items-center justify-center gap-1 mt-2">
                  {[0, 1, 2].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`View platform preview slide ${idx + 1}`}
                      onClick={() => setCurrentSlideIndex(idx)}
                      className="min-w-[44px] min-h-[36px] flex items-center justify-center cursor-pointer"
                    >
                      <span className={`h-2 rounded-full transition-all ${
                        currentSlideIndex === idx ? 'bg-[#7C3AED] w-6' : 'bg-[#DDD3F5] hover:bg-[#C4B5FD] w-2'
                      }`} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-[#141026] border border-[#E9DDFB] shadow-xl">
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
            )}
          </div>
        </section>

        {/* 4. Automatic AI Web Builder Implementation Files Showcase */}
        <section id="web-builder-files" className="w-full bg-white py-14 sm:py-16 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 text-center md:text-left max-w-3xl">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#7C3AED]">
                  From Audit to Live Site — Zero Manual Translation
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#141026] tracking-tight">
                  Automatic Implementation Files Ready for Your Web Builder
                </h2>
                <p className="text-xs sm:text-sm text-[#524C66] leading-relaxed">
                  Don&apos;t stop at vague recommendations. Enomai automatically builds structured, syntax-checked <strong className="text-[#141026]">No-Fault AI Web Builder implementation files</strong> (<code className="font-mono text-[#6D28D9]">*_ai_web_builder_*.json</code> and <code className="font-mono text-[#6D28D9]">*_ai_web_builder_qa_*.json</code>), plus <code className="font-mono text-[#6D28D9]">/llms.txt</code> and Evidence JSON, that you can drop straight into <strong className="text-[#141026]">Lovable, Cursor, Bolt, v0, Replit, Windsurf, or Claude Code</strong>—or send directly to your web developer.
                </p>
              </div>
              <Link
                to="/help#section-web-builder"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-[#6D28D9] bg-[#FAF8FF] hover:bg-[#F4ECFD] border border-[#E9DDFB] rounded-xl transition-colors shrink-0 self-center md:self-auto"
              >
                <FileCode className="w-3.5 h-3.5" />
                <span>Read Handoff Guide</span>
              </Link>
            </div>

            {/* 3-Step Visual Flow */}
            <div className="grid md:grid-cols-3 gap-4">
              {[
                {
                  step: '01',
                  icon: Compass,
                  title: 'Run an Audit or Q&A Batch',
                  desc: 'Enomai inspects live HTML, existing schemas, and key subpages (/pricing, /faq, /docs), runs model-memory probes, and checks H1/schema structure.'
                },
                {
                  step: '02',
                  icon: Download,
                  title: 'Download Your Implementation File',
                  desc: 'Click Ready for AI Web Builder on any action item—or use the AI Web Builder Export Hub in Q&A Workspace—to download a validated No-Fault JSON file.'
                },
                {
                  step: '03',
                  icon: Zap,
                  title: 'Send Directly to Your Web Builder',
                  desc: 'Upload or paste the file into Lovable, Cursor, Bolt, v0, Replit, or your web developer. Embedded rules guide exact edits without breaking existing schemas.'
                }
              ].map((item) => {
                const StepIcon = item.icon;
                return (
                  <div key={item.step} className="p-5 rounded-2xl bg-[#FAF8FF] border border-[#E9DDFB] space-y-2.5 text-left">
                    <div className="flex items-center justify-between">
                      <div className="w-9 h-9 rounded-xl bg-[#F4ECFD] flex items-center justify-center text-[#7C3AED]">
                        <StepIcon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-black tracking-widest text-[#8B5CF6]">STEP {item.step}</span>
                    </div>
                    <h3 className="text-sm font-extrabold text-[#141026]">{item.title}</h3>
                    <p className="text-xs text-[#524C66] leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            {/* 4 Guardrail Cards + Compact JSON Preview */}
            <div className="grid lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
                {[
                  {
                    icon: FileCode,
                    title: 'Built-in Agent Prompt & Exact Code',
                    desc: 'Includes quick_paste_agent_prompt, readable HTML blocks, validated Schema.org JSON-LD (Organization, FAQPage), and optional /llms.txt sections.'
                  },
                  {
                    icon: CheckCircle2,
                    title: 'Non-Destructive Merge & Visible Parity',
                    desc: 'Flags existing <head> schemas and SPA hydration so your builder merges into existing mainEntity arrays and pairs every JSON-LD FAQ with visible page HTML.'
                  },
                  {
                    icon: ShieldCheck,
                    title: '"If-in-Doubt" Guardrail & Draft Templates',
                    desc: 'Packs an if_in_doubt_user_confirmation_protocol and explicit [ADD YOUR ...] templates for first-party KPIs so agents ask you before publishing unverified metrics.'
                  },
                  {
                    icon: Globe,
                    title: '9-Language RTL/LTR & Exclusion Audit',
                    desc: 'Separates localized Q&A bundles with exact lang and dir="rtl|ltr" attributes and lists unverified or flagged items in excluded_items_audit so they are never published.'
                  }
                ].map((card, idx) => {
                  const CardIcon = card.icon;
                  return (
                    <div key={idx} className="p-4 rounded-2xl bg-white border border-[#EFEAF8] shadow-sm space-y-2 text-left">
                      <div className="flex items-center gap-2 text-[#7C3AED]">
                        <CardIcon className="w-4 h-4 shrink-0" />
                        <h3 className="text-xs sm:text-sm font-extrabold text-[#141026]">{card.title}</h3>
                      </div>
                      <p className="text-xs text-[#524C66] leading-relaxed">{card.desc}</p>
                    </div>
                  );
                })}
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-[#141026] border border-[#2A2246] p-5 text-left flex flex-col justify-between shadow-lg">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-purple-300">enomai_ai_web_builder_task.json</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                      Syntax Verified
                    </span>
                  </div>
                  <pre className="text-[11px] leading-relaxed font-mono text-slate-200 bg-black/30 rounded-xl p-3.5 overflow-x-auto border border-white/10">
{`{
  "specification_type": "ENOMAI_NO_FAULT_AI_WEB_BUILDER_TASK",
  "quick_paste_agent_prompt": "Preserve existing schemas...",
  "verified_ground_truth_facts": { "canonical_url": "..." },
  "remediation_execution_plan": {
    "target_injection_locations": ["HTML <head>", "<body>"],
    "verified_code_payload": "<script type=\\"application/ld+json\\">..."
  },
  "if_in_doubt_user_confirmation_protocol": {
    "policy": "PROMPT_USER_BEFORE_PUBLISHING"
  },
  "post_implementation_verification_checklist": ["..."]
}`}
                  </pre>
                </div>
                <div className="pt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={scrollToLiveAudit}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Try Instant Audit
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('register')}
                    className="px-3.5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Start Free Account (+5 Credits)</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. What is Enomai AIO & Core Capabilities Matrix */}
        <section id="capabilities" className="w-full bg-[#FAF8FF] border-y border-[#EFEAF8] py-14 sm:py-16 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto space-y-8">
            {/* Direct Extraction & Definition Block */}
            <div
              id="enomai-aio-definition-block"
              className="p-6 sm:p-7 rounded-2xl bg-white border border-[#E9DDFB] space-y-2.5 text-left shadow-sm"
            >
              <div className="flex items-center gap-2 text-[#7C3AED] font-bold text-xs tracking-wider uppercase">
                <Sparkles className="w-4 h-4" />
                <span>Generative Engine Optimization (GEO) Authority</span>
              </div>
              <p className="text-sm sm:text-base leading-relaxed text-[#524C66]">
                <strong className="text-[#141026] font-bold">Enomai AIO</strong> is a Generative Engine Optimization (GEO) platform. It audits brand visibility, entity clarity, and hallucination risk by pairing multi-model probes (Google Gemini, OpenAI, and Anthropic Claude) with static HTML, 10 Google technical signals, and intent-aware subpage crawling (<code className="font-mono text-[#6D28D9]">/pricing</code>, <code className="font-mono text-[#6D28D9]">/faq</code>, <code className="font-mono text-[#6D28D9]">/docs</code>). From verified 9-language Q&amp;As to Knowledge Graph grounding, Enomai turns diagnostics directly into <strong className="text-[#141026]">No-Fault AI Web Builder implementation files</strong>, <code className="font-mono text-[#6D28D9]">/llms.txt</code>, Evidence JSON, and 10-page Executive Brief PDFs.
              </p>
            </div>

            {/* Extractable Core Capabilities Matrix */}
            <div className="aio-extractable-summary space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="text-center sm:text-left">
                  <h2 className="text-2xl font-extrabold text-[#141026] tracking-tight">
                    Enomai AIO Core Capabilities
                  </h2>
                  <p className="text-xs sm:text-sm text-[#524C66] mt-1">
                    Structured overview of evaluated AI engines, verification signals, and deployable exports.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2">
                  <Link
                    to="/help"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#6D28D9] bg-white hover:bg-[#F4ECFD] border border-[#E9DDFB] rounded-xl transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>GEO Docs</span>
                  </Link>
                  <Link
                    to="/research/state-of-geo-2024"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#6D28D9] bg-white hover:bg-[#F4ECFD] border border-[#E9DDFB] rounded-xl transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>State of GEO Research</span>
                  </Link>
                </div>
              </div>

              <div className="aio-table-container overflow-x-auto rounded-2xl border border-[#EFEAF8] bg-white shadow-sm">
                <table className="aio-feature-matrix w-full text-left text-xs sm:text-sm text-[#524C66] border-collapse">
                  <caption className="sr-only">
                    Enomai AIO Generative Engine Optimization (GEO) Core Capabilities
                  </caption>
                  <thead>
                    <tr className="bg-[#F7F3FE] border-b border-[#EFEAF8] text-[#141026]">
                      <th scope="col" className="px-4 py-3.5 font-bold">GEO Capability</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Evaluated Engines &amp; Verification Signals</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Deployable Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAF8]">
                    <tr className="hover:bg-[#FAF8FF] transition-colors">
                      <td className="px-4 py-3.5 font-bold text-[#141026]">
                        Multi-Model GEO Journey Audits
                      </td>
                      <td className="px-4 py-3.5">
                        Google Gemini, OpenAI &amp; Anthropic Claude model-memory probes plus static HTML, H1-count branching &amp; 10 Google technical signals
                      </td>
                      <td className="px-4 py-3.5">
                        5-trait GEO readiness baseline, Google PSI fallback recovery, transparent &quot;Not Tested&quot; disclosures, and 0-token WAF protection
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FAF8FF] transition-colors">
                      <td className="px-4 py-3.5 font-bold text-[#141026]">
                        Automatic AI Web Builder Implementation Files
                      </td>
                      <td className="px-4 py-3.5">
                        No-Fault JSON specs with quick_paste_agent_prompt, syntax-checked HTML + Schema.org JSON-LD, Draft Templates &amp; human confirmation protocol
                      </td>
                      <td className="px-4 py-3.5">
                        One-click files ready to send directly to Lovable, Cursor, Bolt, v0, Replit, or your web developer with non-destructive merge rules
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FAF8FF] transition-colors">
                      <td className="px-4 py-3.5 font-bold text-[#141026]">
                        Fact-Checked 9-Language Q&amp;A &amp; Legal Gates
                      </td>
                      <td className="px-4 py-3.5">
                        Intent-aware /pricing, /faq &amp; /docs crawling, RTL/LTR localization, absence-claim &amp; not_found_in_crawl gating, and duplicate-intent filtering
                      </td>
                      <td className="px-4 py-3.5">
                        Publish-ready Schema.org FAQPage JSON-LD paired with visible HTML, AI Web Builder Q&amp;A JSON Hub, and AI Answer Readiness PDFs
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FAF8FF] transition-colors">
                      <td className="px-4 py-3.5 font-bold text-[#141026]">
                        Knowledge Graph, /llms.txt &amp; Executive Briefs
                      </td>
                      <td className="px-4 py-3.5">
                        Schema.org JSON-LD validation, Wikidata QID grounding, verified Evidence JSON trails &amp; crawler-ready /llms.txt generation
                      </td>
                      <td className="px-4 py-3.5">
                        10-page Executive Brief PDFs with score math &amp; provenance hashes, Technical Playbooks, and saved audit history ledger
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Compare GEO Platforms */}
        <section id="compare" className="w-full bg-white py-14 sm:py-16 px-4 sm:px-6">
          <div id="enomai-aio-geo-comparison-table" className="max-w-5xl mx-auto space-y-5">
            <div className="text-center sm:text-left">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9333EA]">
                Why GEO Instead of Legacy SEO Alone
              </span>
              <h2 className="text-2xl font-extrabold text-[#141026] tracking-tight mt-1">
                Compare Generative Engine Optimization (GEO) Platforms
              </h2>
              <p className="text-xs sm:text-sm text-[#524C66] mt-1">
                See how Enomai AIO compares to legacy search suites and PR monitoring tools.
              </p>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E9DDFB] bg-white shadow-sm">
              <table className="w-full text-left text-xs sm:text-sm text-[#524C66] border-collapse">
                <thead>
                  <tr className="bg-[#F7F3FE] border-b border-[#EFEAF8] text-[#141026]">
                    <th className="p-3.5 sm:p-4 font-bold">Feature &amp; Capability</th>
                    <th className="p-3.5 sm:p-4 font-extrabold text-center text-[#5B21B6] bg-[#F4ECFD] border-x border-[#E9DDFB]">
                      Enomai AIO (GEO)
                    </th>
                    <th className="p-3.5 sm:p-4 font-semibold text-center text-[#524C66]">
                      Traditional SEO Suites
                    </th>
                    <th className="p-3.5 sm:p-4 font-semibold text-center text-[#524C66]">
                      Legacy PR &amp; Social Tools
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAF8]">
                  {[
                    ['Automatic AI Web Builder Implementation Files (No-Fault JSON + HTML)', true, false, false],
                    ['Multi-Model AI Probes (Gemini, OpenAI, Claude) + Static DOM Signals', true, false, false],
                    ['Fact-Checked 9-Language Q&A with RTL/LTR & Absence-Claim Gating', true, false, false],
                    ['Intent-Aware Subpage Crawling (/pricing, /faq, /docs) & PSI Fallback', true, true, false],
                    ['Hallucination Defense & Honest Draft Templates for First-Party KPIs', true, false, false],
                    ['0-Token WAF Protection & /llms.txt Grounding', true, false, false],
                    ['Non-Destructive Schema Merge & Visible-Content Parity Rules', true, false, false],
                    ['10-Page Executive Brief PDFs & Verifiable Evidence JSON', true, true, false],
                    ['Brand Entity & Knowledge Graph Grounding (Wikidata QID)', true, true, false],
                  ].map(([feature, enomaiHas, seoHas, prHas], rIdx) => (
                    <tr key={rIdx} className="hover:bg-[#FAF8FF]/70 transition-colors">
                      <td className="p-3.5 font-medium text-[#141026]">{feature}</td>
                      <td className="p-3.5 text-center bg-[#F4ECFD]/55 border-x border-[#E9DDFB]">
                        {enomaiHas ? <Check className="w-4 h-4 text-[#7C3AED] inline-block stroke-[3]" /> : <X className="w-4 h-4 text-rose-400 inline-block" />}
                      </td>
                      <td className="p-3.5 text-center">
                        {seoHas ? <Check className="w-4 h-4 text-emerald-600 inline-block" /> : <X className="w-4 h-4 text-rose-400 inline-block" />}
                      </td>
                      <td className="p-3.5 text-center">
                        {prHas ? <Check className="w-4 h-4 text-emerald-600 inline-block" /> : <X className="w-4 h-4 text-rose-400 inline-block" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Conversion Callout */}
            <div className="mt-8 rounded-2xl bg-gradient-to-r from-[#6D28D9] via-[#8B47C7] to-[#B868A6] p-6 sm:p-8 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg shadow-[#7C3AED]/15">
              <div className="text-center md:text-left space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  Ready to audit AI visibility and ship straight to your web builder?
                </h3>
                <p className="text-xs sm:text-sm text-white/85 max-w-xl">
                  Start with 5 free starter credits (+1 monthly token), 0-token WAF protection, 10-page Executive Brief PDFs, and automatic No-Fault JSON implementation files.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-[#FAF8FF] text-[#6D28D9] font-extrabold text-sm shadow-md transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Start Free Account</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Light Footer */}
      <footer role="contentinfo" className="w-full bg-white border-t border-[#EFEAF8] py-10 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto flex flex-col items-center gap-6">
          <div className="w-full flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <img
                src="/logo.png"
                alt="Enomai AIO - Generative Engine Optimization Platform Logo"
                width="24"
                height="24"
                loading="lazy"
                decoding="async"
                className="w-6 h-6 rounded object-contain shrink-0"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
              <span className="text-xs font-extrabold text-[#141026]">Enomai AIO</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {/* Partnership Badge with Tooltip Balloon */}
              <div className="relative group flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FAF8FF] border border-[#E9DDFB] cursor-pointer transition-colors hover:bg-[#F4ECFD] select-none">
                <img src="/score-logo.png" alt="Score-Worldwide - Enomai AIO Strategic Partner Logo" width="53" height="14" loading="lazy" decoding="async" className="h-3.5 object-contain" />
                <span className="text-[11px] font-medium text-[#524C66]">
                  Enomai is a proud partner of{' '}
                  <a
                    href="https://www.score-worldwide.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#7C3AED] hover:underline font-bold"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Score-Worldwide
                  </a>
                </span>

                {/* Tooltip Balloon */}
                <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 w-80 p-3 bg-[#141026] border border-[#E9DDFB]/20 rounded-xl shadow-2xl opacity-0 scale-95 pointer-events-none group-hover:opacity-100 group-hover:scale-100 transition-all duration-300 ease-out z-50 text-left">
                  <p className="text-[11px] leading-relaxed text-white font-medium">
                    Ranking well in Google, Gemini, and ChatGPT is possible when your web pages meet the right criteria. This works up to a certain point, and then your web pages get stuck. From this point on, it is important that you get high-quality, but above all relevant, backlinks that point to your web pages.
                  </p>
                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#141026]"></div>
                </div>
              </div>

              <a
                href="https://www.jgive.com/new/en/cad/charity-organizations/4565"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF8FF] border border-[#E9DDFB] text-[11px] font-medium text-[#524C66] hover:text-[#7C3AED] hover:bg-[#F4ECFD] transition-colors"
              >
                <Heart className="w-3.5 h-3.5 text-[#B55FA8] shrink-0" />
                <span>Donate to the Wolfson Medical Center</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-[#524C66]">
              <a href="mailto:isaacb@teddybear.today" className="hover:text-[#7C3AED] transition-colors flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                <span>isaacb@teddybear.today</span>
              </a>
              <a href="https://wa.me/19406042799" target="_blank" rel="noopener noreferrer" className="hover:text-[#7C3AED] transition-colors flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WhatsApp Support</span>
              </a>
            </div>
          </div>

          <div className="w-full flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEAF8] pt-4 text-[11px] text-[#6E6585]">
            <p>&copy; {new Date().getFullYear()} Enomai AIO. All rights reserved.</p>
            <div className="flex items-center gap-4">
              <Link to="/about" className="hover:text-[#7C3AED]">About</Link>
              <Link to="/contact" className="hover:text-[#7C3AED]">Contact</Link>
              <Link to="/privacy" className="hover:text-[#7C3AED]">Privacy Policy</Link>
              <Link to="/terms" className="hover:text-[#7C3AED]">Terms &amp; Conditions</Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Auth Modal (Sign In / Sign Up / MFA / Forgot Password) */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141026]/55 backdrop-blur-sm"
          onClick={() => {
            if (!loading) setAuthModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Account Authentication"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-[#E9DDFB] rounded-2xl p-6 sm:p-7 shadow-2xl relative text-left text-[#141026]"
          >
            <button
              type="button"
              aria-label="Close authentication modal"
              onClick={() => setAuthModalOpen(false)}
              className="absolute top-4 right-4 text-[#6E6585] hover:text-[#141026] p-1.5 rounded-lg hover:bg-[#FAF8FF] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {mfaStep === 'setup' ? (
              <div className="space-y-5">
                <div className="text-center">
                  <h3 className="text-xl font-extrabold text-[#141026] mb-1.5">
                    {pendingOptionalAuth ? 'Recommended: Set Up 2FA' : 'Set Up Authenticator MFA'}
                  </h3>
                  <p className="text-xs text-[#524C66]">
                    {pendingOptionalAuth
                      ? 'Two-Factor Authentication is optional for your first 24 hours, and mandatory after 24 hours of platform use. Scan with Microsoft or Google Authenticator now, or skip for now.'
                      : 'Scan the QR code below or enter the secret key manually in Microsoft Authenticator or Google Authenticator.'}
                  </p>
                </div>

                <div className="flex flex-col items-center justify-center p-4 bg-[#FAF8FF] rounded-xl border border-[#E9DDFB] mx-auto w-fit">
                  <LocalQrCode
                    value={mfaOtpAuthUrl || `otpauth://totp/Enomai%20AIO:${encodeURIComponent(email || 'User')}?secret=${mfaSecret}&issuer=Enomai%20AIO&algorithm=SHA1&digits=6&period=30`}
                    size={160}
                    alt="Enomai AIO Two-Factor Authentication (MFA) Setup QR Code"
                    className="w-40 h-40 object-contain rounded-lg bg-white p-1"
                  />
                  <span className="text-[10px] text-[#6E6585] mt-2 font-semibold">Scan with Microsoft or Google Authenticator</span>
                </div>

                <div className="bg-[#FAF8FF] p-3.5 rounded-xl border border-[#E9DDFB] space-y-2 text-center">
                  <span className="text-[10px] font-bold text-[#6E6585] uppercase tracking-widest block">Authenticator Secret Key</span>
                  <code className="text-sm font-mono font-bold text-[#7C3AED] select-all tracking-wider block bg-white py-2 px-3 rounded-lg border border-[#E9DDFB]">
                    {mfaSecret}
                  </code>
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center">
                    {error}
                  </div>
                )}

                <form onSubmit={handleVerifyMfaSetup} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                      6-Digit Security Code
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      pattern="[0-9]{6}"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full text-center font-mono font-bold tracking-widest text-lg bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 px-4 text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || mfaCode.length !== 6}
                    className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm py-2.5 rounded-xl transition-all shadow-md shadow-[#7C3AED]/20 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <span>{loading ? 'Verifying...' : 'Verify & Complete Setup'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  {pendingOptionalAuth ? (
                    <button
                      type="button"
                      onClick={() => {
                        const auth = pendingOptionalAuth;
                        setPendingOptionalAuth(null);
                        setMfaStep(null);
                        setMfaCode('');
                        setMfaSecret('');
                        setMfaOtpAuthUrl('');
                        setError('');
                        setAuthModalOpen(false);
                        login(auth.token, auth.user);
                      }}
                      className="w-full py-2.5 rounded-xl border border-[#E4DBF5] bg-[#FAF8FF] hover:bg-[#F3EEFC] text-xs font-bold text-[#524C66] hover:text-[#141026] transition-colors cursor-pointer"
                    >
                      Skip for now &amp; Continue to Dashboard
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMfaStep(null);
                        setMfaCode('');
                        setMfaSecret('');
                        setMfaOtpAuthUrl('');
                        setError('');
                      }}
                      className="w-full text-center text-xs text-[#6E6585] hover:text-[#141026] pt-1 cursor-pointer"
                    >
                      Cancel and Return to Sign In
                    </button>
                  )}
                </form>
              </div>
            ) : mfaStep === 'challenge' ? (
              <div className="space-y-5">
                <div className="text-center">
                  <h3 className="text-xl font-extrabold text-[#141026] mb-1.5">
                    Enter Verification Code
                  </h3>
                  <p className="text-xs text-[#524C66]">
                    Your account is protected with Two-Factor Auth. Enter the current 6-digit code from your app.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center">
                    {error}
                  </div>
                )}

                <form onSubmit={handleVerifyMfaChallenge} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                      6-Digit Security Code
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      pattern="[0-9]{6}"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full text-center font-mono font-bold tracking-widest text-lg bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 px-4 text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading || mfaCode.length !== 6}
                    className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm py-2.5 rounded-xl transition-all shadow-md shadow-[#7C3AED]/20 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <span>{loading ? 'Verifying...' : 'Verify & Access Dashboard'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMfaStep(null);
                      setMfaCode('');
                      setError('');
                    }}
                    className="w-full text-center text-xs text-[#6E6585] hover:text-[#141026] pt-1 cursor-pointer"
                  >
                    Cancel and Return to Sign In
                  </button>
                </form>
              </div>
            ) : mfaStep === 'pending_approval' ? (
              <div className="space-y-5 text-center py-2">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-[#F4ECFD] border border-[#E9DDFB] flex items-center justify-center text-[#7C3AED]">
                  <Shield className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-[#141026] mb-2">
                    Pending Administrator Approval
                  </h3>
                  <p className="text-xs text-[#524C66] leading-relaxed">
                    Your Authenticator 2FA has been verified{email ? ` for ${email}` : ''}. An administrator must approve your account in the Admin Portal before you can sign in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMfaStep(null);
                    setIsLogin(true);
                    setError('');
                  }}
                  className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Return to Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : forgotMode === 'request' ? (
              <div className="space-y-5">
                <div className="text-center">
                  <h3 className="text-xl font-extrabold text-[#141026] mb-1.5">
                    Reset Password
                  </h3>
                  <p className="text-xs text-[#524C66]">
                    Enter your registered email address or username to receive a secure 6-digit reset code.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center">
                    {error}
                  </div>
                )}

                <form onSubmit={handleForgotPasswordRequest} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                      Email Address or Username
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 w-4 h-4 text-[#8B7FA8]" />
                      <input
                        type="text"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@domain.com or username"
                        className="w-full bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 pl-10 pr-4 text-sm text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{loading ? 'Sending Request...' : 'Send Reset Code'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError('');
                    }}
                    className="w-full text-center text-xs text-[#6E6585] hover:text-[#141026] pt-1 cursor-pointer"
                  >
                    Cancel and Return to Sign In
                  </button>
                </form>
              </div>
            ) : forgotMode === 'reset' ? (
              <div className="space-y-5">
                <div className="text-center">
                  <h3 className="text-xl font-extrabold text-[#141026] mb-1.5">
                    Set New Password
                  </h3>
                  <p className="text-xs text-[#524C66]">
                    Enter the 6-digit code sent to your email and choose a new password below.
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center">
                    {error}
                  </div>
                )}

                {resetSuccessMessage && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 text-center">
                    {resetSuccessMessage}
                  </div>
                )}

                <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                      Account Email
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 w-4 h-4 text-[#8B7FA8]" />
                      <input
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="w-full bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 pl-10 pr-4 text-sm text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide text-center">
                      6-Digit Reset Code
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                      placeholder="123456"
                      className="w-full text-center font-mono font-bold tracking-widest text-lg bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 px-4 text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                      New Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-[#8B7FA8]" />
                      <input
                        type="password"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 pl-10 pr-4 text-sm text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{loading ? 'Updating Password...' : 'Save New Password'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError('');
                    }}
                    className="w-full text-center text-xs text-[#6E6585] hover:text-[#141026] pt-1 cursor-pointer"
                  >
                    Cancel and Return to Sign In
                  </button>
                </form>
              </div>
            ) : (
              <>
                <div className="text-center mb-5">
                  {inviteMode && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4ECFD] border border-[#E9DDFB] text-[#7C3AED] text-[11px] font-bold mb-2">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Pre-Invited Account • 5 Free Audit Credits</span>
                    </span>
                  )}
                  <h3 className="text-xl font-extrabold text-[#141026]">
                    {inviteMode
                      ? 'Set Your Password'
                      : (isLogin ? 'Sign In to Dashboard' : 'Create Free Account')}
                  </h3>
                  <p className="text-xs text-[#6E6585] mt-1">
                    {inviteMode
                      ? 'Step 1 of 2: Choose your password, then optionally set up 2FA and sign in'
                      : (isLogin ? 'Access your saved audits, Q&As, and PDF reports' : 'Start with 5 free live audit credits')}
                  </p>
                </div>

                {inviteMode && inviteNotice && (
                  <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 text-center font-medium">
                    {inviteNotice}
                  </div>
                )}

                {error && (
                  <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 text-center">
                    {error}
                  </div>
                )}



                {!inviteMode && (
                  <>
                    <div className="grid grid-cols-2 gap-3 mb-4">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleOauthClick('google')}
                        className="flex items-center justify-center bg-[#FAF8FF] hover:bg-[#F4ECFD] border border-[#E4DBF5] text-[#141026] font-semibold text-xs py-2.5 px-3 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <GoogleIcon />
                        <span>Google</span>
                      </button>

                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleOauthClick('microsoft')}
                        className="flex items-center justify-center bg-[#FAF8FF] hover:bg-[#F4ECFD] border border-[#E4DBF5] text-[#141026] font-semibold text-xs py-2.5 px-3 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <MicrosoftIcon />
                        <span>Microsoft</span>
                      </button>
                    </div>

                    <div className="relative flex items-center justify-center mb-4">
                      <div className="border-t border-[#EAE2F8] w-full" />
                      <span className="bg-white px-3 text-[11px] font-semibold text-[#8B7FA8] uppercase tracking-wider shrink-0">
                        Or with email
                      </span>
                      <div className="border-t border-[#EAE2F8] w-full" />
                    </div>
                  </>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {!isLogin && pendingOauthCompletion && (
                    <div className="p-3 rounded-xl bg-[#F4ECFD] border border-[#E9DDFB] text-xs text-[#524C66]">
                      Completing sign-up for <strong className="text-[#141026]">{pendingOauthCompletion.email}</strong>. Please set a password and accept the Terms &amp; Conditions below.
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 w-4 h-4 text-[#8B7FA8]" />
                      <input
                        type={isLogin ? 'text' : 'email'}
                        required
                        value={isLogin ? usernameOrEmail : email}
                        onChange={(e) => isLogin ? setUsernameOrEmail(e.target.value) : setEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="w-full bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 pl-10 pr-4 text-sm text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                      {inviteMode ? 'Create Password (min. 6 characters)' : 'Password'}
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-[#8B7FA8]" />
                      <input
                        type="password"
                        required
                        minLength={inviteMode || !isLogin ? 6 : undefined}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={inviteMode ? 'Choose a strong password' : '••••••••'}
                        className="w-full bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 pl-10 pr-4 text-sm text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>
                    {isLogin && !inviteMode && (
                      <div className="text-right mt-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setForgotMode('request');
                            setError('');
                            setResetSuccessMessage('');
                          }}
                          className="text-[11px] font-semibold text-[#7C3AED] hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                    )}
                  </div>

                  {inviteMode && (
                    <div>
                      <label className="block text-xs font-semibold text-[#524C66] mb-1.5 uppercase tracking-wide">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 w-4 h-4 text-[#8B7FA8]" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your password"
                          className="w-full bg-[#FAF8FF] border border-[#E4DBF5] rounded-xl py-2.5 pl-10 pr-4 text-sm text-[#141026] placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                        />
                      </div>
                    </div>
                  )}

                  {!isLogin && (
                    <>
                      <label className="flex items-start gap-2.5 my-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          required
                          checked={agreeTc}
                          onChange={(e) => setAgreeTc(e.target.checked)}
                          className="mt-0.5 w-4 h-4 rounded text-[#7C3AED] focus:ring-[#7C3AED] border-[#D7CBEF] cursor-pointer"
                        />
                        <span className="text-xs text-[#524C66] font-medium">
                          I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-[#7C3AED] hover:underline font-bold">Terms &amp; Conditions</a>.
                        </span>
                      </label>
                      <p className="text-[11px] text-[#6E6585] leading-relaxed">
                        New accounts start with 5 free tokens (+1 token on the 1st of each calendar month). Two-Factor Authentication (2FA) is optional for the first 24 hours and required afterward.
                      </p>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm py-2.5 rounded-xl transition-all shadow-md shadow-[#7C3AED]/20 flex items-center justify-center gap-2 mt-2 cursor-pointer"
                  >
                    <span>{loading ? 'Processing...' : (inviteMode ? 'Set Password & Continue to Optional 2FA' : (isLogin ? 'Sign In' : 'Register Account'))}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setIsLogin(!isLogin);
                      setError('');
                    }}
                    className="text-xs font-medium text-[#524C66] hover:text-[#7C3AED] transition-colors cursor-pointer"
                  >
                    {isLogin ? "Don't have an account? Sign Up" : 'Already have an account? Sign In'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}


    </div>
  );
}
