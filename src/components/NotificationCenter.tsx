import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  CheckCheck,
  CheckSquare,
  Clock,
  Droplets,
  MoonStar,
  Plus,
  Settings2,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useNotifications } from '../context/NotificationContext.tsx';
import { getTodayMogadishu } from '../lib/format.ts';
import { PRAYER_META } from '../lib/prayerTimes.ts';
import type { NotificationCategory } from '../types/index.ts';

function CategoryBadge({ category }: { category: NotificationCategory }) {
  switch (category) {
    case 'worship':
      return (
        <span className="h-8 w-8 rounded-xl bg-[#16A37A]/15 text-[#16A37A] flex items-center justify-center shrink-0">
          <MoonStar className="h-4 w-4" />
        </span>
      );
    case 'finance':
      return (
        <span className="h-8 w-8 rounded-xl bg-[#D6A84B]/15 text-[#D6A84B] flex items-center justify-center shrink-0">
          <Wallet className="h-4 w-4" />
        </span>
      );
    case 'life':
      return (
        <span className="h-8 w-8 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
          <CheckSquare className="h-4 w-4" />
        </span>
      );
    case 'health':
      return (
        <span className="h-8 w-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
          <Droplets className="h-4 w-4" />
        </span>
      );
    default:
      return (
        <span className="h-8 w-8 rounded-xl bg-purple-500/15 text-purple-500 flex items-center justify-center shrink-0">
          <BellRing className="h-4 w-4" />
        </span>
      );
  }
}

export const NotificationBellButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { unreadCount, setDrawerOpen } = useNotifications();
  const { t } = useApp();

  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      className={`relative flex items-center justify-center rounded-xl transition-colors ${
        compact
          ? 'min-h-[40px] min-w-[40px] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          : 'min-h-[38px] min-w-[38px] border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
      aria-label={t.notifications.title}
      title={t.notifications.title}
    >
      <Bell className="h-4.5 w-4.5" />
      {unreadCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#16A37A] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
};

export const NotificationToast: React.FC = () => {
  const { activeToast, clearToast } = useNotifications();
  const navigate = useNavigate();

  if (!activeToast) return null;

  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 pointer-events-auto">
      <div
        role="status"
        className="flex items-start gap-3 rounded-2xl border border-[#16A37A]/40 bg-white dark:bg-[#1B2638] p-4 shadow-xl"
      >
        <CategoryBadge category={activeToast.category} />
        <button
          type="button"
          onClick={() => {
            if (activeToast.actionPath) navigate(activeToast.actionPath);
            clearToast();
          }}
          className="flex-1 min-w-0 text-left"
        >
          <div className="text-sm font-semibold text-[#101827] dark:text-white truncate">
            {activeToast.title}
          </div>
          <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
            {activeToast.message}
          </div>
        </button>
        <button
          type="button"
          onClick={clearToast}
          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export const AdhanAlertBanner: React.FC = () => {
  const { language, t } = useApp();
  const { activeAdhan, isAdhanPlaying, dismissAdhan, stopAdhanNow, markAdhanPrayed } =
    useNotifications();
  const navigate = useNavigate();

  if (!activeAdhan) return null;

  const meta = PRAYER_META[activeAdhan.prayerKey];
  const prayerName = language === 'so' ? meta.so : meta.en;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-[400px] z-50 pointer-events-auto">
      <div
        role="alert"
        className="rounded-2xl border border-[#D6A84B]/60 bg-[#101827] text-white p-4 shadow-2xl shadow-black/40 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-[#16A37A]/20 border border-[#16A37A]/40 flex items-center justify-center shrink-0">
              {isAdhanPlaying ? (
                <Volume2 className="h-5 w-5 text-[#D6A84B] animate-pulse" />
              ) : (
                <MoonStar className="h-5 w-5 text-[#D6A84B]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A84B]">
                {t.worship.adhanAlertHeading}
              </div>
              <div className="font-display text-base font-bold text-white truncate">
                {prayerName} ({meta.arabic}) · <span className="font-mono text-[#16A37A]">{activeAdhan.time}</span>
              </div>
              <div className="text-xs text-slate-300 truncate">
                {t.worship.adhanAlertSub} · {activeAdhan.city}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissAdhan}
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="text-center rounded-xl bg-white/5 px-3 py-2 text-xs text-[#D6A84B]" dir="rtl">
          ٱللَّٰهُ أَكْبَرُ ٱللَّٰهُ أَكْبَرُ · حَيَّ عَلَىٰ ٱلصَّلَاةِ
        </div>

        <div className="flex items-center gap-2">
          {isAdhanPlaying && (
            <button
              type="button"
              onClick={stopAdhanNow}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              <span>{t.worship.stopAdhan}</span>
            </button>
          )}
          <button
            type="button"
            onClick={markAdhanPrayed}
            className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-3 text-xs font-semibold text-white"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>{t.worship.markPrayedBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              dismissAdhan();
              navigate('/worship?tab=prayers');
            }}
            className="min-h-[38px] rounded-xl border border-slate-700 px-3 text-xs font-medium text-slate-300 hover:bg-white/10"
          >
            {t.nav.worship}
          </button>
        </div>
      </div>
    </div>
  );
};

export const NotificationDrawer: React.FC = () => {
  const { language, settings, t } = useApp();
  const {
    notifications,
    unreadCount,
    reminders,
    preferences,
    drawerOpen,
    setDrawerOpen,
    browserPermission,
    markRead,
    markAllRead,
    dismissNotification,
    updatePreferences,
    createReminder,
    toggleReminder,
    deleteReminder,
    requestBrowserPermission,
    sendTestNotification,
  } = useNotifications();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'inbox' | 'reminders' | 'settings'>('inbox');
  const [remTitle, setRemTitle] = useState('');
  const [remMessage, setRemMessage] = useState('');
  const [remTime, setRemTime] = useState('08:00');
  const [remCategory, setRemCategory] = useState<NotificationCategory>('worship');
  const [remRepeat, setRemRepeat] = useState<'daily' | 'once'>('daily');
  const [submitting, setSubmitting] = useState(false);

  if (!drawerOpen) return null;

  const isSo = language === 'so';

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    setSubmitting(true);
    try {
      await createReminder({
        title: remTitle.trim(),
        message: remMessage.trim(),
        category: remCategory,
        time: remTime,
        repeat: remRepeat,
        date: remRepeat === 'once' ? getTodayMogadishu(settings.timezone) : undefined,
      });
      setRemTitle('');
      setRemMessage('');
    } finally {
      setSubmitting(false);
    }
  };

  const applyPreset = async (
    title: string,
    time: string,
    category: NotificationCategory
  ) => {
    setSubmitting(true);
    try {
      await createReminder({
        title,
        category,
        time,
        repeat: 'daily',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.notifications.title}
    >
      <div className="fixed inset-0" onClick={() => setDrawerOpen(false)} />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#16A37A]/15 text-[#16A37A] flex items-center justify-center shrink-0">
              <Bell className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#101827] dark:text-white truncate">
                {t.notifications.title}
              </h2>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5">
                <span>
                  {unreadCount} {t.notifications.unreadLabel}
                </span>
                {preferences.enabled && (
                  <span className="inline-flex items-center gap-1 text-[#16A37A] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#16A37A] animate-pulse" />
                    <span>{t.notifications.alwaysOnBadge}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="grid grid-cols-3 gap-1 p-2 mx-4 mt-3 rounded-xl bg-[#F5F7FA] dark:bg-[#101827] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab('inbox')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'inbox'
                ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            <span>{t.notifications.inboxTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('reminders')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'reminders'
                ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>{t.notifications.remindersTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'settings'
                ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>{t.notifications.settingsTab}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'inbox' && (
            <>
              {preferences.enabled && browserPermission === 'default' && (
                <div className="rounded-2xl border border-[#16A37A]/30 bg-[#16A37A]/10 p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#101827] dark:text-white">
                      {t.notifications.enableDeviceBannerTitle}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {t.notifications.enableDeviceBannerDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={requestBrowserPermission}
                    className="shrink-0 min-h-[34px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-3 text-xs font-semibold text-white"
                  >
                    {t.notifications.enableBrowserBtn}
                  </button>
                </div>
              )}

              {notifications.length > 0 && unreadCount > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A37A] hover:underline"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>{t.notifications.markAllRead}</span>
                  </button>
                </div>
              )}

              {notifications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center">
                  <div className="mx-auto h-11 w-11 rounded-2xl bg-[#16A37A]/12 text-[#16A37A] flex items-center justify-center mb-3">
                    <CheckCheck className="h-5 w-5" />
                  </div>
                  <div className="text-sm font-semibold text-[#101827] dark:text-white">
                    {t.notifications.emptyTitle}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.notifications.emptyDesc}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((item) => {
                    const title = isSo ? item.titleSo : item.titleEn;
                    const message = isSo ? item.messageSo : item.messageEn;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3.5 transition-colors ${
                          item.isRead
                            ? 'border-slate-200 dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-[#101827]/50 opacity-80'
                            : 'border-[#16A37A]/30 bg-white dark:bg-[#101827] shadow-sm'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <CategoryBadge category={item.category} />
                          <button
                            type="button"
                            onClick={async () => {
                              if (!item.isRead) await markRead(item.id);
                              setDrawerOpen(false);
                              navigate(item.actionPath);
                            }}
                            className="flex-1 min-w-0 text-left"
                          >
                            <div className="flex items-center gap-2">
                              {!item.isRead && (
                                <span className="h-2 w-2 rounded-full bg-[#16A37A] shrink-0" />
                              )}
                              <span className="text-sm font-semibold text-[#101827] dark:text-white leading-snug">
                                {title}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {message}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => dismissNotification(item.id)}
                            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 shrink-0"
                            title={t.notifications.dismiss}
                            aria-label={t.notifications.dismiss}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'reminders' && (
            <div className="space-y-4">
              {/* Quick Presets */}
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  {t.notifications.quickPresets}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => applyPreset(t.notifications.presetFajr, '05:30', 'worship')}
                    className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#16A37A] hover:text-[#16A37A]"
                  >
                    + {t.notifications.presetFajr} (05:30)
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => applyPreset(t.notifications.presetWater, '11:00', 'health')}
                    className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#16A37A] hover:text-[#16A37A]"
                  >
                    + {t.notifications.presetWater} (11:00)
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => applyPreset(t.notifications.presetQuran, '16:30', 'worship')}
                    className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#16A37A] hover:text-[#16A37A]"
                  >
                    + {t.notifications.presetQuran} (16:30)
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => applyPreset(t.notifications.presetExpenses, '20:30', 'finance')}
                    className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#16A37A] hover:text-[#16A37A]"
                  >
                    + {t.notifications.presetExpenses} (20:30)
                  </button>
                </div>
              </div>

              {/* Add Reminder Form */}
              <form
                onSubmit={handleAddReminder}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FA] dark:bg-[#101827] p-3.5 space-y-2.5"
              >
                <div className="text-xs font-semibold text-[#101827] dark:text-white">
                  {t.notifications.addReminder}
                </div>
                <input
                  required
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder={t.notifications.reminderTitle}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.notifications.reminderTime}
                    </label>
                    <input
                      type="time"
                      required
                      value={remTime}
                      onChange={(e) => setRemTime(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {t.notifications.reminderCategory}
                    </label>
                    <select
                      value={remCategory}
                      onChange={(e) => setRemCategory(e.target.value as NotificationCategory)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-2.5 text-sm"
                    >
                      <option value="worship">{t.nav.worship}</option>
                      <option value="finance">{t.nav.finance}</option>
                      <option value="life">{t.nav.life}</option>
                      <option value="health">{t.nav.health}</option>
                      <option value="custom">{t.notifications.catCustom}</option>
                    </select>
                  </div>
                </div>
                <input
                  value={remMessage}
                  onChange={(e) => setRemMessage(e.target.value)}
                  placeholder={t.notifications.reminderMessage}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-xs"
                />
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] p-0.5">
                    {(['daily', 'once'] as const).map((rep) => (
                      <button
                        key={rep}
                        type="button"
                        onClick={() => setRemRepeat(rep)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                          remRepeat === rep
                            ? 'bg-[#16A37A] text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {rep === 'daily' ? t.notifications.repeatDaily : t.notifications.repeatOnce}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-3.5 text-xs font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.common.save}</span>
                  </button>
                </div>
              </form>

              {/* Saved Reminders List */}
              {reminders.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                  {t.notifications.noReminders}
                </p>
              ) : (
                <div className="space-y-2">
                  {reminders.map((rem) => (
                    <div
                      key={rem._id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryBadge category={rem.category} />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#101827] dark:text-white truncate">
                            {rem.title}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {rem.time} ·{' '}
                            {rem.repeat === 'daily'
                              ? t.notifications.repeatDaily
                              : rem.date || t.notifications.repeatOnce}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleReminder(rem._id, !rem.enabled)}
                          className={`relative h-6 w-11 rounded-full transition-colors ${
                            rem.enabled ? 'bg-[#16A37A]' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                          aria-label={rem.title}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                              rem.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteReminder(rem._id)}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                          aria-label={t.common.delete}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-4">
              {/* Master Switch */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FA] dark:bg-[#101827] p-4">
                <div>
                  <div className="text-sm font-semibold text-[#101827] dark:text-white">
                    {t.notifications.enableAll}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {t.notifications.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updatePreferences({ enabled: !preferences.enabled })}
                  className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                    preferences.enabled ? 'bg-[#16A37A]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      preferences.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Browser Push Alerts */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FA] dark:bg-[#101827] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#101827] dark:text-white">
                      {t.notifications.browserPush}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t.notifications.browserSupportedHint}
                    </div>
                  </div>
                  {browserPermission === 'granted' ? (
                    <button
                      type="button"
                      onClick={() =>
                        updatePreferences({ browserPushEnabled: !preferences.browserPushEnabled })
                      }
                      className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                        preferences.browserPushEnabled
                          ? 'bg-[#16A37A]'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                          preferences.browserPushEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  ) : browserPermission === 'default' ? (
                    <button
                      type="button"
                      onClick={requestBrowserPermission}
                      className="min-h-[36px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-3 text-xs font-semibold text-white shrink-0"
                    >
                      {t.notifications.enableBrowserBtn}
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-amber-500 shrink-0">
                      {browserPermission === 'denied'
                        ? t.notifications.browserDenied
                        : t.notifications.browserUnsupported}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={sendTestNotification}
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] text-xs font-semibold text-[#101827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.notifications.testNotification}
                </button>
              </div>

              {/* Categories */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FA] dark:bg-[#101827] p-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.notifications.categoriesLabel}
                </div>
                {(
                  [
                    { key: 'worship', label: t.notifications.catWorship },
                    { key: 'life', label: t.notifications.catLife },
                    { key: 'finance', label: t.notifications.catFinance },
                    { key: 'health', label: t.notifications.catHealth },
                  ] as const
                ).map((cat) => (
                  <div key={cat.key} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-[#101827] dark:text-slate-200">{cat.label}</span>
                    <button
                      type="button"
                      onClick={() => updatePreferences({ [cat.key]: !preferences[cat.key] })}
                      className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                        preferences[cat.key] ? 'bg-[#16A37A]' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                          preferences[cat.key] ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              {/* Hydration Alert Interval */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#F5F7FA] dark:bg-[#101827] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#101827] dark:text-white">
                  {t.notifications.waterIntervalLabel}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[0, 1, 2, 3, 4].map((hrs) => {
                    const active = (preferences.waterIntervalHours ?? 2) === hrs;
                    return (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => updatePreferences({ waterIntervalHours: hrs })}
                        className={`min-h-[34px] rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {hrs === 0
                          ? t.notifications.waterIntervalOff
                          : `${hrs}${t.notifications.waterHoursSuffix}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
