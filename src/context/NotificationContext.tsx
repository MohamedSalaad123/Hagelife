import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api.ts';
import { getTodayMogadishu } from '../lib/format.ts';
import { useApp } from './AppContext.tsx';
import type {
  AppNotificationItem,
  NotificationCategory,
  NotificationPreferences,
  NotificationsResponse,
  ReminderItem,
} from '../types/index.ts';

export interface LiveToast {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  actionPath?: string;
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

async function dispatchBrowserAlert(title: string, body: string) {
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
          tag: 'hagelife-reminder',
        });
        return;
      }
    }
    new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
  } catch {
    // Ignore restricted iframe notification errors safely
  }
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, settings, t } = useApp();
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeToast, setActiveToast] = useState<LiveToast | null>(null);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | 'unsupported'>(
    getBrowserPermissionState
  );

  const triggeredSessionRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((toast: LiveToast) => {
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
    } catch {
      // Keep previous list on transient network failure
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  // Background refresh every 60s when logged in
  useEffect(() => {
    if (!user) return;
    const id = window.setInterval(() => {
      refreshNotifications();
    }, 60000);
    return () => window.clearInterval(id);
  }, [user, refreshNotifications]);

  // Live scheduled reminder checker (every 20s)
  useEffect(() => {
    if (!user || !preferences.enabled) return;

    const checkReminders = async () => {
      const tz = settings.timezone || 'Africa/Mogadishu';
      const today = getTodayMogadishu(tz);
      const currentHHMM = getCurrentTimeInZone(tz);

      for (const rem of reminders) {
        if (!rem.enabled) continue;
        if (rem.repeat === 'once' && rem.date && rem.date !== today) continue;
        if (rem.lastTriggeredDate === today) continue;

        const sessionKey = `${today}:${rem._id}`;
        if (triggeredSessionRef.current.has(sessionKey)) continue;

        // Trigger if current time matches or passed the scheduled HH:mm within the last 10 minutes
        if (rem.time === currentHHMM) {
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
          if (preferences.browserPushEnabled) {
            await dispatchBrowserAlert(rem.title, body);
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
    const timer = window.setInterval(checkReminders, 20000);
    return () => window.clearInterval(timer);
  }, [user, reminders, preferences.enabled, preferences.browserPushEnabled, settings.timezone, t.appName, showToast, refreshNotifications]);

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
