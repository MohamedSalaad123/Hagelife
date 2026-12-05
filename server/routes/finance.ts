import { Router, type Response } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import type { CurrencyCode } from '../models/schemas.ts';
import { getMogadishuDate, getPastDatesMogadishu, isValidDateStr } from '../utils/timezone.ts';
import {
  asCurrency,
  asEnum,
  asNonNegativeNumber,
  asPositiveNumber,
  asRequiredString,
  asString,
  sanitizePlainObject,
} from '../utils/validate.ts';

async function adjustWalletBalance(
  userId: string,
  walletId: string | undefined,
  currency: CurrencyCode,
  delta: number
): Promise<string | undefined> {
  if (!walletId) return undefined;
  const wallet = await db.findById('Wallets', walletId, userId);
  if (!wallet) {
    throw new Error('Selected wallet not found');
  }
  if (wallet.currency !== currency) {
    throw new Error(`Wallet currency (${wallet.currency}) does not match transaction currency (${currency})`);
  }
  const nextBalance = Math.round((wallet.balance + delta) * 100) / 100;
  await db.updateById('Wallets', wallet._id, userId, { balance: nextBalance });
  return wallet._id;
}

function escapeCsvCell(val: unknown): string {
  let s = String(val ?? '');
  if (/^[=+\-@]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const walletsRouter = Router();
walletsRouter.use(requireAuth);

walletsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const wallets = await db.find('Wallets', { userId: req.userId! });
  res.json({ wallets });
});

walletsRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const name = asRequiredString(body.name, 'Wallet name', 60);
    const type = asEnum(body.type, ['cash', 'bank', 'evc_plus', 'zaad', 'other'] as const, 'wallet type');
    const currency = asCurrency(body.currency);
    const balance = asNonNegativeNumber(body.balance ?? 0, 'Initial balance');

    const wallet = await db.insert('Wallets', {
      userId: req.userId!,
      name,
      type,
      currency,
      balance,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ wallet });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

walletsRouter.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = asRequiredString(body.name, 'Wallet name', 60);
    if (body.type !== undefined) updates.type = asEnum(body.type, ['cash', 'bank', 'evc_plus', 'zaad', 'other'] as const, 'wallet type');
    if (body.balance !== undefined) updates.balance = asNonNegativeNumber(body.balance, 'Balance');

    const wallet = await db.updateById('Wallets', String(req.params.id), req.userId!, updates);
    if (!wallet) {
      res.status(404).json({ error: 'Wallet not found' });
      return;
    }
    res.json({ wallet });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

walletsRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('Wallets', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Wallet not found' });
    return;
  }
  res.json({ ok: true });
});

walletsRouter.post('/transfer', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const fromId = asRequiredString(body.fromWalletId, 'Source wallet');
    const toId = asRequiredString(body.toWalletId, 'Destination wallet');
    const amount = asPositiveNumber(body.amount, 'Transfer amount');
    const exchangeRate = body.exchangeRate !== undefined ? asPositiveNumber(body.exchangeRate, 'Exchange rate') : undefined;

    if (fromId === toId) {
      res.status(400).json({ error: 'Source and destination wallets must be different' });
      return;
    }

    const from = await db.findById('Wallets', fromId, req.userId!);
    const to = await db.findById('Wallets', toId, req.userId!);
    if (!from || !to) {
      res.status(404).json({ error: 'Wallet not found' });
      return;
    }
    if (from.balance < amount) {
      res.status(400).json({ error: 'Insufficient balance in source wallet' });
      return;
    }

    let creditAmount = amount;
    if (from.currency !== to.currency) {
      if (!exchangeRate) {
        res.status(400).json({ error: 'Explicit exchange rate is required to transfer between USD and SOS wallets' });
        return;
      }
      creditAmount = from.currency === 'USD'
        ? Math.round(amount * exchangeRate * 100) / 100
        : Math.round((amount / exchangeRate) * 100) / 100;
    }

    await db.updateById('Wallets', from._id, req.userId!, { balance: Math.round((from.balance - amount) * 100) / 100 });
    await db.updateById('Wallets', to._id, req.userId!, { balance: Math.round((to.balance + creditAmount) * 100) / 100 });

    res.json({ ok: true, debited: amount, credited: creditAmount });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const incomeRouter = Router();
incomeRouter.use(requireAuth);

incomeRouter.get('/', async (req: AuthRequest, res: Response) => {
  const items = await db.find('Income', { userId: req.userId! });
  items.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  res.json({ items });
});

incomeRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const amount = asPositiveNumber(body.amount, 'Amount');
    const currency = asCurrency(body.currency);
    const category = asRequiredString(body.category, 'Category', 60);
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate();
    const description = asString(body.description, 300);
    const paymentMethod = asRequiredString(body.paymentMethod, 'Payment method', 60);
    const walletId = body.walletId ? asString(body.walletId, 60) : undefined;

    const verifiedWalletId = await adjustWalletBalance(req.userId!, walletId, currency, amount);
    const item = await db.insert('Income', {
      userId: req.userId!,
      amount,
      currency,
      category,
      date,
      description,
      paymentMethod,
      walletId: verifiedWalletId,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

incomeRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const existing = await db.findById('Income', String(req.params.id), req.userId!);
    if (!existing) {
      res.status(404).json({ error: 'Income record not found' });
      return;
    }
    if (existing.walletId) {
      const wallet = await db.findById('Wallets', existing.walletId, req.userId!);
      if (wallet && wallet.currency === existing.currency) {
        await db.updateById('Wallets', wallet._id, req.userId!, {
          balance: Math.round((wallet.balance - existing.amount) * 100) / 100,
        });
      }
    }
    await db.deleteById('Income', existing._id, req.userId!);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const expensesRouter = Router();
expensesRouter.use(requireAuth);

expensesRouter.get('/', async (req: AuthRequest, res: Response) => {
  const items = await db.find('Expenses', { userId: req.userId! });
  items.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  res.json({ items });
});

expensesRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const amount = asPositiveNumber(body.amount, 'Amount');
    const currency = asCurrency(body.currency);
    const category = asRequiredString(body.category, 'Category', 60);
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate();
    const paymentMethod = asRequiredString(body.paymentMethod, 'Payment method', 60);
    const notes = asString(body.notes, 300);
    const walletId = body.walletId ? asString(body.walletId, 60) : undefined;

    const verifiedWalletId = await adjustWalletBalance(req.userId!, walletId, currency, -amount);
    const item = await db.insert('Expenses', {
      userId: req.userId!,
      amount,
      currency,
      category,
      date,
      paymentMethod,
      walletId: verifiedWalletId,
      notes,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

expensesRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const existing = await db.findById('Expenses', String(req.params.id), req.userId!);
    if (!existing) {
      res.status(404).json({ error: 'Expense record not found' });
      return;
    }
    if (existing.walletId) {
      const wallet = await db.findById('Wallets', existing.walletId, req.userId!);
      if (wallet && wallet.currency === existing.currency) {
        await db.updateById('Wallets', wallet._id, req.userId!, {
          balance: Math.round((wallet.balance + existing.amount) * 100) / 100,
        });
      }
    }
    await db.deleteById('Expenses', existing._id, req.userId!);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

export const savingsRouter = Router();
savingsRouter.use(requireAuth);

savingsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const items = await db.find('Savings', { userId: req.userId! });
  res.json({ items });
});

savingsRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const title = asRequiredString(body.title, 'Goal title', 100);
    const targetAmount = asPositiveNumber(body.targetAmount, 'Target amount');
    const savedAmount = asNonNegativeNumber(body.savedAmount ?? 0, 'Saved amount');
    const currency = asCurrency(body.currency);
    const targetDate = isValidDateStr(body.targetDate) ? body.targetDate : undefined;
    const notes = asString(body.notes, 300);

    const item = await db.insert('Savings', {
      userId: req.userId!,
      title,
      targetAmount,
      savedAmount,
      currency,
      targetDate,
      notes,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

savingsRouter.post('/:id/contribute', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const amount = asPositiveNumber(body.amount, 'Contribution amount');
    const walletId = body.walletId ? asString(body.walletId, 60) : undefined;

    const goal = await db.findById('Savings', String(req.params.id), req.userId!);
    if (!goal) {
      res.status(404).json({ error: 'Savings goal not found' });
      return;
    }

    await adjustWalletBalance(req.userId!, walletId, goal.currency, -amount);

    const updated = await db.updateById('Savings', goal._id, req.userId!, {
      savedAmount: Math.round((goal.savedAmount + amount) * 100) / 100,
    });
    res.json({ item: updated });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

savingsRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const ok = await db.deleteById('Savings', String(req.params.id), req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Savings goal not found' });
    return;
  }
  res.json({ ok: true });
});

export const debtsRouter = Router();
debtsRouter.use(requireAuth);

debtsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const [debts, payments] = await Promise.all([
    db.find('Debts', { userId: req.userId! }),
    db.find('DebtPayments', { userId: req.userId! }),
  ]);
  debts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  payments.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  res.json({ debts, payments });
});

debtsRouter.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const direction = asEnum(body.direction, ['owed_to_me', 'i_owe'] as const, 'debt direction');
    const personName = asRequiredString(body.personName, 'Person / entity name', 100);
    const totalAmount = asPositiveNumber(body.totalAmount, 'Total amount');
    const paidAmount = asNonNegativeNumber(body.paidAmount ?? 0, 'Paid amount');
    const currency = asCurrency(body.currency);
    const dueDate = isValidDateStr(body.dueDate) ? body.dueDate : undefined;
    const notes = asString(body.notes, 300);

    const status = paidAmount >= totalAmount ? 'settled' : paidAmount > 0 ? 'partial' : 'open';
    const item = await db.insert('Debts', {
      userId: req.userId!,
      direction,
      personName,
      totalAmount,
      paidAmount,
      currency,
      dueDate,
      notes,
      status,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

debtsRouter.post('/:id/payments', async (req: AuthRequest, res: Response) => {
  try {
    const body = sanitizePlainObject<Record<string, unknown>>(req.body);
    const amount = asPositiveNumber(body.amount, 'Payment amount');
    const date = isValidDateStr(body.date) ? body.date : getMogadishuDate();
    const paymentMethod = asRequiredString(body.paymentMethod, 'Payment method', 60);
    const notes = asString(body.notes, 300);
    const walletId = body.walletId ? asString(body.walletId, 60) : undefined;

    const debt = await db.findById('Debts', String(req.params.id), req.userId!);
    if (!debt) {
      res.status(404).json({ error: 'Debt record not found' });
      return;
    }

    const remaining = Math.round((debt.totalAmount - debt.paidAmount) * 100) / 100;
    if (amount > remaining + 0.01) {
      res.status(400).json({ error: `Payment exceeds remaining balance (${remaining} ${debt.currency})` });
      return;
    }

    const walletDelta = debt.direction === 'owed_to_me' ? amount : -amount;
    const verifiedWalletId = await adjustWalletBalance(req.userId!, walletId, debt.currency, walletDelta);

    const payment = await db.insert('DebtPayments', {
      userId: req.userId!,
      debtId: debt._id,
      amount,
      currency: debt.currency,
      date,
      paymentMethod,
      walletId: verifiedWalletId,
      notes,
      createdAt: new Date().toISOString(),
    });

    const nextPaid = Math.round((debt.paidAmount + amount) * 100) / 100;
    const nextStatus = nextPaid >= debt.totalAmount - 0.001 ? 'settled' : 'partial';
    const updatedDebt = await db.updateById('Debts', debt._id, req.userId!, {
      paidAmount: Math.min(nextPaid, debt.totalAmount),
      status: nextStatus,
    });

    res.status(201).json({ debt: updatedDebt, payment });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

debtsRouter.delete('/:id', async (req: AuthRequest, res: Response) => {
  const id = String(req.params.id);
  const ok = await db.deleteById('Debts', id, req.userId!);
  if (!ok) {
    res.status(404).json({ error: 'Debt record not found' });
    return;
  }
  await db.deleteMany('DebtPayments', { userId: req.userId!, debtId: id });
  res.json({ ok: true });
});

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get('/', async (req: AuthRequest, res: Response) => {
  const period = (req.query.period as string) || 'monthly';
  const currencyFilter = (req.query.currency as string) || 'USD';
  let currency: CurrencyCode = 'USD';
  try {
    currency = asCurrency(currencyFilter);
  } catch {
    currency = 'USD';
  }

  const [incomes, expenses, savings] = await Promise.all([
    db.find('Income', { userId: req.userId!, currency }),
    db.find('Expenses', { userId: req.userId!, currency }),
    db.find('Savings', { userId: req.userId!, currency }),
  ]);

  const tz = typeof req.headers['x-timezone'] === 'string' ? req.headers['x-timezone'] : undefined;
  const today = getMogadishuDate(new Date(), tz);
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);
  const last7Days = new Set(getPastDatesMogadishu(7, tz));

  const matchesPeriod = (dateStr: string): boolean => {
    if (period === 'daily') return dateStr === today;
    if (period === 'weekly') return last7Days.has(dateStr);
    if (period === 'yearly') return dateStr.startsWith(currentYear);
    return dateStr.startsWith(currentMonth);
  };

  const periodIncomes = incomes.filter((i) => matchesPeriod(i.date));
  const periodExpenses = expenses.filter((e) => matchesPeriod(e.date));

  const totalIncome = Math.round(periodIncomes.reduce((s, i) => s + i.amount, 0) * 100) / 100;
  const totalExpenses = Math.round(periodExpenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;

  const categoryMap: Record<string, number> = {};
  for (const exp of periodExpenses) {
    categoryMap[exp.category] = Math.round(((categoryMap[exp.category] || 0) + exp.amount) * 100) / 100;
  }
  const expenseByCategory = Object.entries(categoryMap)
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);

  // Build trend series
  const series: Array<{ label: string; income: number; expense: number }> = [];
  if (period === 'daily' || period === 'weekly') {
    const days = getPastDatesMogadishu(period === 'daily' ? 1 : 7);
    for (const d of days) {
      const inc = incomes.filter((i) => i.date === d).reduce((s, i) => s + i.amount, 0);
      const exp = expenses.filter((e) => e.date === d).reduce((s, e) => s + e.amount, 0);
      series.push({ label: d.slice(5), income: Math.round(inc * 100) / 100, expense: Math.round(exp * 100) / 100 });
    }
  } else if (period === 'yearly') {
    for (let m = 1; m <= 12; m++) {
      const mm = `${currentYear}-${String(m).padStart(2, '0')}`;
      const inc = incomes.filter((i) => i.date.startsWith(mm)).reduce((s, i) => s + i.amount, 0);
      const exp = expenses.filter((e) => e.date.startsWith(mm)).reduce((s, e) => s + e.amount, 0);
      series.push({ label: mm.slice(5), income: Math.round(inc * 100) / 100, expense: Math.round(exp * 100) / 100 });
    }
  } else {
    // Monthly: group into 4 weeks or last 14 days of month
    const days = getPastDatesMogadishu(14);
    for (const d of days) {
      const inc = incomes.filter((i) => i.date === d).reduce((s, i) => s + i.amount, 0);
      const exp = expenses.filter((e) => e.date === d).reduce((s, e) => s + e.amount, 0);
      series.push({ label: d.slice(5), income: Math.round(inc * 100) / 100, expense: Math.round(exp * 100) / 100 });
    }
  }

  res.json({
    period,
    currency,
    totalIncome,
    totalExpenses,
    net: Math.round((totalIncome - totalExpenses) * 100) / 100,
    expenseByCategory,
    series,
    savings: savings.map((s) => ({
      _id: s._id,
      title: s.title,
      targetAmount: s.targetAmount,
      savedAmount: s.savedAmount,
      progressPct: s.targetAmount > 0 ? Math.min(100, Math.round((s.savedAmount / s.targetAmount) * 1000) / 10) : 0,
    })),
  });
});

reportsRouter.get('/export.csv', async (req: AuthRequest, res: Response) => {
  const [incomes, expenses, debts, savings] = await Promise.all([
    db.find('Income', { userId: req.userId! }),
    db.find('Expenses', { userId: req.userId! }),
    db.find('Debts', { userId: req.userId! }),
    db.find('Savings', { userId: req.userId! }),
  ]);

  const rows: string[] = [
    ['Type', 'Date', 'Category/Title', 'Amount', 'Currency', 'Payment Method', 'Notes'].map(escapeCsvCell).join(','),
  ];

  for (const i of incomes) {
    rows.push(['Income', i.date, i.category, i.amount, i.currency, i.paymentMethod, i.description].map(escapeCsvCell).join(','));
  }
  for (const e of expenses) {
    rows.push(['Expense', e.date, e.category, e.amount, e.currency, e.paymentMethod, e.notes].map(escapeCsvCell).join(','));
  }
  for (const d of debts) {
    rows.push(
      [
        d.direction === 'owed_to_me' ? 'Debt (Owed to Me)' : 'Debt (I Owe)',
        d.dueDate || d.createdAt.slice(0, 10),
        d.personName,
        `${d.paidAmount}/${d.totalAmount}`,
        d.currency,
        d.status,
        d.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  for (const s of savings) {
    rows.push(
      ['Savings Goal', s.targetDate || s.createdAt.slice(0, 10), s.title, `${s.savedAmount}/${s.targetAmount}`, s.currency, 'Goal', s.notes]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="mylife-financial-records-${getMogadishuDate()}.csv"`);
  res.send(rows.join('\n'));
});
