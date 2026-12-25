import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls as ThreeOrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GlobeConfig } from '../../shared/schema';
import { PALETTES } from '../../shared/palettes';
import type { QualityTier } from '../../shared/settings';
import { StudioEnvironment } from './StudioEnvironment';
import { GlassGlobeShell } from './GlassGlobeShell';
import { GlobeBase } from './GlobeBase';
import { DioramaScene } from './DioramaScene';
import { Ornaments3D } from './Ornaments3D';
import { FluidSnowSystem, type ShakeSignal } from './FluidSnowSystem';
import { LocalPhotoFrame } from './LocalPhotoFrame';

interface GlobeStageProps {
  config: GlobeConfig;
  tier: QualityTier;
  paused: boolean;
  reduceMotion: boolean;
  drawerOpen: boolean;
  recipientCompact: boolean;
  sheetFraction: number;
  shakeSignal: ShakeSignal;
  localPhotoCanvas: HTMLCanvasElement | null;
  localPhotoVersion: number;
  onUserShake: (strength: number, dirX?: number, dirZ?: number) => void;
  onRegisterCanvas?: (getter: () => HTMLCanvasElement | null) => void;
  ariaLabel: string;
}

class WebGLErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; fallback: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo): void {
    // Fallback renders gracefully without polluting console
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface GlobeRigProps {
  config: GlobeConfig;
  tier: QualityTier;
  paused: boolean;
  reduceMotion: boolean;
  drawerOpen: boolean;
  recipientCompact: boolean;
  sheetFraction: number;
  shakeSignal: ShakeSignal;
  localPhotoCanvas: HTMLCanvasElement | null;
  localPhotoVersion: number;
  springImpulseRef: React.MutableRefObject<{ vx: number; vz: number }>;
  onRegisterCanvas?: (getter: () => HTMLCanvasElement | null) => void;
}

const ORBIT_TARGET = new THREE.Vector3(0, -0.34, 0);

function ResponsiveCamera({
  drawerOpen,
  recipientCompact,
  sheetFraction,
}: {
  drawerOpen: boolean;
  recipientCompact: boolean;
  sheetFraction: number;
}) {
  const offsetRef = useRef(new THREE.Vector3());
  const smoothRef = useRef({ ox: 0, oy: 0, distMult: 1, appliedOx: 0, appliedOy: 0 });

  useFrame(({ camera, size }, rawDelta) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const dt = Math.min(0.05, rawDelta);
    const targetFov = 34;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    const isDesktop = size.width >= 960;
    const desktopDrawerW = Math.min(580, Math.max(360, size.width * 0.4));
    const targetOx = drawerOpen && isDesktop ? desktopDrawerW * 0.5 : 0;
    let targetOy = 0;
    let targetMult = 1;

    if (drawerOpen && !isDesktop) {
      targetOy = size.height * sheetFraction * 0.47;
      targetMult = 1 + sheetFraction * 0.34;
    } else if (recipientCompact) {
      targetOy = size.height * (isDesktop ? 0.12 : 0.14);
      targetMult = 1.14;
    }

    const lambda = 11;
    const s = smoothRef.current;
    s.ox = THREE.MathUtils.damp(s.ox, targetOx, lambda, dt);
    s.oy = THREE.MathUtils.damp(s.oy, targetOy, lambda, dt);
    s.distMult = THREE.MathUtils.damp(s.distMult, targetMult, lambda, dt);

    // Solve camera distance along current orbit vector so the entire globe + pedestal
    // stay 100% inside the viewport without CSS scaling or edge shade bars.
    const tanHalfFov = Math.tan((targetFov * Math.PI) / 360);
    const requiredDistV = 2.95 / tanHalfFov;
    const effectiveW = isDesktop && drawerOpen ? Math.max(320, size.width - desktopDrawerW) : size.width;
    const effectiveAspect = effectiveW / Math.max(1, size.height);
    const requiredDistH = 2.48 / (tanHalfFov * Math.max(0.32, effectiveAspect));
    const targetDist = Math.max(9.2, requiredDistV, requiredDistH) * s.distMult;

    offsetRef.current.copy(camera.position).sub(ORBIT_TARGET);
    const currentDist = offsetRef.current.length();
    if (currentDist > 0.01 && Math.abs(currentDist - targetDist) > 0.04) {
      offsetRef.current.setLength(targetDist);
      camera.position.copy(ORBIT_TARGET).add(offsetRef.current);
      camera.lookAt(ORBIT_TARGET);
    }

    if (Math.abs(s.ox) > 0.35 || Math.abs(s.oy) > 0.35) {
      if (Math.abs(s.appliedOx - s.ox) > 0.2 || Math.abs(s.appliedOy - s.oy) > 0.2) {
        s.appliedOx = s.ox;
        s.appliedOy = s.oy;
        camera.setViewOffset(size.width, size.height, s.ox, s.oy, size.width, size.height);
      }
    } else if (camera.view && camera.view.enabled) {
      s.appliedOx = 0;
      s.appliedOy = 0;
      camera.clearViewOffset();
    }
  });

  return null;
}

function WoodTabletopSurface({ warmColor }: { warmColor: string }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uWarmColor: { value: new THREE.Color(warmColor) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uWarmColor;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            float outerFade = 1.0 - smoothstep(0.45, 0.96, r);
            if (outerFade <= 0.001) discard;

            // Subtle mahogany plank grain + warm pedestal bounce reflection
            float plank = sin(p.y * 28.0 + sin(p.x * 5.0) * 0.6) * 0.5 + 0.5;
            float seam = smoothstep(0.94, 0.99, sin(p.y * 9.0));
            vec3 wood = mix(vec3(0.09, 0.045, 0.025), vec3(0.18, 0.095, 0.055), plank * 0.7) * (1.0 - seam * 0.45);

            // Soft contact ambient occlusion under globe base (radius ~ 0.38 in normalized plane)
            float shadow = smoothstep(0.22, 0.48, r);
            // Warm studio candlelit reflection sheen around base & rear-left
            float sheen = exp(-pow((r - 0.48) / 0.24, 2.0)) * 0.26;
            float candlePool = exp(-length(p - vec2(-0.36, -0.30)) * 2.6) * 0.28;

            vec3 col = wood * shadow + uWarmColor * (sheen + candlePool);
            float alpha = clamp(outerFade * 0.88, 0.0, 0.9);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      }),
    [warmColor],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  return (
    <mesh position={[0, -2.115, 0]} rotation={[-Math.PI / 2, 0, 0]} material={material} renderOrder={0}>
      <planeGeometry args={[10.5, 10.5]} />
    </mesh>
  );
}

function VelvetBackdropHalo({ color, warmColor }: { color: string; warmColor: string }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uWarmColor: { value: new THREE.Color(warmColor) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform vec3 uWarmColor;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float d = length(p);
            float radialFade = smoothstep(1.0, 0.45, d);
            float alpha = exp(-d * d * 3.8) * 0.45 * radialFade;

            // Subtle distant candle warmth (left-lower) & fairy-light bokeh dots (right)
            float candleBokeh = exp(-length(p - vec2(-0.42, -0.18)) * 5.2) * 0.24;
            float treeBokeh1 = exp(-length(p - vec2(0.46, 0.08)) * 12.0) * 0.14;
            float treeBokeh2 = exp(-length(p - vec2(0.54, -0.12)) * 10.0) * 0.14;

            vec3 col = uColor * alpha + uWarmColor * (candleBokeh + treeBokeh1 + treeBokeh2);
            float totalA = clamp(alpha + candleBokeh + treeBokeh1 + treeBokeh2, 0.0, 0.72);
            gl_FragColor = vec4(col, totalA);
          }
        `,
      }),
    [color, warmColor],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  return (
    <mesh position={[0, 0.15, -5.8]} material={material}>
      <planeGeometry args={[14, 14]} />
    </mesh>
  );
}

function GlobeOrbitControls() {
  const { camera, gl } = useThree();
  const controlsRef = useRef<ThreeOrbitControls | null>(null);

  useEffect(() => {
    const controls = new ThreeOrbitControls(camera, gl.domElement);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.copy(ORBIT_TARGET);
    controls.minPolarAngle = Math.PI * 0.14;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.update();
    controlsRef.current = controls;
    return () => {
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl.domElement]);

  useFrame(() => {
    controlsRef.current?.update();
  });

  return null;
}

function GlobeAssembly({
  config,
  tier,
  paused,
  reduceMotion,
  drawerOpen,
  recipientCompact,
  sheetFraction,
  shakeSignal,
  localPhotoCanvas,
  localPhotoVersion,
  springImpulseRef,
  onRegisterCanvas,
}: GlobeRigProps) {
  const palette = PALETTES[config.palette];
  const groupRef = useRef<THREE.Group | null>(null);
  const tiltRef = useRef({ x: 0, z: 0 });
  const velRef = useRef({ x: 0, z: 0 });
  const lastNonceRef = useRef(shakeSignal.nonce);

  const { gl, scene, camera } = useThree();

  useEffect(() => {
    if (onRegisterCanvas) {
      onRegisterCanvas(() => {
        if (camera instanceof THREE.PerspectiveCamera && camera.view?.enabled) {
          const prevView = { ...camera.view };
          camera.clearViewOffset();
          gl.render(scene, camera);
          camera.setViewOffset(
            prevView.fullWidth,
            prevView.fullHeight,
            prevView.offsetX,
            prevView.offsetY,
            prevView.width,
            prevView.height,
          );
        }
        return gl.domElement;
      });
    }
  }, [gl, scene, camera, onRegisterCanvas]);

  useEffect(() => {
    if (shakeSignal.nonce !== lastNonceRef.current) {
      lastNonceRef.current = shakeSignal.nonce;
      if (!reduceMotion) {
        const s = shakeSignal.strength;
        velRef.current.z += (shakeSignal.dirX !== 0 ? -shakeSignal.dirX : 0.85) * 2.2 * s;
        velRef.current.x += (shakeSignal.dirZ !== 0 ? shakeSignal.dirZ : 0.45) * 1.4 * s;
      }
    }
  }, [shakeSignal, reduceMotion]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    if (!groupRef.current) return;

    if (reduceMotion) {
      tiltRef.current.x = 0;
      tiltRef.current.z = 0;
      groupRef.current.rotation.set(0, 0, 0);
      return;
    }

    // Consume pointer drag spring impulses
    if (springImpulseRef.current.vx !== 0 || springImpulseRef.current.vz !== 0) {
      velRef.current.z += springImpulseRef.current.vx;
      velRef.current.x += springImpulseRef.current.vz;
      springImpulseRef.current.vx = 0;
      springImpulseRef.current.vz = 0;
    }

    // Spring-damper physical rocking around pedestal base
    const stiffness = 78;
    const damping = 7.8;

    const ax = -stiffness * tiltRef.current.x - damping * velRef.current.x;
    const az = -stiffness * tiltRef.current.z - damping * velRef.current.z;

    velRef.current.x += ax * dt;
    velRef.current.z += az * dt;

    tiltRef.current.x = Math.max(-0.22, Math.min(0.22, tiltRef.current.x + velRef.current.x * dt));
    tiltRef.current.z = Math.max(-0.24, Math.min(0.24, tiltRef.current.z + velRef.current.z * dt));

    groupRef.current.rotation.x = tiltRef.current.x;
    groupRef.current.rotation.z = tiltRef.current.z;
  });

  return (
    <>
      <ResponsiveCamera
        drawerOpen={drawerOpen}
        recipientCompact={recipientCompact}
        sheetFraction={sheetFraction}
      />
      {tier !== 'lite' && <StudioEnvironment palette={palette} />}

      {/* Soft seamless radial velvet glow behind the globe + reflective mahogany tabletop */}
      <VelvetBackdropHalo color={palette.skyBottom} warmColor={palette.warmLight} />
      <WoodTabletopSurface warmColor={palette.warmLight} />

      <ambientLight intensity={0.5} color={palette.rimLight} />
      <directionalLight
        position={[-3.5, 5.2, 4.2]}
        intensity={1.35}
        color="#fff8ef"
      />
      <directionalLight
        position={[4.2, 2.0, -3.0]}
        intensity={0.78}
        color={palette.rimLight}
      />
      {/* Gentle lower front fill so the engraved pedestal plaque reads crisply */}
      <directionalLight
        position={[0.4, -1.6, 4.6]}
        intensity={0.55}
        color="#ffe8c8"
      />

      <group ref={groupRef} position={[0, 0.16, 0]}>
        <DioramaScene
          scene={config.scene}
          seed={config.seed}
          palette={palette}
          reduceMotion={reduceMotion}
        />

        <Ornaments3D ornaments={config.ornaments} palette={palette} />

        <LocalPhotoFrame canvas={localPhotoCanvas} cropVersion={localPhotoVersion} />

        <FluidSnowSystem
          density={config.snow}
          snowStyle={config.snowStyle ?? 'classic'}
          greeting={config.greeting}
          seed={config.seed}
          palette={palette}
          tier={tier}
          paused={paused}
          reduceMotion={reduceMotion}
          shakeSignal={shakeSignal}
          tiltRef={tiltRef}
        />

        <GlassGlobeShell palette={palette} tier={tier} />

        <GlobeBase
          baseStyle={config.base}
          baseText={config.baseText}
          to={config.to}
          from={config.from}
          greeting={config.greeting}
        />
      </group>

      <GlobeOrbitControls />
    </>
  );
}

function StaticFallbackView({
  config,
  ariaLabel,
  onTap,
}: {
  config: GlobeConfig;
  ariaLabel: string;
  onTap: () => void;
}) {
  const palette = PALETTES[config.palette];
  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={ariaLabel}
      className="globe-fallback"
      style={{
        background: `radial-gradient(circle at 38% 32%, ${palette.skyBottom}, ${palette.backdropBottom})`,
      }}
    >
      <span className="globe-fallback-orb" aria-hidden="true" />
      <span className="globe-fallback-label">{config.greeting || 'Winter Snow Globe'}</span>
    </button>
  );
}

export function GlobeStage({
  config,
  tier,
  paused,
  reduceMotion,
  drawerOpen,
  recipientCompact,
  sheetFraction,
  shakeSignal,
  localPhotoCanvas,
  localPhotoVersion,
  onUserShake,
  onRegisterCanvas,
  ariaLabel,
}: GlobeStageProps) {
  const [contextLost, setContextLost] = useState(false);
  const [forceLiteSoftware, setForceLiteSoftware] = useState(false);
  const effectiveTier: QualityTier = forceLiteSoftware ? 'lite' : tier;
  const springImpulseRef = useRef({ vx: 0, vz: 0 });
  const pointerTrackerRef = useRef({
    down: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    totalDist: 0,
    lastShakeAt: 0,
    prevVx: 0,
  });

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const now = performance.now();
    pointerTrackerRef.current = {
      down: true,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: now,
      totalDist: 0,
      lastShakeAt: pointerTrackerRef.current.lastShakeAt,
      prevVx: 0,
    };
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const tr = pointerTrackerRef.current;
      if (!tr.down || reduceMotion) return;

      const now = performance.now();
      const dt = Math.max(8, now - tr.lastT);
      const dx = e.clientX - tr.lastX;
      const dy = e.clientY - tr.lastY;
      tr.totalDist += Math.hypot(dx, dy);

      const vx = (dx / dt) * 1000;
      const vy = (dy / dt) * 1000;
      const speed = Math.hypot(vx, vy);

      // Brisk scrub/reversal gesture shakes the globe organically
      const reversed = tr.prevVx !== 0 && Math.sign(vx) !== Math.sign(tr.prevVx) && Math.abs(vx) > 380;
      if ((speed > 1150 || reversed) && now - tr.lastShakeAt > 420) {
        tr.lastShakeAt = now;
        const dirX = Math.max(-1, Math.min(1, vx / 1200));
        const dirZ = Math.max(-1, Math.min(1, vy / 1200));
        springImpulseRef.current.vx += -dirX * 0.9;
        springImpulseRef.current.vz += dirZ * 0.5;
        onUserShake(Math.min(1.25, speed / 1200), dirX, dirZ);
      }

      tr.prevVx = vx;
      tr.lastX = e.clientX;
      tr.lastY = e.clientY;
      tr.lastT = now;
    },
    [onUserShake, reduceMotion],
  );

  const handlePointerUp = useCallback(() => {
    const tr = pointerTrackerRef.current;
    if (!tr.down) return;
    tr.down = false;

    // Clean tap/click (< 7px travel) triggers a gentle shake
    if (tr.totalDist < 7) {
      onUserShake(0.95, 0.25, -0.15);
    }
  }, [onUserShake]);

  const dpr: [number, number] = useMemo(() => {
    if (effectiveTier === 'lite') return [1, 1.25];
    if (effectiveTier === 'balanced') return [1, 1.5];
    return [1, 1.75];
  }, [effectiveTier]);

  const fallback = (
    <StaticFallbackView
      config={config}
      ariaLabel={ariaLabel}
      onTap={() => onUserShake(1.0)}
    />
  );

  if (contextLost) {
    return fallback;
  }

  return (
    <div
      className="globe-stage-root"
      role="img"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <WebGLErrorBoundary fallback={fallback}>
        <Canvas
          dpr={dpr}
          camera={{ position: [0, 0.32, 7.95], fov: 35, near: 0.1, far: 40 }}
          gl={{
            antialias: true,
            alpha: true,
            preserveDrawingBuffer: true,
            powerPreference: 'high-performance',
          }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.04;
            gl.outputColorSpace = THREE.SRGBColorSpace;
            try {
              const ctx = gl.getContext();
              const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
              const rendererName = dbg
                ? String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
                : String(ctx.getParameter(ctx.RENDERER));
              if (/swiftshader|llvmpipe|software|microsoft basic/i.test(rendererName)) {
                setForceLiteSoftware(true);
              }
            } catch {
              // Ignore debug extension errors
            }
            gl.domElement.addEventListener(
              'webglcontextlost',
              (ev) => {
                ev.preventDefault();
                setContextLost(true);
              },
              { passive: false },
            );
          }}
        >
          <GlobeAssembly
            config={config}
            tier={effectiveTier}
            paused={paused}
            reduceMotion={reduceMotion}
            drawerOpen={drawerOpen}
            recipientCompact={recipientCompact}
            sheetFraction={sheetFraction}
            shakeSignal={shakeSignal}
            localPhotoCanvas={localPhotoCanvas}
            localPhotoVersion={localPhotoVersion}
            springImpulseRef={springImpulseRef}
            onRegisterCanvas={onRegisterCanvas}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
