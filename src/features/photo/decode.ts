export const MAX_PHOTO_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_DECODED_PIXELS = 16_000_000; // 16 MP
export const MAX_OUTPUT_EDGE_PX = 768;

export type SupportedPhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface DecodedPhoto {
  bitmap: ImageBitmap | null;
  imageEl: HTMLImageElement | null;
  width: number;
  height: number;
  mime: SupportedPhotoMime;
  objectUrl: string;
}

export function detectImageSignature(header: Uint8Array): SupportedPhotoMime | null {
  if (header.length < 12) return null;

  // JPEG: FF D8 FF
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export function releaseDecodedPhoto(photo: DecodedPhoto | null): void {
  if (!photo) return;
  if (photo.bitmap) {
    try {
      photo.bitmap.close();
    } catch {
      // Ignore already closed
    }
  }
  if (photo.objectUrl) {
    try {
      URL.revokeObjectURL(photo.objectUrl);
    } catch {
      // Ignore
    }
  }
}

/**
 * Inspects image dimensions from container headers (PNG IHDR, WebP VP8/VP8L/VP8X,
 * JPEG SOF markers) before heavy pixel decoding so oversized (>16MP) files are
 * rejected without allocating hundreds of MB of RGBA memory.
 */
export function parseImageDimensionsFromBytes(
  bytes: Uint8Array,
  mime: SupportedPhotoMime,
): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (mime === 'image/png') {
    // PNG IHDR starts at byte 8 (4 len, 4 'IHDR', 4 width, 4 height)
    if (bytes.length < 24) return null;
    const isIhdr =
      bytes[12] === 0x49 &&
      bytes[13] === 0x48 &&
      bytes[14] === 0x44 &&
      bytes[15] === 0x52;
    if (!isIhdr) return null;
    return {
      width: view.getUint32(16, false),
      height: view.getUint32(20, false),
    };
  }

  if (mime === 'image/webp') {
    if (bytes.length < 30) return null;
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === 'VP8X') {
      const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return { width: w, height: h };
    }
    if (chunk === 'VP8L' && bytes[20] === 0x2f) {
      const b0 = bytes[21];
      const b1 = bytes[22];
      const b2 = bytes[23];
      const b3 = bytes[24];
      const w = 1 + (((b1 & 0x3f) << 8) | b0);
      const h = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { width: w, height: h };
    }
    if (chunk === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      const w = view.getUint16(26, true) & 0x3fff;
      const h = view.getUint16(28, true) & 0x3fff;
      return { width: w, height: h };
    }
    return null;
  }

  if (mime === 'image/jpeg') {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = bytes[offset + 1];
      // Standalone markers without length
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (offset + 3 >= bytes.length) break;
      const segLen = view.getUint16(offset + 2, false);
      if (segLen < 2) break;
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 9 <= bytes.length) {
        const height = view.getUint16(offset + 5, false);
        const width = view.getUint16(offset + 7, false);
        return { width, height };
      }
      offset += 2 + segLen;
    }
  }

  return null;
}

export async function decodeLocalPhotoFile(file: File): Promise<DecodedPhoto> {
  if (file.size === 0) {
    throw new Error('Selected file is empty.');
  }
  if (file.size > MAX_PHOTO_FILE_BYTES) {
    throw new Error('Photo is larger than 8 MB. Please choose a smaller image.');
  }

  // Validate magic bytes rather than trusting filename extension alone
  const headerSlice = await file.slice(0, Math.min(file.size, 65536)).arrayBuffer();
  const headerBytes = new Uint8Array(headerSlice);
  const signature = detectImageSignature(headerBytes);
  if (!signature) {
    throw new Error(
      'Unsupported file format. Please choose a JPEG, PNG, or WebP photo (SVG, GIF, and HEIC are not supported).',
    );
  }

  const preDims = parseImageDimensionsFromBytes(headerBytes, signature);
  if (preDims) {
    const prePixels = preDims.width * preDims.height;
    if (prePixels > MAX_DECODED_PIXELS || preDims.width < 16 || preDims.height < 16) {
      throw new Error(
        prePixels > MAX_DECODED_PIXELS
          ? 'Image dimensions exceed 16 megapixels. Please resize and try again.'
          : 'Image is too small to frame.',
      );
    }
  }

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    const pixels = bitmap.width * bitmap.height;
    if (pixels > MAX_DECODED_PIXELS || bitmap.width < 16 || bitmap.height < 16) {
      bitmap.close();
      throw new Error(
        pixels > MAX_DECODED_PIXELS
          ? 'Image dimensions exceed 16 megapixels. Please resize and try again.'
          : 'Image is too small to frame.',
      );
    }
    return {
      bitmap,
      imageEl: null,
      width: bitmap.width,
      height: bitmap.height,
      mime: signature,
      objectUrl: '',
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const imageEl = await loadHtmlImage(objectUrl);
    const width = imageEl.naturalWidth;
    const height = imageEl.naturalHeight;
    const pixels = width * height;
    if (pixels > MAX_DECODED_PIXELS || width < 16 || height < 16) {
      throw new Error(
        pixels > MAX_DECODED_PIXELS
          ? 'Image dimensions exceed 16 megapixels.'
          : 'Image is too small to frame.',
      );
    }
    return {
      bitmap: null,
      imageEl,
      width,
      height,
      mime: signature,
      objectUrl,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    if (err instanceof Error) throw err;
    throw new Error('Could not decode that image file.', { cause: err });
  }
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = url;
  });
}
