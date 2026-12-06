import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import type { PrayerLocationPrefs, PrayerMethodKey } from '../models/schemas.ts';

interface CityPreset {
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  method: PrayerMethodKey;
}

const DEFAULT_CITY_BY_TZ: CityPreset[] = [
  { city: 'Mogadishu', latitude: 2.0469, longitude: 45.3182, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Djibouti', latitude: 11.5721, longitude: 43.1456, timezone: 'Africa/Djibouti', method: 'MWL' },
  { city: 'Nairobi', latitude: -1.2921, longitude: 36.8219, timezone: 'Africa/Nairobi', method: 'MWL' },
  { city: 'Addis Ababa', latitude: 9.032, longitude: 38.7469, timezone: 'Africa/Addis_Ababa', method: 'MWL' },
  { city: 'Cairo', latitude: 30.0444, longitude: 31.2357, timezone: 'Africa/Cairo', method: 'Egyptian' },
  { city: 'Riyadh', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh', method: 'UmmAlQura' },
  { city: 'Dubai', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai', method: 'MWL' },
  { city: 'London', latitude: 51.5074, longitude: -0.1278, timezone: 'Europe/London', method: 'MWL' },
  { city: 'Stockholm', latitude: 59.3293, longitude: 18.0686, timezone: 'Europe/Stockholm', method: 'MWL' },
  { city: 'Oslo', latitude: 59.9139, longitude: 10.7522, timezone: 'Europe/Oslo', method: 'MWL' },
  { city: 'Berlin', latitude: 52.52, longitude: 13.405, timezone: 'Europe/Berlin', method: 'MWL' },
  { city: 'Toronto', latitude: 43.6532, longitude: -79.3832, timezone: 'America/Toronto', method: 'ISNA' },
  { city: 'New York', latitude: 40.7128, longitude: -74.006, timezone: 'America/New_York', method: 'ISNA' },
  { city: 'Minneapolis', latitude: 44.9778, longitude: -93.265, timezone: 'America/Chicago', method: 'ISNA' },
  { city: 'Melbourne', latitude: -37.8136, longitude: 144.9631, timezone: 'Australia/Melbourne', method: 'MWL' },
];

export function defaultPrayerLocationForTimezone(timezone: string): PrayerLocationPrefs {
  const match = DEFAULT_CITY_BY_TZ.find((c) => c.timezone === timezone);
  if (match) {
    return {
      city: match.city,
      latitude: match.latitude,
      longitude: match.longitude,
      method: match.method,
    };
  }
  return {
    city: 'Mogadishu',
    latitude: 2.0469,
    longitude: 45.3182,
    method: 'MWL',
  };
}

function getCalculationParams(method: PrayerMethodKey) {
  let params;
  switch (method) {
    case 'UmmAlQura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'Egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'Karachi':
      params = CalculationMethod.Karachi();
      break;
    case 'ISNA':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'Moonsighting':
      params = CalculationMethod.MoonsightingCommittee();
      break;
    case 'MWL':
    default:
      params = CalculationMethod.MuslimWorldLeague();
      break;
  }
  params.madhab = Madhab.Shafi;
  return params;
}

function formatHHMMInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export interface ComputedPrayerTimes {
  date: string;
  timezone: string;
  location: PrayerLocationPrefs;
  times: {
    fajr: string;
    sunrise: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  };
}

export function computePrayerTimesForDate(
  dateStr: string,
  timezone: string,
  location?: Partial<PrayerLocationPrefs>
): ComputedPrayerTimes {
  const fallback = defaultPrayerLocationForTimezone(timezone);
  const resolved: PrayerLocationPrefs = {
    city: typeof location?.city === 'string' && location.city.trim() ? location.city.trim() : fallback.city,
    latitude:
      typeof location?.latitude === 'number' && Number.isFinite(location.latitude)
        ? Math.max(-90, Math.min(90, location.latitude))
        : fallback.latitude,
    longitude:
      typeof location?.longitude === 'number' && Number.isFinite(location.longitude)
        ? Math.max(-180, Math.min(180, location.longitude))
        : fallback.longitude,
    method: location?.method || fallback.method,
  };

  const [year, month, day] = dateStr.split('-').map(Number);
  const targetDate = new Date(year, (month || 1) - 1, day || 1, 12, 0, 0);
  const pt = new PrayerTimes(
    new Coordinates(resolved.latitude, resolved.longitude),
    targetDate,
    getCalculationParams(resolved.method)
  );

  return {
    date: dateStr,
    timezone,
    location: resolved,
    times: {
      fajr: formatHHMMInTimezone(pt.fajr, timezone),
      sunrise: formatHHMMInTimezone(pt.sunrise, timezone),
      dhuhr: formatHHMMInTimezone(pt.dhuhr, timezone),
      asr: formatHHMMInTimezone(pt.asr, timezone),
      maghrib: formatHHMMInTimezone(pt.maghrib, timezone),
      isha: formatHHMMInTimezone(pt.isha, timezone),
    },
  };
}
