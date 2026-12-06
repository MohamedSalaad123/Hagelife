import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import {
  playAdhanSound,
  registerAudioGestureUnlock,
  stopAdhanSound,
  unlockAdhanAudio,
} from '../lib/adhanAudio.ts';
import { getTodayMogadishu } from '../lib/format.ts';
import {
  getDailyPrayerSchedule,
  PRAYER_META,
  resolvePrayerLocation,
} from '../lib/prayerTimes.ts';
import { useApp } from './AppContext.tsx';
import type {
  AppNotificationItem,
  NotificationCategory,
  NotificationPreferences,
  NotificationsResponse,
  PrayerKey,
  ReminderItem,
} from '../types/index.ts';

export interface LiveToast {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  actionPath?: string;
}

export interface ActiveAdhanAlert {
  prayerKey: PrayerKey;
  time: string;
  city: string;
  date: string;
}

interface NotificationContextValue {
  notifications: AppNotificationItem[];
  unreadCount: number;
  reminders: ReminderItem[];
  preferences: NotificationPreferences;
  loading: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  activeToast: LiveToast | null;
  clearToast: () => void;
  activeAdhan: ActiveAdhanAlert | null;
  isAdhanPlaying: boolean;
  dismissAdhan: () => void;
  stopAdhanNow: () => void;
  playTestAdhan: (prayerKey?: PrayerKey) => Promise<void>;
  markAdhanPrayed: () => Promise<void>;
  browserPermission: NotificationPermission | 'unsupported';
  refreshNotifications: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  dismissNotification: (id: string) => Promise<void>;
  updatePreferences: (partial: Partial<NotificationPreferences>) => Promise<void>;
  createReminder: (payload: {
    title: string;
    message?: string;
    category: NotificationCategory;
    time: string;
    repeat: 'daily' | 'once';
    date?: string;
  }) => Promise<void>;
  toggleReminder: (id: string, enabled: boolean) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;
  requestBrowserPermission: () => Promise<boolean>;
  sendTestNotification: () => Promise<void>;
}

const DEFAULT_PREFS: NotificationPreferences = {
  enabled: true,
  browserPushEnabled: false,
  worship: true,
  finance: true,
  life: true,
  health: true,
  waterIntervalHours: 2,
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

function getBrowserPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

function getCurrentTimeInZone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Africa/Mogadishu',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  }
}

async function dispatchBrowserAlert(title: string, body: string, tag = 'hagelife-reminder') {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
        });
        return;
      }
    }
    new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
  } catch {
    // Ignore restricted iframe notification errors safely
  }
}

function getNotifiedSet(storageKey: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedSet(storageKey: string, set: Set<string>) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-120)));
  } catch {
    // ignore
  }
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, settings, language, t, isLocked } = useApp();
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeToast, setActiveToast] = useState<LiveToast | null>(null);
  const [activeAdhan, setActiveAdhan] = useState<ActiveAdhanAlert | null>(null);
  const [isAdhanPlaying, setIsAdhanPlaying] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(
    getBrowserPermissionState
  );

  const triggeredSessionRef = useRef<Set<string>>(new Set());
  const triggeredAdhanRef = useRef<Set<string>>(new Set());
  const pendingUnlockToastRef = useRef<LiveToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const isLockedRef = useRef(isLocked);
  isLockedRef.current = isLocked;

  useEffect(() => {
    registerAudioGestureUnlock();
  }, []);

  const showToast = useCallback((toast: LiveToast) => {
    if (isLockedRef.current) {
      pendingUnlockToastRef.current = toast;
      return;
    }
    setActiveToast(toast);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast(null);
    }, 6500);
  }, []);

  const clearToast = useCallback(() => {
    setActiveToast(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setReminders([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<NotificationsResponse>('/api/notifications');
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      setReminders(res.reminders);
      setPreferences(res.preferences);

      // Fire live alerts for newly surfaced high/medium smart status items & hydration interval
      if (res.preferences.enabled) {
        const isSo = language === 'so';
        const seenKey = `hagelife_seen_alerts_${user._id}_${res.today}`;
        const seen = getNotifiedSet(seenKey);
        const allowBrowserPush =
          res.preferences.browserPushEnabled && getBrowserPermissionState() === 'granted';

        let updatedSeen = false;
        const urgentUnread = res.notifications.find(
          (n) =>
            !n.isRead &&
            n.source === 'smart' &&
            (n.priority === 'high' || n.priority === 'medium') &&
            !seen.has(n.id)
        );

        if (urgentUnread) {
          seen.add(urgentUnread.id);
          updatedSeen = true;
          const title = isSo ? urgentUnread.titleSo : urgentUnread.titleEn;
          const message = isSo ? urgentUnread.messageSo : urgentUnread.messageEn;
          showToast({
            id: urgentUnread.id,
            title,
            message,
            category: urgentUnread.category,
            actionPath: urgentUnread.actionPath,
          });
          if (allowBrowserPush) {
            dispatchBrowserAlert(title, message, `hagelife-${urgentUnread.category}`).catch(() => {});
          }
        }

        // Periodic Hydration reminder based on waterIntervalHours
        const intervalHours = res.preferences.waterIntervalHours ?? 0;
        if (res.preferences.health && intervalHours > 0) {
          const waterAlert = res.notifications.find(
            (n) => n.id === `${res.today}:health:water` && !n.isRead
          );
          if (waterAlert) {
            const waterStampKey = `hagelife_last_water_alert_${user._id}`;
            let lastWaterMs = 0;
            try {
              lastWaterMs = Number(localStorage.getItem(waterStampKey) || '0');
            } catch {
              lastWaterMs = 0;
            }
            const intervalMs = intervalHours * 3600 * 1000;
            if (!lastWaterMs || Date.now() - lastWaterMs >= intervalMs) {
              try {
                localStorage.setItem(waterStampKey, String(Date.now()));
              } catch {
                // ignore
              }
              if (!urgentUnread) {
                const title = isSo ? waterAlert.titleSo : waterAlert.titleEn;
                const message = isSo ? waterAlert.messageSo : waterAlert.messageEn;
                showToast({
                  id: `${waterAlert.id}:${Date.now()}`,
                  title,
                  message,
                  category: 'health',
                  actionPath: '/health',
                });
                if (allowBrowserPush) {
                  dispatchBrowserAlert(title, message, 'hagelife-water').catch(() => {});
                }
              }
            }
          }
        }

        if (updatedSeen) {
          saveNotifiedSet(seenKey, seen);
        }
      }
    } catch {
      // Keep previous list on transient network failure
    } finally {
      setLoading(false);
    }
  }, [user, language, showToast]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  // Flush any queued status alert toast as soon as user unlocks the app; close drawer when locked
  useEffect(() => {
    if (isLocked) {
      setDrawerOpen(false);
      return;
    }
    if (user) {
      setBrowserPermission(getBrowserPermissionState());
      if (pendingUnlockToastRef.current) {
        const queued = pendingUnlockToastRef.current;
        pendingUnlockToastRef.current = null;
        showToast(queued);
      }
      refreshNotifications();
    }
  }, [isLocked, user, showToast, refreshNotifications]);

  // Keep notifications updated continuously: 30s interval + focus + online + visibility + data mutations
  useEffect(() => {
    if (!user) return;
    let mutationTimer: number | null = null;

    const handleDataChanged = () => {
      if (mutationTimer) window.clearTimeout(mutationTimer);
      mutationTimer = window.setTimeout(() => {
        refreshNotifications();
      }, 350);
    };

    const handleWakeUp = () => {
      setBrowserPermission(getBrowserPermissionState());
      refreshNotifications();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleWakeUp();
      }
    };

    const intervalId = window.setInterval(() => {
      refreshNotifications();
    }, 30000);

    window.addEventListener('hagelife:data-changed', handleDataChanged);
    window.addEventListener('focus', handleWakeUp);
    window.addEventListener('online', handleWakeUp);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      if (mutationTimer) window.clearTimeout(mutationTimer);
      window.removeEventListener('hagelife:data-changed', handleDataChanged);
      window.removeEventListener('focus', handleWakeUp);
      window.removeEventListener('online', handleWakeUp);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, refreshNotifications]);

  // Live scheduled reminder checker (every 15s, works in background & catches up missed reminders from today)
  useEffect(() => {
    if (!user || !preferences.enabled) return;

    const checkReminders = async () => {
      const tz = settings.timezone || 'Africa/Mogadishu';
      const today = getTodayMogadishu(tz);
      const currentHHMM = getCurrentTimeInZone(tz);
      const allowBrowserPush =
        preferences.browserPushEnabled && getBrowserPermissionState() === 'granted';

      for (const rem of reminders) {
        if (!rem.enabled) continue;
        if (rem.repeat === 'once' && rem.date && rem.date !== today) continue;
        if (rem.lastTriggeredDate === today) continue;

        const sessionKey = `${today}:${rem._id}`;
        if (triggeredSessionRef.current.has(sessionKey)) continue;

        // Trigger as soon as scheduled time is reached or passed today (handles background timer throttling & app reopen)
        if (rem.time <= currentHHMM) {
          triggeredSessionRef.current.add(sessionKey);
          const body = rem.message || `${t.appName} · ${rem.time}`;
          showToast({
            id: sessionKey,
            title: rem.title,
            message: body,
            category: rem.category,
            actionPath:
              rem.category === 'worship'
                ? '/worship'
                : rem.category === 'finance'
                  ? '/finance'
                  : rem.category === 'life'
                    ? '/life'
                    : rem.category === 'health'
                      ? '/health'
                      : '/',
          });
          if (allowBrowserPush) {
            await dispatchBrowserAlert(rem.title, body, `hagelife-rem-${rem._id}`);
          }
          apiRequest(`/api/notifications/reminders/${rem._id}`, {
            method: 'PUT',
            body: JSON.stringify({ lastTriggeredDate: today }),
          })
            .then(() => refreshNotifications())
            .catch(() => {});
        }
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 15000);
    return () => window.clearInterval(timer);
  }, [user, reminders, preferences.enabled, preferences.browserPushEnabled, settings.timezone, t.appName, showToast, refreshNotifications]);

  // Automatic Adhan (Aadaan) scheduler at each daily prayer time
  useEffect(() => {
    if (!user || !preferences.enabled || settings.adhanPrefs?.enabled === false) return;

    const checkAdhan = async () => {
      const tz = settings.timezone || 'Africa/Mogadishu';
      const today = getTodayMogadishu(tz);
      const location = resolvePrayerLocation(settings);
      const nowMs = Date.now();
      const schedule = getDailyPrayerSchedule(today, location, tz, nowMs);
      const adhanCfg = settings.adhanPrefs || {
        enabled: true,
        soundEnabled: true,
        tone: 'hijaz' as const,
        volume: 0.85,
        fajr: true,
        dhuhr: true,
        asr: true,
        maghrib: true,
        isha: true,
      };
      const allowBrowserPush =
        preferences.browserPushEnabled && getBrowserPermissionState() === 'granted';

      const keys: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
      for (const prayerKey of keys) {
        if (adhanCfg[prayerKey] === false) continue;

        const prayerTimeMs = schedule.dates[prayerKey].getTime();
        const elapsedMs = nowMs - prayerTimeMs;
        // Fire when exact prayer time arrives (within a 5-minute catch-up window for background timers)
        if (elapsedMs < 0 || elapsedMs > 5 * 60 * 1000) continue;

        const guardKey = `hagelife_adhan_fired_${user._id}_${today}_${prayerKey}`;
        if (triggeredAdhanRef.current.has(guardKey)) continue;
        try {
          if (localStorage.getItem(guardKey) === '1') {
            triggeredAdhanRef.current.add(guardKey);
            continue;
          }
          localStorage.setItem(guardKey, '1');
        } catch {
          // ignore
        }
        triggeredAdhanRef.current.add(guardKey);

        const meta = PRAYER_META[prayerKey];
        const prayerName = language === 'so' ? meta.so : meta.en;
        const prayerTimeStr = schedule.times[prayerKey];

        setActiveAdhan({
          prayerKey,
          time: prayerTimeStr,
          city: schedule.location.city,
          date: today,
        });

        if (adhanCfg.soundEnabled !== false) {
          const played = await playAdhanSound({
            tone: adhanCfg.tone || 'hijaz',
            volume: adhanCfg.volume ?? 0.85,
            onEnded: () => setIsAdhanPlaying(false),
          });
          setIsAdhanPlaying(played);
        }

        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([220, 100, 220, 100, 260]);
        }

        if (allowBrowserPush) {
          const pushTitle =
            language === 'so'
              ? `🕌 Aadaan · Salaadda ${prayerName} (${prayerTimeStr})`
              : `🕌 Adhan · ${prayerName} Prayer (${prayerTimeStr})`;
          const pushBody =
            language === 'so'
              ? `Allahu Akbar — Xilligii salaadda ${prayerName} (${schedule.location.city}) waa soo galay.`
              : `Hayya 'ala-s-Salah — Time for ${prayerName} prayer in ${schedule.location.city}.`;
          await dispatchBrowserAlert(pushTitle, pushBody, `hagelife-adhan-${prayerKey}`);
        }

        refreshNotifications();
      }
    };

    checkAdhan();
    const timer = window.setInterval(checkAdhan, 5000);
    return () => window.clearInterval(timer);
  }, [user, preferences.enabled, preferences.browserPushEnabled, settings, language, refreshNotifications]);

  const stopAdhanNow = useCallback(() => {
    stopAdhanSound();
    setIsAdhanPlaying(false);
  }, []);

  const dismissAdhan = useCallback(() => {
    stopAdhanSound();
    setIsAdhanPlaying(false);
    setActiveAdhan(null);
  }, []);

  const playTestAdhan = useCallback(
    async (prayerKey: PrayerKey = 'dhuhr') => {
      await unlockAdhanAudio();
      const tz = settings.timezone || 'Africa/Mogadishu';
      const today = getTodayMogadishu(tz);
      const location = resolvePrayerLocation(settings);
      const schedule = getDailyPrayerSchedule(today, location, tz);
      const adhanCfg = settings.adhanPrefs;

      setActiveAdhan({
        prayerKey,
        time: schedule.times[prayerKey],
        city: schedule.location.city,
        date: today,
      });

      const played = await playAdhanSound({
        tone: adhanCfg?.tone || 'hijaz',
        volume: adhanCfg?.volume ?? 0.85,
        onEnded: () => setIsAdhanPlaying(false),
      });
      setIsAdhanPlaying(played);
    },
    [settings]
  );

  const markAdhanPrayed = useCallback(async () => {
    if (!activeAdhan) return;
    await apiRequest('/api/prayers/toggle', {
      method: 'PUT',
      body: JSON.stringify({
        prayer: activeAdhan.prayerKey,
        date: activeAdhan.date,
        completed: true,
      }),
    });
    dismissAdhan();
    await refreshNotifications();
  }, [activeAdhan, dismissAdhan, refreshNotifications]);

  const markRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    await apiRequest('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
  };

  const markAllRead = async () => {
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await apiRequest('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: unreadIds }),
    });
  };

  const dismissNotification = async (id: string) => {
    const target = notifications.find((n) => n.id === id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (target && !target.isRead) {
      setUnreadCount((prev) => Math.max(0, prev - 1));
    }
    await apiRequest('/api/notifications/dismiss', {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
  };

  const updatePreferences = async (partial: Partial<NotificationPreferences>) => {
    const optimistic = { ...preferences, ...partial };
    setPreferences(optimistic);
    const res = await apiRequest<{ preferences: NotificationPreferences }>('/api/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(partial),
    });
    setPreferences(res.preferences);
    await refreshNotifications();
  };

  const createReminder = async (payload: {
    title: string;
    message?: string;
    category: NotificationCategory;
    time: string;
    repeat: 'daily' | 'once';
    date?: string;
  }) => {
    await apiRequest('/api/notifications/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await refreshNotifications();
  };

  const toggleReminder = async (id: string, enabled: boolean) => {
    setReminders((prev) => prev.map((r) => (r._id === id ? { ...r, enabled } : r)));
    await apiRequest(`/api/notifications/reminders/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    });
    await refreshNotifications();
  };

  const deleteReminder = async (id: string) => {
    setReminders((prev) => prev.filter((r) => r._id !== id));
    await apiRequest(`/api/notifications/reminders/${id}`, {
      method: 'DELETE',
    });
    await refreshNotifications();
  };

  const requestBrowserPermission = async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermission('unsupported');
      return false;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserPermission(perm);
      if (perm === 'granted') {
        await updatePreferences({ browserPushEnabled: true });
        return true;
      }
      await updatePreferences({ browserPushEnabled: false });
      return false;
    } catch {
      return false;
    }
  };

  const sendTestNotification = async () => {
    const title = t.notifications.testTitle;
    const message = t.notifications.testBody;
    showToast({
      id: `test-${Date.now()}`,
      title,
      message,
      category: 'custom',
    });
    if (browserPermission === 'granted') {
      await dispatchBrowserAlert(title, message);
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        reminders,
        preferences,
        loading,
        drawerOpen,
        setDrawerOpen,
        activeToast,
        clearToast,
        activeAdhan,
        isAdhanPlaying,
        dismissAdhan,
        stopAdhanNow,
        playTestAdhan,
        markAdhanPrayed,
        browserPermission,
        refreshNotifications,
        markRead,
        markAllRead,
        dismissNotification,
        updatePreferences,
        createReminder,
        toggleReminder,
        deleteReminder,
        requestBrowserPermission,
        sendTestNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
