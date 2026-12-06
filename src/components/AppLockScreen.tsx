import React, { useState } from 'react';
import { Bell, Eye, EyeOff, Fingerprint, Globe, KeyRound, Lock, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useNotifications } from '../context/NotificationContext.tsx';

export const AppLockScreen: React.FC = () => {
  const { user, settings, language, t, setLanguageLocal, unlockApp, unlockAppWithBiometric, logout } = useApp();
  const { unreadCount } = useNotifications();
  const [credential, setCredential] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const biometricReady = Boolean(settings.biometricUnlockEnabled && user.hasBiometricCredential);

  const handleBiometricUnlock = async () => {
    setError(null);
    setBiometricBusy(true);
    try {
      await unlockAppWithBiometric();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credential.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      await unlockApp(credential);
      setCredential('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#101827] text-[#101827] dark:text-[#F1F5F9] flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        {/* Top brand + language switch */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/hagelife-logo-v2_b8fb4db9.png"
              alt="HageLife"
              referrerPolicy="no-referrer"
              className="h-10 w-10 object-contain shrink-0"
            />
            <div>
              <h1 className="font-display text-lg font-bold text-[#101827] dark:text-white leading-tight">
                {t.appName}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.appSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setLanguageLocal(language === 'en' ? 'so' : 'en')}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Globe className="h-3.5 w-3.5 text-[#D6A84B]" />
            <span>{language === 'en' ? 'Somali' : 'English'}</span>
          </button>
        </div>

        {/* Lock card */}
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 sm:p-7 shadow-xl shadow-slate-900/5 dark:shadow-black/30 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="relative">
              <div
                className="h-16 w-16 rounded-full flex items-center justify-center text-lg font-bold text-white shadow-md"
                style={{ backgroundColor: user.avatarColor || '#16A37A' }}
              >
                {(user.name || 'U').slice(0, 2).toUpperCase()}
              </div>
              <div className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-[#101827] dark:bg-[#101827] border-2 border-white dark:border-[#1B2638] flex items-center justify-center">
                <Lock className="h-3.5 w-3.5 text-[#D6A84B]" />
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-[#101827] dark:text-white">
                {t.appLock.lockedTitle}
              </h2>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {user.name}
                {user.username ? (
                  <span className="ml-1.5 font-mono text-xs text-[#16A37A]">@{user.username}</span>
                ) : null}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.appLock.lockedSubtitle}
              </p>
              {unreadCount > 0 && (
                <div className="pt-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#16A37A]/30 bg-[#16A37A]/10 px-3 py-1 text-[11px] font-semibold text-[#16A37A]">
                    <Bell className="h-3 w-3 shrink-0" />
                    <span>
                      {unreadCount} {t.appLock.lockedAlertsCount}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {biometricReady && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={biometricBusy || submitting}
                onClick={handleBiometricUnlock}
                className="w-full min-h-[50px] rounded-xl border border-[#16A37A]/40 bg-[#16A37A]/12 hover:bg-[#16A37A]/20 disabled:opacity-60 px-4 py-3 text-sm font-semibold text-[#16A37A] transition-colors flex items-center justify-center gap-2.5"
              >
                <Fingerprint className="h-5 w-5 shrink-0" />
                <span>
                  {biometricBusy ? t.appLock.biometricUnlockingBtn : t.appLock.biometricUnlockBtn}
                </span>
              </button>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span>{t.appLock.biometricOrUsePin}</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                autoFocus
                required
                type={showSecret ? 'text' : 'password'}
                inputMode={user.hasAppPin ? 'numeric' : 'text'}
                autoComplete="current-password"
                value={credential}
                onChange={(e) => setCredential(e.target.value)}
                placeholder={
                  user.hasAppPin
                    ? t.appLock.pinOrPasswordPlaceholder
                    : t.appLock.passwordOnlyPlaceholder
                }
                className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-10 pr-11 text-sm text-[#101827] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#16A37A]"
              />
              <button
                type="button"
                onClick={() => setShowSecret((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={showSecret ? 'Hide' : 'Show'}
              >
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || !credential.trim()}
              className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2"
            >
              <Lock className="h-4 w-4" />
              <span>{submitting ? t.appLock.unlockingBtn : t.appLock.unlockBtn}</span>
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-center">
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-500 transition-colors py-1 px-2"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t.appLock.signOutBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
