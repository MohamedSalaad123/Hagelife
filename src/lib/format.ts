import type { CurrencyCode } from '../types/index.ts';

export const CURRENCY_OPTIONS: CurrencyCode[] = ['USD', 'SOS', 'EUR', 'GBP', 'KES', 'SAR', 'AED'];

export const GLOBAL_TIMEZONES = [
  'Africa/Mogadishu',
  'Africa/Nairobi',
  'Africa/Addis_Ababa',
  'Africa/Cairo',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Stockholm',
  'Europe/Berlin',
  'America/Toronto',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Melbourne',
];

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Mogadishu';
  } catch {
    return 'Africa/Mogadishu';
  }
}

export function getTodayMogadishu(timezone?: string): string {
  const tz = timezone || getBrowserTimezone();
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Mogadishu',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
}

export function formatMoney(amount: number, currency: CurrencyCode | string): string {
  if (currency === 'SOS') {
    return `SOS ${Math.round(amount).toLocaleString('en-US')}`;
  }
  const symbolMap: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
  };
  const prefix = symbolMap[currency];
  if (prefix) {
    return `${prefix}${amount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${currency} ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDualCurrencySummary(
  totals: Record<string, number>,
  preferred: CurrencyCode,
  exchangeRateSosPerUsd: number
): { primary: string; secondary: string; combinedNote?: string } {
  const primaryVal = totals[preferred] || 0;
  const primary = formatMoney(primaryVal, preferred);

  const otherEntries = Object.entries(totals)
    .filter(([cur, val]) => cur !== preferred && val !== 0)
    .map(([cur, val]) => formatMoney(val, cur));

  const secondary = otherEntries.length > 0 ? otherEntries.join(' · ') : (preferred === 'SOS' ? formatMoney(totals.USD || 0, 'USD') : formatMoney(totals.SOS || 0, 'SOS'));

  if (preferred === 'USD' && (totals.SOS || 0) > 0 && exchangeRateSosPerUsd > 0) {
    const converted = (totals.USD || 0) + (totals.SOS || 0) / exchangeRateSosPerUsd;
    return {
      primary,
      secondary,
      combinedNote: `≈ ${formatMoney(converted, 'USD')} (@ ${exchangeRateSosPerUsd.toLocaleString()})`,
    };
  }
  if (preferred === 'SOS' && (totals.USD || 0) > 0) {
    const converted = (totals.SOS || 0) + (totals.USD || 0) * exchangeRateSosPerUsd;
    return {
      primary,
      secondary,
      combinedNote: `≈ ${formatMoney(converted, 'SOS')} (@ ${exchangeRateSosPerUsd.toLocaleString()})`,
    };
  }

  return { primary, secondary };
}
