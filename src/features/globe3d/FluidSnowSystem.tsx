import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SnowDensity } from '../../shared/schema';
import { SNOW_META, type PaletteSpec } from '../../shared/palettes';
import type { QualityTier } from '../../shared/settings';
import {
  createSnowSimulation,
  injectShakeImpulse,
  stepSnowPhysics,
  type SnowSimulation,
} from './snowPhysics';

export interface ShakeSignal {
  nonce: number;
  strength: number;
  dirX: number;
  dirZ: number;
}

interface FluidSnowSystemProps {
  density: SnowDensity;
  seed: number;
  palette: PaletteSpec;
  tier: QualityTier;
  paused: boolean;
  reduceMotion: boolean;
  shakeSignal: ShakeSignal;
  tiltRef: React.MutableRefObject<{ x: number; z: number }>;
}

const SNOW_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aPhase;

  uniform float uPixelRatio;
  uniform float uTime;

  varying float vAlpha;
  varying float vPhase;
  varying float vGlint;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float dist = max(1.0, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (460.0 / dist), 2.0, 48.0);

    // Subtle facet tumble sparkle as flakes catch studio key light
    float tumble = sin(uTime * 3.4 + aPhase * 7.1 + position.y * 4.0);
    vGlint = smoothstep(0.76, 1.0, tumble);
    vAlpha = aAlpha;
    vPhase = aPhase;
  }
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uWarmTint;
  uniform float uIsBokeh;

  varying float vAlpha;
  varying float vPhase;
  varying float vGlint;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
    if (r > 1.0) discard;

    if (uIsBokeh > 0.5) {
      // Soft foreground bokeh disc kept subtle so the interior stays razor-sharp
      float soft = pow(1.0 - r, 2.4);
      vec3 col = mix(uColor, uWarmTint, 0.28);
      gl_FragColor = vec4(col, soft * vAlpha * 0.55);
      return;
    }

    // Crisp crystal micro-flake with luminous center + 6-point glint
    float core = exp(-r * r * 5.2);
    float angle = atan(uv.y, uv.x) + vPhase;
    float star = pow(abs(cos(angle * 3.0)), 6.0) * (1.0 - r) * vGlint;

    vec3 col = mix(uColor, vec3(1.0), 0.45 + vGlint * 0.55);
    float alpha = clamp((core + star * 0.7) * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function FluidSnowSystem({
  density,
  seed,
  palette,
  tier,
  paused,
  reduceMotion,
  shakeSignal,
  tiltRef,
}: FluidSnowSystemProps) {
  const { flakeCount, bokehCount } = useMemo(() => {
    const baseFlakes = tier === 'studio' ? 1050 : tier === 'balanced' ? 850 : 650;
    const baseBokeh = tier === 'studio' ? 55 : tier === 'balanced' ? 45 : 35;
    const mult = SNOW_META[density].flakeMultiplier;
    return {
      flakeCount: Math.round(baseFlakes * mult),
      bokehCount: Math.round(baseBokeh * mult),
    };
  }, [density, tier]);

  const simRef = useRef<SnowSimulation | null>(null);
  const lastShakeNonceRef = useRef<number>(shakeSignal.nonce);
  const flakePointsRef = useRef<THREE.Points | null>(null);
  const bokehPointsRef = useRef<THREE.Points | null>(null);

  const buffers = useMemo(() => {
    const sim = createSnowSimulation(flakeCount, bokehCount, seed);

    const flakePos = new Float32Array(flakeCount * 3);
    const flakeSize = new Float32Array(flakeCount);
    const flakeAlpha = new Float32Array(flakeCount);
    const flakePhase = new Float32Array(flakeCount);

    const bokehPos = new Float32Array(bokehCount * 3);
    const bokehSize = new Float32Array(bokehCount);
    const bokehAlpha = new Float32Array(bokehCount);
    const bokehPhase = new Float32Array(bokehCount);

    for (let i = 0; i < sim.particles.length; i += 1) {
      const p = sim.particles[i];
      if (!p.isBokeh) {
        flakePos[i * 3] = p.x;
        flakePos[i * 3 + 1] = p.y;
        flakePos[i * 3 + 2] = p.z;
        flakeSize[i] = p.size;
        flakeAlpha[i] = p.opacity;
        flakePhase[i] = p.phase;
      } else {
        const bi = i - flakeCount;
        bokehPos[bi * 3] = p.x;
        bokehPos[bi * 3 + 1] = p.y;
        bokehPos[bi * 3 + 2] = p.z;
        bokehSize[bi] = p.size;
        bokehAlpha[bi] = p.opacity;
        bokehPhase[bi] = p.phase;
      }
    }

    const flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
    flakeGeo.setAttribute('aSize', new THREE.BufferAttribute(flakeSize, 1));
    flakeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(flakeAlpha, 1));
    flakeGeo.setAttribute('aPhase', new THREE.BufferAttribute(flakePhase, 1));

    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
    bokehGeo.setAttribute('aSize', new THREE.BufferAttribute(bokehSize, 1));
    bokehGeo.setAttribute('aAlpha', new THREE.BufferAttribute(bokehAlpha, 1));
    bokehGeo.setAttribute('aPhase', new THREE.BufferAttribute(bokehPhase, 1));

    return {
      sim,
      flakeGeo,
      bokehGeo,
    };
  }, [flakeCount, bokehCount, seed]);

  useEffect(() => {
    simRef.current = buffers.sim;
  }, [buffers]);

  const flakeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SNOW_VERTEX_SHADER,
        fragmentShader: SNOW_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(palette.snowTint) },
          uWarmTint: { value: new THREE.Color(palette.warmLight) },
          uIsBokeh: { value: 0 },
        },
      }),
    [palette.snowTint, palette.warmLight],
  );

  const bokehMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SNOW_VERTEX_SHADER,
        fragmentShader: SNOW_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(palette.snowTint) },
          uWarmTint: { value: new THREE.Color(palette.warmLight) },
          uIsBokeh: { value: 1 },
        },
      }),
    [palette.snowTint, palette.warmLight],
  );

  useEffect(() => {
    return () => {
      buffers.flakeGeo.dispose();
      buffers.bokehGeo.dispose();
      flakeMat.dispose();
      bokehMat.dispose();
    };
  }, [buffers, flakeMat, bokehMat]);

  useEffect(() => {
    if (shakeSignal.nonce !== lastShakeNonceRef.current) {
      lastShakeNonceRef.current = shakeSignal.nonce;
      if (simRef.current) {
        const scale = reduceMotion ? 0.32 : 1.0;
        injectShakeImpulse(
          simRef.current,
          shakeSignal.strength * scale,
          shakeSignal.dirX * scale,
          shakeSignal.dirZ * scale,
        );
      }
    }
  }, [shakeSignal, reduceMotion]);

  useFrame((_, rawDelta) => {
    const sim = simRef.current;
    const flakePoints = flakePointsRef.current;
    const bokehPoints = bokehPointsRef.current;
    if (!sim || !flakePoints || !bokehPoints) return;

    if (!paused && document.visibilityState !== 'hidden') {
      // Low Motion slows down snow particle drift calmly (0.25x) instead of freezing them
      const stepDelta = reduceMotion ? rawDelta * 0.25 : rawDelta;
      stepSnowPhysics(sim, stepDelta, {
        continuousDrift: true,
        tiltX: reduceMotion ? 0 : tiltRef.current.x,
        tiltZ: reduceMotion ? 0 : tiltRef.current.z,
      });

      const flakeAttr = flakePoints.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      const bokehAttr = bokehPoints.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      const flakeArr = flakeAttr.array as Float32Array;
      const bokehArr = bokehAttr.array as Float32Array;

      for (let i = 0; i < sim.particles.length; i += 1) {
        const p = sim.particles[i];
        if (!p.isBokeh) {
          flakeArr[i * 3] = p.x;
          flakeArr[i * 3 + 1] = p.y;
          flakeArr[i * 3 + 2] = p.z;
        } else {
          const bi = i - flakeCount;
          bokehArr[bi * 3] = p.x;
          bokehArr[bi * 3 + 1] = p.y;
          bokehArr[bi * 3 + 2] = p.z;
        }
      }

      flakeAttr.needsUpdate = true;
      bokehAttr.needsUpdate = true;
    }

    const fMat = flakePoints.material as THREE.ShaderMaterial;
    const bMat = bokehPoints.material as THREE.ShaderMaterial;
    fMat.uniforms.uTime.value = sim.time;
    bMat.uniforms.uTime.value = sim.time;
  });

  return (
    <group>
      <points
        ref={flakePointsRef}
        geometry={buffers.flakeGeo}
        material={flakeMat}
        frustumCulled={false}
        renderOrder={7}
      />
      <points
        ref={bokehPointsRef}
        geometry={buffers.bokehGeo}
        material={bokehMat}
        frustumCulled={false}
        renderOrder={8}
      />
    </group>
  );
}
