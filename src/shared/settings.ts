import { SONG_IDS, type SongId } from './schema';

export type QualityTier = 'studio' | 'balanced' | 'lite';
export type MotionPreference = 'system' | 'reduce' | 'full';

export interface UserSettings {
  muted: boolean;
  song: SongId;
  reduceMotion: boolean;
  motionPreference: MotionPreference;
  quality: QualityTier | 'auto';
}

const SETTINGS_KEY = 'snowglobe.settings.v1';

export function detectSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function detectRecommendedQualityTier(reduceMotion: boolean): QualityTier {
  if (reduceMotion) return 'lite';
  if (typeof navigator === 'undefined') return 'balanced';

  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;

  // Check if mobile / coarse pointer
  const isCoarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  if (mem <= 2 || cores <= 2) return 'lite';
  if (isCoarse || mem <= 4 || cores <= 4) return 'balanced';
  return 'studio';
}

/**
 * Only non-personal decorative/accessibility preferences are persisted locally.
 * Greetings, aliases, and local photos are NEVER persisted to localStorage.
 */
export function loadUserSettings(): UserSettings {
  const sysReduce = detectSystemReducedMotion();
  const defaults: UserSettings = {
    muted: false,
    song: 'jingle-bells',
    reduceMotion: sysReduce,
    motionPreference: 'system',
    quality: 'auto',
  };

  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    const motionPreference: MotionPreference =
      parsed.motionPreference === 'reduce' ||
      parsed.motionPreference === 'full' ||
      parsed.motionPreference === 'system'
        ? parsed.motionPreference
        : 'system';

    const reduceMotion =
      motionPreference === 'system'
        ? sysReduce
        : motionPreference === 'reduce';

    const song: SongId =
      typeof parsed.song === 'string' && (SONG_IDS as readonly string[]).includes(parsed.song)
        ? (parsed.song as SongId)
        : 'jingle-bells';

    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
      song,
      reduceMotion,
      motionPreference,
      quality:
        parsed.quality === 'studio' ||
        parsed.quality === 'balanced' ||
        parsed.quality === 'lite' ||
        parsed.quality === 'auto'
          ? parsed.quality
          : 'auto',
    };
  } catch {
    return defaults;
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}
