import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_SECRET;
}

export const AUTH_COOKIE_NAME = 'mylife_token';
export const DEVICE_COOKIE_NAME = 'hagelife_device';

export interface AuthRequest extends Request {
  userId?: string;
}

export function signAuthToken(userId: string): string {
  return jwt.sign({ sub: userId }, getJwtSecret(), { expiresIn: '7d' });
}

export function setAuthCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    path: '/',
  });
}

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export function getTrustedDeviceUserIds(req: Request): string[] {
  const cookies = parseCookies(req.headers.cookie);
  const raw = cookies[DEVICE_COOKIE_NAME];
  if (!raw) return [];
  try {
    const decoded = jwt.verify(raw, getJwtSecret()) as { typ?: string; uids?: unknown };
    if (decoded?.typ !== 'device_trust' || !Array.isArray(decoded.uids)) return [];
    return decoded.uids.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 5);
  } catch {
    return [];
  }
}

export function isTrustedDeviceForUser(req: Request, userId: string): boolean {
  return getTrustedDeviceUserIds(req).includes(userId);
}

export function addTrustedDeviceUser(req: Request, res: Response, userId: string): void {
  if (!userId) return;
  const existing = getTrustedDeviceUserIds(req).filter((id) => id !== userId);
  const uids = [userId, ...existing].slice(0, 5);
  const token = jwt.sign({ typ: 'device_trust', uids }, getJwtSecret(), { expiresIn: '90d' });
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(DEVICE_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    ...(isHttps ? { partitioned: true } : {}),
    maxAge: 90 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function verifySameOriginOrCustomHeader(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    let token: string | undefined;
    let usedCookie = false;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookies(req.headers.cookie);
      token = cookies[AUTH_COOKIE_NAME];
      usedCookie = Boolean(token);
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (usedCookie && !verifySameOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }

    const decoded = jwt.verify(token, getJwtSecret()) as { sub?: string };
    if (!decoded?.sub) {
      res.status(401).json({ error: 'Invalid authentication token' });
      return;
    }

    const user = await db.findById('Users', decoded.sub);
    if (!user) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }

    req.userId = user._id;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}
