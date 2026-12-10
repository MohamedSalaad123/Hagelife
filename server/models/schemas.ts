import mongoose, { Schema } from 'mongoose';

export type CurrencyCode = 'USD' | 'SOS' | 'EUR' | 'GBP' | 'KES' | 'SAR' | 'AED';
const CURRENCY_ENUM = ['USD', 'SOS', 'EUR', 'GBP', 'KES', 'SAR', 'AED'];

export interface BiometricCredentialDoc {
  credentialId: string;
  publicKeyPem: string;
  alg: number;
  counter: number;
  deviceName?: string;
  createdAt: string;
}

export interface UserDoc {
  _id: string;
  name: string;
  username?: string;
  email: string;
  passwordHash: string;
  appPinHash?: string;
  vaultPinHash?: string;
  biometricCredentials?: BiometricCredentialDoc[];
  country?: string;
  phone?: string;
  phoneVerified?: boolean;
  bio?: string;
  timezone?: string;
  avatarColor?: string;
  createdAt: string;
}

export interface PhoneOtpDoc {
  _id: string;
  phoneKey: string;
  codeHash: string;
  attempts: number;
  used: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface WalletDoc {
  _id: string;
  userId: string;
  name: string;
  type: 'cash' | 'bank' | 'evc_plus' | 'zaad' | 'other';
  currency: CurrencyCode;
  balance: number;
  createdAt: string;
}

export interface IncomeDoc {
  _id: string;
  userId: string;
  amount: number;
  currency: CurrencyCode;
  category: string;
  date: string;
  description: string;
  paymentMethod: string;
  walletId?: string;
  createdAt: string;
}

export interface ExpenseDoc {
  _id: string;
  userId: string;
  amount: number;
  currency: CurrencyCode;
  category: string;
  date: string;
  paymentMethod: string;
  walletId?: string;
  notes: string;
  createdAt: string;
}

export interface SavingsDoc {
  _id: string;
  userId: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  currency: CurrencyCode;
  targetDate?: string;
  notes: string;
  createdAt: string;
}

export interface DebtDoc {
  _id: string;
  userId: string;
  direction: 'owed_to_me' | 'i_owe';
  personName: string;
  totalAmount: number;
  paidAmount: number;
  currency: CurrencyCode;
  dueDate?: string;
  notes: string;
  status: 'open' | 'partial' | 'settled';
  createdAt: string;
}

export interface DebtPaymentDoc {
  _id: string;
  userId: string;
  debtId: string;
  amount: number;
  currency: CurrencyCode;
  date: string;
  paymentMethod: string;
  walletId?: string;
  notes: string;
  createdAt: string;
}

export interface TasbihRecordDoc {
  _id: string;
  userId: string;
  date: string;
  dhikrKey: string;
  dhikrLabel: string;
  count: number;
  processedOpIds: string[];
  updatedAt: string;
}

export interface PrayerRecordDoc {
  _id: string;
  userId: string;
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
  updatedAt: string;
}

export interface QuranRecordDoc {
  _id: string;
  userId: string;
  date: string;
  surah: string;
  pagesRead: number;
  juz?: number;
  morningAdhkar: boolean;
  eveningAdhkar: boolean;
  fasting: boolean;
  fastingType?: string;
  notes: string;
  updatedAt: string;
}

export interface DailyTaskDoc {
  _id: string;
  userId: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  dueDate: string;
  completed: boolean;
  createdAt: string;
}

export interface HabitDoc {
  _id: string;
  userId: string;
  title: string;
  category: string;
  completedDates: string[];
  createdAt: string;
}

export interface GoalDoc {
  _id: string;
  userId: string;
  title: string;
  category: 'short_term' | 'long_term' | 'financial' | 'educational' | 'personal_development';
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline?: string;
  completed: boolean;
  notes: string;
  createdAt: string;
}

export interface WeightRecordDoc {
  _id: string;
  userId: string;
  weightKg: number;
  heightCm?: number;
  targetWeightKg?: number;
  date: string;
  notes: string;
  createdAt: string;
}

export interface WorkoutDoc {
  _id: string;
  userId: string;
  title: string;
  category: string;
  durationMinutes: number;
  caloriesBurned?: number;
  date: string;
  notes: string;
  createdAt: string;
}

export interface MealDoc {
  _id: string;
  userId: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  name: string;
  calories?: number;
  date: string;
  notes: string;
  createdAt: string;
}

export interface WaterRecordDoc {
  _id: string;
  userId: string;
  date: string;
  amountMl: number;
  glasses: number;
  updatedAt: string;
}

export interface NoteDoc {
  _id: string;
  userId: string;
  title: string;
  content: string;
  category: string;
  isIslamic?: boolean;
  updatedAt: string;
  createdAt: string;
}

export type VaultCategory = 'certificate' | 'id' | 'photo' | 'document';

export interface VaultItemDoc {
  _id: string;
  userId: string;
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

export interface VaultFileDoc {
  _id: string;
  userId: string;
  vaultItemId: string;
  fileName: string;
  mimeType: string;
  size: number;
  storage: 'mongo' | 'local';
  dataBase64?: string;
  createdAt: string;
}

export interface NotificationPreferences {
  enabled: boolean;
  browserPushEnabled: boolean;
  worship: boolean;
  finance: boolean;
  life: boolean;
  health: boolean;
  waterIntervalHours: number;
}

export interface ReminderDoc {
  _id: string;
  userId: string;
  title: string;
  message: string;
  category: 'worship' | 'finance' | 'life' | 'health' | 'custom';
  time: string;
  repeat: 'daily' | 'once';
  date?: string;
  enabled: boolean;
  lastTriggeredDate?: string;
  createdAt: string;
}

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

export interface SettingsDoc {
  _id: string;
  userId: string;
  language: 'en' | 'so';
  theme: 'dark' | 'light';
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
  readNotificationKeys?: string[];
  dismissedNotificationKeys?: string[];
  autoLockOnLeave?: boolean;
  autoLockMode?: 'lock' | 'logout';
  biometricUnlockEnabled?: boolean;
  updatedAt: string;
}

const userSchema = new Schema({
  name: { type: String, required: true },
  username: { type: String, lowercase: true, trim: true, index: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  appPinHash: { type: String, default: '' },
  vaultPinHash: { type: String, default: '' },
  biometricCredentials: {
    type: [
      {
        credentialId: { type: String, required: true },
        publicKeyPem: { type: String, required: true },
        alg: { type: Number, required: true },
        counter: { type: Number, default: 0 },
        deviceName: { type: String, default: '' },
        createdAt: { type: String, required: true },
      },
    ],
    default: [],
  },
  country: { type: String, default: '' },
  phone: { type: String, default: '' },
  phoneVerified: { type: Boolean, default: false },
  bio: { type: String, default: '' },
  timezone: { type: String, default: 'Africa/Mogadishu' },
  avatarColor: { type: String, default: '#16A37A' },
  createdAt: { type: String, required: true },
});

const walletSchema = new Schema({
  userId: { type: String, required: true, index: true },
  name: { type: String, required: true },
  type: { type: String, enum: ['cash', 'bank', 'evc_plus', 'zaad', 'other'], required: true },
  currency: { type: String, enum: CURRENCY_ENUM, required: true },
  balance: { type: Number, required: true, default: 0 },
  createdAt: { type: String, required: true },
});

const incomeSchema = new Schema({
  userId: { type: String, required: true, index: true },
  amount: { type: Number, required: true },
  currency: { type: String, enum: CURRENCY_ENUM, required: true },
  category: { type: String, required: true },
  date: { type: String, required: true, index: true },
  description: { type: String, default: '' },
  paymentMethod: { type: String, required: true },
  walletId: { type: String },
  createdAt: { type: String, required: true },
});

const expenseSchema = new Schema({
  userId: { type: String, required: true, index: true },
  amount: { type: Number, required: true },
  currency: { type: String, enum: CURRENCY_ENUM, required: true },
  category: { type: String, required: true },
  date: { type: String, required: true, index: true },
  paymentMethod: { type: String, required: true },
  walletId: { type: String },
  notes: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

const savingsSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  targetAmount: { type: Number, required: true },
  savedAmount: { type: Number, required: true, default: 0 },
  currency: { type: String, enum: CURRENCY_ENUM, required: true },
  targetDate: { type: String },
  notes: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

const debtSchema = new Schema({
  userId: { type: String, required: true, index: true },
  direction: { type: String, enum: ['owed_to_me', 'i_owe'], required: true },
  personName: { type: String, required: true },
  totalAmount: { type: Number, required: true },
  paidAmount: { type: Number, required: true, default: 0 },
  currency: { type: String, enum: CURRENCY_ENUM, required: true },
  dueDate: { type: String },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['open', 'partial', 'settled'], default: 'open' },
  createdAt: { type: String, required: true },
});

const debtPaymentSchema = new Schema({
  userId: { type: String, required: true, index: true },
  debtId: { type: String, required: true, index: true },
  amount: { type: Number, required: true },
  currency: { type: String, enum: CURRENCY_ENUM, required: true },
  date: { type: String, required: true },
  paymentMethod: { type: String, required: true },
  walletId: { type: String },
  notes: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

const tasbihRecordSchema = new Schema({
  userId: { type: String, required: true, index: true },
  date: { type: String, required: true, index: true },
  dhikrKey: { type: String, required: true },
  dhikrLabel: { type: String, required: true },
  count: { type: Number, required: true, default: 0 },
  processedOpIds: { type: [String], default: [] },
  updatedAt: { type: String, required: true },
});

const prayerRecordSchema = new Schema({
  userId: { type: String, required: true, index: true },
  date: { type: String, required: true, index: true },
  fajr: { type: Boolean, default: false },
  dhuhr: { type: Boolean, default: false },
  asr: { type: Boolean, default: false },
  maghrib: { type: Boolean, default: false },
  isha: { type: Boolean, default: false },
  fajrMasjid: { type: Boolean, default: false },
  dhuhrMasjid: { type: Boolean, default: false },
  asrMasjid: { type: Boolean, default: false },
  maghribMasjid: { type: Boolean, default: false },
  ishaMasjid: { type: Boolean, default: false },
  updatedAt: { type: String, required: true },
});

const quranRecordSchema = new Schema({
  userId: { type: String, required: true, index: true },
  date: { type: String, required: true, index: true },
  surah: { type: String, default: '' },
  pagesRead: { type: Number, default: 0 },
  juz: { type: Number },
  morningAdhkar: { type: Boolean, default: false },
  eveningAdhkar: { type: Boolean, default: false },
  fasting: { type: Boolean, default: false },
  fastingType: { type: String, default: '' },
  notes: { type: String, default: '' },
  updatedAt: { type: String, required: true },
});

const dailyTaskSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  dueDate: { type: String, required: true },
  completed: { type: Boolean, default: false },
  createdAt: { type: String, required: true },
});

const habitSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  category: { type: String, default: 'Personal' },
  completedDates: { type: [String], default: [] },
  createdAt: { type: String, required: true },
});

const goalSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  category: {
    type: String,
    enum: ['short_term', 'long_term', 'financial', 'educational', 'personal_development'],
    required: true,
  },
  targetValue: { type: Number, required: true },
  currentValue: { type: Number, default: 0 },
  unit: { type: String, default: '%' },
  deadline: { type: String },
  completed: { type: Boolean, default: false },
  notes: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

const weightRecordSchema = new Schema({
  userId: { type: String, required: true, index: true },
  weightKg: { type: Number, required: true },
  heightCm: { type: Number },
  targetWeightKg: { type: Number },
  date: { type: String, required: true },
  notes: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

const workoutSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  category: { type: String, required: true },
  durationMinutes: { type: Number, required: true },
  caloriesBurned: { type: Number },
  date: { type: String, required: true },
  notes: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

const mealSchema = new Schema({
  userId: { type: String, required: true, index: true },
  mealType: { type: String, enum: ['breakfast', 'lunch', 'dinner', 'snack'], required: true },
  name: { type: String, required: true },
  calories: { type: Number },
  date: { type: String, required: true },
  notes: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

const waterRecordSchema = new Schema({
  userId: { type: String, required: true, index: true },
  date: { type: String, required: true, index: true },
  amountMl: { type: Number, default: 0 },
  glasses: { type: Number, default: 0 },
  updatedAt: { type: String, required: true },
});

const noteSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  content: { type: String, default: '' },
  category: { type: String, default: 'General' },
  isIslamic: { type: Boolean, default: false },
  updatedAt: { type: String, required: true },
  createdAt: { type: String, required: true },
});

const reminderSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  message: { type: String, default: '' },
  category: { type: String, enum: ['worship', 'finance', 'life', 'health', 'custom'], default: 'custom' },
  time: { type: String, required: true },
  repeat: { type: String, enum: ['daily', 'once'], default: 'daily' },
  date: { type: String },
  enabled: { type: Boolean, default: true },
  lastTriggeredDate: { type: String },
  createdAt: { type: String, required: true },
});

const settingsSchema = new Schema({
  userId: { type: String, required: true, unique: true },
  language: { type: String, enum: ['en', 'so'], default: 'en' },
  theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
  timezone: { type: String, default: 'Africa/Mogadishu' },
  preferredCurrency: { type: String, enum: CURRENCY_ENUM, default: 'USD' },
  exchangeRateSosPerUsd: { type: Number, default: 27000 },
  dailyTasbihTarget: { type: Number, default: 100 },
  dailyQuranGoalPages: { type: Number, default: 4 },
  dailyWaterGoalMl: { type: Number, default: 2500 },
  targetWeightKg: { type: Number, default: 72 },
  heightCm: { type: Number, default: 175 },
  vibrationEnabled: { type: Boolean, default: true },
  customDhikrs: { type: [{ key: String, label: String, arabic: String }], default: [] },
  notificationPrefs: {
    type: {
      enabled: { type: Boolean, default: true },
      browserPushEnabled: { type: Boolean, default: false },
      worship: { type: Boolean, default: true },
      finance: { type: Boolean, default: true },
      life: { type: Boolean, default: true },
      health: { type: Boolean, default: true },
      waterIntervalHours: { type: Number, default: 2 },
    },
    default: () => ({
      enabled: true,
      browserPushEnabled: false,
      worship: true,
      finance: true,
      life: true,
      health: true,
      waterIntervalHours: 2,
    }),
  },
  readNotificationKeys: { type: [String], default: [] },
  dismissedNotificationKeys: { type: [String], default: [] },
  prayerLocation: {
    type: {
      city: { type: String, default: 'Mogadishu' },
      latitude: { type: Number, default: 2.0469 },
      longitude: { type: Number, default: 45.3182 },
      method: {
        type: String,
        enum: ['MWL', 'UmmAlQura', 'Egyptian', 'Karachi', 'ISNA', 'Moonsighting'],
        default: 'MWL',
      },
    },
  },
  adhanPrefs: {
    type: {
      enabled: { type: Boolean, default: true },
      soundEnabled: { type: Boolean, default: true },
      tone: { type: String, enum: ['hijaz', 'fajr', 'takbir', 'custom'], default: 'hijaz' },
      volume: { type: Number, default: 0.85 },
      fajr: { type: Boolean, default: true },
      dhuhr: { type: Boolean, default: true },
      asr: { type: Boolean, default: true },
      maghrib: { type: Boolean, default: true },
      isha: { type: Boolean, default: true },
    },
  },
  autoLockOnLeave: { type: Boolean, default: true },
  autoLockMode: { type: String, enum: ['lock', 'logout'], default: 'lock' },
  biometricUnlockEnabled: { type: Boolean, default: false },
  updatedAt: { type: String, required: true },
});

const phoneOtpSchema = new Schema({
  phoneKey: { type: String, required: true, index: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  used: { type: Boolean, default: false },
  expiresAt: { type: String, required: true },
  createdAt: { type: String, required: true },
});

const vaultItemSchema = new Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  category: { type: String, enum: ['certificate', 'id', 'photo', 'document'], required: true, index: true },
  docNumber: { type: String, default: '' },
  issuer: { type: String, default: '' },
  issueDate: { type: String, default: '' },
  expiryDate: { type: String, default: '' },
  notes: { type: String, default: '' },
  isFavorite: { type: Boolean, default: false },
  hasFile: { type: Boolean, default: false },
  fileId: { type: String, default: '' },
  fileName: { type: String, default: '' },
  mimeType: { type: String, default: '' },
  fileSize: { type: Number, default: 0 },
  updatedAt: { type: String, required: true },
  createdAt: { type: String, required: true },
});

const vaultFileSchema = new Schema({
  userId: { type: String, required: true, index: true },
  vaultItemId: { type: String, required: true, index: true },
  fileName: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  storage: { type: String, enum: ['mongo', 'local'], required: true },
  dataBase64: { type: String, default: '' },
  createdAt: { type: String, required: true },
});

export const MongoModels = {
  Users: mongoose.models.Users || mongoose.model('Users', userSchema),
  PhoneOtps: mongoose.models.PhoneOtps || mongoose.model('PhoneOtps', phoneOtpSchema),
  Wallets: mongoose.models.Wallets || mongoose.model('Wallets', walletSchema),
  Income: mongoose.models.Income || mongoose.model('Income', incomeSchema),
  Expenses: mongoose.models.Expenses || mongoose.model('Expenses', expenseSchema),
  Savings: mongoose.models.Savings || mongoose.model('Savings', savingsSchema),
  Debts: mongoose.models.Debts || mongoose.model('Debts', debtSchema),
  DebtPayments: mongoose.models.DebtPayments || mongoose.model('DebtPayments', debtPaymentSchema),
  TasbihRecords: mongoose.models.TasbihRecords || mongoose.model('TasbihRecords', tasbihRecordSchema),
  PrayerRecords: mongoose.models.PrayerRecords || mongoose.model('PrayerRecords', prayerRecordSchema),
  QuranRecords: mongoose.models.QuranRecords || mongoose.model('QuranRecords', quranRecordSchema),
  DailyTasks: mongoose.models.DailyTasks || mongoose.model('DailyTasks', dailyTaskSchema),
  Habits: mongoose.models.Habits || mongoose.model('Habits', habitSchema),
  Goals: mongoose.models.Goals || mongoose.model('Goals', goalSchema),
  WeightRecords: mongoose.models.WeightRecords || mongoose.model('WeightRecords', weightRecordSchema),
  Workouts: mongoose.models.Workouts || mongoose.model('Workouts', workoutSchema),
  Meals: mongoose.models.Meals || mongoose.model('Meals', mealSchema),
  WaterRecords: mongoose.models.WaterRecords || mongoose.model('WaterRecords', waterRecordSchema),
  Notes: mongoose.models.Notes || mongoose.model('Notes', noteSchema),
  Reminders: mongoose.models.Reminders || mongoose.model('Reminders', reminderSchema),
  Settings: mongoose.models.Settings || mongoose.model('Settings', settingsSchema),
  VaultItems: mongoose.models.VaultItems || mongoose.model('VaultItems', vaultItemSchema),
  VaultFiles: mongoose.models.VaultFiles || mongoose.model('VaultFiles', vaultFileSchema),
};
