export type AdhanTone = 'hijaz' | 'fajr' | 'takbir' | 'custom';

const VOCAL_ADHAN_SOURCES: Record<Exclude<AdhanTone, 'custom'>, string> = {
  hijaz: '/assets/audio/adhan-hijaz.mp3',
  fajr: '/assets/audio/adhan-fajr.mp3',
  takbir: '/assets/audio/adhan-takbir.mp3',
};

const CUSTOM_ADHAN_DB = 'hagelife_adhan_audio_db';
const CUSTOM_ADHAN_STORE = 'audio_files';
const CUSTOM_ADHAN_KEY = 'custom_adhan';

let sharedAudioCtx: AudioContext | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeNodes: Array<{ stop?: () => void; disconnect?: () => void }> = [];
let activeEndTimer: number | null = null;
let isPlayingFlag = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export async function unlockAdhanAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return true;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

let gestureRegistered = false;
export function registerAudioGestureUnlock(): void {
  if (gestureRegistered || typeof window === 'undefined') return;
  gestureRegistered = true;
  const unlock = () => {
    unlockAdhanAudio().catch(() => {});
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CUSTOM_ADHAN_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CUSTOM_ADHAN_STORE)) {
        db.createObjectStore(CUSTOM_ADHAN_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB error'));
  });
}

export async function saveCustomAdhanBlob(file: Blob): Promise<void> {
  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(CUSTOM_ADHAN_STORE, 'readwrite');
    tx.objectStore(CUSTOM_ADHAN_STORE).put(file, CUSTOM_ADHAN_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save custom audio'));
  });
  db.close();
}

export async function getCustomAdhanBlob(): Promise<Blob | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openAudioDb();
    const blob = await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(CUSTOM_ADHAN_STORE, 'readonly');
      const req = tx.objectStore(CUSTOM_ADHAN_STORE).get(CUSTOM_ADHAN_KEY);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

export async function hasCustomAdhanBlob(): Promise<boolean> {
  const blob = await getCustomAdhanBlob();
  return Boolean(blob);
}

export async function clearCustomAdhanBlob(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await openAudioDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(CUSTOM_ADHAN_STORE, 'readwrite');
    tx.objectStore(CUSTOM_ADHAN_STORE).delete(CUSTOM_ADHAN_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
}

export function isAdhanCurrentlyPlaying(): boolean {
  return isPlayingFlag;
}

export function stopAdhanSound(): void {
  isPlayingFlag = false;
  if (activeEndTimer) {
    window.clearTimeout(activeEndTimer);
    activeEndTimer = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.onended = null;
      activeHtmlAudio.onerror = null;
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeHtmlAudio = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  for (const node of activeNodes) {
    try {
      node.stop?.();
      node.disconnect?.();
    } catch {
      // ignore
    }
  }
  activeNodes = [];
}

async function playHtmlAudioSource(
  src: string,
  volume: number,
  onEnded?: () => void
): Promise<boolean> {
  try {
    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.volume = volume;
    activeHtmlAudio = audio;
    isPlayingFlag = true;

    audio.onended = () => {
      stopAdhanSound();
      onEnded?.();
    };
    audio.onerror = () => {
      stopAdhanSound();
      onEnded?.();
    };

    await audio.play();
    return true;
  } catch {
    stopAdhanSound();
    return false;
  }
}

export async function playAdhanSound(options?: {
  tone?: AdhanTone;
  volume?: number;
  onEnded?: () => void;
}): Promise<boolean> {
  stopAdhanSound();
  const tone = options?.tone || 'hijaz';
  const volume = Math.max(0.05, Math.min(1, options?.volume ?? 0.85));

  await unlockAdhanAudio();

  if (tone === 'custom') {
    const blob = await getCustomAdhanBlob();
    if (blob) {
      const url = URL.createObjectURL(blob);
      activeObjectUrl = url;
      const played = await playHtmlAudioSource(url, volume, options?.onEnded);
      if (played) {
        return true;
      }
    }
  }

  const presetKey: Exclude<AdhanTone, 'custom'> = tone === 'custom' ? 'hijaz' : tone;
  const vocalSrc = VOCAL_ADHAN_SOURCES[presetKey] || VOCAL_ADHAN_SOURCES.hijaz;
  return playHtmlAudioSource(vocalSrc, volume, options?.onEnded);
}
