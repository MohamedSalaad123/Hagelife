import bcrypt from 'bcryptjs';
import crypto from 'crypto';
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
import { defaultPrayerLocationForTimezone } from '../utils/prayerTimes.ts';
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

function normalizeUsername(raw: unknown): string {
  const cleaned = asString(raw, 32).replace(/^@+/, '').toLowerCase().trim();
  if (!cleaned) return '';
  if (!/^[a-z0-9._]{3,30}$/.test(cleaned)) {
    throw new Error('Username must be 3–30 characters using only letters, numbers, dots, or underscores');
  }
  return cleaned;
}

function canonicalPhoneKey(phone: string): string {
  return phone.replace(/[\s\-()]/g, '');
}

function maskPhone(phone: string): string {
  const key = canonicalPhoneKey(phone);
  if (key.length <= 6) return key;
  return `${key.slice(0, 4)}••••${key.slice(-3)}`;
}

const OTP_RUNTIME_SECRET = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function hashOtpCode(phoneKey: string, code: string): string {
  return crypto.createHmac('sha256', OTP_RUNTIME_SECRET).update(`${phoneKey}:${code}`).digest('hex');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function dispatchSmsViaTwilio(toPhone: string, code: string, language: 'en' | 'so'): Promise<boolean> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();
  if (!accountSid || !authToken || !fromNumber) {
    return false;
  }

  const bodyText =
    language === 'so'
      ? `HageLife: Lambarkaaga xaqiijinta waa ${code}. Wuxuu dhacayaa 10 daqiiqo gudahood.`
      : `HageLife: Your verification code is ${code}. It expires in 10 minutes.`;

  const params = new URLSearchParams({
    To: canonicalPhoneKey(toPhone),
    From: fromNumber,
    Body: bodyText,
  });

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const resp = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    }
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`SMS delivery failed (${resp.status})${errText ? ': ' + errText.slice(0, 120) : ''}`);
  }
  return true;
}

function serializeUser(user: UserDoc) {
  return {
    _id: user._id,
    name: user.name,
    username: user.username || '',
    email: user.email,
    country: user.country || '',
    phone: user.phone || '',
    phoneVerified: Boolean(user.phoneVerified),
    hasAppPin: Boolean(user.appPinHash),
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
      notificationPrefs: {
        enabled: true,
        browserPushEnabled: false,
        worship: true,
        finance: true,
        life: true,
        health: true,
        waterIntervalHours: 2,
      },
      prayerLocation: defaultPrayerLocationForTimezone(tz),
      adhanPrefs: {
        enabled: true,
        soundEnabled: true,
        tone: 'hijaz',
        volume: 0.85,
        fajr: true,
        dhuhr: true,
        asr: true,
        maghrib: true,
        isha: true,
      },
      readNotificationKeys: [],
      dismissedNotificationKeys: [],
      autoLockOnLeave: true,
      autoLockMode: 'lock',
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

router.post('/send-otp', async (req: Request, res: Response) => {
  try {
    const body = sanitizePlainObject<{ phone?: string; language?: string }>(req.body);
    const phone = normalizePhone(body.phone);
    if (!phone) {
      res.status(400).json({ error: 'Phone number is required to send an SMS code' });
      return;
    }

    const phoneKey = canonicalPhoneKey(phone);
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';

    // Rate-limit resend cooldown (25s)
    const existingOtps = await db.find('PhoneOtps', { phoneKey });
    const latest = [...existingOtps].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (latest) {
      const elapsedMs = Date.now() - new Date(latest.createdAt).getTime();
      if (elapsedMs < 25000 && !latest.used) {
        const waitSec = Math.max(1, Math.ceil((25000 - elapsedMs) / 1000));
        res.status(429).json({
          error:
            language === 'so'
              ? `Fadlan sug ${waitSec} ilbiriqsi ka hor intaadan codsan code cusub.`
              : `Please wait ${waitSec}s before requesting another SMS code.`,
        });
        return;
      }
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

    await db.insert('PhoneOtps', {
      phoneKey,
      codeHash: hashOtpCode(phoneKey, code),
      attempts: 0,
      used: false,
      expiresAt,
      createdAt: now.toISOString(),
    });

    const sentViaTwilio = await dispatchSmsViaTwilio(phone, code, language);
    if (sentViaTwilio) {
      res.json({
        ok: true,
        delivery: 'sms',
        maskedPhone: maskPhone(phone),
        expiresInSeconds: 600,
      });
      return;
    }

    res.json({
      ok: true,
      delivery: 'preview',
      previewCode: code,
      maskedPhone: maskPhone(phone),
      expiresInSeconds: 600,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/register', async (req: Request, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      name?: string;
      username?: string;
      email?: string;
      password?: string;
      country?: string;
      phone?: string;
      otpCode?: string;
      bio?: string;
      timezone?: string;
      preferredCurrency?: string;
      language?: string;
    }>(req.body);
    const name = asRequiredString(body.name, 'Full name', 80);
    const username = body.username !== undefined ? normalizeUsername(body.username) : '';
    const email = asRequiredString(body.email, 'Email', 120).toLowerCase();
    const password = asString(body.password, 128);
    const country = asString(body.country, 100);
    const phone = normalizePhone(body.phone);
    const otpCode = asString(body.otpCode, 12).replace(/\D/g, '');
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
    if (!phone) {
      res.status(400).json({ error: 'Phone number is required' });
      return;
    }
    if (!/^\d{6}$/.test(otpCode)) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Fadlan geli 6-da lambar ee SMS-ka xaqiijinta.'
            : 'Please enter the 6-digit SMS verification code.',
      });
      return;
    }

    const phoneKey = canonicalPhoneKey(phone);
    const otpRecords = await db.find('PhoneOtps', { phoneKey });
    const latestOtp = [...otpRecords]
      .filter((r) => !r.used)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

    if (!latestOtp) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Fadlan marka hore dir code-ka SMS-ka.'
            : 'Please request an SMS verification code first.',
      });
      return;
    }
    if (new Date(latestOtp.expiresAt).getTime() < Date.now()) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Code-ka SMS-ka wuu dhacay. Fadlan mid cusub codso.'
            : 'This SMS code has expired. Please request a new code.',
      });
      return;
    }
    if (latestOtp.attempts >= 5) {
      res.status(429).json({
        error:
          language === 'so'
            ? 'Isku dayo badan ayaa khaldamay. Fadlan codso code cusub.'
            : 'Too many invalid attempts. Please request a new SMS code.',
      });
      return;
    }

    const expectedHash = hashOtpCode(phoneKey, otpCode);
    if (!constantTimeHexEqual(latestOtp.codeHash, expectedHash)) {
      await db.updateById('PhoneOtps', latestOtp._id, null, {
        attempts: latestOtp.attempts + 1,
      });
      res.status(400).json({
        error:
          language === 'so'
            ? 'Code-ka SMS-ka waa khalad. Fadlan hubi oo mar kale geli.'
            : 'Invalid SMS verification code. Please check and try again.',
      });
      return;
    }

    const existingUser = await db.findOne('Users', { email });
    if (existingUser) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }
    if (username) {
      const existingUsername = await db.findOne('Users', { username });
      if (existingUsername) {
        res.status(409).json({ error: 'This username is already taken. Please choose another.' });
        return;
      }
    }

    await db.updateById('PhoneOtps', latestOtp._id, null, { used: true });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await db.insert('Users', {
      name,
      username,
      email,
      passwordHash,
      country,
      phone,
      phoneVerified: true,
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
    const body = sanitizePlainObject<{ email?: string; username?: string; password?: string }>(req.body);
    const identifier = asRequiredString(body.email || body.username, 'Email or username', 120).toLowerCase();
    const password = asString(body.password, 128);

    if (!password) {
      res.status(400).json({ error: 'Password is required' });
      return;
    }

    let user = identifier.includes('@') && !identifier.startsWith('@')
      ? await db.findOne('Users', { email: identifier })
      : await db.findOne('Users', { username: identifier.replace(/^@+/, '') });
    if (!user && identifier.includes('@')) {
      user = await db.findOne('Users', { email: identifier });
    }
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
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
      username?: string;
      email?: string;
      country?: string;
      phone?: string;
      bio?: string;
      timezone?: string;
      avatarColor?: string;
    }>(req.body);
    const name = asRequiredString(body.name, 'Full name', 80);
    const username = body.username !== undefined ? normalizeUsername(body.username) : undefined;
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

    if (username) {
      const existingWithUsername = await db.findOne('Users', { username });
      if (existingWithUsername && existingWithUsername._id !== req.userId!) {
        res.status(409).json({ error: 'This username is already used by another account' });
        return;
      }
    }

    const updates: Partial<UserDoc> = { name, email };
    if (username !== undefined) updates.username = username;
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

router.post('/unlock', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{ credential?: string }>(req.body);
    const credential = asString(body.credential, 128);
    if (!credential) {
      res.status(400).json({ error: 'Password or PIN is required to unlock' });
      return;
    }

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    let ok = false;
    if (user.appPinHash && /^\d{4,6}$/.test(credential)) {
      ok = await bcrypt.compare(credential, user.appPinHash);
    }
    if (!ok) {
      ok = await bcrypt.compare(credential, user.passwordHash);
    }

    if (!ok) {
      res.status(401).json({ error: 'Incorrect PIN or password' });
      return;
    }

    res.json({ ok: true, user: serializeUser(user) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/app-pin', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{ pin?: string; currentPassword?: string }>(req.body);
    const pin = asString(body.pin, 10).trim();
    const currentPassword = asString(body.currentPassword, 128);

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const pwValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!pwValid) {
      res.status(401).json({ error: 'Current account password is required' });
      return;
    }

    if (!pin) {
      const updated = await db.updateById('Users', user._id, null, { appPinHash: '' });
      res.json({ ok: true, user: serializeUser(updated || user) });
      return;
    }

    if (!/^\d{4,6}$/.test(pin)) {
      res.status(400).json({ error: 'App PIN must be 4 to 6 digits' });
      return;
    }

    const appPinHash = await bcrypt.hash(pin, 10);
    const updated = await db.updateById('Users', user._id, null, { appPinHash });
    res.json({ ok: true, user: serializeUser(updated || user) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export default router;
