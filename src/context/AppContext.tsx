import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api.ts';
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
  theme: ThemeMode;
  language: LanguageCode;
  t: ReturnType<typeof getTranslations>;
  setThemeLocal: (theme: ThemeMode) => void;
  setLanguageLocal: (lang: LanguageCode) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateSettings: (partial: Partial<UserSettings>) => Promise<UserSettings>;
}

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
  const [settings, setSettings] = useState<UserSettings>(() => {
    const savedTheme = (localStorage.getItem('mylife_theme') as ThemeMode) || 'dark';
    const savedLang = (localStorage.getItem('mylife_lang') as LanguageCode) || 'en';
    return { ...DEFAULT_SETTINGS, theme: savedTheme, language: savedLang };
  });
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    applyThemeClass(settings.theme);
  }, [settings.theme]);

  const loadUserSettings = useCallback(async () => {
    const res = await apiRequest<{ settings: UserSettings }>('/api/settings');
    if (res.settings) {
      setSettings(res.settings);
      localStorage.setItem('mylife_theme', res.settings.theme);
      localStorage.setItem('mylife_lang', res.settings.language);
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
      }
    } finally {
      setLoadingAuth(false);
    }
  }, [loadUserSettings]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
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
    setUser(res.user);
    setHasUser(true);
    await loadUserSettings();
  };

  const logout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    setAuthToken(null);
    setUser(null);
  };

  const updateSettings = async (partial: Partial<UserSettings>) => {
    const res = await apiRequest<{ settings: UserSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(partial),
    });
    setSettings(res.settings);
    localStorage.setItem('mylife_theme', res.settings.theme);
    localStorage.setItem('mylife_lang', res.settings.language);
    return res.settings;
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
        theme: settings.theme,
        language: settings.language,
        t,
        setThemeLocal,
        setLanguageLocal,
        login,
        register,
        logout,
        refreshSession,
        updateSettings,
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
