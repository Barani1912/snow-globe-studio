import { useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { PaletteSpec } from '../../shared/palettes';

interface StudioEnvironmentProps {
  palette: PaletteSpec;
}

const envCache = new Map<string, THREE.WebGLRenderTarget>();

function addStudioPanel(
  scene: THREE.Scene,
  geo: THREE.BufferGeometry,
  colorHex: string,
  intensity: number,
  position: [number, number, number],
  rotation: [number, number, number],
  scale: [number, number, number],
  materialsToDispose: THREE.Material[],
): void {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex).multiplyScalar(intensity),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  materialsToDispose.push(mat);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.set(...scale);
  mesh.lookAt(0, 0, 0);
  // Restore explicit orientation if provided alongside lookAt-compatible Lightformer layout
  mesh.rotation.set(...rotation);
  scene.add(mesh);
}

function buildStudioEnvMap(
  gl: THREE.WebGLRenderer,
  rimLight: string,
  warmLight: string,
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#050811');

  const rectGeo = new THREE.PlaneGeometry(1, 1);
  const circleGeo = new THREE.CircleGeometry(0.5, 24);
  const materials: THREE.Material[] = [];

  // 4-pane Studio Window softboxes upper-left -> iconic glass dome reflection
  const paneOffsets: [number, number][] = [
    [-0.95, 0.62],
    [0.95, 0.62],
    [-0.95, -0.62],
    [0.95, -0.62],
  ];
  for (const [px, py] of paneOffsets) {
    addStudioPanel(
      envScene,
      rectGeo,
      '#eef6ff',
      2.9,
      [-4.6 + px * 0.42, 4.1 + py * 0.52, 3.6 - px * 0.28],
      [0.52, 0.74, -0.22],
      [1.55, 0.85, 1],
      materials,
    );
  }

  // Warm fairy-light garland dots along upper-right & left interior shoulder
  for (let i = 0; i < 6; i += 1) {
    const t = i / 5;
    addStudioPanel(
      envScene,
      circleGeo,
      i % 2 === 0 ? '#ffd27a' : '#ff9a5a',
      4.2,
      [4.2 - t * 2.1, 3.8 - Math.sin(t * Math.PI) * 1.1, 2.2 - t * 3.4],
      [0.2, -0.8, 0],
      [0.42, 0.42, 1],
      materials,
    );
  }

  // Thin window-pane studio strip left
  addStudioPanel(
    envScene,
    rectGeo,
    '#d9ebff',
    2.2,
    [-5.6, 1.0, 2.4],
    [0, Math.PI * 0.44, 0],
    [0.42, 4.0, 1],
    materials,
  );

  // Warm candle glow off to left-rear for festive rim contrast
  addStudioPanel(
    envScene,
    circleGeo,
    '#ff9d42',
    2.6,
    [-3.8, -0.9, -3.4],
    [0, 0.8, 0],
    [2.4, 2.4, 1],
    materials,
  );

  // Sharp cool ice-blue rim strip upper-right
  addStudioPanel(
    envScene,
    rectGeo,
    rimLight,
    3.2,
    [5.1, 1.8, -1.6],
    [0.15, -Math.PI * 0.62, 0],
    [0.62, 5.0, 1],
    materials,
  );

  // Soft overhead studio fill (placed high/back so no ring donut reflects on front glass)
  addStudioPanel(
    envScene,
    circleGeo,
    '#ffffff',
    0.95,
    [0, 7.6, -2.2],
    [Math.PI / 2, 0, 0],
    [5.5, 5.5, 1],
    materials,
  );

  // Subtle warm bounce from behind/below
  addStudioPanel(
    envScene,
    circleGeo,
    warmLight,
    1.0,
    [0, -5.0, -1.8],
    [-Math.PI / 2, 0, 0],
    [4.5, 4.5, 1],
    materials,
  );

  const cubeRt = new THREE.WebGLCubeRenderTarget(128, {
    type: gl.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
    generateMipmaps: false,
  });
  const cubeCamera = new THREE.CubeCamera(0.1, 40, cubeRt);
  cubeCamera.update(gl, envScene);

  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileCubemapShader();
  const envTarget = pmrem.fromCubemap(cubeRt.texture);

  pmrem.dispose();
  cubeRt.dispose();
  rectGeo.dispose();
  circleGeo.dispose();
  for (const mat of materials) {
    mat.dispose();
  }

  return envTarget;
}

/**
 * Virtual photography studio built from cached 128px native PMREM cubemap.
 * Zero @react-three/drei bundle cost and fast GPU compile/upload on mount.
 */
export function StudioEnvironment({ palette }: StudioEnvironmentProps) {
  const gl = useThree((s) => s.gl);
  const { rimLight, warmLight } = palette;

  const envTexture = useMemo(() => {
    const key = `${rimLight}|${warmLight}`;
    let target = envCache.get(key);
    if (!target) {
      target = buildStudioEnvMap(gl, rimLight, warmLight);
      envCache.set(key, target);
    }
    return target.texture;
  }, [gl, rimLight, warmLight]);

  return <primitive object={envTexture} attach="environment" dispose={null} />;
}
