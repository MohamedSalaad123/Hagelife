import React, { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  MoonStar,
  CheckSquare,
  HeartPulse,
  FolderLock,
  Settings,
  Sun,
  Moon,
  Lock,
  LogOut,
  Globe,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { useNotifications } from '../context/NotificationContext.tsx';
import { formatCountryDisplay } from '../lib/countries.ts';
import {
  AdhanAlertBanner,
  NotificationBellButton,
  NotificationDrawer,
  NotificationToast,
} from './NotificationCenter.tsx';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const Layout: React.FC = () => {
  const { user, theme, language, t, setThemeLocal, setLanguageLocal, lockApp, logout } = useApp();
  const { refreshNotifications } = useNotifications();
  const location = useLocation();

  useEffect(() => {
    refreshNotifications();
  }, [location.pathname, refreshNotifications]);

  const navItems = [
    { to: '/', label: t.nav.dashboard, icon: LayoutDashboard, end: true },
    { to: '/finance', label: t.nav.finance, icon: Wallet, end: false },
    { to: '/worship', label: t.nav.worship, icon: MoonStar, end: false },
    { to: '/life', label: t.nav.life, icon: CheckSquare, end: false },
    { to: '/health', label: t.nav.health, icon: HeartPulse, end: false },
    { to: '/vault', label: t.nav.vault, icon: FolderLock, end: false },
    { to: '/settings', label: t.nav.settings, icon: Settings, end: false },
  ];

  const mobileTabs = navItems.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#101827] text-[#101827] dark:text-[#F1F5F9] transition-colors">
      <OfflineIndicator />
      <NotificationToast />
      <AdhanAlertBanner />
      <NotificationDrawer />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#1B2638]">
        <div className="flex items-center justify-between gap-2 px-5 py-5 border-b border-slate-200 dark:border-slate-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/hagelife-logo-v2_b8fb4db9.png"
              alt="HageLife"
              referrerPolicy="no-referrer"
              className="h-9 w-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display text-lg font-bold tracking-tight text-[#101827] dark:text-white leading-tight truncate">
                {t.appName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {t.appSubtitle}
              </div>
            </div>
          </div>
          <NotificationBellButton />
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#16A37A]/12 text-[#16A37A]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-[#101827] dark:hover:text-white'
                  }`
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
          <PWAInstallButton />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguageLocal(language === 'en' ? 'so' : 'en')}
              className="flex-1 min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              title="Switch language"
            >
              <Globe className="h-3.5 w-3.5 shrink-0 text-[#D6A84B]" />
              <span>{language === 'en' ? 'Somali' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={() => setThemeLocal(theme === 'dark' ? 'light' : 'dark')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700/80 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#D6A84B]" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                style={{ backgroundColor: user?.avatarColor || '#16A37A' }}
              >
                {(user?.name || 'U').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#101827] dark:text-white truncate">
                  {user?.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user?.username ? `@${user.username}` : user?.phone || formatCountryDisplay(user?.country) || user?.email}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={lockApp}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-[#D6A84B] hover:bg-[#D6A84B]/10 transition-colors"
                title={t.appLock.lockNowBtn}
                aria-label={t.appLock.lockNowBtn}
              >
                <Lock className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={logout}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                title={t.settings.logout}
                aria-label={t.settings.logout}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] flex items-center justify-between gap-4 px-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#1B2638]/90 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/hagelife-logo-v2_b8fb4db9.png"
            alt="HageLife"
            referrerPolicy="no-referrer"
            className="h-7 w-7 object-contain shrink-0"
          />
          <span className="font-display text-base font-bold tracking-tight text-[#101827] dark:text-white whitespace-nowrap shrink-0">
            {t.appName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallButton compact />
          <NotificationBellButton compact />
          <button
            type="button"
            onClick={() => setLanguageLocal(language === 'en' ? 'so' : 'en')}
            className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {language === 'en' ? 'SO' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => setThemeLocal(theme === 'dark' ? 'light' : 'dark')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-[#D6A84B]" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={lockApp}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={t.appLock.lockNowBtn}
            aria-label={t.appLock.lockNowBtn}
          >
            <Lock className="h-4 w-4" />
          </button>
          <NavLink
            to="/vault"
            className={({ isActive }) =>
              `min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg ${
                isActive ? 'text-[#16A37A]' : 'text-slate-600 dark:text-slate-300'
              }`
            }
            title={t.nav.vault}
            aria-label={t.nav.vault}
          >
            <FolderLock className="h-4.5 w-4.5" />
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg ${
                isActive ? 'text-[#16A37A]' : 'text-slate-600 dark:text-slate-300'
              }`
            }
            aria-label={t.nav.settings}
          >
            <Settings className="h-4.5 w-4.5" />
          </NavLink>
        </div>
      </header>

      {/* Main Content */}
      <main className="lg:pl-64 pb-20 lg:pb-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#1B2638]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {mobileTabs.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors ${
                    isActive
                      ? 'text-[#16A37A]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
