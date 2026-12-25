export const CONFIG_VERSION = 1 as const;

export const SCENE_IDS = ['cottage', 'village', 'forest', 'cabin'] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export const BASE_STYLES = ['wood', 'brass', 'blue'] as const;
export type BaseStyle = (typeof BASE_STYLES)[number];

export const PALETTE_IDS = ['warm', 'classic', 'icy', 'rose', 'aurora'] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];

export const SNOW_DENSITIES = ['light', 'medium', 'heavy'] as const;
export type SnowDensity = (typeof SNOW_DENSITIES)[number];

export const SNOW_STYLES = ['classic', 'stardust', 'crystal', 'flurry'] as const;
export type SnowStyle = (typeof SNOW_STYLES)[number];

export const SONG_IDS = ['jingle-bells', 'silent-night', 'wish-christmas'] as const;
export type SongId = (typeof SONG_IDS)[number];

export const ORNAMENT_KINDS = ['tree', 'star', 'gift', 'snowman', 'lamp'] as const;
export type OrnamentKind = (typeof ORNAMENT_KINDS)[number];

export const ORNAMENT_SLOTS = [0, 1, 2, 3, 4, 5] as const;
export type OrnamentSlot = (typeof ORNAMENT_SLOTS)[number];

export interface OrnamentPlacement {
  slot: OrnamentSlot;
  kind: OrnamentKind;
}

export interface GlobeConfig {
  v: 1;
  scene: SceneId;
  base: BaseStyle;
  palette: PaletteId;
  snow: SnowDensity;
  snowStyle?: SnowStyle;
  ornaments: OrnamentPlacement[];
  seed: number;
  greeting: string;
  baseText?: string;
  to?: string;
  from?: string;
}

export const GREETING_PRESETS = [
  'Merry Christmas',
  'Happy Holidays',
  'Happy 2027',
] as const;

export const MAX_GREETING_GRAPHEMES = 100;
export const MAX_GREETING_BYTES = 400;
export const MAX_BASE_TEXT_GRAPHEMES = 36;
export const MAX_BASE_TEXT_BYTES = 144;
export const MAX_ALIAS_GRAPHEMES = 24;
export const MAX_ALIAS_BYTES = 96;

export const ALLOWED_CONFIG_KEYS = new Set([
  'v',
  'scene',
  'base',
  'palette',
  'snow',
  'snowStyle',
  'ornaments',
  'seed',
  'greeting',
  'baseText',
  'to',
  'from',
]);

export const DEFAULT_GLOBE_CONFIG: GlobeConfig = {
  v: 1,
  scene: 'cottage',
  base: 'wood',
  palette: 'warm',
  snow: 'medium',
  snowStyle: 'classic',
  ornaments: [
    { slot: 0, kind: 'tree' },
    { slot: 2, kind: 'lamp' },
    { slot: 4, kind: 'snowman' },
    { slot: 5, kind: 'gift' },
  ],
  seed: 20261225,
  greeting: 'Merry Christmas',
};

const encoder = new TextEncoder();

let graphemeSegmenter: Intl.Segmenter | null = null;
function getSegmenter(): Intl.Segmenter | null {
  if (graphemeSegmenter) return graphemeSegmenter;
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    graphemeSegmenter = new Intl.Segmenter(undefined, {
      granularity: 'grapheme',
    });
  }
  return graphemeSegmenter;
}

export function splitGraphemes(input: string): string[] {
  const normalized = input.normalize('NFC');
  const seg = getSegmenter();
  if (!seg) {
    return Array.from(normalized);
  }
  return Array.from(seg.segment(normalized), (part) => part.segment);
}

export function countGraphemes(input: string): number {
  return splitGraphemes(input).length;
}

export function utf8ByteLength(input: string): number {
  return encoder.encode(input.normalize('NFC')).length;
}

/**
 * Strips ASCII control chars (except \n) and normalizes Unicode to NFC,
 * then enforces grapheme and UTF-8 byte caps without splitting a grapheme cluster.
 */
export function sanitizeUserText(
  raw: string,
  maxGraphemes: number,
  maxBytes: number,
  allowNewlines = true,
): { text: string; truncated: boolean } {
  let cleaned = raw.normalize('NFC').replace(/\r\n?/g, '\n');
  // Strip C0/C1 control characters except optional newline
  cleaned = Array.from(cleaned)
    .filter((ch) => {
      const cp = ch.codePointAt(0) ?? 0;
      if (cp === 0x0a) return allowNewlines;
      if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) return false;
      return true;
    })
    .join('');

  if (!allowNewlines) {
    cleaned = cleaned.replace(/\s+/g, ' ').trim();
  } else {
    cleaned = cleaned.trim();
  }

  const graphemes = splitGraphemes(cleaned);
  let out = '';
  let byteCount = 0;
  let graphemeCount = 0;
  let truncated = false;

  for (const g of graphemes) {
    if (graphemeCount >= maxGraphemes) {
      truncated = true;
      break;
    }
    const gBytes = encoder.encode(g).length;
    if (byteCount + gBytes > maxBytes) {
      truncated = true;
      break;
    }
    out += g;
    byteCount += gBytes;
    graphemeCount += 1;
  }

  return { text: out, truncated };
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(value: unknown, fallback = DEFAULT_GLOBE_CONFIG.seed): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback >>> 0;
  return Math.floor(Math.abs(value)) >>> 0;
}

function isOneOf<T extends readonly string[]>(
  val: unknown,
  list: T,
): val is T[number] {
  return typeof val === 'string' && (list as readonly string[]).includes(val);
}

export interface ValidationResult {
  ok: boolean;
  config: GlobeConfig;
  warnings: string[];
  error?: string;
}

export function validateGlobeConfig(raw: unknown): ValidationResult {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      config: cloneConfig(DEFAULT_GLOBE_CONFIG),
      warnings: [],
      error: 'Link configuration is not a valid object.',
    };
  }

  const record = raw as Record<string, unknown>;
  if (record.v !== CONFIG_VERSION) {
    return {
      ok: false,
      config: cloneConfig(DEFAULT_GLOBE_CONFIG),
      warnings: [],
      error: 'Unsupported globe link version.',
    };
  }

  const warnings: string[] = [];

  for (const key of Object.keys(record)) {
    if (!ALLOWED_CONFIG_KEYS.has(key)) {
      warnings.push(`Ignored unsupported field "${key}".`);
    }
  }

  const scene = isOneOf(record.scene, SCENE_IDS)
    ? record.scene
    : (warnings.push('Unknown scene replaced with default.'), DEFAULT_GLOBE_CONFIG.scene);

  const base = isOneOf(record.base, BASE_STYLES)
    ? record.base
    : (warnings.push('Unknown base replaced with default.'), DEFAULT_GLOBE_CONFIG.base);

  const palette = isOneOf(record.palette, PALETTE_IDS)
    ? record.palette
    : (warnings.push('Unknown palette replaced with default.'), DEFAULT_GLOBE_CONFIG.palette);

  const snow = isOneOf(record.snow, SNOW_DENSITIES)
    ? record.snow
    : (warnings.push('Unknown snow density replaced with default.'), DEFAULT_GLOBE_CONFIG.snow);

  let snowStyle: SnowStyle = 'classic';
  if (record.snowStyle !== undefined) {
    if (isOneOf(record.snowStyle, SNOW_STYLES)) {
      snowStyle = record.snowStyle;
    } else {
      warnings.push('Unknown snow style replaced with default.');
    }
  }

  const seed =
    typeof record.seed === 'number' && Number.isInteger(record.seed) && record.seed >= 0
      ? normalizeSeed(record.seed)
      : (warnings.push('Invalid seed normalized.'), DEFAULT_GLOBE_CONFIG.seed);

  // Deduplicate & allowlist ornaments
  const seenSlots = new Set<number>();
  const ornaments: OrnamentPlacement[] = [];
  if (Array.isArray(record.ornaments)) {
    for (const item of record.ornaments) {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        warnings.push('Ignored malformed ornament entry.');
        continue;
      }
      const o = item as Record<string, unknown>;
      const slot = o.slot;
      const kind = o.kind;
      if (
        typeof slot === 'number' &&
        Number.isInteger(slot) &&
        slot >= 0 &&
        slot <= 5 &&
        !seenSlots.has(slot) &&
        isOneOf(kind, ORNAMENT_KINDS)
      ) {
        seenSlots.add(slot);
        ornaments.push({ slot: slot as OrnamentSlot, kind });
      } else {
        warnings.push('Normalized invalid or duplicate ornament slot.');
      }
    }
  } else if (record.ornaments !== undefined) {
    warnings.push('Ignored malformed ornaments list.');
  }
  ornaments.sort((a, b) => a.slot - b.slot);

  let greeting = '';
  if (typeof record.greeting === 'string') {
    const res = sanitizeUserText(
      record.greeting,
      MAX_GREETING_GRAPHEMES,
      MAX_GREETING_BYTES,
      true,
    );
    greeting = res.text;
    if (res.truncated) {
      warnings.push('Greeting exceeded length limit and was shortened.');
    }
  } else if (record.greeting !== undefined) {
    warnings.push('Ignored invalid greeting.');
  }

  let baseText: string | undefined;
  if (typeof record.baseText === 'string') {
    const res = sanitizeUserText(
      record.baseText,
      MAX_BASE_TEXT_GRAPHEMES,
      MAX_BASE_TEXT_BYTES,
      false,
    );
    if (res.text.length > 0) baseText = res.text;
    if (res.truncated) warnings.push('Base text was shortened.');
  }

  let to: string | undefined;
  if (typeof record.to === 'string') {
    const res = sanitizeUserText(record.to, MAX_ALIAS_GRAPHEMES, MAX_ALIAS_BYTES, false);
    if (res.text.length > 0) to = res.text;
    if (res.truncated) warnings.push('Recipient label was shortened.');
  }

  let from: string | undefined;
  if (typeof record.from === 'string') {
    const res = sanitizeUserText(record.from, MAX_ALIAS_GRAPHEMES, MAX_ALIAS_BYTES, false);
    if (res.text.length > 0) from = res.text;
    if (res.truncated) warnings.push('Sender label was shortened.');
  }

  const config: GlobeConfig = {
    v: 1,
    scene,
    base,
    palette,
    snow,
    snowStyle,
    ornaments,
    seed,
    greeting,
    ...(baseText ? { baseText } : {}),
    ...(to ? { to } : {}),
    ...(from ? { from } : {}),
  };

  return { ok: true, config, warnings };
}

export function cloneConfig(config: GlobeConfig): GlobeConfig {
  return {
    v: 1,
    scene: config.scene,
    base: config.base,
    palette: config.palette,
    snow: config.snow,
    snowStyle: config.snowStyle ?? 'classic',
    ornaments: config.ornaments.map((o) => ({ ...o })),
    seed: config.seed >>> 0,
    greeting: config.greeting,
    ...(config.baseText ? { baseText: config.baseText } : {}),
    ...(config.to ? { to: config.to } : {}),
    ...(config.from ? { from: config.from } : {}),
  };
}

export function stripPersonalFields(config: GlobeConfig): GlobeConfig {
  return {
    v: 1,
    scene: config.scene,
    base: config.base,
    palette: config.palette,
    snow: config.snow,
    snowStyle: config.snowStyle ?? 'classic',
    ornaments: config.ornaments.map((o) => ({ ...o })),
    seed: config.seed >>> 0,
    greeting: DEFAULT_GLOBE_CONFIG.greeting,
  };
}

export function hasCustomText(config: GlobeConfig): boolean {
  const g = config.greeting.trim();
  const isPreset = (GREETING_PRESETS as readonly string[]).includes(g);
  return Boolean(
    (g.length > 0 && !isPreset) ||
      config.baseText?.trim() ||
      config.to?.trim() ||
      config.from?.trim(),
  );
}

export function isConfigEdited(config: GlobeConfig): boolean {
  return JSON.stringify(config) !== JSON.stringify(DEFAULT_GLOBE_CONFIG);
}

export function createDeterministicConfig(seed: number): GlobeConfig {
  const rng = mulberry32(seed);
  const scene = SCENE_IDS[Math.floor(rng() * SCENE_IDS.length)];
  const base = BASE_STYLES[Math.floor(rng() * BASE_STYLES.length)];
  const palette = PALETTE_IDS[Math.floor(rng() * PALETTE_IDS.length)];
  const snow = SNOW_DENSITIES[Math.floor(rng() * SNOW_DENSITIES.length)];
  const snowStyle = SNOW_STYLES[Math.floor(rng() * SNOW_STYLES.length)];

  const count = 2 + Math.floor(rng() * 4); // 2..5 ornaments
  const availableSlots = [...ORNAMENT_SLOTS];
  const ornaments: OrnamentPlacement[] = [];
  for (let i = 0; i < count && availableSlots.length > 0; i += 1) {
    const idx = Math.floor(rng() * availableSlots.length);
    const slot = availableSlots.splice(idx, 1)[0];
    const kind = ORNAMENT_KINDS[Math.floor(rng() * ORNAMENT_KINDS.length)];
    ornaments.push({ slot, kind });
  }
  ornaments.sort((a, b) => a.slot - b.slot);

  return {
    v: 1,
    scene,
    base,
    palette,
    snow,
    snowStyle,
    ornaments,
    seed: normalizeSeed(seed),
    greeting: DEFAULT_GLOBE_CONFIG.greeting,
  };
}
