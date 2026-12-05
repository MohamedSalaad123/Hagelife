import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  Check,
  Home,
  MoonStar,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Vibrate,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { useApp } from '../context/AppContext.tsx';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { apiRequest } from '../lib/api.ts';
import { getTodayMogadishu } from '../lib/format.ts';
import type { NoteItem, PrayerDayRecord, QuranDayRecord } from '../types/index.ts';

type WorshipTab = 'tasbih' | 'prayers' | 'habits';

interface DhikrOption {
  key: string;
  label: string;
  arabic?: string;
}

const DEFAULT_DHIKRS: DhikrOption[] = [
  { key: 'subhanallah', label: 'SubhanAllah', arabic: 'سُبْحَانَ ٱللَّٰهِ' },
  { key: 'alhamdulillah', label: 'Alhamdulillah', arabic: 'ٱلْحَمْدُ لِلَّٰهِ' },
  { key: 'allahuakbar', label: 'Allahu Akbar', arabic: 'ٱللَّٰهُ أَكْبَرُ' },
  { key: 'astaghfirullah', label: 'Astaghfirullah', arabic: 'أَسْتَغْفِرُ ٱللَّٰهَ' },
  { key: 'salawat', label: 'Salawat upon Prophet ﷺ', arabic: 'ٱللَّٰهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ' },
];

interface OfflineTasbihOp {
  clientOpId: string;
  dhikrKey: string;
  dhikrLabel: string;
  delta: number;
  date: string;
}

const OFFLINE_QUEUE_KEY = 'mylife_tasbih_offline_ops';

function readOfflineQueue(): OfflineTasbihOp[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineTasbihOp[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(ops: OfflineTasbihOp[]) {
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(ops));
}

export const WorshipPage: React.FC = () => {
  const { settings, t, updateSettings } = useApp();
  const isOnline = useOnlineStatus();
  const [tab, setTab] = useState<WorshipTab>('tasbih');
  const [date, setDate] = useState(getTodayMogadishu());
  const [error, setError] = useState<string | null>(null);

  // Tasbih state
  const [selectedDhikr, setSelectedDhikr] = useState<string>('subhanallah');
  const [todayByDhikr, setTodayByDhikr] = useState<Record<string, number>>({});
  const [lifetimeByDhikr, setLifetimeByDhikr] = useState<Record<string, number>>({});
  const [todayTotal, setTodayTotal] = useState(0);
  const [lifetimeTotal, setLifetimeTotal] = useState(0);
  const [tasbihHistory, setTasbihHistory] = useState<Array<{ date: string; count: number }>>([]);
  const [customDhikrs, setCustomDhikrs] = useState<DhikrOption[]>([]);
  const [customLabel, setCustomLabel] = useState('');
  const [customTargetInput, setCustomTargetInput] = useState(String(settings.dailyTasbihTarget));
  const [pendingOps, setPendingOps] = useState<OfflineTasbihOp[]>(readOfflineQueue);
  const [confirmReset, setConfirmReset] = useState(false);

  // Prayers state
  const [prayerToday, setPrayerToday] = useState<PrayerDayRecord>({
    date,
    fajr: false,
    dhuhr: false,
    asr: false,
    maghrib: false,
    isha: false,
    fajrMasjid: false,
    dhuhrMasjid: false,
    asrMasjid: false,
    maghribMasjid: false,
    ishaMasjid: false,
  });
  const [prayerStats, setPrayerStats] = useState({
    weekly: { completed: 0, masjid: 0, nonMasjid: 0, total: 35 },
    monthly: { completed: 0, masjid: 0, nonMasjid: 0, total: 150 },
  });
  const [prayerHistory, setPrayerHistory] = useState<PrayerDayRecord[]>([]);
  const [prayerHistoryFilter, setPrayerHistoryFilter] = useState<'all' | 'masjid' | 'non_masjid'>('all');

  // Quran & Habits state
  const [quranRecord, setQuranRecord] = useState<QuranDayRecord>({
    date,
    surah: '',
    pagesRead: 0,
    morningAdhkar: false,
    eveningAdhkar: false,
    fasting: false,
    fastingType: '',
    notes: '',
  });
  const [quranStats, setQuranStats] = useState({ totalPages: 0, fastingDays: 0, dailyGoal: settings.dailyQuranGoalPages });
  const [islamicNotes, setIslamicNotes] = useState<NoteItem[]>([]);
  const [newIslamicNote, setNewIslamicNote] = useState({ title: '', content: '' });

  const allDhikrs = [...DEFAULT_DHIKRS, ...customDhikrs];
  const activeDhikr = allDhikrs.find((d) => d.key === selectedDhikr) || DEFAULT_DHIKRS[0];

  const loadTasbih = useCallback(async () => {
    try {
      const res = await apiRequest<{
        todayTotal: number;
        lifetimeTotal: number;
        todayByDhikr: Record<string, number>;
        lifetimeByDhikr: Record<string, number>;
        history: Array<{ date: string; count: number }>;
        customDhikrs: DhikrOption[];
      }>(`/api/tasbih?date=${date}`);
      setTodayTotal(res.todayTotal);
      setLifetimeTotal(res.lifetimeTotal);
      setTodayByDhikr(res.todayByDhikr);
      setLifetimeByDhikr(res.lifetimeByDhikr);
      setTasbihHistory(res.history);
      setCustomDhikrs(res.customDhikrs || []);
    } catch {
      // Offline mode gracefully keeps local counts
    }
  }, [date]);

  const loadPrayers = useCallback(async () => {
    try {
      const res = await apiRequest<{
        today: PrayerDayRecord;
        weekly: { completed: number; masjid: number; nonMasjid: number; total: number };
        monthly: { completed: number; masjid: number; nonMasjid: number; total: number };
        history: PrayerDayRecord[];
      }>(`/api/prayers?date=${date}`);
      setPrayerToday(res.today);
      setPrayerStats({ weekly: res.weekly, monthly: res.monthly });
      setPrayerHistory(res.history);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [date]);

  const loadIslamicHabits = useCallback(async () => {
    try {
      const [qRes, nRes] = await Promise.all([
        apiRequest<{
          today: QuranDayRecord;
          dailyQuranGoalPages: number;
          totalPages: number;
          fastingDays: number;
        }>(`/api/worship/quran?date=${date}`),
        apiRequest<{ items: NoteItem[] }>('/api/notes?category=Islamic'),
      ]);
      setQuranRecord(qRes.today);
      setQuranStats({
        totalPages: qRes.totalPages,
        fastingDays: qRes.fastingDays,
        dailyGoal: qRes.dailyQuranGoalPages,
      });
      setIslamicNotes(nRes.items);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [date]);

  useEffect(() => {
    loadTasbih();
    loadPrayers();
    loadIslamicHabits();
  }, [loadTasbih, loadPrayers, loadIslamicHabits]);

  const syncOfflineQueue = useCallback(async () => {
    const queue = readOfflineQueue();
    if (queue.length === 0 || !navigator.onLine) return;
    try {
      await apiRequest('/api/tasbih/sync', {
        method: 'POST',
        body: JSON.stringify({ ops: queue }),
      });
      writeOfflineQueue([]);
      setPendingOps([]);
      await loadTasbih();
    } catch {
      // Will retry when connection stabilizes
    }
  }, [loadTasbih]);

  useEffect(() => {
    if (isOnline && pendingOps.length > 0) {
      syncOfflineQueue();
    }
  }, [isOnline, pendingOps.length, syncOfflineQueue]);

  const handleTapTasbih = async () => {
    if (settings.vibrationEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(15);
    }

    const op: OfflineTasbihOp = {
      clientOpId: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      dhikrKey: activeDhikr.key,
      dhikrLabel: activeDhikr.label,
      delta: 1,
      date,
    };

    // Optimistic immediate UI update
    setTodayByDhikr((prev) => ({ ...prev, [op.dhikrKey]: (prev[op.dhikrKey] || 0) + 1 }));
    setLifetimeByDhikr((prev) => ({ ...prev, [op.dhikrKey]: (prev[op.dhikrKey] || 0) + 1 }));
    setTodayTotal((prev) => prev + 1);
    setLifetimeTotal((prev) => prev + 1);

    if (!navigator.onLine) {
      const nextQueue = [...readOfflineQueue(), op];
      writeOfflineQueue(nextQueue);
      setPendingOps(nextQueue);
      return;
    }

    try {
      await apiRequest('/api/tasbih/increment', {
        method: 'POST',
        body: JSON.stringify(op),
      });
    } catch {
      const nextQueue = [...readOfflineQueue(), op];
      writeOfflineQueue(nextQueue);
      setPendingOps(nextQueue);
    }
  };

  const handleResetDhikr = async () => {
    setConfirmReset(false);
    await apiRequest('/api/tasbih/reset', {
      method: 'POST',
      body: JSON.stringify({ date, dhikrKey: activeDhikr.key }),
    });
    await loadTasbih();
  };

  const handleAddCustomDhikr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLabel.trim()) return;
    const res = await apiRequest<{ customDhikrs: DhikrOption[] }>('/api/tasbih/custom-dhikr', {
      method: 'POST',
      body: JSON.stringify({ label: customLabel.trim() }),
    });
    setCustomDhikrs(res.customDhikrs);
    setCustomLabel('');
  };

  const handleTargetChange = async (target: number) => {
    setCustomTargetInput(String(target));
    await updateSettings({ dailyTasbihTarget: target });
  };

  const handleSetPrayerState = async (
    prayer: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha',
    options?: { completed?: boolean; inMasjid?: boolean }
  ) => {
    const masjidKey = `${prayer}Masjid` as `${typeof prayer}Masjid`;
    const currDone = prayerToday[prayer];
    const currMasjid = Boolean(prayerToday[masjidKey]);

    let nextDone = currDone;
    let nextMasjid = currMasjid;
    if (options?.inMasjid !== undefined) {
      if (options.completed === false) {
        nextDone = false;
        nextMasjid = false;
      } else {
        nextDone = options.completed ?? true;
        nextMasjid = nextDone ? options.inMasjid : false;
      }
    } else {
      nextDone = options?.completed !== undefined ? options.completed : !currDone;
      if (!nextDone) nextMasjid = false;
    }

    setPrayerToday((prev) => ({
      ...prev,
      [prayer]: nextDone,
      [masjidKey]: nextMasjid,
    }));

    await apiRequest('/api/prayers/toggle', {
      method: 'PUT',
      body: JSON.stringify({
        prayer,
        date,
        completed: nextDone,
        inMasjid: nextDone ? nextMasjid : false,
      }),
    });
    await loadPrayers();
  };

  const handleSaveQuranLog = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/worship/quran', {
      method: 'PUT',
      body: JSON.stringify({ ...quranRecord, date }),
    });
    await loadIslamicHabits();
  };

  const handleAddIslamicNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIslamicNote.title.trim()) return;
    await apiRequest('/api/notes', {
      method: 'POST',
      body: JSON.stringify({
        title: newIslamicNote.title,
        content: newIslamicNote.content,
        category: 'Islamic',
        isIslamic: true,
      }),
    });
    setNewIslamicNote({ title: '', content: '' });
    await loadIslamicHabits();
  };

  const activeCount = todayByDhikr[activeDhikr.key] || 0;
  const target = settings.dailyTasbihTarget || 100;
  const pct = Math.min(100, Math.round((todayTotal / Math.max(1, target)) * 100));

  const prayers: Array<{ key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'; label: string; arabic: string }> = [
    { key: 'fajr', label: 'Fajr', arabic: 'الفجر' },
    { key: 'dhuhr', label: 'Dhuhr', arabic: 'الظهر' },
    { key: 'asr', label: 'Asr', arabic: 'العصر' },
    { key: 'maghrib', label: 'Maghrib', arabic: 'المغرب' },
    { key: 'isha', label: 'Isha', arabic: 'العشاء' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#101827] dark:text-white">
            {t.worship.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.worship.subtitle}
          </p>
        </div>

        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-sm"
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-[#1B2638] p-1 border border-slate-200 dark:border-slate-800 w-fit">
        {(['tasbih', 'prayers', 'habits'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-white dark:bg-[#101827] text-[#16A37A] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.worship.tabs[key]}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* TASBIH TAB */}
      {tab === 'tasbih' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Digital Counter */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 flex flex-col items-center">
            {/* Dhikr Selector */}
            <div className="flex flex-wrap justify-center gap-2 mb-6">
              {allDhikrs.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedDhikr(d.key)}
                  className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                    selectedDhikr === d.key
                      ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {activeDhikr.arabic && (
              <div className="text-2xl sm:text-3xl font-semibold text-[#D6A84B] mb-2" dir="rtl">
                {activeDhikr.arabic}
              </div>
            )}
            <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
              {activeDhikr.label}
            </div>

            {/* Large Digital Display */}
            <div className="my-5 font-mono text-6xl sm:text-7xl font-bold tabular-nums tracking-tight text-[#101827] dark:text-white">
              {activeCount.toLocaleString()}
            </div>

            {/* Progress toward Daily Target */}
            <div className="w-full max-w-md space-y-1.5 mb-6">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{t.worship.todayTotal}: <strong className="font-mono text-[#16A37A]">{todayTotal.toLocaleString()}</strong></span>
                <span className="font-mono">{t.worship.dailyTarget}: {target.toLocaleString()} ({pct}%)</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-[#16A37A] transition-all" style={{ width: `${pct}%` }} />
              </div>
            </div>

            {/* Big Clickable Counting Button */}
            <button
              type="button"
              onClick={handleTapTasbih}
              className="w-48 h-48 sm:w-56 sm:h-56 rounded-full bg-[#16A37A] hover:bg-[#138a67] active:scale-[0.97] text-white shadow-lg shadow-[#16A37A]/25 flex flex-col items-center justify-center gap-2 transition-transform select-none focus:outline-none focus:ring-4 focus:ring-[#16A37A]/40"
            >
              <MoonStar className="h-9 w-9 text-[#D6A84B]" />
              <span className="font-display text-base font-bold">{t.worship.tapToCount}</span>
            </button>

            {/* Controls Row */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.worship.resetCounter}</span>
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ vibrationEnabled: !settings.vibrationEnabled })}
                className={`min-h-[40px] flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                  settings.vibrationEnabled
                    ? 'border-[#16A37A] text-[#16A37A] bg-[#16A37A]/10'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                <Vibrate className="h-3.5 w-3.5" />
                <span>{t.worship.vibration}</span>
              </button>

              {pendingOps.length > 0 && (
                <button
                  type="button"
                  onClick={syncOfflineQueue}
                  className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-[#D6A84B] px-3.5 py-2 text-xs font-semibold text-[#101827]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t.worship.syncNow} ({pendingOps.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Sidebar: Targets, Per-Dhikr Stats, Custom Dhikr & History */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#101827] dark:text-white">{t.worship.lifetimeTotal}</h2>
                <span className="font-mono text-xl font-bold tabular-nums text-[#D6A84B]">
                  {lifetimeTotal.toLocaleString()}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  {t.worship.dailyTarget}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[100, 500, 1000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleTargetChange(val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border ${
                        target === val
                          ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                  <input
                    type="number"
                    min="1"
                    value={customTargetInput}
                    onChange={(e) => setCustomTargetInput(e.target.value)}
                    onBlur={() => {
                      const n = Number(customTargetInput);
                      if (n > 0) handleTargetChange(n);
                    }}
                    className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-2.5">
              <h2 className="font-display text-sm font-semibold text-[#101827] dark:text-white">Counts by Dhikr</h2>
              {allDhikrs.map((d) => (
                <div key={d.key} className="flex items-center justify-between text-xs py-1">
                  <span className="text-slate-700 dark:text-slate-200 truncate">{d.label}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {(todayByDhikr[d.key] || 0).toLocaleString()} today · {(lifetimeByDhikr[d.key] || 0).toLocaleString()} total
                  </span>
                </div>
              ))}

              <form onSubmit={handleAddCustomDhikr} className="flex gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <input
                  type="text"
                  placeholder={t.worship.addCustomDhikr}
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-xs"
                />
                <button type="submit" className="min-h-[38px] rounded-xl bg-[#16A37A] px-3 text-xs font-semibold text-white">
                  <Plus className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <h2 className="font-display text-sm font-semibold text-[#101827] dark:text-white mb-2">Daily History</h2>
              {tasbihHistory.length === 0 ? (
                <p className="text-xs text-slate-500">{t.finance.noRecords}</p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {tasbihHistory.map((h) => (
                    <div key={h.date} className="flex justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">{h.date}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#16A37A]">{h.count.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRAYERS TAB */}
      {tab === 'prayers' && (() => {
        const prayedTodayCount = prayers.filter((p) => prayerToday[p.key]).length;
        const masjidTodayCount = prayers.filter((p) => {
          const mKey = `${p.key}Masjid` as `${typeof p.key}Masjid`;
          return prayerToday[p.key] && Boolean(prayerToday[mKey]);
        }).length;
        const outsideMasjidTodayCount = prayers.filter((p) => {
          const mKey = `${p.key}Masjid` as `${typeof p.key}Masjid`;
          return prayerToday[p.key] && !prayerToday[mKey];
        }).length;
        const notInMasjidTodayCount = 5 - masjidTodayCount;

        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.dashboard.prayersToday}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#16A37A]">
                  {prayedTodayCount} / 5
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.worship.masjidToday}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#D6A84B]">
                  {masjidTodayCount} / 5
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.worship.notInMasjidToday}</div>
                <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#101827] dark:text-white">
                  {notInMasjidTodayCount} / 5
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {outsideMasjidTodayCount} {t.worship.outsideMasjid.toLowerCase()} · {5 - prayedTodayCount} {t.worship.pendingCountLabel.toLowerCase()}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">{t.worship.weeklyStats} &amp; {t.worship.monthlyStats}</div>
                <div className="mt-1 font-mono text-sm font-bold tabular-nums text-[#101827] dark:text-white">
                  7d: {prayerStats.weekly.masjid} Masjid / {prayerStats.weekly.completed} {t.worship.prayedCountLabel}
                </div>
                <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  30d: {prayerStats.monthly.masjid} Masjid / {prayerStats.monthly.completed} {t.worship.prayedCountLabel}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 sm:p-6">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">{t.worship.prayersManualNote} · {date}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {prayers.map((p) => {
                  const masjidKey = `${p.key}Masjid` as `${typeof p.key}Masjid`;
                  const done = prayerToday[p.key];
                  const inMasjid = done && Boolean(prayerToday[masjidKey]);
                  const outsideMasjid = done && !inMasjid;

                  return (
                    <div
                      key={p.key}
                      className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                        inMasjid
                          ? 'border-[#16A37A] bg-[#16A37A]/10'
                          : outsideMasjid
                            ? 'border-[#D6A84B]/70 bg-[#D6A84B]/10'
                            : 'border-slate-200 dark:border-slate-700 bg-[#F5F7FA]/60 dark:bg-[#101827]/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSetPrayerState(p.key)}
                        className="w-full flex items-center justify-between gap-2 text-left"
                      >
                        <div>
                          <div className={`text-sm font-bold ${
                            inMasjid
                              ? 'text-[#16A37A]'
                              : outsideMasjid
                                ? 'text-[#D6A84B]'
                                : 'text-[#101827] dark:text-white'
                          }`}>
                            {p.label}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{p.arabic}</div>
                        </div>
                        <div className={`h-7 w-7 rounded-full flex items-center justify-center border shrink-0 ${
                          inMasjid
                            ? 'border-[#16A37A] bg-[#16A37A] text-white'
                            : outsideMasjid
                              ? 'border-[#D6A84B] bg-[#D6A84B] text-[#101827]'
                              : 'border-slate-300 dark:border-slate-600 text-transparent'
                        }`}>
                          <Check className="h-3.5 w-3.5" />
                        </div>
                      </button>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleSetPrayerState(p.key, inMasjid ? { completed: false, inMasjid: false } : { completed: true, inMasjid: true })
                          }
                          className={`min-h-[36px] flex items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                            inMasjid
                              ? 'border-[#16A37A] bg-[#16A37A] text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] text-slate-600 dark:text-slate-300 hover:border-[#16A37A]/50'
                          }`}
                        >
                          <Building2 className="h-3 w-3 shrink-0" />
                          <span className="truncate">{t.worship.inMasjid}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSetPrayerState(p.key, outsideMasjid ? { completed: false, inMasjid: false } : { completed: true, inMasjid: false })
                          }
                          className={`min-h-[36px] flex items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                            outsideMasjid
                              ? 'border-[#D6A84B] bg-[#D6A84B] text-[#101827]'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] text-slate-600 dark:text-slate-300 hover:border-[#D6A84B]/50'
                          }`}
                        >
                          <Home className="h-3 w-3 shrink-0" />
                          <span className="truncate">{t.worship.outsideMasjid}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                  {t.worship.prayerHistory}
                </h2>
                <div className="flex items-center gap-1 rounded-xl bg-[#F5F7FA] dark:bg-[#101827] p-1 border border-slate-200 dark:border-slate-800 w-fit">
                  {([
                    { key: 'all', label: t.worship.filterAll },
                    { key: 'masjid', label: t.worship.filterMasjid },
                    { key: 'non_masjid', label: t.worship.filterNotMasjid },
                  ] as const).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setPrayerHistoryFilter(f.key)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                        prayerHistoryFilter === f.key
                          ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {prayerHistory.length === 0 ? (
                <p className="text-sm text-slate-500">{t.finance.noRecords}</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {prayerHistory.map((r) => {
                    const masjidList = prayers.filter((p) => {
                      const mKey = `${p.key}Masjid` as `${typeof p.key}Masjid`;
                      return r[p.key] && Boolean(r[mKey]);
                    });
                    const nonMasjidList = prayers.filter((p) => {
                      const mKey = `${p.key}Masjid` as `${typeof p.key}Masjid`;
                      return !(r[p.key] && Boolean(r[mKey]));
                    });
                    const count = prayers.filter((p) => r[p.key]).length;
                    const masjidCount = masjidList.length;

                    if (prayerHistoryFilter === 'masjid' && masjidCount === 0) return null;
                    if (prayerHistoryFilter === 'non_masjid' && nonMasjidList.length === 0) return null;

                    return (
                      <div key={r.date} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 text-xs">
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{r.date}</span>
                        <div className="flex flex-wrap items-center gap-3">
                          {prayerHistoryFilter !== 'non_masjid' && (
                            <span className="text-[#16A37A]">
                              {t.worship.inMasjid}: <strong className="font-mono">{masjidList.map((p) => p.label).join(', ') || '—'}</strong>
                            </span>
                          )}
                          {prayerHistoryFilter !== 'masjid' && (
                            <span className="text-slate-500 dark:text-slate-400">
                              {t.worship.filterNotMasjid}: <strong className="font-mono">{nonMasjidList.map((p) => `${p.label}${r[p.key] ? ' (✓)' : ''}`).join(', ') || '—'}</strong>
                            </span>
                          )}
                          <span className="font-mono font-bold text-[#D6A84B]">
                            {masjidCount}/5 Masjid · {count}/5
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* QURAN, ADHKAR & FASTING TAB */}
      {tab === 'habits' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSaveQuranLog} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#16A37A]" />
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                  {t.worship.tabs.habits}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {quranStats.totalPages} total pages · {quranStats.fastingDays} fasting days
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{t.worship.surah}</label>
                <input
                  type="text"
                  placeholder="e.g., Al-Baqarah"
                  value={quranRecord.surah}
                  onChange={(e) => setQuranRecord({ ...quranRecord, surah: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {t.worship.pagesRead} ({t.worship.quranGoal}: {quranStats.dailyGoal})
                </label>
                <input
                  type="number"
                  min="0"
                  value={quranRecord.pagesRead}
                  onChange={(e) => setQuranRecord({ ...quranRecord, pagesRead: Number(e.target.value) || 0 })}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setQuranRecord({ ...quranRecord, morningAdhkar: !quranRecord.morningAdhkar })}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  quranRecord.morningAdhkar
                    ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.worship.morningAdhkar}
              </button>
              <button
                type="button"
                onClick={() => setQuranRecord({ ...quranRecord, eveningAdhkar: !quranRecord.eveningAdhkar })}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  quranRecord.eveningAdhkar
                    ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.worship.eveningAdhkar}
              </button>
              <button
                type="button"
                onClick={() => setQuranRecord({ ...quranRecord, fasting: !quranRecord.fasting })}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  quranRecord.fasting
                    ? 'border-[#D6A84B] bg-[#D6A84B]/15 text-[#D6A84B]'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.worship.fastingToday}
              </button>
            </div>

            {quranRecord.fasting && (
              <input
                type="text"
                placeholder={t.worship.fastingType}
                value={quranRecord.fastingType || ''}
                onChange={(e) => setQuranRecord({ ...quranRecord, fastingType: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
            )}

            <textarea
              rows={3}
              placeholder={t.finance.notes}
              value={quranRecord.notes}
              onChange={(e) => setQuranRecord({ ...quranRecord, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] p-3 text-sm"
            />

            <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
              {t.worship.saveWorshipLog}
            </button>
          </form>

          {/* Islamic Notes */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">Islamic Reflections & Notes</h2>
            <form onSubmit={handleAddIslamicNote} className="space-y-3">
              <input
                required
                placeholder="Note Title (e.g., Khutbah Reflection)"
                value={newIslamicNote.title}
                onChange={(e) => setNewIslamicNote({ ...newIslamicNote, title: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Write reflection, ayah, or reminder..."
                value={newIslamicNote.content}
                onChange={(e) => setNewIslamicNote({ ...newIslamicNote, content: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] p-3 text-sm"
              />
              <button type="submit" className="min-h-[40px] rounded-xl bg-[#D6A84B] hover:bg-[#c3953c] px-4 py-2 text-xs font-semibold text-[#101827]">
                {t.life.newNote}
              </button>
            </form>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {islamicNotes.map((n) => (
                <div key={n._id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#101827] dark:text-white">{n.title}</div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{n.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/notes/${n._id}`, { method: 'DELETE' });
                      await loadIslamicHabits();
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-500"
                    aria-label="Delete note"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmReset}
        title={t.worship.resetCounter}
        message={t.worship.resetConfirm}
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
        destructive
        onConfirm={handleResetDhikr}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
};
