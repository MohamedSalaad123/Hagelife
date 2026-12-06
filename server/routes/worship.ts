import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { computePrayerTimesForDate } from '../utils/prayerTimes.ts';
import { getMogadishuDate, getPastDatesMogadishu, isValidDateStr, resolveTimezone } from '../utils/timezone.ts';
import {
  asEnum,
  asNonNegativeNumber,
  asPositiveNumber,
  asRequiredString,
  asString,
  sanitizePlainObject,
} from '../utils/validate.ts';

export const tasbihRouter = Router();
tasbihRouter.use(requireAuth);

tasbihRouter.get('/', async (req: AuthRequest, res: Response) => {
  const [records, settings] = await Promise.all([
    db.find('TasbihRecords', { userId: req.userId! }),
    db.findOne('Settings', { userId: req.userId! }),
  ]);
  const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : settings?.timezone;
  const date = isValidDateStr(req.query.date) ? req.query.date : getMogadishuDate(new Date(), tz);

  const todayMap: Record<string, number> = {};
  const lifetimeMap: Record<string, number> = {};
  const dailyTotalsMap: Record<string, number> = {};
  let todayTotal = 0;
  let lifetimeTotal = 0;

  for (const r of records) {
    lifetimeTotal += r.count;
    lifetimeMap[r.dhikrKey] = (lifetimeMap[r.dhikrKey] || 0) + r.count;
    dailyTotalsMap[r.date] = (dailyTotalsMap[r.date] || 0) + r.count;
    if (r.date === date) {
      todayMap[r.dhikrKey] = (todayMap[r.dhikrKey] || 0) + r.count;
      todayTotal += r.count;
    }
  }

  const history = Object.entries(dailyTotalsMap)
    .map(([d, count]) => ({ date: d, count }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 30);

  res.json({
    date,
    todayTotal,
    lifetimeTotal,
    dailyTarget: settings?.dailyTasbihTarget ?? 100,
    vibrationEnabled: settings?.vibrationEnabled ?? true,
    customDhikrs: settings?.customDhikrs ?? [],
    todayByDhikr: todayMap,
    lifetimeByDhikr: lifetimeMap,
    history,
  });
});

async function applyTasbihDelta(
  userId: string,
  date: string,
  dhikrKey: string,
  dhikrLabel: string,
  delta: number,
  clientOpId?: string
): Promise<{ applied: boolean; count: number }> {
  const existing = await db.findOne('TasbihRecords', { userId, date, dhikrKey });
  if (existing) {
    if (clientOpId && existing.processedOpIds.includes(clientOpId)) {
      return { applied: false, count: existing.count };
    }
    const nextOps = clientOpId
      ? [...existing.processedOpIds.slice(-200), clientOpId]
      : existing.processedOpIds;
    const updated = await db.updateById('TasbihRecords', existing._id, userId, {
      count: existing.count + delta,
      dhikrLabel,
      processedOpIds: nextOps,
      updatedAt: new Date().toISOString(),
    });
    return { applied: true, count: updated?.count ?? existing.count + delta };
  }

  const created = await db.insert('TasbihRecords', {
    userId,
    date,
    dhikrKey,
    dhikrLabel,
    count: delta,
    processedOpIds: clientOpId ? [clientOpId] : [],
    updatedAt: new Date().toISOString(),
  });
  return { applied: true, count: created.count };
}

tasbihRouter.post('/increment', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const dhikrKey = asRequiredString(body.dhikrKey, 'Dhikr key', 60);
    const dhikrLabel = asRequiredString(body.dhikrLabel ?? dhikrKey, 'Dhikr label', 80);
    const delta = asPositiveNumber(body.delta ?? 1, 'Delta');
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);
    const clientOpId = body.clientOpId ? asString(body.clientOpId, 100) : undefined;

    const result = await applyTasbihDelta(req.userId!, date, dhikrKey, dhikrLabel, Math.round(delta), clientOpId);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

tasbihRouter.post('/sync', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{ ops?: unknown[] }>(req.body);
    if (!Array.isArray(body.ops)) {
      res.status(400).json({ error: 'ops array is required' });
      return;
    }

    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    let synced = 0;
    let skipped = 0;
    for (const rawOp of body.ops.slice(0, 500)) {
      const op = sanitizePlainObject<Record<string, unknown>>(rawOp);
      const dhikrKey = asRequiredString(op.dhikrKey, 'Dhikr key', 60);
      const dhikrLabel = asRequiredString(op.dhikrLabel ?? dhikrKey, 'Dhikr label', 80);
      const delta = Math.round(asPositiveNumber(op.delta ?? 1, 'Delta'));
      const date = isValidDateStr(op.date) ? op.date : getMogadishuDate(new Date(), tz);
      const clientOpId = asRequiredString(op.clientOpId, 'clientOpId', 100);

      const resOp = await applyTasbihDelta(req.userId!, date, dhikrKey, dhikrLabel, delta, clientOpId);
      if (resOp.applied) synced++;
      else skipped++;
    }

    res.json({ ok: true, synced, skipped });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

tasbihRouter.post('/reset', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);
    const dhikrKey = body.dhikrKey ? asString(body.dhikrKey, 60) : undefined;

    if (dhikrKey) {
      const existing = await db.findOne('TasbihRecords', { userId: req.userId!, date, dhikrKey });
      if (existing) {
        await db.updateById('TasbihRecords', existing._id, req.userId!, {
          count: 0,
          updatedAt: new Date().toISOString(),
        });
      }
    } else {
      const records = await db.find('TasbihRecords', { userId: req.userId!, date });
      for (const r of records) {
        await db.updateById('TasbihRecords', r._id, req.userId!, {
          count: 0,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

tasbihRouter.post('/custom-dhikr', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const label = asRequiredString(body.label, 'Dhikr label', 60);
    const arabic = asString(body.arabic, 80);
    const key = `custom_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

    const settings = await db.findOne('Settings', { userId: req.userId! });
    if (!settings) {
      res.status(404).json({ error: 'Settings not found' });
      return;
    }

    const customDhikrs = [...(settings.customDhikrs || [])];
    if (!customDhikrs.some((d) => d.key === key)) {
      customDhikrs.push({ key, label, arabic });
      await db.updateById('Settings', settings._id, req.userId!, {
        customDhikrs,
        updatedAt: new Date().toISOString(),
      });
    }
    res.status(201).json({ customDhikrs });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

tasbihRouter.delete('/custom-dhikr/:key', async (req: AuthRequest, res: Response) => {
  try {
    const key = asRequiredString(req.params.key, 'Dhikr key', 60);
    const settings = await db.findOne('Settings', { userId: req.userId! });
    if (!settings) {
      res.status(404).json({ error: 'Settings not found' });
      return;
    }
    const customDhikrs = (settings.customDhikrs || []).filter((d) => d.key !== key);
    await db.updateById('Settings', settings._id, req.userId!, {
      customDhikrs,
      updatedAt: new Date().toISOString(),
    });
    res.json({ customDhikrs });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const prayersRouter = Router();
prayersRouter.use(requireAuth);

const PRAYER_NAMES = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
type PrayerName = (typeof PRAYER_NAMES)[number];
type PrayerMasjidKey = `${PrayerName}Masjid`;

function normalizePrayerRecord(
  userId: string,
  date: string,
  rec?: {
    _id: string;
    userId: string;
    date: string;
    fajr: boolean;
    dhuhr: boolean;
    asr: boolean;
    maghrib: boolean;
    isha: boolean;
    fajrMasjid?: boolean;
    dhuhrMasjid?: boolean;
    asrMasjid?: boolean;
    maghribMasjid?: boolean;
    ishaMasjid?: boolean;
    updatedAt: string;
  }
) {
  return {
    _id: rec?._id ?? '',
    userId: rec?.userId ?? userId,
    date: rec?.date ?? date,
    fajr: Boolean(rec?.fajr),
    dhuhr: Boolean(rec?.dhuhr),
    asr: Boolean(rec?.asr),
    maghrib: Boolean(rec?.maghrib),
    isha: Boolean(rec?.isha),
    fajrMasjid: Boolean(rec?.fajr && rec?.fajrMasjid),
    dhuhrMasjid: Boolean(rec?.dhuhr && rec?.dhuhrMasjid),
    asrMasjid: Boolean(rec?.asr && rec?.asrMasjid),
    maghribMasjid: Boolean(rec?.maghrib && rec?.maghribMasjid),
    ishaMasjid: Boolean(rec?.isha && rec?.ishaMasjid),
    updatedAt: rec?.updatedAt ?? '',
  };
}

prayersRouter.get('/', async (req: AuthRequest, res: Response) => {
  const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
  const date = isValidDateStr(req.query.date) ? req.query.date : getMogadishuDate(new Date(), tz);
  const records = await db.find('PrayerRecords', { userId: req.userId! });

  const todayRaw = records.find((r) => r.date === date);
  const todayRecord = normalizePrayerRecord(req.userId!, date, todayRaw);

  const last7 = getPastDatesMogadishu(7, tz);
  const last30 = getPastDatesMogadishu(30, tz);

  const countCompleted = (dates: string[]): { completed: number; masjid: number; nonMasjid: number; total: number } => {
    let completed = 0;
    let masjid = 0;
    let nonMasjid = 0;
    for (const d of dates) {
      const rec = records.find((r) => r.date === d);
      if (rec) {
        for (const p of PRAYER_NAMES) {
          const mKey = `${p}Masjid` as PrayerMasjidKey;
          if (rec[p]) {
            completed++;
            if (rec[mKey]) masjid++;
            else nonMasjid++;
          }
        }
      }
    }
    return { completed, masjid, nonMasjid, total: dates.length * 5 };
  };

  const weekly = countCompleted(last7);
  const monthly = countCompleted(last30);

  const history = [...records]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 30)
    .map((r) => normalizePrayerRecord(req.userId!, r.date, r));

  res.json({
    date,
    today: todayRecord,
    weekly,
    monthly,
    history,
  });
});

prayersRouter.get('/times', async (req: AuthRequest, res: Response) => {
  const settings = await db.findOne('Settings', { userId: req.userId! });
  const tz = resolveTimezone(
    typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : settings?.timezone
  );
  const date = isValidDateStr(req.query.date) ? req.query.date : getMogadishuDate(new Date(), tz);
  const computed = computePrayerTimesForDate(date, tz, settings?.prayerLocation);
  res.json(computed);
});

prayersRouter.put('/toggle', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const prayer = asEnum(body.prayer, PRAYER_NAMES, 'prayer');
    const masjidKey = `${prayer}Masjid` as PrayerMasjidKey;
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);
    const completed = typeof body.completed === 'boolean' ? body.completed : undefined;
    const inMasjid = typeof body.inMasjid === 'boolean' ? body.inMasjid : undefined;

    const existing = await db.findOne('PrayerRecords', { userId: req.userId!, date });
    if (existing) {
      let nextCompleted = existing[prayer];
      let nextMasjid = Boolean(existing[masjidKey]);

      if (inMasjid !== undefined) {
        if (completed === false) {
          nextCompleted = false;
          nextMasjid = false;
        } else {
          nextCompleted = completed ?? true;
          nextMasjid = nextCompleted ? inMasjid : false;
        }
      } else {
        nextCompleted = completed !== undefined ? completed : !existing[prayer];
        if (!nextCompleted) {
          nextMasjid = false;
        }
      }

      const updated = await db.updateById('PrayerRecords', existing._id, req.userId!, {
        [prayer]: nextCompleted,
        [masjidKey]: nextMasjid,
        updatedAt: new Date().toISOString(),
      });
      res.json({ record: normalizePrayerRecord(req.userId!, date, updated || existing) });
      return;
    }

    const initCompleted = inMasjid !== undefined ? (completed ?? true) : (completed ?? true);
    const initMasjid = initCompleted && inMasjid === true;

    const created = await db.insert('PrayerRecords', {
      userId: req.userId!,
      date,
      fajr: prayer === 'fajr' ? initCompleted : false,
      dhuhr: prayer === 'dhuhr' ? initCompleted : false,
      asr: prayer === 'asr' ? initCompleted : false,
      maghrib: prayer === 'maghrib' ? initCompleted : false,
      isha: prayer === 'isha' ? initCompleted : false,
      fajrMasjid: prayer === 'fajr' ? initMasjid : false,
      dhuhrMasjid: prayer === 'dhuhr' ? initMasjid : false,
      asrMasjid: prayer === 'asr' ? initMasjid : false,
      maghribMasjid: prayer === 'maghrib' ? initMasjid : false,
      ishaMasjid: prayer === 'isha' ? initMasjid : false,
      updatedAt: new Date().toISOString(),
    });
    res.json({ record: normalizePrayerRecord(req.userId!, date, created) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const worshipHabitsRouter = Router();
worshipHabitsRouter.use(requireAuth);

worshipHabitsRouter.get('/quran', async (req: AuthRequest, res: Response) => {
  const [records, settings] = await Promise.all([
    db.find('QuranRecords', { userId: req.userId! }),
    db.findOne('Settings', { userId: req.userId! }),
  ]);
  const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : settings?.timezone;
  const date = isValidDateStr(req.query.date) ? req.query.date : getMogadishuDate(new Date(), tz);

  const today = records.find((r) => r.date === date) || {
    _id: '',
    userId: req.userId!,
    date,
    surah: '',
    pagesRead: 0,
    morningAdhkar: false,
    eveningAdhkar: false,
    fasting: false,
    fastingType: '',
    notes: '',
    updatedAt: '',
  };

  const history = [...records].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  const totalPages = records.reduce((s, r) => s + (r.pagesRead || 0), 0);
  const fastingDays = records.filter((r) => r.fasting).length;

  res.json({
    date,
    today,
    dailyQuranGoalPages: settings?.dailyQuranGoalPages ?? 4,
    totalPages,
    fastingDays,
    history,
  });
});

worshipHabitsRouter.put('/quran', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);

    const existing = await db.findOne('QuranRecords', { userId: req.userId!, date });
    const payload = {
      surah: body.surah !== undefined ? asString(body.surah, 120) : (existing?.surah ?? ''),
      pagesRead: body.pagesRead !== undefined ? asNonNegativeNumber(body.pagesRead, 'Pages read') : (existing?.pagesRead ?? 0),
      juz: body.juz !== undefined && body.juz !== '' ? Number(body.juz) : existing?.juz,
      morningAdhkar: typeof body.morningAdhkar === 'boolean' ? body.morningAdhkar : (existing?.morningAdhkar ?? false),
      eveningAdhkar: typeof body.eveningAdhkar === 'boolean' ? body.eveningAdhkar : (existing?.eveningAdhkar ?? false),
      fasting: typeof body.fasting === 'boolean' ? body.fasting : (existing?.fasting ?? false),
      fastingType: body.fastingType !== undefined ? asString(body.fastingType, 60) : (existing?.fastingType ?? ''),
      notes: body.notes !== undefined ? asString(body.notes, 500) : (existing?.notes ?? ''),
      updatedAt: new Date().toISOString(),
    };

    if (existing) {
      const updated = await db.updateById('QuranRecords', existing._id, req.userId!, payload);
      res.json({ record: updated });
      return;
    }

    const created = await db.insert('QuranRecords', {
      userId: req.userId!,
      date,
      ...payload,
    });
    res.json({ record: created });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

const QURAN_CACHE_DIR = path.resolve(process.cwd(), 'data', 'quran-cache');
const surahMemoryCache = new Map<number, unknown>();

worshipHabitsRouter.get('/quran/surah/:surahNumber', async (req: AuthRequest, res: Response) => {
  try {
    const num = Number(req.params.surahNumber);
    if (!Number.isInteger(num) || num < 1 || num > 114) {
      res.status(400).json({ error: 'Surah number must be between 1 and 114' });
      return;
    }

    const memHit = surahMemoryCache.get(num);
    if (memHit) {
      res.json(memHit);
      return;
    }

    const cacheFile = path.join(QURAN_CACHE_DIR, `surah-${num}.json`);
    if (fs.existsSync(cacheFile)) {
      try {
        const cached = JSON.parse(await fs.promises.readFile(cacheFile, 'utf8'));
        surahMemoryCache.set(num, cached);
        res.json(cached);
        return;
      } catch {
        // Re-fetch if cache file corrupted
      }
    }

    const upstream = await fetch(
      `https://api.alquran.cloud/v1/surah/${num}/editions/quran-uthmani,so.abduh,en.sahih`,
      { signal: AbortSignal.timeout(12000) }
    );
    if (!upstream.ok) {
      res.status(502).json({ error: 'Unable to fetch Surah right now' });
      return;
    }

    const json = (await upstream.json()) as {
      code?: number;
      data?: Array<{
        number: number;
        name: string;
        englishName: string;
        englishNameTranslation: string;
        revelationType: 'Meccan' | 'Medinan';
        numberOfAyahs: number;
        ayahs: Array<{
          number: number;
          numberInSurah: number;
          text: string;
          juz: number;
          page: number;
        }>;
      }>;
    };

    const [ar, so, en] = json.data || [];
    if (!ar || !Array.isArray(ar.ayahs)) {
      res.status(502).json({ error: 'Unexpected Quran service response' });
      return;
    }

    const payload = {
      surah: {
        number: ar.number,
        name: ar.name,
        englishName: ar.englishName,
        englishNameTranslation: ar.englishNameTranslation,
        revelationType: ar.revelationType,
        numberOfAyahs: ar.numberOfAyahs,
      },
      ayahs: ar.ayahs.map((a, idx) => ({
        numberInSurah: a.numberInSurah,
        globalNumber: a.number,
        arabic: a.text,
        somali: so?.ayahs?.[idx]?.text || '',
        english: en?.ayahs?.[idx]?.text || '',
        juz: a.juz,
        page: a.page,
      })),
    };

    surahMemoryCache.set(num, payload);
    try {
      await fs.promises.mkdir(QURAN_CACHE_DIR, { recursive: true });
      await fs.promises.writeFile(cacheFile, JSON.stringify(payload), 'utf8');
    } catch {
      // Non-fatal if cache write fails
    }

    res.json(payload);
  } catch (err) {
    res.status(502).json({ error: (err as Error).message || 'Failed to load Surah' });
  }
});
