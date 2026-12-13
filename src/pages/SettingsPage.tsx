import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Database,
  Download,
  Fingerprint,
  FolderLock,
  Lock,
  LogOut,
  Phone,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { CountryCodeSelect } from '../components/CountryCodeSelect.tsx';
import { PWAInstallButton } from '../components/PWAInstallButton.tsx';
import { useApp } from '../context/AppContext.tsx';
import { useNotifications } from '../context/NotificationContext.tsx';
import { apiRequest, downloadAuthorizedFile } from '../lib/api.ts';
import {
  combinePhoneWithDialCode,
  formatCountryDisplay,
  getDialCodeFromCountry,
  splitPhoneWithDialCode,
} from '../lib/countries.ts';
import { CURRENCY_OPTIONS, GLOBAL_TIMEZONES, getTodayMogadishu } from '../lib/format.ts';
import type { CurrencyCode, LanguageCode, ThemeMode } from '../types/index.ts';

const AVATAR_COLORS = ['#16A37A', '#D6A84B', '#2563EB', '#7C3AED', '#DB2777', '#0D9488'];

export const SettingsPage: React.FC = () => {
  const {
    user,
    settings,
    dbMode,
    t,
    updateSettings,
    refreshSession,
    lockApp,
    enrollBiometric,
    removeBiometric,
    logout,
    beginFilePicker,
    endFilePicker,
  } = useApp();
  const navigate = useNavigate();
  const {
    preferences: notifPrefs,
    browserPermission,
    updatePreferences: updateNotifPrefs,
    requestBrowserPermission,
    sendTestNotification,
    setDrawerOpen,
  } = useNotifications();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [rateInput, setRateInput] = useState(String(settings.exchangeRateSosPerUsd));
  const [tasbihTarget, setTasbihTarget] = useState(String(settings.dailyTasbihTarget));
  const [quranGoal, setQuranGoal] = useState(String(settings.dailyQuranGoalPages));
  const [waterGoal, setWaterGoal] = useState(String(settings.dailyWaterGoalMl));

  const initialPhoneSplit = splitPhoneWithDialCode(user?.phone, user?.country);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    username: user?.username || '',
    email: user?.email || '',
    country: formatCountryDisplay(user?.country) || '',
    localPhone: initialPhoneSplit.localNumber,
    timezone: user?.timezone || settings.timezone || 'Africa/Mogadishu',
    bio: user?.bio || '',
    avatarColor: user?.avatarColor || '#16A37A',
  });

  useEffect(() => {
    if (user) {
      const split = splitPhoneWithDialCode(user.phone, user.country);
      setProfileForm({
        name: user.name || '',
        username: user.username || '',
        email: user.email || '',
        country: formatCountryDisplay(user.country) || '',
        localPhone: split.localNumber,
        timezone: user.timezone || settings.timezone || 'Africa/Mogadishu',
        bio: user.bio || '',
        avatarColor: user.avatarColor || '#16A37A',
      });
    }
  }, [user, settings.timezone]);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pinForm, setPinForm] = useState({ pin: '', currentPassword: '' });
  const [vaultPinForm, setVaultPinForm] = useState({ newPin: '', confirmPin: '', currentPassword: '' });
  const [savingPin, setSavingPin] = useState(false);
  const [savingVaultPin, setSavingVaultPin] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);

  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);

  const timezoneChoices = GLOBAL_TIMEZONES.includes(profileForm.timezone)
    ? GLOBAL_TIMEZONES
    : [profileForm.timezone, ...GLOBAL_TIMEZONES];

  const showStatus = (msg: string) => {
    setError(null);
    setMessage(msg);
    setTimeout(() => setMessage(null), 4000);
  };

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings({
        exchangeRateSosPerUsd: Number(rateInput) || 27000,
        dailyTasbihTarget: Number(tasbihTarget) || 100,
        dailyQuranGoalPages: Number(quranGoal) || 4,
        dailyWaterGoalMl: Number(waterGoal) || 2500,
      });
      showStatus(t.common.success);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const profileDialCode = getDialCodeFromCountry(profileForm.country);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const formattedPhone = combinePhoneWithDialCode(profileDialCode, profileForm.localPhone);
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: profileForm.name,
          username: profileForm.username,
          email: profileForm.email,
          country: profileForm.country,
          phone: formattedPhone,
          timezone: profileForm.timezone,
          bio: profileForm.bio,
          avatarColor: profileForm.avatarColor,
        }),
      });
      await refreshSession();
      showStatus(t.common.success);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ currentPassword: '', newPassword: '' });
      showStatus('Password updated successfully');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveAppPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingPin(true);
    try {
      await apiRequest('/api/auth/app-pin', {
        method: 'PUT',
        body: JSON.stringify({
          pin: pinForm.pin,
          currentPassword: pinForm.currentPassword,
        }),
      });
      setPinForm({ pin: '', currentPassword: '' });
      await refreshSession();
      showStatus(t.appLock.pinSavedMsg);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingPin(false);
    }
  };

  const handleRemoveAppPin = async () => {
    if (!pinForm.currentPassword) {
      setError(t.appLock.currentPasswordPlaceholder);
      return;
    }
    setError(null);
    setSavingPin(true);
    try {
      await apiRequest('/api/auth/app-pin', {
        method: 'PUT',
        body: JSON.stringify({
          pin: '',
          currentPassword: pinForm.currentPassword,
        }),
      });
      setPinForm({ pin: '', currentPassword: '' });
      await refreshSession();
      showStatus(t.appLock.pinRemovedMsg);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingPin(false);
    }
  };

  const handleSaveVaultPinFromSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingVaultPin(true);
    try {
      if (user?.hasVaultPin) {
        await apiRequest('/api/vault/pin', {
          method: 'PUT',
          body: JSON.stringify({
            newPin: vaultPinForm.newPin,
            confirmPin: vaultPinForm.confirmPin,
            currentPassword: vaultPinForm.currentPassword,
            language: settings.language,
          }),
        });
      } else {
        await apiRequest('/api/vault/pin/setup', {
          method: 'POST',
          body: JSON.stringify({
            pin: vaultPinForm.newPin,
            confirmPin: vaultPinForm.confirmPin,
            language: settings.language,
          }),
        });
      }
      setVaultPinForm({ newPin: '', confirmPin: '', currentPassword: '' });
      await refreshSession();
      showStatus(t.vault.pinUpdatedMsg);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingVaultPin(false);
    }
  };

  const biometricActive = Boolean(settings.biometricUnlockEnabled && user?.hasBiometricCredential);

  const handleToggleBiometric = async () => {
    setError(null);
    setBiometricBusy(true);
    try {
      if (biometricActive) {
        await updateSettings({ biometricUnlockEnabled: false });
        showStatus(t.appLock.biometricDisabledMsg);
      } else if (user?.hasBiometricCredential) {
        await updateSettings({ biometricUnlockEnabled: true });
        showStatus(t.appLock.biometricSavedMsg);
      } else {
        await enrollBiometric();
        showStatus(t.appLock.biometricSavedMsg);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleEnrollAnotherBiometric = async () => {
    setError(null);
    setBiometricBusy(true);
    try {
      await enrollBiometric();
      showStatus(t.appLock.biometricSavedMsg);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleRemoveBiometric = async () => {
    setError(null);
    setBiometricBusy(true);
    try {
      await removeBiometric();
      showStatus(t.appLock.biometricRemovedMsg);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiRequest('/api/settings/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      await refreshSession();
      showStatus('Backup restored successfully');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
      endFilePicker();
    }
  };

  const handleLoadDemo = async () => {
    setConfirmDemo(false);
    try {
      await apiRequest('/api/settings/demo', { method: 'POST' });
      showStatus('Sample demo data loaded');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleClearData = async () => {
    setConfirmClear(false);
    try {
      await apiRequest('/api/settings/reset-data', { method: 'DELETE' });
      showStatus('All records cleared');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#101827] dark:text-white">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.settings.subtitle} · {dbMode === 'mongodb' ? 'MongoDB Atlas' : 'Local Persistent Store'}
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-[#16A37A]/30 bg-[#16A37A]/10 px-4 py-3 text-sm font-medium text-[#16A37A]">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Security */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="h-11 w-11 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0"
                style={{ backgroundColor: profileForm.avatarColor }}
              >
                {(profileForm.name || 'U').slice(0, 2).toUpperCase()}
              </div>
              <div>
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                  {t.settings.profileSection}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[
                    profileForm.username ? `@${profileForm.username}` : '',
                    formatCountryDisplay(profileForm.country) || profileForm.timezone,
                    combinePhoneWithDialCode(profileDialCode, profileForm.localPhone),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <Shield className="h-4.5 w-4.5 text-[#16A37A]" />
          </div>

          <form onSubmit={handleUpdateProfile} className="space-y-3">
            <div className="flex items-center gap-2">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setProfileForm({ ...profileForm, avatarColor: color })}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    profileForm.avatarColor === color ? 'ring-2 ring-offset-2 ring-[#16A37A] scale-110' : ''
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Select color ${color}`}
                />
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {t.auth.fullName}
                </label>
                <input
                  required
                  placeholder={t.auth.fullName}
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {t.auth.username}
                </label>
                <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] focus-within:ring-2 focus-within:ring-[#16A37A] overflow-hidden">
                  <span className="flex items-center px-2.5 border-r border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-[#1B2638]/60 text-xs font-mono font-semibold text-[#16A37A]">
                    @
                  </span>
                  <input
                    minLength={3}
                    maxLength={30}
                    placeholder={t.auth.usernamePlaceholder}
                    value={profileForm.username}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        username: e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''),
                      })
                    }
                    className="w-full min-h-[42px] bg-transparent px-3 text-sm focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {t.auth.email}
                </label>
                <input
                  required
                  type="email"
                  placeholder={t.auth.email}
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                />
              </div>
              <div>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  <span>{t.auth.country}</span>
                  <span className="font-mono text-[11px] font-semibold text-[#16A37A] truncate">
                    {formatCountryDisplay(profileForm.country) || '+252 — Somalia'}
                  </span>
                </label>
                <CountryCodeSelect
                  compact
                  value={profileForm.country}
                  searchPlaceholder={t.auth.countrySearch}
                  onChange={(val, item) => {
                    setProfileForm((prev) => ({
                      ...prev,
                      country: val,
                      timezone: item?.defaultTimezone || prev.timezone,
                    }));
                  }}
                />
              </div>
              <div>
                <label className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  <span>{t.auth.phone}</span>
                  <span className="font-mono text-[11px] text-slate-400 truncate">
                    {combinePhoneWithDialCode(profileDialCode, profileForm.localPhone) || profileDialCode}
                  </span>
                </label>
                <div className="flex items-stretch rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] focus-within:ring-2 focus-within:ring-[#16A37A] overflow-hidden">
                  <div className="flex items-center gap-1.5 pl-3 pr-2.5 border-r border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-[#1B2638]/60 text-xs font-mono font-semibold text-[#16A37A] shrink-0">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{profileDialCode}</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={profileForm.localPhone}
                    onChange={(e) => setProfileForm({ ...profileForm, localPhone: e.target.value })}
                    placeholder={t.auth.phonePlaceholder}
                    className="w-full min-h-[42px] bg-transparent px-3 text-sm text-[#101827] dark:text-white focus:outline-none tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {t.auth.timezone}
                </label>
                <select
                  value={profileForm.timezone}
                  onChange={(e) => setProfileForm({ ...profileForm, timezone: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  {timezoneChoices.map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                {t.auth.bio}
              </label>
              <textarea
                rows={2}
                placeholder={t.auth.bio}
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] p-3 text-sm"
              />
            </div>
            <button type="submit" className="min-h-[40px] rounded-xl bg-[#16A37A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#138a67]">
              {t.settings.updateProfile}
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <input
              required
              type="password"
              placeholder={t.settings.currentPassword}
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            />
            <input
              required
              minLength={8}
              type="password"
              placeholder={t.settings.newPassword}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            />
            <button type="submit" className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
              {t.settings.changePassword}
            </button>
          </form>

          {/* Auto-Lock on Leave & Quick App PIN */}
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[#D6A84B]" />
                  <h3 className="text-sm font-semibold text-[#101827] dark:text-white">
                    {t.appLock.sectionTitle}
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.appLock.sectionDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={lockApp}
                className="shrink-0 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t.appLock.lockNowBtn}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#101827] dark:text-slate-200">
                {t.appLock.autoLockToggle}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateSettings({ autoLockOnLeave: settings.autoLockOnLeave === false })
                }
                className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                  settings.autoLockOnLeave !== false
                    ? 'bg-[#16A37A]'
                    : 'bg-slate-300 dark:bg-slate-700'
                }`}
                aria-label={t.appLock.autoLockToggle}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                    settings.autoLockOnLeave !== false ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {settings.autoLockOnLeave !== false && (
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t.appLock.modeLabel}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        value: 'lock' as const,
                        label: t.appLock.modeLock,
                        hint: t.appLock.modeLockHint,
                      },
                      {
                        value: 'logout' as const,
                        label: t.appLock.modeLogout,
                        hint: t.appLock.modeLogoutHint,
                      },
                    ]
                  ).map((opt) => {
                    const active = (settings.autoLockMode || 'lock') === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateSettings({ autoLockMode: opt.value })}
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#16A37A] bg-[#16A37A]/10'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div
                          className={`text-xs font-semibold ${
                            active ? 'text-[#16A37A]' : 'text-[#101827] dark:text-white'
                          }`}
                        >
                          {opt.label}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {opt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveAppPin} className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t.appLock.pinSectionTitle}
                </span>
                {user?.hasAppPin && (
                  <span className="rounded-md bg-[#16A37A]/15 px-2 py-0.5 text-[11px] font-semibold text-[#16A37A]">
                    {t.appLock.pinActiveBadge}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="\d{4,6}"
                  required
                  placeholder={t.appLock.pinPlaceholder}
                  value={pinForm.pin}
                  onChange={(e) =>
                    setPinForm({ ...pinForm, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono tracking-widest"
                />
                <input
                  type="password"
                  required
                  placeholder={t.appLock.currentPasswordPlaceholder}
                  value={pinForm.currentPassword}
                  onChange={(e) =>
                    setPinForm({ ...pinForm, currentPassword: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingPin}
                  className="min-h-[38px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
                >
                  {t.appLock.savePinBtn}
                </button>
                {user?.hasAppPin && (
                  <button
                    type="button"
                    disabled={savingPin}
                    onClick={handleRemoveAppPin}
                    className="min-h-[38px] rounded-xl border border-red-500/30 px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10 disabled:opacity-60"
                  >
                    {t.appLock.removePinBtn}
                  </button>
                )}
              </div>
            </form>

            {/* Fingerprint / Biometric Unlock Toggle & Device Registration */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Fingerprint className="h-4 w-4 text-[#16A37A]" />
                    <h4 className="text-sm font-semibold text-[#101827] dark:text-white">
                      {t.appLock.biometricTitle}
                    </h4>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        biometricActive
                          ? 'bg-[#16A37A]/15 text-[#16A37A]'
                          : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {biometricActive ? t.appLock.biometricActiveBadge : t.appLock.biometricOffBadge}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.appLock.biometricDesc}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={biometricBusy}
                  onClick={handleToggleBiometric}
                  aria-label={t.appLock.biometricToggle}
                  className={`relative h-6 w-11 rounded-full transition-colors shrink-0 disabled:opacity-60 ${
                    biometricActive ? 'bg-[#16A37A]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      biometricActive ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={biometricBusy}
                  onClick={handleEnrollAnotherBiometric}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Fingerprint className="h-3.5 w-3.5" />
                  <span>
                    {biometricBusy
                      ? t.appLock.biometricEnrolling
                      : user?.hasBiometricCredential
                      ? t.appLock.biometricAddDeviceBtn
                      : t.appLock.biometricEnrollBtn}
                  </span>
                </button>
                {user?.hasBiometricCredential && (
                  <button
                    type="button"
                    disabled={biometricBusy}
                    onClick={handleRemoveBiometric}
                    className="min-h-[38px] rounded-xl border border-red-500/30 px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10 disabled:opacity-60"
                  >
                    {t.appLock.biometricRemoveBtn}
                  </button>
                )}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.appLock.biometricDeviceHint}
              </p>
            </div>

            {/* Dedicated Private Vault PIN */}
            <form onSubmit={handleSaveVaultPinFromSettings} className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <FolderLock className="h-4 w-4 text-[#16A37A]" />
                    <h4 className="text-sm font-semibold text-[#101827] dark:text-white">
                      {t.vault.settingsSectionTitle}
                    </h4>
                    <span className="text-xs font-medium text-[#16A37A]">
                      · {user?.hasVaultPin ? t.vault.pinActiveLabel : t.vault.pinNotSetLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.vault.settingsSectionDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/vault')}
                  className="shrink-0 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-semibold text-[#16A37A] hover:bg-[#16A37A]/10"
                >
                  {t.nav.vaultShort}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="\d{4,6}"
                  required
                  placeholder={t.vault.newPinLabel}
                  value={vaultPinForm.newPin}
                  onChange={(e) =>
                    setVaultPinForm({ ...vaultPinForm, newPin: e.target.value.replace(/\D/g, '').slice(0, 6) })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono tracking-widest"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="\d{4,6}"
                  required
                  placeholder={t.vault.confirmPinLabel}
                  value={vaultPinForm.confirmPin}
                  onChange={(e) =>
                    setVaultPinForm({ ...vaultPinForm, confirmPin: e.target.value.replace(/\D/g, '').slice(0, 6) })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono tracking-widest"
                />
              </div>

              {user?.hasVaultPin && (
                <input
                  type="password"
                  required
                  placeholder={t.appLock.currentPasswordPlaceholder}
                  value={vaultPinForm.currentPassword}
                  onChange={(e) =>
                    setVaultPinForm({ ...vaultPinForm, currentPassword: e.target.value })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                />
              )}

              <button
                type="submit"
                disabled={savingVaultPin}
                className="min-h-[38px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
              >
                {t.vault.saveNewPinBtn}
              </button>
            </form>
          </div>
        </div>

        {/* Appearance, Language & Mobile Install */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
              {t.settings.appearance}
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                {t.settings.language}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['en', 'so'] as LanguageCode[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => updateSettings({ language: lang })}
                    className={`min-h-[42px] rounded-xl border text-sm font-semibold transition-colors ${
                      settings.language === lang
                        ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'en' ? 'English' : 'Af-Soomaali'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                {t.settings.theme}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['dark', 'light'] as ThemeMode[]).map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => updateSettings({ theme: th })}
                    className={`min-h-[42px] rounded-xl border text-sm font-semibold transition-colors ${
                      settings.theme === th
                        ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {th === 'dark' ? t.settings.dark : t.settings.light}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                {t.settings.preferredCurrency}
              </label>
              <div className="flex flex-wrap gap-2">
                {CURRENCY_OPTIONS.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => updateSettings({ preferredCurrency: cur as CurrencyCode })}
                    className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                      settings.preferredCurrency === cur
                        ? 'border-[#D6A84B] bg-[#D6A84B]/15 text-[#D6A84B]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4.5 w-4.5 text-[#16A37A]" />
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                Android (Play Store) &amp; iOS (App Store)
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              HageLife includes Capacitor configuration (<code className="font-mono">capacitor.config.json</code>), PWA manifest, and Digital Asset Links (<code className="font-mono">.well-known/assetlinks.json</code>) for Google Play Store and Apple App Store packaging. See <code className="font-mono">STORE_PUBLISHING.md</code> for build &amp; store submission commands.
            </p>
            <PWAInstallButton />
          </div>

          {/* Notifications Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4.5 w-4.5 text-[#16A37A]" />
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                  {t.notifications.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="text-xs font-semibold text-[#16A37A] hover:underline"
              >
                {t.notifications.remindersTab} →
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.notifications.subtitle}
            </p>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[#101827] dark:text-slate-200">
                {t.notifications.enableAll}
              </span>
              <button
                type="button"
                onClick={() => updateNotifPrefs({ enabled: !notifPrefs.enabled })}
                className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                  notifPrefs.enabled ? 'bg-[#16A37A]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                    notifPrefs.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {browserPermission !== 'granted' && browserPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={requestBrowserPermission}
                  className="min-h-[38px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-3.5 text-xs font-semibold text-white"
                >
                  {t.notifications.enableBrowserBtn}
                </button>
              )}
              <button
                type="button"
                onClick={sendTestNotification}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t.notifications.testNotification}
              </button>
            </div>
          </div>
        </div>

        {/* Currency Exchange & Daily Targets */}
        <form onSubmit={handleSaveTargets} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
            {t.settings.currencySection}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.settings.exchangeRate}</label>
              <input
                type="number"
                min="1"
                value={rateInput}
                onChange={(e) => setRateInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.worship.dailyTarget} (Tasbih)</label>
              <input
                type="number"
                min="1"
                value={tasbihTarget}
                onChange={(e) => setTasbihTarget(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.worship.quranGoal} (pages)</label>
              <input
                type="number"
                min="1"
                value={quranGoal}
                onChange={(e) => setQuranGoal(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Daily Water Goal (ml)</label>
              <input
                type="number"
                min="250"
                step="250"
                value={waterGoal}
                onChange={(e) => setWaterGoal(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
              />
            </div>
          </div>
          <button type="submit" className="min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-5 py-2 text-sm font-semibold text-white">
            {t.common.save}
          </button>
        </form>

        {/* Backup, Export, Demo Mode & Logout */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4.5 w-4.5 text-[#D6A84B]" />
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
              {t.settings.dataSection}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => downloadAuthorizedFile('/api/settings/backup', `mylife-backup-${getTodayMogadishu(settings.timezone)}.json`)}
              className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-4 w-4 text-[#16A37A]" />
              <span>{t.settings.downloadBackup}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                beginFilePicker();
                fileInputRef.current?.click();
              }}
              className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Upload className="h-4 w-4 text-[#D6A84B]" />
              <span>{t.settings.restoreBackup}</span>
            </button>
            <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleRestoreFile} className="sr-only" />

            <button
              type="button"
              onClick={() => downloadAuthorizedFile('/api/reports/export.csv', `mylife-finance-${getTodayMogadishu(settings.timezone)}.csv`)}
              className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-4 w-4 text-[#16A37A]" />
              <span>{t.settings.exportCsv}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDemo(true)}
              className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#D6A84B]/50 bg-[#D6A84B]/10 px-3 text-xs font-semibold text-[#D6A84B]"
            >
              <Sparkles className="h-4 w-4" />
              <span>{t.settings.loadDemoData}</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-red-500/30 px-3.5 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t.settings.clearAllData}</span>
            </button>

            <button
              type="button"
              onClick={logout}
              className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t.settings.logout}</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDemo}
        title={t.settings.loadDemoData}
        message="This will replace your current records with sample demo data across all modules."
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
        onConfirm={handleLoadDemo}
        onCancel={() => setConfirmDemo(false)}
      />

      <ConfirmDialog
        open={confirmClear}
        title={t.settings.clearAllData}
        message="This will permanently delete all financial, worship, life, and health records while keeping your account."
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        destructive
        onConfirm={handleClearData}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
};
