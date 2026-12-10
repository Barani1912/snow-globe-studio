import type { GlobeConfig } from '../../shared/schema';
import { PALETTES } from '../../shared/palettes';
import { detectTextDirection, wrapUnicodeText } from './textLayout';

export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1350;

async function waitForFontsWithTimeout(timeoutMs = 900): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // Fallback cleanly to system fonts
  }
}

export interface ExportPngOptions {
  webglCanvas: HTMLCanvasElement;
  config: GlobeConfig;
}

/**
 * Composites the live 3D WebGL snow globe render onto a 1080x1350 studio velvet
 * portrait keepsake card with wrapped Unicode/Tamil/RTL greeting typography.
 */
export async function renderKeepsakePngBlob({
  webglCanvas,
  config,
}: ExportPngOptions): Promise<Blob> {
  await waitForFontsWithTimeout();

  const palette = PALETTES[config.palette];
  const out = document.createElement('canvas');
  out.width = EXPORT_WIDTH;
  out.height = EXPORT_HEIGHT;

  const ctx = out.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D export canvas.');
  }

  // 1. Dark velvet studio backdrop matching selected palette
  const bgGrad = ctx.createRadialGradient(
    EXPORT_WIDTH * 0.5,
    EXPORT_HEIGHT * 0.36,
    80,
    EXPORT_WIDTH * 0.5,
    EXPORT_HEIGHT * 0.45,
    EXPORT_WIDTH * 0.88,
  );
  bgGrad.addColorStop(0, palette.skyBottom);
  bgGrad.addColorStop(0.55, palette.backdropBottom);
  bgGrad.addColorStop(1, palette.backdropTop);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);

  // Subtle ambient warm halo behind the globe
  const halo = ctx.createRadialGradient(
    EXPORT_WIDTH * 0.5,
    490,
    40,
    EXPORT_WIDTH * 0.5,
    490,
    470,
  );
  halo.addColorStop(0, `${palette.accentColor}2e`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, EXPORT_WIDTH, 980);

  // 2. Delicate gold heirloom border frame
  ctx.strokeStyle = 'rgba(232, 198, 132, 0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, EXPORT_WIDTH - 72, EXPORT_HEIGHT - 72);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.strokeRect(48, 48, EXPORT_WIDTH - 96, EXPORT_HEIGHT - 96);

  // 3. Draw the 3D WebGL snow globe centered in the upper 900x900 square
  const srcW = webglCanvas.width;
  const srcH = webglCanvas.height;
  if (srcW === 0 || srcH === 0) {
    throw new Error('3D canvas is not ready yet. Please try again.');
  }

  const targetBoxSize = 900;
  const targetX = (EXPORT_WIDTH - targetBoxSize) / 2;
  const targetY = 64;

  // Crop centered square from WebGL canvas so both landscape desktop and portrait mobile
  // frame the crystal globe at full size inside the 900x900 keepsake showcase.
  const srcSize = Math.min(srcW, srcH);
  const srcX = Math.max(0, (srcW - srcSize) / 2);
  const srcY = Math.max(0, (srcH - srcSize) * 0.48);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(targetX, targetY, targetBoxSize, targetBoxSize, 32);
  ctx.clip();

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    webglCanvas,
    srcX,
    srcY,
    srcSize,
    srcSize,
    targetX,
    targetY,
    targetBoxSize,
    targetBoxSize,
  );

  // Soft edge feather blending WebGL backdrop into keepsake velvet card
  const edgeFade = ctx.createRadialGradient(
    EXPORT_WIDTH / 2,
    targetY + targetBoxSize / 2,
    targetBoxSize * 0.34,
    EXPORT_WIDTH / 2,
    targetY + targetBoxSize / 2,
    targetBoxSize * 0.56,
  );
  edgeFade.addColorStop(0, 'rgba(0,0,0,0)');
  edgeFade.addColorStop(1, palette.backdropTop);
  ctx.fillStyle = edgeFade;
  ctx.fillRect(targetX, targetY, targetBoxSize, targetBoxSize);
  ctx.restore();

  // 4. Greeting & To/From Unicode Typography in lower keepsake margin
  const fontStack =
    '"Cormorant Garamond", "Georgia", "Noto Sans Tamil", "Noto Sans Arabic", "Plus Jakarta Sans", serif';
  const festiveStack =
    '"Mountains of Christmas", "Cormorant Garamond", "Noto Sans Tamil", "Noto Sans Arabic", serif';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const greetingText = config.greeting.trim();
  let textCursorY = 1030;

  if (config.to?.trim()) {
    const toStr = `To ${config.to.trim()}`;
    ctx.font = `500 32px ${fontStack}`;
    ctx.direction = detectTextDirection(toStr);
    ctx.fillStyle = palette.accentColor;
    ctx.fillText(toStr, EXPORT_WIDTH / 2, textCursorY);
    textCursorY += 56;
  }

  if (greetingText) {
    ctx.font = `700 50px ${festiveStack}`;
    const wrapped = wrapUnicodeText(ctx, greetingText, EXPORT_WIDTH - 190, 3);
    ctx.direction = wrapped.direction;
    ctx.fillStyle = '#f8f5ef';

    const lineHeight = 64;
    for (const line of wrapped.lines) {
      ctx.fillText(line, EXPORT_WIDTH / 2, textCursorY);
      textCursorY += lineHeight;
    }
  }

  if (config.from?.trim()) {
    const fromStr = `From ${config.from.trim()}`;
    ctx.font = `italic 500 30px ${fontStack}`;
    ctx.direction = detectTextDirection(fromStr);
    ctx.fillStyle = 'rgba(248, 245, 239, 0.78)';
    ctx.fillText(fromStr, EXPORT_WIDTH / 2, Math.min(1235, textCursorY + 14));
  }

  // Subtle decorative divider & keepsake mark
  ctx.strokeStyle = 'rgba(232, 198, 132, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(EXPORT_WIDTH / 2 - 90, 1266);
  ctx.lineTo(EXPORT_WIDTH / 2 + 90, 1266);
  ctx.stroke();

  ctx.font = `500 20px "Segoe UI", system-ui, sans-serif`;
  ctx.direction = 'ltr';
  ctx.fillStyle = 'rgba(248, 245, 239, 0.45)';
  ctx.fillText('WINTER SNOW GLOBE KEEPSAKE', EXPORT_WIDTH / 2, 1300);

  return new Promise<Blob>((resolve, reject) => {
    out.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not generate PNG image blob.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1.0,
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Delay object URL revocation to ensure browser download starts cleanly
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}
