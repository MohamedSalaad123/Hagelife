import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  BookOpenText,
  Check,
  ChevronLeft,
  ChevronRight,
  Languages,
  List,
  Pause,
  Play,
  Search,
  Square,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  OFFLINE_CORE_SURAHS,
  POPULAR_SURAH_NUMBERS,
  QURAN_SURAHS,
  type QuranAyahItem,
  type QuranSurahMeta,
} from '../lib/quranSurahs.ts';
import type { LanguageCode } from '../types/index.ts';

interface QuranReaderPanelProps {
  language: LanguageCode;
  onLogReading: (surahName: string, estimatedPages: number) => Promise<void>;
}

interface BookmarkState {
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
}

const BOOKMARK_KEY = 'hagelife_quran_bookmark_v1';
const LAST_SURAH_KEY = 'hagelife_quran_last_surah_v1';

type TranslationMode = 'arabic_only' | 'so' | 'en';
type ViewLayout = 'mushaf' | 'list';

function toArabicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((d) => digits[Number(d)] ?? d)
    .join('');
}

export const QuranReaderPanel: React.FC<QuranReaderPanelProps> = ({
  language,
  onLogReading,
}) => {
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(LAST_SURAH_KEY));
      return saved >= 1 && saved <= 114 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [viewLayout, setViewLayout] = useState<ViewLayout>('mushaf');
  const [paginateMushaf, setPaginateMushaf] = useState<boolean>(true);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [selectedAyahNum, setSelectedAyahNum] = useState<number | null>(null);
  const [pendingJumpAyah, setPendingJumpAyah] = useState<number | null>(null);

  const [showDirectory, setShowDirectory] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [revelationFilter, setRevelationFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [translationMode, setTranslationMode] = useState<TranslationMode>(() =>
    language === 'so' ? 'so' : 'en'
  );
  const [fontStep, setFontStep] = useState<number>(2); // 0..3
  const [ayahs, setAyahs] = useState<QuranAyahItem[]>(OFFLINE_CORE_SURAHS[1] || []);
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loggedFeedback, setLoggedFeedback] = useState(false);

  const [bookmark, setBookmark] = useState<BookmarkState | null>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARK_KEY);
      return raw ? (JSON.parse(raw) as BookmarkState) : null;
    } catch {
      return null;
    }
  });

  // Audio playback state (Mishary Alafasy per-ayah MP3)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingGlobalAyah, setPlayingGlobalAyah] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const surahMeta: QuranSurahMeta = useMemo(
    () => QURAN_SURAHS.find((s) => s.number === selectedSurahNum) || QURAN_SURAHS[0],
    [selectedSurahNum]
  );

  useEffect(() => {
    try {
      localStorage.setItem(LAST_SURAH_KEY, String(selectedSurahNum));
    } catch {
      // ignore
    }
  }, [selectedSurahNum]);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    setPlayingGlobalAyah(null);
    setIsPaused(false);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    stopAudio();
    setActivePageIndex(0);
    setSelectedAyahNum(null);
    let cancelled = false;
    const offline = OFFLINE_CORE_SURAHS[selectedSurahNum];
    if (offline) {
      setAyahs(offline);
      setLoadError(null);
      return;
    }

    setLoadingSurah(true);
    setLoadError(null);
    apiRequest<{ ayahs: QuranAyahItem[] }>(`/api/worship/quran/surah/${selectedSurahNum}`)
      .then((res) => {
        if (!cancelled) {
          setAyahs(res.ayahs || []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError((err as Error).message);
          setAyahs([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSurah(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSurahNum]);

  // Group ayahs into real Mushaf pages
  const mushafPages = useMemo(() => {
    const map = new Map<number, { pageNumber: number; juzNumber: number; ayahs: QuranAyahItem[] }>();
    for (const a of ayahs) {
      const p = a.page || 1;
      const existing = map.get(p);
      if (existing) {
        existing.ayahs.push(a);
      } else {
        map.set(p, { pageNumber: p, juzNumber: a.juz || 1, ayahs: [a] });
      }
    }
    return Array.from(map.values());
  }, [ayahs]);

  // Handle jumping to bookmarked Ayah page once loaded
  useEffect(() => {
    if (pendingJumpAyah !== null && mushafPages.length > 0) {
      const pageIdx = mushafPages.findIndex((p) =>
        p.ayahs.some((a) => a.numberInSurah === pendingJumpAyah)
      );
      if (pageIdx >= 0) {
        setActivePageIndex(pageIdx);
      }
      setSelectedAyahNum(pendingJumpAyah);
      setPendingJumpAyah(null);
    }
  }, [pendingJumpAyah, mushafPages]);

  const currentPage = mushafPages[activePageIndex] || mushafPages[0];
  const visibleMushafPages = paginateMushaf && currentPage ? [currentPage] : mushafPages;

  // Sync active Mushaf page automatically as recitation advances across pages
  useEffect(() => {
    if (playingGlobalAyah === null || !paginateMushaf) return;
    const pageIdx = mushafPages.findIndex((p) =>
      p.ayahs.some((a) => a.globalNumber === playingGlobalAyah)
    );
    if (pageIdx >= 0 && pageIdx !== activePageIndex) {
      setActivePageIndex(pageIdx);
    }
  }, [playingGlobalAyah, paginateMushaf, mushafPages, activePageIndex]);

  const playAyahAtIndex = (index: number) => {
    const ayah = ayahs[index];
    if (!ayah) {
      stopAudio();
      return;
    }
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;
    audio.src = `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${ayah.globalNumber}.mp3`;
    audio.onended = () => {
      if (index + 1 < ayahs.length) {
        playAyahAtIndex(index + 1);
      } else {
        stopAudio();
      }
    };
    audio.onerror = () => {
      stopAudio();
    };
    setPlayingGlobalAyah(ayah.globalNumber);
    setSelectedAyahNum(ayah.numberInSurah);
    setIsPaused(false);
    audio.play().catch(() => {
      stopAudio();
    });
  };

  const togglePlaySurah = () => {
    if (playingGlobalAyah !== null && audioRef.current) {
      if (isPaused) {
        audioRef.current.play().catch(() => {});
        setIsPaused(false);
      } else {
        audioRef.current.pause();
        setIsPaused(true);
      }
      return;
    }
    if (ayahs.length > 0) {
      const startAyahNum = selectedAyahNum ?? visibleMushafPages[0]?.ayahs[0]?.numberInSurah ?? 1;
      const startIdx = Math.max(
        0,
        ayahs.findIndex((a) => a.numberInSurah === startAyahNum)
      );
      playAyahAtIndex(startIdx);
    }
  };

  const handleSaveBookmark = (ayahNumber: number) => {
    const next: BookmarkState = {
      surahNumber: surahMeta.number,
      ayahNumber,
      surahName: surahMeta.englishName,
    };
    setBookmark(next);
    try {
      localStorage.setItem(BOOKMARK_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleLogSurahReading = async () => {
    const pagesEstimate = Math.max(1, mushafPages.length || Math.round(surahMeta.numberOfAyahs / 15));
    await onLogReading(`${surahMeta.number}. ${surahMeta.englishName}`, pagesEstimate);
    setLoggedFeedback(true);
    setTimeout(() => setLoggedFeedback(false), 3000);
  };

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return QURAN_SURAHS.filter((s) => {
      if (revelationFilter !== 'all' && s.revelationType !== revelationFilter) return false;
      if (!q) return true;
      return (
        String(s.number) === q ||
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.name.includes(searchQuery.trim())
      );
    });
  }, [searchQuery, revelationFilter]);

  const mushafFontClasses = [
    'text-[22px] sm:text-[26px] leading-[2.35]',
    'text-[26px] sm:text-[30px] leading-[2.45]',
    'text-[30px] sm:text-[36px] leading-[2.55]',
    'text-[36px] sm:text-[42px] leading-[2.65]',
  ][fontStep];

  const listFontClasses = [
    'text-xl leading-[2.15]',
    'text-2xl leading-[2.25]',
    'text-3xl leading-[2.35]',
    'text-4xl leading-[2.45]',
  ][fontStep];

  const activeInspectedAyah =
    ayahs.find((a) => a.globalNumber === playingGlobalAyah) ||
    (selectedAyahNum ? ayahs.find((a) => a.numberInSurah === selectedAyahNum) : undefined);

  return (
    <div className="space-y-5">
      {/* Top Quick Bar: Continue Bookmark + Surah Directory Toggle + Quick Surahs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#16A37A]" />
            <div>
              <h2 className="font-display text-base font-bold text-[#101827] dark:text-white">
                {language === 'so' ? 'Qur’aanka Kariimka (114 Suuradood)' : 'Holy Quran (All 114 Surahs)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'so'
                  ? 'Qaabka Kitaabka (Mushaf), Af-Soomaali & English, iyo Codka Sheekh Al-Cafasy.'
                  : 'Authentic Mushaf book layout, Somali & English translations, and audio recitation.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bookmark && (
              <button
                type="button"
                onClick={() => {
                  setPendingJumpAyah(bookmark.ayahNumber);
                  setSelectedSurahNum(bookmark.surahNumber);
                  setShowDirectory(false);
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#D6A84B]/50 bg-[#D6A84B]/10 px-3 text-xs font-semibold text-[#D6A84B] hover:bg-[#D6A84B]/20"
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span>
                  {language === 'so' ? 'Sii wad:' : 'Resume:'} {bookmark.surahName} ({bookmark.ayahNumber})
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowDirectory((prev) => !prev)}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                showDirectory
                  ? 'border-[#16A37A] bg-[#16A37A] text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span>
                {showDirectory
                  ? language === 'so'
                    ? 'Qari Liiska Suuradaha'
                    : 'Hide Surah List'
                  : language === 'so'
                  ? 'Dooro Suurad (1–114)'
                  : 'Browse 114 Surahs'}
              </span>
            </button>
          </div>
        </div>

        {/* Popular Surahs Quick Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {POPULAR_SURAH_NUMBERS.map((num) => {
            const s = QURAN_SURAHS[num - 1];
            if (!s) return null;
            const active = selectedSurahNum === s.number && !showDirectory;
            return (
              <button
                key={s.number}
                type="button"
                onClick={() => {
                  setSelectedSurahNum(s.number);
                  setShowDirectory(false);
                }}
                className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A] font-semibold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="font-mono text-[11px] opacity-70 mr-1">{s.number}.</span>
                {s.englishName}
              </button>
            );
          })}
        </div>

        {/* Searchable 114 Surah Grid */}
        {showDirectory && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'so'
                      ? 'Raadi magaca suuradda ama lambarka (tusaale: Al-Kahf, 36)...'
                      : 'Search Surah by name or number (e.g. Al-Kahf, 36)...'
                  }
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#101827] pl-9 pr-3 text-xs"
                />
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-[#F5F7FA] dark:bg-[#101827] p-1 border border-slate-200 dark:border-slate-700 w-fit">
                {(['all', 'Meccan', 'Medinan'] as const).map((rev) => (
                  <button
                    key={rev}
                    type="button"
                    onClick={() => setRevelationFilter(rev)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      revelationFilter === rev
                        ? 'bg-white dark:bg-[#1B2638] text-[#16A37A] shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {rev === 'all'
                      ? language === 'so'
                        ? 'Dhammaan'
                        : 'All'
                      : rev === 'Meccan'
                      ? 'Makki'
                      : 'Madani'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
              {filteredSurahs.map((s) => {
                const active = s.number === selectedSurahNum;
                return (
                  <button
                    key={s.number}
                    type="button"
                    onClick={() => {
                      setSelectedSurahNum(s.number);
                      setShowDirectory(false);
                    }}
                    className={`rounded-xl border p-3 text-left flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'border-[#16A37A] bg-[#16A37A]/10'
                        : 'border-slate-200 dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-[#101827]/60 hover:border-[#16A37A]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-8 w-8 rounded-lg bg-[#16A37A]/15 text-[#16A37A] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {s.number}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#101827] dark:text-white truncate">
                          {s.englishName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {s.numberOfAyahs} {language === 'so' ? 'Aayadood' : 'Ayahs'} ·{' '}
                          {s.revelationType === 'Meccan' ? 'Makki' : 'Madani'}
                        </div>
                      </div>
                    </div>
                    <span dir="rtl" className="font-quran text-lg font-bold text-[#D6A84B] shrink-0">
                      {s.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Surah Header & Controls */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={selectedSurahNum <= 1}
              onClick={() => setSelectedSurahNum((n) => Math.max(1, n - 1))}
              className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Previous Surah"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-[#16A37A]">
                  #{surahMeta.number}
                </span>
                <h3 className="font-display text-lg font-bold text-[#101827] dark:text-white">
                  {surahMeta.englishName}
                </h3>
                <span dir="rtl" className="font-quran text-2xl font-bold text-[#D6A84B]">
                  {surahMeta.name}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {surahMeta.englishNameTranslation} · {surahMeta.numberOfAyahs}{' '}
                {language === 'so' ? 'Aayadood' : 'Ayahs'} ·{' '}
                {surahMeta.revelationType === 'Meccan' ? 'Makki' : 'Madani'}
              </p>
            </div>

            <button
              type="button"
              disabled={selectedSurahNum >= 114}
              onClick={() => setSelectedSurahNum((n) => Math.min(114, n + 1))}
              className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Next Surah"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Reading Layout Switch + Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Kitaab vs Verse-by-Verse Toggle */}
            <div className="flex items-center rounded-xl bg-[#F5F7FA] dark:bg-[#101827] p-0.5 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewLayout('mushaf')}
                className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  viewLayout === 'mushaf'
                    ? 'bg-[#16A37A] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <BookOpenText className="h-3.5 w-3.5" />
                <span>{language === 'so' ? 'Kitaab' : 'Mushaf'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('list')}
                className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  viewLayout === 'list'
                    ? 'bg-[#16A37A] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>{language === 'so' ? 'Aayado' : 'Verses'}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={ayahs.length === 0}
              onClick={togglePlaySurah}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A37A] hover:bg-[#138a67] disabled:opacity-50 px-3.5 text-xs font-semibold text-white"
            >
              {playingGlobalAyah !== null && !isPaused ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>{language === 'so' ? 'Haki' : 'Pause'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{language === 'so' ? 'Dhagayso Suuradda' : 'Listen Surah'}</span>
                </>
              )}
            </button>

            {playingGlobalAyah !== null && (
              <button
                type="button"
                onClick={stopAudio}
                className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-500"
                aria-label="Stop Recitation"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setTranslationMode((m) =>
                  m === 'arabic_only' ? 'so' : m === 'so' ? 'en' : 'arabic_only'
                )
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Languages className="h-3.5 w-3.5 text-[#D6A84B]" />
              <span>
                {translationMode === 'so'
                  ? 'Carabi + Soomaali'
                  : translationMode === 'en'
                  ? 'Arabic + English'
                  : language === 'so'
                  ? 'Carabi Kaliya'
                  : 'Arabic Only'}
              </span>
            </button>

            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                disabled={fontStep <= 0}
                onClick={() => setFontStep((s) => Math.max(0, s - 1))}
                className="h-[36px] px-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                aria-label="Decrease font size"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={fontStep >= 3}
                onClick={() => setFontStep((s) => Math.min(3, s + 1))}
                className="h-[36px] px-2.5 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                aria-label="Increase font size"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleLogSurahReading}
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                loggedFeedback
                  ? 'border-[#16A37A] bg-[#16A37A]/15 text-[#16A37A]'
                  : 'border-[#D6A84B]/50 bg-[#D6A84B]/10 text-[#D6A84B] hover:bg-[#D6A84B]/20'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>
                {loggedFeedback
                  ? language === 'so'
                    ? 'Waa la diiwaangeliyay!'
                    : 'Logged!'
                  : language === 'so'
                  ? 'Calaamadee Akhriska Maanta'
                  : 'Log Today’s Reading'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Reader Body */}
      {loadingSurah ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <div className="h-7 w-7 rounded-full border-2 border-[#16A37A] border-t-transparent animate-spin" />
          <span className="text-xs font-medium">
            {language === 'so' ? 'Suuradda ayaa la soo rarayaa...' : 'Loading Surah...'}
          </span>
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-4 text-xs text-rose-500">
          {loadError}
        </div>
      ) : viewLayout === 'mushaf' ? (
        /* ================= KITAAB / MUSHAF BOOK VIEW ================= */
        <div className="space-y-4">
          {mushafPages.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {paginateMushaf && currentPage
                  ? language === 'so'
                    ? `Bogga Musxafka ${currentPage.pageNumber} (${activePageIndex + 1} / ${mushafPages.length})`
                    : `Mushaf Page ${currentPage.pageNumber} (${activePageIndex + 1} of ${mushafPages.length})`
                  : language === 'so'
                  ? `Dhammaan ${mushafPages.length} bog oo isku xiga`
                  : `All ${mushafPages.length} Mushaf pages`}
              </div>
              <button
                type="button"
                onClick={() => setPaginateMushaf((p) => !p)}
                className="min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1B2638] px-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-[#16A37A]"
              >
                {paginateMushaf
                  ? language === 'so'
                    ? 'Muuji Bogagga oo Dhan'
                    : 'Show All Pages'
                  : language === 'so'
                  ? 'Bog-Bog u Akhri'
                  : 'Read Page-by-Page'}
              </button>
            </div>
          )}

          {visibleMushafPages.map((pageObj) => {
            const isFirstPageOfSurah = pageObj.ayahs[0]?.numberInSurah === 1;
            const isShortCenteredPage = pageObj.ayahs.length <= 8;

            return (
              <div
                key={pageObj.pageNumber}
                className="rounded-2xl border-2 border-[#D6A84B]/45 dark:border-[#D6A84B]/30 bg-[#FCF7E8] dark:bg-[#121A2A] p-2 sm:p-3 shadow-lg shadow-amber-950/5 dark:shadow-black/40"
              >
                {/* Inner Ornate Double-Border Page Frame */}
                <div className="rounded-xl border border-[#C9A24D]/45 dark:border-[#D6A84B]/25 px-4 py-4 sm:px-8 sm:py-6 space-y-5">
                  {/* Running Mushaf Page Header */}
                  <div className="flex items-center justify-between text-xs font-semibold text-[#8A6A24] dark:text-[#D6A84B] pb-2 border-b border-[#C9A24D]/25 dark:border-[#D6A84B]/15">
                    <span className="font-quran text-sm sm:text-base">
                      الجزء {toArabicDigits(pageObj.juzNumber)} · Juz {pageObj.juzNumber}
                    </span>
                    <span dir="rtl" className="font-quran text-base sm:text-lg">
                      {surahMeta.name}
                    </span>
                  </div>

                  {/* Ornate Surah Banner (on Page 1 of Surah) */}
                  {isFirstPageOfSurah && (
                    <div className="space-y-4">
                      <div className="relative rounded-xl border-2 border-[#C9A24D]/60 dark:border-[#D6A84B]/40 bg-gradient-to-r from-[#F4E7C3]/70 via-[#FAF1D8]/90 to-[#F4E7C3]/70 dark:from-[#182438] dark:via-[#1D2B42] dark:to-[#182438] py-3 px-4 text-center">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#7B5D1E] dark:text-[#D6A84B]/90">
                          <span>
                            {surahMeta.revelationType === 'Meccan' ? 'مَكِّيَّة' : 'مَدَنِيَّة'}
                          </span>
                          <span dir="rtl" className="font-quran text-2xl sm:text-3xl font-bold text-[#101827] dark:text-[#F8FAFC]">
                            {surahMeta.name}
                          </span>
                          <span>
                            {toArabicDigits(surahMeta.numberOfAyahs)} آيات
                          </span>
                        </div>
                      </div>

                      {surahMeta.number !== 1 && surahMeta.number !== 9 && (
                        <div
                          dir="rtl"
                          className="font-quran text-center text-2xl sm:text-3xl font-bold text-[#101827] dark:text-[#F1F5F9] pt-1"
                        >
                          بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
                        </div>
                      )}
                    </div>
                  )}

                  {/* Flowing Continuous Arabic Text (Real Kitaab Layout) */}
                  <div
                    dir="rtl"
                    className={`font-quran text-[#111827] dark:text-[#F8FAFC] ${mushafFontClasses} ${
                      isShortCenteredPage ? 'text-center' : 'text-justify'
                    }`}
                  >
                    {pageObj.ayahs.map((ayah) => {
                      const isPlaying = playingGlobalAyah === ayah.globalNumber;
                      const isSelected = selectedAyahNum === ayah.numberInSurah;
                      const isBookmarked =
                        bookmark?.surahNumber === surahMeta.number &&
                        bookmark?.ayahNumber === ayah.numberInSurah;

                      return (
                        <span
                          key={ayah.globalNumber}
                          onClick={() => setSelectedAyahNum(ayah.numberInSurah)}
                          className={`cursor-pointer rounded-md px-0.5 transition-colors ${
                            isPlaying
                              ? 'bg-[#16A37A]/22 text-[#0D6E52] dark:text-[#6EE7B7]'
                              : isSelected
                              ? 'bg-[#D6A84B]/22'
                              : 'hover:bg-[#D6A84B]/12'
                          }`}
                        >
                          {ayah.arabic}{' '}
                          <span
                            className={`inline-block font-normal mx-1 select-none ${
                              isBookmarked
                                ? 'text-[#16A37A]'
                                : 'text-[#A67C23] dark:text-[#D6A84B]'
                            }`}
                          >
                            ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                          </span>{' '}
                        </span>
                      );
                    })}
                  </div>

                  {/* Mushaf Page Number Footer */}
                  <div className="pt-3 border-t border-[#C9A24D]/25 dark:border-[#D6A84B]/15 flex items-center justify-between gap-2">
                    {paginateMushaf && mushafPages.length > 1 ? (
                      <button
                        type="button"
                        disabled={activePageIndex <= 0}
                        onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#C9A24D]/40 px-2.5 text-xs font-semibold text-[#7B5D1E] dark:text-[#D6A84B] disabled:opacity-35 hover:bg-[#D6A84B]/10"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>{language === 'so' ? 'Bogga Hore' : 'Prev Page'}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#8A6A24] dark:text-[#D6A84B]/80">
                        {surahMeta.englishName}
                      </span>
                    )}

                    <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C9A24D]/50 dark:border-[#D6A84B]/40 bg-[#F4E7C3]/70 dark:bg-[#1B2638] px-3.5 py-1 text-xs font-bold text-[#7B5D1E] dark:text-[#D6A84B]">
                      <span className="font-quran text-sm">
                        ﴿{toArabicDigits(pageObj.pageNumber)}﴾
                      </span>
                      <span className="font-mono text-[11px]">P.{pageObj.pageNumber}</span>
                    </div>

                    {paginateMushaf && mushafPages.length > 1 ? (
                      <button
                        type="button"
                        disabled={activePageIndex >= mushafPages.length - 1}
                        onClick={() =>
                          setActivePageIndex((i) => Math.min(mushafPages.length - 1, i + 1))
                        }
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#C9A24D]/40 px-2.5 text-xs font-semibold text-[#7B5D1E] dark:text-[#D6A84B] disabled:opacity-35 hover:bg-[#D6A84B]/10"
                      >
                        <span>{language === 'so' ? 'Bogga Xiga' : 'Next Page'}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-[#8A6A24] dark:text-[#D6A84B]/80">
                        Juz {pageObj.juzNumber}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Selected / Playing Ayah Quick Bar (Play, Bookmark & Peek Translation) */}
          {activeInspectedAyah && (
            <div className="rounded-2xl border border-[#16A37A]/35 bg-white dark:bg-[#1B2638] p-4 space-y-2.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-[#16A37A]/15 px-2.5 py-1 font-mono text-xs font-bold text-[#16A37A]">
                    {surahMeta.number}:{activeInspectedAyah.numberInSurah}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Juz {activeInspectedAyah.juz} · P.{activeInspectedAyah.page}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const idx = ayahs.findIndex(
                        (a) => a.globalNumber === activeInspectedAyah.globalNumber
                      );
                      if (playingGlobalAyah === activeInspectedAyah.globalNumber && !isPaused) {
                        togglePlaySurah();
                      } else if (idx >= 0) {
                        playAyahAtIndex(idx);
                      }
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl bg-[#16A37A] px-3 text-xs font-semibold text-white"
                  >
                    {playingGlobalAyah === activeInspectedAyah.globalNumber && !isPaused ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>{language === 'so' ? 'Haki' : 'Pause'}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>{language === 'so' ? 'Dhagayso Aayadda' : 'Play Ayah'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveBookmark(activeInspectedAyah.numberInSurah)}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                      bookmark?.surahNumber === surahMeta.number &&
                      bookmark?.ayahNumber === activeInspectedAyah.numberInSurah
                        ? 'border-[#D6A84B] bg-[#D6A84B]/15 text-[#D6A84B]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>{language === 'so' ? 'Calaamadee' : 'Bookmark'}</span>
                  </button>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {language === 'so' || translationMode === 'so'
                  ? activeInspectedAyah.somali
                  : activeInspectedAyah.english}
              </p>
            </div>
          )}

          {/* Optional Clean Translation Section Below the Kitaab Page (keeps Arabic page unbroken) */}
          {translationMode !== 'arabic_only' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-5 space-y-3">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {translationMode === 'so'
                  ? 'Fasiraadda Af-Soomaaliga'
                  : 'English Translation'}
              </h4>
              <div className="space-y-2.5">
                {visibleMushafPages
                  .flatMap((p) => p.ayahs)
                  .map((ayah) => (
                    <div
                      key={`tr-${ayah.globalNumber}`}
                      onClick={() => setSelectedAyahNum(ayah.numberInSurah)}
                      className={`cursor-pointer rounded-xl px-3 py-2 text-xs sm:text-sm leading-relaxed transition-colors ${
                        selectedAyahNum === ayah.numberInSurah ||
                        playingGlobalAyah === ayah.globalNumber
                          ? 'bg-[#16A37A]/10 text-[#101827] dark:text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold text-[#16A37A] mr-2">
                        {surahMeta.number}:{ayah.numberInSurah}
                      </span>
                      {translationMode === 'so' ? ayah.somali : ayah.english}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ================= VERSE-BY-VERSE LIST VIEW ================= */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] overflow-hidden">
          {surahMeta.number !== 1 && surahMeta.number !== 9 && (
            <div
              dir="rtl"
              className="font-quran py-4 px-6 text-center text-2xl sm:text-3xl font-semibold text-[#D6A84B] bg-[#F5F7FA]/50 dark:bg-[#101827]/50 border-b border-slate-100 dark:border-slate-800"
            >
              بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
            </div>
          )}

          <div className="p-4 sm:p-6 divide-y divide-slate-100 dark:divide-slate-800/80">
            {ayahs.map((ayah, idx) => {
              const isPlayingThis = playingGlobalAyah === ayah.globalNumber;
              const isBookmarked =
                bookmark?.surahNumber === surahMeta.number &&
                bookmark?.ayahNumber === ayah.numberInSurah;

              return (
                <div
                  key={ayah.globalNumber}
                  className={`py-5 first:pt-2 last:pb-2 rounded-xl transition-colors ${
                    isPlayingThis ? 'bg-[#16A37A]/8 px-3 -mx-3' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center h-7 min-w-[28px] px-2 rounded-lg bg-[#16A37A]/12 text-[#16A37A] font-mono text-xs font-bold">
                        {surahMeta.number}:{ayah.numberInSurah}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        Juz {ayah.juz} · P.{ayah.page}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          isPlayingThis && !isPaused ? togglePlaySurah() : playAyahAtIndex(idx)
                        }
                        className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors ${
                          isPlayingThis
                            ? 'border-[#16A37A] bg-[#16A37A] text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#16A37A]'
                        }`}
                        aria-label={`Play Ayah ${ayah.numberInSurah}`}
                      >
                        {isPlayingThis && !isPaused ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveBookmark(ayah.numberInSurah)}
                        className={`h-8 w-8 rounded-lg border flex items-center justify-center transition-colors ${
                          isBookmarked
                            ? 'border-[#D6A84B] bg-[#D6A84B]/15 text-[#D6A84B]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-[#D6A84B]'
                        }`}
                        aria-label={`Bookmark Ayah ${ayah.numberInSurah}`}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    dir="rtl"
                    className={`font-quran text-right font-semibold text-[#101827] dark:text-[#F8FAFC] ${listFontClasses}`}
                  >
                    {ayah.arabic}{' '}
                    <span className="inline-block text-[#D6A84B] font-normal mx-1">
                      ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                    </span>
                  </div>

                  {translationMode !== 'arabic_only' && (
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {translationMode === 'so' ? ayah.somali : ayah.english}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
