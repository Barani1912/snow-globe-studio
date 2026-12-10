import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { moundHeightAt } from './snowPhysics';

interface LocalPhotoFrameProps {
  canvas: HTMLCanvasElement | null;
  cropVersion: number;
}

/**
 * Miniature brass-framed tabletop keepsake nestled inside the snow scene
 * when the user selects a local photo. Never exported into share URLs.
 */
export function LocalPhotoFrame({ canvas, cropVersion }: LocalPhotoFrameProps) {
  const matRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const texRef = useRef<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    if (!canvas) {
      if (texRef.current) {
        texRef.current.dispose();
        texRef.current = null;
      }
      if (matRef.current) {
        matRef.current.map = null;
        matRef.current.needsUpdate = true;
      }
      return;
    }

    if (!texRef.current || texRef.current.image !== canvas) {
      texRef.current?.dispose();
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      texRef.current = tex;
    }

    texRef.current.needsUpdate = true;
    if (matRef.current && matRef.current.map !== texRef.current) {
      matRef.current.map = texRef.current;
      matRef.current.needsUpdate = true;
    }
  }, [canvas, cropVersion]);

  useEffect(() => {
    return () => {
      texRef.current?.dispose();
      texRef.current = null;
    };
  }, []);

  if (!canvas) return null;

  const x = 0.0;
  const z = 1.18;
  const y = moundHeightAt(x, z) + 0.16;

  return (
    <group position={[x, y, z]} rotation={[-0.14, 0, 0]}>
      {/* Brass Outer Frame */}
      <mesh>
        <boxGeometry args={[0.42, 0.42, 0.036]} />
        <meshStandardMaterial color="#cfa657" roughness={0.28} metalness={0.9} />
      </mesh>
      {/* Photo Print */}
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[0.35, 0.35]} />
        <meshStandardMaterial ref={matRef} roughness={0.55} metalness={0.0} />
      </mesh>
      {/* Rear easel strut */}
      <mesh position={[0, -0.04, -0.09]} rotation={[0.45, 0, 0]}>
        <boxGeometry args={[0.08, 0.26, 0.02]} />
        <meshStandardMaterial color="#a67c37" roughness={0.35} metalness={0.85} />
      </mesh>
    </group>
  );
}
