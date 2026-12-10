import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { BaseStyle } from '../../shared/schema';
import {
  createBrushedBrassTexture,
  createPlaqueCanvasTexture,
  createWalnutTextures,
} from './proceduralTextures';

interface GlobeBaseProps {
  baseStyle: BaseStyle;
  to?: string;
  from?: string;
  greeting: string;
}

export function GlobeBase({ baseStyle, to, from, greeting }: GlobeBaseProps) {
  const latheGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, -2.27),
      new THREE.Vector2(1.88, -2.27),
      new THREE.Vector2(1.91, -2.22),
      new THREE.Vector2(1.87, -2.14),
      new THREE.Vector2(1.78, -2.06),
      new THREE.Vector2(1.76, -1.86),
      new THREE.Vector2(1.66, -1.70),
      new THREE.Vector2(1.56, -1.58),
      new THREE.Vector2(1.63, -1.46),
      new THREE.Vector2(1.56, -1.36),
      new THREE.Vector2(1.44, -1.36),
      new THREE.Vector2(1.38, -1.42),
      new THREE.Vector2(0.0, -1.42),
    ];
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const collarGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(1.46, -1.39),
      new THREE.Vector2(1.59, -1.39),
      new THREE.Vector2(1.61, -1.33),
      new THREE.Vector2(1.52, -1.30),
      new THREE.Vector2(1.45, -1.34),
      new THREE.Vector2(1.46, -1.39),
    ];
    const geo = new THREE.LatheGeometry(pts, 48);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const walnut = useMemo(() => createWalnutTextures(), []);
  const brushedBrass = useMemo(() => createBrushedBrassTexture(), []);

  useEffect(() => {
    return () => {
      latheGeo.dispose();
      collarGeo.dispose();
    };
  }, [latheGeo, collarGeo]);

  const plaqueTexture = useMemo(
    () => createPlaqueCanvasTexture(to, from, greeting, baseStyle),
    [to, from, greeting, baseStyle],
  );

  useEffect(() => {
    return () => {
      plaqueTexture.dispose();
    };
  }, [plaqueTexture]);

  return (
    <group>
      {/* Main Turned Pedestal (rotated PI so UV seam faces rear) */}
      <mesh geometry={latheGeo} rotation={[0, Math.PI, 0]} receiveShadow castShadow>
        {baseStyle === 'wood' && (
          <meshStandardMaterial
            map={walnut.map}
            roughnessMap={walnut.roughnessMap}
            bumpMap={walnut.bumpMap}
            bumpScale={0.015}
            roughness={0.42}
            metalness={0.08}
            envMapIntensity={1.2}
          />
        )}
        {baseStyle === 'brass' && (
          <meshStandardMaterial
            color="#c79e4e"
            roughnessMap={brushedBrass}
            roughness={0.28}
            metalness={0.92}
            envMapIntensity={1.65}
          />
        )}
        {baseStyle === 'blue' && (
          <meshPhysicalMaterial
            color="#122146"
            roughness={0.14}
            metalness={0.18}
            clearcoat={1.0}
            clearcoatRoughness={0.08}
            envMapIntensity={1.65}
          />
        )}
      </mesh>

      {/* Chamfered Brushed Brass Mounting Collar */}
      <mesh geometry={collarGeo} rotation={[0, Math.PI, 0]}>
        <meshStandardMaterial
          color={baseStyle === 'blue' ? '#d8bd80' : '#cfa657'}
          roughnessMap={brushedBrass}
          roughness={0.24}
          metalness={0.95}
          envMapIntensity={1.8}
        />
      </mesh>

      {/* Lower Brass Trim Ring */}
      <mesh position={[0, -2.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.82, 0.028, 16, 72]} />
        <meshStandardMaterial
          color="#d4ad60"
          roughness={0.24}
          metalness={0.94}
          envMapIntensity={1.7}
        />
      </mesh>

      {/* Curved Engraved Front Nameplate */}
      <mesh position={[0, -1.87, 0.055]} rotation={[-0.035, 0, 0]}>
        <cylinderGeometry args={[1.73, 1.815, 0.35, 36, 1, true, -0.34, 0.68]} />
        <meshStandardMaterial
          map={plaqueTexture}
          roughness={0.32}
          metalness={0.62}
          envMapIntensity={1.35}
        />
      </mesh>
    </group>
  );
}
