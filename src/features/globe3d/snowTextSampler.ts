import { detectTextDirection, wrapUnicodeText } from '../share/textLayout';

const SAMPLE_W = 280;
const SAMPLE_H = 128;

const textTargetCache = new Map<string, Float32Array>();

/**
 * Samples a greeting string into 3D particle coordinates positioned cleanly
 * inside the upper crystal hemisphere (floating above the miniature village).
 * Supports English, Tamil, Arabic RTL, and emoji.
 */
export function sampleSnowTextTargets(
  rawText: string,
  maxPoints = 640,
): Float32Array {
  const clean = (rawText || 'Merry Christmas').trim() || 'Merry Christmas';
  const cacheKey = `${clean}|${maxPoints}`;
  const cached = textTargetCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  if (typeof document === 'undefined') {
    return new Float32Array(0);
  }

  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_W;
  canvas.height = SAMPLE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new Float32Array(0);
  }

  ctx.clearRect(0, 0, SAMPLE_W, SAMPLE_H);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fontStack =
    '"Cormorant Garamond", "Georgia", "Noto Sans Tamil", "Noto Sans Arabic", "Plus Jakarta Sans", serif';

  // Fit 1-2 crisp lines so every word reads clearly inside the dome
  let fontSize = 42;
  ctx.font = `700 ${fontSize}px ${fontStack}`;
  let wrapped = wrapUnicodeText(ctx, clean, SAMPLE_W - 24, 2);

  if (wrapped.truncated || wrapped.lines.some((l) => ctx.measureText(l).width > SAMPLE_W - 20)) {
    fontSize = 31;
    ctx.font = `700 ${fontSize}px ${fontStack}`;
    wrapped = wrapUnicodeText(ctx, clean, SAMPLE_W - 20, 2);
  }

  if (wrapped.lines.length === 1 && ctx.measureText(wrapped.lines[0]).width < SAMPLE_W * 0.55) {
    fontSize = 48;
    ctx.font = `700 ${fontSize}px ${fontStack}`;
  }

  const lines = wrapped.lines.length > 0 ? wrapped.lines : ['Merry Christmas'];
  const lineSpacing = fontSize * 1.12;
  const startY = SAMPLE_H / 2 - ((lines.length - 1) * lineSpacing) / 2;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    ctx.direction = detectTextDirection(line);
    ctx.fillText(line, SAMPLE_W / 2, startY + i * lineSpacing);
  }

  const imgData = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  const hits: [number, number][] = [];

  for (let y = 2; y < SAMPLE_H - 2; y += 2) {
    for (let x = 2; x < SAMPLE_W - 2; x += 2) {
      const alpha = imgData[(y * SAMPLE_W + x) * 4 + 3];
      if (alpha > 115) {
        hits.push([x, y]);
      }
    }
  }

  if (hits.length === 0) {
    return new Float32Array(0);
  }

  const count = Math.min(maxPoints, hits.length);
  const out = new Float32Array(count * 3);

  // Evenly strided sampling across all glyph pixels so every letter stays dense
  const step = hits.length / count;
  for (let i = 0; i < count; i += 1) {
    const idx = Math.min(hits.length - 1, Math.floor(i * step));
    const [px, py] = hits[idx];

    // Normalized canvas coords (-1..1 horizontal, -0.5..0.5 vertical)
    const nx = (px / SAMPLE_W - 0.5) * 2;
    const ny = 0.5 - py / SAMPLE_H;

    // Float cleanly in the upper crystal hemisphere above the cottage roof & pine spire
    const wx = nx * 1.18;
    const wy = 1.04 + ny * 0.78;
    const domeChord = Math.max(0, 1 - (wx * wx) / 2.2);
    const jitter = (((i * 73) % 19) / 19 - 0.5) * 0.035;
    const wz = 0.16 * domeChord + jitter;

    // Clamp cleanly inside SNOW_INNER_RADIUS (1.68 margin for crisp viewing)
    const r = Math.hypot(wx, wy, wz);
    const maxR = 1.66;
    const scale = r > maxR ? maxR / r : 1;

    out[i * 3] = wx * scale;
    out[i * 3 + 1] = wy * scale;
    out[i * 3 + 2] = wz * scale;
  }

  if (textTargetCache.size > 12) {
    const firstKey = textTargetCache.keys().next().value;
    if (firstKey !== undefined) {
      textTargetCache.delete(firstKey);
    }
  }
  textTargetCache.set(cacheKey, out);
  return out;
}
