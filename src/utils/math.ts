/** Small maths helpers used by movement code. */

/** Move `value` toward `target` by at most `maxDelta`. */
export function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  if (value > target) return Math.max(value - maxDelta, target);
  return target;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function signOrZero(value: number): number {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}

/** Centre of a tile, in pixels. */
export function tileCenter(tile: number, tileSize: number): number {
  return tile * tileSize + tileSize / 2;
}

/** Axis-aligned rectangle in pixels (left/top/right/bottom). */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Do two rectangles overlap by more than `inset` pixels on both axes?
 * Touching edges (and grazes smaller than the inset) do not count, so a hero
 * standing *on* a block is not "inside" it.
 */
export function rectsOverlap(a: Rect, b: Rect, inset = 0): boolean {
  return (
    a.left + inset < b.right &&
    a.right - inset > b.left &&
    a.top + inset < b.bottom &&
    a.bottom - inset > b.top
  );
}

/** Deterministic pseudo-random generator, so generated art is stable. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}
