import { Router, type Response } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { getMogadishuDate, getPastDatesMogadishu, isValidDateStr } from '../utils/timezone.ts';
import {
  asEnum,
  asNonNegativeNumber,
  asPositiveNumber,
  asRequiredString,
  asString,
  sanitizePlainObject,
} from '../utils/validate.ts';

export const healthRouter = Router();
healthRouter.use(requireAuth);

healthRouter.get('/', async (req: AuthRequest, res: Response) => {
  const [weights, settings] = await Promise.all([
    db.find('WeightRecords', { userId: req.userId! }),
    db.findOne('Settings', { userId: req.userId! }),
  ]);
  weights.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  const latest = weights[weights.length - 1] || null;
  const heightCm = latest?.heightCm || settings?.heightCm || 175;
  const targetWeightKg = latest?.targetWeightKg || settings?.targetWeightKg || 72;
  const bmi = latest && heightCm > 0
    ? Math.round((latest.weightKg / ((heightCm / 100) * (heightCm / 100))) * 10) / 10
    : null;

  res.json({
    records: [...weights].reverse(),
    chartData: weights.slice(-30).map((w) => ({ date: w.date.slice(5), weightKg: w.weightKg, targetKg: targetWeightKg })),
    latestWeightKg: latest?.weightKg ?? null,
    heightCm,
    targetWeightKg,
    bmi,
  });
});

healthRouter.post('/weight', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const weightKg = asPositiveNumber(body.weightKg, 'Weight (kg)');
    const heightCm = body.heightCm !== undefined && body.heightCm !== '' ? asPositiveNumber(body.heightCm, 'Height (cm)') : undefined;
    const targetWeightKg = body.targetWeightKg !== undefined && body.targetWeightKg !== '' ? asPositiveNumber(body.targetWeightKg, 'Target weight (kg)') : undefined;
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);
    const notes = asString(body.notes, 300);

    const record = await db.insert('WeightRecords', {
      userId: req.userId!,
      weightKg,
      heightCm,
      targetWeightKg,
      date,
      notes,
      createdAt: new Date().toISOString(),
    });

    if (heightCm || targetWeightKg) {
      const settings = await db.findOne('Settings', { userId: req.userId! });
      if (settings) {
        await db.updateById('Settings', settings._id, req.userId!, {
          ...(heightCm ? { heightCm } : {}),
          ...(targetWeightKg ? { targetWeightKg } : {}),
          updatedAt: new Date().toISOString(),
        });
      }
    }

    res.status(201).json({ record });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

healthRouter.delete('/weight/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('WeightRecords', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Weight record not found' });
    return;
  }
  res.json({ ok: true });
});

export const fitnessRouter = Router();
fitnessRouter.use(requireAuth);

fitnessRouter.get('/', async (req: AuthRequest, res: Response) => {
  const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
  const workouts = await db.find('Workouts', { userId: req.userId! });
  workouts.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  const last7 = getPastDatesMogadishu(7, tz);
  const last7Set = new Set(last7);
  const weeklyWorkouts = workouts.filter((w) => last7Set.has(w.date));
  const weeklyMinutes = weeklyWorkouts.reduce((s, w) => s + w.durationMinutes, 0);
  const weeklyCalories = weeklyWorkouts.reduce((s, w) => s + (w.caloriesBurned || 0), 0);

  const weeklyChart = last7.map((d) => {
    const mins = workouts.filter((w) => w.date === d).reduce((s, w) => s + w.durationMinutes, 0);
    return { date: d.slice(5), minutes: mins };
  });

  res.json({
    workouts,
    weeklySummary: {
      sessions: weeklyWorkouts.length,
      totalMinutes: weeklyMinutes,
      totalCalories: weeklyCalories,
    },
    weeklyChart,
  });
});

fitnessRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const title = asRequiredString(body.title, 'Workout title', 100);
    const category = asRequiredString(body.category, 'Workout category', 60);
    const durationMinutes = asPositiveNumber(body.durationMinutes, 'Duration (minutes)');
    const caloriesBurned = body.caloriesBurned !== undefined && body.caloriesBurned !== ''
      ? asNonNegativeNumber(body.caloriesBurned, 'Calories')
      : undefined;
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);
    const notes = asString(body.notes, 300);

    const workout = await db.insert('Workouts', {
      userId: req.userId!,
      title,
      category,
      durationMinutes,
      caloriesBurned,
      date,
      notes,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ workout });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

fitnessRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('Workouts', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Workout not found' });
    return;
  }
  res.json({ ok: true });
});

export const nutritionRouter = Router();
nutritionRouter.use(requireAuth);

nutritionRouter.get('/', async (req: AuthRequest, res: Response) => {
  const [meals, waterRecords, settings] = await Promise.all([
    db.find('Meals', { userId: req.userId! }),
    db.find('WaterRecords', { userId: req.userId! }),
    db.findOne('Settings', { userId: req.userId! }),
  ]);
  const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : settings?.timezone;
  const date = isValidDateStr(req.query.date) ? req.query.date : getMogadishuDate(new Date(), tz);

  const todayMeals = meals
    .filter((m) => m.date === date)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const todayWater = waterRecords.find((w) => w.date === date) || {
    _id: '',
    userId: req.userId!,
    date,
    amountMl: 0,
    glasses: 0,
    updatedAt: '',
  };

  const recentMeals = [...meals]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30);

  res.json({
    date,
    todayMeals,
    recentMeals,
    todayWater,
    dailyWaterGoalMl: settings?.dailyWaterGoalMl ?? 2500,
  });
});

nutritionRouter.post('/meals', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const mealType = asEnum(body.mealType, ['breakfast', 'lunch', 'dinner', 'snack'] as const, 'meal type');
    const name = asRequiredString(body.name, 'Meal description', 120);
    const calories = body.calories !== undefined && body.calories !== ''
      ? asNonNegativeNumber(body.calories, 'Calories')
      : undefined;
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);
    const notes = asString(body.notes, 300);

    const meal = await db.insert('Meals', {
      userId: req.userId!,
      mealType,
      name,
      calories,
      date,
      notes,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ meal });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

nutritionRouter.delete('/meals/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('Meals', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Meal record not found' });
    return;
  }
  res.json({ ok: true });
});

nutritionRouter.put('/water', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);
    const existing = await db.findOne('WaterRecords', { userId: req.userId!, date });

    let amountMl = existing?.amountMl ?? 0;
    if (body.deltaMl !== undefined) {
      const delta = Number(body.deltaMl);
      if (!Number.isFinite(delta)) throw new Error('Invalid water delta');
      amountMl = Math.max(0, Math.round(amountMl + delta));
    } else if (body.amountMl !== undefined) {
      amountMl = asNonNegativeNumber(body.amountMl, 'Water (ml)');
    }
    const glasses = Math.round((amountMl / 250) * 10) / 10;

    if (existing) {
      const updated = await db.updateById('WaterRecords', existing._id, req.userId!, {
        amountMl,
        glasses,
        updatedAt: new Date().toISOString(),
      });
      res.json({ water: updated });
      return;
    }

    const created = await db.insert('WaterRecords', {
      userId: req.userId!,
      date,
      amountMl,
      glasses,
      updatedAt: new Date().toISOString(),
    });
    res.json({ water: created });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
