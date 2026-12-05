import { Router, type Response } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { getMogadishuDate, getMogadishuMonth, getPastDatesMogadishu, resolveTimezone } from '../utils/timezone.ts';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  const [
    wallets,
    incomes,
    expenses,
    savings,
    debts,
    tasks,
    prayers,
    tasbihs,
    weights,
    workouts,
    waterRecords,
    goals,
    settings,
  ] = await Promise.all([
    db.find('Wallets', { userId }),
    db.find('Income', { userId }),
    db.find('Expenses', { userId }),
    db.find('Savings', { userId }),
    db.find('Debts', { userId }),
    db.find('DailyTasks', { userId }),
    db.find('PrayerRecords', { userId }),
    db.find('TasbihRecords', { userId }),
    db.find('WeightRecords', { userId }),
    db.find('Workouts', { userId }),
    db.find('WaterRecords', { userId }),
    db.find('Goals', { userId }),
    db.findOne('Settings', { userId }),
  ]);

  const tz = resolveTimezone(settings?.timezone || req.headers['x-timezone']);
  const today = getMogadishuDate(new Date(), tz);
  const month = getMogadishuMonth(new Date(), tz);
  const last7 = getPastDatesMogadishu(7, tz);

  const sumByCurrency = <T extends { currency: string }>(
    list: T[],
    getter: (item: T) => number
  ): Record<string, number> => {
    const totals: Record<string, number> = { USD: 0, SOS: 0 };
    for (const item of list) {
      totals[item.currency] = Math.round(((totals[item.currency] || 0) + getter(item)) * 100) / 100;
    }
    return totals;
  };

  const totalBalance = sumByCurrency(wallets, (w) => w.balance);
  const monthlyIncome = sumByCurrency(
    incomes.filter((i) => i.date.startsWith(month)),
    (i) => i.amount
  );
  const monthlyExpenses = sumByCurrency(
    expenses.filter((e) => e.date.startsWith(month)),
    (e) => e.amount
  );
  const totalSavings = sumByCurrency(savings, (s) => s.savedAmount);

  const owedToMe = sumByCurrency(
    debts.filter((d) => d.direction === 'owed_to_me' && d.status !== 'settled'),
    (d) => Math.max(0, d.totalAmount - d.paidAmount)
  );
  const iOwe = sumByCurrency(
    debts.filter((d) => d.direction === 'i_owe' && d.status !== 'settled'),
    (d) => Math.max(0, d.totalAmount - d.paidAmount)
  );

  const preferredCurrency = settings?.preferredCurrency ?? 'USD';
  const chartSeries = last7.map((d) => {
    const inc = incomes
      .filter((i) => i.date === d && i.currency === preferredCurrency)
      .reduce((s, i) => s + i.amount, 0);
    const exp = expenses
      .filter((e) => e.date === d && e.currency === preferredCurrency)
      .reduce((s, e) => s + e.amount, 0);
    return {
      date: d.slice(5),
      income: Math.round(inc * 100) / 100,
      expense: Math.round(exp * 100) / 100,
    };
  });

  const todayTasks = tasks.filter((t) => t.dueDate === today || !t.completed);
  const completedTasksToday = tasks.filter((t) => t.dueDate === today && t.completed).length;
  const totalTasksToday = tasks.filter((t) => t.dueDate === today).length;

  const rawTodayPrayer = prayers.find((p) => p.date === today);
  const todayPrayer = {
    fajr: Boolean(rawTodayPrayer?.fajr),
    dhuhr: Boolean(rawTodayPrayer?.dhuhr),
    asr: Boolean(rawTodayPrayer?.asr),
    maghrib: Boolean(rawTodayPrayer?.maghrib),
    isha: Boolean(rawTodayPrayer?.isha),
    fajrMasjid: Boolean(rawTodayPrayer?.fajr && rawTodayPrayer?.fajrMasjid),
    dhuhrMasjid: Boolean(rawTodayPrayer?.dhuhr && rawTodayPrayer?.dhuhrMasjid),
    asrMasjid: Boolean(rawTodayPrayer?.asr && rawTodayPrayer?.asrMasjid),
    maghribMasjid: Boolean(rawTodayPrayer?.maghrib && rawTodayPrayer?.maghribMasjid),
    ishaMasjid: Boolean(rawTodayPrayer?.isha && rawTodayPrayer?.ishaMasjid),
  };
  const prayersCompletedToday = [
    todayPrayer.fajr,
    todayPrayer.dhuhr,
    todayPrayer.asr,
    todayPrayer.maghrib,
    todayPrayer.isha,
  ].filter(Boolean).length;
  const masjidPrayersToday = [
    todayPrayer.fajrMasjid,
    todayPrayer.dhuhrMasjid,
    todayPrayer.asrMasjid,
    todayPrayer.maghribMasjid,
    todayPrayer.ishaMasjid,
  ].filter(Boolean).length;

  const todayTasbihCount = tasbihs
    .filter((t) => t.date === today)
    .reduce((s, t) => s + t.count, 0);

  const sortedWeights = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const latestWeight = sortedWeights[sortedWeights.length - 1] || null;
  const last7Set = new Set(last7);
  const weeklyWorkouts = workouts.filter((w) => last7Set.has(w.date));
  const todayWater = waterRecords.find((w) => w.date === today);

  res.json({
    today,
    month,
    timezone: tz,
    preferredCurrency,
    exchangeRateSosPerUsd: settings?.exchangeRateSosPerUsd ?? 27000,
    finance: {
      totalBalance,
      monthlyIncome,
      monthlyExpenses,
      totalSavings,
      owedToMe,
      iOwe,
      wallets,
      chartSeries,
    },
    tasks: {
      pendingCount: tasks.filter((t) => !t.completed).length,
      completedToday: completedTasksToday,
      totalToday: totalTasksToday,
      items: todayTasks.slice(0, 5),
    },
    worship: {
      prayersCompletedToday,
      masjidPrayersToday,
      todayPrayer,
      todayTasbihCount,
      dailyTasbihTarget: settings?.dailyTasbihTarget ?? 100,
    },
    health: {
      latestWeightKg: latestWeight?.weightKg ?? null,
      targetWeightKg: settings?.targetWeightKg ?? 72,
      weeklyWorkoutMinutes: weeklyWorkouts.reduce((s, w) => s + w.durationMinutes, 0),
      weeklyWorkoutCount: weeklyWorkouts.length,
      todayWaterMl: todayWater?.amountMl ?? 0,
      dailyWaterGoalMl: settings?.dailyWaterGoalMl ?? 2500,
    },
    goals: goals.slice(0, 4),
  });
});

export default router;
