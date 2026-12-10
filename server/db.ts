import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import {
  MongoModels,
  type UserDoc,
  type PhoneOtpDoc,
  type WalletDoc,
  type IncomeDoc,
  type ExpenseDoc,
  type SavingsDoc,
  type DebtDoc,
  type DebtPaymentDoc,
  type TasbihRecordDoc,
  type PrayerRecordDoc,
  type QuranRecordDoc,
  type DailyTaskDoc,
  type HabitDoc,
  type GoalDoc,
  type WeightRecordDoc,
  type WorkoutDoc,
  type MealDoc,
  type WaterRecordDoc,
  type NoteDoc,
  type ReminderDoc,
  type SettingsDoc,
  type VaultItemDoc,
  type VaultFileDoc,
} from './models/schemas.ts';

export interface CollectionMap {
  Users: UserDoc;
  PhoneOtps: PhoneOtpDoc;
  Wallets: WalletDoc;
  Income: IncomeDoc;
  Expenses: ExpenseDoc;
  Savings: SavingsDoc;
  Debts: DebtDoc;
  DebtPayments: DebtPaymentDoc;
  TasbihRecords: TasbihRecordDoc;
  PrayerRecords: PrayerRecordDoc;
  QuranRecords: QuranRecordDoc;
  DailyTasks: DailyTaskDoc;
  Habits: HabitDoc;
  Goals: GoalDoc;
  WeightRecords: WeightRecordDoc;
  Workouts: WorkoutDoc;
  Meals: MealDoc;
  WaterRecords: WaterRecordDoc;
  Notes: NoteDoc;
  Reminders: ReminderDoc;
  Settings: SettingsDoc;
  VaultItems: VaultItemDoc;
  VaultFiles: VaultFileDoc;
}

export type CollectionName = keyof CollectionMap;

const COLLECTION_NAMES: CollectionName[] = [
  'Users',
  'PhoneOtps',
  'Wallets',
  'Income',
  'Expenses',
  'Savings',
  'Debts',
  'DebtPayments',
  'TasbihRecords',
  'PrayerRecords',
  'QuranRecords',
  'DailyTasks',
  'Habits',
  'Goals',
  'WeightRecords',
  'Workouts',
  'Meals',
  'WaterRecords',
  'Notes',
  'Reminders',
  'Settings',
  'VaultItems',
  'VaultFiles',
];

type LocalDbShape = {
  [K in CollectionName]: CollectionMap[K][];
};

function createEmptyDb(): LocalDbShape {
  return {
    Users: [],
    PhoneOtps: [],
    Wallets: [],
    Income: [],
    Expenses: [],
    Savings: [],
    Debts: [],
    DebtPayments: [],
    TasbihRecords: [],
    PrayerRecords: [],
    QuranRecords: [],
    DailyTasks: [],
    Habits: [],
    Goals: [],
    WeightRecords: [],
    Workouts: [],
    Meals: [],
    WaterRecords: [],
    Notes: [],
    Reminders: [],
    Settings: [],
    VaultItems: [],
    VaultFiles: [],
  };
}

let useMongo = false;
let localCache: LocalDbShape | null = null;
let writeQueue: Promise<void> = Promise.resolve();

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'mylife.db.json');

function loadLocalDb(): LocalDbShape {
  if (localCache) return localCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    localCache = createEmptyDb();
    fs.writeFileSync(DATA_FILE, JSON.stringify(localCache, null, 2), 'utf8');
    return localCache;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalDbShape>;
    const empty = createEmptyDb();
    for (const key of COLLECTION_NAMES) {
      if (Array.isArray(parsed[key])) {
        (empty[key] as unknown[]) = parsed[key] as unknown[];
      }
    }
    localCache = empty;
    return localCache;
  } catch {
    localCache = createEmptyDb();
    return localCache;
  }
}

function flushLocalDb(): Promise<void> {
  if (!localCache) return Promise.resolve();
  const snapshot = JSON.stringify(localCache, null, 2);
  writeQueue = writeQueue.then(async () => {
    if (!fs.existsSync(DATA_DIR)) {
      await fs.promises.mkdir(DATA_DIR, { recursive: true });
    }
    const tmp = `${DATA_FILE}.tmp`;
    await fs.promises.writeFile(tmp, snapshot, 'utf8');
    await fs.promises.rename(tmp, DATA_FILE);
  });
  return writeQueue;
}

export async function initDatabase(): Promise<{ mode: 'mongodb' | 'local' }> {
  const uri = process.env.MONGODB_URI?.trim();
  if (uri) {
    try {
      await mongoose.connect(uri);
      useMongo = true;
      console.log('[DB] Connected to MongoDB Atlas');
      return { mode: 'mongodb' };
    } catch (err) {
      console.error('[DB] MongoDB connection failed, falling back to local file store:', (err as Error).message);
    }
  }
  loadLocalDb();
  useMongo = false;
  console.log('[DB] Using persistent local JSON database at data/mylife.db.json');
  return { mode: 'local' };
}

export function getDbMode(): 'mongodb' | 'local' {
  return useMongo ? 'mongodb' : 'local';
}

function normalizeDoc<T extends { _id: unknown }>(doc: T): Omit<T, '_id'> & { _id: string } {
  const obj = typeof (doc as unknown as { toObject?: () => unknown }).toObject === 'function'
    ? ((doc as unknown as { toObject: () => Record<string, unknown> }).toObject())
    : ({ ...(doc as unknown as Record<string, unknown>) });
  if (obj._id !== undefined && obj._id !== null) {
    obj._id = String(obj._id);
  }
  delete obj.__v;
  return obj as unknown as Omit<T, '_id'> & { _id: string };
}

function matchesFilter<T extends Record<string, unknown>>(item: T, filter: Partial<T>): boolean {
  for (const [k, v] of Object.entries(filter)) {
    if (v === undefined) continue;
    if (item[k] !== v) return false;
  }
  return true;
}

export const db = {
  async count<K extends CollectionName>(col: K, filter: Partial<CollectionMap[K]> = {}): Promise<number> {
    if (useMongo) {
      const model = MongoModels[col] as mongoose.Model<CollectionMap[K]>;
      return model.countDocuments(filter as Record<string, unknown>);
    }
    const data = loadLocalDb();
    return data[col].filter((item) => matchesFilter(item as unknown as Record<string, unknown>, filter as Record<string, unknown>)).length;
  },

  async find<K extends CollectionName>(col: K, filter: Partial<CollectionMap[K]> = {}): Promise<CollectionMap[K][]> {
    if (useMongo) {
      const model = MongoModels[col] as mongoose.Model<CollectionMap[K]>;
      const docs = await model.find(filter as Record<string, unknown>).lean();
      return docs.map((d) => normalizeDoc(d as { _id: unknown })) as unknown as CollectionMap[K][];
    }
    const data = loadLocalDb();
    return data[col]
      .filter((item) => matchesFilter(item as unknown as Record<string, unknown>, filter as Record<string, unknown>))
      .map((item) => structuredClone(item));
  },

  async findOne<K extends CollectionName>(col: K, filter: Partial<CollectionMap[K]>): Promise<CollectionMap[K] | null> {
    if (useMongo) {
      const model = MongoModels[col] as mongoose.Model<CollectionMap[K]>;
      const doc = await model.findOne(filter as Record<string, unknown>).lean();
      return doc ? (normalizeDoc(doc as { _id: unknown }) as unknown as CollectionMap[K]) : null;
    }
    const data = loadLocalDb();
    const found = data[col].find((item) => matchesFilter(item as unknown as Record<string, unknown>, filter as Record<string, unknown>));
    return found ? structuredClone(found) : null;
  },

  async findById<K extends CollectionName>(col: K, id: string, userId?: string): Promise<CollectionMap[K] | null> {
    if (useMongo) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const model = MongoModels[col] as mongoose.Model<CollectionMap[K]>;
      const query: Record<string, unknown> = { _id: id };
      if (userId) query.userId = userId;
      const doc = await model.findOne(query).lean();
      return doc ? (normalizeDoc(doc as { _id: unknown }) as unknown as CollectionMap[K]) : null;
    }
    const data = loadLocalDb();
    const found = data[col].find((item) => {
      if (item._id !== id) return false;
      if (userId && 'userId' in item && (item as { userId?: string }).userId !== userId) return false;
      return true;
    });
    return found ? structuredClone(found) : null;
  },

  async insert<K extends CollectionName>(col: K, payload: Omit<CollectionMap[K], '_id'>): Promise<CollectionMap[K]> {
    if (useMongo) {
      const model = MongoModels[col] as unknown as mongoose.Model<Record<string, unknown>>;
      const created = await model.create(payload as Record<string, unknown>);
      return normalizeDoc(created as unknown as { _id: unknown }) as unknown as CollectionMap[K];
    }
    const data = loadLocalDb();
    const doc = {
      ...structuredClone(payload),
      _id: crypto.randomBytes(12).toString('hex'),
    } as CollectionMap[K];
    data[col].push(doc as never);
    await flushLocalDb();
    return structuredClone(doc);
  },

  async updateById<K extends CollectionName>(
    col: K,
    id: string,
    userId: string | null,
    updates: Partial<Omit<CollectionMap[K], '_id'>>
  ): Promise<CollectionMap[K] | null> {
    if (useMongo) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const model = MongoModels[col] as unknown as mongoose.Model<Record<string, unknown>>;
      const query: Record<string, unknown> = { _id: id };
      if (userId) query.userId = userId;
      const updated = await model.findOneAndUpdate(query, { $set: updates as Record<string, unknown> }, { new: true }).lean();
      return updated ? (normalizeDoc(updated as unknown as { _id: unknown }) as unknown as CollectionMap[K]) : null;
    }
    const data = loadLocalDb();
    const list = data[col] as CollectionMap[K][];
    const idx = list.findIndex((item) => {
      if (item._id !== id) return false;
      if (userId && 'userId' in item && (item as { userId?: string }).userId !== userId) return false;
      return true;
    });
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...structuredClone(updates), _id: list[idx]._id };
    await flushLocalDb();
    return structuredClone(list[idx]);
  },

  async deleteById<K extends CollectionName>(col: K, id: string, userId: string): Promise<boolean> {
    if (useMongo) {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const model = MongoModels[col] as mongoose.Model<CollectionMap[K]>;
      const res = await model.deleteOne({ _id: id, userId } as Record<string, unknown>);
      return res.deletedCount > 0;
    }
    const data = loadLocalDb();
    const list = data[col] as CollectionMap[K][];
    const idx = list.findIndex(
      (item) => item._id === id && (!('userId' in item) || (item as { userId?: string }).userId === userId)
    );
    if (idx === -1) return false;
    list.splice(idx, 1);
    await flushLocalDb();
    return true;
  },

  async deleteMany<K extends CollectionName>(col: K, filter: Partial<CollectionMap[K]>): Promise<number> {
    if (useMongo) {
      const model = MongoModels[col] as mongoose.Model<CollectionMap[K]>;
      const res = await model.deleteMany(filter as Record<string, unknown>);
      return res.deletedCount || 0;
    }
    const data = loadLocalDb();
    const list = data[col] as CollectionMap[K][];
    const before = list.length;
    const kept = list.filter(
      (item) => !matchesFilter(item as unknown as Record<string, unknown>, filter as Record<string, unknown>)
    );
    (data[col] as unknown[]) = kept;
    await flushLocalDb();
    return before - kept.length;
  },
};
