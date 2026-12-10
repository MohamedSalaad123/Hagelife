import fs from 'fs';
import path from 'path';
import { Router, type Response } from 'express';
import { db, type CollectionName } from '../db.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { ensureUserDefaults } from './auth.ts';
import { defaultPrayerLocationForTimezone } from '../utils/prayerTimes.ts';
import { getMogadishuDate, getPastDatesMogadishu, resolveTimezone } from '../utils/timezone.ts';
import {
  asCurrency,
  asEnum,
  asPositiveNumber,
  asString,
  sanitizePlainObject,
} from '../utils/validate.ts';

const router = Router();
router.use(requireAuth);

const USER_COLLECTIONS: CollectionName[] = [
  'Wallets',
  'Income',
  'Expenses',
  'Savings',
  'Debts',
  'DebtPayments',
  'TasbihRecords',
  'PrayerRecords',
  'QuranRecords',
  'DailyTasks',
  'Habits',
  'Goals',
  'WeightRecords',
  'Workouts',
  'Meals',
  'WaterRecords',
  'Notes',
  'Reminders',
];

router.get('/', async (req: AuthRequest, res: Response) => {
  await ensureUserDefaults(req.userId!);
  const settings = await db.findOne('Settings', { userId: req.userId! });
  res.json({ settings });
});

router.put('/', async (req: AuthRequest, res: Response) => {
  try {
    await ensureUserDefaults(req.userId!);
    const settings = await db.findOne('Settings', { userId: req.userId! });
    if (!settings) {
      res.status(404).json({ error: 'Settings not found' });
      return;
    }

    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };

    if (body.language !== undefined) updates.language = asEnum(body.language, ['en', 'so'] as const, 'language');
    if (body.theme !== undefined) updates.theme = asEnum(body.theme, ['dark', 'light'] as const, 'theme');
    if (body.timezone !== undefined) {
      const tz = resolveTimezone(body.timezone);
      updates.timezone = tz;
      await db.updateById('Users', req.userId!, null, { timezone: tz });
    }
    if (body.preferredCurrency !== undefined) updates.preferredCurrency = asCurrency(body.preferredCurrency);
    if (body.exchangeRateSosPerUsd !== undefined) updates.exchangeRateSosPerUsd = asPositiveNumber(body.exchangeRateSosPerUsd, 'Exchange rate');
    if (body.dailyTasbihTarget !== undefined) updates.dailyTasbihTarget = Math.round(asPositiveNumber(body.dailyTasbihTarget, 'Daily Tasbih target'));
    if (body.dailyQuranGoalPages !== undefined) updates.dailyQuranGoalPages = Math.round(asPositiveNumber(body.dailyQuranGoalPages, 'Daily Quran goal'));
    if (body.dailyWaterGoalMl !== undefined) updates.dailyWaterGoalMl = Math.round(asPositiveNumber(body.dailyWaterGoalMl, 'Daily water goal'));
    if (body.targetWeightKg !== undefined) updates.targetWeightKg = asPositiveNumber(body.targetWeightKg, 'Target weight');
    if (body.heightCm !== undefined) updates.heightCm = asPositiveNumber(body.heightCm, 'Height');
    if (typeof body.vibrationEnabled === 'boolean') updates.vibrationEnabled = body.vibrationEnabled;
    if (typeof body.autoLockOnLeave === 'boolean') updates.autoLockOnLeave = body.autoLockOnLeave;
    if (body.autoLockMode !== undefined) {
      updates.autoLockMode = asEnum(body.autoLockMode, ['lock', 'logout'] as const, 'autoLockMode');
    }
    if (typeof body.biometricUnlockEnabled === 'boolean') {
      if (body.biometricUnlockEnabled) {
        const user = await db.findById('Users', req.userId!);
        if (!user?.biometricCredentials || user.biometricCredentials.length === 0) {
          res.status(400).json({
            error:
              settings.language === 'so'
                ? 'Fadlan marka hore diiwaangeli suulkaaga ka hor inta aadan shidin.'
                : 'Please register your fingerprint first before enabling biometric unlock.',
          });
          return;
        }
      }
      updates.biometricUnlockEnabled = body.biometricUnlockEnabled;
    }
    if (body.prayerLocation && typeof body.prayerLocation === 'object') {
      const loc = sanitizePlainObject<Record<string, unknown>>(body.prayerLocation);
      const fallback = settings.prayerLocation || defaultPrayerLocationForTimezone(settings.timezone);
      const lat = Number(loc.latitude);
      const lng = Number(loc.longitude);
      updates.prayerLocation = {
        city: loc.city !== undefined ? asString(loc.city, 80) || fallback.city : fallback.city,
        latitude: Number.isFinite(lat) ? Math.max(-90, Math.min(90, lat)) : fallback.latitude,
        longitude: Number.isFinite(lng) ? Math.max(-180, Math.min(180, lng)) : fallback.longitude,
        method:
          loc.method !== undefined
            ? asEnum(
                loc.method,
                ['MWL', 'UmmAlQura', 'Egyptian', 'Karachi', 'ISNA', 'Moonsighting'] as const,
                'method'
              )
            : fallback.method,
      };
    }
    if (body.adhanPrefs && typeof body.adhanPrefs === 'object') {
      const rawAdhan = sanitizePlainObject<Record<string, unknown>>(body.adhanPrefs);
      const prev = settings.adhanPrefs || {
        enabled: true,
        soundEnabled: true,
        tone: 'hijaz' as const,
        volume: 0.85,
        fajr: true,
        dhuhr: true,
        asr: true,
        maghrib: true,
        isha: true,
      };
      const vol = Number(rawAdhan.volume);
      updates.adhanPrefs = {
        enabled: typeof rawAdhan.enabled === 'boolean' ? rawAdhan.enabled : prev.enabled,
        soundEnabled:
          typeof rawAdhan.soundEnabled === 'boolean' ? rawAdhan.soundEnabled : prev.soundEnabled,
        tone:
          rawAdhan.tone !== undefined
            ? asEnum(rawAdhan.tone, ['hijaz', 'fajr', 'takbir', 'custom'] as const, 'tone')
            : prev.tone,
        volume: Number.isFinite(vol) ? Math.max(0.05, Math.min(1, vol)) : prev.volume,
        fajr: typeof rawAdhan.fajr === 'boolean' ? rawAdhan.fajr : prev.fajr,
        dhuhr: typeof rawAdhan.dhuhr === 'boolean' ? rawAdhan.dhuhr : prev.dhuhr,
        asr: typeof rawAdhan.asr === 'boolean' ? rawAdhan.asr : prev.asr,
        maghrib: typeof rawAdhan.maghrib === 'boolean' ? rawAdhan.maghrib : prev.maghrib,
        isha: typeof rawAdhan.isha === 'boolean' ? rawAdhan.isha : prev.isha,
      };
    }

    const updated = await db.updateById('Settings', settings._id, req.userId!, updates);
    res.json({ settings: updated });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get('/backup', async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  const backup: Record<string, unknown> = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    data: {} as Record<string, unknown>,
  };
  const dataObj = backup.data as Record<string, unknown>;

  for (const col of USER_COLLECTIONS) {
    dataObj[col] = await db.find(col, { userId } as never);
  }
  dataObj.Settings = await db.find('Settings', { userId });

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="mylife-backup-${getMogadishuDate()}.json"`);
  res.send(JSON.stringify(backup, null, 2));
});

router.post('/restore', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const body = sanitizePlainObject<{ data?: Record<string, unknown[]> }>(req.body);
    if (!body.data || typeof body.data !== 'object') {
      res.status(400).json({ error: 'Invalid backup file structure' });
      return;
    }

    for (const col of USER_COLLECTIONS) {
      await db.deleteMany(col, { userId } as never);
      const list = body.data[col];
      if (Array.isArray(list)) {
        for (const rawItem of list) {
          if (!rawItem || typeof rawItem !== 'object') continue;
          const clean = sanitizePlainObject<Record<string, unknown>>(rawItem);
          delete clean._id;
          clean.userId = userId;
          await db.insert(col, clean as never);
        }
      }
    }

    if (Array.isArray(body.data.Settings) && body.data.Settings[0]) {
      const existing = await db.findOne('Settings', { userId });
      const cleanSettings = sanitizePlainObject<Record<string, unknown>>(body.data.Settings[0]);
      delete cleanSettings._id;
      cleanSettings.userId = userId;
      if (existing) {
        await db.updateById('Settings', existing._id, userId, cleanSettings as never);
      }
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/demo', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    for (const col of USER_COLLECTIONS) {
      await db.deleteMany(col, { userId } as never);
    }

    const now = new Date().toISOString();
    const dates = getPastDatesMogadishu(7);
    const today = dates[dates.length - 1];

    const evc = await db.insert('Wallets', { userId, name: 'EVC Plus', type: 'evc_plus', currency: 'USD', balance: 1420, createdAt: now });
    const bank = await db.insert('Wallets', { userId, name: 'Salaam Somali Bank', type: 'bank', currency: 'USD', balance: 2850, createdAt: now });
    await db.insert('Wallets', { userId, name: 'IBS Bank', type: 'bank', currency: 'USD', balance: 1200, createdAt: now });
    await db.insert('Wallets', { userId, name: 'Premier Bank', type: 'bank', currency: 'USD', balance: 650, createdAt: now });
    const cashUsd = await db.insert('Wallets', { userId, name: 'Cash (USD)', type: 'cash', currency: 'USD', balance: 340, createdAt: now });
    const zaad = await db.insert('Wallets', { userId, name: 'ZAAD', type: 'zaad', currency: 'USD', balance: 480, createdAt: now });
    const cashSos = await db.insert('Wallets', { userId, name: 'Cash (SOS)', type: 'cash', currency: 'SOS', balance: 3500000, createdAt: now });

    await db.insert('Income', { userId, amount: 2400, currency: 'USD', category: 'Salary', date: dates[1], description: 'Monthly Software Engineering Salary', paymentMethod: 'Salaam Somali Bank', walletId: bank._id, createdAt: now });
    await db.insert('Income', { userId, amount: 550, currency: 'USD', category: 'Freelance', date: dates[4], description: 'Web consulting project', paymentMethod: 'EVC Plus', walletId: evc._id, createdAt: now });
    await db.insert('Income', { userId, amount: 1200000, currency: 'SOS', category: 'Business', date: dates[5], description: 'Local shop dividend', paymentMethod: 'Cash (SOS)', walletId: cashSos._id, createdAt: now });

    await db.insert('Expenses', { userId, amount: 420, currency: 'USD', category: 'Housing & Rent', date: dates[2], paymentMethod: 'Premier Bank', walletId: bank._id, notes: 'Monthly apartment rent', createdAt: now });
    await db.insert('Expenses', { userId, amount: 85, currency: 'USD', category: 'Groceries', date: dates[3], paymentMethod: 'EVC Plus', walletId: evc._id, notes: 'Weekly family groceries', createdAt: now });
    await db.insert('Expenses', { userId, amount: 45, currency: 'USD', category: 'Utilities', date: dates[5], paymentMethod: 'ZAAD', walletId: zaad._id, notes: 'Fiber internet & electricity', createdAt: now });
    await db.insert('Expenses', { userId, amount: 28, currency: 'USD', category: 'Charity / Sadaqah', date: today, paymentMethod: 'Cash (USD)', walletId: cashUsd._id, notes: 'Friday Sadaqah', createdAt: now });
    await db.insert('Expenses', { userId, amount: 350000, currency: 'SOS', category: 'Transport', date: today, paymentMethod: 'Cash (SOS)', walletId: cashSos._id, notes: 'Bajaj & fuel', createdAt: now });

    await db.insert('Savings', { userId, title: 'Emergency Reserve', targetAmount: 5000, savedAmount: 3200, currency: 'USD', targetDate: '2027-06-01', notes: '6-month safety cushion', createdAt: now });
    await db.insert('Savings', { userId, title: 'Umrah Journey Fund', targetAmount: 2200, savedAmount: 1450, currency: 'USD', targetDate: '2027-02-01', notes: 'Ramadan Umrah savings', createdAt: now });

    const d1 = await db.insert('Debts', { userId, direction: 'owed_to_me', personName: 'Abdirahman Hassan', totalAmount: 300, paidAmount: 100, currency: 'USD', dueDate: '2026-12-25', notes: 'Short-term loan', status: 'partial', createdAt: now });
    await db.insert('DebtPayments', { userId, debtId: d1._id, amount: 100, currency: 'USD', date: dates[3], paymentMethod: 'EVC Plus', walletId: evc._id, notes: 'First installment', createdAt: now });
    await db.insert('Debts', { userId, direction: 'i_owe', personName: 'Halima Hardware', totalAmount: 450000, paidAmount: 0, currency: 'SOS', dueDate: '2026-12-20', notes: 'Home supplies balance', status: 'open', createdAt: now });

    await db.insert('TasbihRecords', { userId, date: today, dhikrKey: 'subhanallah', dhikrLabel: 'SubhanAllah', count: 33, processedOpIds: [], updatedAt: now });
    await db.insert('TasbihRecords', { userId, date: today, dhikrKey: 'alhamdulillah', dhikrLabel: 'Alhamdulillah', count: 33, processedOpIds: [], updatedAt: now });
    await db.insert('TasbihRecords', { userId, date: today, dhikrKey: 'allahuakbar', dhikrLabel: 'Allahu Akbar', count: 34, processedOpIds: [], updatedAt: now });

    await db.insert('PrayerRecords', {
      userId,
      date: today,
      fajr: true,
      dhuhr: true,
      asr: true,
      maghrib: false,
      isha: false,
      fajrMasjid: true,
      dhuhrMasjid: true,
      asrMasjid: false,
      maghribMasjid: false,
      ishaMasjid: false,
      updatedAt: now,
    });
    await db.insert('QuranRecords', { userId, date: today, surah: 'Al-Kahf', pagesRead: 5, juz: 15, morningAdhkar: true, eveningAdhkar: false, fasting: false, notes: 'Calm morning recitation after Fajr', updatedAt: now });

    await db.insert('DailyTasks', { userId, title: 'Review monthly household budget', description: 'Check EVC Plus and Bank statements', priority: 'high', dueDate: today, completed: false, createdAt: now });
    await db.insert('DailyTasks', { userId, title: 'Call parents after Asr', description: 'Weekly family check-in', priority: 'medium', dueDate: today, completed: true, createdAt: now });

    await db.insert('Habits', { userId, title: 'Read 4 pages of Quran', category: 'Worship', completedDates: dates.slice(2), createdAt: now });
    await db.insert('Habits', { userId, title: '30-minute brisk walk', category: 'Fitness', completedDates: dates.slice(4), createdAt: now });

    await db.insert('Goals', { userId, title: 'Complete TypeScript Architecture Course', category: 'educational', targetValue: 20, currentValue: 14, unit: 'modules', deadline: '2027-01-15', completed: false, notes: '2 modules per week', createdAt: now });
    await db.insert('Goals', { userId, title: 'Build $5,000 Emergency Fund', category: 'financial', targetValue: 5000, currentValue: 3200, unit: 'USD', deadline: '2027-06-01', completed: false, notes: 'Automated monthly transfer', createdAt: now });

    await db.insert('WeightRecords', { userId, weightKg: 76.4, heightCm: 175, targetWeightKg: 72, date: dates[0], notes: 'Morning weigh-in', createdAt: now });
    await db.insert('WeightRecords', { userId, weightKg: 75.8, heightCm: 175, targetWeightKg: 72, date: today, notes: 'Steady progress', createdAt: now });

    await db.insert('Workouts', { userId, title: 'Morning Jog & Mobility', category: 'Cardio', durationMinutes: 35, caloriesBurned: 290, date: today, notes: 'Lido Beach boardwalk', createdAt: now });
    await db.insert('Meals', { userId, mealType: 'breakfast', name: 'Canjeero, honey & black tea', calories: 420, date: today, notes: 'Light breakfast', createdAt: now });
    await db.insert('WaterRecords', { userId, date: today, amountMl: 1500, glasses: 6, updatedAt: now });

    await db.insert('Notes', { userId, title: 'Friday Khutbah Reflections', content: 'Gratitude in times of ease and patience in times of difficulty.', category: 'Islamic', isIslamic: true, createdAt: now, updatedAt: now });
    await db.insert('Notes', { userId, title: '2027 Financial Priorities', content: 'Keep USD & SOS ledgers separate, allocate 20% of monthly income to Emergency Reserve.', category: 'Finance', isIslamic: false, createdAt: now, updatedAt: now });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.delete('/reset-data', async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  for (const col of USER_COLLECTIONS) {
    await db.deleteMany(col, { userId } as never);
  }
  await db.deleteMany('VaultItems', { userId } as never);
  await db.deleteMany('VaultFiles', { userId } as never);
  const vaultRoot = path.resolve(process.cwd(), 'data', 'vault_files');
  const safeUserDir = path.resolve(vaultRoot, path.basename(userId));
  if (safeUserDir.startsWith(vaultRoot + path.sep) && fs.existsSync(safeUserDir)) {
    await fs.promises.rm(safeUserDir, { recursive: true, force: true }).catch(() => {});
  }
  await ensureUserDefaults(userId);
  res.json({ ok: true });
});

export default router;
