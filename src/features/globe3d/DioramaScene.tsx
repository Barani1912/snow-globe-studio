import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mulberry32, type SceneId } from '../../shared/schema';
import type { PaletteSpec } from '../../shared/palettes';
import { createSnowBumpTexture } from './proceduralTextures';
import { moundHeightAt } from './snowPhysics';

interface DioramaSceneProps {
  scene: SceneId;
  seed: number;
  palette: PaletteSpec;
  reduceMotion: boolean;
}

let cachedLightSpillTex: THREE.CanvasTexture | null = null;
function getSnowLightSpillTexture(): THREE.CanvasTexture {
  if (cachedLightSpillTex) return cachedLightSpillTex;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 226, 158, 0.72)');
  grad.addColorStop(0.45, 'rgba(255, 194, 102, 0.28)');
  grad.addColorStop(1, 'rgba(255, 180, 90, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedLightSpillTex = tex;
  return tex;
}

function SnowLightSpill({
  position,
  scale = 0.56,
  color = '#ffd27a',
  opacity = 0.42,
}: {
  position: [number, number, number];
  scale?: number;
  color?: string;
  opacity?: number;
}) {
  const spillTex = useMemo(() => getSnowLightSpillTexture(), []);
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[scale, scale]} />
      <meshBasicMaterial
        map={spillTex}
        color={color}
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

function PineTree({
  position,
  scale = 1,
  snowColor,
  foliageColor = '#173c2a',
  decorated = false,
}: {
  position: [number, number, number];
  scale?: number;
  snowColor: string;
  foliageColor?: string;
  decorated?: boolean;
}) {
  const tiers = [
    { y: 0.22, r: 0.29, h: 0.26, snowR: 0.24, snowH: 0.14, rot: 0.0, col: foliageColor },
    { y: 0.36, r: 0.245, h: 0.25, snowR: 0.20, snowH: 0.135, rot: 0.42, col: '#1c4833' },
    { y: 0.50, r: 0.20, h: 0.24, snowR: 0.165, snowH: 0.13, rot: 0.85, col: '#20543c' },
    { y: 0.63, r: 0.155, h: 0.21, snowR: 0.128, snowH: 0.12, rot: 0.22, col: '#256045' },
    { y: 0.75, r: 0.11, h: 0.19, snowR: 0.095, snowH: 0.135, rot: 0.65, col: '#2a6b4d' },
  ];

  const ornaments = useMemo(
    () => [
      { pos: [0.16, 0.25, 0.14] as [number, number, number], col: '#ffd978' },
      { pos: [-0.15, 0.32, 0.13] as [number, number, number], col: '#e24a4f' },
      { pos: [0.11, 0.45, -0.11] as [number, number, number], col: '#ffd978' },
      { pos: [-0.10, 0.52, 0.11] as [number, number, number], col: '#78d5ff' },
      { pos: [0.06, 0.64, 0.09] as [number, number, number], col: '#ffd978' },
    ],
    [],
  );

  return (
    <group position={position} scale={scale}>
      {/* Textured bark trunk */}
      <mesh position={[0, 0.10, 0]}>
        <cylinderGeometry args={[0.042, 0.068, 0.22, 8]} />
        <meshStandardMaterial color="#422817" roughness={0.92} />
      </mesh>
      {/* 5 staggered spruce bough layers + heavy snow accumulation */}
      {tiers.map((t, i) => (
        <group key={i} rotation={[0, t.rot, 0]}>
          <mesh position={[0, t.y, 0]}>
            <coneGeometry args={[t.r, t.h, 7]} />
            <meshStandardMaterial color={t.col} roughness={0.84} flatShading />
          </mesh>
          <mesh position={[0, t.y + t.h * 0.26, 0]}>
            <coneGeometry args={[t.snowR, t.snowH, 7]} />
            <meshStandardMaterial color={snowColor} roughness={0.62} />
          </mesh>
        </group>
      ))}
      {decorated && (
        <>
          {ornaments.map((o, idx) => (
            <mesh key={idx} position={o.pos}>
              <sphereGeometry args={[0.022, 8, 8]} />
              <meshStandardMaterial
                color={o.col}
                emissive={o.col}
                emissiveIntensity={2.2}
                roughness={0.2}
              />
            </mesh>
          ))}
          {/* Glowing Golden Star Topper */}
          <mesh position={[0, 0.89, 0]}>
            <octahedronGeometry args={[0.048, 0]} />
            <meshStandardMaterial
              color="#fff0a8"
              emissive="#ffd25a"
              emissiveIntensity={2.8}
              roughness={0.18}
            />
          </mesh>
        </>
      )}
    </group>
  );
}

function MiniSnowman({
  position,
  rotationY = 0.2,
  snowColor,
}: {
  position: [number, number, number];
  rotationY?: number;
  snowColor: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.08, 0]}>
        <sphereGeometry args={[0.092, 14, 12]} />
        <meshStandardMaterial color={snowColor} roughness={0.66} />
      </mesh>
      <mesh position={[0, 0.195, 0]}>
        <sphereGeometry args={[0.068, 14, 12]} />
        <meshStandardMaterial color={snowColor} roughness={0.66} />
      </mesh>
      <mesh position={[0, 0.29, 0]}>
        <sphereGeometry args={[0.048, 14, 12]} />
        <meshStandardMaterial color={snowColor} roughness={0.66} />
      </mesh>
      {/* Red knitted scarf */}
      <mesh position={[0, 0.245, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.048, 0.014, 8, 16]} />
        <meshStandardMaterial color="#b92d35" roughness={0.78} />
      </mesh>
      {/* Carrot nose */}
      <mesh position={[0, 0.29, 0.056]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.011, 0.042, 6]} />
        <meshStandardMaterial color="#e67322" roughness={0.65} />
      </mesh>
      {/* Top hat */}
      <mesh position={[0, 0.335, 0]}>
        <cylinderGeometry args={[0.062, 0.062, 0.012, 12]} />
        <meshStandardMaterial color="#1f2128" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.368, 0]}>
        <cylinderGeometry args={[0.038, 0.042, 0.058, 12]} />
        <meshStandardMaterial color="#1f2128" roughness={0.55} />
      </mesh>
    </group>
  );
}

function WoodenFence({
  position,
  rotationY = 0,
  posts = 5,
}: {
  position: [number, number, number];
  rotationY?: number;
  posts?: number;
}) {
  const span = (posts - 1) * 0.095;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {Array.from({ length: posts }).map((_, i) => (
        <mesh key={i} position={[-span / 2 + i * 0.095, 0.06, 0]}>
          <boxGeometry args={[0.026, 0.13, 0.018]} />
          <meshStandardMaterial color="#59351e" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.085, 0.008]}>
        <boxGeometry args={[span + 0.04, 0.016, 0.012]} />
        <meshStandardMaterial color="#4a2b18" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.038, 0.008]}>
        <boxGeometry args={[span + 0.04, 0.016, 0.012]} />
        <meshStandardMaterial color="#4a2b18" roughness={0.9} />
      </mesh>
    </group>
  );
}

function BirchTree({
  position,
  scale = 1,
  snowColor,
}: {
  position: [number, number, number];
  scale?: number;
  snowColor: string;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.36, 0]}>
        <cylinderGeometry args={[0.025, 0.042, 0.72, 10]} />
        <meshStandardMaterial color="#e8e2d8" roughness={0.75} />
      </mesh>
      <mesh position={[0.06, 0.48, 0]} rotation={[0, 0, -0.55]}>
        <cylinderGeometry args={[0.012, 0.018, 0.28, 8]} />
        <meshStandardMaterial color="#d8d0c4" roughness={0.78} />
      </mesh>
      <mesh position={[-0.05, 0.56, 0.02]} rotation={[0.2, 0, 0.5]}>
        <cylinderGeometry args={[0.01, 0.016, 0.24, 8]} />
        <meshStandardMaterial color="#d8d0c4" roughness={0.78} />
      </mesh>
      {/* Frost crown */}
      <mesh position={[0, 0.72, 0]}>
        <dodecahedronGeometry args={[0.14, 1]} />
        <meshStandardMaterial color={snowColor} roughness={0.68} />
      </mesh>
    </group>
  );
}

const SMOKE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SMOKE_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float d = length((vUv - 0.5) * 2.0);
    float soft = exp(-d * d * 3.8) * (1.0 - smoothstep(0.65, 1.0, d));
    gl_FragColor = vec4(0.91, 0.94, 0.99, soft * uOpacity);
  }
`;

function ChimneySmoke({
  origin,
  reduceMotion,
}: {
  origin: [number, number, number];
  reduceMotion: boolean;
}) {
  const puffsRef = useRef<THREE.Group | null>(null);

  const materials = useMemo(
    () =>
      [0, 1, 2, 3, 4].map(
        (idx) =>
          new THREE.ShaderMaterial({
            vertexShader: SMOKE_VERT,
            fragmentShader: SMOKE_FRAG,
            transparent: true,
            depthWrite: false,
            uniforms: {
              uOpacity: { value: (1 - idx * 0.2) * 0.26 },
            },
          }),
      ),
    [],
  );

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame(({ clock, camera }) => {
    if (!puffsRef.current) return;
    const t = reduceMotion ? 0.4 : clock.getElapsedTime();
    puffsRef.current.children.forEach((child, idx) => {
      const phase = (t * 0.28 + idx * 0.2) % 1;
      child.position.y = phase * 0.56;
      child.position.x = Math.sin(phase * 4.5 + idx) * 0.045 + phase * 0.05;
      child.position.z = Math.cos(phase * 3.8 + idx) * 0.025;
      const s = 0.09 + phase * 0.16;
      child.scale.setScalar(s);
      child.quaternion.copy(camera.quaternion);
      const mesh = child as THREE.Mesh;
      const mat = mesh.material as THREE.ShaderMaterial;
      mat.uniforms.uOpacity.value =
        Math.sin(phase * Math.PI) * 0.28;
    });
  });

  return (
    <group position={origin} ref={puffsRef}>
      {materials.map((mat, i) => (
        <mesh key={i} position={[0, i * 0.1, 0]} scale={0.12} material={mat}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
    </group>
  );
}

function GlowingWindow({
  position,
  rotation = [0, 0, 0],
  size = [0.16, 0.18],
  glowColor,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number];
  glowColor: string;
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <planeGeometry args={size} />
        <meshStandardMaterial
          color="#fff4d6"
          emissive={glowColor}
          emissiveIntensity={2.8}
          roughness={0.2}
        />
      </mesh>
      {/* Zero-FBO soft additive warm window spill */}
      <mesh position={[0, 0, 0.008]}>
        <planeGeometry args={[size[0] * 1.45, size[1] * 1.45]} />
        <meshBasicMaterial
          color={glowColor}
          transparent
          opacity={0.16}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      {/* Mullion frame */}
      <mesh position={[0, 0, 0.004]}>
        <boxGeometry args={[size[0] + 0.025, 0.018, 0.012]} />
        <meshStandardMaterial color="#3c2415" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.004]}>
        <boxGeometry args={[0.018, size[1] + 0.025, 0.012]} />
        <meshStandardMaterial color="#3c2415" roughness={0.8} />
      </mesh>
    </group>
  );
}

function CottageScene({
  palette,
  seed,
  reduceMotion,
}: {
  palette: PaletteSpec;
  seed: number;
  reduceMotion: boolean;
}) {
  const rng = useMemo(() => mulberry32(seed ^ 0x11a2), [seed]);
  const treeScaleA = 0.92 + rng() * 0.18;
  const treeScaleB = 0.8 + rng() * 0.2;
  const baseY = moundHeightAt(0, -0.08) - 0.02;

  return (
    <group>
      {/* Main Alpine Stone & Timber Cottage */}
      <group position={[0, baseY, -0.08]}>
        {/* Fieldstone foundation plinth */}
        <mesh position={[0, 0.055, 0]}>
          <boxGeometry args={[0.92, 0.11, 0.76]} />
          <meshStandardMaterial color="#676b73" roughness={0.94} />
        </mesh>
        {/* Lower stone/plaster body */}
        <mesh position={[0, 0.31, 0]}>
          <boxGeometry args={[0.88, 0.48, 0.72]} />
          <meshStandardMaterial color="#e4d9cb" roughness={0.88} />
        </mesh>
        {/* Corner timber posts */}
        {[
          [-0.425, -0.345],
          [0.425, -0.345],
          [-0.425, 0.345],
          [0.425, 0.345],
        ].map(([cx, cz], idx) => (
          <mesh key={idx} position={[cx, 0.31, cz]}>
            <boxGeometry args={[0.045, 0.49, 0.045]} />
            <meshStandardMaterial color="#4e301c" roughness={0.86} />
          </mesh>
        ))}
        {/* Timber beam trim */}
        <mesh position={[0, 0.55, 0]}>
          <boxGeometry args={[0.92, 0.06, 0.76]} />
          <meshStandardMaterial color="#4e301c" roughness={0.85} />
        </mesh>
        {/* Pitched roof */}
        <mesh position={[0, 0.79, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[0.74, 0.52, 4]} />
          <meshStandardMaterial color="#583324" roughness={0.78} />
        </mesh>
        {/* Thick overhanging snow blanket on roof */}
        <mesh position={[0, 0.825, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[0.76, 0.5, 4]} />
          <meshStandardMaterial color={palette.snowTint} roughness={0.62} />
        </mesh>
        {/* Stone chimney */}
        <mesh position={[0.26, 0.84, -0.14]}>
          <boxGeometry args={[0.14, 0.42, 0.14]} />
          <meshStandardMaterial color="#7b6f69" roughness={0.92} />
        </mesh>
        <mesh position={[0.26, 1.045, -0.14]}>
          <boxGeometry args={[0.17, 0.032, 0.17]} />
          <meshStandardMaterial color={palette.snowTint} roughness={0.65} />
        </mesh>
        <ChimneySmoke origin={[0.26, 1.08, -0.14]} reduceMotion={reduceMotion} />

        {/* Wooden Door & Festive Wreath */}
        <mesh position={[0, 0.21, 0.365]}>
          <boxGeometry args={[0.18, 0.34, 0.03]} />
          <meshStandardMaterial color="#5c351e" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.27, 0.386]}>
          <torusGeometry args={[0.045, 0.015, 8, 16]} />
          <meshStandardMaterial color="#235c3b" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.315, 0.395]}>
          <sphereGeometry args={[0.014, 8, 8]} />
          <meshStandardMaterial color="#c9383e" roughness={0.5} />
        </mesh>
        {/* Porch lantern */}
        <mesh position={[0.14, 0.32, 0.39]}>
          <sphereGeometry args={[0.032, 10, 10]} />
          <meshStandardMaterial
            color="#fff2cb"
            emissive={palette.windowGlow}
            emissiveIntensity={3.2}
          />
        </mesh>

        {/* Warm glowing windows */}
        <GlowingWindow
          position={[-0.24, 0.32, 0.366]}
          glowColor={palette.windowGlow}
        />
        <GlowingWindow
          position={[0.24, 0.32, 0.366]}
          glowColor={palette.windowGlow}
        />
        <GlowingWindow
          position={[-0.445, 0.32, 0]}
          rotation={[0, -Math.PI / 2, 0]}
          glowColor={palette.windowGlow}
        />
        <GlowingWindow
          position={[0.445, 0.32, 0]}
          rotation={[0, Math.PI / 2, 0]}
          glowColor={palette.windowGlow}
        />
      </group>

      {/* Warm golden window & porch light spill onto the front snow */}
      <SnowLightSpill
        position={[0.0, moundHeightAt(0, 0.42) + 0.012, 0.42]}
        scale={0.85}
        color={palette.windowGlow}
        opacity={0.46}
      />

      {/* Rustic wooden fence & friendly snowman */}
      <WoodenFence
        position={[-0.64, moundHeightAt(-0.64, 0.28) - 0.01, 0.28]}
        rotationY={0.32}
        posts={5}
      />
      <MiniSnowman
        position={[0.62, moundHeightAt(0.62, 0.32) - 0.01, 0.32]}
        rotationY={-0.35}
        snowColor={palette.snowTint}
      />

      {/* Flat Cobblestone Path Stepping Stones nestled in snow */}
      {[0.44, 0.63, 0.82].map((zPos, i) => {
        const xOff = i % 2 === 0 ? -0.025 : 0.03;
        return (
          <mesh
            key={i}
            position={[xOff, moundHeightAt(xOff, zPos) + 0.004, zPos]}
            rotation={[0, i * 0.45, 0]}
          >
            <cylinderGeometry args={[0.068, 0.075, 0.014, 10]} />
            <meshStandardMaterial color="#7f8794" roughness={0.9} />
          </mesh>
        );
      })}

      {/* Flanking Layered Spruces */}
      <PineTree
        position={[-0.78, moundHeightAt(-0.78, -0.45) - 0.02, -0.45]}
        scale={treeScaleA}
        snowColor={palette.snowTint}
        decorated
      />
      <PineTree
        position={[0.82, moundHeightAt(0.82, -0.35) - 0.02, -0.35]}
        scale={treeScaleB}
        snowColor={palette.snowTint}
      />
      <PineTree
        position={[0.45, moundHeightAt(0.45, -0.82) - 0.02, -0.82]}
        scale={0.76}
        snowColor={palette.snowTint}
      />
    </group>
  );
}

function VillageScene({
  palette,
  seed,
}: {
  palette: PaletteSpec;
  seed: number;
}) {
  const rng = useMemo(() => mulberry32(seed ^ 0x44f1), [seed]);
  const chalets = useMemo(
    () => [
      { x: -0.68, z: -0.25, rot: 0.32, scale: 0.72 + rng() * 0.08, color: '#d8cbbd' },
      { x: 0.66, z: -0.2, rot: -0.36, scale: 0.68 + rng() * 0.08, color: '#e3d5c5' },
    ],
    [rng],
  );

  const pondY = moundHeightAt(0, 0.36) + 0.005;

  return (
    <group>
      {/* Central Clock Tower Steeple */}
      <group position={[0, moundHeightAt(0, -0.48) - 0.02, -0.48]}>
        <mesh position={[0, 0.42, 0]}>
          <boxGeometry args={[0.44, 0.84, 0.44]} />
          <meshStandardMaterial color="#dfd8cf" roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.08, 0]}>
          <coneGeometry args={[0.32, 0.56, 4]} />
          <meshStandardMaterial color="#3c4c63" roughness={0.65} />
        </mesh>
        {/* Golden clock dial with brass bezel & clock hands */}
        <mesh position={[0, 0.64, 0.223]}>
          <torusGeometry args={[0.105, 0.014, 10, 24]} />
          <meshStandardMaterial color="#cfa657" roughness={0.28} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.64, 0.226]}>
          <circleGeometry args={[0.096, 24]} />
          <meshStandardMaterial
            color="#fff2c2"
            emissive={palette.windowGlow}
            emissiveIntensity={2.0}
          />
        </mesh>
        <mesh position={[0, 0.665, 0.229]}>
          <boxGeometry args={[0.012, 0.055, 0.005]} />
          <meshStandardMaterial color="#2a1d12" roughness={0.6} />
        </mesh>
        <mesh position={[0.022, 0.64, 0.229]} rotation={[0, 0, Math.PI / 3]}>
          <boxGeometry args={[0.01, 0.042, 0.005]} />
          <meshStandardMaterial color="#2a1d12" roughness={0.6} />
        </mesh>
        <GlowingWindow
          position={[0, 0.32, 0.226]}
          size={[0.14, 0.2]}
          glowColor={palette.windowGlow}
        />
      </group>

      {/* Flanking Chalets */}
      {chalets.map((c, idx) => (
        <group
          key={idx}
          position={[c.x, moundHeightAt(c.x, c.z) - 0.02, c.z]}
          rotation={[0, c.rot, 0]}
          scale={c.scale}
        >
          <mesh position={[0, 0.26, 0]}>
            <boxGeometry args={[0.62, 0.52, 0.54]} />
            <meshStandardMaterial color={c.color} roughness={0.85} />
          </mesh>
          {/* Timber eave trim */}
          <mesh position={[0, 0.51, 0]}>
            <boxGeometry args={[0.66, 0.045, 0.58]} />
            <meshStandardMaterial color="#52321e" roughness={0.85} />
          </mesh>
          {/* Dark slate roof under snow */}
          <mesh position={[0, 0.665, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[0.515, 0.42, 4]} />
            <meshStandardMaterial color="#46312a" roughness={0.78} />
          </mesh>
          <mesh position={[0, 0.69, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[0.525, 0.41, 4]} />
            <meshStandardMaterial color={palette.snowTint} roughness={0.62} />
          </mesh>
          {/* Chalet door */}
          <mesh position={[0, 0.14, 0.273]}>
            <boxGeometry args={[0.12, 0.24, 0.02]} />
            <meshStandardMaterial color="#4e2d18" roughness={0.8} />
          </mesh>
          <GlowingWindow
            position={[-0.17, 0.31, 0.275]}
            size={[0.12, 0.13]}
            glowColor={palette.windowGlow}
          />
          <GlowingWindow
            position={[0.17, 0.31, 0.275]}
            size={[0.12, 0.13]}
            glowColor={palette.windowGlow}
          />
        </group>
      ))}

      {/* Reflective Frozen Mirror Pond */}
      <mesh position={[0, pondY, 0.36]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.48, 36]} />
        <meshPhysicalMaterial
          color="#8abfe0"
          roughness={0.05}
          metalness={0.18}
          clearcoat={1}
          clearcoatRoughness={0.04}
          envMapIntensity={2.2}
        />
      </mesh>

      {/* Hero Festive Star-Topped Village Tree */}
      <PineTree
        position={[-0.95, moundHeightAt(-0.95, -0.68) - 0.02, -0.68]}
        scale={0.85}
        snowColor={palette.snowTint}
        decorated
      />
      <PineTree
        position={[0.92, moundHeightAt(0.92, -0.66) - 0.02, -0.66]}
        scale={0.86}
        snowColor={palette.snowTint}
      />
      <SnowLightSpill
        position={[0, moundHeightAt(0, -0.22) + 0.012, -0.22]}
        scale={0.75}
        color={palette.windowGlow}
        opacity={0.34}
      />
    </group>
  );
}

function ForestScene({
  palette,
  seed,
}: {
  palette: PaletteSpec;
  seed: number;
}) {
  const trees = useMemo(() => {
    const rng = mulberry32(seed ^ 0x77b3);
    return [
      { x: -0.68, z: -0.58, scale: 1.05 + rng() * 0.2 },
      { x: 0.05, z: -0.78, scale: 1.2 + rng() * 0.18 },
      { x: 0.72, z: -0.5, scale: 0.98 + rng() * 0.2 },
      { x: -0.95, z: 0.05, scale: 0.85 + rng() * 0.15 },
      { x: 0.92, z: 0.12, scale: 0.88 + rng() * 0.16 },
      { x: -0.35, z: -0.18, scale: 0.82 + rng() * 0.15 },
    ];
  }, [seed]);

  const streamGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1.6, 0.32, 32, 8);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(0.25);
    geo.translate(0.08, 0, 0.34);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, moundHeightAt(x, z) + 0.006);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      streamGeo.dispose();
    };
  }, [streamGeo]);

  const bridgeY = moundHeightAt(0.08, 0.34) + 0.05;

  return (
    <group>
      {trees.map((t, i) => (
        <PineTree
          key={i}
          position={[t.x, moundHeightAt(t.x, t.z) - 0.02, t.z]}
          scale={t.scale}
          snowColor={palette.snowTint}
        />
      ))}

      <BirchTree
        position={[0.48, moundHeightAt(0.48, -0.05) - 0.02, -0.05]}
        scale={0.95}
        snowColor={palette.snowTint}
      />
      <BirchTree
        position={[-0.45, moundHeightAt(-0.45, 0.38) - 0.02, 0.38]}
        scale={0.85}
        snowColor={palette.snowTint}
      />

      {/* Frozen meandering stream conformed flush to snowbank curvature */}
      <mesh geometry={streamGeo}>
        <meshPhysicalMaterial
          color="#96cde8"
          roughness={0.05}
          metalness={0.14}
          clearcoat={1}
          envMapIntensity={2.0}
        />
      </mesh>

      {/* Wooden Footbridge */}
      <group position={[0.08, bridgeY, 0.34]} rotation={[0, 0.25, 0]}>
        <mesh>
          <boxGeometry args={[0.32, 0.04, 0.56]} />
          <meshStandardMaterial color="#6e4427" roughness={0.86} />
        </mesh>
        {[-0.14, 0.14].map((xSide, idx) => (
          <mesh key={idx} position={[xSide, 0.08, 0]}>
            <boxGeometry args={[0.025, 0.14, 0.54]} />
            <meshStandardMaterial color="#58341d" roughness={0.86} />
          </mesh>
        ))}
      </group>

      {/* Trail Lantern Post */}
      <group position={[-0.22, moundHeightAt(-0.22, 0.58) - 0.02, 0.58]}>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.02, 0.03, 0.5, 8]} />
          <meshStandardMaterial color="#272c36" roughness={0.4} metalness={0.8} />
        </mesh>
        <mesh position={[0, 0.53, 0]}>
          <sphereGeometry args={[0.052, 12, 12]} />
          <meshStandardMaterial
            color="#fff6d6"
            emissive={palette.windowGlow}
            emissiveIntensity={3.0}
          />
        </mesh>
      </group>
    </group>
  );
}

function CabinScene({
  palette,
  seed,
  reduceMotion,
}: {
  palette: PaletteSpec;
  seed: number;
  reduceMotion: boolean;
}) {
  const rng = useMemo(() => mulberry32(seed ^ 0x91e5), [seed]);
  const sideScale = 0.86 + rng() * 0.2;
  const baseY = moundHeightAt(0, -0.06) - 0.02;

  const { cabinBodyGeo, cabinSnowGeo } = useMemo(() => {
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-0.56, 0.06);
    bodyShape.lineTo(0.56, 0.06);
    bodyShape.lineTo(0, 0.96);
    bodyShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.86,
      bevelEnabled: false,
    });
    bodyGeo.translate(0, 0, -0.43);

    // Thick A-frame roof shell resting over the timber gable
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-0.64, 0.03);
    roofShape.lineTo(0, 1.02);
    roofShape.lineTo(0.64, 0.03);
    roofShape.lineTo(0.53, 0.03);
    roofShape.lineTo(0, 0.89);
    roofShape.lineTo(-0.53, 0.03);
    roofShape.closePath();

    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 0.92,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    roofGeo.translate(0, 0, -0.46);

    return { cabinBodyGeo: bodyGeo, cabinSnowGeo: roofGeo };
  }, []);

  useEffect(() => {
    return () => {
      cabinBodyGeo.dispose();
      cabinSnowGeo.dispose();
    };
  }, [cabinBodyGeo, cabinSnowGeo]);

  return (
    <group>
      {/* Cozy A-Frame Timber Cabin */}
      <group position={[0, baseY, -0.06]}>
        {/* Upright Triangular Prism A-Frame Timber Body */}
        <mesh geometry={cabinBodyGeo}>
          <meshStandardMaterial color="#6b3e24" roughness={0.82} />
        </mesh>
        {/* Snow-laden A-frame roof overhang */}
        <mesh geometry={cabinSnowGeo}>
          <meshStandardMaterial color={palette.snowTint} roughness={0.62} />
        </mesh>
        {/* Timber deck */}
        <mesh position={[0, 0.04, 0.46]}>
          <boxGeometry args={[0.98, 0.08, 0.28]} />
          <meshStandardMaterial color="#59341d" roughness={0.86} />
        </mesh>

        {/* Warm glowing loft & hearth windows */}
        <GlowingWindow
          position={[0, 0.52, 0.436]}
          size={[0.17, 0.17]}
          glowColor={palette.windowGlow}
        />
        <GlowingWindow
          position={[-0.14, 0.24, 0.436]}
          size={[0.14, 0.18]}
          glowColor={palette.windowGlow}
        />
        {/* Cabin Door */}
        <mesh position={[0.14, 0.22, 0.436]}>
          <boxGeometry args={[0.15, 0.28, 0.024]} />
          <meshStandardMaterial color="#422414" roughness={0.8} />
        </mesh>

        {/* Porch Lantern */}
        <mesh position={[0.25, 0.34, 0.462]}>
          <sphereGeometry args={[0.03, 10, 10]} />
          <meshStandardMaterial
            color="#fff2cb"
            emissive={palette.windowGlow}
            emissiveIntensity={3.0}
          />
        </mesh>

        {/* Chimney */}
        <mesh position={[-0.22, 0.72, -0.18]}>
          <boxGeometry args={[0.13, 0.42, 0.13]} />
          <meshStandardMaterial color="#756a64" roughness={0.92} />
        </mesh>
        <ChimneySmoke origin={[-0.22, 0.95, -0.18]} reduceMotion={reduceMotion} />

        {/* Stacked Firewood Pile */}
        {[0, 1, 2].map((row) =>
          [0, 1, 2].map((col) => (
            <mesh
              key={`${row}-${col}`}
              position={[0.54 + col * 0.055, 0.06 + row * 0.05, 0.18]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.026, 0.026, 0.16, 8]} />
              <meshStandardMaterial color="#5d3820" roughness={0.9} />
            </mesh>
          )),
        )}
      </group>

      <PineTree
        position={[-0.86, moundHeightAt(-0.86, -0.45) - 0.02, -0.45]}
        scale={sideScale}
        snowColor={palette.snowTint}
      />
      <PineTree
        position={[0.84, moundHeightAt(0.84, -0.42) - 0.02, -0.42]}
        scale={0.94}
        snowColor={palette.snowTint}
      />
    </group>
  );
}

export function DioramaScene({
  scene,
  seed,
  palette,
  reduceMotion,
}: DioramaSceneProps) {
  // Sculpted snowbank bowl matching inner glass sphere curvature down to collar.
  // Ordered bottom-to-top (counter-clockwise) so LatheGeometry normals face outward/upward.
  const snowbankGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const rSphere = 1.925;
    const yStart = moundHeightAt(1.81, 0);
    const yEnd = -1.36;
    const bowlSteps = 14;
    const steps = 20;

    // 1. Center bottom -> outer collar edge
    pts.push(new THREE.Vector2(0, yEnd));
    for (let i = bowlSteps; i >= 0; i -= 1) {
      const y = yStart + ((yEnd - yStart) * i) / bowlSteps;
      const r = Math.sqrt(Math.max(0.05, rSphere * rSphere - y * y));
      pts.push(new THREE.Vector2(r, y));
    }

    // 2. Top sculpted snowbank curve from outer edge (r=1.81) inward to center (r=0)
    for (let i = steps; i >= 0; i -= 1) {
      const r = (i / steps) * 1.81;
      const y = moundHeightAt(r, 0);
      pts.push(new THREE.Vector2(r, y));
    }

    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const snowBump = useMemo(() => createSnowBumpTexture(), []);

  useEffect(() => {
    return () => {
      snowbankGeo.dispose();
    };
  }, [snowbankGeo]);

  return (
    <group>
      {/* Interior Snowbank Mound (solid opaque from top, side, and bottom angles; UV seam facing rear) */}
      <mesh geometry={snowbankGeo} rotation={[0, Math.PI, 0]} receiveShadow>
        <meshPhysicalMaterial
          color={palette.snowTint}
          bumpMap={snowBump}
          bumpScale={0.014}
          roughness={0.72}
          metalness={0.02}
          clearcoat={0.08}
          clearcoatRoughness={0.82}
          envMapIntensity={1.2}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Soft frosted icy meniscus ring blending snow bowl cleanly into brass collar */}
      <mesh position={[0, -1.355, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.38, 0.042, 10, 48]} />
        <meshPhysicalMaterial
          color={palette.rimLight}
          transparent
          opacity={0.42}
          roughness={0.18}
          metalness={0.05}
        />
      </mesh>

      {/* Warm Central Hearth Point Light illuminating snow & pines */}
      <pointLight
        position={[0, 0.25, 0.35]}
        color={palette.warmLight}
        intensity={1.75}
        distance={4.2}
        decay={2}
      />

      {scene === 'cottage' && (
        <CottageScene palette={palette} seed={seed} reduceMotion={reduceMotion} />
      )}
      {scene === 'village' && <VillageScene palette={palette} seed={seed} />}
      {scene === 'forest' && <ForestScene palette={palette} seed={seed} />}
      {scene === 'cabin' && (
        <CabinScene palette={palette} seed={seed} reduceMotion={reduceMotion} />
      )}
    </group>
  );
}
