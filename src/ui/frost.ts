import Phaser from 'phaser';

/**
 * Decodify's "Frosted Glass Winter" UI kit.
 *
 * Calm, rounded, semi-transparent ice panels over the winter scenes, with
 * the two bit colours (cyan 0, pink 1) used only as accents. Every widget is
 * static: no pulsing, blinking or rotating.
 */
export const UI = {
  glass: 0x15233b,
  glassAlpha: 0.78,
  sheen: 0xffffff,
  edge: 0xd6ecff,
  text: 0xf4f8ff,
  textCss: '#f4f8ff',
  subCss: '#a9bdd6',
  dimCss: '#6b7f99',
  cyan: 0x3ad8ff,
  cyanCss: '#3ad8ff',
  pink: 0xff5fa2,
  pinkCss: '#ff5fa2',
  gold: 0xffd166,
  goldCss: '#ffd166',
  mint: 0x7ef2d0,
  mintCss: '#7ef2d0',
  ice: 0xbfe3ff,
} as const;

export interface PanelOptions {
  radius?: number;
  /** Accent colour for a thin top stripe and a brighter edge. */
  accent?: number;
  alpha?: number;
  /** Highlight the panel (selected / hovered). */
  active?: boolean;
}

/** Draw a frosted-glass panel into a new Graphics object (local 0,0 = top-left). */
export function frostPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  options: PanelOptions = {},
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  drawFrost(g, w, h, options);
  return g;
}

/** Redraw a frosted panel into an existing Graphics (for hover states). */
export function drawFrost(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  options: PanelOptions = {},
): void {
  const r = Math.min(options.radius ?? 14, h / 2, w / 2);
  g.clear();
  // soft drop shadow
  g.fillStyle(0x000000, 0.22).fillRoundedRect(3, 5, w, h, r);
  // glass body
  g.fillStyle(UI.glass, options.alpha ?? UI.glassAlpha).fillRoundedRect(0, 0, w, h, r);
  // frosty sheen: a soft top band that fades out in small steps (no hard line)
  const band = Math.min(h * 0.45, 22);
  const steps = 4;
  const sheen = options.active ? 0.09 : 0.06;
  for (let k = steps; k >= 1; k--) {
    const bh = (band * k) / steps;
    g.fillStyle(UI.sheen, sheen / steps).fillRoundedRect(2, 2, w - 4, bh, {
      tl: Math.max(0, r - 2),
      tr: Math.max(0, r - 2),
      bl: Math.min(4, bh / 2),
      br: Math.min(4, bh / 2),
    });
  }
  // edge
  g.lineStyle(options.active ? 2 : 1, options.accent ?? UI.edge, options.active ? 0.95 : 0.35);
  g.strokeRoundedRect(0, 0, w, h, r);
  // accent stripe
  if (options.accent !== undefined) {
    g.fillStyle(options.accent, 0.9).fillRoundedRect(r, 0, Math.max(0, w - r * 2), 3, 1.5);
  }
}

/** A small rounded pill with text, e.g. HUD chips. Returns the container. */
export function pill(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  options: PanelOptions = {},
): Phaser.GameObjects.Graphics {
  return frostPanel(scene, x, y, w, h, { radius: h / 2, ...options });
}

/**
 * A six-sided ice crystal (flat top). Phaser's Polygon centres its bounding
 * box on (x, y) only when the points start at 0,0, so the points are shifted
 * into positive space.
 */
export function crystalPoints(radius: number): Phaser.Math.Vector2[] {
  const points: Phaser.Math.Vector2[] = [];
  const halfH = radius * Math.sin(Math.PI / 3);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    points.push(
      new Phaser.Math.Vector2(radius + Math.cos(a) * radius, halfH + Math.sin(a) * radius),
    );
  }
  return points;
}
