import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { db, getDbMode } from '../db.ts';
import {
  addTrustedDeviceUser,
  clearAuthCookie,
  isTrustedDeviceForUser,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  type AuthRequest,
} from '../middleware/auth.ts';
import type { CurrencyCode, UserDoc } from '../models/schemas.ts';
import { defaultPrayerLocationForTimezone } from '../utils/prayerTimes.ts';
import { resolveTimezone } from '../utils/timezone.ts';
import { asCurrency, asRequiredString, asString, sanitizePlainObject } from '../utils/validate.ts';
import {
  bufferToBase64Url,
  createBiometricChallenge,
  getRpContext,
  verifyBiometricAssertion,
  verifyBiometricRegistration,
} from '../utils/webauthn.ts';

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
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return cleaned.startsWith('+') ? cleaned : `+${cleaned.replace(/^\+/, '')}`;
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

const otpIpBuckets = new Map<string, number[]>();

function checkOtpIpRateLimit(req: Request): boolean {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
      : '') ||
    req.ip ||
    'unknown';
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (otpIpBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 12) {
    otpIpBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  otpIpBuckets.set(ip, recent);
  if (otpIpBuckets.size > 500) {
    for (const [k, v] of otpIpBuckets.entries()) {
      const kept = v.filter((ts) => now - ts < windowMs);
      if (kept.length === 0) otpIpBuckets.delete(k);
      else otpIpBuckets.set(k, kept);
    }
  }
  return true;
}

function isBlockedPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.local') || h === '0.0.0.0' || h === '::1') {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  if (/^(fc|fd|fe80)/i.test(h)) {
    return true;
  }
  return false;
}

function isTwilioVerifyConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_VERIFY_SERVICE_SID?.trim()
  );
}

function getConfiguredSmsProvider(): 'twilio_verify' | 'twilio_sms' | 'africastalking' | 'vonage' | 'gateway' | null {
  if (isTwilioVerifyConfigured()) return 'twilio_verify';
  if (
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
    process.env.TWILIO_AUTH_TOKEN?.trim() &&
    (process.env.TWILIO_FROM_NUMBER?.trim() || process.env.TWILIO_MESSAGING_SERVICE_SID?.trim())
  ) {
    return 'twilio_sms';
  }
  if (process.env.AFRICASTALKING_API_KEY?.trim() && process.env.AFRICASTALKING_USERNAME?.trim()) {
    return 'africastalking';
  }
  if (process.env.VONAGE_API_KEY?.trim() && process.env.VONAGE_API_SECRET?.trim()) {
    return 'vonage';
  }
  if (process.env.SMS_GATEWAY_URL?.trim()) {
    return 'gateway';
  }
  return null;
}

async function sendViaTwilioVerify(toPhone: string): Promise<void> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
  const verifySid = process.env.TWILIO_VERIFY_SERVICE_SID!.trim();

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const params = new URLSearchParams({
    To: canonicalPhoneKey(toPhone),
    Channel: 'sms',
  });

  const resp = await fetch(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifySid)}/Verifications`,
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
    throw new Error(`SMS delivery failed (${resp.status})${errText ? ': ' + errText.slice(0, 140) : ''}`);
  }
}

async function checkViaTwilioVerify(toPhone: string, code: string): Promise<boolean> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
  const verifySid = process.env.TWILIO_VERIFY_SERVICE_SID!.trim();

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const params = new URLSearchParams({
    To: canonicalPhoneKey(toPhone),
    Code: code,
  });

  const resp = await fetch(
    `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifySid)}/VerificationCheck`,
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
    return false;
  }
  const data = (await resp.json().catch(() => null)) as { status?: string; valid?: boolean } | null;
  return data?.status === 'approved' || data?.valid === true;
}

async function dispatchSmsCode(
  toPhone: string,
  code: string,
  language: 'en' | 'so',
  purpose: 'register' | 'reset' = 'register'
): Promise<'twilio_verify' | 'twilio_sms' | 'africastalking' | 'vonage' | 'gateway'> {
  const provider = getConfiguredSmsProvider();
  if (!provider) {
    throw new Error(
      language === 'so'
        ? 'Adeegga dirista SMS-ka lama xirin (Twilio / Africa’s Talking). Fadlan ku dar furayaasha SMS ee server-ka si loola diro lambarkaaga.'
        : 'SMS delivery service is not configured yet. Please set Twilio, Africa’s Talking, or Vonage credentials in Secrets.'
    );
  }

  const OTP_EXPIRY_SECONDS = 90;
  const normalizedTo = canonicalPhoneKey(toPhone);
  const bodyText =
    purpose === 'reset'
      ? language === 'so'
        ? `HageLife: Code-ka beddelka furaha sirta waa ${code}. Wuxuu dhacayaa 1.5 daqiiqo (90 ilbiriqsi) gudahood.`
        : `HageLife: Your password reset code is ${code}. It expires in 1.5 minutes (90 seconds).`
      : language === 'so'
        ? `HageLife: Code-kaaga xaqiijinta waa ${code}. Wuxuu dhacayaa 1.5 daqiiqo (90 ilbiriqsi) gudahood.`
        : `HageLife: Your verification code is ${code}. It expires in 1.5 minutes (90 seconds).`;
  void OTP_EXPIRY_SECONDS;

  if (provider === 'twilio_verify') {
    await sendViaTwilioVerify(normalizedTo);
    return provider;
  }

  if (provider === 'twilio_sms') {
    const accountSid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
    const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();
    const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();

    const params = new URLSearchParams({
      To: normalizedTo,
      Body: bodyText,
    });
    if (messagingServiceSid) {
      params.set('MessagingServiceSid', messagingServiceSid);
    } else if (fromNumber) {
      params.set('From', fromNumber);
    }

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
      throw new Error(`SMS delivery failed (${resp.status})${errText ? ': ' + errText.slice(0, 140) : ''}`);
    }
    return provider;
  }

  if (provider === 'africastalking') {
    const apiKey = process.env.AFRICASTALKING_API_KEY!.trim();
    const username = process.env.AFRICASTALKING_USERNAME!.trim();
    const senderId = process.env.AFRICASTALKING_SENDER_ID?.trim();
    const endpoint =
      username === 'sandbox'
        ? 'https://api.sandbox.africastalking.com/version1/messaging'
        : 'https://api.africastalking.com/version1/messaging';

    const params = new URLSearchParams({
      username,
      to: normalizedTo,
      message: bodyText,
    });
    if (senderId) {
      params.set('from', senderId);
    }

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apiKey,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`SMS delivery failed (${resp.status})${errText ? ': ' + errText.slice(0, 140) : ''}`);
    }
    return provider;
  }

  if (provider === 'vonage') {
    const apiKey = process.env.VONAGE_API_KEY!.trim();
    const apiSecret = process.env.VONAGE_API_SECRET!.trim();
    const fromName = process.env.VONAGE_FROM_NAME?.trim() || 'HageLife';
    const resp = await fetch('https://rest.nexmo.com/sms/json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        api_secret: apiSecret,
        from: fromName,
        to: normalizedTo.replace(/^\+/, ''),
        text: bodyText,
      }),
    });
    const data = (await resp.json().catch(() => null)) as {
      messages?: Array<{ status?: string; 'error-text'?: string }>;
    } | null;
    const first = data?.messages?.[0];
    if (!resp.ok || (first && first.status !== '0')) {
      throw new Error(first?.['error-text'] || `SMS delivery failed (${resp.status})`);
    }
    return provider;
  }

  // Custom HTTPS SMS gateway
  const rawGateway = process.env.SMS_GATEWAY_URL!.trim();
  const parsed = new URL(rawGateway);
  if (parsed.protocol !== 'https:' || isBlockedPrivateHost(parsed.hostname)) {
    throw new Error('SMS gateway URL must be a valid public HTTPS endpoint');
  }
  const gatewayToken = process.env.SMS_GATEWAY_TOKEN?.trim();
  const resp = await fetch(parsed.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(gatewayToken ? { Authorization: `Bearer ${gatewayToken}` } : {}),
    },
    body: JSON.stringify({
      to: normalizedTo,
      message: bodyText,
      code,
      language,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`SMS delivery failed (${resp.status})${errText ? ': ' + errText.slice(0, 140) : ''}`);
  }
  return 'gateway';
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
    hasVaultPin: Boolean(user.vaultPinHash),
    hasBiometricCredential: Boolean(user.biometricCredentials && user.biometricCredentials.length > 0),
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
      biometricUnlockEnabled: false,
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
    const body = sanitizePlainObject<{
      phone?: string;
      email?: string;
      username?: string;
      language?: string;
    }>(req.body);
    const phone = normalizePhone(body.phone);
    if (!phone) {
      res.status(400).json({ error: 'Phone number is required to send an SMS code' });
      return;
    }

    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';

    if (typeof body.email === 'string' && body.email.trim()) {
      const email = asString(body.email, 120).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address' });
        return;
      }
      const existingEmail = await db.findOne('Users', { email });
      if (existingEmail) {
        res.status(409).json({
          error:
            language === 'so'
              ? 'Akoon leh email-kan horay ayuu u jiraa. Fadlan soo gal.'
              : 'An account with this email already exists. Please sign in.',
        });
        return;
      }
    }

    if (typeof body.username === 'string' && body.username.trim()) {
      const username = normalizeUsername(body.username);
      if (username) {
        const existingUsername = await db.findOne('Users', { username });
        if (existingUsername) {
          res.status(409).json({
            error:
              language === 'so'
                ? 'Username-kan horay ayaa loo qaatay. Fadlan mid kale dooro.'
                : 'This username is already taken. Please choose another.',
          });
          return;
        }
      }
    }

    const phoneKey = canonicalPhoneKey(phone);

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

    const otpExpirySeconds = 90;
    const code = String(crypto.randomInt(100000, 1000000));
    const configuredProvider = getConfiguredSmsProvider();
    const provider = configuredProvider ? await dispatchSmsCode(phone, code, language) : 'in_app_preview';
    const now = new Date();
    const expiresAt = new Date(now.getTime() + otpExpirySeconds * 1000).toISOString();

    await db.insert('PhoneOtps', {
      phoneKey,
      codeHash: provider === 'twilio_verify' ? hashOtpCode(phoneKey, 'twilio_verify') : hashOtpCode(phoneKey, code),
      attempts: 0,
      used: false,
      expiresAt,
      createdAt: now.toISOString(),
    });

    res.json({
      ok: true,
      delivery: configuredProvider ? 'sms' : 'preview',
      provider,
      ...(configuredProvider ? {} : { previewCode: code }),
      maskedPhone: maskPhone(phone),
      expiresInSeconds: otpExpirySeconds,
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

    if (isTwilioVerifyConfigured()) {
      const verified = await checkViaTwilioVerify(phone, otpCode);
      if (!verified) {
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
    } else {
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
      phoneVerified: Boolean(getConfiguredSmsProvider()),
      bio,
      timezone,
      avatarColor: '#16A37A',
      createdAt: new Date().toISOString(),
    });

    await ensureUserDefaults(user._id, { timezone, preferredCurrency, language });

    const token = signAuthToken(user._id);
    setAuthCookie(req, res, token);
    addTrustedDeviceUser(req, res, user._id);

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
    addTrustedDeviceUser(req, res, user._id);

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

async function findUserByIdentifier(identifier: string): Promise<UserDoc | null> {
  const clean = identifier.toLowerCase().trim();
  if (!clean) return null;
  let user =
    clean.includes('@') && !clean.startsWith('@')
      ? await db.findOne('Users', { email: clean })
      : await db.findOne('Users', { username: clean.replace(/^@+/, '') });
  if (!user && clean.includes('@')) {
    user = await db.findOne('Users', { email: clean });
  }
  return user;
}

function getPasswordFingerprint(passwordHash: string): string {
  return crypto.createHmac('sha256', OTP_RUNTIME_SECRET).update(passwordHash).digest('hex').slice(0, 16);
}

const phoneLast4Failures = new Map<string, number[]>();

function isPhoneLast4Locked(userId: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const recent = (phoneLast4Failures.get(userId) || []).filter((ts) => now - ts < windowMs);
  phoneLast4Failures.set(userId, recent);
  return recent.length >= 5;
}

function recordPhoneLast4Failure(userId: string): void {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const recent = (phoneLast4Failures.get(userId) || []).filter((ts) => now - ts < windowMs);
  recent.push(now);
  phoneLast4Failures.set(userId, recent);
}

router.post('/forgot-password/send-otp', async (req: Request, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      identifier?: string;
      phoneLast4?: string;
      language?: string;
    }>(req.body);
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';

    if (!checkOtpIpRateLimit(req)) {
      res.status(429).json({
        error:
          language === 'so'
            ? 'Codsiyo badan ayaad dirtay. Fadlan sug daqiiqado kadib mar kale isku day.'
            : 'Too many OTP requests. Please wait a few minutes and try again.',
      });
      return;
    }

    const identifier = asString(body.identifier, 120);
    if (!identifier) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Fadlan geli Email-kaaga ama Username-kaaga.'
            : 'Please enter your email or username.',
      });
      return;
    }

    const user = await findUserByIdentifier(identifier);
    if (!user) {
      res.status(404).json({
        error:
          language === 'so'
            ? 'Ma jiro akoon leh email-kan ama username-kan.'
            : 'No account found with this email or username.',
      });
      return;
    }

    if (!user.phone || user.phone.replace(/\D/g, '').length < 6) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Akoonkan kuma diiwaangashana lambar telefoon oo SMS loogu diro.'
            : 'This account does not have a registered phone number for SMS verification.',
      });
      return;
    }

    const phoneKey = canonicalPhoneKey(user.phone);
    const resetScopeKey = `reset:${user._id}:${phoneKey}`;
    const existingOtps = await db.find('PhoneOtps', { phoneKey: resetScopeKey });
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

    const configuredProvider = getConfiguredSmsProvider();
    if (!configuredProvider) {
      const isTrusted = process.env.NODE_ENV !== 'production' || isTrustedDeviceForUser(req, user._id);
      if (!isTrusted) {
        if (isPhoneLast4Locked(user._id)) {
          res.status(429).json({
            error:
              language === 'so'
                ? 'Isku dayo badan oo khaldan ayaa dhacay. Fadlan sug 15 daqiiqo.'
                : 'Too many failed verification attempts. Please wait 15 minutes and try again.',
          });
          return;
        }
        const phoneLast4 = asString(body.phoneLast4, 10).replace(/\D/g, '');
        const actualLast4 = user.phone.replace(/\D/g, '').slice(-4);
        if (!/^\d{4}$/.test(phoneLast4)) {
          res.status(409).json({
            requiresPhoneLast4: true,
            error:
              language === 'so'
                ? 'Si aad u hesho code-ka iyadoo aan adeegga SMS xirneyn, geli 4-ta lambar ee ugu dambeysa telefoonkaaga.'
                : 'To unlock your verification code on this browser, please enter the last 4 digits of your registered phone number.',
          });
          return;
        }
        if (!crypto.timingSafeEqual(Buffer.from(phoneLast4), Buffer.from(actualLast4))) {
          recordPhoneLast4Failure(user._id);
          res.status(400).json({
            requiresPhoneLast4: true,
            error:
              language === 'so'
                ? '4-ta lambar ee telefoonka ma saxna. Fadlan hubi.'
                : 'The last 4 digits do not match the registered phone number.',
          });
          return;
        }
        phoneLast4Failures.delete(user._id);
      }
    }

    const otpExpirySeconds = 90;
    const code = String(crypto.randomInt(100000, 1000000));
    const provider = configuredProvider
      ? await dispatchSmsCode(user.phone, code, language, 'reset')
      : 'in_app_preview';
    const now = new Date();
    const expiresAt = new Date(now.getTime() + otpExpirySeconds * 1000).toISOString();

    await db.insert('PhoneOtps', {
      phoneKey: resetScopeKey,
      codeHash:
        provider === 'twilio_verify'
          ? hashOtpCode(resetScopeKey, 'twilio_verify')
          : hashOtpCode(resetScopeKey, code),
      attempts: 0,
      used: false,
      expiresAt,
      createdAt: now.toISOString(),
    });

    res.json({
      ok: true,
      delivery: configuredProvider ? 'sms' : 'preview',
      provider,
      ...(configuredProvider ? {} : { previewCode: code }),
      maskedPhone: maskPhone(user.phone),
      expiresInSeconds: otpExpirySeconds,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/forgot-password/verify-otp', async (req: Request, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      identifier?: string;
      otpCode?: string;
      language?: string;
    }>(req.body);
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';
    const identifier = asString(body.identifier, 120);
    const otpCode = asString(body.otpCode, 12).replace(/\D/g, '');

    if (!identifier) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Fadlan geli Email-kaaga ama Username-kaaga.'
            : 'Please enter your email or username.',
      });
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

    const user = await findUserByIdentifier(identifier);
    if (!user || !user.phone) {
      res.status(404).json({
        error:
          language === 'so'
            ? 'Ma jiro akoon leh email-kan ama username-kan.'
            : 'No account found with this email or username.',
      });
      return;
    }

    const phoneKey = canonicalPhoneKey(user.phone);
    const resetScopeKey = `reset:${user._id}:${phoneKey}`;
    const otpRecords = await db.find('PhoneOtps', { phoneKey: resetScopeKey });
    const unusedOtps = [...otpRecords]
      .filter((r) => !r.used)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latestOtp = unusedOtps[0];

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

    if (isTwilioVerifyConfigured()) {
      const verified = await checkViaTwilioVerify(user.phone, otpCode);
      if (!verified) {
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
    } else {
      const expectedHash = hashOtpCode(resetScopeKey, otpCode);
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
    }

    for (const otpDoc of unusedOtps) {
      await db.updateById('PhoneOtps', otpDoc._id, null, { used: true });
    }

    const resetToken = jwt.sign(
      {
        sub: user._id,
        purpose: 'password_reset',
        phFp: getPasswordFingerprint(user.passwordHash),
      },
      OTP_RUNTIME_SECRET,
      { expiresIn: '5m' }
    );

    res.json({
      ok: true,
      resetToken,
      maskedPhone: maskPhone(user.phone),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/forgot-password/reset', async (req: Request, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      resetToken?: string;
      newPassword?: string;
      language?: string;
    }>(req.body);
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';
    const resetToken = asRequiredString(body.resetToken, 'Verification token', 1000);
    const newPassword = asString(body.newPassword, 128);

    if (newPassword.length < 8) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Furaha cusub waa inuu ahaadaa ugu yaraan 8 xaraf.'
            : 'New password must be at least 8 characters.',
      });
      return;
    }

    let decoded: { sub?: string; purpose?: string; phFp?: string };
    try {
      decoded = jwt.verify(resetToken, OTP_RUNTIME_SECRET) as {
        sub?: string;
        purpose?: string;
        phFp?: string;
      };
    } catch {
      res.status(401).json({
        error:
          language === 'so'
            ? 'Waqtiga xaqiijinta wuu dhacay. Fadlan mar kale code-ka codso.'
            : 'Your verification session expired. Please request a new SMS code.',
      });
      return;
    }

    if (decoded.purpose !== 'password_reset' || !decoded.sub || !decoded.phFp) {
      res.status(401).json({ error: 'Invalid password reset token' });
      return;
    }

    const user = await db.findById('Users', decoded.sub);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const currentFp = getPasswordFingerprint(user.passwordHash);
    if (!constantTimeHexEqual(currentFp, decoded.phFp)) {
      res.status(401).json({
        error:
          language === 'so'
            ? 'Code-kan horay ayaa loo isticmaalay. Fadlan mar kale isku day.'
            : 'This reset session was already used. Please request a new code.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.updateById('Users', user._id, null, {
      passwordHash,
      ...(getConfiguredSmsProvider() ? { phoneVerified: true } : {}),
    });
    addTrustedDeviceUser(req, res, user._id);

    res.json({
      ok: true,
      identifier: user.username || user.email,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const user = await db.findById('Users', req.userId!);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  addTrustedDeviceUser(req, res, user._id);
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

router.post('/biometric/register-options', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const { rpId } = getRpContext(req);
    const challenge = createBiometricChallenge(user._id, 'register', rpId);

    res.json({
      challenge,
      rp: {
        name: 'HageLife',
        id: rpId,
      },
      user: {
        id: bufferToBase64Url(Buffer.from(user._id, 'utf8')),
        name: user.email,
        displayName: user.name,
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      timeout: 90000,
      attestation: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      excludeCredentials: (user.biometricCredentials || []).map((c) => ({
        type: 'public-key',
        id: c.credentialId,
      })),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/biometric/register-verify', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      clientDataJSON?: string;
      attestationObject?: string;
      deviceName?: string;
    }>(req.body);
    const clientDataJSON = asRequiredString(body.clientDataJSON, 'clientDataJSON', 8000);
    const attestationObject = asRequiredString(body.attestationObject, 'attestationObject', 32000);
    const deviceName = asString(body.deviceName, 80);

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const verified = verifyBiometricRegistration({
      userId: user._id,
      clientDataJSON,
      attestationObject,
    });

    const existing = (user.biometricCredentials || []).filter(
      (c) => c.credentialId !== verified.credentialId
    );
    const updatedCreds = [
      ...existing.slice(-4),
      {
        credentialId: verified.credentialId,
        publicKeyPem: verified.publicKeyPem,
        alg: verified.alg,
        counter: verified.counter,
        deviceName: deviceName || 'Device Biometric',
        createdAt: new Date().toISOString(),
      },
    ];

    const updatedUser = await db.updateById('Users', user._id, null, {
      biometricCredentials: updatedCreds,
    });

    const settings = await db.findOne('Settings', { userId: user._id });
    let updatedSettings = settings;
    if (settings) {
      updatedSettings = await db.updateById('Settings', settings._id, user._id, {
        biometricUnlockEnabled: true,
        updatedAt: new Date().toISOString(),
      });
    }

    res.json({
      ok: true,
      user: serializeUser(updatedUser || user),
      settings: updatedSettings,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.delete('/biometric', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const updatedUser = await db.updateById('Users', user._id, null, {
      biometricCredentials: [],
    });

    const settings = await db.findOne('Settings', { userId: user._id });
    if (settings) {
      await db.updateById('Settings', settings._id, user._id, {
        biometricUnlockEnabled: false,
        updatedAt: new Date().toISOString(),
      });
    }

    res.json({ ok: true, user: serializeUser(updatedUser || user) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/biometric/unlock-options', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const settings = await db.findOne('Settings', { userId: user._id });
    if (!settings?.biometricUnlockEnabled) {
      res.status(403).json({
        error:
          settings?.language === 'so'
            ? 'Furiitaanka suulka waa ka xiran yahay Settings-ka.'
            : 'Fingerprint unlock is disabled in your Settings.',
      });
      return;
    }
    if (!user.biometricCredentials || user.biometricCredentials.length === 0) {
      res.status(400).json({
        error:
          settings?.language === 'so'
            ? 'Weli lama diiwaangelin suul qalabkan ah.'
            : 'No fingerprint is enrolled for this account yet.',
      });
      return;
    }

    const { rpId } = getRpContext(req);
    const challenge = createBiometricChallenge(user._id, 'unlock', rpId);

    res.json({
      challenge,
      rpId,
      timeout: 60000,
      userVerification: 'required',
      allowCredentials: user.biometricCredentials.map((c) => ({
        type: 'public-key',
        id: c.credentialId,
      })),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/biometric/unlock-verify', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      credentialId?: string;
      clientDataJSON?: string;
      authenticatorData?: string;
      signature?: string;
    }>(req.body);
    const credentialId = asRequiredString(body.credentialId, 'credentialId', 1024);
    const clientDataJSON = asRequiredString(body.clientDataJSON, 'clientDataJSON', 8000);
    const authenticatorData = asRequiredString(body.authenticatorData, 'authenticatorData', 4000);
    const signature = asRequiredString(body.signature, 'signature', 4000);

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const settings = await db.findOne('Settings', { userId: user._id });
    if (!settings?.biometricUnlockEnabled) {
      res.status(403).json({
        error:
          settings?.language === 'so'
            ? 'Furiitaanka suulka waa ka xiran yahay Settings-ka.'
            : 'Fingerprint unlock is disabled in your Settings.',
      });
      return;
    }

    const creds = user.biometricCredentials || [];
    const matched = creds.find((c) => c.credentialId === credentialId);
    if (!matched) {
      res.status(401).json({ error: 'Unrecognized biometric credential' });
      return;
    }

    const { newCounter } = verifyBiometricAssertion({
      userId: user._id,
      clientDataJSON,
      authenticatorData,
      signature,
      storedPublicKeyPem: matched.publicKeyPem,
      storedAlg: matched.alg,
      storedCounter: matched.counter,
    });

    const updatedCreds = creds.map((c) =>
      c.credentialId === credentialId ? { ...c, counter: newCounter } : c
    );
    const updatedUser = await db.updateById('Users', user._id, null, {
      biometricCredentials: updatedCreds,
    });

    res.json({ ok: true, user: serializeUser(updatedUser || user) });
  } catch (err) {
    res.status(401).json({ error: (err as Error).message });
  }
});

export default router;
