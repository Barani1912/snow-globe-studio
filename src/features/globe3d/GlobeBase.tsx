import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { BaseStyle } from '../../shared/schema';
import {
  createBaseTrimBandTexture,
  createBrushedBrassTexture,
  createPlaqueCanvasTexture,
  createWalnutTextures,
} from './proceduralTextures';

interface GlobeBaseProps {
  baseStyle: BaseStyle;
  baseText?: string;
  to?: string;
  from?: string;
  greeting: string;
}

export function GlobeBase({ baseStyle, baseText, to, from, greeting }: GlobeBaseProps) {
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

  const inscriptionGeo = useMemo(() => {
    // Follow exact bowed pedestal belly from bottom (-2.05) to top (-1.70) so text
    // stays flush outside the curved lathe wall and UV.y aligns right-side-up.
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(1.798, -2.06),
      new THREE.Vector2(1.792, -1.96),
      new THREE.Vector2(1.778, -1.86),
      new THREE.Vector2(1.735, -1.77),
      new THREE.Vector2(1.682, -1.67),
    ];
    return new THREE.LatheGeometry(pts, 40, -0.76, 1.52);
  }, []);

  const walnut = useMemo(() => createWalnutTextures(), []);
  const brushedBrass = useMemo(() => createBrushedBrassTexture(), []);
  const trimBand = useMemo(() => createBaseTrimBandTexture(), []);

  useEffect(() => {
    return () => {
      latheGeo.dispose();
      collarGeo.dispose();
      inscriptionGeo.dispose();
    };
  }, [latheGeo, collarGeo, inscriptionGeo]);

  const plaqueTexture = useMemo(
    () => createPlaqueCanvasTexture(to, from, greeting, baseStyle, baseText),
    [to, from, greeting, baseStyle, baseText],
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

      {/* Decorative Embroidered Filigree Trim Band on Lower Stepped Base */}
      <mesh position={[0, -2.18, 0]} rotation={[0, Math.PI, 0]}>
        <cylinderGeometry args={[1.882, 1.918, 0.088, 48, 1, true]} />
        <meshStandardMaterial
          map={trimBand}
          roughness={0.44}
          metalness={0.35}
          envMapIntensity={1.15}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {/* Direct Printed Gold Serif Inscription Curved Flush Along Pedestal Belly */}
      <mesh geometry={inscriptionGeo} renderOrder={4}>
        <meshStandardMaterial
          map={plaqueTexture}
          transparent
          depthWrite={false}
          roughness={0.28}
          metalness={baseStyle === 'brass' ? 0.25 : 0.72}
          emissive={baseStyle === 'brass' ? '#000000' : '#cfa34a'}
          emissiveMap={plaqueTexture}
          emissiveIntensity={baseStyle === 'brass' ? 0 : 0.36}
          envMapIntensity={1.45}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
    </group>
  );
}
