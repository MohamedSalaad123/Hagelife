export function sanitizePlainObject<T extends Record<string, unknown>>(input: unknown): T {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid JSON object payload');
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const nestedKeys = Object.keys(val as Record<string, unknown>);
      if (nestedKeys.some((k) => k.startsWith('$'))) {
        throw new Error('Invalid operator in input');
      }
    }
    clean[key] = val;
  }
  return clean as T;
}

export function asString(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function asRequiredString(val: unknown, field: string, maxLen = 200): string {
  const s = asString(val, maxLen);
  if (!s) {
    throw new Error(`${field} is required`);
  }
  return s;
}

export function asPositiveNumber(val: unknown, field: string): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`${field} must be a positive number`);
  }
  return Math.round(n * 100) / 100;
}

export function asNonNegativeNumber(val: unknown, field: string): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`${field} must be zero or greater`);
  }
  return Math.round(n * 100) / 100;
}

export const SUPPORTED_CURRENCIES = ['USD', 'SOS', 'EUR', 'GBP', 'KES', 'SAR', 'AED'] as const;

export function asCurrency(val: unknown): (typeof SUPPORTED_CURRENCIES)[number] {
  if (typeof val === 'string' && (SUPPORTED_CURRENCIES as readonly string[]).includes(val)) {
    return val as (typeof SUPPORTED_CURRENCIES)[number];
  }
  throw new Error('Currency must be one of USD, SOS, EUR, GBP, KES, SAR, AED');
}

export function asEnum<T extends string>(val: unknown, allowed: readonly T[], field: string): T {
  if (typeof val === 'string' && (allowed as readonly string[]).includes(val)) {
    return val as T;
  }
  throw new Error(`Invalid ${field}`);
}
