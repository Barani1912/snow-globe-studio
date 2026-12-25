import * as THREE from 'three';
import type { BaseStyle } from '../../shared/schema';
import { detectTextDirection, wrapUnicodeText } from '../share/textLayout';

type WalnutTextureSet = {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
};

let cachedWalnut: WalnutTextureSet | null = null;
let cachedBrass: THREE.CanvasTexture | null = null;
let cachedSnowBump: THREE.CanvasTexture | null = null;

export function createWalnutTextures(): WalnutTextureSet {
  if (cachedWalnut) {
    return cachedWalnut;
  }

  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);
  const cData = cImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);
  const rData = rImg.data;

  for (let y = 0; y < size; y += 1) {
    const yy = y * 2;
    const grainWave =
      Math.sin(yy * 0.08) * 0.5 +
      Math.sin(yy * 0.23 + 1.4) * 0.3 +
      Math.sin(yy * 0.61) * 0.2;
    const shade = Math.floor(grainWave * 16);
    const r = Math.max(25, Math.min(115, 68 + shade));
    const g = Math.max(14, Math.min(70, 38 + Math.floor(shade * 0.65)));
    const b = Math.max(8, Math.min(44, 21 + Math.floor(shade * 0.4)));
    const roughVal = Math.max(55, Math.min(165, 108 - shade * 2));

    const rowOffset = y * size * 4;
    for (let x = 0; x < size; x += 1) {
      const idx = rowOffset + x * 4;
      cData[idx] = r;
      cData[idx + 1] = g;
      cData[idx + 2] = b;
      cData[idx + 3] = 255;

      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;
    }
  }

  // Subtle horizontal wood pores directly into pixel buffer
  for (let i = 0; i < 240; i += 1) {
    const x0 = (i * 101) % size;
    const y = (i * 47) % size;
    const w = 8 + ((i * 19) % 24);
    const rowOffset = y * size * 4;
    for (let dx = 0; dx < w; dx += 1) {
      const idx = rowOffset + ((x0 + dx) % size) * 4;
      cData[idx] = Math.floor(cData[idx] * 0.78);
      cData[idx + 1] = Math.floor(cData[idx + 1] * 0.78);
      cData[idx + 2] = Math.floor(cData[idx + 2] * 0.78);
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1);

  const bumpMap = new THREE.CanvasTexture(roughCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 1);

  cachedWalnut = { map, roughnessMap, bumpMap };
  return cachedWalnut;
}

export function createBrushedBrassTexture(): THREE.CanvasTexture {
  if (cachedBrass) {
    return cachedBrass;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y += 1) {
    const yy = y * 2;
    const v = 78 + Math.floor((Math.sin(yy * 1.9) * 0.5 + Math.cos(yy * 5.3) * 0.5) * 26);
    const rowOffset = y * size * 4;
    for (let x = 0; x < size; x += 1) {
      const idx = rowOffset + x * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  cachedBrass = tex;
  return tex;
}

export function createSnowBumpTexture(): THREE.CanvasTexture {
  if (cachedSnowBump) {
    return cachedSnowBump;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Base neutral grey
  for (let p = 0; p < data.length; p += 4) {
    data[p] = 128;
    data[p + 1] = 128;
    data[p + 2] = 128;
    data[p + 3] = 255;
  }

  // Deterministic crystalline micro-sparkle bumps via direct pixel writes
  for (let i = 0; i < 3200; i += 1) {
    const x = (i * 73 + (i % 17) * 19) % size;
    const y = (i * 137 + (i % 29) * 11) % size;
    const v = 105 + ((i * 43) % 95);
    const idx = (y * size + x) * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
  }

  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  cachedSnowBump = tex;
  return tex;
}

/**
 * Generates an engraved curved nameplate CanvasTexture for the 3D globe base.
 * Safely handles English, Tamil, Arabic RTL, and emoji without clipping.
 */
let cachedBaseTrim: THREE.CanvasTexture | null = null;

/**
 * Generates an heirloom gold & festive lattice trim band for the lower stepped base lip.
 */
export function createBaseTrimBandTexture(): THREE.CanvasTexture {
  if (cachedBaseTrim) {
    return cachedBaseTrim;
  }

  const w = 512;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d170b';
  ctx.fillRect(0, 0, w, h);

  // Top & bottom gold metallic piping lines
  ctx.fillStyle = '#e5be6e';
  ctx.fillRect(0, 2, w, 4);
  ctx.fillRect(0, h - 6, w, 4);

  // Repeating diamond/cross-stitch keepsake motif
  const step = 24;
  for (let x = 0; x < w; x += step) {
    const cx = x + step / 2;
    const cy = h / 2;

    ctx.fillStyle = '#b42b33';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 11);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f5dc99';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx + 4, cy);
    ctx.lineTo(cx, cy + 5);
    ctx.lineTo(cx - 4, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d4af60';
    ctx.fillRect(x + 1, cy - 2, 3, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  cachedBaseTrim = tex;
  return tex;
}

/**
 * Generates transparent-background curved serif typography printed directly
 * onto the turned pedestal belly itself (matching the heirloom reference look).
 * Safely handles English, Tamil, Arabic RTL, and emoji without clipping.
 */
export function createPlaqueCanvasTexture(
  to: string | undefined,
  from: string | undefined,
  greeting: string,
  baseStyle: BaseStyle,
  customBaseText?: string,
): THREE.CanvasTexture {
  const w = 1280;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Determine inscription text (explicit baseText takes priority)
  const cleanBase = customBaseText?.trim();
  const cleanTo = to?.trim();
  const cleanFrom = from?.trim();
  let primaryLine: string;
  let secondaryLine: string;

  if (cleanBase) {
    primaryLine = cleanBase;
    secondaryLine = cleanTo && cleanFrom ? `For ${cleanTo} · From ${cleanFrom}` : '';
  } else if (cleanTo && cleanFrom) {
    primaryLine = `For ${cleanTo}`;
    secondaryLine = `From ${cleanFrom}`;
  } else if (cleanTo) {
    primaryLine = `For ${cleanTo}`;
    secondaryLine = greeting.trim() || 'Winter 2026';
  } else if (cleanFrom) {
    primaryLine = greeting.trim() || 'Happy Holidays';
    secondaryLine = `With love, ${cleanFrom}`;
  } else {
    primaryLine = greeting.trim() || 'Merry Christmas';
    secondaryLine = '';
  }

  const fontStack =
    '"Cormorant Garamond", "Georgia", "Noto Sans Tamil", "Noto Sans Arabic", "Plus Jakarta Sans", serif';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // High-contrast printed metallic ink matched to pedestal material
  const isBrassBase = baseStyle === 'brass';
  const mainColor = isBrassBase ? '#231305' : '#fae09e';
  const shadowColor = isBrassBase ? 'rgba(255, 240, 198, 0.55)' : 'rgba(12, 6, 2, 0.72)';
  const subColor = isBrassBase ? '#3b230b' : '#f1d48a';

  // Auto-fit primary font size so full inscription renders cleanly without ellipsis
  const maxWidth = w - 120;
  let fittedSize = secondaryLine ? 76 : 98;
  let decoratedPrimary = primaryLine;
  const dir = detectTextDirection(primaryLine);

  while (fittedSize >= 50) {
    ctx.font = `700 ${fittedSize}px ${fontStack}`;
    const candidate = dir === 'rtl' ? primaryLine : `✦ ${primaryLine} ✦`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      decoratedPrimary = candidate;
      break;
    }
    fittedSize -= 6;
  }

  if (fittedSize < 50) {
    ctx.font = `700 50px ${fontStack}`;
    const wrapped = wrapUnicodeText(ctx, primaryLine, maxWidth - 80, 1);
    const baseText = wrapped.lines[0] ?? primaryLine;
    decoratedPrimary = dir === 'rtl' ? baseText : `✦ ${baseText} ✦`;
  }

  ctx.direction = dir;

  const yPrimary = secondaryLine ? 88 : 128;
  ctx.fillStyle = shadowColor;
  ctx.fillText(decoratedPrimary, w / 2, yPrimary + 3);
  ctx.fillStyle = mainColor;
  ctx.fillText(decoratedPrimary, w / 2, yPrimary);

  if (secondaryLine) {
    let secSize = 48;
    while (secSize >= 32) {
      ctx.font = `600 ${secSize}px ${fontStack}`;
      if (ctx.measureText(secondaryLine).width <= w - 140) break;
      secSize -= 4;
    }
    const wrappedSec = wrapUnicodeText(ctx, secondaryLine, w - 140, 1);
    const sText = wrappedSec.lines[0] ?? secondaryLine;
    ctx.direction = detectTextDirection(sText);

    ctx.fillStyle = shadowColor;
    ctx.fillText(sText, w / 2, 174);
    ctx.fillStyle = subColor;
    ctx.fillText(sText, w / 2, 172);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
