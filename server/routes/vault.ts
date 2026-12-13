import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { db, getDbMode } from '../db.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import type { VaultCategory } from '../models/schemas.ts';
import { isValidDateStr } from '../utils/timezone.ts';
import {
  asEnum,
  asRequiredString,
  asString,
  sanitizePlainObject,
} from '../utils/validate.ts';

const router = Router();
router.use(requireAuth);

const VAULT_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getVaultSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : VAULT_EPHEMERAL_SECRET;
}

function getVaultPinFingerprint(vaultPinHash: string): string {
  return crypto.createHmac('sha256', getVaultSecret()).update(vaultPinHash).digest('hex').slice(0, 16);
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function signVaultToken(userId: string, vaultPinHash: string): string {
  return jwt.sign(
    {
      sub: userId,
      typ: 'vault_access',
      vpFp: getVaultPinFingerprint(vaultPinHash),
    },
    getVaultSecret(),
    { expiresIn: '20m' }
  );
}

const vaultPinFailures = new Map<string, number[]>();

function isVaultPinLocked(userId: string): boolean {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const recent = (vaultPinFailures.get(userId) || []).filter((ts) => now - ts < windowMs);
  vaultPinFailures.set(userId, recent);
  return recent.length >= 5;
}

function recordVaultPinFailure(userId: string): void {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const recent = (vaultPinFailures.get(userId) || []).filter((ts) => now - ts < windowMs);
  recent.push(now);
  vaultPinFailures.set(userId, recent);
}

function clearVaultPinFailures(userId: string): void {
  vaultPinFailures.delete(userId);
}

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const VAULT_STORAGE_ROOT = path.resolve(process.cwd(), 'data', 'vault_files');

function sanitizeSafeSegment(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned) {
    throw new Error('Invalid identifier');
  }
  return cleaned;
}

function resolveLocalVaultFilePath(userId: string, fileId: string): string {
  const safeUser = sanitizeSafeSegment(userId);
  const safeFile = sanitizeSafeSegment(fileId);
  const userDir = path.resolve(VAULT_STORAGE_ROOT, safeUser);
  if (!userDir.startsWith(VAULT_STORAGE_ROOT + path.sep)) {
    throw new Error('Invalid vault path');
  }
  const filePath = path.resolve(userDir, `${safeFile}.bin`);
  if (!filePath.startsWith(userDir + path.sep)) {
    throw new Error('Invalid vault file path');
  }
  return filePath;
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || 'vault-document').replace(/[\r\n"\\/:*?<>|]+/g, '_').trim();
  return base.slice(0, 140) || 'vault-document';
}

function verifyFileMagicBytes(mimeType: string, buf: Buffer): boolean {
  if (buf.length === 0) return false;
  if (mimeType === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/gif') {
    const header = buf.subarray(0, 6).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
  }
  if (mimeType === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  }
  return true;
}

interface ParsedFilePayload {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}

function parseUploadedFile(rawFile: unknown): ParsedFilePayload {
  const obj = sanitizePlainObject<{
    fileName?: string;
    mimeType?: string;
    dataBase64?: string;
  }>(rawFile);
  const fileName = sanitizeFileName(asRequiredString(obj.fileName, 'File name', 180));
  const rawMimeInput = asRequiredString(obj.mimeType, 'File type', 120).toLowerCase();
  const rawMime =
    rawMimeInput === 'image/jpg' || rawMimeInput === 'image/pjpeg'
      ? 'image/jpeg'
      : rawMimeInput === 'image/x-png'
        ? 'image/png'
        : rawMimeInput;
  if (!ALLOWED_MIME_TYPES.has(rawMime)) {
    throw new Error('Unsupported file type. Upload JPG, PNG, WEBP, GIF, HEIC, PDF, TXT, or DOC/DOCX.');
  }
  const rawData = asRequiredString(obj.dataBase64, 'File data', 13 * 1024 * 1024);
  const base64Clean = rawData.includes(',') ? rawData.slice(rawData.indexOf(',') + 1) : rawData;
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(base64Clean)) {
    throw new Error('Invalid encoded file payload');
  }
  const buffer = Buffer.from(base64Clean, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    throw new Error('File must be between 1 byte and 8 MB');
  }
  if (!verifyFileMagicBytes(rawMime, buffer)) {
    throw new Error('File content does not match the declared file type');
  }
  return { fileName, mimeType: rawMime, buffer };
}

async function storeVaultFile(
  userId: string,
  vaultItemId: string,
  parsed: ParsedFilePayload
): Promise<{ fileId: string; fileName: string; mimeType: string; fileSize: number }> {
  const mode = getDbMode();
  const createdAt = new Date().toISOString();
  if (mode === 'mongodb') {
    const fileDoc = await db.insert('VaultFiles', {
      userId,
      vaultItemId,
      fileName: parsed.fileName,
      mimeType: parsed.mimeType,
      size: parsed.buffer.length,
      storage: 'mongo',
      dataBase64: parsed.buffer.toString('base64'),
      createdAt,
    });
    return {
      fileId: fileDoc._id,
      fileName: parsed.fileName,
      mimeType: parsed.mimeType,
      fileSize: parsed.buffer.length,
    };
  }

  const fileDoc = await db.insert('VaultFiles', {
    userId,
    vaultItemId,
    fileName: parsed.fileName,
    mimeType: parsed.mimeType,
    size: parsed.buffer.length,
    storage: 'local',
    createdAt,
  });

  const filePath = resolveLocalVaultFilePath(userId, fileDoc._id);
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  await fs.promises.writeFile(filePath, parsed.buffer);

  return {
    fileId: fileDoc._id,
    fileName: parsed.fileName,
    mimeType: parsed.mimeType,
    fileSize: parsed.buffer.length,
  };
}

async function removeVaultFileById(userId: string, fileId?: string): Promise<void> {
  if (!fileId) return;
  const fileDoc = await db.findById('VaultFiles', fileId, userId);
  if (!fileDoc) return;
  if (fileDoc.storage === 'local') {
    try {
      const filePath = resolveLocalVaultFilePath(userId, fileDoc._id);
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
    } catch {
      // ignore missing file cleanup errors
    }
  }
  await db.deleteById('VaultFiles', fileDoc._id, userId);
}

async function requireVaultUnlock(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawHeader = req.headers['x-vault-token'];
    const token = typeof rawHeader === 'string' ? rawHeader.trim() : '';
    if (!token) {
      res.status(403).json({ error: 'Vault is locked. Please enter your Vault PIN.', vaultLocked: true });
      return;
    }

    const decoded = jwt.verify(token, getVaultSecret()) as {
      sub?: string;
      typ?: string;
      vpFp?: string;
    };
    if (decoded.typ !== 'vault_access' || !decoded.sub || decoded.sub !== req.userId || !decoded.vpFp) {
      res.status(403).json({ error: 'Invalid Vault unlock session.', vaultLocked: true });
      return;
    }

    const user = await db.findById('Users', req.userId!);
    if (!user || !user.vaultPinHash) {
      res.status(403).json({ error: 'Please set up a Vault PIN first.', vaultLocked: true });
      return;
    }

    const currentFp = getVaultPinFingerprint(user.vaultPinHash);
    if (!constantTimeHexEqual(currentFp, decoded.vpFp)) {
      res.status(403).json({ error: 'Vault PIN changed. Please unlock again.', vaultLocked: true });
      return;
    }

    next();
  } catch {
    res.status(403).json({ error: 'Vault session expired. Please enter your Vault PIN.', vaultLocked: true });
  }
}

router.get('/status', async (req: AuthRequest, res: Response) => {
  const user = await db.findById('Users', req.userId!);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ hasVaultPin: Boolean(user.vaultPinHash) });
});

router.post('/pin/setup', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      pin?: string;
      confirmPin?: string;
      language?: string;
    }>(req.body);
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';
    const pin = asString(body.pin, 10).trim();
    const confirmPin = asString(body.confirmPin, 10).trim();

    if (!/^\d{4,6}$/.test(pin)) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'PIN-ka Kaydka waa inuu ahaadaa 4 ilaa 6 lambar.'
            : 'Vault PIN must be 4 to 6 digits.',
      });
      return;
    }
    if (pin !== confirmPin) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Labada PIN ee aad gelisay isma laha.'
            : 'Vault PIN entries do not match.',
      });
      return;
    }

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (user.vaultPinHash) {
      res.status(409).json({
        error:
          language === 'so'
            ? 'PIN-ka Kaydka horay ayaa loo dejiyay. Fadlan ku fur PIN-kaaga.'
            : 'Vault PIN is already set. Unlock with your existing PIN.',
      });
      return;
    }

    const vaultPinHash = await bcrypt.hash(pin, 10);
    await db.updateById('Users', user._id, null, { vaultPinHash });
    const vaultToken = signVaultToken(user._id, vaultPinHash);

    res.json({
      ok: true,
      hasVaultPin: true,
      vaultToken,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/pin/unlock', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{ pin?: string; language?: string }>(req.body);
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';
    const pin = asString(body.pin, 10).trim();

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (!user.vaultPinHash) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Fadlan marka hore samee PIN-ka Kaydka.'
            : 'Please create a Vault PIN first.',
      });
      return;
    }

    if (isVaultPinLocked(user._id)) {
      res.status(429).json({
        error:
          language === 'so'
            ? 'Isku dayo badan oo khaldan. Fadlan sug 5 daqiiqo ama ku beddel furaha akoonka.'
            : 'Too many incorrect PIN attempts. Please wait 5 minutes or reset with your account password.',
      });
      return;
    }

    if (!/^\d{4,6}$/.test(pin)) {
      recordVaultPinFailure(user._id);
      res.status(401).json({
        error:
          language === 'so'
            ? 'PIN-ka Kaydka waa khalad.'
            : 'Incorrect Vault PIN.',
      });
      return;
    }

    const ok = await bcrypt.compare(pin, user.vaultPinHash);
    if (!ok) {
      recordVaultPinFailure(user._id);
      res.status(401).json({
        error:
          language === 'so'
            ? 'PIN-ka Kaydka waa khalad. Fadlan hubi oo mar kale geli.'
            : 'Incorrect Vault PIN. Please check and try again.',
      });
      return;
    }

    clearVaultPinFailures(user._id);
    const vaultToken = signVaultToken(user._id, user.vaultPinHash);
    res.json({ ok: true, vaultToken });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/pin', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<{
      newPin?: string;
      confirmPin?: string;
      currentPin?: string;
      currentPassword?: string;
      language?: string;
    }>(req.body);
    const language: 'en' | 'so' = body.language === 'so' ? 'so' : 'en';
    const newPin = asString(body.newPin, 10).trim();
    const confirmPin = asString(body.confirmPin, 10).trim();
    const currentPin = asString(body.currentPin, 10).trim();
    const currentPassword = asString(body.currentPassword, 128);

    if (!/^\d{4,6}$/.test(newPin)) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'PIN-ka cusub waa inuu ahaadaa 4 ilaa 6 lambar.'
            : 'New Vault PIN must be 4 to 6 digits.',
      });
      return;
    }
    if (body.confirmPin !== undefined && newPin !== confirmPin) {
      res.status(400).json({
        error:
          language === 'so'
            ? 'Labada PIN ee cusub isma laha.'
            : 'New Vault PIN entries do not match.',
      });
      return;
    }

    const user = await db.findById('Users', req.userId!);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    let verified = false;
    if (currentPassword) {
      verified = await bcrypt.compare(currentPassword, user.passwordHash);
    } else if (currentPin && user.vaultPinHash && /^\d{4,6}$/.test(currentPin)) {
      verified = await bcrypt.compare(currentPin, user.vaultPinHash);
    } else if (!user.vaultPinHash && !currentPassword) {
      verified = false;
    }

    if (!verified) {
      res.status(401).json({
        error:
          language === 'so'
            ? 'Fadlan geli PIN-kii hore ee Kaydka ama furaha sirta ee akoonkaaga si aad u xaqiijiso.'
            : 'Please enter your current Vault PIN or account password to verify.',
      });
      return;
    }

    const vaultPinHash = await bcrypt.hash(newPin, 10);
    await db.updateById('Users', user._id, null, { vaultPinHash });
    clearVaultPinFailures(user._id);
    const vaultToken = signVaultToken(user._id, vaultPinHash);

    res.json({
      ok: true,
      hasVaultPin: true,
      vaultToken,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get('/', requireVaultUnlock, async (req: AuthRequest, res: Response) => {
  const allItems = await db.find('VaultItems', { userId: req.userId! });
  const q = asString(req.query.q, 100).toLowerCase();
  const category = asString(req.query.category, 40);
  const favoritesOnly = req.query.favorites === '1';

  const filtered = allItems
    .filter((item) => {
      if (category && category !== 'all' && item.category !== category) return false;
      if (favoritesOnly && !item.isFavorite) return false;
      if (q) {
        const hay = `${item.title} ${item.issuer || ''} ${item.docNumber || ''} ${item.notes || ''} ${item.fileName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)) || b.updatedAt.localeCompare(a.updatedAt));

  res.json({ items: filtered, totalCount: allItems.length });
});

router.post('/', requireVaultUnlock, async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const title = asRequiredString(body.title, 'Title', 140);
    const category = asEnum<VaultCategory>(
      body.category ?? 'document',
      ['certificate', 'id', 'photo', 'document'] as const,
      'category'
    );
    const docNumber = asString(body.docNumber, 100);
    const issuer = asString(body.issuer, 120);
    const issueDate = isValidDateStr(body.issueDate) ? body.issueDate : '';
    const expiryDate = isValidDateStr(body.expiryDate) ? body.expiryDate : '';
    const notes = asString(body.notes, 2000);
    const isFavorite = Boolean(body.isFavorite);

    let parsedFile: ParsedFilePayload | null = null;
    if (body.file !== undefined && body.file !== null) {
      parsedFile = parseUploadedFile(body.file);
    }

    const now = new Date().toISOString();
    const created = await db.insert('VaultItems', {
      userId: req.userId!,
      title,
      category,
      docNumber,
      issuer,
      issueDate,
      expiryDate,
      notes,
      isFavorite,
      hasFile: false,
      fileId: '',
      fileName: '',
      mimeType: '',
      fileSize: 0,
      createdAt: now,
      updatedAt: now,
    });

    let finalItem = created;
    if (parsedFile) {
      const stored = await storeVaultFile(req.userId!, created._id, parsedFile);
      const updated = await db.updateById('VaultItems', created._id, req.userId!, {
        hasFile: true,
        fileId: stored.fileId,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        fileSize: stored.fileSize,
        updatedAt: new Date().toISOString(),
      });
      if (updated) finalItem = updated;
    }

    res.status(201).json({ item: finalItem });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/:id', requireVaultUnlock, async (req: AuthRequest, res: Response) => {
  try {
    const itemId = String(req.params.id);
    const existing = await db.findById('VaultItems', itemId, req.userId!);
    if (!existing) {
      res.status(404).json({ error: 'Vault item not found' });
      return;
    }

    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (body.title !== undefined) updates.title = asRequiredString(body.title, 'Title', 140);
    if (body.category !== undefined) {
      updates.category = asEnum<VaultCategory>(
        body.category,
        ['certificate', 'id', 'photo', 'document'] as const,
        'category'
      );
    }
    if (body.docNumber !== undefined) updates.docNumber = asString(body.docNumber, 100);
    if (body.issuer !== undefined) updates.issuer = asString(body.issuer, 120);
    if (body.issueDate !== undefined) updates.issueDate = isValidDateStr(body.issueDate) ? body.issueDate : '';
    if (body.expiryDate !== undefined) updates.expiryDate = isValidDateStr(body.expiryDate) ? body.expiryDate : '';
    if (body.notes !== undefined) updates.notes = asString(body.notes, 2000);
    if (typeof body.isFavorite === 'boolean') updates.isFavorite = body.isFavorite;

    if (body.removeFile === true) {
      await removeVaultFileById(req.userId!, existing.fileId);
      updates.hasFile = false;
      updates.fileId = '';
      updates.fileName = '';
      updates.mimeType = '';
      updates.fileSize = 0;
    } else if (body.file !== undefined && body.file !== null) {
      const parsedFile = parseUploadedFile(body.file);
      const stored = await storeVaultFile(req.userId!, existing._id, parsedFile);
      await removeVaultFileById(req.userId!, existing.fileId);
      updates.hasFile = true;
      updates.fileId = stored.fileId;
      updates.fileName = stored.fileName;
      updates.mimeType = stored.mimeType;
      updates.fileSize = stored.fileSize;
    }

    const item = await db.updateById('VaultItems', existing._id, req.userId!, updates);
    res.json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.delete('/:id', requireVaultUnlock, async (req: AuthRequest, res: Response) => {
  const itemId = String(req.params.id);
  const existing = await db.findById('VaultItems', itemId, req.userId!);
  if (!existing) {
    res.status(404).json({ error: 'Vault item not found' });
    return;
  }

  await removeVaultFileById(req.userId!, existing.fileId);
  await db.deleteById('VaultItems', existing._id, req.userId!);
  res.json({ ok: true });
});

router.get('/:id/file', requireVaultUnlock, async (req: AuthRequest, res: Response) => {
  try {
    const itemId = String(req.params.id);
    const item = await db.findById('VaultItems', itemId, req.userId!);
    if (!item || !item.hasFile || !item.fileId) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const fileDoc = await db.findById('VaultFiles', item.fileId, req.userId!);
    if (!fileDoc) {
      res.status(404).json({ error: 'Stored file not found' });
      return;
    }

    let buffer: Buffer;
    if (fileDoc.storage === 'mongo' && fileDoc.dataBase64) {
      buffer = Buffer.from(fileDoc.dataBase64, 'base64');
    } else {
      const filePath = resolveLocalVaultFilePath(req.userId!, fileDoc._id);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'File content missing on storage' });
        return;
      }
      buffer = await fs.promises.readFile(filePath);
    }

    const safeName = sanitizeFileName(fileDoc.fileName);
    const previewRequested = req.query.preview === '1';
    const inlineSafe =
      previewRequested &&
      (fileDoc.mimeType.startsWith('image/') || fileDoc.mimeType === 'application/pdf');

    res.setHeader('Content-Type', fileDoc.mimeType || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader(
      'Content-Disposition',
      `${inlineSafe ? 'inline' : 'attachment'}; filename="${safeName}"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export default router;
