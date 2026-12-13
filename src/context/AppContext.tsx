import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { authenticatePlatformBiometric, enrollPlatformBiometric } from '../lib/biometric.ts';
import { getBrowserTimezone } from '../lib/format.ts';
import { getTranslations } from '../lib/i18n.ts';
import type { CurrencyCode, LanguageCode, ThemeMode, UserProfile, UserSettings } from '../types/index.ts';

interface RegisterPayload {
  name: string;
  username?: string;
  email: string;
  password: string;
  country?: string;
  phone?: string;
  otpCode?: string;
  timezone?: string;
  preferredCurrency?: CurrencyCode;
  language?: LanguageCode;
}

interface AppContextValue {
  user: UserProfile | null;
  hasUser: boolean;
  dbMode: 'mongodb' | 'local';
  settings: UserSettings;
  loadingAuth: boolean;
  isLocked: boolean;
  theme: ThemeMode;
  language: LanguageCode;
  t: ReturnType<typeof getTranslations>;
  setThemeLocal: (theme: ThemeMode) => void;
  setLanguageLocal: (lang: LanguageCode) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  lockApp: () => void;
  unlockApp: (credential: string) => Promise<void>;
  unlockAppWithBiometric: () => Promise<void>;
  enrollBiometric: () => Promise<void>;
  removeBiometric: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateSettings: (partial: Partial<UserSettings>) => Promise<UserSettings>;
  beginFilePicker: () => void;
  endFilePicker: () => void;
}

const LOCK_STORAGE_KEY = 'hagelife_app_locked';
const PICKER_ACTIVE_STORAGE_KEY = 'hagelife_file_picker_until';

const DEFAULT_SETTINGS: UserSettings = {
  _id: '',
  userId: '',
  language: 'en',
  theme: 'dark',
  timezone: getBrowserTimezone(),
  preferredCurrency: 'USD',
  exchangeRateSosPerUsd: 27000,
  dailyTasbihTarget: 100,
  dailyQuranGoalPages: 4,
  dailyWaterGoalMl: 2500,
  targetWeightKg: 72,
  heightCm: 175,
  vibrationEnabled: true,
  customDhikrs: [],
  adhanPrefs: {
    enabled: true,
    soundEnabled: true,
    tone: 'hijaz',
    volume: 0.85,
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  },
  autoLockOnLeave: true,
  autoLockMode: 'lock',
  biometricUnlockEnabled: false,
};

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeClass(theme: ThemeMode) {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#101827' : '#F5F7FA');
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [hasUser, setHasUser] = useState(false);
  const [dbMode, setDbMode] = useState<'mongodb' | 'local'>('local');
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCK_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [settings, setSettings] = useState<UserSettings>(() => {
    const savedTheme = (localStorage.getItem('mylife_theme') as ThemeMode) || 'dark';
    const savedLang = (localStorage.getItem('mylife_lang') as LanguageCode) || 'en';
    return { ...DEFAULT_SETTINGS, theme: savedTheme, language: savedLang };
  });
  const [loadingAuth, setLoadingAuth] = useState(true);
  const filePickerActiveUntilRef = useRef<number>(0);
  const pickerGraceTimerRef = useRef<number | null>(null);

  const getPickerActiveUntil = useCallback((): number => {
    let stored = 0;
    try {
      const raw = sessionStorage.getItem(PICKER_ACTIVE_STORAGE_KEY);
      if (raw) stored = Number(raw) || 0;
    } catch {
      // ignore
    }
    const maxTs = Math.max(filePickerActiveUntilRef.current, stored);
    filePickerActiveUntilRef.current = maxTs;
    return maxTs;
  }, []);

  const setPickerActiveUntil = useCallback((untilMs: number) => {
    filePickerActiveUntilRef.current = untilMs;
    try {
      if (untilMs > 0) {
        sessionStorage.setItem(PICKER_ACTIVE_STORAGE_KEY, String(untilMs));
      } else {
        sessionStorage.removeItem(PICKER_ACTIVE_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const clearPickerGraceTimer = useCallback(() => {
    if (pickerGraceTimerRef.current !== null) {
      window.clearTimeout(pickerGraceTimerRef.current);
      pickerGraceTimerRef.current = null;
    }
  }, []);

  const beginFilePicker = useCallback(() => {
    clearPickerGraceTimer();
    setPickerActiveUntil(Date.now() + 10 * 60 * 1000);
  }, [clearPickerGraceTimer, setPickerActiveUntil]);

  const endFilePicker = useCallback(
    (delayMs = 4000) => {
      clearPickerGraceTimer();
      const activeUntil = getPickerActiveUntil();
      if (activeUntil <= Date.now()) {
        setPickerActiveUntil(0);
        return;
      }
      pickerGraceTimerRef.current = window.setTimeout(() => {
        setPickerActiveUntil(0);
        pickerGraceTimerRef.current = null;
      }, delayMs);
    },
    [clearPickerGraceTimer, getPickerActiveUntil, setPickerActiveUntil]
  );

  const finishFilePicker = useCallback(() => {
    endFilePicker(4000);
  }, [endFilePicker]);

  useEffect(() => {
    const onDocumentClickCapture = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target instanceof HTMLInputElement && target.type === 'file') {
        beginFilePicker();
      }
    };

    const onDocumentFileFinish = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target instanceof HTMLInputElement && target.type === 'file') {
        endFilePicker(4000);
      }
    };

    const onWindowReturn = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() < getPickerActiveUntil()) {
        // Mobile browsers often fire focus/visible before input.onchange (or while resolving cloud files).
        // Keep an 8s grace window while visible; if the tab hides again for a sub-picker, cancel this timer.
        endFilePicker(8000);
      }
    };

    const onVisibilityChangeForPicker = () => {
      if (document.visibilityState === 'hidden') {
        if (Date.now() < getPickerActiveUntil()) {
          // User switched into or between native picker activities — pause countdown until visible again.
          clearPickerGraceTimer();
        }
      } else if (document.visibilityState === 'visible') {
        onWindowReturn();
      }
    };

    document.addEventListener('click', onDocumentClickCapture, true);
    document.addEventListener('change', onDocumentFileFinish, true);
    document.addEventListener('cancel', onDocumentFileFinish, true);
    window.addEventListener('focus', onWindowReturn);
    document.addEventListener('visibilitychange', onVisibilityChangeForPicker);

    return () => {
      document.removeEventListener('click', onDocumentClickCapture, true);
      document.removeEventListener('change', onDocumentFileFinish, true);
      document.removeEventListener('cancel', onDocumentFileFinish, true);
      window.removeEventListener('focus', onWindowReturn);
      document.removeEventListener('visibilitychange', onVisibilityChangeForPicker);
      clearPickerGraceTimer();
    };
  }, [beginFilePicker, endFilePicker, clearPickerGraceTimer, getPickerActiveUntil]);

  useEffect(() => {
    applyThemeClass(settings.theme);
  }, [settings.theme]);

  const loadUserSettings = useCallback(async () => {
    const res = await apiRequest<{ settings: UserSettings }>('/api/settings');
    if (res.settings) {
      const merged: UserSettings = {
        ...DEFAULT_SETTINGS,
        ...res.settings,
      };
      setSettings(merged);
      localStorage.setItem('mylife_theme', merged.theme);
      localStorage.setItem('mylife_lang', merged.language);
      if (merged.autoLockOnLeave === false) {
        try {
          localStorage.removeItem(LOCK_STORAGE_KEY);
        } catch {
          // ignore
        }
        setIsLocked(false);
      }
    }
  }, []);

  const refreshSession = useCallback(async () => {
    setLoadingAuth(true);
    try {
      const status = await apiRequest<{ hasUser: boolean; dbMode: 'mongodb' | 'local' }>('/api/auth/status');
      setHasUser(status.hasUser);
      setDbMode(status.dbMode);

      try {
        const me = await apiRequest<{ user: UserProfile }>('/api/auth/me');
        setUser(me.user);
        await loadUserSettings();
      } catch {
        setUser(null);
        setIsLocked(false);
        try {
          localStorage.removeItem(LOCK_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
    } finally {
      setLoadingAuth(false);
    }
  }, [loadUserSettings]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const lockApp = useCallback(() => {
    if (!user) return;
    clearPickerGraceTimer();
    setPickerActiveUntil(0);
    try {
      localStorage.setItem(LOCK_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setIsLocked(true);
  }, [user, clearPickerGraceTimer, setPickerActiveUntil]);

  const unlockApp = async (credential: string) => {
    const res = await apiRequest<{ ok: boolean; user: UserProfile }>('/api/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    setUser(res.user);
    try {
      localStorage.removeItem(LOCK_STORAGE_KEY);
    } catch {
      // ignore
    }
    setIsLocked(false);
  };

  const unlockAppWithBiometric = async () => {
    const res = await authenticatePlatformBiometric(settings.language);
    setUser(res.user);
    try {
      localStorage.removeItem(LOCK_STORAGE_KEY);
    } catch {
      // ignore
    }
    setIsLocked(false);
  };

  const enrollBiometric = async () => {
    const res = await enrollPlatformBiometric(settings.language);
    setUser(res.user);
    if (res.settings) {
      setSettings({ ...DEFAULT_SETTINGS, ...res.settings });
    } else {
      setSettings((prev) => ({ ...prev, biometricUnlockEnabled: true }));
    }
  };

  const removeBiometric = async () => {
    const res = await apiRequest<{ ok: boolean; user: UserProfile }>('/api/auth/biometric', {
      method: 'DELETE',
    });
    setUser(res.user);
    setSettings((prev) => ({ ...prev, biometricUnlockEnabled: false }));
  };

  // Auto-lock or sign out immediately whenever the user leaves, minimizes, or closes the app
  useEffect(() => {
    if (!user || settings.autoLockOnLeave === false) return;

    const handleLeave = () => {
      if (Date.now() < getPickerActiveUntil()) {
        return;
      }

      if (settings.autoLockMode === 'logout') {
        try {
          localStorage.removeItem(LOCK_STORAGE_KEY);
        } catch {
          // ignore
        }
        setAuthToken(null);
        setUser(null);
        setIsLocked(false);
        fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }).catch(() => {});
        return;
      }

      try {
        localStorage.setItem(LOCK_STORAGE_KEY, '1');
      } catch {
        // ignore
      }
      setIsLocked(true);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleLeave();
      }
    };

    const onPageHide = () => {
      handleLeave();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [user, settings.autoLockOnLeave, settings.autoLockMode, getPickerActiveUntil]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    try {
      localStorage.removeItem(LOCK_STORAGE_KEY);
    } catch {
      // ignore
    }
    setIsLocked(false);
    setUser(res.user);
    setHasUser(true);
    await loadUserSettings();
  };

  const register = async (payload: RegisterPayload) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(res.token);
    try {
      localStorage.removeItem(LOCK_STORAGE_KEY);
    } catch {
      // ignore
    }
    setIsLocked(false);
    setUser(res.user);
    setHasUser(true);
    await loadUserSettings();
  };

  const logout = async () => {
    clearPickerGraceTimer();
    setPickerActiveUntil(0);
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setAuthToken(null);
    try {
      localStorage.removeItem(LOCK_STORAGE_KEY);
    } catch {
      // ignore
    }
    setIsLocked(false);
    setUser(null);
  };

  const updateSettings = async (partial: Partial<UserSettings>) => {
    const res = await apiRequest<{ settings: UserSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(partial),
    });
    const merged: UserSettings = { ...DEFAULT_SETTINGS, ...res.settings };
    setSettings(merged);
    localStorage.setItem('mylife_theme', merged.theme);
    localStorage.setItem('mylife_lang', merged.language);
    if (merged.autoLockOnLeave === false) {
      try {
        localStorage.removeItem(LOCK_STORAGE_KEY);
      } catch {
        // ignore
      }
      setIsLocked(false);
    }
    return merged;
  };

  const setThemeLocal = (theme: ThemeMode) => {
    localStorage.setItem('mylife_theme', theme);
    setSettings((prev) => ({ ...prev, theme }));
    if (user) {
      updateSettings({ theme }).catch(() => {});
    }
  };

  const setLanguageLocal = (language: LanguageCode) => {
    localStorage.setItem('mylife_lang', language);
    setSettings((prev) => ({ ...prev, language }));
    if (user) {
      updateSettings({ language }).catch(() => {});
    }
  };

  const t = getTranslations(settings.language);

  return (
    <AppContext.Provider
      value={{
        user,
        hasUser,
        dbMode,
        settings,
        loadingAuth,
        isLocked,
        theme: settings.theme,
        language: settings.language,
        t,
        setThemeLocal,
        setLanguageLocal,
        login,
        register,
        logout,
        lockApp,
        unlockApp,
        unlockAppWithBiometric,
        enrollBiometric,
        removeBiometric,
        refreshSession,
        updateSettings,
        beginFilePicker,
        endFilePicker: finishFilePicker,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
