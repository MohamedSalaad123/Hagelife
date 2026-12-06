import { Router, type Response } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import type { NotificationPreferences } from '../models/schemas.ts';
import { ensureUserDefaults } from './auth.ts';
import { computePrayerTimesForDate } from '../utils/prayerTimes.ts';
import { getMogadishuDate, isValidDateStr, resolveTimezone } from '../utils/timezone.ts';
import { asEnum, asRequiredString, asString, sanitizePlainObject } from '../utils/validate.ts';

const router = Router();
router.use(requireAuth);

export interface AppNotificationItem {
  id: string;
  category: 'worship' | 'finance' | 'life' | 'health' | 'custom';
  priority: 'high' | 'medium' | 'low';
  titleEn: string;
  titleSo: string;
  messageEn: string;
  messageSo: string;
  actionPath: string;
  createdAt: string;
  isRead: boolean;
  source: 'smart' | 'reminder';
  reminderId?: string;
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

function mergePrefs(raw?: Partial<NotificationPreferences>): NotificationPreferences {
  return {
    enabled: raw?.enabled ?? DEFAULT_PREFS.enabled,
    browserPushEnabled: raw?.browserPushEnabled ?? DEFAULT_PREFS.browserPushEnabled,
    worship: raw?.worship ?? DEFAULT_PREFS.worship,
    finance: raw?.finance ?? DEFAULT_PREFS.finance,
    life: raw?.life ?? DEFAULT_PREFS.life,
    health: raw?.health ?? DEFAULT_PREFS.health,
    waterIntervalHours:
      typeof raw?.waterIntervalHours === 'number' && Number.isFinite(raw.waterIntervalHours)
        ? Math.max(0, Math.min(12, Math.round(raw.waterIntervalHours)))
        : DEFAULT_PREFS.waterIntervalHours,
  };
}

function getCurrentTimeHHMM(timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

router.get('/', async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  await ensureUserDefaults(userId);

  const [
    settings,
    prayers,
    tasbihs,
    qurans,
    tasks,
    habits,
    goals,
    debts,
    savings,
    waters,
    reminders,
  ] = await Promise.all([
    db.findOne('Settings', { userId }),
    db.find('PrayerRecords', { userId }),
    db.find('TasbihRecords', { userId }),
    db.find('QuranRecords', { userId }),
    db.find('DailyTasks', { userId }),
    db.find('Habits', { userId }),
    db.find('Goals', { userId }),
    db.find('Debts', { userId }),
    db.find('Savings', { userId }),
    db.find('WaterRecords', { userId }),
    db.find('Reminders', { userId }),
  ]);

  const tz = resolveTimezone(settings?.timezone || req.headers['x-timezone']);
  const today = getMogadishuDate(new Date(), tz);
  const currentTime = getCurrentTimeHHMM(tz);
  const prefs = mergePrefs(settings?.notificationPrefs);
  const readSet = new Set(settings?.readNotificationKeys || []);
  const dismissedSet = new Set(settings?.dismissedNotificationKeys || []);

  const items: AppNotificationItem[] = [];
  const pushItem = (item: Omit<AppNotificationItem, 'isRead'>) => {
    if (dismissedSet.has(item.id)) return;
    items.push({ ...item, isRead: readSet.has(item.id) });
  };

  if (prefs.enabled) {
    // 1. Custom scheduled reminders that are due today at or before currentTime
    for (const rem of reminders) {
      if (!rem.enabled) continue;
      if (rem.repeat === 'once' && rem.date && rem.date !== today) continue;
      if (rem.time <= currentTime) {
        pushItem({
          id: `${today}:reminder:${rem._id}`,
          category: rem.category,
          priority: 'high',
          titleEn: rem.title,
          titleSo: rem.title,
          messageEn: rem.message || `Scheduled reminder at ${rem.time}`,
          messageSo: rem.message || `Xasuusin la qorsheeyay saacadda ${rem.time}`,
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
          createdAt: `${today}T${rem.time}:00`,
          source: 'reminder',
          reminderId: rem._id,
        });
      }
    }

    // 2. Worship & Adhan prayer-time notifications
    if (prefs.worship) {
      const todayPrayer = prayers.find((p) => p.date === today);
      const prayerNames = [
        { key: 'fajr' as const, en: 'Fajr', so: 'Subax', ar: 'الفجر' },
        { key: 'dhuhr' as const, en: 'Dhuhr', so: 'Duhur', ar: 'الظهر' },
        { key: 'asr' as const, en: 'Asr', so: 'Casar', ar: 'العصر' },
        { key: 'maghrib' as const, en: 'Maghrib', so: 'Maqrib', ar: 'المغرب' },
        { key: 'isha' as const, en: 'Isha', so: 'Cishe', ar: 'العشاء' },
      ];

      const adhanEnabled = settings?.adhanPrefs?.enabled !== false;
      if (adhanEnabled) {
        const schedule = computePrayerTimesForDate(today, tz, settings?.prayerLocation);
        for (const p of prayerNames) {
          const prayerAdhanOn = settings?.adhanPrefs?.[p.key] !== false;
          const prayerTime = schedule.times[p.key];
          if (prayerAdhanOn && prayerTime <= currentTime && !todayPrayer?.[p.key]) {
            pushItem({
              id: `${today}:worship:adhan:${p.key}`,
              category: 'worship',
              priority: 'high',
              titleEn: `Adhan · ${p.en} Prayer Time (${prayerTime})`,
              titleSo: `Aadaan · Xilligii Salaadda ${p.so} (${prayerTime})`,
              messageEn: `Hayya 'ala-s-Salah — ${schedule.location.city} · Tap to mark prayer completed.`,
              messageSo: `Allahu Akbar — Waqtigii salaadda ${p.so} (${schedule.location.city}) waa soo galay.`,
              actionPath: '/worship?tab=prayers',
              createdAt: `${today}T${prayerTime}:00`,
              source: 'smart',
            });
          }
        }
      }

      const remainingPrayers = prayerNames.filter((p) => !todayPrayer?.[p.key]);
      if (remainingPrayers.length > 0) {
        pushItem({
          id: `${today}:worship:prayers:${remainingPrayers.length}`,
          category: 'worship',
          priority: 'high',
          titleEn: `${remainingPrayers.length} daily prayer${remainingPrayers.length > 1 ? 's' : ''} remaining today`,
          titleSo: `${remainingPrayers.length} saladood ayaa maanta kuu dhiman`,
          messageEn: `Pending: ${remainingPrayers.map((p) => p.en).join(', ')}`,
          messageSo: `Kuwa dhiman: ${remainingPrayers.map((p) => p.so).join(', ')}`,
          actionPath: '/worship?tab=prayers',
          createdAt: `${today}T06:00:00`,
          source: 'smart',
        });
      }

      const todayTasbih = tasbihs.filter((t) => t.date === today).reduce((s, t) => s + t.count, 0);
      const tasbihTarget = settings?.dailyTasbihTarget ?? 100;
      if (todayTasbih < tasbihTarget) {
        const left = tasbihTarget - todayTasbih;
        pushItem({
          id: `${today}:worship:tasbih`,
          category: 'worship',
          priority: 'low',
          titleEn: `Daily Tasbih: ${left} remaining`,
          titleSo: `Tasbiixda maanta: ${left} ayaa dhiman`,
          messageEn: `You have completed ${todayTasbih}/${tasbihTarget} Dhikr counts today.`,
          messageSo: `Waxaad maanta dhammaysay ${todayTasbih}/${tasbihTarget} tasbiix.`,
          actionPath: '/worship',
          createdAt: `${today}T07:00:00`,
          source: 'smart',
        });
      }

      const todayQuran = qurans.find((q) => q.date === today);
      const quranGoal = settings?.dailyQuranGoalPages ?? 4;
      const pagesRead = todayQuran?.pagesRead ?? 0;
      if (pagesRead < quranGoal || !todayQuran?.morningAdhkar || !todayQuran?.eveningAdhkar) {
        pushItem({
          id: `${today}:worship:quran_adhkar`,
          category: 'worship',
          priority: 'medium',
          titleEn: 'Quran & Adhkar check-in',
          titleSo: 'Xasuusinta Qur’aanka & Adkaarta',
          messageEn: `Quran: ${pagesRead}/${quranGoal} pages · Adhkar: ${
            todayQuran?.morningAdhkar ? 'Morning ✓' : 'Morning pending'
          }, ${todayQuran?.eveningAdhkar ? 'Evening ✓' : 'Evening pending'}`,
          messageSo: `Qur’aan: ${pagesRead}/${quranGoal} bog · Adkaar: ${
            todayQuran?.morningAdhkar ? 'Subax ✓' : 'Subax dhiman'
          }, ${todayQuran?.eveningAdhkar ? 'Galab ✓' : 'Galab dhiman'}`,
          actionPath: '/worship',
          createdAt: `${today}T08:00:00`,
          source: 'smart',
        });
      }
    }

    // 3. Daily Life notifications (Tasks, Habits, Goals)
    if (prefs.life) {
      const overdueTasks = tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < today);
      if (overdueTasks.length > 0) {
        pushItem({
          id: `${today}:life:overdue_tasks:${overdueTasks.length}`,
          category: 'life',
          priority: 'high',
          titleEn: `${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''}`,
          titleSo: `${overdueTasks.length} hawl oo waqtigoodii dhaafay`,
          messageEn: overdueTasks.slice(0, 2).map((t) => t.title).join(' · '),
          messageSo: overdueTasks.slice(0, 2).map((t) => t.title).join(' · '),
          actionPath: '/life',
          createdAt: `${today}T08:30:00`,
          source: 'smart',
        });
      }

      const dueTodayTasks = tasks.filter((t) => !t.completed && t.dueDate === today);
      if (dueTodayTasks.length > 0) {
        pushItem({
          id: `${today}:life:today_tasks:${dueTodayTasks.length}`,
          category: 'life',
          priority: 'medium',
          titleEn: `${dueTodayTasks.length} task${dueTodayTasks.length > 1 ? 's' : ''} due today`,
          titleSo: `${dueTodayTasks.length} hawl oo maanta ku eg`,
          messageEn: dueTodayTasks.slice(0, 2).map((t) => t.title).join(' · '),
          messageSo: dueTodayTasks.slice(0, 2).map((t) => t.title).join(' · '),
          actionPath: '/life',
          createdAt: `${today}T09:00:00`,
          source: 'smart',
        });
      }

      const pendingHabits = habits.filter((h) => !(h.completedDates || []).includes(today));
      if (pendingHabits.length > 0) {
        pushItem({
          id: `${today}:life:habits:${pendingHabits.length}`,
          category: 'life',
          priority: 'low',
          titleEn: `${pendingHabits.length} daily habit${pendingHabits.length > 1 ? 's' : ''} to complete`,
          titleSo: `${pendingHabits.length} caado oo maanta kuu dhiman`,
          messageEn: pendingHabits.slice(0, 3).map((h) => h.title).join(' · '),
          messageSo: pendingHabits.slice(0, 3).map((h) => h.title).join(' · '),
          actionPath: '/life',
          createdAt: `${today}T10:00:00`,
          source: 'smart',
        });
      }

      const goalThreshold = addDays(today, 3);
      const urgentGoals = goals.filter((g) => !g.completed && g.deadline && g.deadline <= goalThreshold);
      if (urgentGoals.length > 0) {
        pushItem({
          id: `${today}:life:goals:${urgentGoals.length}`,
          category: 'life',
          priority: 'medium',
          titleEn: `${urgentGoals.length} goal deadline approaching`,
          titleSo: `${urgentGoals.length} hadaf oo waqtigoodii soo dhow yahay`,
          messageEn: urgentGoals.slice(0, 2).map((g) => `${g.title} (${g.deadline})`).join(' · '),
          messageSo: urgentGoals.slice(0, 2).map((g) => `${g.title} (${g.deadline})`).join(' · '),
          actionPath: '/life',
          createdAt: `${today}T10:30:00`,
          source: 'smart',
        });
      }
    }

    // 4. Finance notifications (Debts & Savings deadlines)
    if (prefs.finance) {
      const debtThreshold = addDays(today, 3);
      const dueDebts = debts.filter(
        (d) => d.status !== 'settled' && d.dueDate && d.dueDate <= debtThreshold
      );
      for (const d of dueDebts.slice(0, 5)) {
        const remaining = Math.max(0, Math.round((d.totalAmount - d.paidAmount) * 100) / 100);
        const isOverdue = (d.dueDate || '') < today;
        pushItem({
          id: `${today}:finance:debt:${d._id}`,
          category: 'finance',
          priority: isOverdue ? 'high' : 'medium',
          titleEn: isOverdue
            ? `Overdue debt: ${d.personName}`
            : `Debt due ${d.dueDate === today ? 'today' : `on ${d.dueDate}`}: ${d.personName}`,
          titleSo: isOverdue
            ? `Dayn waqtigeedii dhaafay: ${d.personName}`
            : `Dayn xilligeedii soo dhow yahay (${d.dueDate}): ${d.personName}`,
          messageEn: `${d.direction === 'i_owe' ? 'You owe' : 'Owed to you'} ${remaining} ${d.currency}`,
          messageSo: `${d.direction === 'i_owe' ? 'Waxaa lagugu leeyahay' : 'Waxaa laguu hayaa'} ${remaining} ${d.currency}`,
          actionPath: '/finance?tab=debts',
          createdAt: `${today}T09:30:00`,
          source: 'smart',
        });
      }

      const savingsThreshold = addDays(today, 7);
      const nearingSavings = savings.filter(
        (s) => s.targetDate && s.targetDate <= savingsThreshold && s.savedAmount < s.targetAmount
      );
      if (nearingSavings.length > 0) {
        pushItem({
          id: `${today}:finance:savings:${nearingSavings.length}`,
          category: 'finance',
          priority: 'low',
          titleEn: `${nearingSavings.length} savings target${nearingSavings.length > 1 ? 's' : ''} nearing due date`,
          titleSo: `${nearingSavings.length} hadaf kayd oo waqtigiisii soo dhow yahay`,
          messageEn: nearingSavings.slice(0, 2).map((s) => `${s.title} (${s.savedAmount}/${s.targetAmount} ${s.currency})`).join(' · '),
          messageSo: nearingSavings.slice(0, 2).map((s) => `${s.title} (${s.savedAmount}/${s.targetAmount} ${s.currency})`).join(' · '),
          actionPath: '/finance?tab=savings',
          createdAt: `${today}T11:00:00`,
          source: 'smart',
        });
      }
    }

    // 5. Health & Hydration notifications
    if (prefs.health) {
      const todayWater = waters.find((w) => w.date === today);
      const waterMl = todayWater?.amountMl ?? 0;
      const waterGoal = settings?.dailyWaterGoalMl ?? 2500;
      if (waterMl < waterGoal) {
        const remainingMl = waterGoal - waterMl;
        pushItem({
          id: `${today}:health:water`,
          category: 'health',
          priority: 'low',
          titleEn: `Hydration reminder: ${remainingMl} ml to go`,
          titleSo: `Xasuusinta biyaha: ${remainingMl} ml ayaa dhiman`,
          messageEn: `You drank ${waterMl} ml out of your ${waterGoal} ml daily target.`,
          messageSo: `Maanta waxaad cabtay ${waterMl} ml oo ka mid ah hadafkaaga ${waterGoal} ml.`,
          actionPath: '/health',
          createdAt: `${today}T11:30:00`,
          source: 'smart',
        });
      }
    }
  }

  const priorityRank = { high: 0, medium: 1, low: 2 };
  items.sort((a, b) => {
    if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
    if (priorityRank[a.priority] !== priorityRank[b.priority]) {
      return priorityRank[a.priority] - priorityRank[b.priority];
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  const sortedReminders = [...reminders].sort((a, b) => a.time.localeCompare(b.time));

  res.json({
    today,
    timezone: tz,
    unreadCount: items.filter((i) => !i.isRead).length,
    notifications: items,
    reminders: sortedReminders,
    preferences: prefs,
  });
});

router.post('/read', async (req: AuthRequest, res: Response) => {
  try {
    await ensureUserDefaults(req.userId!);
    const settings = await db.findOne('Settings', { userId: req.userId! });
    if (!settings) {
      res.status(404).json({ error: 'Settings not found' });
      return;
    }

    const body = sanitizePlainObject<{ id?: string; ids?: string[] }>(req.body);
    const existing = new Set(settings.readNotificationKeys || []);
    if (typeof body.id === 'string' && body.id.trim()) {
      existing.add(body.id.trim().slice(0, 160));
    }
    if (Array.isArray(body.ids)) {
      for (const id of body.ids) {
        if (typeof id === 'string' && id.trim()) {
          existing.add(id.trim().slice(0, 160));
        }
      }
    }

    const updatedKeys = Array.from(existing).slice(-250);
    await db.updateById('Settings', settings._id, req.userId!, {
      readNotificationKeys: updatedKeys,
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true, readCount: updatedKeys.length });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/dismiss', async (req: AuthRequest, res: Response) => {
  try {
    await ensureUserDefaults(req.userId!);
    const settings = await db.findOne('Settings', { userId: req.userId! });
    if (!settings) {
      res.status(404).json({ error: 'Settings not found' });
      return;
    }

    const body = sanitizePlainObject<{ id?: string; ids?: string[] }>(req.body);
    const existing = new Set(settings.dismissedNotificationKeys || []);
    if (typeof body.id === 'string' && body.id.trim()) {
      existing.add(body.id.trim().slice(0, 160));
    }
    if (Array.isArray(body.ids)) {
      for (const id of body.ids) {
        if (typeof id === 'string' && id.trim()) {
          existing.add(id.trim().slice(0, 160));
        }
      }
    }

    const updatedKeys = Array.from(existing).slice(-250);
    await db.updateById('Settings', settings._id, req.userId!, {
      dismissedNotificationKeys: updatedKeys,
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/preferences', async (req: AuthRequest, res: Response) => {
  try {
    await ensureUserDefaults(req.userId!);
    const settings = await db.findOne('Settings', { userId: req.userId! });
    if (!settings) {
      res.status(404).json({ error: 'Settings not found' });
      return;
    }

    const body = sanitizePlainObject<Partial<NotificationPreferences>>(req.body);
    const current = mergePrefs(settings.notificationPrefs);
    const nextPrefs: NotificationPreferences = {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      browserPushEnabled:
        typeof body.browserPushEnabled === 'boolean' ? body.browserPushEnabled : current.browserPushEnabled,
      worship: typeof body.worship === 'boolean' ? body.worship : current.worship,
      finance: typeof body.finance === 'boolean' ? body.finance : current.finance,
      life: typeof body.life === 'boolean' ? body.life : current.life,
      health: typeof body.health === 'boolean' ? body.health : current.health,
      waterIntervalHours:
        typeof body.waterIntervalHours === 'number' && Number.isFinite(body.waterIntervalHours)
          ? Math.max(0, Math.min(12, Math.round(body.waterIntervalHours)))
          : current.waterIntervalHours,
    };

    await db.updateById('Settings', settings._id, req.userId!, {
      notificationPrefs: nextPrefs,
      updatedAt: new Date().toISOString(),
    });
    res.json({ preferences: nextPrefs });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/reminders', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      title?: string;
      message?: string;
      category?: string;
      time?: string;
      repeat?: string;
      date?: string;
      enabled?: boolean;
    }>(req.body);

    const title = asRequiredString(body.title, 'Reminder title', 120);
    const message = asString(body.message, 250);
    const category = asEnum(
      body.category || 'custom',
      ['worship', 'finance', 'life', 'health', 'custom'] as const,
      'category'
    );
    const time = asRequiredString(body.time, 'Time', 5);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      res.status(400).json({ error: 'Time must be in HH:mm format' });
      return;
    }
    const repeat = asEnum(body.repeat || 'daily', ['daily', 'once'] as const, 'repeat');
    const date = body.date && isValidDateStr(body.date) ? body.date : undefined;

    const created = await db.insert('Reminders', {
      userId: req.userId!,
      title,
      message,
      category,
      time,
      repeat,
      date,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ reminder: created });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/reminders/:id', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      title?: string;
      message?: string;
      category?: string;
      time?: string;
      repeat?: string;
      date?: string;
      enabled?: boolean;
      lastTriggeredDate?: string;
    }>(req.body);

    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = asRequiredString(body.title, 'Reminder title', 120);
    if (body.message !== undefined) updates.message = asString(body.message, 250);
    if (body.category !== undefined) {
      updates.category = asEnum(
        body.category,
        ['worship', 'finance', 'life', 'health', 'custom'] as const,
        'category'
      );
    }
    if (body.time !== undefined) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) {
        res.status(400).json({ error: 'Time must be in HH:mm format' });
        return;
      }
      updates.time = body.time;
    }
    if (body.repeat !== undefined) updates.repeat = asEnum(body.repeat, ['daily', 'once'] as const, 'repeat');
    if (body.date !== undefined) updates.date = isValidDateStr(body.date) ? body.date : undefined;
    if (typeof body.enabled === 'boolean') updates.enabled = body.enabled;
    if (body.lastTriggeredDate !== undefined && isValidDateStr(body.lastTriggeredDate)) {
      updates.lastTriggeredDate = body.lastTriggeredDate;
    }

    const updated = await db.updateById('Reminders', req.params.id, req.userId!, updates);
    if (!updated) {
      res.status(404).json({ error: 'Reminder not found' });
      return;
    }
    res.json({ reminder: updated });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.delete('/reminders/:id', async (req: AuthRequest, res: Response) => {
  const deleted = await db.deleteById('Reminders', req.params.id, req.userId!);
  if (!deleted) {
    res.status(404).json({ error: 'Reminder not found' });
    return;
  }
  res.json({ ok: true });
});

export default router;
