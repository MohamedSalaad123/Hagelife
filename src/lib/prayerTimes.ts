import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import type { PrayerKey, PrayerLocationPrefs, PrayerMethodKey, UserSettings } from '../types/index.ts';

export interface PrayerCityPreset {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  method: PrayerMethodKey;
}

export const PRESET_PRAYER_CITIES: PrayerCityPreset[] = [
  { city: 'Mogadishu', country: 'Somalia', latitude: 2.0469, longitude: 45.3182, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Hargeisa', country: 'Somalia', latitude: 9.56, longitude: 44.065, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Bosaso', country: 'Somalia', latitude: 11.2842, longitude: 49.1816, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Garowe', country: 'Somalia', latitude: 8.4021, longitude: 48.4845, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Kismayo', country: 'Somalia', latitude: -0.3582, longitude: 42.5454, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Baidoa', country: 'Somalia', latitude: 3.1138, longitude: 43.6498, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Galkayo', country: 'Somalia', latitude: 6.7697, longitude: 47.4308, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Beledweyne', country: 'Somalia', latitude: 4.7358, longitude: 45.2036, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Burao', country: 'Somalia', latitude: 9.5221, longitude: 45.5336, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Borama', country: 'Somalia', latitude: 9.9344, longitude: 43.1806, timezone: 'Africa/Mogadishu', method: 'MWL' },
  { city: 'Jigjiga', country: 'Ethiopia', latitude: 9.35, longitude: 42.8, timezone: 'Africa/Addis_Ababa', method: 'MWL' },
  { city: 'Djibouti', country: 'Djibouti', latitude: 11.5721, longitude: 43.1456, timezone: 'Africa/Djibouti', method: 'MWL' },
  { city: 'Nairobi', country: 'Kenya', latitude: -1.2921, longitude: 36.8219, timezone: 'Africa/Nairobi', method: 'MWL' },
  { city: 'Addis Ababa', country: 'Ethiopia', latitude: 9.032, longitude: 38.7469, timezone: 'Africa/Addis_Ababa', method: 'MWL' },
  { city: 'Cairo', country: 'Egypt', latitude: 30.0444, longitude: 31.2357, timezone: 'Africa/Cairo', method: 'Egyptian' },
  { city: 'Makkah', country: 'Saudi Arabia', latitude: 21.3891, longitude: 39.8579, timezone: 'Asia/Riyadh', method: 'UmmAlQura' },
  { city: 'Madinah', country: 'Saudi Arabia', latitude: 24.5247, longitude: 39.5692, timezone: 'Asia/Riyadh', method: 'UmmAlQura' },
  { city: 'Riyadh', country: 'Saudi Arabia', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh', method: 'UmmAlQura' },
  { city: 'Dubai', country: 'UAE', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai', method: 'MWL' },
  { city: 'London', country: 'UK', latitude: 51.5074, longitude: -0.1278, timezone: 'Europe/London', method: 'MWL' },
  { city: 'Stockholm', country: 'Sweden', latitude: 59.3293, longitude: 18.0686, timezone: 'Europe/Stockholm', method: 'MWL' },
  { city: 'Oslo', country: 'Norway', latitude: 59.9139, longitude: 10.7522, timezone: 'Europe/Oslo', method: 'MWL' },
  { city: 'Berlin', country: 'Germany', latitude: 52.52, longitude: 13.405, timezone: 'Europe/Berlin', method: 'MWL' },
  { city: 'Minneapolis', country: 'USA', latitude: 44.9778, longitude: -93.265, timezone: 'America/Chicago', method: 'ISNA' },
  { city: 'Toronto', country: 'Canada', latitude: 43.6532, longitude: -79.3832, timezone: 'America/Toronto', method: 'ISNA' },
  { city: 'New York', country: 'USA', latitude: 40.7128, longitude: -74.006, timezone: 'America/New_York', method: 'ISNA' },
  { city: 'Melbourne', country: 'Australia', latitude: -37.8136, longitude: 144.9631, timezone: 'Australia/Melbourne', method: 'MWL' },
];

export const PRAYER_CALC_METHODS: Array<{ value: PrayerMethodKey; label: string }> = [
  { value: 'MWL', label: 'Muslim World League (MWL)' },
  { value: 'UmmAlQura', label: 'Umm al-Qura (Makkah)' },
  { value: 'Egyptian', label: 'Egyptian General Authority' },
  { value: 'ISNA', label: 'ISNA (North America)' },
  { value: 'Karachi', label: 'University of Karachi' },
  { value: 'Moonsighting', label: 'Moonsighting Committee' },
];

export const PRAYER_META: Record<PrayerKey, { en: string; so: string; arabic: string }> = {
  fajr: { en: 'Fajr', so: 'Subax', arabic: 'الفجر' },
  dhuhr: { en: 'Dhuhr', so: 'Duhur', arabic: 'الظهر' },
  asr: { en: 'Asr', so: 'Casar', arabic: 'العصر' },
  maghrib: { en: 'Maghrib', so: 'Maqrib', arabic: 'المغرب' },
  isha: { en: 'Isha', so: 'Cishe', arabic: 'العشاء' },
};

export function resolvePrayerLocation(settings?: Partial<UserSettings>): PrayerLocationPrefs {
  if (
    settings?.prayerLocation &&
    typeof settings.prayerLocation.latitude === 'number' &&
    typeof settings.prayerLocation.longitude === 'number'
  ) {
    return settings.prayerLocation;
  }
  const tz = settings?.timezone || 'Africa/Mogadishu';
  const match = PRESET_PRAYER_CITIES.find((c) => c.timezone === tz) || PRESET_PRAYER_CITIES[0];
  return {
    city: match.city,
    latitude: match.latitude,
    longitude: match.longitude,
    method: match.method,
  };
}

function getCalcParams(method: PrayerMethodKey) {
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

function formatHHMM(date: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Africa/Mogadishu',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  }
}

function addOneDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1));
  return dt.toISOString().slice(0, 10);
}

export interface DailyPrayerSchedule {
  date: string;
  location: PrayerLocationPrefs;
  times: {
    fajr: string;
    sunrise: string;
    dhuhr: string;
    asr: string;
    maghrib: string;
    isha: string;
  };
  dates: {
    fajr: Date;
    sunrise: Date;
    dhuhr: Date;
    asr: Date;
    maghrib: Date;
    isha: Date;
  };
  nextPrayer: {
    key: PrayerKey;
    time: string;
    remainingSeconds: number;
    isTomorrow: boolean;
  };
}

export function getDailyPrayerSchedule(
  dateStr: string,
  location: PrayerLocationPrefs,
  timezone: string,
  nowMs: number = Date.now()
): DailyPrayerSchedule {
  const [year, month, day] = dateStr.split('-').map(Number);
  const baseDate = new Date(year, (month || 1) - 1, day || 1, 12, 0, 0);
  const coords = new Coordinates(location.latitude, location.longitude);
  const params = getCalcParams(location.method);
  const pt = new PrayerTimes(coords, baseDate, params);

  const times = {
    fajr: formatHHMM(pt.fajr, timezone),
    sunrise: formatHHMM(pt.sunrise, timezone),
    dhuhr: formatHHMM(pt.dhuhr, timezone),
    asr: formatHHMM(pt.asr, timezone),
    maghrib: formatHHMM(pt.maghrib, timezone),
    isha: formatHHMM(pt.isha, timezone),
  };

  const ordered: Array<{ key: PrayerKey; dt: Date; hhmm: string }> = [
    { key: 'fajr', dt: pt.fajr, hhmm: times.fajr },
    { key: 'dhuhr', dt: pt.dhuhr, hhmm: times.dhuhr },
    { key: 'asr', dt: pt.asr, hhmm: times.asr },
    { key: 'maghrib', dt: pt.maghrib, hhmm: times.maghrib },
    { key: 'isha', dt: pt.isha, hhmm: times.isha },
  ];

  const upcoming = ordered.find((item) => item.dt.getTime() > nowMs);
  let nextPrayer: DailyPrayerSchedule['nextPrayer'];

  if (upcoming) {
    nextPrayer = {
      key: upcoming.key,
      time: upcoming.hhmm,
      remainingSeconds: Math.max(0, Math.floor((upcoming.dt.getTime() - nowMs) / 1000)),
      isTomorrow: false,
    };
  } else {
    const tomorrowStr = addOneDay(dateStr);
    const [ty, tm, td] = tomorrowStr.split('-').map(Number);
    const tomorrowPt = new PrayerTimes(coords, new Date(ty, (tm || 1) - 1, td || 1, 12, 0, 0), params);
    nextPrayer = {
      key: 'fajr',
      time: formatHHMM(tomorrowPt.fajr, timezone),
      remainingSeconds: Math.max(0, Math.floor((tomorrowPt.fajr.getTime() - nowMs) / 1000)),
      isTomorrow: true,
    };
  }

  return {
    date: dateStr,
    location,
    times,
    dates: {
      fajr: pt.fajr,
      sunrise: pt.sunrise,
      dhuhr: pt.dhuhr,
      asr: pt.asr,
      maghrib: pt.maghrib,
      isha: pt.isha,
    },
    nextPrayer,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
