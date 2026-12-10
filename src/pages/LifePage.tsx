import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Circle,
  Edit3,
  Flame,
  FolderLock,
  Plus,
  Search,
  Target,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { getTodayMogadishu } from '../lib/format.ts';
import type { DailyTaskItem, GoalItem, HabitItem, NoteItem } from '../types/index.ts';

type LifeTab = 'tasks' | 'habits' | 'goals' | 'notes';

export const LifePage: React.FC = () => {
  const { t } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as LifeTab) || 'tasks';
  const [tab, setTab] = useState<LifeTab>(initialTab);

  const [tasks, setTasks] = useState<DailyTaskItem[]>([]);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [noteSearch, setNoteSearch] = useState('');
  const [noteCategoryFilter, setNoteCategoryFilter] = useState('All');
  const [confirmDelete, setConfirmDelete] = useState<{ type: string; id: string; label: string } | null>(null);

  const [taskForm, setTaskForm] = useState({ title: '', description: '', priority: 'medium', dueDate: getTodayMogadishu() });
  const [habitForm, setHabitForm] = useState({ title: '', category: 'Personal' });
  const [goalForm, setGoalForm] = useState({ title: '', category: 'personal_development', targetValue: '100', currentValue: '0', unit: '%', deadline: '', notes: '' });
  const [noteForm, setNoteForm] = useState({ id: '', title: '', category: 'General', content: '' });

  const today = getTodayMogadishu();

  const loadAll = useCallback(async () => {
    const [tRes, hRes, gRes, nRes] = await Promise.all([
      apiRequest<{ items: DailyTaskItem[] }>('/api/tasks'),
      apiRequest<{ items: HabitItem[] }>('/api/habits'),
      apiRequest<{ items: GoalItem[] }>('/api/goals'),
      apiRequest<{ items: NoteItem[] }>(`/api/notes?q=${encodeURIComponent(noteSearch)}&category=${encodeURIComponent(noteCategoryFilter)}`),
    ]);
    setTasks(tRes.items);
    setHabits(hRes.items);
    setGoals(gRes.items);
    setNotes(nRes.items);
  }, [noteSearch, noteCategoryFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectTab = (next: LifeTab) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/tasks', { method: 'POST', body: JSON.stringify(taskForm) });
    setTaskForm({ title: '', description: '', priority: 'medium', dueDate: getTodayMogadishu() });
    await loadAll();
  };

  const handleToggleTask = async (task: DailyTaskItem) => {
    await apiRequest(`/api/tasks/${task._id}`, {
      method: 'PUT',
      body: JSON.stringify({ completed: !task.completed }),
    });
    await loadAll();
  };

  const handleAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/habits', { method: 'POST', body: JSON.stringify(habitForm) });
    setHabitForm({ title: '', category: 'Personal' });
    await loadAll();
  };

  const handleToggleHabit = async (habitId: string, date: string) => {
    await apiRequest(`/api/habits/${habitId}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ date }),
    });
    await loadAll();
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/goals', {
      method: 'POST',
      body: JSON.stringify({
        ...goalForm,
        targetValue: Number(goalForm.targetValue),
        currentValue: Number(goalForm.currentValue),
        deadline: goalForm.deadline || undefined,
      }),
    });
    setGoalForm({ title: '', category: 'personal_development', targetValue: '100', currentValue: '0', unit: '%', deadline: '', notes: '' });
    await loadAll();
  };

  const handleUpdateGoalProgress = async (goal: GoalItem, delta: number) => {
    const nextVal = Math.max(0, goal.currentValue + delta);
    await apiRequest(`/api/goals/${goal._id}`, {
      method: 'PUT',
      body: JSON.stringify({ currentValue: nextVal }),
    });
    await loadAll();
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noteForm.id) {
      await apiRequest(`/api/notes/${noteForm.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: noteForm.title,
          category: noteForm.category,
          content: noteForm.content,
        }),
      });
    } else {
      await apiRequest('/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: noteForm.title,
          category: noteForm.category,
          content: noteForm.content,
        }),
      });
    }
    setNoteForm({ id: '', title: '', category: 'General', content: '' });
    await loadAll();
  };

  const executeDelete = async () => {
    if (!confirmDelete) return;
    await apiRequest(`/api/${confirmDelete.type}/${confirmDelete.id}`, { method: 'DELETE' });
    setConfirmDelete(null);
    await loadAll();
  };

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Mogadishu' }).format(d);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#101827] dark:text-white">
            {t.life.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.life.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/vault')}
          className="min-h-[40px] self-start sm:self-center inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-[#101827] dark:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <FolderLock className="h-4 w-4 text-[#16A37A]" />
          <span>{t.nav.vault}</span>
        </button>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-200/70 dark:bg-[#1B2638] p-1 border border-slate-200 dark:border-slate-800 w-fit">
        {(['tasks', 'habits', 'goals', 'notes'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => selectTab(key)}
            className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-white dark:bg-[#101827] text-[#16A37A] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.life.tabs[key]}
          </button>
        ))}
      </div>

      {/* TASKS TAB */}
      {tab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddTask} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3 h-fit">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.life.addTask}</h2>
            <input
              required
              placeholder="Task title"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            />
            <textarea
              rows={2}
              placeholder={t.finance.description}
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] p-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <input
                type="date"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
              />
            </div>
            <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
              {t.life.addTask}
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white mb-4">{t.life.tabs.tasks}</h2>
            {tasks.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">{t.finance.noRecords}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {tasks.map((task) => (
                  <div key={task._id} className="flex items-start justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task)}
                      className="flex items-start gap-3 text-left min-w-0 flex-1"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-[#16A37A] shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className={`text-sm font-medium ${task.completed ? 'line-through text-slate-400' : 'text-[#101827] dark:text-white'}`}>
                          {task.title}
                        </div>
                        {task.description && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{task.description}</div>
                        )}
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {task.dueDate} · {task.priority}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'tasks', id: task._id, label: task.title })}
                      className="p-2 text-slate-400 hover:text-red-500"
                      aria-label="Delete task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HABITS TAB */}
      {tab === 'habits' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddHabit} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3 h-fit">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.life.addHabit}</h2>
            <input
              required
              placeholder="Habit (e.g., 30-min walk)"
              value={habitForm.title}
              onChange={(e) => setHabitForm({ ...habitForm, title: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            />
            <select
              value={habitForm.category}
              onChange={(e) => setHabitForm({ ...habitForm, category: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            >
              <option value="Personal">Personal</option>
              <option value="Worship">Worship</option>
              <option value="Fitness">Fitness</option>
              <option value="Learning">Learning</option>
            </select>
            <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
              {t.life.addHabit}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {habits.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-8 text-center text-sm text-slate-500">
                {t.finance.noRecords}
              </div>
            ) : (
              habits.map((h) => (
                <div key={h._id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#101827] dark:text-white">{h.title}</h3>
                      <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>{h.category}</span>
                        <span className="flex items-center gap-1 text-[#D6A84B] font-mono">
                          <Flame className="h-3.5 w-3.5" /> {h.currentStreak} {t.life.days}
                        </span>
                        <span className="font-mono">7d: {h.weeklyCount}/7 · 30d: {h.monthlyCount}/30</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'habits', id: h._id, label: h.title })}
                      className="p-1.5 text-slate-400 hover:text-red-500"
                      aria-label="Delete habit"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {last7Days.map((d) => {
                      const done = h.completedDates.includes(d);
                      const isToday = d === today;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleToggleHabit(h._id, d)}
                          className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl border text-[11px] font-mono transition-colors ${
                            done
                              ? 'border-[#16A37A] bg-[#16A37A] text-white'
                              : isToday
                              ? 'border-[#D6A84B] text-[#D6A84B]'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          <span>{d.slice(8)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* GOALS TAB */}
      {tab === 'goals' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddGoal} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3 h-fit">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">{t.life.addGoal}</h2>
            <input
              required
              placeholder="Goal title"
              value={goalForm.title}
              onChange={(e) => setGoalForm({ ...goalForm, title: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            />
            <select
              value={goalForm.category}
              onChange={(e) => setGoalForm({ ...goalForm, category: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            >
              <option value="short_term">Short-Term</option>
              <option value="long_term">Long-Term</option>
              <option value="financial">Financial</option>
              <option value="educational">Educational</option>
              <option value="personal_development">Personal Development</option>
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min="0"
                placeholder="Current"
                value={goalForm.currentValue}
                onChange={(e) => setGoalForm({ ...goalForm, currentValue: e.target.value })}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-2.5 text-sm font-mono"
              />
              <input
                type="number"
                min="1"
                required
                placeholder="Target"
                value={goalForm.targetValue}
                onChange={(e) => setGoalForm({ ...goalForm, targetValue: e.target.value })}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-2.5 text-sm font-mono"
              />
              <input
                type="text"
                placeholder="Unit"
                value={goalForm.unit}
                onChange={(e) => setGoalForm({ ...goalForm, unit: e.target.value })}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-2.5 text-sm"
              />
            </div>
            <input
              type="date"
              value={goalForm.deadline}
              onChange={(e) => setGoalForm({ ...goalForm, deadline: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            />
            <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white">
              {t.life.addGoal}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {goals.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-8 text-center text-sm text-slate-500">
                {t.finance.noRecords}
              </div>
            ) : (
              goals.map((g) => {
                const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
                return (
                  <div key={g._id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {g.category.replace('_', ' ')} {g.deadline ? `· Due ${g.deadline}` : ''}
                        </div>
                        <h3 className="font-display text-base font-semibold text-[#101827] dark:text-white flex items-center gap-2">
                          <Target className="h-4 w-4 text-[#D6A84B]" />
                          {g.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#16A37A]">{pct}%</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ type: 'goals', id: g._id, label: g.title })}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                          aria-label="Delete goal"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-[#16A37A]" style={{ width: `${pct}%` }} />
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        {g.currentValue} / {g.targetValue} {g.unit}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateGoalProgress(g, 1)}
                          className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-mono"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateGoalProgress(g, 5)}
                          className="min-h-[34px] px-3 rounded-lg bg-[#16A37A]/15 text-[#16A37A] font-mono font-semibold"
                        >
                          +5
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* NOTES TAB */}
      {tab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSaveNote} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3 h-fit">
            <h2 className="font-display text-base font-semibold text-[#101827] dark:text-white">
              {noteForm.id ? t.common.edit : t.life.newNote}
            </h2>
            <input
              required
              placeholder="Title"
              value={noteForm.title}
              onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            />
            <select
              value={noteForm.category}
              onChange={(e) => setNoteForm({ ...noteForm, category: e.target.value })}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] px-3 text-sm"
            >
              <option value="General">General</option>
              <option value="Finance">Finance</option>
              <option value="Islamic">Islamic</option>
              <option value="Health">Health</option>
              <option value="Ideas">Ideas</option>
            </select>
            <textarea
              rows={5}
              placeholder="Write your note..."
              value={noteForm.content}
              onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] p-3 text-sm"
            />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] text-sm font-semibold text-white flex items-center justify-center gap-1.5">
                <Plus className="h-4 w-4" />
                <span>{t.common.save}</span>
              </button>
              {noteForm.id && (
                <button
                  type="button"
                  onClick={() => setNoteForm({ id: '', title: '', category: 'General', content: '' })}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                >
                  {t.common.cancel}
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  placeholder={t.life.searchNotes}
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] pl-10 pr-4 text-sm"
                />
              </div>
              <select
                value={noteCategoryFilter}
                onChange={(e) => setNoteCategoryFilter(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] px-3 text-sm"
              >
                <option value="All">All Categories</option>
                <option value="General">General</option>
                <option value="Finance">Finance</option>
                <option value="Islamic">Islamic</option>
                <option value="Health">Health</option>
                <option value="Ideas">Ideas</option>
              </select>
            </div>

            {notes.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-8 text-center text-sm text-slate-500">
                {t.finance.noRecords}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {notes.map((n) => (
                  <div key={n._id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 flex flex-col justify-between">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {n.category} · {n.updatedAt.slice(0, 10)}
                      </div>
                      <h3 className="mt-1 font-display text-base font-semibold text-[#101827] dark:text-white">{n.title}</h3>
                      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap line-clamp-4">{n.content}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setNoteForm({ id: n._id, title: n.title, category: n.category, content: n.content })}
                        className="p-2 text-slate-500 hover:text-[#16A37A]"
                        aria-label="Edit note"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ type: 'notes', id: n._id, label: n.title })}
                        className="p-2 text-slate-500 hover:text-red-500"
                        aria-label="Delete note"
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

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.label || 'item'}?`}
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
