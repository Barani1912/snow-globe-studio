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
export function createPlaqueCanvasTexture(
  to: string | undefined,
  from: string | undefined,
  greeting: string,
  baseStyle: BaseStyle,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Metallic brass / silver gradient plate
  const isBlueBase = baseStyle === 'blue';
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (isBlueBase) {
    grad.addColorStop(0, '#d7c391');
    grad.addColorStop(0.5, '#fae9bb');
    grad.addColorStop(1, '#c6ab70');
  } else {
    grad.addColorStop(0, '#caa156');
    grad.addColorStop(0.48, '#f8e2a6');
    grad.addColorStop(1, '#b68c42');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed metal sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }

  // Engraved recessed double border
  ctx.strokeStyle = 'rgba(58, 38, 14, 0.68)';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  ctx.strokeStyle = 'rgba(255, 245, 215, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // Corner rivets
  const rivets: [number, number][] = [
    [40, 40],
    [w - 40, 40],
    [40, h - 40],
    [w - 40, h - 40],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#7c5c26';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rx - 2, ry - 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#fff0c4';
    ctx.fill();
  }

  // Determine inscription text
  const cleanTo = to?.trim();
  const cleanFrom = from?.trim();
  let primaryLine: string;
  let secondaryLine: string;

  if (cleanTo && cleanFrom) {
    primaryLine = `For ${cleanTo}`;
    secondaryLine = `From ${cleanFrom}`;
  } else if (cleanTo) {
    primaryLine = `For ${cleanTo}`;
    secondaryLine = greeting.trim() || 'Winter 2026';
  } else if (cleanFrom) {
    primaryLine = greeting.trim() || 'Season’s Greetings';
    secondaryLine = `With love, ${cleanFrom}`;
  } else {
    primaryLine = greeting.trim() || 'Season’s Greetings';
    secondaryLine = 'Winter 2026';
  }

  const fontStack =
    '"Cormorant Garamond", "Georgia", "Noto Sans Tamil", "Noto Sans Arabic", "Plus Jakarta Sans", serif';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Primary engraved text
  ctx.font = `700 50px ${fontStack}`;
  const wrappedPrimary = wrapUnicodeText(ctx, primaryLine, w - 160, 1);
  const pText = wrappedPrimary.lines[0] ?? primaryLine;
  ctx.direction = detectTextDirection(pText);

  // Etched highlight + crisp dark bronze ink
  ctx.fillStyle = 'rgba(255, 249, 232, 0.72)';
  ctx.fillText(pText, w / 2, secondaryLine ? 96 : 128);
  ctx.fillStyle = '#1d1004';
  ctx.fillText(pText, w / 2, secondaryLine ? 94 : 126);

  if (secondaryLine) {
    ctx.font = `600 34px ${fontStack}`;
    const wrappedSec = wrapUnicodeText(ctx, secondaryLine, w - 170, 1);
    const sText = wrappedSec.lines[0] ?? secondaryLine;
    ctx.direction = detectTextDirection(sText);

    ctx.fillStyle = 'rgba(255, 249, 232, 0.62)';
    ctx.fillText(sText, w / 2, 158);
    ctx.fillStyle = '#2d1a07';
    ctx.fillText(sText, w / 2, 156);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
