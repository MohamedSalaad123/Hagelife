import React, { useEffect, useState } from 'react';
import { AtSign, Eye, EyeOff, Globe, Lock, Mail, MessageSquareCode, Moon, Phone, Send, ShieldCheck, Sun, User } from 'lucide-react';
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
  const [mode, setMode] = useState<'login' | 'register'>(hasUser ? 'login' : 'register');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const initialTz = getBrowserTimezone();
  const [country, setCountry] = useState(() => guessDefaultCountryFromTimezone(initialTz));
  const [localPhone, setLocalPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpDelivery, setOtpDelivery] = useState<'sms' | 'preview' | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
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

  const isRegister = mode === 'register';
  const activeDialCode = getDialCodeFromCountry(country);
  const fullPhonePreview = combinePhoneWithDialCode(activeDialCode, localPhone);

  const resetOtpState = () => {
    setOtpSentTo(null);
    setOtpDelivery(null);
    setPreviewCode(null);
    setOtpCode('');
  };

  const handleSendOtp = async () => {
    if (!localPhone.trim()) {
      setError(t.auth.phoneRequiredForSms);
      return;
    }
    setError(null);
    setSendingOtp(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        delivery: 'sms' | 'preview';
        previewCode?: string;
        maskedPhone: string;
      }>('/api/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          phone: fullPhonePreview,
          language,
        }),
      });
      setOtpSentTo(res.maskedPhone || fullPhonePreview);
      setOtpDelivery(res.delivery);
      setPreviewCode(res.delivery === 'preview' ? res.previewCode || null : null);
      setResendCooldown(25);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isRegister && !otpSentTo && !otpCode.trim()) {
      await handleSendOtp();
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        const formattedPhone = combinePhoneWithDialCode(activeDialCode, localPhone);
        await register({
          name,
          username,
          email,
          password,
          country,
          phone: formattedPhone,
          otpCode: otpCode.replace(/\D/g, ''),
          timezone,
          preferredCurrency,
          language,
        });
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F5F7FA] dark:bg-[#101827] text-[#101827] dark:text-[#F1F5F9] px-4 py-5 sm:py-8">
      {/* Top Action Bar (always visible & never overlaps card on mobile) */}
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
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F5F7FA] dark:bg-[#101827] p-1 mb-5 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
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
            onClick={() => { setMode('register'); setError(null); }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.auth.createAccount}
          </button>
        </div>

        <h2 className="font-display text-xl sm:text-2xl font-bold text-[#101827] dark:text-white leading-snug">
          {isRegister ? t.auth.createTitle : t.auth.loginTitle}
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isRegister ? t.auth.createSubtitle : t.auth.loginSubtitle}
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs sm:text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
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
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.auth.password}
            </label>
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

              {/* SMS OTP Verification */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-[#F5F7FA]/80 dark:bg-[#101827]/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#101827] dark:text-white">
                    <MessageSquareCode className="h-3.5 w-3.5 text-[#16A37A]" />
                    <span>{t.auth.smsCode}</span>
                  </label>
                  <button
                    type="button"
                    disabled={sendingOtp || resendCooldown > 0}
                    onClick={handleSendOtp}
                    className="min-h-[32px] inline-flex items-center gap-1.5 rounded-lg bg-[#16A37A]/15 hover:bg-[#16A37A]/25 disabled:opacity-60 px-2.5 text-xs font-semibold text-[#16A37A] transition-colors whitespace-nowrap"
                  >
                    <Send className="h-3 w-3" />
                    <span>
                      {sendingOtp
                        ? t.auth.sendingSms
                        : resendCooldown > 0
                          ? `${t.auth.resendIn} ${resendCooldown}s`
                          : otpSentTo
                            ? t.auth.resendCode
                            : t.auth.sendSmsCode}
                    </span>
                  </button>
                </div>

                {otpSentTo && (
                  <div className="rounded-lg border border-[#16A37A]/30 bg-[#16A37A]/10 px-3 py-2 text-xs text-[#16A37A] space-y-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {t.auth.smsSentTo} <span className="font-mono">{otpSentTo}</span>
                      </span>
                    </div>
                    {otpDelivery === 'preview' && previewCode && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#16A37A]/20">
                        <span className="text-[11px] text-slate-600 dark:text-slate-300">
                          {t.auth.smsPreviewLabel}:{' '}
                          <strong className="font-mono text-sm text-[#101827] dark:text-white tracking-wider">
                            {previewCode}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setOtpCode(previewCode)}
                          className="rounded-md bg-[#16A37A] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#138a67]"
                        >
                          {t.auth.smsAutoFill}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required={Boolean(otpSentTo)}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={t.auth.smsCodePlaceholder}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-center font-mono text-base font-bold tracking-[0.35em] text-[#101827] dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-xs placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t.auth.smsEnterHint}
                </p>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
          >
            {submitting
              ? (isRegister ? t.auth.creating : t.auth.signingIn)
              : (isRegister ? t.auth.createAccount : t.auth.signIn)}
          </button>
        </form>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => { setMode(isRegister ? 'login' : 'register'); setError(null); }}
            className="text-xs font-medium text-[#16A37A] hover:underline"
          >
            {isRegister ? t.auth.switchToLogin : t.auth.switchToRegister}
          </button>
        </div>

        <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
          {t.auth.singleUserNote}
        </p>
      </div>
    </div>
  );
};
