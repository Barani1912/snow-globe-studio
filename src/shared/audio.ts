/**
 * Background instrumental Christmas/New Year music player.
 * Plays a single looping instrumental track continuously when enabled,
 * unlocking gracefully on the first user gesture if browser autoplay blocks initial playback.
 * Zero extra sound effects.
 */
const BGM_SRC = '/audio/christmas-instrumental.mp3';

export class SnowGlobeAudio {
  private audioEl: HTMLAudioElement | null = null;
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
    if (!this.audioEl) return;
    if (document.visibilityState === 'hidden') {
      this.audioEl.pause();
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

  private async tryPlay(): Promise<void> {
    if (this.muted) return;
    const el = this.ensureAudio();
    if (!el) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    try {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await playPromise;
      }
      this.detachUnlockListeners();
    } catch {
      // Browser autoplay policy blocked unmuted playback before first gesture
      this.attachUnlockListeners();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.detachUnlockListeners();
      if (this.audioEl) {
        this.audioEl.pause();
      }
    } else {
      void this.tryPlay();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Intentionally a no-op: background instrumental plays continuously without extra SFX.
   */
  playShakeChime(_intensity = 0.8): void {
    // No extra sound effects
  }

  dispose(): void {
    this.detachUnlockListeners();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
      this.audioEl = null;
    }
  }
}
