import React, { useEffect, useState } from 'react';
import { ShieldCheck, Loader2, LogOut, KeyRound } from 'lucide-react';
import LocalQrCode from './LocalQrCode';

export default function MandatoryMfaEnrollmentModal({ user, onComplete, onLogout }) {
  const [mfaSecret, setMfaSecret] = useState('');
  const [otpauthUrl, setOtpauthUrl] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [code, setCode] = useState('');
  const [loadingSetup, setLoadingSetup] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const initSetup = async () => {
      setLoadingSetup(true);
      setError('');
      try {
        const token = localStorage.getItem('geo_token');
        const res = await fetch('/api/auth/mfa/setup-init', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to initialize 2FA setup');
        }
        if (!cancelled) {
          setMfaSecret(data.mfa_secret || '');
          setOtpauthUrl(data.otpauth_url || '');
          setMfaToken(data.mfa_token || '');
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not initialize 2FA setup');
      } finally {
        if (!cancelled) setLoadingSetup(false);
      }
    };
    initSetup();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!code || code.length !== 6) {
      setError('Please enter the 6-digit code from your Authenticator app.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const token = localStorage.getItem('geo_token');
      const res = await fetch('/api/auth/mfa/setup-verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          userId: user?.id,
          code: code.trim(),
          mfa_token: mfaToken || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Verification failed');
      }
      onComplete?.(data);
    } catch (err) {
      setError(err.message || 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8FF] dark:bg-[#0D0A1A] flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md bg-white dark:bg-[#130F24] border border-[#E9DDFB] dark:border-white/10 rounded-3xl shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-[#7C3AED]" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#141026] dark:text-white leading-tight">
                Two-Factor Authentication Required
              </h2>
              <p className="text-[11px] text-[#6E6585] dark:text-slate-400">
                {user?.email || 'Account security enrollment'}
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#524C66] dark:text-slate-300 leading-relaxed">
          To keep your account secure, Two-Factor Authentication (2FA) is now required. Scan the QR code below or enter the setup key in Microsoft Authenticator or Google Authenticator.
        </p>

        {loadingSetup ? (
          <div className="flex flex-col items-center justify-center py-8 gap-2 text-xs text-[#6E6585] dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[#7C3AED]" />
            <span>Initializing authenticator key...</span>
          </div>
        ) : (
          <>
            {otpauthUrl && (
              <div className="flex flex-col items-center justify-center p-4 bg-[#FAF8FF] dark:bg-black/20 rounded-xl border border-[#E9DDFB] dark:border-white/10 mx-auto w-fit">
                <LocalQrCode
                  value={otpauthUrl}
                  size={160}
                  alt="Enomai AIO Mandatory 2FA Setup QR Code"
                  className="w-40 h-40 object-contain rounded-lg bg-white p-1"
                />
                <span className="text-[10px] text-[#6E6585] dark:text-slate-400 mt-2 font-semibold">
                  Scan with Microsoft or Google Authenticator
                </span>
              </div>
            )}

            {mfaSecret && (
              <div className="bg-[#FAF8FF] dark:bg-black/20 p-3.5 rounded-xl border border-[#E9DDFB] dark:border-white/10 space-y-1.5 text-center">
                <span className="text-[10px] font-bold text-[#6E6585] dark:text-slate-400 uppercase tracking-widest flex items-center justify-center gap-1">
                  <KeyRound className="w-3 h-3" />
                  Authenticator Secret Key
                </span>
                <code className="text-sm font-mono font-bold text-[#7C3AED] dark:text-purple-300 select-all tracking-wider block bg-white dark:bg-[#1A1430] py-2 px-3 rounded-lg border border-[#E9DDFB] dark:border-white/10">
                  {mfaSecret}
                </code>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 text-center">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#524C66] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                  6-Digit Security Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="[0-9]{6}"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full text-center font-mono font-bold tracking-widest text-lg bg-[#FAF8FF] dark:bg-black/20 border border-[#E4DBF5] dark:border-white/15 rounded-xl py-2.5 px-4 text-[#141026] dark:text-white placeholder-[#9B90B4] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || code.length !== 6}
                className="w-full py-2.5 px-4 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Verify &amp; Enable 2FA
              </button>
            </form>
          </>
        )}

        <div className="pt-2 border-t border-[#EFEAF8] dark:border-white/10 flex justify-center">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6585] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
