import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PaletteSpec } from '../../shared/palettes';
import type { QualityTier } from '../../shared/settings';
import { GLOBE_OUTER_RADIUS } from './snowPhysics';

interface GlassGlobeShellProps {
  palette: PaletteSpec;
  tier: QualityTier;
}

const MENISCUS_GLARE_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MENISCUS_GLARE_FRAG = /* glsl */ `
  uniform vec3 uRimColor;
  uniform vec3 uGlareColor;
  uniform vec3 uWarmTint;
  uniform float uIntensity;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float r = sqrt(max(0.0, 1.0 - ndotv * ndotv));

    // Crisp Schlick Fresnel crystal rim + thin glass-wall meniscus (center stays crystal clear)
    float fresnel = pow(1.0 - ndotv, 5.2);
    float meniscusRim = smoothstep(0.925, 0.955, r) * (1.0 - smoothstep(0.975, 0.996, r));

    // Primary curved 4-pane window reflection (upper-left dome shoulder arc)
    float frontMask = smoothstep(0.08, 0.34, N.z);
    float angUL = atan(N.y, -N.x); // 0.785 = 45 deg upper-left
    float arcDistUL = abs(angUL - 0.76);
    float angMaskUL = 1.0 - smoothstep(0.24, 0.35, arcDistUL);

    // Mullion crossbars splitting the curved window highlight into 4 cozy panes
    float mullionV = smoothstep(0.015, 0.042, abs(angUL - 0.76));
    float mullionH = smoothstep(0.012, 0.028, abs(r - 0.725));
    float paneMask = clamp(mullionV * mullionH + 0.16, 0.16, 1.0);

    float bandUL = smoothstep(0.635, 0.662, r) * (1.0 - smoothstep(0.802, 0.822, r));
    float outerEdgeHighlight = smoothstep(0.772, 0.798, r) * (1.0 - smoothstep(0.802, 0.822, r));
    float radialGrad = mix(0.45, 1.0, smoothstep(0.635, 0.802, r));
    float innerRibbon = smoothstep(0.585, 0.593, r) * (1.0 - smoothstep(0.598, 0.606, r))
      * (1.0 - smoothstep(0.18, 0.25, arcDistUL)) * 0.22;

    float studioWindow =
      ((bandUL * radialGrad * paneMask + outerEdgeHighlight * 0.32) * angMaskUL + innerRibbon) * frontMask;

    // Warm golden dotted fairy-light reflection arc inside the dome shoulder
    float angFairy = atan(N.y, N.x);
    float fairyBand = exp(-pow((r - 0.81) / 0.045, 2.0));
    float fairyDots = pow(max(0.0, sin(angFairy * 11.0 + 0.5)), 14.0);
    float fairyArcMask = smoothstep(-0.35, 0.1, angFairy) * (1.0 - smoothstep(1.35, 1.75, angFairy));
    float fairyLights = fairyBand * fairyDots * fairyArcMask * frontMask * 0.62;

    // Cool icy collar refraction tint near lower snowbank meniscus
    float collarGlow = smoothstep(-0.32, -0.78, vLocalPos.y) * fresnel * 0.55;

    // Jewel-sharp studio specular pinpoint aligned inside upper-left reflection
    vec3 keyDir = normalize(vec3(-0.704, 0.704, -0.083));
    vec3 H1 = normalize(keyDir + V);
    float glint1 = pow(max(dot(N, H1), 0.0), 420.0) * 0.42;

    vec3 color =
      uRimColor * (fresnel * 0.48 + meniscusRim * 0.22 + collarGlow * 0.85) +
      uGlareColor * (studioWindow * 0.38 + glint1) +
      uWarmTint * fairyLights;

    float alpha = clamp(
      (fresnel * 0.58 + meniscusRim * 0.28 + studioWindow * 0.66 + fairyLights * 0.58 + collarGlow * 0.42 + glint1) * uIntensity,
      0.0,
      0.88
    );

    gl_FragColor = vec4(color, alpha);
  }
`;

const CAUSTIC_POOL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CAUSTIC_POOL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float angle = atan(p.y, p.x);

    float centerShadow = (1.0 - smoothstep(0.18, 0.54, r)) * 0.58;
    float wave = 0.85 + 0.15 * sin(angle * 5.0 + uTime * 0.9) * cos(angle * 3.0 - uTime * 0.6);
    float ring = exp(-pow((r - 0.59) / 0.14, 2.0)) * wave;
    float outerFade = 1.0 - smoothstep(0.74, 0.98, r);

    vec3 col = uColor * ring * 0.42 * outerFade;
    float alpha = clamp(centerShadow + ring * 0.24 * outerFade, 0.0, 0.72);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function GlassGlobeShell({ palette, tier }: GlassGlobeShellProps) {
  const meniscusMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MENISCUS_GLARE_VERT,
        fragmentShader: MENISCUS_GLARE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uRimColor: { value: new THREE.Color(palette.rimLight) },
          uGlareColor: { value: new THREE.Color('#ffffff') },
          uWarmTint: { value: new THREE.Color(palette.warmLight) },
          uIntensity: {
            value: 1.08,
          },
        },
      }),
    [palette.rimLight, palette.warmLight],
  );

  const causticMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CAUSTIC_POOL_VERT,
        fragmentShader: CAUSTIC_POOL_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color(palette.causticTint) },
          uTime: { value: 0 },
        },
      }),
    [palette.causticTint],
  );

  useEffect(() => {
    return () => {
      meniscusMaterial.dispose();
      causticMaterial.dispose();
    };
  }, [meniscusMaterial, causticMaterial]);

  const causticMeshRef = useRef<THREE.Mesh | null>(null);

  useFrame(({ clock }) => {
    const mesh = causticMeshRef.current;
    if (mesh) {
      (mesh.material as THREE.ShaderMaterial).uniforms.uTime.value =
        clock.getElapsedTime();
    }
  });

  return (
    <group>
      {/* Outer Crystal Glass Dome (IOR 1.52, crystal-clear direct optics across all tiers) */}
      <mesh renderOrder={10}>
        <sphereGeometry args={[GLOBE_OUTER_RADIUS, 48, 48]} />
        <meshPhysicalMaterial
          transparent
          opacity={tier === 'lite' ? 0.12 : 0.11}
          ior={1.52}
          reflectivity={0.96}
          roughness={0.015}
          metalness={0.02}
          clearcoat={1}
          clearcoatRoughness={0.015}
          envMapIntensity={tier === 'lite' ? 1.55 : 1.75}
          depthWrite={false}
        />
      </mesh>

      {/* Outer Optical Meniscus & Crisp Studio Softbox Glare Overlay */}
      <mesh renderOrder={11} material={meniscusMaterial}>
        <sphereGeometry args={[GLOBE_OUTER_RADIUS + 0.003, 48, 48]} />
      </mesh>

      {/* Subtle Refractive Caustic Pool + Contact Shadow beneath the base */}
      <mesh
        ref={causticMeshRef}
        position={[0, -2.275, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={1}
        material={causticMaterial}
      >
        <planeGeometry args={[6.4, 6.4]} />
      </mesh>
    </group>
  );
}
