import { mulberry32 } from '../../shared/schema';

export const GLOBE_OUTER_RADIUS = 2.02;
export const SNOW_INNER_RADIUS = 1.84;
export const SNOW_COLLAR_Y = -1.36;

export interface SnowParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  phase: number;
  speedScale: number;
  opacity: number;
  settled: boolean;
  isBokeh: boolean;
}

export interface SnowSimulation {
  particles: SnowParticle[];
  turbulence: number;
  vortex: number;
  time: number;
  textTargets: Float32Array | null;
  textTargetCount: number;
  textMorphElapsed: number;
  textMorphDuration: number;
}

/**
 * Top surface height of the interior snowbank mound at (x, z).
 */
export function moundHeightAt(x: number, z: number): number {
  const r2 = x * x + z * z;
  return -0.66 + 0.22 * Math.exp(-r2 * 0.36);
}

/**
 * Smooth divergence-free-like 3D curl field for organic liquid eddy currents.
 */
function sampleCurlEddy(
  x: number,
  y: number,
  z: number,
  t: number,
): [number, number, number] {
  const s = 1.45;
  const px = x * s + t * 0.42;
  const py = y * s - t * 0.28;
  const pz = z * s + t * 0.35;

  const cx = Math.sin(py * 1.7 + Math.cos(pz * 1.3)) - Math.cos(pz * 1.5);
  const cy = Math.sin(pz * 1.4 + Math.cos(px * 1.6)) * 0.55;
  const cz = Math.cos(px * 1.6 + Math.sin(py * 1.4)) - Math.sin(px * 1.2);
  return [cx, cy, cz];
}

export function createSnowSimulation(
  count: number,
  bokehCount: number,
  seed: number,
): SnowSimulation {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const particles: SnowParticle[] = [];
  const total = count + bokehCount;

  for (let i = 0; i < total; i += 1) {
    const isBokeh = i >= count;
    // Uniform spherical distribution within SNOW_INNER_RADIUS * 0.94
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const rad = Math.cbrt(rng()) * (SNOW_INNER_RADIUS * 0.92);

    const x = rad * Math.sin(phi) * Math.cos(theta);
    let y = rad * Math.cos(phi);
    const z = rad * Math.sin(phi) * Math.sin(theta);

    const floorY = moundHeightAt(x, z) + 0.02;
    if (y < floorY) {
      y = floorY + rng() * (1.35 - floorY);
    }

    // Clamp inside sphere after lifting y
    const dist = Math.hypot(x, y, z);
    let px = x;
    let py = y;
    let pz = z;
    if (dist > SNOW_INNER_RADIUS * 0.95) {
      const scale = (SNOW_INNER_RADIUS * 0.94) / dist;
      px *= scale;
      py *= scale;
      pz *= scale;
    }

    particles.push({
      x: px,
      y: py,
      z: pz,
      vx: (rng() - 0.5) * 0.08,
      vy: -0.12 - rng() * 0.14,
      vz: (rng() - 0.5) * 0.08,
      size: isBokeh ? 0.075 + rng() * 0.07 : 0.022 + rng() * 0.032,
      phase: rng() * Math.PI * 2,
      speedScale: 0.72 + rng() * 0.58,
      opacity: isBokeh ? 0.16 + rng() * 0.18 : 0.65 + rng() * 0.35,
      settled: false,
      isBokeh,
    });
  }

  return {
    particles,
    turbulence: 0.45,
    vortex: 0.35,
    time: 0,
    textTargets: null,
    textTargetCount: 0,
    textMorphElapsed: 0,
    textMorphDuration: 4.4,
  };
}

/**
 * Starts a timed "snow forms text" animation cycle using pre-sampled 3D glyph coordinates.
 */
export function triggerTextFormation(
  sim: SnowSimulation,
  targets: Float32Array,
  duration = 4.4,
): void {
  const count = Math.floor(targets.length / 3);
  if (count <= 0) {
    sim.textTargets = null;
    sim.textTargetCount = 0;
    return;
  }
  sim.textTargets = targets;
  sim.textTargetCount = Math.min(count, Math.floor(sim.particles.length * 0.72));
  sim.textMorphElapsed = 0;
  sim.textMorphDuration = duration;
}

/**
 * Injects directional + rotational vortex shake impulse into the fluid volume.
 * Clamped safely so particles never tunnel or explode.
 */
export function injectShakeImpulse(
  sim: SnowSimulation,
  strength = 1.0,
  dirX = 0,
  dirZ = 0,
): void {
  const s = Math.max(0.25, Math.min(1.6, strength));
  sim.turbulence = Math.min(2.6, Math.max(sim.turbulence, 1.35 * s) + 0.45 * s);
  sim.vortex = Math.min(3.0, sim.vortex + 1.45 * s);

  const clampedDirX = Math.max(-1.2, Math.min(1.2, dirX));
  const clampedDirZ = Math.max(-1.2, Math.min(1.2, dirZ));

  for (let i = 0; i < sim.particles.length; i += 1) {
    const p = sim.particles[i];
    p.settled = false;

    const radialDist = Math.hypot(p.x, p.z) + 0.05;
    // Swirl tangent vector around Y axis + upward convective lift
    const tangX = -p.z / radialDist;
    const tangZ = p.x / radialDist;

    const swirlBoost = (0.75 + 0.65 * Math.sin(p.phase)) * s;
    const upLift =
      p.y < moundHeightAt(p.x, p.z) + 0.25
        ? (1.15 + 0.65 * Math.cos(p.phase * 1.7)) * s
        : (0.45 + 0.45 * Math.sin(p.phase * 2.1)) * s;

    p.vx += tangX * swirlBoost + clampedDirX * 0.55 * s;
    p.vy += upLift;
    p.vz += tangZ * swirlBoost + clampedDirZ * 0.55 * s;

    // Speed cap per particle for numerical stability
    const speed = Math.hypot(p.vx, p.vy, p.vz);
    const maxSpeed = 3.2;
    if (speed > maxSpeed) {
      const k = maxSpeed / speed;
      p.vx *= k;
      p.vy *= k;
      p.vz *= k;
    }
  }
}

export interface StepOptions {
  /** Ambient gentle snowfall replenishment after settling */
  continuousDrift?: boolean;
  /** World gravity tilt from rocking the globe */
  tiltX?: number;
  tiltZ?: number;
}

export function stepSnowPhysics(
  sim: SnowSimulation,
  rawDt: number,
  options: StepOptions = {},
): void {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  if (dt === 0) return;

  sim.time += dt;
  const continuousDrift = options.continuousDrift ?? true;
  const tiltX = Math.max(-0.5, Math.min(0.5, options.tiltX ?? 0));
  const tiltZ = Math.max(-0.5, Math.min(0.5, options.tiltZ ?? 0));

  // Viscous glycerin-water turbulence & vortex decay over ~5-6 seconds
  sim.turbulence *= Math.exp(-0.48 * dt);
  sim.vortex *= Math.exp(-0.56 * dt);

  let morphWeight = 0;
  if (sim.textTargets && sim.textTargetCount > 0) {
    sim.textMorphElapsed += dt;
    if (sim.textMorphElapsed >= sim.textMorphDuration) {
      sim.textTargets = null;
      sim.textTargetCount = 0;
      sim.turbulence = Math.max(sim.turbulence, 0.55);
    } else {
      const tNorm = sim.textMorphElapsed / sim.textMorphDuration;
      // 0..0.11 = swirling burst up; 0.11..0.30 = gather onto letters; 0.30..0.82 = hold crisp text; 0.82..1.0 = release & swirl
      const rampIn = Math.min(1, Math.max(0, (tNorm - 0.08) / 0.2));
      const rampOut = tNorm > 0.82 ? Math.max(0, 1 - (tNorm - 0.82) / 0.18) : 1;
      morphWeight = rampIn * rampOut;
    }
  }

  const drag = Math.exp(-3.1 * dt);
  const gravity = continuousDrift ? 0.22 : 0.45;
  const rMax = SNOW_INNER_RADIUS;
  const restitution = 0.22;

  for (let i = 0; i < sim.particles.length; i += 1) {
    const p = sim.particles[i];
    const inTextFormation =
      morphWeight > 0.01 &&
      !p.isBokeh &&
      sim.textTargets !== null &&
      i < sim.textTargetCount;

    if (p.settled) {
      if (sim.turbulence > 0.35 || continuousDrift || inTextFormation) {
        p.settled = false;
        p.vy = 0.45 + 0.35 * Math.abs(Math.sin(p.phase + sim.time));
      } else {
        continue;
      }
    }

    if (inTextFormation && sim.textTargets) {
      const tx = sim.textTargets[i * 3];
      const ty = sim.textTargets[i * 3 + 1];
      const tz = sim.textTargets[i * 3 + 2];
      // Subtle living micro-breathe so letters stay silky snow rather than static dots
      const shimX = Math.sin(sim.time * 2.2 + p.phase) * 0.008;
      const shimY = Math.cos(sim.time * 1.9 + p.phase) * 0.008;
      const spring = 10.5 * morphWeight;
      const textDrag = Math.exp(-6.8 * dt);

      p.vx += (tx + shimX - p.x) * spring * dt;
      p.vy += (ty + shimY - p.y) * spring * dt;
      p.vz += (tz - p.z) * spring * dt;

      p.vx *= textDrag;
      p.vy *= textDrag;
      p.vz *= textDrag;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      continue;
    }

    // 1. Curl eddy + gentle orbital float + angular vortex swirl
    const [cx, cy, cz] = sampleCurlEddy(p.x, p.y, p.z, sim.time * 0.85 + p.phase * 0.15);
    const eddyAmp = (continuousDrift ? 0.28 : 0.14) + sim.turbulence * 0.98;

    const tangX = -p.z;
    const tangZ = p.x;
    const vortexAmp = (continuousDrift ? 0.16 : 0.0) + sim.vortex * 0.58;

    // Gentle buoyant thermal plume in interior keeps flakes smoothly floating/flying
    const radialXZ2 = p.x * p.x + p.z * p.z;
    const thermalLift = continuousDrift
      ? (0.26 * Math.exp(-radialXZ2 * 0.9) + 0.08 * Math.sin(sim.time * 0.9 + p.phase))
      : 0;

    p.vx += (cx * eddyAmp + tangX * vortexAmp + tiltZ * 0.55) * dt;
    p.vy += (-gravity * p.speedScale + thermalLift + cy * eddyAmp * 0.9) * dt;
    p.vz += (cz * eddyAmp + tangZ * vortexAmp - tiltX * 0.55) * dt;

    // 2. Viscous liquid damping
    p.vx *= drag;
    p.vy *= drag;
    p.vz *= drag;

    // 3. Integrate position
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    // 4. Spherical inner glass boundary containment + gentle slide reflection
    const distSq = p.x * p.x + p.y * p.y + p.z * p.z;
    if (distSq > rMax * rMax) {
      const dist = Math.sqrt(distSq);
      const nx = p.x / dist;
      const ny = p.y / dist;
      const nz = p.z / dist;

      p.x = nx * (rMax - 0.002);
      p.y = ny * (rMax - 0.002);
      p.z = nz * (rMax - 0.002);

      const vDotN = p.vx * nx + p.vy * ny + p.vz * nz;
      if (vDotN > 0) {
        p.vx -= (1 + restitution) * vDotN * nx;
        p.vy -= (1 + restitution) * vDotN * ny;
        p.vz -= (1 + restitution) * vDotN * nz;
      }
    }

    // 5. Snowbank floor buoyant rebound (keeps snow softly floating rather than sky-rain)
    const floorY = moundHeightAt(p.x, p.z) + 0.02;
    if (p.y <= floorY && p.vy < 0) {
      if (continuousDrift) {
        p.y = floorY;
        const swirlAng = p.phase + sim.time * 0.9;
        p.vx += Math.cos(swirlAng) * 0.09;
        p.vz += Math.sin(swirlAng) * 0.09;
        p.vy = 0.24 + 0.18 * Math.abs(Math.sin(p.phase * 1.7 + sim.time));
      } else if (sim.turbulence < 0.16) {
        p.y = floorY;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.settled = true;
      } else {
        p.y = floorY;
        p.vy = Math.abs(p.vy) * 0.25 + sim.turbulence * 0.18;
      }
    }
  }
}
