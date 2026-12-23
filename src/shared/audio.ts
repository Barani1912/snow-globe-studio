import type { SongId } from './schema';

/**
 * Multi-track Christmas & New Year music player:
 * - 'jingle-bells': CC BY 4.0 acoustic instrumental MP3 (/audio/christmas-instrumental.mp3)
 * - 'silent-night': Polyphonic WebAudio celesta + harp music-box arrangement
 * - 'wish-christmas': Polyphonic WebAudio festive waltz chime-box arrangement
 *
 * Unlocks gracefully on the first user gesture when browser autoplay policy blocks initial start.
 */
const BGM_SRC = '/audio/christmas-instrumental.mp3';

interface MusicNote {
  midi: number; // 0 = rest
  beats: number;
  bassMidi?: number;
}

const SILENT_NIGHT_NOTES: MusicNote[] = [
  { midi: 67, beats: 1.5, bassMidi: 48 }, // G4
  { midi: 69, beats: 0.5 }, // A4
  { midi: 67, beats: 1.0 }, // G4
  { midi: 64, beats: 3.0, bassMidi: 43 }, // E4
  { midi: 67, beats: 1.5, bassMidi: 48 },
  { midi: 69, beats: 0.5 },
  { midi: 67, beats: 1.0 },
  { midi: 64, beats: 3.0, bassMidi: 43 },
  { midi: 74, beats: 2.0, bassMidi: 43 }, // D5
  { midi: 74, beats: 1.0 },
  { midi: 71, beats: 3.0, bassMidi: 47 }, // B4
  { midi: 72, beats: 2.0, bassMidi: 48 }, // C5
  { midi: 72, beats: 1.0 },
  { midi: 67, beats: 3.0, bassMidi: 43 },
  { midi: 69, beats: 2.0, bassMidi: 45 }, // A4
  { midi: 69, beats: 1.0 },
  { midi: 72, beats: 1.5, bassMidi: 48 },
  { midi: 71, beats: 0.5 },
  { midi: 69, beats: 1.0 },
  { midi: 67, beats: 1.5, bassMidi: 43 },
  { midi: 69, beats: 0.5 },
  { midi: 67, beats: 1.0 },
  { midi: 64, beats: 3.0, bassMidi: 48 },
  { midi: 74, beats: 2.0, bassMidi: 43 },
  { midi: 74, beats: 1.0 },
  { midi: 77, beats: 1.5, bassMidi: 47 }, // F5
  { midi: 74, beats: 0.5 },
  { midi: 71, beats: 1.0 },
  { midi: 72, beats: 3.0, bassMidi: 48 },
  { midi: 76, beats: 3.0, bassMidi: 48 }, // E5
  { midi: 72, beats: 1.5, bassMidi: 43 },
  { midi: 67, beats: 0.5 },
  { midi: 64, beats: 1.0 },
  { midi: 67, beats: 1.5, bassMidi: 43 },
  { midi: 65, beats: 0.5 },
  { midi: 62, beats: 1.0 },
  { midi: 60, beats: 4.0, bassMidi: 36 },
];

const WISH_CHRISTMAS_NOTES: MusicNote[] = [
  { midi: 62, beats: 1.0, bassMidi: 43 }, // D4
  { midi: 67, beats: 1.0, bassMidi: 43 }, // G4
  { midi: 67, beats: 0.5 },
  { midi: 69, beats: 0.5 },
  { midi: 67, beats: 0.5 },
  { midi: 66, beats: 0.5 },
  { midi: 64, beats: 1.0, bassMidi: 48 }, // E4
  { midi: 64, beats: 1.0 },
  { midi: 64, beats: 1.0 },
  { midi: 69, beats: 1.0, bassMidi: 45 }, // A4
  { midi: 69, beats: 0.5 },
  { midi: 71, beats: 0.5 },
  { midi: 69, beats: 0.5 },
  { midi: 67, beats: 0.5 },
  { midi: 66, beats: 1.0, bassMidi: 50 }, // F#4
  { midi: 62, beats: 1.0 },
  { midi: 62, beats: 1.0 },
  { midi: 71, beats: 1.0, bassMidi: 47 }, // B4
  { midi: 71, beats: 0.5 },
  { midi: 72, beats: 0.5 },
  { midi: 71, beats: 0.5 },
  { midi: 69, beats: 0.5 },
  { midi: 67, beats: 1.0, bassMidi: 48 }, // G4
  { midi: 64, beats: 1.0 },
  { midi: 62, beats: 0.5 },
  { midi: 62, beats: 0.5 },
  { midi: 64, beats: 1.0, bassMidi: 45 },
  { midi: 69, beats: 1.0, bassMidi: 50 },
  { midi: 66, beats: 1.0 },
  { midi: 67, beats: 2.5, bassMidi: 43 },
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SnowGlobeAudio {
  private audioEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private synthTimer: number | null = null;
  private nextNoteTime = 0;
  private noteIndex = 0;

  private song: SongId = 'jingle-bells';
  private muted = false;
  private unlockAttached = false;

  private onFirstGesture = (): void => {
    this.detachUnlockListeners();
    if (!this.muted) {
      void this.tryPlay();
    }
  };

  private attachUnlockListeners(): void {
    if (this.unlockAttached || typeof window === 'undefined') return;
    this.unlockAttached = true;
    window.addEventListener('pointerdown', this.onFirstGesture, { passive: true, once: true });
    window.addEventListener('keydown', this.onFirstGesture, { passive: true, once: true });
    window.addEventListener('touchstart', this.onFirstGesture, { passive: true, once: true });
  }

  private detachUnlockListeners(): void {
    if (!this.unlockAttached || typeof window === 'undefined') return;
    this.unlockAttached = false;
    window.removeEventListener('pointerdown', this.onFirstGesture);
    window.removeEventListener('keydown', this.onFirstGesture);
    window.removeEventListener('touchstart', this.onFirstGesture);
  }

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.pauseAll();
    } else if (!this.muted) {
      void this.tryPlay();
    }
  };

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audioEl) {
      const el = new Audio(BGM_SRC);
      el.loop = true;
      el.preload = 'metadata';
      el.volume = 0.42;
      this.audioEl = el;
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    return this.audioEl;
  }

  private ensureSynthContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.28;
      this.masterGain.connect(this.ctx.destination);
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    return this.ctx;
  }

  private triggerCelestaNote(ctx: AudioContext, dest: AudioNode, midi: number, time: number, isBass = false): void {
    const freq = midiToHz(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(isBass ? freq * 2 : freq * 3, time);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(isBass ? 0.14 : 0.18, time);
    harmGain.gain.exponentialRampToValueAtTime(0.001, time + (isBass ? 1.1 : 0.42));

    const peak = isBass ? 0.18 : 0.34;
    const decay = isBass ? 2.1 : 1.55;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);

    osc1.connect(gain);
    osc2.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(dest);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + decay + 0.05);
    osc2.stop(time + decay + 0.05);
  }

  private stopSynth(): void {
    if (this.synthTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  private pauseAll(): void {
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.stopSynth();
  }

  private async startSynthTrack(): Promise<void> {
    const ctx = this.ensureSynthContext();
    const dest = this.masterGain;
    if (!ctx || !dest) return;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        this.attachUnlockListeners();
        return;
      }
    }
    if (ctx.state !== 'running') {
      this.attachUnlockListeners();
      return;
    }

    this.detachUnlockListeners();
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
    }

    const score =
      this.song === 'silent-night' ? SILENT_NIGHT_NOTES : WISH_CHRISTMAS_NOTES;
    const beatSec = this.song === 'silent-night' ? 0.56 : 0.44;
    this.noteIndex = 0;
    this.nextNoteTime = ctx.currentTime + 0.06;

    const scheduleStep = () => {
      if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.45) {
        const note = score[this.noteIndex % score.length];
        if (note.midi > 0) {
          this.triggerCelestaNote(this.ctx, this.masterGain, note.midi, this.nextNoteTime, false);
        }
        if (note.bassMidi) {
          this.triggerCelestaNote(this.ctx, this.masterGain, note.bassMidi, this.nextNoteTime, true);
        }
        this.nextNoteTime += note.beats * beatSec;
        this.noteIndex = (this.noteIndex + 1) % score.length;
      }
    };

    scheduleStep();
    this.synthTimer = window.setInterval(scheduleStep, 160);
  }

  private async tryPlay(): Promise<void> {
    if (this.muted) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    if (this.song === 'jingle-bells') {
      this.stopSynth();
      const el = this.ensureAudio();
      if (!el) return;
      try {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          await playPromise;
        }
        this.detachUnlockListeners();
      } catch {
        this.attachUnlockListeners();
      }
    } else {
      if (this.audioEl) {
        this.audioEl.pause();
      }
      await this.startSynthTrack();
    }
  }

  setSong(song: SongId): void {
    if (this.song === song) return;
    this.song = song;
    this.pauseAll();
    if (!this.muted) {
      void this.tryPlay();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.detachUnlockListeners();
      this.pauseAll();
    } else {
      void this.tryPlay();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Intentionally a no-op: background music plays cleanly without jarring SFX.
   */
  playShakeChime(_intensity = 0.8): void {
    // No extra sound effects
  }

  dispose(): void {
    this.detachUnlockListeners();
    this.stopSynth();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
      this.audioEl = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
