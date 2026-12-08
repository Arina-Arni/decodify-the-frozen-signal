/**
 * Zone ranks, S to D. Three categories, 0-2 points each:
 *
 *   time    ≤ par → 2   ≤ 1.5 × par → 1   slower → 0
 *   deaths  0 → 2       1-2 → 1           3+ → 0
 *   shards  all → 2     at least half → 1 fewer → 0   (zones without shards count as all)
 *
 *   6 → S   5 → A   3-4 → B   1-2 → C   0 → D
 */

export type Rank = 'S' | 'A' | 'B' | 'C' | 'D';

export interface RankInput {
  timeMs: number;
  /** Par time, ms. */
  parMs: number;
  deaths: number;
  shardsFound: number;
  shardsTotal: number;
}

/** Default par when a level does not set one, seconds. */
export const DEFAULT_PAR_S = 60;

export function rankPoints(input: RankInput): { time: number; deaths: number; shards: number } {
  const par = Math.max(1, input.parMs);
  const time = input.timeMs <= par ? 2 : input.timeMs <= par * 1.5 ? 1 : 0;
  const deaths = input.deaths <= 0 ? 2 : input.deaths <= 2 ? 1 : 0;
  const total = Math.max(0, input.shardsTotal);
  const found = Math.max(0, Math.min(total, input.shardsFound));
  const shards = total === 0 || found === total ? 2 : found * 2 >= total ? 1 : 0;
  return { time, deaths, shards };
}

export function rankFor(input: RankInput): Rank {
  const p = rankPoints(input);
  const sum = p.time + p.deaths + p.shards;
  if (sum >= 6) return 'S';
  if (sum === 5) return 'A';
  if (sum >= 3) return 'B';
  if (sum >= 1) return 'C';
  return 'D';
}

const ORDER: Rank[] = ['D', 'C', 'B', 'A', 'S'];

/** The better of two ranks (either may be missing). */
export function betterRank(a: Rank | undefined, b: Rank | undefined): Rank | undefined {
  if (!a) return b;
  if (!b) return a;
  return ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b;
}

export const RANK_COLORS: Record<Rank, string> = {
  S: '#ffd166',
  A: '#7ef2d0',
  B: '#3ad8ff',
  C: '#d3bcff',
  D: '#9fb4cc',
};
