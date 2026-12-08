import { rectsOverlap, type Rect } from './math';

/**
 * The phase-collision decision for a Bit Flip, kept pure for tests:
 * a flip is refused when the hero overlaps any block that would turn solid.
 * A 2 px inset means standing on or beside a block is fine.
 */
export function flipBlocked(hero: Rect, nextSolid: readonly Rect[]): boolean {
  return nextSolid.some((block) => rectsOverlap(hero, block, 2));
}

/** Which enemies a flip crushes: those overlapping a block that turns solid. */
export function crushedBy(enemy: Rect, nextSolid: readonly Rect[]): boolean {
  return nextSolid.some((block) => rectsOverlap(enemy, block, 3));
}
