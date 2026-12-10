export type CurrencyCode = 'USD' | 'SOS' | 'EUR' | 'GBP' | 'KES' | 'SAR' | 'AED';
export type LanguageCode = 'en' | 'so';
export type ThemeMode = 'dark' | 'light';

export interface UserProfile {
  _id: string;
  name: string;
  username?: string;
  email: string;
  country?: string;
  phone?: string;
  phoneVerified?: boolean;
  hasAppPin?: boolean;
  hasVaultPin?: boolean;
  hasBiometricCredential?: boolean;
  bio?: string;
  timezone?: string;
  avatarColor?: string;
  createdAt: string;
}

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerMethodKey = 'MWL' | 'UmmAlQura' | 'Egyptian' | 'Karachi' | 'ISNA' | 'Moonsighting';

export interface PrayerLocationPrefs {
  city: string;
  latitude: number;
  longitude: number;
  method: PrayerMethodKey;
}

export interface AdhanPrefs {
  enabled: boolean;
  soundEnabled: boolean;
  tone: 'hijaz' | 'fajr' | 'takbir' | 'custom';
  volume: number;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
}

export interface UserSettings {
  _id: string;
  userId: string;
  language: LanguageCode;
  theme: ThemeMode;
  timezone: string;
  preferredCurrency: CurrencyCode;
  exchangeRateSosPerUsd: number;
  dailyTasbihTarget: number;
  dailyQuranGoalPages: number;
  dailyWaterGoalMl: number;
  targetWeightKg: number;
  heightCm: number;
  vibrationEnabled: boolean;
  customDhikrs: Array<{ key: string; label: string; arabic?: string }>;
  notificationPrefs?: NotificationPreferences;
  prayerLocation?: PrayerLocationPrefs;
  adhanPrefs?: AdhanPrefs;
  autoLockOnLeave?: boolean;
  autoLockMode?: 'lock' | 'logout';
  biometricUnlockEnabled?: boolean;
}

export type NotificationCategory = 'worship' | 'finance' | 'life' | 'health' | 'custom';

export interface NotificationPreferences {
  enabled: boolean;
  browserPushEnabled: boolean;
  worship: boolean;
  finance: boolean;
  life: boolean;
  health: boolean;
  waterIntervalHours: number;
}

export interface AppNotificationItem {
  id: string;
  category: NotificationCategory;
  priority: 'high' | 'medium' | 'low';
  titleEn: string;
  titleSo: string;
  messageEn: string;
  messageSo: string;
  actionPath: string;
  createdAt: string;
  isRead: boolean;
  source: 'smart' | 'reminder';
  reminderId?: string;
}

export interface ReminderItem {
  _id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  time: string;
  repeat: 'daily' | 'once';
  date?: string;
  enabled: boolean;
  lastTriggeredDate?: string;
  createdAt: string;
}

export interface NotificationsResponse {
  today: string;
  timezone: string;
  unreadCount: number;
  notifications: AppNotificationItem[];
  reminders: ReminderItem[];
  preferences: NotificationPreferences;
}

export interface WalletItem {
  _id: string;
  name: string;
  type: 'cash' | 'bank' | 'evc_plus' | 'zaad' | 'other';
  currency: CurrencyCode;
  balance: number;
  createdAt: string;
}

export interface IncomeItem {
  _id: string;
  amount: number;
  currency: CurrencyCode;
  category: string;
  date: string;
  description: string;
  paymentMethod: string;
  walletId?: string;
}

export interface ExpenseItem {
  _id: string;
  amount: number;
  currency: CurrencyCode;
  category: string;
  date: string;
  paymentMethod: string;
  walletId?: string;
  notes: string;
}

export interface SavingsGoalItem {
  _id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  currency: CurrencyCode;
  targetDate?: string;
  notes: string;
}

export interface DebtItem {
  _id: string;
  direction: 'owed_to_me' | 'i_owe';
  personName: string;
  totalAmount: number;
  paidAmount: number;
  currency: CurrencyCode;
  dueDate?: string;
  notes: string;
  status: 'open' | 'partial' | 'settled';
}

export interface DebtPaymentItem {
  _id: string;
  debtId: string;
  amount: number;
  currency: CurrencyCode;
  date: string;
  paymentMethod: string;
  notes: string;
}

export interface DailyTaskItem {
  _id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  dueDate: string;
  completed: boolean;
}

export interface HabitItem {
  _id: string;
  title: string;
  category: string;
  completedDates: string[];
  currentStreak: number;
  bestStreak: number;
  weeklyCount: number;
  monthlyCount: number;
}

export interface GoalItem {
  _id: string;
  title: string;
  category: 'short_term' | 'long_term' | 'financial' | 'educational' | 'personal_development';
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline?: string;
  completed: boolean;
  notes: string;
}

export interface NoteItem {
  _id: string;
  title: string;
  content: string;
  category: string;
  isIslamic?: boolean;
  updatedAt: string;
  createdAt: string;
}

export type VaultCategory = 'certificate' | 'id' | 'photo' | 'document';

export interface VaultItem {
  _id: string;
  title: string;
  category: VaultCategory;
  docNumber?: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  notes: string;
  isFavorite?: boolean;
  hasFile: boolean;
  fileId?: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  updatedAt: string;
  createdAt: string;
}

export interface WeightRecordItem {
  _id: string;
  weightKg: number;
  heightCm?: number;
  targetWeightKg?: number;
  date: string;
  notes: string;
}

export interface WorkoutItem {
  _id: string;
  title: string;
  category: string;
  durationMinutes: number;
  caloriesBurned?: number;
  date: string;
  notes: string;
}

export interface MealItem {
  _id: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  name: string;
  calories?: number;
  date: string;
  notes: string;
}

export interface PrayerDayRecord {
  date: string;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  fajrMasjid?: boolean;
  dhuhrMasjid?: boolean;
  asrMasjid?: boolean;
  maghribMasjid?: boolean;
  ishaMasjid?: boolean;
}

export interface QuranDayRecord {
  date: string;
  surah: string;
  pagesRead: number;
  juz?: number;
  morningAdhkar: boolean;
  eveningAdhkar: boolean;
  fasting: boolean;
  fastingType?: string;
  notes: string;
}

export interface DashboardData {
  today: string;
  month: string;
  timezone: string;
  preferredCurrency: CurrencyCode;
  exchangeRateSosPerUsd: number;
  finance: {
    totalBalance: Record<string, number>;
    monthlyIncome: Record<string, number>;
    monthlyExpenses: Record<string, number>;
    totalSavings: Record<string, number>;
    owedToMe: Record<string, number>;
    iOwe: Record<string, number>;
    wallets: WalletItem[];
    chartSeries: Array<{ date: string; income: number; expense: number }>;
  };
  tasks: {
    pendingCount: number;
    completedToday: number;
    totalToday: number;
    items: DailyTaskItem[];
  };
  worship: {
    prayersCompletedToday: number;
    masjidPrayersToday: number;
    todayPrayer: {
      fajr: boolean;
      dhuhr: boolean;
      asr: boolean;
      maghrib: boolean;
      isha: boolean;
      fajrMasjid?: boolean;
      dhuhrMasjid?: boolean;
      asrMasjid?: boolean;
      maghribMasjid?: boolean;
      ishaMasjid?: boolean;
    };
    todayTasbihCount: number;
    dailyTasbihTarget: number;
  };
  health: {
    latestWeightKg: number | null;
    targetWeightKg: number;
    weeklyWorkoutMinutes: number;
    weeklyWorkoutCount: number;
    todayWaterMl: number;
    dailyWaterGoalMl: number;
  };
  goals: GoalItem[];
}
