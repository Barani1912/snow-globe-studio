import {
  DEFAULT_GLOBE_CONFIG,
  cloneConfig,
  validateGlobeConfig,
  type GlobeConfig,
} from '../../shared/schema';

export const HASH_PREFIX = '#g=';
export const MAX_DECODED_JSON_BYTES = 1024;
export const MAX_ENCODED_PAYLOAD_CHARS = 1440;
export const MAX_TOTAL_URL_BYTES = 2048;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(input)) {
    throw new Error('Malformed base64url characters');
  }
  const paddedLength = input.length + ((4 - (input.length % 4)) % 4);
  const base64 = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(paddedLength, '=');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface EncodeResult {
  ok: boolean;
  payload: string;
  hash: string;
  url: string;
  jsonBytes: number;
  urlBytes: number;
  error?: string;
}

export function encodeGlobeConfig(
  config: GlobeConfig,
  baseOrigin = 'https://snowglobe.local',
): EncodeResult {
  const { config: safeConfig } = validateGlobeConfig(config);
  const compact: Record<string, unknown> = {
    v: safeConfig.v,
    scene: safeConfig.scene,
    base: safeConfig.base,
    palette: safeConfig.palette,
    snow: safeConfig.snow,
    ornaments: safeConfig.ornaments,
    seed: safeConfig.seed,
    greeting: safeConfig.greeting,
  };
  if (safeConfig.snowStyle && safeConfig.snowStyle !== 'classic') {
    compact.snowStyle = safeConfig.snowStyle;
  }
  if (safeConfig.baseText) compact.baseText = safeConfig.baseText;
  if (safeConfig.to) compact.to = safeConfig.to;
  if (safeConfig.from) compact.from = safeConfig.from;

  const json = JSON.stringify(compact);
  const jsonBytes = textEncoder.encode(json);
  const payload = bytesToBase64Url(jsonBytes);
  const hash = `${HASH_PREFIX}${payload}`;
  const cleanBase = baseOrigin.split('#')[0];
  const url = `${cleanBase}${hash}`;
  const urlBytes = textEncoder.encode(url).length;

  if (jsonBytes.length > MAX_DECODED_JSON_BYTES) {
    return {
      ok: false,
      payload,
      hash,
      url,
      jsonBytes: jsonBytes.length,
      urlBytes,
      error: `Message data (${jsonBytes.length} B) exceeds the ${MAX_DECODED_JSON_BYTES} B link limit. Please shorten your greeting.`,
    };
  }

  if (urlBytes > MAX_TOTAL_URL_BYTES) {
    return {
      ok: false,
      payload,
      hash,
      url,
      jsonBytes: jsonBytes.length,
      urlBytes,
      error: `Share link (${urlBytes} B) exceeds the ${MAX_TOTAL_URL_BYTES} B limit. Please shorten your greeting or save as an image.`,
    };
  }

  return {
    ok: true,
    payload,
    hash,
    url,
    jsonBytes: jsonBytes.length,
    urlBytes,
  };
}

export interface DecodeResult {
  hasConfig: boolean;
  ok: boolean;
  config: GlobeConfig;
  warnings: string[];
  error?: string;
}

export function decodeGlobeConfig(rawHash: string): DecodeResult {
  if (!rawHash || rawHash === '#' || !rawHash.startsWith(HASH_PREFIX)) {
    return {
      hasConfig: false,
      ok: true,
      config: cloneConfig(DEFAULT_GLOBE_CONFIG),
      warnings: [],
    };
  }

  const payload = rawHash.slice(HASH_PREFIX.length).trim();
  if (payload.length === 0) {
    return {
      hasConfig: true,
      ok: false,
      config: cloneConfig(DEFAULT_GLOBE_CONFIG),
      warnings: [],
      error: 'The snow globe link was empty, so we opened the default globe instead.',
    };
  }

  if (payload.length > MAX_ENCODED_PAYLOAD_CHARS) {
    return {
      hasConfig: true,
      ok: false,
      config: cloneConfig(DEFAULT_GLOBE_CONFIG),
      warnings: [],
      error: 'This link payload is larger than supported, so we opened the default globe.',
    };
  }

  try {
    const bytes = base64UrlToBytes(payload);
    if (bytes.length > MAX_DECODED_JSON_BYTES) {
      return {
        hasConfig: true,
        ok: false,
        config: cloneConfig(DEFAULT_GLOBE_CONFIG),
        warnings: [],
        error: 'This globe link exceeded the safe size limit, so the default globe is shown.',
      };
    }

    const jsonString = textDecoder.decode(bytes);
    const parsed: unknown = JSON.parse(jsonString);
    const validated = validateGlobeConfig(parsed);
    if (!validated.ok) {
      return {
        hasConfig: true,
        ok: false,
        config: cloneConfig(DEFAULT_GLOBE_CONFIG),
        warnings: [],
        error: validated.error ?? 'This globe link version is not supported.',
      };
    }

    return {
      hasConfig: true,
      ok: true,
      config: validated.config,
      warnings: validated.warnings,
    };
  } catch {
    return {
      hasConfig: true,
      ok: false,
      config: cloneConfig(DEFAULT_GLOBE_CONFIG),
      warnings: [],
      error: 'This snow globe link appears incomplete or corrupted. Showing the default globe.',
    };
  }
}
