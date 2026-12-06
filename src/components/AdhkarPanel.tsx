import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import {
  ADHKAR_CATEGORIES,
  ADHKAR_ENTRIES,
  type AdhkarCategory,
  type AdhkarEntry,
} from '../data/adhkarData.ts';
import type { LanguageCode } from '../types/index.ts';

interface AdhkarPanelProps {
  date: string;
  language: LanguageCode;
  vibrationEnabled: boolean;
  onCountTap: (entry: AdhkarEntry) => void;
  onSendToTasbih: (entry: AdhkarEntry) => void;
  onCategoryComplete?: (category: AdhkarCategory) => void;
}

function getStorageKey(date: string) {
  return `hagelife_adhkar_progress_${date}`;
}

export const AdhkarPanel: React.FC<AdhkarPanelProps> = ({
  date,
  language,
  vibrationEnabled,
  onCountTap,
  onSendToTasbih,
  onCategoryComplete,
}) => {
  const [category, setCategory] = useState<AdhkarCategory>(() => {
    const h = new Date().getHours();
    return h >= 14 && h < 21 ? 'evening' : h >= 21 ? 'sleep' : 'morning';
  });

  const [counts, setCounts] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(date));
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(date));
      setCounts(raw ? (JSON.parse(raw) as Record<string, number>) : {});
    } catch {
      setCounts({});
    }
  }, [date]);

  const persistCounts = (next: Record<string, number>) => {
    setCounts(next);
    try {
      localStorage.setItem(getStorageKey(date), JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const items = useMemo(
    () => ADHKAR_ENTRIES.filter((item) => item.category === category),
    [category]
  );

  const completedInCat = items.filter((item) => (counts[item.id] || 0) >= item.repeat).length;

  const handleTapItem = (item: AdhkarEntry) => {
    const current = counts[item.id] || 0;
    if (current >= item.repeat) return;

    const nextCount = current + 1;
    const nextMap = { ...counts, [item.id]: nextCount };
    persistCounts(nextMap);

    if (vibrationEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(nextCount >= item.repeat ? [20, 40, 20] : 14);
    }

    onCountTap(item);

    const allDoneNow = items.every((entry) => (nextMap[entry.id] || 0) >= entry.repeat);
    if (allDoneNow && onCategoryComplete) {
      onCategoryComplete(category);
    }
  };

  const handleResetCategory = () => {
    const next = { ...counts };
    for (const item of items) {
      delete next[item.id];
    }
    persistCounts(next);
  };

  return (
    <div className="space-y-4">
      {/* Category Selector & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {ADHKAR_CATEGORIES.map((cat) => {
            const catItems = ADHKAR_ENTRIES.filter((e) => e.category === cat.id);
            const catDone = catItems.filter((e) => (counts[e.id] || 0) >= e.repeat).length;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`min-h-[38px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{language === 'so' ? cat.labelSo : cat.labelEn}</span>
                <span className="font-mono text-[11px] opacity-80">
                  {catDone}/{catItems.length}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            <strong className="font-mono text-[#16A37A]">{completedInCat}/{items.length}</strong>{' '}
            {language === 'so' ? 'la dhammeeyay' : 'completed'}
          </span>
          {completedInCat > 0 && (
            <button
              type="button"
              onClick={handleResetCategory}
              className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{language === 'so' ? 'Dib u bilow' : 'Reset'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Adhkar Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((item) => {
          const current = Math.min(item.repeat, counts[item.id] || 0);
          const done = current >= item.repeat;
          const pct = Math.round((current / item.repeat) * 100);

          return (
            <div
              key={item.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                done
                  ? 'border-[#16A37A]/50 bg-[#16A37A]/5 dark:bg-[#16A37A]/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#101827] dark:text-white">
                      {language === 'so' ? item.titleSo : item.titleEn}
                    </h3>
                    <span className="text-[11px] font-medium text-[#D6A84B]">
                      {language === 'so' ? item.referenceSo : item.referenceEn}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${
                      done
                        ? 'bg-[#16A37A] text-white'
                        : 'bg-[#F5F7FA] dark:bg-[#101827] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {current} / {item.repeat}
                  </span>
                </div>

                <div
                  dir="rtl"
                  className="rounded-xl bg-[#F5F7FA]/80 dark:bg-[#101827]/70 border border-slate-100 dark:border-slate-800/80 px-4 py-3.5 text-right text-xl sm:text-2xl leading-[2] font-semibold text-[#101827] dark:text-[#F1F5F9]"
                >
                  {item.arabic}
                </div>

                <div className="space-y-1">
                  <p className="text-xs italic text-slate-500 dark:text-slate-400">
                    {item.transliteration}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {language === 'so' ? item.translationSo : item.translationEn}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#16A37A] transition-all duration-200"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={done}
                    onClick={() => handleTapItem(item)}
                    className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 active:scale-[0.98] ${
                      done
                        ? 'bg-[#16A37A]/15 text-[#16A37A] cursor-default'
                        : 'bg-[#16A37A] hover:bg-[#138a67] text-white shadow-sm'
                    }`}
                  >
                    {done ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{language === 'so' ? 'Waa la dhammeeyay' : 'Completed'}</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        <span>
                          {language === 'so'
                            ? `Taabo (${item.repeat - current} haray)`
                            : `Tap to Count (${item.repeat - current} left)`}
                        </span>
                      </>
                    )}
                  </button>

                  {item.repeat > 1 && (
                    <button
                      type="button"
                      onClick={() => onSendToTasbih(item)}
                      className="min-h-[42px] inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      title={language === 'so' ? 'Ku tiri Tasbiixda weyn' : 'Open in main Tasbih'}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#D6A84B]" />
                      <span className="hidden sm:inline">
                        {language === 'so' ? 'Tasbiix' : 'Tasbih'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
