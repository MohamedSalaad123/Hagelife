import bcrypt from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import { db, getDbMode } from '../db.ts';
import {
  clearAuthCookie,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  type AuthRequest,
} from '../middleware/auth.ts';
import type { CurrencyCode, UserDoc } from '../models/schemas.ts';
import { resolveTimezone } from '../utils/timezone.ts';
import { asCurrency, asRequiredString, asString, sanitizePlainObject } from '../utils/validate.ts';

const router = Router();

function normalizePhone(raw: unknown): string {
  const val = asString(raw, 30).replace(/\s+/g, ' ').trim();
  if (!val) return '';
  const digits = val.replace(/\D/g, '');
  if (digits.length < 6 || digits.length > 16 || !/^[+\d][\d\s\-()]{5,29}$/.test(val)) {
    throw new Error('Please enter a valid phone number');
  }
  return val;
}

function serializeUser(user: UserDoc) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    country: user.country || '',
    phone: user.phone || '',
    bio: user.bio || '',
    timezone: resolveTimezone(user.timezone),
    avatarColor: user.avatarColor || '#16A37A',
    createdAt: user.createdAt,
  };
}

export async function ensureUserDefaults(
  userId: string,
  options?: { timezone?: string; preferredCurrency?: CurrencyCode; language?: 'en' | 'so' }
): Promise<void> {
  const tz = resolveTimezone(options?.timezone);
  const prefCurrency = options?.preferredCurrency ?? 'USD';
  const lang = options?.language ?? 'en';

  const existingSettings = await db.findOne('Settings', { userId });
  if (!existingSettings) {
    await db.insert('Settings', {
      userId,
      language: lang,
      theme: 'dark',
      timezone: tz,
      preferredCurrency: prefCurrency,
      exchangeRateSosPerUsd: 27000,
      dailyTasbihTarget: 100,
      dailyQuranGoalPages: 4,
      dailyWaterGoalMl: 2500,
      targetWeightKg: 72,
      heightCm: 175,
      vibrationEnabled: true,
      customDhikrs: [],
      updatedAt: new Date().toISOString(),
    });
  }

  const wallets = await db.find('Wallets', { userId });
  if (wallets.length === 0) {
    const now = new Date().toISOString();
    await db.insert('Wallets', { userId, name: 'Cash (USD)', type: 'cash', currency: 'USD', balance: 0, createdAt: now });
    await db.insert('Wallets', { userId, name: 'EVC Plus', type: 'evc_plus', currency: 'USD', balance: 0, createdAt: now });
    await db.insert('Wallets', { userId, name: 'ZAAD', type: 'zaad', currency: 'USD', balance: 0, createdAt: now });
    await db.insert('Wallets', { userId, name: 'Salaam Somali Bank', type: 'bank', currency: prefCurrency, balance: 0, createdAt: now });
    await db.insert('Wallets', { userId, name: 'IBS Bank', type: 'bank', currency: prefCurrency, balance: 0, createdAt: now });
    if (prefCurrency !== 'SOS') {
      await db.insert('Wallets', { userId, name: 'Cash (SOS)', type: 'cash', currency: 'SOS', balance: 0, createdAt: now });
    }
  }
}

router.get('/status', async (_req: Request, res: Response) => {
  const userCount = await db.count('Users');
  res.json({
    hasUser: userCount > 0,
    allowRegistration: true,
    dbMode: getDbMode(),
  });
});

router.post('/register', async (req: Request, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      name?: string;
      email?: string;
      password?: string;
      country?: string;
      phone?: string;
      bio?: string;
      timezone?: string;
      preferredCurrency?: string;
      language?: string;
    }>(req.body);
    const name = asRequiredString(body.name, 'Full name', 80);
    const email = asRequiredString(body.email, 'Email', 120).toLowerCase();
    const password = asString(body.password, 128);
    const country = asString(body.country, 100);
    const phone = body.phone !== undefined ? normalizePhone(body.phone) : '';
    const bio = asString(body.bio, 300);
    const timezone = resolveTimezone(body.timezone || req.headers['x-timezone']);
    const preferredCurrency: CurrencyCode = body.preferredCurrency ? asCurrency(body.preferredCurrency) : 'USD';
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters' });
      return;
    }

    const existingUser = await db.findOne('Users', { email });
    if (existingUser) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await db.insert('Users', {
      name,
      email,
      passwordHash,
      country,
      phone,
      bio,
      timezone,
      avatarColor: '#16A37A',
      createdAt: new Date().toISOString(),
    });

    await ensureUserDefaults(user._id, { timezone, preferredCurrency, language });

    const token = signAuthToken(user._id);
    setAuthCookie(req, res, token);

    res.status(201).json({
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/login', async (req: Request, res: Response) => {
  try {
    const body = sanitizePlainObject<{ email?: string; password?: string }>(req.body);
    const email = asRequiredString(body.email, 'Email', 120).toLowerCase();
    const password = asString(body.password, 128);

    if (!password) {
      res.status(400).json({ error: 'Password is required' });
      return;
    }

    const user = await db.findOne('Users', { email });
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    await ensureUserDefaults(user._id, { timezone: user.timezone });

    const token = signAuthToken(user._id);
    setAuthCookie(req, res, token);

    res.json({
      token,
      user: serializeUser(user),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/logout', (req: Request, res: Response) => {
  clearAuthCookie(req, res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const user = await db.findById('Users', req.userId!);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({
    user: serializeUser(user),
  });
});

router.put('/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      name?: string;
      email?: string;
      country?: string;
      phone?: string;
      bio?: string;
      timezone?: string;
      avatarColor?: string;
    }>(req.body);
    const name = asRequiredString(body.name, 'Full name', 80);
    const email = asRequiredString(body.email, 'Email', 120).toLowerCase();
    const country = body.country !== undefined ? asString(body.country, 100) : undefined;
    const phone = body.phone !== undefined ? normalizePhone(body.phone) : undefined;
    const bio = body.bio !== undefined ? asString(body.bio, 300) : undefined;
    const timezone = body.timezone !== undefined ? resolveTimezone(body.timezone) : undefined;
    const avatarColor = body.avatarColor && /^#[0-9a-fA-F]{6}$/.test(body.avatarColor) ? body.avatarColor : undefined;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }

    const existingWithEmail = await db.findOne('Users', { email });
    if (existingWithEmail && existingWithEmail._id !== req.userId!) {
      res.status(409).json({ error: 'This email is already used by another account' });
      return;
    }

    const updates: Partial<UserDoc> = { name, email };
    if (country !== undefined) updates.country = country;
    if (phone !== undefined) updates.phone = phone;
    if (bio !== undefined) updates.bio = bio;
    if (timezone !== undefined) updates.timezone = timezone;
    if (avatarColor !== undefined) updates.avatarColor = avatarColor;

    const updated = await db.updateById('Users', req.userId!, null, updates);
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (timezone) {
      const settings = await db.findOne('Settings', { userId: req.userId! });
      if (settings) {
        await db.updateById('Settings', settings._id, req.userId!, {
          timezone,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    res.json({
      user: serializeUser(updated),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/password', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{ currentPassword?: string; newPassword?: string }>(req.body);
    const currentPassword = asString(body.currentPassword, 128);
    const newPassword = asString(body.newPassword, 128);

    if (!currentPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'Current password and a new password (min 8 chars) are required' });
      return;
    }

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.updateById('Users', user._id, null, { passwordHash });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export default router;
