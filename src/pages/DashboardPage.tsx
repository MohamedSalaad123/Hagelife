import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Droplets,
  Dumbbell,
  FolderLock,
  Lock,
  MoonStar,
  PiggyBank,
  Plus,
  Target,
  Wallet,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDualCurrencySummary, formatMoney, getTodayMogadishu } from '../lib/format.ts';
import {
  formatCountdown,
  getDailyPrayerSchedule,
  PRAYER_META,
  resolvePrayerLocation,
} from '../lib/prayerTimes.ts';
import type { DashboardData } from '../types/index.ts';

export const DashboardPage: React.FC = () => {
  const { user, settings, t, theme } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      setError(null);
      const res = await apiRequest<DashboardData>('/api/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleTogglePrayer = async (prayer: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha') => {
    if (!data) return;
    const current = data.worship.todayPrayer[prayer];
    await apiRequest('/api/prayers/toggle', {
      method: 'PUT',
      body: JSON.stringify({ prayer, date: data.today, completed: !current }),
    });
    await loadDashboard();
  };

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    await apiRequest(`/api/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify({ completed: !completed }),
    });
    await loadDashboard();
  };

  const handleAddWater = async () => {
    await apiRequest('/api/nutrition/water', {
      method: 'PUT',
      body: JSON.stringify({ deltaMl: 250 }),
    });
    await loadDashboard();
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white dark:bg-[#1B2638] border border-slate-200 dark:border-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-600 dark:text-red-400">
        {error || 'Failed to load dashboard'}
      </div>
    );
  }

  const pref = settings.preferredCurrency;
  const rate = settings.exchangeRateSosPerUsd;
  const bal = formatDualCurrencySummary(data.finance.totalBalance, pref, rate);
  const inc = formatDualCurrencySummary(data.finance.monthlyIncome, pref, rate);
  const exp = formatDualCurrencySummary(data.finance.monthlyExpenses, pref, rate);
  const sav = formatDualCurrencySummary(data.finance.totalSavings, pref, rate);

  const tasbihPct = Math.min(100, Math.round((data.worship.todayTasbihCount / Math.max(1, data.worship.dailyTasbihTarget)) * 100));
  const waterPct = Math.min(100, Math.round((data.health.todayWaterMl / Math.max(1, data.health.dailyWaterGoalMl)) * 100));

  const prayersList: Array<{ key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'; label: string }> = [
    { key: 'fajr', label: 'Fajr' },
    { key: 'dhuhr', label: 'Dhuhr' },
    { key: 'asr', label: 'Asr' },
    { key: 'maghrib', label: 'Maghrib' },
    { key: 'isha', label: 'Isha' },
  ];

  const tz = settings.timezone || data.timezone || 'Africa/Mogadishu';
  const prayerSchedule = getDailyPrayerSchedule(
    data.today || getTodayMogadishu(tz),
    resolvePrayerLocation(settings),
    tz,
    nowMs
  );
  const nextMeta = PRAYER_META[prayerSchedule.nextPrayer.key];
  const nextPrayerLabel = settings.language === 'so' ? nextMeta.so : nextMeta.en;

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101827] dark:text-white">
            {t.dashboard.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.dashboard.subtitle} · {data.today}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/finance?tab=income&new=1')}
            className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.dashboard.addIncome}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/finance?tab=expenses&new=1')}
            className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#101827] dark:text-white transition-colors whitespace-nowrap"
          >
            <ArrowUpRight className="h-3.5 w-3.5 text-rose-500" />
            <span>{t.dashboard.addExpense}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/worship')}
            className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#101827] dark:text-white transition-colors whitespace-nowrap"
          >
            <MoonStar className="h-3.5 w-3.5 text-[#D6A84B]" />
            <span>{t.dashboard.openTasbih}</span>
          </button>
          <button
            type="button"
            onClick={handleAddWater}
            className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#101827] dark:text-white transition-colors whitespace-nowrap"
          >
            <Droplets className="h-3.5 w-3.5 text-sky-500" />
            <span>{t.dashboard.logWater}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/vault')}
            className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#101827] dark:text-white transition-colors whitespace-nowrap"
          >
            <FolderLock className="h-3.5 w-3.5 text-[#16A37A]" />
            <span>{t.nav.vaultShort}</span>
          </button>
        </div>
      </div>

      {/* Primary Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t.dashboard.totalBalance}</span>
            <Wallet className="h-4 w-4 text-[#16A37A]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#101827] dark:text-white">
            {bal.primary}
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {bal.secondary} {bal.combinedNote ? `· ${bal.combinedNote}` : ''}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t.dashboard.monthlyIncome}</span>
            <ArrowDownLeft className="h-4 w-4 text-[#16A37A]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#16A37A]">
            {inc.primary}
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {inc.secondary}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t.dashboard.monthlyExpenses}</span>
            <ArrowUpRight className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-rose-500">
            {exp.primary}
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {exp.secondary}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t.dashboard.totalSavings}</span>
            <PiggyBank className="h-4 w-4 text-[#D6A84B]" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#D6A84B]">
            {sav.primary}
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {sav.secondary}
          </div>
        </div>
      </div>

      {/* Chart + Debts & Worship Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Day Cashflow Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                {t.dashboard.cashflowChart}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pref} · {data.month}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/finance?tab=reports')}
              className="text-xs font-medium text-[#16A37A] hover:underline"
            >
              {t.finance.tabs.reports}
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.finance.chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#273549' : '#e2e8f0'} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                <YAxis tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: theme === 'dark' ? '#101827' : '#ffffff',
                    borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="income" name={t.finance.tabs.income} fill="#16A37A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" name={t.finance.tabs.expenses} fill="#D6A84B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Worship & Debts Summary */}
        <div className="space-y-4">
          {/* Prayer Completion Summary */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                {t.dashboard.prayersToday}
              </h2>
              <div className="flex items-center gap-2 font-mono text-xs font-bold tabular-nums">
                <span className="text-[#D6A84B]">{data.worship.masjidPrayersToday} {t.worship.inMasjid}</span>
                <span className="text-slate-400">·</span>
                <span className="text-[#16A37A]">{data.worship.prayersCompletedToday}/5</span>
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {t.worship.nextPrayer}: <strong className="text-[#16A37A]">{nextPrayerLabel}</strong> ({prayerSchedule.nextPrayer.time})
              </span>
              <span className="font-mono font-semibold text-[#D6A84B] tabular-nums">
                -{formatCountdown(prayerSchedule.nextPrayer.remainingSeconds)}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-1.5">
              {prayersList.map((p) => {
                const done = data.worship.todayPrayer[p.key];
                const masjidKey = `${p.key}Masjid` as `${typeof p.key}Masjid`;
                const inMasjid = done && Boolean(data.worship.todayPrayer[masjidKey]);
                const isNext = !prayerSchedule.nextPrayer.isTomorrow && prayerSchedule.nextPrayer.key === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => handleTogglePrayer(p.key)}
                    className={`min-h-[54px] flex flex-col items-center justify-center rounded-xl border text-[11px] font-medium transition-colors px-1 py-1 ${
                      inMasjid
                        ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                        : done
                          ? 'border-[#D6A84B]/70 bg-[#D6A84B]/12 text-[#D6A84B]'
                          : isNext
                            ? 'border-[#16A37A]/60 bg-[#16A37A]/5 text-[#101827] dark:text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{p.label}</span>
                    <span className="font-mono text-[9px] opacity-80 tabular-nums">
                      {prayerSchedule.times[p.key]}
                    </span>
                    {done && (
                      <span className="text-[9px] leading-tight opacity-85">
                        {inMasjid ? t.worship.inMasjid : '✓'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daily Tasbih */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                {t.dashboard.tasbihToday}
              </h2>
              <button
                type="button"
                onClick={() => navigate('/worship')}
                className="text-xs font-medium text-[#16A37A] hover:underline"
              >
                {t.dashboard.openTasbih}
              </button>
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="font-mono text-2xl font-bold tabular-nums text-[#D6A84B]">
                {data.worship.todayTasbihCount.toLocaleString()}
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                / {data.worship.dailyTasbihTarget.toLocaleString()} ({tasbihPct}%)
              </span>
            </div>
            <div className="mt-2.5 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-[#D6A84B] transition-all" style={{ width: `${tasbihPct}%` }} />
            </div>
          </div>

          {/* Current Debts */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                {t.finance.tabs.debts}
              </h2>
              <button
                type="button"
                onClick={() => navigate('/finance?tab=debts')}
                className="text-xs font-medium text-[#16A37A] hover:underline"
              >
                {t.common.edit}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">{t.dashboard.debtsOwedToMe}</div>
                <div className="mt-1 font-mono font-semibold tabular-nums text-[#16A37A]">
                  {formatMoney(data.finance.owedToMe[pref] || 0, pref)}
                </div>
                {Object.entries(data.finance.owedToMe)
                  .filter(([c, v]) => c !== pref && v > 0)
                  .map(([c, v]) => (
                    <div key={c} className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatMoney(v, c)}
                    </div>
                  ))}
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">{t.dashboard.debtsIOwe}</div>
                <div className="mt-1 font-mono font-semibold tabular-nums text-rose-500">
                  {formatMoney(data.finance.iOwe[pref] || 0, pref)}
                </div>
                {Object.entries(data.finance.iOwe)
                  .filter(([c, v]) => c !== pref && v > 0)
                  .map(([c, v]) => (
                    <div key={c} className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatMoney(v, c)}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tasks, Health & Water, Goals Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {/* Daily Tasks */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
              {t.dashboard.dailyTasks}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/life')}
              className="text-xs font-medium text-[#16A37A] hover:underline"
            >
              {data.tasks.completedToday}/{data.tasks.totalToday} · {t.dashboard.addTask}
            </button>
          </div>

          {data.tasks.items.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">{t.finance.noRecords}</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.tasks.items.map((task) => (
                <button
                  key={task._id}
                  type="button"
                  onClick={() => handleToggleTask(task._id, task.completed)}
                  className="w-full min-h-[44px] flex items-center justify-between gap-3 py-2.5 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {task.completed ? (
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#16A37A]" />
                    ) : (
                      <Circle className="h-4.5 w-4.5 shrink-0 text-slate-400" />
                    )}
                    <span
                      className={`text-sm truncate ${
                        task.completed ? 'line-through text-slate-400' : 'text-[#101827] dark:text-white'
                      }`}
                    >
                      {task.title}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                    {task.priority}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Health, Weight & Water */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
              {t.dashboard.weightProgress}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/health')}
              className="text-xs font-medium text-[#16A37A] hover:underline"
            >
              {t.nav.health}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#101827] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.health.currentWeight}</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#101827] dark:text-white">
                {data.health.latestWeightKg !== null ? `${data.health.latestWeightKg} kg` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {t.health.targetWeight}: {data.health.targetWeightKg} kg
              </div>
            </div>

            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#101827] p-3.5">
              <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Dumbbell className="h-3.5 w-3.5 text-[#16A37A]" />
                <span>{t.health.weeklyMinutes}</span>
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#16A37A]">
                {data.health.weeklyWorkoutMinutes} min
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {data.health.weeklyWorkoutCount} sessions
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-300">{t.dashboard.waterIntake}</span>
              <span className="font-mono tabular-nums text-sky-500">
                {data.health.todayWaterMl} / {data.health.dailyWaterGoalMl} ml ({waterPct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-sky-500 transition-all" style={{ width: `${waterPct}%` }} />
            </div>
          </div>
        </div>

        {/* Personal Goals */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
              {t.dashboard.personalGoals}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/life?tab=goals')}
              className="text-xs font-medium text-[#16A37A] hover:underline"
            >
              {t.life.tabs.goals}
            </button>
          </div>

          {data.goals.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">{t.finance.noRecords}</p>
          ) : (
            <div className="space-y-3.5">
              {data.goals.map((g) => {
                const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
                return (
                  <div key={g._id}>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#101827] dark:text-white truncate flex items-center gap-1.5">
                        <Target className="h-3.5 w-3.5 text-[#D6A84B] shrink-0" />
                        {g.title}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {g.currentValue}/{g.targetValue} {g.unit}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-[#16A37A]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Private Vault Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="h-11 w-11 rounded-xl bg-[#16A37A]/12 text-[#16A37A] flex items-center justify-center shrink-0">
            <FolderLock className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                {t.vault.title}
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D6A84B]">
                <Lock className="h-3 w-3" />
                <span>{user?.hasVaultPin ? t.vault.pinActiveLabel : t.vault.pinNotSetLabel}</span>
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t.vault.subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate('/vault')}
          className="min-h-[42px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          {t.vault.openVaultBtn}
        </button>
      </div>
    </div>
  );
};
