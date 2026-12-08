import { seededRandom } from '../utils/math';
import type { LevelDef, SpawnSpec } from '../types';

/**
 * Seeded procedural level generator: the offline engine of the Glitch Room.
 *
 * It is *constructive*: the level is stitched from segments that are each
 * beatable with the default physics (jump ≈ 3.4 tiles high, ≈ 5 tiles long;
 * spring ≈ 8 tiles high), so every seed produces a completable zone.
 * Same seed → same level, so a judge can replay exactly what they saw.
 *
 * Pure TypeScript, no Phaser: unit-tested in tests/unit/procedural.test.ts.
 */

export const PROC_HEIGHT = 17;
const FLOOR = 2; // default ground thickness in tiles

const WORDS = ['BYTE', 'CODE', 'SNOW', 'DATA', 'GLOW', 'FROST', 'PIXEL', 'SIGNAL', 'CIPHER'];

type Cell = '.' | '#' | '=' | '^' | 'S' | '0' | '1';

interface Builder {
  cols: Cell[][];
  ground: number[];
  objects: SpawnSpec[];
  rand: () => number;
}

function column(ground: number): Cell[] {
  const col: Cell[] = new Array(PROC_HEIGHT).fill('.');
  for (let i = 0; i < ground; i++) col[PROC_HEIGHT - 1 - i] = '#';
  return col;
}

/** Row index of the empty tile standing on top of a column of `ground` height. */
function standRow(ground: number): number {
  return PROC_HEIGHT - 1 - ground;
}

function pushFlat(b: Builder, count: number, ground: number): number {
  const start = b.cols.length;
  for (let i = 0; i < count; i++) {
    b.cols.push(column(ground));
    b.ground.push(ground);
  }
  return start;
}

function pick<T>(rand: () => number, items: readonly T[]): T {
  return items[Math.floor(rand() * items.length) % items.length];
}

type Segment = (b: Builder, ground: number) => number;

/** Flat run with a walker. */
const walkerRun: Segment = (b, g) => {
  const start = pushFlat(b, 7, g);
  const walker: SpawnSpec = { type: 'enemy.walker', x: start + 4, y: standRow(g) };
  // Sometimes a phase walker: only real in one bit.
  if (b.rand() < 0.4) walker.bit = b.rand() < 0.5 ? 0 : 1;
  b.objects.push(walker);
  for (let i = 1; i <= 3; i++) b.objects.push({ type: 'coin', x: start + i, y: standRow(g) - 2 });
  return g;
};

/** A pit, 2-3 tiles wide, with a coin arc over it. */
const pit: Segment = (b, g) => {
  pushFlat(b, 2, g);
  const width = 2 + Math.floor(b.rand() * 2);
  const start = pushFlat(b, width, 0);
  for (let i = 0; i < width; i++) {
    b.objects.push({
      type: 'coin',
      x: start + i,
      y: standRow(g) - 2 - (i === 0 || i === width - 1 ? 0 : 1),
    });
  }
  pushFlat(b, 2, g);
  return g;
};

/** Step up or down by one or two tiles. */
const step: Segment = (b, g) => {
  const up = g <= FLOOR || (g < FLOOR + 3 && b.rand() < 0.6);
  const next = up ? g + 1 + Math.floor(b.rand() * 2) : Math.max(FLOOR, g - 2);
  pushFlat(b, 3, g);
  pushFlat(b, 4, next);
  return next;
};

/** Spikes on flat ground: jump them. */
const spikes: Segment = (b, g) => {
  const start = pushFlat(b, 7, g);
  const width = 1 + Math.floor(b.rand() * 2);
  for (let i = 0; i < width; i++) b.cols[start + 3 + i][standRow(g)] = '^';
  b.objects.push({ type: 'coin', x: start + 3, y: standRow(g) - 3 });
  return g;
};

/** Wide pit with a one-way ledge in the middle. */
const ledgePit: Segment = (b, g) => {
  pushFlat(b, 1, g);
  const start = pushFlat(b, 7, 0);
  const row = standRow(g) - 1;
  for (let i = 2; i <= 4; i++) b.cols[start + i][row] = '=';
  b.objects.push({ type: 'coin', x: start + 3, y: row - 1 });
  pushFlat(b, 2, g);
  return g;
};

/**
 * Bit gate: a 0-wall blocks the path while a pit is bridged only by 1-blocks.
 * Flip to 1 to open the wall and make the bridge solid. Works from either bit.
 */
const bitGate: Segment = (b, g) => {
  const before = pushFlat(b, 3, g);
  const wallCol = b.cols.length;
  pushFlat(b, 1, g);
  for (let i = 1; i <= 4; i++) b.cols[wallCol][standRow(g) - i + 1] = '0';
  const bridge = pushFlat(b, 4, 0);
  for (let i = 0; i < 4; i++) b.cols[bridge + i][standRow(g) + 1] = '1';
  b.objects.push({ type: 'coin', x: bridge + 1, y: standRow(g) - 1 });
  b.objects.push({ type: 'coin', x: bridge + 2, y: standRow(g) - 1 });
  pushFlat(b, 2, g);
  void before;
  return g;
};

/** Spring wall: a 5-tall wall you can only climb with the spring. */
const springWall: Segment = (b, g) => {
  const start = pushFlat(b, 3, g);
  b.cols[start + 1][standRow(g)] = 'S';
  const top = Math.min(g + 5, PROC_HEIGHT - 6);
  const wall = pushFlat(b, 3, top);
  b.objects.push({ type: 'coin', x: wall + 1, y: standRow(top) - 1 });
  pushFlat(b, 2, Math.min(top, g + 2));
  return Math.min(top, g + 2);
};

/** A glitch on a long flat run. */
const glitchRun: Segment = (b, g) => {
  const start = pushFlat(b, 10, g);
  b.objects.push({ type: 'enemy.glitch', x: start + 6, y: standRow(g), hop: 3, interval: 2400 });
  return g;
};

/** A pit too wide to jump, with a Pulse Orb in the middle for the second jump. */
const orbGap: Segment = (b, g) => {
  pushFlat(b, 2, g);
  const start = pushFlat(b, 7, 0);
  b.objects.push({ type: 'orb.pulse', x: start + 3, y: standRow(g) - 3 });
  b.objects.push({ type: 'coin', x: start + 5, y: standRow(g) - 3 });
  pushFlat(b, 2, g);
  return g;
};

const SEGMENTS: readonly Segment[] = [
  orbGap,
  walkerRun,
  pit,
  step,
  spikes,
  ledgePit,
  bitGate,
  springWall,
  glitchRun,
];

export interface ProceduralOptions {
  /** Number of middle segments (default 9). */
  segments?: number;
  id?: string;
  name?: string;
}

/** Build a complete, valid `LevelDef` from a seed. */
export function generateLevel(seed: number, options: ProceduralOptions = {}): LevelDef {
  const rand = seededRandom(seed * 2654435761);
  const b: Builder = { cols: [], ground: [], objects: [], rand };

  // Left wall + start pad.
  b.cols.push(new Array<Cell>(PROC_HEIGHT).fill('#'));
  b.ground.push(PROC_HEIGHT);
  pushFlat(b, 6, FLOOR);

  let ground = FLOOR;
  const count = Math.max(4, options.segments ?? 9);
  let usedBitGate = false;
  const shardAt: number[] = [];

  for (let i = 0; i < count; i++) {
    // Guarantee at least one bit gate, roughly in the middle.
    const segment = !usedBitGate && i === Math.floor(count / 2) ? bitGate : pick(rand, SEGMENTS);
    if (segment === bitGate) usedBitGate = true;
    ground = segment(b, ground);

    if (i === Math.floor(count / 2) - 1) {
      const col = pushFlat(b, 3, ground);
      b.objects.push({ type: 'checkpoint', x: col + 1, y: standRow(ground) });
    }
    if (i % 2 === 1) {
      const col = pushFlat(b, 3, ground);
      shardAt.push(col + 1, standRow(ground) - 2);
    }
  }

  // Finish pad + right wall.
  const finish = pushFlat(b, 8, FLOOR);
  b.objects.push({ type: 'goal', x: finish + 5, y: standRow(FLOOR) });
  b.cols.push(new Array<Cell>(PROC_HEIGHT).fill('#'));
  b.ground.push(PROC_HEIGHT);

  // Cipher shards: a word as long as the shard slots we prepared.
  const slots = Math.floor(shardAt.length / 2);
  const candidates = WORDS.filter((word) => word.length <= slots);
  const word = candidates.length > 0 ? pick(rand, candidates) : '';
  for (let i = 0; i < word.length; i++) {
    b.objects.push({ type: 'shard', x: shardAt[i * 2], y: shardAt[i * 2 + 1], letter: word[i] });
  }

  // A friendly NPC at the start explains the room.
  b.objects.unshift({
    type: 'npc.keeper',
    x: 4,
    y: standRow(FLOOR),
    name: 'Echo',
    role: 'glitch cartographer',
    oracle: true,
    lines: [
      `Zone #${seed} rebuilt itself overnight.`,
      'Walls of 0 fall when you flip to 1. Press X.',
      `Somewhere here: a ${word.length || 'hidden'}-letter word.`,
    ],
  });

  const width = b.cols.length;
  const map: string[] = [];
  for (let y = 0; y < PROC_HEIGHT; y++) {
    let row = '';
    for (let x = 0; x < width; x++) row += b.cols[x][y];
    map.push(row);
  }

  return {
    id: options.id ?? `glitch-${seed}`,
    world: 9,
    name: options.name ?? `Glitch Room #${seed % 10000}`,
    theme: 'glitch',
    playerStart: { x: 2, y: standRow(FLOOR) },
    legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring', '0': 'bit0', '1': 'bit1' },
    map,
    objects: b.objects,
    hint: 'A generated zone. X flips the world bit: 0-walls open, 1-bridges appear.',
    hints: [
      'Stuck at a 0-wall? Press X to flip to 1. The 1-bridge appears too.',
      'The spring by the tall wall launches you over it. Hold jump and right as you land on it.',
      'Glitches flicker before they jump: stomp them while they charge.',
    ],
    story: 'A zone the corruption rewrites every day.',
    par: 60,
  };
}

/** Today's seed (local date as YYYYMMDD), so everyone gets the same daily room. */
export function dailySeed(date = new Date()): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}
