import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Globe, Lock, Mail, Moon, Phone, Sun, User } from 'lucide-react';
import { CountryCodeSelect } from '../components/CountryCodeSelect.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { useApp } from '../context/AppContext.tsx';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const initialTz = getBrowserTimezone();
  const [country, setCountry] = useState(() => guessDefaultCountryFromTimezone(initialTz));
  const [localPhone, setLocalPhone] = useState('');
  const [timezone, setTimezone] = useState(initialTz);
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>('USD');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(hasUser ? 'login' : 'register');
  }, [hasUser]);

  const isRegister = mode === 'register';
  const activeDialCode = getDialCodeFromCountry(country);
  const fullPhonePreview = combinePhoneWithDialCode(activeDialCode, localPhone);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isRegister) {
        const formattedPhone = combinePhoneWithDialCode(activeDialCode, localPhone);
        await register({
          name,
          email,
          password,
          country,
          phone: formattedPhone,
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
            src="/src/assets/images/hagelife_app_logo_1796496895169.jpg"
            alt="HageLife"
            referrerPolicy="no-referrer"
            className="h-11 w-11 rounded-xl object-cover ring-1 ring-[#16A37A]/35 shadow-sm shrink-0"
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
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.auth.email}
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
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
                    onChange={(e) => setLocalPhone(e.target.value)}
                    placeholder={t.auth.phonePlaceholder}
                    className="w-full min-h-[44px] bg-transparent px-3 text-sm text-[#101827] dark:text-white focus:outline-none tabular-nums"
                  />
                </div>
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
