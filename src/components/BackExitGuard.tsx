import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogOut, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface CapacitorAppPlugin {
  addListener?: (
    eventName: 'backButton',
    listenerFunc: (data: { canGoBack?: boolean }) => void
  ) => Promise<{ remove: () => Promise<void> | void }> | { remove: () => Promise<void> | void };
  exitApp?: () => Promise<void> | void;
}

function getCapacitorAppPlugin(): CapacitorAppPlugin | undefined {
  const win = window as unknown as {
    Capacitor?: { Plugins?: { App?: CapacitorAppPlugin } };
  };
  return win.Capacitor?.Plugins?.App;
}

const DOUBLE_BACK_WINDOW_MS = 2500;
const RAPID_CROSS_ROUTE_WINDOW_MS = 1500;

export const BackExitGuard: React.FC = () => {
  const { user, settings, t, lockApp, logout } = useApp();
  const location = useLocation();

  const [showHint, setShowHint] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [hasExited, setHasExited] = useState(false);

  const lastBaseTapRef = useRef<number>(0);
  const lastInAppPopRef = useRef<number>(0);
  const hintTimerRef = useRef<number | null>(null);
  const showExitModalRef = useRef(false);
  const hasExitedRef = useRef(false);
  const exitingRef = useRef(false);

  useEffect(() => {
    showExitModalRef.current = showExitModal;
  }, [showExitModal]);

  useEffect(() => {
    hasExitedRef.current = hasExited;
  }, [hasExited]);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const triggerHint = useCallback(() => {
    clearHintTimer();
    setShowHint(true);
    hintTimerRef.current = window.setTimeout(() => {
      setShowHint(false);
      hintTimerRef.current = null;
    }, DOUBLE_BACK_WINDOW_MS);
  }, [clearHintTimer]);

  const ensureHistoryGuard = useCallback(() => {
    if (exitingRef.current || hasExitedRef.current) return;
    const st = (window.history.state as Record<string, unknown> | null) || {};
    const idx = typeof st.idx === 'number' ? st.idx : 0;

    if (idx === 0 && !st.hagelifeBase && !st.hagelifeGuard) {
      window.history.replaceState(
        { ...st, hagelifeBase: true, hagelifeGuard: false },
        '',
        window.location.href
      );
      window.history.pushState(
        { ...st, hagelifeBase: false, hagelifeGuard: true },
        '',
        window.location.href
      );
    } else if (st.hagelifeBase === true && !st.hagelifeGuard) {
      window.history.pushState(
        { ...st, hagelifeBase: false, hagelifeGuard: true },
        '',
        window.location.href
      );
    }
  }, []);

  // Ensure sentinel guard at history idx === 0 on mount & route replacements
  useEffect(() => {
    ensureHistoryGuard();
  }, [ensureHistoryGuard, location.key]);

  // Also ensure guard once user activation happens (prevents browser history-manipulation skip)
  useEffect(() => {
    const onUserActivation = () => {
      ensureHistoryGuard();
    };
    window.addEventListener('pointerdown', onUserActivation, { passive: true });
    window.addEventListener('keydown', onUserActivation, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onUserActivation);
      window.removeEventListener('keydown', onUserActivation);
    };
  }, [ensureHistoryGuard]);

  const handleRootBackPress = useCallback(() => {
    if (hasExitedRef.current || exitingRef.current) return;

    if (showExitModalRef.current) {
      setShowExitModal(false);
      return;
    }

    const now = Date.now();
    const isSecondBaseTap =
      lastBaseTapRef.current > 0 && now - lastBaseTapRef.current <= DOUBLE_BACK_WINDOW_MS;
    const isRapidCrossRouteTap =
      lastInAppPopRef.current > 0 && now - lastInAppPopRef.current <= RAPID_CROSS_ROUTE_WINDOW_MS;

    if (isSecondBaseTap || isRapidCrossRouteTap) {
      lastBaseTapRef.current = 0;
      lastInAppPopRef.current = 0;
      clearHintTimer();
      setShowHint(false);
      setShowExitModal(true);
      return;
    }

    lastBaseTapRef.current = now;
    triggerHint();
  }, [clearHintTimer, triggerHint]);

  // Web / Mobile Browser / PWA Back button listener (popstate)
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (exitingRef.current || hasExitedRef.current) return;

      const st = (event.state as Record<string, unknown> | null) || null;
      if (st?.hagelifeBase === true) {
        window.history.pushState(
          { ...st, hagelifeBase: false, hagelifeGuard: true },
          '',
          window.location.href
        );
        handleRootBackPress();
      } else {
        // Normal in-app back navigation (e.g. /worship -> /)
        lastInAppPopRef.current = Date.now();
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [handleRootBackPress]);

  // Capacitor Android hardware back button support (when running as native mobile app)
  useEffect(() => {
    const capApp = getCapacitorAppPlugin();
    if (!capApp?.addListener) return;

    let removed = false;
    let handleRef: { remove: () => Promise<void> | void } | null = null;

    const maybePromise = capApp.addListener('backButton', ({ canGoBack }) => {
      if (exitingRef.current || hasExitedRef.current) return;

      if (showExitModalRef.current) {
        setShowExitModal(false);
        return;
      }

      const idx = typeof (window.history.state as { idx?: number } | null)?.idx === 'number'
        ? (window.history.state as { idx: number }).idx
        : 0;

      if (canGoBack && idx > 0) {
        lastInAppPopRef.current = Date.now();
        window.history.back();
        return;
      }

      handleRootBackPress();
    });

    if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
      (maybePromise as Promise<{ remove: () => Promise<void> | void }>).then((handle) => {
        if (removed) {
          handle?.remove?.();
        } else {
          handleRef = handle;
        }
      });
    } else if (maybePromise) {
      handleRef = maybePromise as { remove: () => Promise<void> | void };
    }

    return () => {
      removed = true;
      handleRef?.remove?.();
    };
  }, [handleRootBackPress]);

  // Allow Escape key to close the exit dialog ("Stay")
  useEffect(() => {
    if (!showExitModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowExitModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showExitModal]);

  useEffect(() => {
    return () => clearHintTimer();
  }, [clearHintTimer]);

  const handleStay = () => {
    setShowExitModal(false);
    lastBaseTapRef.current = 0;
    lastInAppPopRef.current = 0;
    ensureHistoryGuard();
  };

  const handleConfirmExit = async () => {
    exitingRef.current = true;
    clearHintTimer();
    setShowHint(false);
    setShowExitModal(false);

    if (user && settings.autoLockOnLeave !== false) {
      if (settings.autoLockMode === 'logout') {
        await logout().catch(() => {});
      } else {
        lockApp();
      }
    }

    const capApp = getCapacitorAppPlugin();
    if (capApp?.exitApp) {
      try {
        await capApp.exitApp();
        return;
      } catch {
        // Fallback below if native exitApp isn't available
      }
    }

    setHasExited(true);
    try {
      if (window.self === window.top) {
        window.close();
      }
    } catch {
      // Browsers may block window.close() for tabs not opened by script
    }
  };

  const handleReopen = () => {
    exitingRef.current = false;
    lastBaseTapRef.current = 0;
    lastInAppPopRef.current = 0;
    setHasExited(false);
    window.setTimeout(() => {
      ensureHistoryGuard();
    }, 0);
  };

  return (
    <>
      {/* 1st Back Tap Hint */}
      {showHint && !showExitModal && !hasExited && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] pointer-events-none px-4 w-max max-w-[calc(100vw-2rem)]"
        >
          <div className="rounded-xl border border-slate-700/60 bg-[#101827]/95 dark:bg-[#1B2638]/95 text-white px-4 py-2.5 text-xs sm:text-sm font-medium shadow-lg backdrop-blur-md text-center">
            {t.exitPrompt.tapAgainHint}
          </div>
        </div>
      )}

      {/* 2nd Back Tap Exit Confirmation Dialog */}
      {showExitModal && !hasExited && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-prompt-title"
          onClick={handleStay}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D6A84B]/15 text-[#D6A84B]">
                <LogOut className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="exit-prompt-title"
                  className="font-display text-base font-bold text-[#101827] dark:text-white"
                >
                  {t.exitPrompt.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.exitPrompt.message}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleStay}
                autoFocus
                className="min-h-[44px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                {t.exitPrompt.stayBtn}
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="min-h-[44px] rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-600 hover:text-white px-4 py-2.5 text-sm font-semibold text-red-600 dark:text-red-400 transition-colors whitespace-nowrap"
              >
                {t.exitPrompt.exitBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Exited Screen (when browser prevents closing the tab directly) */}
      {hasExited && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#F5F7FA] dark:bg-[#101827] px-4 py-8"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#1B2638] p-7 text-center shadow-xl space-y-5">
            <img
              src="/assets/aistudio/hagelife-logo-v2_b8fb4db9.png"
              alt="HageLife"
              referrerPolicy="no-referrer"
              className="mx-auto h-14 w-14 object-contain"
            />
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold text-[#101827] dark:text-white">
                {t.exitPrompt.exitedTitle}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t.exitPrompt.exitedSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={handleReopen}
              className="w-full min-h-[46px] rounded-xl bg-[#16A37A] hover:bg-[#138a67] px-4 py-2.5 text-sm font-semibold text-white transition-colors inline-flex items-center justify-center gap-2"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t.exitPrompt.reopenBtn}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
