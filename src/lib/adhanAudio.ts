export type AdhanTone = 'hijaz' | 'fajr' | 'takbir' | 'custom';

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
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export async function unlockAdhanAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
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

interface ToneNote {
  freq: number;
  start: number;
  duration: number;
  gain?: number;
}

// Melodic Maqam Hijaz Takbir phrases (D4, Eb4, F#4, G4, A4, Bb4, C5, D5)
const HIJAZ_PHRASES: ToneNote[] = [
  // First Allahu Akbar
  { freq: 293.66, start: 0.0, duration: 0.85, gain: 0.7 }, // D4
  { freq: 369.99, start: 0.65, duration: 0.9, gain: 0.8 }, // F#4
  { freq: 392.0, start: 1.35, duration: 1.1, gain: 0.9 }, // G4
  { freq: 440.0, start: 2.25, duration: 1.5, gain: 1.0 }, // A4
  { freq: 392.0, start: 3.45, duration: 1.15, gain: 0.85 }, // G4
  { freq: 369.99, start: 4.35, duration: 1.25, gain: 0.75 }, // F#4
  { freq: 311.13, start: 5.35, duration: 0.95, gain: 0.7 }, // Eb4
  { freq: 293.66, start: 6.1, duration: 1.6, gain: 0.8 }, // D4

  // Second Allahu Akbar (elevated phrase)
  { freq: 392.0, start: 8.1, duration: 0.85, gain: 0.75 }, // G4
  { freq: 440.0, start: 8.8, duration: 0.95, gain: 0.9 }, // A4
  { freq: 466.16, start: 9.6, duration: 1.1, gain: 0.95 }, // Bb4
  { freq: 587.33, start: 10.55, duration: 1.45, gain: 1.0 }, // D5
  { freq: 466.16, start: 11.75, duration: 1.0, gain: 0.85 }, // Bb4
  { freq: 440.0, start: 12.55, duration: 1.15, gain: 0.85 }, // A4
  { freq: 369.99, start: 13.5, duration: 1.05, gain: 0.75 }, // F#4
  { freq: 311.13, start: 14.35, duration: 1.0, gain: 0.7 }, // Eb4
  { freq: 293.66, start: 15.15, duration: 2.0, gain: 0.8 }, // D4
];

const FAJR_PHRASES: ToneNote[] = [
  { freq: 293.66, start: 0.0, duration: 1.2, gain: 0.65 },
  { freq: 329.63, start: 1.0, duration: 1.2, gain: 0.7 },
  { freq: 349.23, start: 2.0, duration: 1.4, gain: 0.8 },
  { freq: 440.0, start: 3.2, duration: 1.8, gain: 0.85 },
  { freq: 392.0, start: 4.8, duration: 1.4, gain: 0.75 },
  { freq: 349.23, start: 6.0, duration: 1.3, gain: 0.7 },
  { freq: 329.63, start: 7.1, duration: 1.3, gain: 0.65 },
  { freq: 293.66, start: 8.2, duration: 2.2, gain: 0.75 },
];

const TAKBIR_PHRASES: ToneNote[] = [
  { freq: 392.0, start: 0.0, duration: 0.9, gain: 0.85 },
  { freq: 493.88, start: 0.7, duration: 1.0, gain: 0.9 },
  { freq: 587.33, start: 1.5, duration: 1.5, gain: 1.0 },
  { freq: 440.0, start: 2.8, duration: 1.8, gain: 0.8 },
];

export async function playAdhanSound(options?: {
  tone?: AdhanTone;
  volume?: number;
  onEnded?: () => void;
}): Promise<boolean> {
  stopAdhanSound();
  const tone = options?.tone || 'hijaz';
  const volume = Math.max(0.05, Math.min(1, options?.volume ?? 0.85));

  if (tone === 'custom') {
    const blob = await getCustomAdhanBlob();
    if (blob) {
      try {
        const url = URL.createObjectURL(blob);
        activeObjectUrl = url;
        const audio = new Audio(url);
        audio.volume = volume;
        activeHtmlAudio = audio;
        isPlayingFlag = true;
        audio.onended = () => {
          stopAdhanSound();
          options?.onEnded?.();
        };
        await audio.play();
        return true;
      } catch {
        stopAdhanSound();
      }
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      return false;
    }
  } catch {
    return false;
  }

  const notes = tone === 'fajr' ? FAJR_PHRASES : tone === 'takbir' ? TAKBIR_PHRASES : HIJAZ_PHRASES;
  const master = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  master.gain.value = volume * 0.28;
  filter.connect(master);
  master.connect(ctx.destination);
  activeNodes.push(filter, master);

  const now = ctx.currentTime + 0.04;
  let maxEnd = 0;

  for (const n of notes) {
    const startAt = now + n.start;
    const stopAt = startAt + n.duration;
    if (n.start + n.duration > maxEnd) maxEnd = n.start + n.duration;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(n.freq, startAt);
    osc2.frequency.setValueAtTime(n.freq * 1.5, startAt);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.22;

    const peak = n.gain ?? 0.8;
    env.gain.setValueAtTime(0.0001, startAt);
    env.gain.exponentialRampToValueAtTime(peak, startAt + 0.16);
    env.gain.exponentialRampToValueAtTime(peak * 0.65, startAt + n.duration * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);
    env.connect(filter);

    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(stopAt + 0.05);
    osc2.stop(stopAt + 0.05);

    activeNodes.push(osc1, osc2, osc2Gain, env);
  }

  isPlayingFlag = true;
  activeEndTimer = window.setTimeout(() => {
    stopAdhanSound();
    options?.onEnded?.();
  }, Math.ceil((maxEnd + 0.3) * 1000));

  return true;
}
