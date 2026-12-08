import { TEX } from '@/core/textures';
import type { GroundStyle, Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "frost"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
  /** Daylight snowfield: World 1 of The Frozen Signal. */
  frost: {
    sky: 0x9cc9ec,
    hillFar: 0xd5e6f5,
    hillNear: 0xa9c4de,
    cloud: 0xffffff,
    accent: 0x3a6ea5,
    ground: 'snow',
    snow: true,
  },
  /** Polar night with aurora: the approach to the signal tower. */
  aurora: {
    sky: 0x0c1430,
    hillFar: 0x1b2a52,
    hillNear: 0x24386a,
    cloud: 0x3b4f86,
    accent: 0x7ef2d0,
    ground: 'snow',
    snow: true,
    stars: true,
    aurora: true,
  },
  /** Inside the corrupted signal: circuit ground, falling data. */
  glitch: {
    sky: 0x0d0b1e,
    hillFar: 0x1d1640,
    hillNear: 0x2a1f57,
    cloud: 0x3ad8ff,
    accent: 0xff5fa2,
    ground: 'circuit',
    stars: true,
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}

/** Tile textures for a theme's ground style. */
export function groundTextures(theme: Theme): { top: string; fill: string; oneway: string } {
  const style: GroundStyle = theme.ground ?? 'grass';
  switch (style) {
    case 'snow':
      return { top: TEX.tileSnow, fill: TEX.tileFrost, oneway: TEX.tileOnewayIce };
    case 'circuit':
      return { top: TEX.tileCircuitTop, fill: TEX.tileCircuit, oneway: TEX.tileOnewayCircuit };
    default:
      return { top: TEX.tileGrass, fill: TEX.tileDirt, oneway: TEX.tileOneway };
  }
}
