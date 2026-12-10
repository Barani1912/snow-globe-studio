import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { OrnamentPlacement, OrnamentSlot } from '../../shared/schema';
import type { PaletteSpec } from '../../shared/palettes';
import { moundHeightAt } from './snowPhysics';

interface SlotTransform {
  x: number;
  z: number;
  rotY: number;
}

const SLOT_POSITIONS: Record<OrnamentSlot, SlotTransform> = {
  0: { x: -1.04, z: 0.56, rotY: 0.4 },
  1: { x: -0.62, z: 1.02, rotY: 0.2 },
  2: { x: 0.68, z: 0.98, rotY: -0.3 },
  3: { x: 1.06, z: 0.48, rotY: -0.5 },
  4: { x: -1.14, z: -0.34, rotY: 0.8 },
  5: { x: 1.12, z: -0.32, rotY: -0.8 },
};

interface Ornaments3DProps {
  ornaments: OrnamentPlacement[];
  palette: PaletteSpec;
}

function FrostedPineOrnament({ snowColor }: { snowColor: string }) {
  return (
    <group scale={0.82}>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.04, 0.055, 0.16, 10]} />
        <meshStandardMaterial color="#4a2e1b" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.24, 0]}>
        <coneGeometry args={[0.22, 0.28, 12]} />
        <meshStandardMaterial color="#1e4934" roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.39, 0]}>
        <coneGeometry args={[0.17, 0.24, 12]} />
        <meshStandardMaterial color="#255a3f" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <coneGeometry args={[0.11, 0.2, 12]} />
        <meshStandardMaterial color={snowColor} roughness={0.62} />
      </mesh>
    </group>
  );
}

function GoldenStarOrnament({ glowColor }: { glowColor: string }) {
  const starGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const outerR = 0.135;
    const innerR = 0.056;
    const points = 5;
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / points + Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    geo.center();
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      starGeo.dispose();
    };
  }, [starGeo]);

  return (
    <group>
      {/* Brass pedestal */}
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.018, 0.034, 0.24, 12]} />
        <meshStandardMaterial color="#cfa148" roughness={0.26} metalness={0.92} />
      </mesh>
      {/* Sculpted 5-point Bethlehem Star */}
      <mesh position={[0, 0.33, 0]} geometry={starGeo}>
        <meshStandardMaterial
          color="#ffeaa8"
          emissive={glowColor}
          emissiveIntensity={2.0}
          roughness={0.22}
          metalness={0.55}
        />
      </mesh>
    </group>
  );
}

function WrappedGiftOrnament({ accent }: { accent: string }) {
  return (
    <group>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[0.2, 0.18, 0.2]} />
        <meshStandardMaterial color={accent} roughness={0.42} metalness={0.1} />
      </mesh>
      {/* Ribbon cross */}
      <mesh position={[0, 0.102, 0]}>
        <boxGeometry args={[0.21, 0.185, 0.045]} />
        <meshStandardMaterial color="#f5cf6e" roughness={0.28} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.102, 0]}>
        <boxGeometry args={[0.045, 0.185, 0.21]} />
        <meshStandardMaterial color="#f5cf6e" roughness={0.28} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.21, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.04, 0.014, 8, 16]} />
        <meshStandardMaterial color="#f5cf6e" roughness={0.28} metalness={0.65} />
      </mesh>
    </group>
  );
}

function SnowmanOrnament({
  snowColor,
  scarfColor,
}: {
  snowColor: string;
  scarfColor: string;
}) {
  return (
    <group scale={0.9}>
      <mesh position={[0, 0.09, 0]}>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial color={snowColor} roughness={0.68} />
      </mesh>
      <mesh position={[0, 0.24, 0]}>
        <sphereGeometry args={[0.088, 16, 16]} />
        <meshStandardMaterial color={snowColor} roughness={0.66} />
      </mesh>
      <mesh position={[0, 0.36, 0]}>
        <sphereGeometry args={[0.064, 16, 16]} />
        <meshStandardMaterial color={snowColor} roughness={0.64} />
      </mesh>
      {/* Scarf */}
      <mesh position={[0, 0.305, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.068, 0.018, 10, 20]} />
        <meshStandardMaterial color={scarfColor} roughness={0.55} />
      </mesh>
      {/* Carrot nose */}
      <mesh position={[0, 0.36, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.014, 0.05, 8]} />
        <meshStandardMaterial color="#f07828" roughness={0.6} />
      </mesh>
      {/* Top hat */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.068, 0.068, 0.014, 16]} />
        <meshStandardMaterial color="#1c1f2b" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.46, 0]}>
        <cylinderGeometry args={[0.044, 0.048, 0.08, 16]} />
        <meshStandardMaterial color="#1c1f2b" roughness={0.5} />
      </mesh>
    </group>
  );
}

function StreetLampOrnament({ glowColor }: { glowColor: string }) {
  return (
    <group>
      <mesh position={[0, 0.21, 0]}>
        <cylinderGeometry args={[0.016, 0.028, 0.42, 10]} />
        <meshStandardMaterial color="#1f2530" roughness={0.38} metalness={0.82} />
      </mesh>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.055, 0.036, 0.095, 6]} />
        <meshStandardMaterial
          color="#fff4d2"
          emissive={glowColor}
          emissiveIntensity={2.8}
          roughness={0.18}
        />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <coneGeometry args={[0.07, 0.05, 6]} />
        <meshStandardMaterial color="#1f2530" roughness={0.35} metalness={0.85} />
      </mesh>
    </group>
  );
}

export function Ornaments3D({ ornaments, palette }: Ornaments3DProps) {
  const placed = useMemo(
    () =>
      ornaments.map((item) => {
        const pos = SLOT_POSITIONS[item.slot];
        const y = moundHeightAt(pos.x, pos.z) - 0.01;
        return { ...item, ...pos, y };
      }),
    [ornaments],
  );

  return (
    <group>
      {placed.map((item) => (
        <group
          key={item.slot}
          position={[item.x, item.y, item.z]}
          rotation={[0, item.rotY, 0]}
        >
          {item.kind === 'tree' && (
            <FrostedPineOrnament snowColor={palette.snowTint} />
          )}
          {item.kind === 'star' && (
            <GoldenStarOrnament glowColor={palette.windowGlow} />
          )}
          {item.kind === 'gift' && (
            <WrappedGiftOrnament accent={palette.accentColor} />
          )}
          {item.kind === 'snowman' && (
            <SnowmanOrnament
              snowColor={palette.snowTint}
              scarfColor={palette.accentColor}
            />
          )}
          {item.kind === 'lamp' && (
            <StreetLampOrnament glowColor={palette.windowGlow} />
          )}
        </group>
      ))}
    </group>
  );
}
