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

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MENISCUS_GLARE_FRAG = /* glsl */ `
  uniform vec3 uRimColor;
  uniform vec3 uGlareColor;
  uniform float uIntensity;

  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float r = sqrt(max(0.0, 1.0 - ndotv * ndotv));

    // Crisp Schlick Fresnel crystal rim + thin glass-wall meniscus (center stays crystal clear)
    float fresnel = pow(1.0 - ndotv, 5.5);
    float meniscusRim = smoothstep(0.925, 0.955, r) * (1.0 - smoothstep(0.975, 0.996, r));

    // Primary curved studio softbox window reflection (upper-left dome shoulder arc)
    float frontMask = smoothstep(0.08, 0.34, N.z);
    float angUL = atan(N.y, -N.x); // 0.785 = 45 deg upper-left
    float arcDistUL = abs(angUL - 0.76);
    float angMaskUL = 1.0 - smoothstep(0.24, 0.34, arcDistUL);

    // Clean photographic softbox perimeter + crisp outer highlight rim + natural inward taper
    float bandUL = smoothstep(0.640, 0.668, r) * (1.0 - smoothstep(0.798, 0.818, r));
    float outerEdgeHighlight = smoothstep(0.770, 0.796, r) * (1.0 - smoothstep(0.798, 0.818, r));
    float radialGrad = mix(0.45, 1.0, smoothstep(0.640, 0.800, r));
    // Crisp thin companion window-pane hairline inside the primary arc
    float innerRibbon = smoothstep(0.585, 0.593, r) * (1.0 - smoothstep(0.598, 0.606, r))
      * (1.0 - smoothstep(0.18, 0.25, arcDistUL)) * 0.24;

    float studioSoftbox =
      ((bandUL * radialGrad + outerEdgeHighlight * 0.35) * angMaskUL + innerRibbon) * frontMask;

    // Delicate secondary counter-catchlight crescent along right rim
    float angR = atan(N.y, N.x); // 0 = right equator
    float arcDistR = abs(angR + 0.22);
    float angMaskR = 1.0 - smoothstep(0.18, 0.34, arcDistR);
    float bandR = smoothstep(0.835, 0.862, r) * (1.0 - smoothstep(0.896, 0.922, r));
    float counterCatchlight = bandR * angMaskR * frontMask * 0.58;

    // Jewel-sharp studio specular pinpoint aligned inside the upper-left softbox arc (r ~ 0.735)
    vec3 keyDir = normalize(vec3(-0.704, 0.704, -0.083));
    vec3 H1 = normalize(keyDir + V);
    float glint1 = pow(max(dot(N, H1), 0.0), 420.0) * 0.38;

    vec3 color =
      uRimColor * (fresnel * 0.44 + meniscusRim * 0.18) +
      uGlareColor * (studioSoftbox * 0.38 + counterCatchlight * 0.36 + glint1);

    float alpha = clamp(
      (fresnel * 0.56 + meniscusRim * 0.26 + studioSoftbox * 0.68 + counterCatchlight * 0.50 + glint1) * uIntensity,
      0.0,
      0.86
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
          uIntensity: {
            value: 1.08,
          },
        },
      }),
    [palette.rimLight],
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
