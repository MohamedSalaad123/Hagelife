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

function computeHabitStreaks(completedDates: string[], tz?: string): { currentStreak: number; bestStreak: number; weeklyCount: number; monthlyCount: number } {
  const set = new Set(completedDates);
  const today = getMogadishuDate(new Date(), tz);
  const yesterday = getPastDatesMogadishu(2, tz)[0];

  let currentStreak = 0;
  let cursorDate = set.has(today) ? today : set.has(yesterday) ? yesterday : null;
  if (cursorDate) {
    let d = new Date(`${cursorDate}T12:00:00Z`);
    while (true) {
      const ds = d.toISOString().slice(0, 10);
      if (!set.has(ds)) break;
      currentStreak++;
      d = new Date(d.getTime() - 86400000);
    }
  }

  const sorted = [...set].sort();
  let bestStreak = 0;
  let run = 0;
  let prevMs: number | null = null;
  for (const ds of sorted) {
    const ms = Date.parse(`${ds}T00:00:00Z`);
    if (prevMs !== null && ms - prevMs === 86400000) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevMs = ms;
  }

  const last7 = new Set(getPastDatesMogadishu(7, tz));
  const last30 = new Set(getPastDatesMogadishu(30, tz));
  const weeklyCount = completedDates.filter((d) => last7.has(d)).length;
  const monthlyCount = completedDates.filter((d) => last30.has(d)).length;

  return { currentStreak, bestStreak, weeklyCount, monthlyCount };
}

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

tasksRouter.get('/', async (req: AuthRequest, res: Response) => {
  const items = await db.find('DailyTasks', { userId: req.userId! });
  items.sort((a, b) => Number(a.completed) - Number(b.completed) || a.dueDate.localeCompare(b.dueDate));
  res.json({ items });
});

tasksRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const title = asRequiredString(body.title, 'Task title', 120);
    const description = asString(body.description, 400);
    const priority = asEnum(body.priority ?? 'medium', ['low', 'medium', 'high'] as const, 'priority');
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const dueDate = isValidDateStr(body.dueDate) ? body.dueDate : getMogadishuDate(new Date(), tz);

    const item = await db.insert('DailyTasks', {
      userId: req.userId!,
      title,
      description,
      priority,
      dueDate,
      completed: false,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

tasksRouter.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = asRequiredString(body.title, 'Task title', 120);
    if (body.description !== undefined) updates.description = asString(body.description, 400);
    if (body.priority !== undefined) updates.priority = asEnum(body.priority, ['low', 'medium', 'high'] as const, 'priority');
    if (body.dueDate !== undefined && isValidDateStr(body.dueDate)) updates.dueDate = body.dueDate;
    if (typeof body.completed === 'boolean') updates.completed = body.completed;

    const item = await db.updateById('DailyTasks', String(req.params.id), req.userId!, updates);
    if (!item) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

tasksRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('DailyTasks', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  res.json({ ok: true });
});

export const habitsRouter = Router();
habitsRouter.use(requireAuth);

habitsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
  const items = await db.find('Habits', { userId: req.userId! });
  const enriched = items.map((h) => ({
    ...h,
    ...computeHabitStreaks(h.completedDates || [], tz),
  }));
  res.json({ items: enriched });
});

habitsRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const title = asRequiredString(body.title, 'Habit title', 100);
    const category = asString(body.category, 60) || 'Personal';

    const created = await db.insert('Habits', {
      userId: req.userId!,
      title,
      category,
      completedDates: [],
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({
      item: { ...created, ...computeHabitStreaks([]) },
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

habitsRouter.post('/:id/toggle', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate(new Date(), tz);

    const habit = await db.findById('Habits', String(req.params.id), req.userId!);
    if (!habit) {
      res.status(404).json({ error: 'Habit not found' });
      return;
    }

    const dates = new Set(habit.completedDates || []);
    if (dates.has(date)) dates.delete(date);
    else dates.add(date);

    const nextDates = [...dates].sort();
    const updated = await db.updateById('Habits', habit._id, req.userId!, { completedDates: nextDates });
    res.json({
      item: { ...(updated || habit), completedDates: nextDates, ...computeHabitStreaks(nextDates, tz) },
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

habitsRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('Habits', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Habit not found' });
    return;
  }
  res.json({ ok: true });
});

export const goalsRouter = Router();
goalsRouter.use(requireAuth);

goalsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const items = await db.find('Goals', { userId: req.userId! });
  res.json({ items });
});

goalsRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const title = asRequiredString(body.title, 'Goal title', 120);
    const category = asEnum(
      body.category ?? 'personal_development',
      ['short_term', 'long_term', 'financial', 'educational', 'personal_development'] as const,
      'goal category'
    );
    const targetValue = asPositiveNumber(body.targetValue ?? 100, 'Target value');
    const currentValue = asNonNegativeNumber(body.currentValue ?? 0, 'Current value');
    const unit = asString(body.unit, 24) || '%';
    const deadline = isValidDateStr(body.deadline) ? body.deadline : undefined;
    const notes = asString(body.notes, 400);

    const item = await db.insert('Goals', {
      userId: req.userId!,
      title,
      category,
      targetValue,
      currentValue,
      unit,
      deadline,
      completed: currentValue >= targetValue,
      notes,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

goalsRouter.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const existing = await db.findById('Goals', String(req.params.id), req.userId!);
    if (!existing) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }

    const currentValue = body.currentValue !== undefined ? asNonNegativeNumber(body.currentValue, 'Current value') : existing.currentValue;
    const targetValue = body.targetValue !== undefined ? asPositiveNumber(body.targetValue, 'Target value') : existing.targetValue;
    const completed = typeof body.completed === 'boolean' ? body.completed : currentValue >= targetValue;

    const item = await db.updateById('Goals', existing._id, req.userId!, {
      title: body.title !== undefined ? asRequiredString(body.title, 'Goal title', 120) : existing.title,
      category: body.category !== undefined
        ? asEnum(body.category, ['short_term', 'long_term', 'financial', 'educational', 'personal_development'] as const, 'goal category')
        : existing.category,
      currentValue,
      targetValue,
      unit: body.unit !== undefined ? asString(body.unit, 24) : existing.unit,
      deadline: body.deadline !== undefined && isValidDateStr(body.deadline) ? body.deadline : existing.deadline,
      notes: body.notes !== undefined ? asString(body.notes, 400) : existing.notes,
      completed,
    });
    res.json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

goalsRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('Goals', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Goal not found' });
    return;
  }
  res.json({ ok: true });
});

export const notesRouter = Router();
notesRouter.use(requireAuth);

notesRouter.get('/', async (req: AuthRequest, res: Response) => {
  const items = await db.find('Notes', { userId: req.userId! });
  const q = asString(req.query.q, 100).toLowerCase();
  const category = asString(req.query.category, 60);
  const filtered = items
    .filter((n) => {
      if (category && category !== 'All' && n.category !== category) return false;
      if (q && !n.title.toLowerCase().includes(q) && !n.content.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json({ items: filtered });
});

notesRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const title = asRequiredString(body.title, 'Note title', 120);
    const content = asString(body.content, 5000);
    const category = asString(body.category, 60) || 'General';
    const isIslamic = Boolean(body.isIslamic);
    const now = new Date().toISOString();

    const item = await db.insert('Notes', {
      userId: req.userId!,
      title,
      content,
      category,
      isIslamic,
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

notesRouter.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (body.title !== undefined) updates.title = asRequiredString(body.title, 'Note title', 120);
    if (body.content !== undefined) updates.content = asString(body.content, 5000);
    if (body.category !== undefined) updates.category = asString(body.category, 60) || 'General';
    if (typeof body.isIslamic === 'boolean') updates.isIslamic = body.isIslamic;

    const item = await db.updateById('Notes', String(req.params.id), req.userId!, updates);
    if (!item) {
      res.status(404).json({ error: 'Note not found' });
      return;
    }
    res.json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

notesRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('Notes', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }
  res.json({ ok: true });
});
