/**
 * Echo ghosts: a compact recording of your best run in a level.
 *
 * A run is a flat array of `x, y, frame` triples sampled every
 * GHOST_INTERVAL ms of level time. `frame` packs the hero frame (0-7) plus 8
 * when the sprite is flipped. Pure TypeScript, so it is unit-tested in Node.
 */

export const GHOST_INTERVAL = 50;
/** Longest run we keep (5 minutes). */
export const GHOST_MAX_MS = 300_000;
const KEY_PREFIX = 'decodify.echo.v1.';

export interface GhostRun {
  v: 1;
  interval: number;
  /** Completion time of the run, ms. */
  timeMs: number;
  data: number[];
}

export interface GhostPose {
  x: number;
  y: number;
  frame: number;
  flip: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Pack one sample. */
export function packSample(
  x: number,
  y: number,
  frame: number,
  flip: boolean,
): [number, number, number] {
  return [Math.round(x), Math.round(y), (frame & 7) + (flip ? 8 : 0)];
}

/** Interpolated pose at time `t`, or null once the run has ended. */
export function sampleAt(run: GhostRun, t: number): GhostPose | null {
  const count = Math.floor(run.data.length / 3);
  if (count === 0 || t < 0 || t > run.timeMs) return null;
  const pos = t / run.interval;
  const i = Math.min(count - 1, Math.floor(pos));
  const j = Math.min(count - 1, i + 1);
  const f = Math.min(1, pos - i);
  const ax = run.data[i * 3];
  const ay = run.data[i * 3 + 1];
  const bx = run.data[j * 3];
  const by = run.data[j * 3 + 1];
  const packed = run.data[i * 3 + 2];
  // Big jumps between samples are respawns: snap instead of sliding.
  const teleport = Math.abs(bx - ax) > 96 || Math.abs(by - ay) > 96;
  return {
    x: teleport ? ax : ax + (bx - ax) * f,
    y: teleport ? ay : ay + (by - ay) * f,
    frame: packed & 7,
    flip: packed >= 8,
  };
}

/** Parse untrusted stored data. Returns null for anything malformed. */
export function decodeGhost(raw: unknown): GhostRun | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const run = raw as Partial<GhostRun>;
  if (run.v !== 1 || typeof run.interval !== 'number' || run.interval <= 0) return null;
  if (typeof run.timeMs !== 'number' || !Number.isFinite(run.timeMs) || run.timeMs <= 0)
    return null;
  if (!Array.isArray(run.data) || run.data.length % 3 !== 0 || run.data.length === 0) return null;
  if (!run.data.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  return { v: 1, interval: run.interval, timeMs: run.timeMs, data: run.data };
}

export function loadGhost(storage: StorageLike | null, levelId: string): GhostRun | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(KEY_PREFIX + levelId);
    return raw ? decodeGhost(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * Store `run` if it beats the stored one. Returns true when it became the
 * new Echo.
 */
export function saveGhostIfBetter(
  storage: StorageLike | null,
  levelId: string,
  run: GhostRun,
): boolean {
  if (!storage || run.timeMs > GHOST_MAX_MS || run.data.length < 3) return false;
  const current = loadGhost(storage, levelId);
  if (current && current.timeMs <= run.timeMs) return false;
  try {
    storage.setItem(KEY_PREFIX + levelId, JSON.stringify(run));
    return true;
  } catch {
    return false;
  }
}

/** localStorage when available (browser), otherwise null (Node, private mode). */
export function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
