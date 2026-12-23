import type {
  BaseStyle,
  OrnamentKind,
  PaletteId,
  SceneId,
  SnowDensity,
  SnowStyle,
  SongId,
} from './schema';

export interface PaletteSpec {
  id: PaletteId;
  label: string;
  description: string;
  backdropTop: string;
  backdropBottom: string;
  skyTop: string;
  skyBottom: string;
  snowTint: string;
  warmLight: string;
  windowGlow: string;
  accentColor: string;
  rimLight: string;
  causticTint: string;
  swatchColors: [string, string, string];
}

export const PALETTES: Record<PaletteId, PaletteSpec> = {
  warm: {
    id: 'warm',
    label: 'Candlelit Amber',
    description: 'Golden hearth glow against midnight velvet',
    backdropTop: '#070b15',
    backdropBottom: '#131a2c',
    skyTop: '#0b1428',
    skyBottom: '#1d2d4e',
    snowTint: '#f4f7ff',
    warmLight: '#ffaa4c',
    windowGlow: '#ffcf70',
    accentColor: '#e5a95e',
    rimLight: '#9cc8ff',
    causticTint: '#ffd394',
    swatchColors: ['#131a2c', '#ffaa4c', '#f4f7ff'],
  },
  classic: {
    id: 'classic',
    label: 'Holly & Evergreen',
    description: 'Festive crimson, forest pine, and warm gold',
    backdropTop: '#090b10',
    backdropBottom: '#18141a',
    skyTop: '#0c1816',
    skyBottom: '#19312a',
    snowTint: '#f8faf8',
    warmLight: '#ff9e44',
    windowGlow: '#ffd466',
    accentColor: '#d14348',
    rimLight: '#a9e2c4',
    causticTint: '#ffcf86',
    swatchColors: ['#19312a', '#d14348', '#ffd466'],
  },
  icy: {
    id: 'icy',
    label: 'Glacial Silver',
    description: 'Crisp winter frost, moonlight, and silver shimmer',
    backdropTop: '#060a14',
    backdropBottom: '#0e1b2f',
    skyTop: '#0c1d36',
    skyBottom: '#23466d',
    snowTint: '#eef7ff',
    warmLight: '#bde3ff',
    windowGlow: '#ffe9b8',
    accentColor: '#8ad4ff',
    rimLight: '#d8f1ff',
    causticTint: '#a6e1ff',
    swatchColors: ['#0e1b2f', '#8ad4ff', '#eef7ff'],
  },
  rose: {
    id: 'rose',
    label: 'Champagne Rose',
    description: 'Soft rose-gold twilight and frosted plum',
    backdropTop: '#0d0914',
    backdropBottom: '#1e1326',
    skyTop: '#1b1128',
    skyBottom: '#3e2347',
    snowTint: '#fff4f8',
    warmLight: '#ffb088',
    windowGlow: '#ffcf9c',
    accentColor: '#f29eb6',
    rimLight: '#ffd6e6',
    causticTint: '#ffc4d6',
    swatchColors: ['#1e1326', '#f29eb6', '#ffcf9c'],
  },
  aurora: {
    id: 'aurora',
    label: 'Northern Lights',
    description: 'Emerald and violet polar sky over bright snow',
    backdropTop: '#050b12',
    backdropBottom: '#0b1d26',
    skyTop: '#071b26',
    skyBottom: '#114149',
    snowTint: '#effcf9',
    warmLight: '#7cf2c8',
    windowGlow: '#ffe08a',
    accentColor: '#56e3b6',
    rimLight: '#a29bff',
    causticTint: '#8bf5d4',
    swatchColors: ['#0b1d26', '#56e3b6', '#a29bff'],
  },
};

export const SCENE_META: Record<
  SceneId,
  { label: string; subtitle: string; icon: string }
> = {
  cottage: {
    label: 'Alpine Cottage',
    subtitle: 'Stone cottage with warm hearth & smoking chimney',
    icon: 'house',
  },
  village: {
    label: 'Winter Village',
    subtitle: 'Chalets & clock steeple beside a frozen pond',
    icon: 'village',
  },
  forest: {
    label: 'Pine Forest',
    subtitle: 'Snow-laden firs, footbridge & trail lantern',
    icon: 'pine',
  },
  cabin: {
    label: 'Cozy Cabin',
    subtitle: 'A-frame timber retreat with stacked firewood',
    icon: 'cabin',
  },
};

export const BASE_META: Record<
  BaseStyle,
  { label: string; subtitle: string; swatch: string }
> = {
  wood: {
    label: 'Turned Walnut',
    subtitle: 'Hand-oiled dark wood with brass collar',
    swatch: '#59341d',
  },
  brass: {
    label: 'Brushed Brass',
    subtitle: 'Warm antique heirloom metalwork',
    swatch: '#b88f46',
  },
  blue: {
    label: 'Midnight Lacquer',
    subtitle: 'Deep cobalt enamel with gold trim',
    swatch: '#192a56',
  },
};

export const SNOW_META: Record<SnowDensity, { label: string; flakeMultiplier: number }> = {
  light: { label: 'Gentle', flakeMultiplier: 0.5 },
  medium: { label: 'Classic', flakeMultiplier: 0.78 },
  heavy: { label: 'Blizzard', flakeMultiplier: 1.0 },
};

export const SNOW_STYLE_META: Record<SnowStyle, { label: string; code: number }> = {
  classic: { label: 'Crisp Flakes', code: 0 },
  stardust: { label: 'Golden Dust', code: 1 },
  crystal: { label: 'Ice Crystals', code: 2 },
  flurry: { label: 'Soft Flurries', code: 3 },
};

export const SONG_META: Record<SongId, { label: string; subtitle: string }> = {
  'jingle-bells': {
    label: 'Jingle Bells',
    subtitle: 'Warm acoustic calm',
  },
  'silent-night': {
    label: 'Silent Night',
    subtitle: 'Celesta music box',
  },
  'wish-christmas': {
    label: 'Merry Waltz',
    subtitle: 'Festive chime box',
  },
};

export const ORNAMENT_META: Record<
  OrnamentKind,
  { label: string; shortLabel: string }
> = {
  tree: { label: 'Frosted Pine', shortLabel: 'Tree' },
  star: { label: 'Golden Star', shortLabel: 'Star' },
  gift: { label: 'Wrapped Gift', shortLabel: 'Gift' },
  snowman: { label: 'Snowman', shortLabel: 'Snowman' },
  lamp: { label: 'Street Lamp', shortLabel: 'Lamp' },
};
