export const APP_TIMEZONE = 'Africa/Mogadishu';

export function resolveTimezone(tz?: unknown): string {
  if (typeof tz === 'string' && tz.trim()) {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: tz.trim() }).format(new Date());
      return tz.trim();
    } catch {
      return APP_TIMEZONE;
    }
  }
  return APP_TIMEZONE;
}

export function getMogadishuDate(date: Date = new Date(), timezone?: string): string {
  const tz = resolveTimezone(timezone);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getMogadishuMonth(date: Date = new Date(), timezone?: string): string {
  return getMogadishuDate(date, timezone).slice(0, 7);
}

export function getMogadishuYear(date: Date = new Date(), timezone?: string): string {
  return getMogadishuDate(date, timezone).slice(0, 4);
}

export function getPastDatesMogadishu(days: number, timezone?: string): string[] {
  const result: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    result.push(getMogadishuDate(d, timezone));
  }
  return result;
}

export function isValidDateStr(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
