import crypto from 'crypto';
import type { Request } from 'express';

const CHALLENGE_TTL_MS = 120_000;

interface PendingChallenge {
  challenge: string;
  userId: string;
  flow: 'register' | 'unlock';
  rpId: string;
  expiresAt: number;
}

const pendingChallenges = new Map<string, PendingChallenge>();

function pruneChallenges() {
  const now = Date.now();
  for (const [k, entry] of pendingChallenges.entries()) {
    if (entry.expiresAt <= now) {
      pendingChallenges.delete(k);
    }
  }
}

export function base64UrlToBuffer(val: string): Buffer {
  const normalized = val.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export function bufferToBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function getRpContext(req: Request): { rpId: string; originHost: string } {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost')
    .split(',')[0]
    .trim();
  const rpId = rawHost.replace(/:\d+$/, '').toLowerCase() || 'localhost';
  return { rpId, originHost: rawHost.toLowerCase() };
}

export function createBiometricChallenge(userId: string, flow: 'register' | 'unlock', rpId: string): string {
  pruneChallenges();
  const challenge = bufferToBase64Url(crypto.randomBytes(32));
  const key = `${userId}:${flow}`;
  pendingChallenges.set(key, {
    challenge,
    userId,
    flow,
    rpId,
    expiresAt: Date.now() + CHALLENGE_TTL_MS,
  });
  return challenge;
}

function consumeChallenge(userId: string, flow: 'register' | 'unlock', clientChallenge: string): PendingChallenge {
  pruneChallenges();
  const key = `${userId}:${flow}`;
  const stored = pendingChallenges.get(key);
  pendingChallenges.delete(key);
  if (!stored || stored.expiresAt <= Date.now()) {
    throw new Error('Biometric verification challenge expired. Please try again.');
  }
  const a = Buffer.from(stored.challenge, 'utf8');
  const b = Buffer.from(clientChallenge, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Invalid biometric challenge.');
  }
  return stored;
}

// Minimal strict CBOR decoder sufficient for WebAuthn attestationObject & COSE keys
type CborValue = number | string | Buffer | boolean | null | CborValue[] | Map<number | string, CborValue>;

function decodeCborItem(buf: Buffer, offset: number): { value: CborValue; nextOffset: number } {
  if (offset >= buf.length) throw new Error('Malformed CBOR payload');
  const initial = buf[offset];
  const major = initial >> 5;
  const addInfo = initial & 0x1f;
  let pos = offset + 1;

  const readUint = (info: number): number => {
    if (info < 24) return info;
    if (info === 24) {
      if (pos + 1 > buf.length) throw new Error('Truncated CBOR uint8');
      const v = buf.readUInt8(pos);
      pos += 1;
      return v;
    }
    if (info === 25) {
      if (pos + 2 > buf.length) throw new Error('Truncated CBOR uint16');
      const v = buf.readUInt16BE(pos);
      pos += 2;
      return v;
    }
    if (info === 26) {
      if (pos + 4 > buf.length) throw new Error('Truncated CBOR uint32');
      const v = buf.readUInt32BE(pos);
      pos += 4;
      return v;
    }
    throw new Error('Unsupported CBOR integer length');
  };

  if (major === 0) {
    return { value: readUint(addInfo), nextOffset: pos };
  }
  if (major === 1) {
    return { value: -1 - readUint(addInfo), nextOffset: pos };
  }
  if (major === 2) {
    const len = readUint(addInfo);
    if (pos + len > buf.length) throw new Error('Truncated CBOR byte string');
    const slice = buf.subarray(pos, pos + len);
    return { value: slice, nextOffset: pos + len };
  }
  if (major === 3) {
    const len = readUint(addInfo);
    if (pos + len > buf.length) throw new Error('Truncated CBOR text string');
    const str = buf.subarray(pos, pos + len).toString('utf8');
    return { value: str, nextOffset: pos + len };
  }
  if (major === 4) {
    const len = readUint(addInfo);
    const arr: CborValue[] = [];
    for (let i = 0; i < len; i++) {
      const item = decodeCborItem(buf, pos);
      arr.push(item.value);
      pos = item.nextOffset;
    }
    return { value: arr, nextOffset: pos };
  }
  if (major === 5) {
    const len = readUint(addInfo);
    const map = new Map<number | string, CborValue>();
    for (let i = 0; i < len; i++) {
      const k = decodeCborItem(buf, pos);
      pos = k.nextOffset;
      const v = decodeCborItem(buf, pos);
      pos = v.nextOffset;
      if (typeof k.value === 'number' || typeof k.value === 'string') {
        map.set(k.value, v.value);
      }
    }
    return { value: map, nextOffset: pos };
  }
  if (major === 7) {
    if (addInfo === 20) return { value: false, nextOffset: pos };
    if (addInfo === 21) return { value: true, nextOffset: pos };
    if (addInfo === 22) return { value: null, nextOffset: pos };
  }
  throw new Error(`Unsupported CBOR major type ${major}`);
}

function derLength(len: number): Buffer {
  if (len < 128) return Buffer.from([len]);
  if (len < 256) return Buffer.from([0x81, len]);
  return Buffer.from([0x82, (len >> 8) & 0xff, len & 0xff]);
}

function derWrap(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLength(content.length), content]);
}

function derPositiveInt(bytes: Buffer): Buffer {
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start++;
  let trimmed = bytes.subarray(start);
  if (trimmed[0] & 0x80) {
    trimmed = Buffer.concat([Buffer.from([0x00]), trimmed]);
  }
  return derWrap(0x02, trimmed);
}

function coseKeyToSpkiPem(coseBytes: Buffer): { publicKeyPem: string; alg: number } {
  const decoded = decodeCborItem(coseBytes, 0).value;
  if (!(decoded instanceof Map)) {
    throw new Error('Invalid COSE public key map');
  }
  const kty = decoded.get(1);
  const alg = decoded.get(3);

  // EC2 P-256 (ES256, alg -7)
  if (kty === 2 && alg === -7) {
    const crv = decoded.get(-1);
    const x = decoded.get(-2);
    const y = decoded.get(-3);
    if (crv !== 1 || !Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) {
      throw new Error('Invalid EC2 P-256 public key parameters');
    }
    // AlgorithmIdentifier SEQUENCE { OID ecPublicKey (1.2.840.10045.2.1), OID prime256v1 (1.2.840.10045.3.1.7) }
    const algId = Buffer.from('301306072a8648ce3d020106082a8648ce3d030107', 'hex');
    const point = Buffer.concat([Buffer.from([0x00, 0x04]), x, y]);
    const bitString = derWrap(0x03, point);
    const spkiDer = derWrap(0x30, Buffer.concat([algId, bitString]));
    const keyObj = crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    return {
      publicKeyPem: keyObj.export({ type: 'spki', format: 'pem' }).toString(),
      alg: -7,
    };
  }

  // RSA (RS256, alg -257)
  if (kty === 3 && alg === -257) {
    const n = decoded.get(-1);
    const e = decoded.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e) || n.length < 128) {
      throw new Error('Invalid RSA public key parameters');
    }
    const rsaPubSeq = derWrap(0x30, Buffer.concat([derPositiveInt(n), derPositiveInt(e)]));
    const algId = Buffer.from('300d06092a864886f70d0101010500', 'hex');
    const bitString = derWrap(0x03, Buffer.concat([Buffer.from([0x00]), rsaPubSeq]));
    const spkiDer = derWrap(0x30, Buffer.concat([algId, bitString]));
    const keyObj = crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    return {
      publicKeyPem: keyObj.export({ type: 'spki', format: 'pem' }).toString(),
      alg: -257,
    };
  }

  throw new Error('Unsupported biometric key algorithm');
}

function assertClientDataValid(
  clientDataJsonB64: string,
  expectedType: 'webauthn.create' | 'webauthn.get',
  expectedRpId: string
): { challenge: string; clientDataHash: Buffer } {
  const raw = base64UrlToBuffer(clientDataJsonB64);
  const parsed = JSON.parse(raw.toString('utf8')) as {
    type?: string;
    challenge?: string;
    origin?: string;
  };
  if (parsed.type !== expectedType) {
    throw new Error('Unexpected WebAuthn operation type');
  }
  if (!parsed.challenge || typeof parsed.challenge !== 'string') {
    throw new Error('Missing WebAuthn challenge');
  }
  if (!parsed.origin || typeof parsed.origin !== 'string') {
    throw new Error('Missing WebAuthn origin');
  }
  let originUrl: URL;
  try {
    originUrl = new URL(parsed.origin);
  } catch {
    throw new Error('Malformed WebAuthn origin');
  }
  const originHost = originUrl.hostname.toLowerCase();
  const isLocal = expectedRpId === 'localhost' && (originHost === 'localhost' || originHost === '127.0.0.1');
  if (!isLocal && originHost !== expectedRpId) {
    throw new Error('Biometric origin does not match application domain');
  }
  if (originUrl.protocol !== 'https:' && !isLocal) {
    throw new Error('Biometric authentication requires a secure HTTPS origin');
  }

  return {
    challenge: parsed.challenge,
    clientDataHash: crypto.createHash('sha256').update(raw).digest(),
  };
}

function assertRpAndFlags(authData: Buffer, expectedRpId: string, requireAttestedData: boolean) {
  if (authData.length < 37) {
    throw new Error('Authenticator data is too short');
  }
  const rpIdHash = authData.subarray(0, 32);
  const expectedHash = crypto.createHash('sha256').update(expectedRpId).digest();
  if (!crypto.timingSafeEqual(rpIdHash, expectedHash)) {
    throw new Error('Biometric RP ID mismatch');
  }
  const flags = authData[32];
  const userPresent = Boolean(flags & 0x01);
  const userVerified = Boolean(flags & 0x04);
  const attestedData = Boolean(flags & 0x40);
  if (!userPresent || !userVerified) {
    throw new Error('Fingerprint/biometric user verification was not completed');
  }
  if (requireAttestedData && !attestedData) {
    throw new Error('Missing attested biometric credential data');
  }
  const counter = authData.readUInt32BE(33);
  return { counter, attestedData };
}

export function verifyBiometricRegistration(input: {
  userId: string;
  clientDataJSON: string;
  attestationObject: string;
}): { credentialId: string; publicKeyPem: string; alg: number; counter: number } {
  const { challenge } = (() => {
    const raw = base64UrlToBuffer(input.clientDataJSON);
    const parsed = JSON.parse(raw.toString('utf8')) as { challenge?: string };
    return { challenge: parsed.challenge || '' };
  })();

  const stored = consumeChallenge(input.userId, 'register', challenge);
  assertClientDataValid(input.clientDataJSON, 'webauthn.create', stored.rpId);

  const attBuf = base64UrlToBuffer(input.attestationObject);
  const attDecoded = decodeCborItem(attBuf, 0).value;
  if (!(attDecoded instanceof Map)) {
    throw new Error('Invalid attestation object');
  }
  const authData = attDecoded.get('authData');
  if (!Buffer.isBuffer(authData)) {
    throw new Error('Missing authenticator data in attestation');
  }

  const { counter } = assertRpAndFlags(authData, stored.rpId, true);
  if (authData.length < 55) {
    throw new Error('Incomplete attested credential data');
  }
  // 32 rpIdHash + 1 flags + 4 counter + 16 aaguid = 53
  const credIdLen = authData.readUInt16BE(53);
  const credStart = 55;
  const credEnd = credStart + credIdLen;
  if (credIdLen === 0 || credEnd >= authData.length) {
    throw new Error('Invalid credential ID length in attestation');
  }
  const credentialId = bufferToBase64Url(authData.subarray(credStart, credEnd));
  const coseKeyBytes = authData.subarray(credEnd);
  const { publicKeyPem, alg } = coseKeyToSpkiPem(coseKeyBytes);

  return { credentialId, publicKeyPem, alg, counter };
}

export function verifyBiometricAssertion(input: {
  userId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  storedPublicKeyPem: string;
  storedAlg: number;
  storedCounter: number;
}): { newCounter: number } {
  const { challenge: rawChallenge } = (() => {
    const raw = base64UrlToBuffer(input.clientDataJSON);
    const parsed = JSON.parse(raw.toString('utf8')) as { challenge?: string };
    return { challenge: parsed.challenge || '' };
  })();

  const stored = consumeChallenge(input.userId, 'unlock', rawChallenge);
  const { clientDataHash } = assertClientDataValid(input.clientDataJSON, 'webauthn.get', stored.rpId);

  const authData = base64UrlToBuffer(input.authenticatorData);
  const { counter } = assertRpAndFlags(authData, stored.rpId, false);

  const signedPayload = Buffer.concat([authData, clientDataHash]);
  const signature = base64UrlToBuffer(input.signature);

  let verified = false;
  if (input.storedAlg === -7) {
    verified = crypto.verify(
      'sha256',
      signedPayload,
      { key: input.storedPublicKeyPem, dsaEncoding: 'der' },
      signature
    );
  } else if (input.storedAlg === -257) {
    verified = crypto.verify('sha256', signedPayload, input.storedPublicKeyPem, signature);
  }

  if (!verified) {
    throw new Error('Biometric signature verification failed');
  }

  if (input.storedCounter > 0 && counter <= input.storedCounter) {
    throw new Error('Biometric authenticator counter check failed');
  }

  return { newCounter: counter };
}
