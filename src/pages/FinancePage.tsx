import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  Download,
  Plus,
  Trash2,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, downloadAuthorizedFile } from '../lib/api.ts';
import { CURRENCY_OPTIONS, formatMoney, getTodayMogadishu } from '../lib/format.ts';
import type {
  CurrencyCode,
  DebtItem,
  DebtPaymentItem,
  ExpenseItem,
  IncomeItem,
  SavingsGoalItem,
  WalletItem,
} from '../types/index.ts';

type FinanceTab = 'wallets' | 'income' | 'expenses' | 'savings' | 'debts' | 'reports';

export const FinancePage: React.FC = () => {
  const { settings, t, theme } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as FinanceTab) || 'wallets';
  const [tab, setTab] = useState<FinanceTab>(initialTab);

  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [incomes, setIncomes] = useState<IncomeItem[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [savings, setSavings] = useState<SavingsGoalItem[]>([]);
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [debtPayments, setDebtPayments] = useState<DebtPaymentItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: string; label: string } | null>(null);

  // Reports state
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [reportCurrency, setReportCurrency] = useState<CurrencyCode>(settings.preferredCurrency);
  const [reportData, setReportData] = useState<{
    totalIncome: number;
    totalExpenses: number;
    net: number;
    expenseByCategory: Array<{ category: string; total: number }>;
    series: Array<{ label: string; income: number; expense: number }>;
  } | null>(null);

  // Forms
  const [walletForm, setWalletForm] = useState({ name: '', type: 'cash', currency: 'USD' as CurrencyCode, balance: '0' });
  const [transferForm, setTransferForm] = useState({ fromWalletId: '', toWalletId: '', amount: '', exchangeRate: String(settings.exchangeRateSosPerUsd) });
  const [incomeForm, setIncomeForm] = useState({ amount: '', currency: settings.preferredCurrency, category: 'Salary', date: getTodayMogadishu(), description: '', walletId: '' });
  const [expenseForm, setExpenseForm] = useState({ amount: '', currency: settings.preferredCurrency, category: 'Groceries', date: getTodayMogadishu(), notes: '', walletId: '' });
  const [savingsForm, setSavingsForm] = useState({ title: '', targetAmount: '', savedAmount: '0', currency: settings.preferredCurrency, targetDate: '', notes: '' });
  const [contributeId, setContributeId] = useState<string | null>(null);
  const [contributeForm, setContributeForm] = useState({ amount: '', walletId: '' });
  const [debtForm, setDebtForm] = useState({ direction: 'owed_to_me' as 'owed_to_me' | 'i_owe', personName: '', totalAmount: '', currency: settings.preferredCurrency, dueDate: '', notes: '' });
  const [payDebtId, setPayDebtId] = useState<string | null>(null);
  const [payDebtForm, setPayDebtForm] = useState({ amount: '', date: getTodayMogadishu(), walletId: '', notes: '' });
  const [showIncomeModal, setShowIncomeModal] = useState(false);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as FinanceTab;
    if (paramTab && ['wallets', 'income', 'expenses', 'savings', 'debts', 'reports'].includes(paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [wRes, iRes, eRes, sRes, dRes] = await Promise.all([
        apiRequest<{ wallets: WalletItem[] }>('/api/wallets'),
        apiRequest<{ items: IncomeItem[] }>('/api/income'),
        apiRequest<{ items: ExpenseItem[] }>('/api/expenses'),
        apiRequest<{ items: SavingsGoalItem[] }>('/api/savings'),
        apiRequest<{ debts: DebtItem[]; payments: DebtPaymentItem[] }>('/api/debts'),
      ]);
      setWallets(wRes.wallets);
      setIncomes(iRes.items);
      setExpenses(eRes.items);
      setSavings(sRes.items);
      setDebts(dRes.debts);
      setDebtPayments(dRes.payments);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  const loadReports = useCallback(async () => {
    try {
      const res = await apiRequest<{
        totalIncome: number;
        totalExpenses: number;
        net: number;
        expenseByCategory: Array<{ category: string; total: number }>;
        series: Array<{ label: string; income: number; expense: number }>;
      }>(`/api/reports?period=${reportPeriod}&currency=${reportCurrency}`);
      setReportData(res);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [reportPeriod, reportCurrency]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === 'reports') {
      loadReports();
    }
  }, [tab, loadReports]);

  const selectTab = (next: FinanceTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const handleAddWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/wallets', {
        method: 'POST',
        body: JSON.stringify({ ...walletForm, balance: Number(walletForm.balance) || 0 }),
      });
      setWalletForm({ name: '', type: 'cash', currency: 'USD', balance: '0' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleQuickAddBank = async (bankName: string, type: 'bank' | 'evc_plus' | 'zaad' = 'bank') => {
    setError(null);
    try {
      await apiRequest('/api/wallets', {
        method: 'POST',
        body: JSON.stringify({
          name: bankName,
          type,
          currency: walletForm.currency || 'USD',
          balance: 0,
        }),
      });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/wallets/transfer', {
        method: 'POST',
        body: JSON.stringify({
          fromWalletId: transferForm.fromWalletId,
          toWalletId: transferForm.toWalletId,
          amount: Number(transferForm.amount),
          exchangeRate: Number(transferForm.exchangeRate) || settings.exchangeRateSosPerUsd,
        }),
      });
      setTransferForm({ ...transferForm, amount: '' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const selectedWallet = wallets.find((w) => w._id === incomeForm.walletId);
      await apiRequest('/api/income', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(incomeForm.amount),
          currency: incomeForm.currency,
          category: incomeForm.category,
          date: incomeForm.date,
          description: incomeForm.description,
          paymentMethod: selectedWallet ? selectedWallet.name : 'Cash',
          walletId: incomeForm.walletId || undefined,
        }),
      });
      setIncomeForm({ ...incomeForm, amount: '', description: '' });
      setShowIncomeModal(false);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const selectedWallet = wallets.find((w) => w._id === expenseForm.walletId);
      await apiRequest('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(expenseForm.amount),
          currency: expenseForm.currency,
          category: expenseForm.category,
          date: expenseForm.date,
          notes: expenseForm.notes,
          paymentMethod: selectedWallet ? selectedWallet.name : 'Cash',
          walletId: expenseForm.walletId || undefined,
        }),
      });
      setExpenseForm({ ...expenseForm, amount: '', notes: '' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddSavings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/savings', {
        method: 'POST',
        body: JSON.stringify({
          title: savingsForm.title,
          targetAmount: Number(savingsForm.targetAmount),
          savedAmount: Number(savingsForm.savedAmount) || 0,
          currency: savingsForm.currency,
          targetDate: savingsForm.targetDate || undefined,
          notes: savingsForm.notes,
        }),
      });
      setSavingsForm({ title: '', targetAmount: '', savedAmount: '0', currency: settings.preferredCurrency, targetDate: '', notes: '' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributeId) return;
    setError(null);
    try {
      await apiRequest(`/api/savings/${contributeId}/contribute`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(contributeForm.amount),
          walletId: contributeForm.walletId || undefined,
        }),
      });
      setContributeId(null);
      setContributeForm({ amount: '', walletId: '' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/debts', {
        method: 'POST',
        body: JSON.stringify({
          ...debtForm,
          totalAmount: Number(debtForm.totalAmount),
          dueDate: debtForm.dueDate || undefined,
        }),
      });
      setDebtForm({ direction: 'owed_to_me', personName: '', totalAmount: '', currency: settings.preferredCurrency, dueDate: '', notes: '' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handlePayDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payDebtId) return;
    setError(null);
    try {
      const selectedWallet = wallets.find((w) => w._id === payDebtForm.walletId);
      await apiRequest(`/api/debts/${payDebtId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payDebtForm.amount),
          date: payDebtForm.date,
          paymentMethod: selectedWallet ? selectedWallet.name : 'Cash',
          walletId: payDebtForm.walletId || undefined,
          notes: payDebtForm.notes,
        }),
      });
      setPayDebtId(null);
      setPayDebtForm({ amount: '', date: getTodayMogadishu(), walletId: '', notes: '' });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const executeDelete = async () => {
    if (!confirmDelete) return;
    try {
      await apiRequest(`/api/${confirmDelete.type}/${confirmDelete.id}`, { method: 'DELETE' });
      setConfirmDelete(null);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const totalUsd = wallets.filter((w) => w.currency === 'USD').reduce((s, w) => s + w.balance, 0);
  const totalSos = wallets.filter((w) => w.currency === 'SOS').reduce((s, w) => s + w.balance, 0);

  const tabs: Array<{ key: FinanceTab; label: string }> = [
    { key: 'wallets', label: t.finance.tabs.wallets },
    { key: 'income', label: t.finance.tabs.income },
    { key: 'expenses', label: t.finance.tabs.expenses },
    { key: 'savings', label: t.finance.tabs.savings },
    { key: 'debts', label: t.finance.tabs.debts },
    { key: 'reports', label: t.finance.tabs.reports },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#101827] dark:text-white">
            {t.finance.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.finance.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadAuthorizedFile('/api/reports/export.csv', `mylife-finance-${getTodayMogadishu()}.csv`)}
          className="min-h-[40px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-4 py-2 text-xs font-semibold text-[#101827] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-[#16A37A]" />
          <span>{t.finance.exportCsv}</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-200/70 dark:bg-[#1B2638] p-1 border border-slate-200 dark:border-slate-800">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => selectTab(item.key)}
            className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === item.key
                ? 'bg-white dark:bg-[#101827] text-[#16A37A] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#101827] dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* WALLETS TAB */}
      {tab === 'wallets' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">USD Liquid Balance</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#16A37A]">{formatMoney(totalUsd, 'USD')}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">SOS Liquid Balance</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#D6A84B]">{formatMoney(totalSos, 'SOS')}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {wallets.map((w) => (
              <div key={w._id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <WalletIcon className="h-4.5 w-4.5 text-[#16A37A]" />
                    <div>
                      <div className="font-semibold text-sm text-[#101827] dark:text-white">{w.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {w.type.replace('_', ' ')} · {w.currency}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ type: 'wallets', id: w._id, label: w.name })}
                    className="p-2 text-slate-400 hover:text-red-500"
                    aria-label="Delete wallet"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4 font-mono text-xl font-bold tabular-nums text-[#101827] dark:text-white">
                  {formatMoney(w.balance, w.currency)}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleAddWallet} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.finance.addWallet}</h2>
              <div className="flex flex-wrap gap-2">
                {(['Salaam Somali Bank', 'IBS Bank', 'Premier Bank', 'Dahabshiil Bank'] as const).map((bankName) => {
                  const exists = wallets.some((w) => w.name.toLowerCase() === bankName.toLowerCase() && w.currency === walletForm.currency);
                  return (
                    <button
                      key={bankName}
                      type="button"
                      disabled={exists}
                      onClick={() => handleQuickAddBank(bankName, 'bank')}
                      className={`min-h-[34px] flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors ${
                        exists
                          ? 'border-[#16A37A]/30 bg-[#16A37A]/10 text-[#16A37A] opacity-70 cursor-default'
                          : 'border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] text-slate-700 dark:text-slate-200 hover:border-[#16A37A]'
                      }`}
                    >
                      <Plus className="h-3 w-3 shrink-0" />
                      <span>{bankName}</span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Wallet Name (e.g., Salaam Somali Bank, IBS Bank)"
                  value={walletForm.name}
                  onChange={(e) => setWalletForm({ ...walletForm, name: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                />
                <select
                  value={walletForm.type}
                  onChange={(e) => setWalletForm({ ...walletForm, type: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="evc_plus">EVC Plus</option>
                  <option value="zaad">ZAAD</option>
                  <option value="bank">Bank</option>
                  <option value="other">Other</option>
                </select>
                <select
                  value={walletForm.currency}
                  onChange={(e) => setWalletForm({ ...walletForm, currency: e.target.value as CurrencyCode })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Initial Balance"
                  value={walletForm.balance}
                  onChange={(e) => setWalletForm({ ...walletForm, balance: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
              </div>
              <button type="submit" className="min-h-[42px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-5 py-2 text-sm font-semibold text-white">
                {t.finance.addWallet}
              </button>
            </form>

            <form onSubmit={handleTransfer} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-[#D6A84B]" />
                <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.finance.transfer}</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  required
                  value={transferForm.fromWalletId}
                  onChange={(e) => setTransferForm({ ...transferForm, fromWalletId: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  <option value="">From Wallet</option>
                  {wallets.map((w) => (
                    <option key={w._id} value={w._id}>{w.name} ({formatMoney(w.balance, w.currency)})</option>
                  ))}
                </select>
                <select
                  required
                  value={transferForm.toWalletId}
                  onChange={(e) => setTransferForm({ ...transferForm, toWalletId: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  <option value="">To Wallet</option>
                  {wallets.map((w) => (
                    <option key={w._id} value={w._id}>{w.name} ({w.currency})</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder="Amount"
                  value={transferForm.amount}
                  onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
                <input
                  type="number"
                  step="any"
                  min="1"
                  placeholder="Exchange Rate (SOS per USD)"
                  value={transferForm.exchangeRate}
                  onChange={(e) => setTransferForm({ ...transferForm, exchangeRate: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
              </div>
              <button type="submit" className="min-h-[42px] rounded-xl bg-[#D6A84B] hover:bg-[#c3953c] px-5 py-2 text-sm font-semibold text-[#101827]">
                {t.finance.transfer}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* INCOME TAB */}
      {tab === 'income' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                {t.finance.tabs.income}
              </h2>
              <button
                type="button"
                onClick={() => setShowIncomeModal(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>{t.dashboard.addIncome}</span>
              </button>
            </div>

            {incomes.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">{t.finance.noRecords}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {incomes.map((item) => (
                  <div key={item._id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#101827] dark:text-white truncate">
                        {item.category} {item.description ? `— ${item.description}` : ''}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.date} · {item.paymentMethod} · {item.currency}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#16A37A]">
                        +{formatMoney(item.amount, item.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ type: 'income', id: item._id, label: item.category })}
                        className="p-2 text-slate-400 hover:text-red-500"
                        aria-label="Delete income"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowIncomeModal(true)}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>{t.dashboard.addIncome}</span>
              </button>
            </div>
          </div>

          {showIncomeModal && (
            <div
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-income-modal-title"
            >
              <form
                onSubmit={handleAddIncome}
                className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 sm:p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 id="add-income-modal-title" className="font-display text-base font-semibold text-[#101827] dark:text-white">
                    {t.finance.addIncome}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowIncomeModal(false)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label={t.finance.cancel}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      autoFocus
                      placeholder={t.finance.amount}
                      value={incomeForm.amount}
                      onChange={(e) => setIncomeForm({ ...incomeForm, amount: e.target.value })}
                      className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                    />
                    <select
                      value={incomeForm.currency}
                      onChange={(e) => setIncomeForm({ ...incomeForm, currency: e.target.value as CurrencyCode, walletId: '' })}
                      className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                    >
                      {CURRENCY_OPTIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <select
                    value={incomeForm.category}
                    onChange={(e) => setIncomeForm({ ...incomeForm, category: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                  >
                    <option value="Salary">Salary</option>
                    <option value="Freelance">Freelance</option>
                    <option value="Business">Business</option>
                    <option value="Gift">Gift</option>
                    <option value="Investment">Investment</option>
                    <option value="Other">Other</option>
                  </select>
                  <select
                    value={incomeForm.walletId}
                    onChange={(e) => setIncomeForm({ ...incomeForm, walletId: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                  >
                    <option value="">No Wallet Linked (Record Only)</option>
                    {wallets.filter((w) => w.currency === incomeForm.currency).map((w) => (
                      <option key={w._id} value={w._id}>{w.name} ({formatMoney(w.balance, w.currency)})</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={incomeForm.date}
                    onChange={(e) => setIncomeForm({ ...incomeForm, date: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                  />
                  <input
                    type="text"
                    placeholder={t.finance.description}
                    value={incomeForm.description}
                    onChange={(e) => setIncomeForm({ ...incomeForm, description: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowIncomeModal(false)}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {t.finance.cancel}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white"
                  >
                    {t.finance.save}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* EXPENSES TAB */}
      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddExpense} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-4 h-fit">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.finance.addExpense}</h2>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder={t.finance.amount}
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
                <select
                  value={expenseForm.currency}
                  onChange={(e) => setExpenseForm({ ...expenseForm, currency: e.target.value as CurrencyCode, walletId: '' })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <select
                value={expenseForm.category}
                onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              >
                <option value="Groceries">Groceries</option>
                <option value="Housing & Rent">Housing & Rent</option>
                <option value="Utilities">Utilities</option>
                <option value="Transport">Transport</option>
                <option value="Health">Health</option>
                <option value="Education">Education</option>
                <option value="Charity / Sadaqah">Charity / Sadaqah</option>
                <option value="Family">Family</option>
                <option value="Other">Other</option>
              </select>
              <select
                value={expenseForm.walletId}
                onChange={(e) => setExpenseForm({ ...expenseForm, walletId: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              >
                <option value="">No Wallet Linked (Record Only)</option>
                {wallets.filter((w) => w.currency === expenseForm.currency).map((w) => (
                  <option key={w._id} value={w._id}>{w.name} ({formatMoney(w.balance, w.currency)})</option>
                ))}
              </select>
              <input
                type="date"
                value={expenseForm.date}
                onChange={(e) => setExpenseForm({ ...expenseForm, date: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <input
                type="text"
                placeholder={t.finance.notes}
                value={expenseForm.notes}
                onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white">
                {t.finance.save}
              </button>
            </div>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white mb-4">{t.finance.tabs.expenses}</h2>
            {expenses.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">{t.finance.noRecords}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.map((item) => (
                  <div key={item._id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#101827] dark:text-white truncate">
                        {item.category} {item.notes ? `— ${item.notes}` : ''}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.date} · {item.paymentMethod} · {item.currency}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold tabular-nums text-rose-500">
                        -{formatMoney(item.amount, item.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ type: 'expenses', id: item._id, label: item.category })}
                        className="p-2 text-slate-400 hover:text-red-500"
                        aria-label="Delete expense"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SAVINGS TAB */}
      {tab === 'savings' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddSavings} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-4 h-fit">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.finance.addSavings}</h2>
            <div className="space-y-3">
              <input
                required
                placeholder="Goal Title (e.g., Umrah Fund)"
                value={savingsForm.title}
                onChange={(e) => setSavingsForm({ ...savingsForm, title: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  min="1"
                  required
                  placeholder={t.finance.target}
                  value={savingsForm.targetAmount}
                  onChange={(e) => setSavingsForm({ ...savingsForm, targetAmount: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
                <select
                  value={savingsForm.currency}
                  onChange={(e) => setSavingsForm({ ...savingsForm, currency: e.target.value as CurrencyCode })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="Initial Saved"
                value={savingsForm.savedAmount}
                onChange={(e) => setSavingsForm({ ...savingsForm, savedAmount: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
              />
              <input
                type="date"
                value={savingsForm.targetDate}
                onChange={(e) => setSavingsForm({ ...savingsForm, targetDate: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
                {t.finance.save}
              </button>
            </div>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {savings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-8 text-center text-sm text-slate-500">
                {t.finance.noRecords}
              </div>
            ) : (
              savings.map((goal) => {
                const pct = Math.min(100, Math.round((goal.savedAmount / Math.max(1, goal.targetAmount)) * 100));
                const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
                return (
                  <div key={goal._id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#101827] dark:text-white">{goal.title}</h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {t.finance.saved}: <span className="font-mono">{formatMoney(goal.savedAmount, goal.currency)}</span> · {t.finance.remaining}: <span className="font-mono">{formatMoney(remaining, goal.currency)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#16A37A]">{pct}%</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ type: 'savings', id: goal._id, label: goal.title })}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete savings goal"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-[#16A37A]" style={{ width: `${pct}%` }} />
                    </div>

                    {contributeId === goal._id ? (
                      <form onSubmit={handleContribute} className="flex flex-wrap items-center gap-2 pt-2">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          required
                          placeholder="Amount"
                          value={contributeForm.amount}
                          onChange={(e) => setContributeForm({ ...contributeForm, amount: e.target.value })}
                          className="min-h-[40px] w-32 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                        />
                        <select
                          value={contributeForm.walletId}
                          onChange={(e) => setContributeForm({ ...contributeForm, walletId: e.target.value })}
                          className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                        >
                          <option value="">Direct (no wallet deduction)</option>
                          {wallets.filter((w) => w.currency === goal.currency).map((w) => (
                            <option key={w._id} value={w._id}>{w.name}</option>
                          ))}
                        </select>
                        <button type="submit" className="min-h-[40px] rounded-xl bg-[#16A37A] px-3.5 text-xs font-semibold text-white">
                          {t.finance.save}
                        </button>
                        <button type="button" onClick={() => setContributeId(null)} className="min-h-[40px] px-3 text-xs text-slate-500">
                          {t.finance.cancel}
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setContributeId(goal._id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A37A] hover:underline"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{t.finance.contribute}</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* DEBTS TAB */}
      {tab === 'debts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddDebt} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-4 h-fit">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.finance.addDebt}</h2>
            <div className="space-y-3">
              <select
                value={debtForm.direction}
                onChange={(e) => setDebtForm({ ...debtForm, direction: e.target.value as 'owed_to_me' | 'i_owe' })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              >
                <option value="owed_to_me">{t.finance.owedToMe}</option>
                <option value="i_owe">{t.finance.iOwe}</option>
              </select>
              <input
                required
                placeholder="Person / Entity Name"
                value={debtForm.personName}
                onChange={(e) => setDebtForm({ ...debtForm, personName: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder={t.finance.amount}
                  value={debtForm.totalAmount}
                  onChange={(e) => setDebtForm({ ...debtForm, totalAmount: e.target.value })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                />
                <select
                  value={debtForm.currency}
                  onChange={(e) => setDebtForm({ ...debtForm, currency: e.target.value as CurrencyCode })}
                  className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <input
                type="date"
                value={debtForm.dueDate}
                onChange={(e) => setDebtForm({ ...debtForm, dueDate: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <input
                type="text"
                placeholder={t.finance.notes}
                value={debtForm.notes}
                onChange={(e) => setDebtForm({ ...debtForm, notes: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
              <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
                {t.finance.save}
              </button>
            </div>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {debts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-8 text-center text-sm text-slate-500">
                {t.finance.noRecords}
              </div>
            ) : (
              debts.map((debt) => {
                const remaining = Math.max(0, debt.totalAmount - debt.paidAmount);
                const history = debtPayments.filter((p) => p.debtId === debt._id);
                return (
                  <div key={debt._id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {debt.direction === 'owed_to_me' ? t.finance.owedToMe : t.finance.iOwe} · {debt.status}
                        </div>
                        <h3 className="font-display text-base font-semibold text-[#101827] dark:text-white">
                          {debt.personName}
                        </h3>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className={`font-mono text-base font-bold tabular-nums ${debt.direction === 'owed_to_me' ? 'text-[#16A37A]' : 'text-rose-500'}`}>
                            {formatMoney(remaining, debt.currency)}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">
                            {t.finance.paid}: {formatMoney(debt.paidAmount, debt.currency)} / {formatMoney(debt.totalAmount, debt.currency)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ type: 'debts', id: debt._id, label: debt.personName })}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete debt"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {debt.status !== 'settled' && (
                      payDebtId === debt._id ? (
                        <form onSubmit={handlePayDebt} className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            max={remaining}
                            required
                            placeholder="Amount"
                            value={payDebtForm.amount}
                            onChange={(e) => setPayDebtForm({ ...payDebtForm, amount: e.target.value })}
                            className="min-h-[40px] w-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm font-mono"
                          />
                          <select
                            value={payDebtForm.walletId}
                            onChange={(e) => setPayDebtForm({ ...payDebtForm, walletId: e.target.value })}
                            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
                          >
                            <option value="">Cash (No Wallet Link)</option>
                            {wallets.filter((w) => w.currency === debt.currency).map((w) => (
                              <option key={w._id} value={w._id}>{w.name}</option>
                            ))}
                          </select>
                          <button type="submit" className="min-h-[40px] rounded-xl bg-[#16A37A] px-3.5 text-xs font-semibold text-white">
                            {t.finance.save}
                          </button>
                          <button type="button" onClick={() => setPayDebtId(null)} className="min-h-[40px] px-2 text-xs text-slate-500">
                            {t.finance.cancel}
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPayDebtId(debt._id)}
                          className="text-xs font-semibold text-[#16A37A] hover:underline"
                        >
                          + {t.finance.recordPayment}
                        </button>
                      )
                    )}

                    {history.length > 0 && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                        {history.map((p) => (
                          <div key={p._id} className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span>{p.date} · {p.paymentMethod}</span>
                            <span className="font-mono tabular-nums">{formatMoney(p.amount, p.currency)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-xl bg-white dark:bg-[#1B2638] border border-slate-200 dark:border-slate-800 p-1">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReportPeriod(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    reportPeriod === p ? 'bg-[#16A37A] text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white dark:bg-[#1B2638] border border-slate-200 dark:border-slate-800 p-1">
              {CURRENCY_OPTIONS.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setReportCurrency(cur)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    reportCurrency === cur ? 'bg-[#D6A84B] text-[#101827]' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          {reportData && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t.finance.tabs.income}</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#16A37A]">
                    {formatMoney(reportData.totalIncome, reportCurrency)}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t.finance.tabs.expenses}</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-500">
                    {formatMoney(reportData.totalExpenses, reportCurrency)}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Net Cashflow</div>
                  <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${reportData.net >= 0 ? 'text-[#16A37A]' : 'text-rose-500'}`}>
                    {formatMoney(reportData.net, reportCurrency)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                  <h3 className="font-display text-base font-semibold text-[#101827] dark:text-white mb-4">
                    Income vs Expenses ({reportCurrency})
                  </h3>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={reportData.series}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#273549' : '#e2e8f0'} />
                        <XAxis dataKey="label" tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                        <YAxis tick={{ fontSize: 12, fill: theme === 'dark' ? '#94a3b8' : '#64748b' }} />
                        <Tooltip />
                        <Bar dataKey="income" name="Income" fill="#16A37A" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="expense" name="Expenses" fill="#D6A84B" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
                  <h3 className="font-display text-base font-semibold text-[#101827] dark:text-white mb-4">
                    Expenses by Category
                  </h3>
                  {reportData.expenseByCategory.length === 0 ? (
                    <p className="text-sm text-slate-500">{t.finance.noRecords}</p>
                  ) : (
                    <div className="space-y-3">
                      {reportData.expenseByCategory.map((cat) => {
                        const pct = reportData.totalExpenses > 0 ? Math.round((cat.total / reportData.totalExpenses) * 100) : 0;
                        return (
                          <div key={cat.category}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="font-medium text-[#101827] dark:text-white">{cat.category}</span>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {formatMoney(cat.total, reportCurrency)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full bg-[#D6A84B]" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.label || 'record'}?`}
        message="This action cannot be undone."
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        destructive
        onConfirm={executeDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};
