import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SnowDensity, SnowStyle } from '../../shared/schema';
import { SNOW_META, SNOW_STYLE_META, type PaletteSpec } from '../../shared/palettes';
import type { QualityTier } from '../../shared/settings';
import {
  createSnowSimulation,
  injectShakeImpulse,
  stepSnowPhysics,
  triggerTextFormation,
  type SnowSimulation,
} from './snowPhysics';
import { sampleSnowTextTargets } from './snowTextSampler';

export interface ShakeSignal {
  nonce: number;
  strength: number;
  dirX: number;
  dirZ: number;
  morphText?: boolean;
}

interface FluidSnowSystemProps {
  density: SnowDensity;
  snowStyle?: SnowStyle;
  greeting: string;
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
  uniform float uSnowStyle;

  varying float vAlpha;
  varying float vPhase;
  varying float vGlint;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float dist = max(1.0, -mvPos.z);
    float styleSize = uSnowStyle > 2.5 ? 1.42 : (uSnowStyle > 1.5 ? 1.2 : 1.08);
    gl_PointSize = clamp(aSize * styleSize * uPixelRatio * (540.0 / dist), 2.8, 54.0);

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
  uniform float uSnowStyle;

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
      vec3 col = mix(uColor, uWarmTint, uSnowStyle > 0.5 && uSnowStyle < 1.5 ? 0.65 : 0.28);
      gl_FragColor = vec4(col, soft * vAlpha * 0.55);
      return;
    }

    float angle = atan(uv.y, uv.x) + vPhase;

    if (uSnowStyle > 2.5) {
      // 3: Soft Downy Flurries
      float puff = exp(-r * r * 3.1) * (1.0 - smoothstep(0.75, 1.0, r));
      vec3 col = mix(uColor, vec3(1.0), 0.65);
      gl_FragColor = vec4(col, clamp(puff * vAlpha * 0.92, 0.0, 1.0));
      return;
    }

    if (uSnowStyle > 1.5) {
      // 2: Sharp 4-point Ice Crystals
      float diamond = pow(abs(cos(angle * 2.0)), 4.0) * (1.0 - r);
      float core = exp(-r * r * 6.5);
      vec3 iceCol = mix(uColor, vec3(0.84, 0.96, 1.0), 0.5 + vGlint * 0.5);
      gl_FragColor = vec4(iceCol, clamp((core + diamond * 0.85) * vAlpha, 0.0, 1.0));
      return;
    }

    if (uSnowStyle > 0.5) {
      // 1: Golden Stardust
      float glintSpark = pow(abs(cos(angle * 2.0)), 8.0) * (1.0 - r) * (0.45 + 0.55 * vGlint);
      float core = exp(-r * r * 5.8);
      vec3 goldCol = mix(vec3(1.0, 0.96, 0.86), uWarmTint, 0.42 + vGlint * 0.35);
      gl_FragColor = vec4(goldCol, clamp((core + glintSpark * 0.9) * vAlpha, 0.0, 1.0));
      return;
    }

    // 0: Crisp 6-point Snowflake Micro-Flakes
    float core = exp(-r * r * 5.2);
    float star = pow(abs(cos(angle * 3.0)), 6.0) * (1.0 - r) * vGlint;

    vec3 col = mix(uColor, vec3(1.0), 0.5 + vGlint * 0.5);
    float alpha = clamp((core + star * 0.72) * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function FluidSnowSystem({
  density,
  snowStyle = 'classic',
  greeting,
  seed,
  palette,
  tier,
  paused,
  reduceMotion,
  shakeSignal,
  tiltRef,
}: FluidSnowSystemProps) {
  const styleCode = SNOW_STYLE_META[snowStyle].code;
  const { flakeCount, bokehCount } = useMemo(() => {
    const baseFlakes = tier === 'studio' ? 2400 : tier === 'balanced' ? 1850 : 1300;
    const baseBokeh = tier === 'studio' ? 95 : tier === 'balanced' ? 75 : 55;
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
          uSnowStyle: { value: styleCode },
        },
      }),
    [palette.snowTint, palette.warmLight, styleCode],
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
          uSnowStyle: { value: styleCode },
        },
      }),
    [palette.snowTint, palette.warmLight, styleCode],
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
        if (!reduceMotion && shakeSignal.morphText !== false) {
          const maxPts = Math.min(1150, Math.floor(flakeCount * 0.62));
          const targets = sampleSnowTextTargets(greeting, maxPts);
          if (targets.length > 0) {
            triggerTextFormation(simRef.current, targets, 4.4);
          }
        }
      }
    }
  }, [shakeSignal, reduceMotion, greeting, flakeCount]);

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
