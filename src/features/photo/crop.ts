import { MAX_OUTPUT_EDGE_PX, type DecodedPhoto } from './decode';

export interface PhotoCropState {
  zoom: number; // 1.0 .. 2.5
  panX: number; // -1 .. 1
  panY: number; // -1 .. 1
}

export const DEFAULT_PHOTO_CROP: PhotoCropState = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

/**
 * Renders the decoded photo onto a fresh, EXIF-free 768px square/portrait canvas
 * ready to bind as a Three.js texture inside the miniature framed keepsake.
 */
export function renderCroppedPhotoCanvas(
  photo: DecodedPhoto,
  crop: PhotoCropState,
  targetCanvas?: HTMLCanvasElement,
): HTMLCanvasElement {
  const size = MAX_OUTPUT_EDGE_PX;
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const source: CanvasImageSource | null = photo.bitmap ?? photo.imageEl;
  if (!source) return canvas;

  const zoom = Math.max(1, Math.min(2.5, crop.zoom));
  const panX = Math.max(-1, Math.min(1, crop.panX));
  const panY = Math.max(-1, Math.min(1, crop.panY));

  const srcW = photo.width;
  const srcH = photo.height;
  const minEdge = Math.min(srcW, srcH);
  const cropSide = minEdge / zoom;

  const maxOffsetX = Math.max(0, (srcW - cropSide) / 2);
  const maxOffsetY = Math.max(0, (srcH - cropSide) / 2);

  const sx = (srcW - cropSide) / 2 - panX * maxOffsetX;
  const sy = (srcH - cropSide) / 2 - panY * maxOffsetY;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#181820';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(source, sx, sy, cropSide, cropSide, 0, 0, size, size);

  return canvas;
}
