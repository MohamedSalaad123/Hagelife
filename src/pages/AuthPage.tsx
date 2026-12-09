import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Mail,
  MessageSquareCode,
  Moon,
  Phone,
  Send,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { CountryCodeSelect } from '../components/CountryCodeSelect.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  combinePhoneWithDialCode,
  formatCountryDisplay,
  getDialCodeFromCountry,
  guessDefaultCountryFromTimezone,
} from '../lib/countries.ts';
import { getBrowserTimezone } from '../lib/format.ts';
import type { CurrencyCode } from '../types/index.ts';

export const AuthPage: React.FC = () => {
  const { hasUser, theme, language, t, setThemeLocal, setLanguageLocal, login, register } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(hasUser ? 'login' : 'register');
  const [registerStep, setRegisterStep] = useState<'details' | 'verify'>('details');
  const [forgotStep, setForgotStep] = useState<'identify' | 'verify' | 'reset'>('identify');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const initialTz = getBrowserTimezone();
  const [country, setCountry] = useState(() => guessDefaultCountryFromTimezone(initialTz));
  const [localPhone, setLocalPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [requiresPhoneLast4, setRequiresPhoneLast4] = useState(false);
  const [phoneLast4, setPhoneLast4] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpSentPhone, setOtpSentPhone] = useState<string | null>(null);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [timezone, setTimezone] = useState(initialTz);
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>('USD');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(hasUser ? 'login' : 'register');
  }, [hasUser]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (otpSecondsLeft <= 0) return;
    const timer = window.setTimeout(() => setOtpSecondsLeft((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpSecondsLeft]);

  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const isVerifyStep = isRegister && registerStep === 'verify';
  const isForgotVerifyStep = isForgot && forgotStep === 'verify';
  const isForgotResetStep = isForgot && forgotStep === 'reset';
  const activeDialCode = getDialCodeFromCountry(country);
  const fullPhonePreview = combinePhoneWithDialCode(activeDialCode, localPhone);

  const resetOtpState = () => {
    setOtpSentTo(null);
    setOtpSentPhone(null);
    setOtpSecondsLeft(0);
    setOtpCode('');
    setPreviewCode(null);
  };

  const requestSmsOtp = async (): Promise<boolean> => {
    if (!localPhone.trim()) {
      setError(t.auth.phoneRequiredForSms);
      return false;
    }
    setError(null);
    setSendingOtp(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        delivery: 'sms' | 'preview';
        previewCode?: string;
        maskedPhone: string;
        expiresInSeconds?: number;
      }>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: fullPhonePreview,
          email: email.trim(),
          username: username.trim(),
          language,
        }),
      });
      setOtpSentTo(res.maskedPhone || fullPhonePreview);
      setOtpSentPhone(fullPhonePreview);
      setPreviewCode(res.previewCode || null);
      setOtpSecondsLeft(res.expiresInSeconds ?? 90);
      setResendCooldown(25);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setSendingOtp(false);
    }
  };

  const requestForgotSmsOtp = async (overrideIdentifier?: string): Promise<boolean> => {
    const targetIdentifier = (overrideIdentifier ?? forgotIdentifier).trim();
    if (!targetIdentifier) {
      setError(t.auth.identifierRequiredForForgot);
      return false;
    }
    setError(null);
    setSendingOtp(true);
    try {
      const resp = await fetch('/api/auth/forgot-password/send-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          identifier: targetIdentifier,
          phoneLast4: requiresPhoneLast4 ? phoneLast4.trim() : undefined,
          language,
        }),
      });
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        delivery?: 'sms' | 'preview';
        previewCode?: string;
        maskedPhone?: string;
        expiresInSeconds?: number;
        requiresPhoneLast4?: boolean;
        error?: string;
      } | null;

      if (!resp.ok) {
        if (data?.requiresPhoneLast4) {
          setRequiresPhoneLast4(true);
        }
        throw new Error(data?.error || `Request failed (${resp.status})`);
      }

      setOtpSentTo(data?.maskedPhone || '');
      setOtpSentPhone(targetIdentifier.toLowerCase());
      setPreviewCode(data?.previewCode || null);
      setOtpSecondsLeft(data?.expiresInSeconds ?? 90);
      setResendCooldown(25);
      setRequiresPhoneLast4(false);
      setPhoneLast4('');
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setSendingOtp(false);
    }
  };

  const openForgotFlow = async () => {
    const prefilled = email.trim();
    setMode('forgot');
    setForgotIdentifier(prefilled);
    setResetToken(null);
    setRequiresPhoneLast4(false);
    setPhoneLast4('');
    setNewPassword('');
    setConfirmNewPassword('');
    resetOtpState();
    setError(null);
    setSuccessMessage(null);

    if (prefilled) {
      setForgotStep('identify');
      const ok = await requestForgotSmsOtp(prefilled);
      if (ok) {
        setForgotStep('verify');
      }
    } else {
      setForgotStep('identify');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (mode === 'login') {
      setSubmitting(true);
      try {
        await login(email, password);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'forgot') {
      if (forgotStep === 'identify') {
        const cleanId = forgotIdentifier.trim().toLowerCase();
        if (otpSentTo && otpSentPhone === cleanId && otpSecondsLeft > 5) {
          setForgotStep('verify');
          return;
        }
        const ok = await requestForgotSmsOtp(forgotIdentifier);
        if (ok) {
          setForgotStep('verify');
        }
        return;
      }

      if (forgotStep === 'verify') {
        if (otpSecondsLeft <= 0) {
          setError(t.auth.smsExpiredHint);
          return;
        }
        const cleanedOtp = otpCode.replace(/\D/g, '');
        if (cleanedOtp.length !== 6) {
          setError(t.auth.smsEnterHint);
          return;
        }

        setSubmitting(true);
        try {
          const res = await apiRequest<{ ok: boolean; resetToken: string; maskedPhone: string }>(
            '/api/auth/forgot-password/verify-otp',
            {
              method: 'POST',
              body: JSON.stringify({
                identifier: forgotIdentifier.trim(),
                otpCode: cleanedOtp,
                language,
              }),
            }
          );
          setResetToken(res.resetToken);
          setOtpCode('');
          setOtpSecondsLeft(0);
          setForgotStep('reset');
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setSubmitting(false);
        }
        return;
      }

      if (!resetToken) {
        setForgotStep('identify');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setError(t.auth.passwordsMismatch);
        return;
      }

      setSubmitting(true);
      try {
        const res = await apiRequest<{ ok: boolean; identifier?: string }>('/api/auth/forgot-password/reset', {
          method: 'POST',
          body: JSON.stringify({
            resetToken,
            newPassword,
            language,
          }),
        });
        if (res.identifier) {
          setEmail(res.identifier);
        }
        setPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setResetToken(null);
        resetOtpState();
        setForgotStep('identify');
        setForgotIdentifier('');
        setMode('login');
        setSuccessMessage(t.auth.resetSuccessMsg);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Step 1: Collect user registration info first, then send SMS & reveal verification step
    if (registerStep === 'details') {
      if (otpSentTo && otpSentPhone === fullPhonePreview && otpSecondsLeft > 5) {
        setRegisterStep('verify');
        return;
      }
      const ok = await requestSmsOtp();
      if (ok) {
        setRegisterStep('verify');
      }
      return;
    }

    // Step 2: Verify 6-digit SMS code and create account
    if (otpSecondsLeft <= 0) {
      setError(t.auth.smsExpiredHint);
      return;
    }
    const cleanedOtp = otpCode.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setError(t.auth.smsEnterHint);
      return;
    }

    setSubmitting(true);
    try {
      const formattedPhone = combinePhoneWithDialCode(activeDialCode, localPhone);
      await register({
        name,
        username,
        email,
        password,
        country,
        phone: formattedPhone,
        otpCode: cleanedOtp,
        timezone,
        preferredCurrency,
        language,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode: 'login' | 'register' | 'forgot') => {
    setMode(nextMode);
    setRegisterStep('details');
    setForgotStep('identify');
    setResetToken(null);
    setRequiresPhoneLast4(false);
    setPhoneLast4('');
    setNewPassword('');
    setConfirmNewPassword('');
    resetOtpState();
    setError(null);
    setSuccessMessage(null);
  };

  const headingTitle = isForgotResetStep
    ? t.auth.forgotNewPasswordTitle
    : isForgotVerifyStep
      ? t.auth.forgotVerifyTitle
      : isForgot
        ? t.auth.forgotTitle
        : isVerifyStep
          ? t.auth.verifyTitle
          : isRegister
            ? t.auth.createTitle
            : t.auth.loginTitle;

  const headingSubtitle = isForgotResetStep
    ? t.auth.forgotNewPasswordSubtitle
    : isForgotVerifyStep
      ? t.auth.forgotVerifySubtitle
      : isForgot
        ? t.auth.forgotSubtitle
        : isVerifyStep
          ? t.auth.verifySubtitle
          : isRegister
            ? t.auth.createSubtitle
            : t.auth.loginSubtitle;

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F5F7FA] dark:bg-[#101827] text-[#101827] dark:text-[#F1F5F9] px-4 py-5 sm:py-8">
      {/* Top Action Bar */}
      <div className="mx-auto w-full max-w-md flex items-center justify-end gap-2 mb-3">
        <PWAInstallButton compact />
        <button
          type="button"
          onClick={() => setLanguageLocal(language === 'en' ? 'so' : 'en')}
          className="min-h-[38px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Globe className="h-3.5 w-3.5 text-[#D6A84B]" />
          <span>{language === 'en' ? 'Somali' : 'English'}</span>
        </button>
        <button
          type="button"
          onClick={() => setThemeLocal(theme === 'dark' ? 'light' : 'dark')}
          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4 text-[#D6A84B]" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 sm:p-7 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <img
            src="/assets/aistudio/hagelife-logo-v2_b8fb4db9.png"
            alt="HageLife"
            referrerPolicy="no-referrer"
            className="h-11 w-11 object-contain shrink-0"
          />
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-[#101827] dark:text-white leading-tight">{t.appName}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{t.appSubtitle}</p>
          </div>
        </div>

        {/* Sign In / Create Account Mode Tabs */}
        {!isForgot && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F5F7FA] dark:bg-[#101827] p-1 mb-5 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.auth.signIn}
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.auth.createAccount}
            </button>
          </div>
        )}

        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#101827] dark:text-white leading-snug">
          {headingTitle}
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {headingSubtitle}
        </p>

        {successMessage && (
          <div className="mt-4 rounded-xl border border-[#16A37A]/30 bg-[#16A37A]/10 px-4 py-3 text-xs sm:text-sm text-[#16A37A] font-medium">
            {successMessage}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs sm:text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {isForgot ? (
            isForgotResetStep ? (
              <>
                <div className="rounded-xl border border-[#16A37A]/30 bg-[#16A37A]/10 px-3.5 py-2.5 text-xs text-[#16A37A]">
                  <div className="flex items-center gap-2 font-medium">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>
                      {t.auth.codeVerifiedBadge}
                      {otpSentTo ? ` (${otpSentTo})` : ''}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.auth.newPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      autoFocus
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-11 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.auth.confirmPasswordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-4 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
                >
                  {submitting ? t.auth.resettingPasswordBtn : t.auth.resetPasswordBtn}
                </button>

                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t.auth.backToSignInBtn}</span>
                </button>
              </>
            ) : isForgotVerifyStep ? (
              <>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-[#F5F7FA]/90 dark:bg-[#101827]/80 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#101827] dark:text-white">
                      <MessageSquareCode className="h-4 w-4 text-[#16A37A]" />
                      <span>{t.auth.smsCode}</span>
                    </div>
                    <button
                      type="button"
                      disabled={sendingOtp || resendCooldown > 0}
                      onClick={() => requestForgotSmsOtp()}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#16A37A]/15 hover:bg-[#16A37A]/25 disabled:opacity-60 px-2.5 text-xs font-semibold text-[#16A37A] transition-colors whitespace-nowrap"
                    >
                      <Send className="h-3 w-3" />
                      <span>
                        {sendingOtp
                          ? t.auth.sendingSms
                          : resendCooldown > 0
                            ? `${t.auth.resendIn} ${resendCooldown}s`
                            : t.auth.resendCode}
                      </span>
                    </button>
                  </div>

                  <div className="rounded-xl border border-[#16A37A]/30 bg-[#16A37A]/10 px-3.5 py-2.5 text-xs text-[#16A37A]">
                    <div className="flex items-center gap-1.5 font-medium">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>
                        {t.auth.smsSentTo}{' '}
                        <span className="font-mono font-semibold">{otpSentTo || ''}</span>
                      </span>
                    </div>
                  </div>

                  {previewCode && (
                    <div className="rounded-xl border border-[#D6A84B]/40 bg-[#D6A84B]/10 px-3.5 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#D6A84B]">{t.auth.smsPreviewLabel}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-bold tracking-[0.2em] text-[#101827] dark:text-white">
                            {previewCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => setOtpCode(previewCode)}
                            className="rounded-lg bg-[#D6A84B] hover:bg-[#c5963a] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors"
                          >
                            {t.auth.smsAutoFill}
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">{t.auth.smsPreviewHint}</p>
                    </div>
                  )}

                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={t.auth.smsCodePlaceholder}
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-center font-mono text-lg font-bold tracking-[0.35em] text-[#101827] dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-xs placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={otpSecondsLeft > 0 ? 'text-slate-500 dark:text-slate-400' : 'font-medium text-red-500 dark:text-red-400'}>
                      {otpSecondsLeft > 0 ? t.auth.smsEnterHint : t.auth.smsExpiredHint}
                    </span>
                    {otpSecondsLeft > 0 && (
                      <span className="font-mono font-semibold tabular-nums text-[#D6A84B] whitespace-nowrap shrink-0">
                        {t.auth.smsExpiresIn} {Math.floor(otpSecondsLeft / 60)}:{String(otpSecondsLeft % 60).padStart(2, '0')}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || otpSecondsLeft <= 0 || otpCode.replace(/\D/g, '').length !== 6}
                  className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
                >
                  {submitting ? t.auth.verifyingCodeBtn : t.auth.verifyCodeBtn}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForgotStep('identify');
                    setError(null);
                  }}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t.auth.changeIdentifierBtn}</span>
                </button>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t.auth.emailOrUsername}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      autoFocus
                      autoComplete="username"
                      value={forgotIdentifier}
                      onChange={(e) => {
                        setForgotIdentifier(e.target.value);
                        setRequiresPhoneLast4(false);
                        setPhoneLast4('');
                        resetOtpState();
                      }}
                      placeholder={t.auth.emailOrUsernamePlaceholder}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-4 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                    />
                  </div>
                </div>

                {requiresPhoneLast4 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.auth.phoneLast4Label}
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        autoFocus
                        value={phoneLast4}
                        onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder={t.auth.phoneLast4Placeholder}
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-4 text-sm font-mono tracking-widest text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{t.auth.phoneLast4Hint}</p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sendingOtp}
                  className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 text-white font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Send className="h-4 w-4" />
                  <span>{sendingOtp ? t.auth.sendingSms : t.auth.sendSmsCode}</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t.auth.backToSignInBtn}</span>
                </button>
              </>
            )
          ) : isVerifyStep ? (
            <>
              {/* Post-registration SMS Verification Step */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-[#F5F7FA]/90 dark:bg-[#101827]/80 p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#101827] dark:text-white">
                    <MessageSquareCode className="h-4 w-4 text-[#16A37A]" />
                    <span>{t.auth.smsCode}</span>
                  </div>
                  <button
                    type="button"
                    disabled={sendingOtp || resendCooldown > 0}
                    onClick={requestSmsOtp}
                    className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#16A37A]/15 hover:bg-[#16A37A]/25 disabled:opacity-60 px-2.5 text-xs font-semibold text-[#16A37A] transition-colors whitespace-nowrap"
                  >
                    <Send className="h-3 w-3" />
                    <span>
                      {sendingOtp
                        ? t.auth.sendingSms
                        : resendCooldown > 0
                          ? `${t.auth.resendIn} ${resendCooldown}s`
                          : t.auth.resendCode}
                    </span>
                  </button>
                </div>

                <div className="rounded-xl border border-[#16A37A]/30 bg-[#16A37A]/10 px-3.5 py-2.5 text-xs text-[#16A37A]">
                  <div className="flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>
                      {t.auth.smsSentTo}{' '}
                      <span className="font-mono font-semibold">{otpSentTo || fullPhonePreview}</span>
                    </span>
                  </div>
                </div>

                {previewCode && (
                  <div className="rounded-xl border border-[#D6A84B]/40 bg-[#D6A84B]/10 px-3.5 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#D6A84B]">{t.auth.smsPreviewLabel}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold tracking-[0.2em] text-[#101827] dark:text-white">
                          {previewCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOtpCode(previewCode)}
                          className="rounded-lg bg-[#D6A84B] hover:bg-[#c5963a] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors"
                        >
                          {t.auth.smsAutoFill}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{t.auth.smsPreviewHint}</p>
                  </div>
                )}

                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={t.auth.smsCodePlaceholder}
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-center font-mono text-lg font-bold tracking-[0.35em] text-[#101827] dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-xs placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={otpSecondsLeft > 0 ? 'text-slate-500 dark:text-slate-400' : 'font-medium text-red-500 dark:text-red-400'}>
                    {otpSecondsLeft > 0 ? t.auth.smsEnterHint : t.auth.smsExpiredHint}
                  </span>
                  {otpSecondsLeft > 0 && (
                    <span className="font-mono font-semibold tabular-nums text-[#D6A84B] whitespace-nowrap shrink-0">
                      {t.auth.smsExpiresIn} {Math.floor(otpSecondsLeft / 60)}:{String(otpSecondsLeft % 60).padStart(2, '0')}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || otpSecondsLeft <= 0 || otpCode.replace(/\D/g, '').length !== 6}
                className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
              >
                {submitting ? t.auth.creating : t.auth.verifyAndCreate}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRegisterStep('details');
                  setError(null);
                }}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t.auth.editDetailsBtn}</span>
              </button>
            </>
          ) : (
            <>
              {isRegister && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {t.auth.fullName}
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Amina Hassan"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-4 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      <span>{t.auth.username}</span>
                      {username && (
                        <span className="font-mono text-[11px] font-semibold text-[#16A37A] truncate">
                          @{username}
                        </span>
                      )}
                    </label>
                    <div className="relative">
                      <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={30}
                        autoComplete="username"
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))
                        }
                        placeholder={t.auth.usernamePlaceholder}
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-4 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isRegister ? t.auth.email : t.auth.emailOrUsername}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type={isRegister ? 'email' : 'text'}
                    required
                    autoComplete={isRegister ? 'email' : 'username'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isRegister ? 'name@example.com' : t.auth.emailOrUsernamePlaceholder}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-4 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t.auth.password}
                  </label>
                  {!isRegister && (
                    <button
                      type="button"
                      disabled={sendingOtp}
                      onClick={openForgotFlow}
                      className="text-xs font-semibold text-[#16A37A] hover:underline disabled:opacity-60"
                    >
                      {sendingOtp ? t.auth.sendingSms : t.auth.forgotPasswordLink}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-11 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isRegister && (
                <>
                  <div>
                    <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      <span>{t.auth.country}</span>
                      <span className="font-mono text-[11px] font-semibold text-[#16A37A] truncate">
                        {formatCountryDisplay(country) || '+252 — Somalia'}
                      </span>
                    </label>
                    <CountryCodeSelect
                      value={country}
                      searchPlaceholder={t.auth.countrySearch}
                      onChange={(val, item) => {
                        setCountry(val);
                        resetOtpState();
                        if (item?.defaultTimezone) setTimezone(item.defaultTimezone);
                        if (item?.defaultCurrency) setPreferredCurrency(item.defaultCurrency);
                      }}
                    />
                  </div>

                  <div>
                    <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      <span>{t.auth.phone}</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {fullPhonePreview || activeDialCode}
                      </span>
                    </label>
                    <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] focus-within:ring-2 focus-within:ring-[#16A37A] overflow-hidden">
                      <div className="flex items-center gap-1.5 pl-3 pr-2.5 border-r border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-[#1B2638]/60 text-xs font-mono font-semibold text-[#16A37A] shrink-0">
                        <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span>{activeDialCode}</span>
                      </div>
                      <input
                        type="tel"
                        inputMode="tel"
                        required
                        autoComplete="tel-national"
                        value={localPhone}
                        onChange={(e) => {
                          setLocalPhone(e.target.value);
                          resetOtpState();
                        }}
                        placeholder={t.auth.phonePlaceholder}
                        className="w-full min-h-[44px] bg-transparent px-3 text-sm text-[#101827] dark:text-white focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting || sendingOtp}
                className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
              >
                {sendingOtp
                  ? t.auth.sendingSms
                  : submitting
                    ? (isRegister ? t.auth.creating : t.auth.signingIn)
                    : (isRegister ? t.auth.createAccount : t.auth.signIn)}
              </button>
            </>
          )}
        </form>

        {!isVerifyStep && !isForgot && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => switchMode(isRegister ? 'login' : 'register')}
              className="text-xs font-medium text-[#16A37A] hover:underline"
            >
              {isRegister ? t.auth.switchToLogin : t.auth.switchToRegister}
            </button>
          </div>
        )}

        <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
          {t.auth.singleUserNote}
        </p>
      </div>
    </div>
  );
};
