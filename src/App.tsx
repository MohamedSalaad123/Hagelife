import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLockScreen } from './components/AppLockScreen.tsx';
import { BackExitGuard } from './components/BackExitGuard.tsx';
import { Layout } from './components/Layout.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { NotificationProvider } from './context/NotificationContext.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { FinancePage } from './pages/FinancePage.tsx';
import { HealthPage } from './pages/HealthPage.tsx';
import { LifePage } from './pages/LifePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { VaultPage } from './pages/VaultPage.tsx';
import { WorshipPage } from './pages/WorshipPage.tsx';

const AppRoutes: React.FC = () => {
  const { user, loadingAuth, isLocked } = useApp();

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] dark:bg-[#101827] text-slate-500">
        <div className="h-8 w-8 rounded-full border-2 border-[#16A37A] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  if (isLocked) {
    return <AppLockScreen />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route path="/worship" element={<WorshipPage />} />
        <Route path="/life" element={<LifePage />} />
        <Route path="/health" element={<HealthPage />} />
        <Route path="/vault" element={<VaultPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

export default function App() {
  return (
    <AppProvider>
      <NotificationProvider>
        <BrowserRouter>
          <BackExitGuard />
          <AppRoutes />
        </BrowserRouter>
      </NotificationProvider>
    </AppProvider>
  );
}
