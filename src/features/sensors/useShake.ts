import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShakeDetector } from './shakeDetector';

export type MotionPermissionState =
  | 'unsupported'
  | 'idle'
  | 'granted'
  | 'denied'
  | 'error';

interface DeviceMotionStatic {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function isDeviceMotionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'DeviceMotionEvent' in window &&
    typeof window.DeviceMotionEvent !== 'undefined' &&
    window.isSecureContext !== false
  );
}

export function requiresMotionPermission(): boolean {
  if (!isDeviceMotionSupported()) return false;
  const dme = window.DeviceMotionEvent as unknown as DeviceMotionStatic;
  return typeof dme.requestPermission === 'function';
}

export interface UseShakeReturn {
  supported: boolean;
  needsPermissionPrompt: boolean;
  permissionState: MotionPermissionState;
  enabled: boolean;
  enableShake: () => Promise<void>;
  disableShake: () => void;
}

export function useShake(
  onShake: (strength: number) => void,
  reduceMotion: boolean,
): UseShakeReturn {
  const supported = useMemo(() => isDeviceMotionSupported(), []);
  const needsPermissionPrompt = useMemo(() => requiresMotionPermission(), []);

  const [permissionState, setPermissionState] = useState<MotionPermissionState>(() => {
    if (!supported) return 'unsupported';
    return requiresMotionPermission() ? 'idle' : 'granted';
  });
  const [enabled, setEnabled] = useState<boolean>(
    () => supported && !requiresMotionPermission() && !reduceMotion,
  );

  const detectorRef = useRef<ShakeDetector | null>(null);
  const requestingRef = useRef(false);

  const onShakeRef = useRef(onShake);
  useEffect(() => {
    onShakeRef.current = onShake;
  }, [onShake]);

  const disableShake = useCallback(() => {
    setEnabled(false);
    detectorRef.current?.reset();
  }, []);

  const enableShake = useCallback(async () => {
    if (!supported || reduceMotion || permissionState === 'denied' || requestingRef.current) {
      return;
    }

    const dme = window.DeviceMotionEvent as unknown as DeviceMotionStatic;
    if (typeof dme.requestPermission === 'function') {
      requestingRef.current = true;
      try {
        const result = await dme.requestPermission();
        if (result === 'granted') {
          setPermissionState('granted');
          setEnabled(true);
        } else {
          setPermissionState('denied');
          setEnabled(false);
        }
      } catch {
        setPermissionState('error');
        setEnabled(false);
      } finally {
        requestingRef.current = false;
      }
      return;
    }

    setPermissionState('granted');
    setEnabled(true);
  }, [supported, reduceMotion, permissionState]);

  useEffect(() => {
    if (!enabled || !supported || reduceMotion) return;

    if (!detectorRef.current) {
      detectorRef.current = new ShakeDetector();
    }
    const detector = detectorRef.current;
    detector.reset();

    const handleMotion = (event: DeviceMotionEvent) => {
      if (document.visibilityState === 'hidden') return;

      const direct = event.acceleration;
      const withGravity = event.accelerationIncludingGravity;

      const hasDirect =
        direct &&
        typeof direct.x === 'number' &&
        typeof direct.y === 'number' &&
        typeof direct.z === 'number';

      const source = hasDirect ? direct : withGravity;
      if (!source) return;

      const res = detector.process({
        ax: source.x,
        ay: source.y,
        az: source.z,
        includesGravity: !hasDirect,
        timestampMs: event.timeStamp || performance.now(),
      });

      if (res.triggered) {
        onShakeRef.current(res.strength);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        detector.reset();
      }
    };

    window.addEventListener('devicemotion', handleMotion, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('devicemotion', handleMotion);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, supported, reduceMotion]);

  return {
    supported,
    needsPermissionPrompt,
    permissionState,
    enabled: enabled && !reduceMotion,
    enableShake,
    disableShake,
  };
}
