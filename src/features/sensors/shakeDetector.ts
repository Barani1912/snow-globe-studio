export interface ShakeReading {
  ax: number | null | undefined;
  ay: number | null | undefined;
  az: number | null | undefined;
  includesGravity: boolean;
  timestampMs: number;
}

export interface ShakeDetectorOptions {
  /** Acceleration deviation threshold in m/s^2 (default 9.5) */
  threshold?: number;
  /** Number of threshold crossings required within windowMs (default 2) */
  requiredPeaks?: number;
  /** Minimum spacing between distinct shake peaks in ms (default 80) */
  minPeakSpacingMs?: number;
  /** Time window for consecutive peaks in ms (default 750) */
  windowMs?: number;
  /** Minimum cooldown between accepted shakes in ms (default 950) */
  cooldownMs?: number;
}

export interface ShakeDetectionResult {
  triggered: boolean;
  strength: number;
}

/**
 * Pure, testable accelerometer shake detector implementing low-pass gravity
 * removal, multi-peak confirmation, NaN/null guards, and cooldown throttling.
 */
export class ShakeDetector {
  private readonly threshold: number;
  private readonly requiredPeaks: number;
  private readonly minPeakSpacingMs: number;
  private readonly windowMs: number;
  private readonly cooldownMs: number;

  private gravX = 0;
  private gravY = 0;
  private gravZ = 0;
  private initializedGravity = false;
  private peakTimestamps: number[] = [];
  private lastTriggerAt = -Infinity;

  constructor(options: ShakeDetectorOptions = {}) {
    this.threshold = options.threshold ?? 9.5;
    this.requiredPeaks = options.requiredPeaks ?? 2;
    this.minPeakSpacingMs = options.minPeakSpacingMs ?? 80;
    this.windowMs = options.windowMs ?? 750;
    this.cooldownMs = options.cooldownMs ?? 950;
  }

  reset(): void {
    this.initializedGravity = false;
    this.gravX = 0;
    this.gravY = 0;
    this.gravZ = 0;
    this.peakTimestamps = [];
    this.lastTriggerAt = -Infinity;
  }

  process(reading: ShakeReading): ShakeDetectionResult {
    const { ax, ay, az, includesGravity, timestampMs } = reading;
    if (
      typeof ax !== 'number' ||
      typeof ay !== 'number' ||
      typeof az !== 'number' ||
      !Number.isFinite(ax) ||
      !Number.isFinite(ay) ||
      !Number.isFinite(az) ||
      !Number.isFinite(timestampMs)
    ) {
      return { triggered: false, strength: 0 };
    }

    let linX = ax;
    let linY = ay;
    let linZ = az;

    if (includesGravity) {
      if (!this.initializedGravity) {
        this.gravX = ax;
        this.gravY = ay;
        this.gravZ = az;
        this.initializedGravity = true;
        return { triggered: false, strength: 0 };
      }
      const alpha = 0.82;
      this.gravX = alpha * this.gravX + (1 - alpha) * ax;
      this.gravY = alpha * this.gravY + (1 - alpha) * ay;
      this.gravZ = alpha * this.gravZ + (1 - alpha) * az;

      linX = ax - this.gravX;
      linY = ay - this.gravY;
      linZ = az - this.gravZ;
    }

    const magnitude = Math.hypot(linX, linY, linZ);
    if (magnitude < this.threshold) {
      return { triggered: false, strength: 0 };
    }

    // Prune expired peaks outside the sliding window and require distinct oscillations
    this.peakTimestamps = this.peakTimestamps.filter(
      (t) => timestampMs - t <= this.windowMs,
    );
    const lastPeak = this.peakTimestamps[this.peakTimestamps.length - 1];
    if (lastPeak === undefined || timestampMs - lastPeak >= this.minPeakSpacingMs) {
      this.peakTimestamps.push(timestampMs);
    }

    if (
      this.peakTimestamps.length >= this.requiredPeaks &&
      timestampMs - this.lastTriggerAt >= this.cooldownMs
    ) {
      this.lastTriggerAt = timestampMs;
      this.peakTimestamps = [];
      const strength = Math.min(1.5, Math.max(0.65, magnitude / 18));
      return { triggered: true, strength };
    }

    return { triggered: false, strength: 0 };
  }
}
