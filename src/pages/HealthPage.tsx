import React, { useCallback, useEffect, useState } from 'react';
import { Droplets, Dumbbell, Scale, Trash2, Utensils } from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { getTodayMogadishu } from '../lib/format.ts';
import type { MealItem, WeightRecordItem, WorkoutItem } from '../types/index.ts';

type HealthTab = 'weight' | 'fitness' | 'nutrition';

export const HealthPage: React.FC = () => {
  const { settings, t, theme } = useApp();
  const [tab, setTab] = useState<HealthTab>('weight');
  const [date, setDate] = useState(getTodayMogadishu());

  // Weight state
  const [weightRecords, setWeightRecords] = useState<WeightRecordItem[]>([]);
  const [weightChart, setWeightChart] = useState<Array<{ date: string; weightKg: number; targetKg: number }>>([]);
  const [weightMeta, setWeightMeta] = useState({
    latestWeightKg: null as number | null,
    heightCm: settings.heightCm,
    targetWeightKg: settings.targetWeightKg,
    bmi: null as number | null,
  });
  const [weightForm, setWeightForm] = useState({
    weightKg: '',
    heightCm: String(settings.heightCm),
    targetWeightKg: String(settings.targetWeightKg),
    date,
    notes: '',
  });

  // Fitness state
  const [workouts, setWorkouts] = useState<WorkoutItem[]>([]);
  const [fitnessSummary, setFitnessSummary] = useState({ sessions: 0, totalMinutes: 0, totalCalories: 0 });
  const [fitnessChart, setFitnessChart] = useState<Array<{ date: string; minutes: number }>>([]);
  const [workoutForm, setWorkoutForm] = useState({
    title: '',
    category: 'Cardio',
    durationMinutes: '30',
    caloriesBurned: '',
    date,
    notes: '',
  });

  // Nutrition & Water state
  const [todayMeals, setTodayMeals] = useState<MealItem[]>([]);
  const [waterMl, setWaterMl] = useState(0);
  const [waterGoal, setWaterGoal] = useState(settings.dailyWaterGoalMl);
  const [mealForm, setMealForm] = useState({
    mealType: 'breakfast' as 'breakfast' | 'lunch' | 'dinner' | 'snack',
    name: '',
    calories: '',
    date,
    notes: '',
  });

  const loadAll = useCallback(async () => {
    const [hRes, fRes, nRes] = await Promise.all([
      apiRequest<{
        records: WeightRecordItem[];
        chartData: Array<{ date: string; weightKg: number; targetKg: number }>;
        latestWeightKg: number | null;
        heightCm: number;
        targetWeightKg: number;
        bmi: number | null;
      }>('/api/health'),
      apiRequest<{
        workouts: WorkoutItem[];
        weeklySummary: { sessions: number; totalMinutes: number; totalCalories: number };
        weeklyChart: Array<{ date: string; minutes: number }>;
      }>('/api/fitness'),
      apiRequest<{
        todayMeals: MealItem[];
        todayWater: { amountMl: number };
        dailyWaterGoalMl: number;
      }>(`/api/nutrition?date=${date}`),
    ]);

    setWeightRecords(hRes.records);
    setWeightChart(hRes.chartData);
    setWeightMeta({
      latestWeightKg: hRes.latestWeightKg,
      heightCm: hRes.heightCm,
      targetWeightKg: hRes.targetWeightKg,
      bmi: hRes.bmi,
    });
    setWorkouts(fRes.workouts);
    setFitnessSummary(fRes.weeklySummary);
    setFitnessChart(fRes.weeklyChart);
    setTodayMeals(nRes.todayMeals);
    setWaterMl(nRes.todayWater.amountMl);
    setWaterGoal(nRes.dailyWaterGoalMl);
  }, [date]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLogWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/health/weight', {
      method: 'POST',
      body: JSON.stringify({
        weightKg: Number(weightForm.weightKg),
        heightCm: weightForm.heightCm ? Number(weightForm.heightCm) : undefined,
        targetWeightKg: weightForm.targetWeightKg ? Number(weightForm.targetWeightKg) : undefined,
        date: weightForm.date,
        notes: weightForm.notes,
      }),
    });
    setWeightForm({ ...weightForm, weightKg: '', notes: '' });
    await loadAll();
  };

  const handleLogWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/fitness', {
      method: 'POST',
      body: JSON.stringify({
        title: workoutForm.title,
        category: workoutForm.category,
        durationMinutes: Number(workoutForm.durationMinutes),
        caloriesBurned: workoutForm.caloriesBurned ? Number(workoutForm.caloriesBurned) : undefined,
        date: workoutForm.date,
        notes: workoutForm.notes,
      }),
    });
    setWorkoutForm({ ...workoutForm, title: '', caloriesBurned: '', notes: '' });
    await loadAll();
  };

  const handleLogMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/nutrition/meals', {
      method: 'POST',
      body: JSON.stringify({
        mealType: mealForm.mealType,
        name: mealForm.name,
        calories: mealForm.calories ? Number(mealForm.calories) : undefined,
        date,
        notes: mealForm.notes,
      }),
    });
    setMealForm({ ...mealForm, name: '', calories: '', notes: '' });
    await loadAll();
  };

  const handleWaterDelta = async (deltaMl: number) => {
    await apiRequest('/api/nutrition/water', {
      method: 'PUT',
      body: JSON.stringify({ date, deltaMl }),
    });
    await loadAll();
  };

  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, waterGoal)) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#101827] dark:text-white">
            {t.health.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.health.subtitle}
          </p>
        </div>

        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-sm"
        />
      </div>

      <div className="flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-[#1B2638] p-1 border border-slate-200 dark:border-slate-800 w-fit">
        {(['weight', 'fitness', 'nutrition'] as const).map((key) => (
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
            {t.health.tabs[key]}
          </button>
        ))}
      </div>

      {/* WEIGHT TAB */}
      {tab === 'weight' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.health.currentWeight}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#16A37A]">
                {weightMeta.latestWeightKg !== null ? `${weightMeta.latestWeightKg} kg` : '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.health.targetWeight}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#D6A84B]">
                {weightMeta.targetWeightKg} kg
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.health.bmi}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#101827] dark:text-white">
                {weightMeta.bmi !== null ? weightMeta.bmi : '—'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleLogWeight} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3 h-fit">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#16A37A]" />
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.health.logWeight}</h2>
              </div>
              <input
                type="number"
                step="0.1"
                min="20"
                required
                placeholder="Weight (kg)"
                value={weightForm.weightKg}
                onChange={(e) => setWeightForm({ ...weightForm, weightKg: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder={t.health.height}
                  value={weightForm.heightCm}
                  onChange={(e) => setWeightForm({ ...weightForm, heightCm: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Target (kg)"
                  value={weightForm.targetWeightKg}
                  onChange={(e) => setWeightForm({ ...weightForm, targetWeightKg: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
              </div>
              <input
                type="date"
                value={weightForm.date}
                onChange={(e) => setWeightForm({ ...weightForm, date: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <input
                type="text"
                placeholder={t.finance.notes}
                value={weightForm.notes}
                onChange={(e) => setWeightForm({ ...weightForm, notes: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
                {t.health.logWeight}
              </button>
            </form>

            <div className="lg:col-span-2 space-y-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white mb-4">Weight Progress</h2>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={weightChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#273549' : '#e2e8f0'} />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="weightKg" name="Weight (kg)" stroke="#16A37A" strokeWidth={2.5} dot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 divide-y divide-slate-100 dark:divide-slate-800">
                {weightRecords.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-4">{t.finance.noRecords}</p>
                ) : (
                  weightRecords.map((r) => (
                    <div key={r._id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <span className="font-mono font-semibold text-[#101827] dark:text-white">{r.weightKg} kg</span>
                        <span className="ml-2 text-xs text-slate-500">{r.date} {r.notes ? `· ${r.notes}` : ''}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/health/weight/${r._id}`, { method: 'DELETE' });
                          await loadAll();
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-500"
                        aria-label="Delete weight record"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FITNESS TAB */}
      {tab === 'fitness' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Weekly Sessions</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#101827] dark:text-white">{fitnessSummary.sessions}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t.health.weeklyMinutes}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#16A37A]">{fitnessSummary.totalMinutes} min</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Weekly Calories</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#D6A84B]">{fitnessSummary.totalCalories} kcal</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleLogWorkout} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3 h-fit">
              <div className="flex items-center gap-2">
                <Dumbbell className="h-4 w-4 text-[#16A37A]" />
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.health.logWorkout}</h2>
              </div>
              <input
                required
                placeholder="Workout title"
                value={workoutForm.title}
                onChange={(e) => setWorkoutForm({ ...workoutForm, title: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <select
                value={workoutForm.category}
                onChange={(e) => setWorkoutForm({ ...workoutForm, category: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              >
                <option value="Cardio">Cardio</option>
                <option value="Strength">Strength</option>
                <option value="Walking">Walking</option>
                <option value="Football">Football</option>
                <option value="Mobility">Mobility</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Minutes"
                  value={workoutForm.durationMinutes}
                  onChange={(e) => setWorkoutForm({ ...workoutForm, durationMinutes: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Calories (opt)"
                  value={workoutForm.caloriesBurned}
                  onChange={(e) => setWorkoutForm({ ...workoutForm, caloriesBurned: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
              </div>
              <input
                type="date"
                value={workoutForm.date}
                onChange={(e) => setWorkoutForm({ ...workoutForm, date: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
                {t.health.logWorkout}
              </button>
            </form>

            <div className="lg:col-span-2 space-y-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white mb-4">7-Day Activity (Minutes)</h2>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={fitnessChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#273549' : '#e2e8f0'} />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                      <YAxis tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                      <Tooltip />
                      <Bar dataKey="minutes" name="Minutes" fill="#16A37A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 divide-y divide-slate-100 dark:divide-slate-800">
                {workouts.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-4">{t.finance.noRecords}</p>
                ) : (
                  workouts.map((w) => (
                    <div key={w._id} className="flex items-center justify-between py-3 text-sm">
                      <div>
                        <div className="font-medium text-[#101827] dark:text-white">{w.title}</div>
                        <div className="text-xs text-slate-500">{w.date} · {w.category} · {w.durationMinutes} min {w.caloriesBurned ? `· ${w.caloriesBurned} kcal` : ''}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/fitness/${w._id}`, { method: 'DELETE' });
                          await loadAll();
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-500"
                        aria-label="Delete workout"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NUTRITION & WATER TAB */}
      {tab === 'nutrition' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Water Tracker + Add Meal */}
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Droplets className="h-5 w-5 text-sky-500" />
                  <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.health.waterToday}</h2>
                </div>
                <span className="font-mono text-sm font-bold text-sky-500">{waterPct}%</span>
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#101827] dark:text-white">
                {waterMl} <span className="text-sm font-normal text-slate-500">/ {waterGoal} ml</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-sky-500 transition-all" style={{ width: `${waterPct}%` }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleWaterDelta(250)}
                  className="min-h-[42px] rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 text-xs font-semibold hover:bg-sky-500/25"
                >
                  {t.health.addGlass}
                </button>
                <button
                  type="button"
                  onClick={() => handleWaterDelta(500)}
                  className="min-h-[42px] rounded-xl bg-sky-500 text-white text-xs font-semibold hover:bg-sky-600"
                >
                  {t.health.addBottle}
                </button>
              </div>
            </div>

            <form onSubmit={handleLogMeal} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Utensils className="h-4 w-4 text-[#D6A84B]" />
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.health.logMeal}</h2>
              </div>
              <select
                value={mealForm.mealType}
                onChange={(e) => setMealForm({ ...mealForm, mealType: e.target.value as 'breakfast' | 'lunch' | 'dinner' | 'snack' })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              >
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
                <option value="snack">Snack</option>
              </select>
              <input
                required
                placeholder="Meal description"
                value={mealForm.name}
                onChange={(e) => setMealForm({ ...mealForm, name: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <input
                type="number"
                min="0"
                placeholder="Calories (optional)"
                value={mealForm.calories}
                onChange={(e) => setMealForm({ ...mealForm, calories: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
              />
              <input
                type="text"
                placeholder={t.finance.notes}
                value={mealForm.notes}
                onChange={(e) => setMealForm({ ...mealForm, notes: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
                {t.health.logMeal}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white mb-4">
              Meals for {date}
            </h2>
            {todayMeals.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">{t.finance.noRecords}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayMeals.map((m) => (
                  <div key={m._id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <div className="font-medium text-[#101827] dark:text-white">{m.name}</div>
                      <div className="text-xs text-slate-500 capitalize">
                        {m.mealType} {m.calories ? `· ${m.calories} kcal` : ''} {m.notes ? `· ${m.notes}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/nutrition/meals/${m._id}`, { method: 'DELETE' });
                        await loadAll();
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-500"
                      aria-label="Delete meal"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
