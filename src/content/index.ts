import { registerEntity } from '@/core/Registry';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Walker } from '@/entities/enemies/Walker';
import { Glitch } from '@/entities/enemies/Glitch';
import { Beacon } from '@/entities/Beacon';
import { Laser } from '@/entities/Laser';
import { Shard } from '@/entities/Shard';
import { Kernel } from '@/entities/bosses/Kernel';
import { Firewall } from '@/entities/Firewall';
import { PulseOrb } from '@/entities/PulseOrb';
import { Terminal } from '@/entities/Terminal';
import { CorruptionWall } from '@/entities/CorruptionWall';
import { gameState } from '@/systems/GameState';
import { GAME } from '@/config/game';
import type { Enemy } from '@/entities/Enemy';
import type { SpawnSpec } from '@/types';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/** `"bit": 0 | 1` on any enemy makes it a phase enemy. */
function withPhase<T extends Enemy>(enemy: T, spec: SpawnSpec): T {
  if (spec.bit === 0 || spec.bit === 1) enemy.setPhase(spec.bit);
  return enemy;
}

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => withPhase(new Walker(scene, spec.x, spec.y), spec));

registerEntity(
  'goal',
  (scene, spec) => new Goal(scene, spec.x, spec.y, { sealed: spec.sealed === true }),
);

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
    role: typeof spec.role === 'string' ? spec.role : undefined,
    oracle: spec.oracle === true,
  });
});

/* ------------------------------------- Decodify: The Frozen Signal ___ */

/** Cipher shard: `{ "type": "shard", "x": 10, "y": 8, "letter": "S" }`. */
registerEntity(
  'shard',
  (scene, spec) => new Shard(scene, spec.x, spec.y, String(spec.letter ?? '?')),
);

/** Checkpoint beacon: `{ "type": "checkpoint", "x": 30, "y": 13 }` (stands on the floor). */
registerEntity(
  'checkpoint',
  (scene, spec) =>
    new Beacon(scene, spec.x, spec.y, Number(spec.tileX ?? 0), Number(spec.tileY ?? 0)),
);

/** Glitch enemy: `{ "type": "enemy.glitch", "x": 20, "y": 13, "hop": 3, "interval": 2600 }`. */
registerEntity('enemy.glitch', (scene, spec) =>
  withPhase(
    new Glitch(scene, spec.x, spec.y, {
      hop: spec.hop === undefined ? undefined : Number(spec.hop),
      interval: spec.interval === undefined ? undefined : Number(spec.interval),
    }),
    spec,
  ),
);

/** Firewall laser: `{ "type": "hazard.laser", "x": 12, "y": 2, "length": 6, "on": 1400, "off": 1800, "offset": 0 }`. */
registerEntity(
  'hazard.laser',
  (scene, spec) =>
    new Laser(scene, spec.x, spec.y, {
      length: Number(spec.length ?? 4),
      on: Number(spec.on ?? 1400),
      off: Number(spec.off ?? 1800),
      offset: Number(spec.offset ?? 0),
    }),
);

/**
 * The Kernel boss: `{ "type": "boss.kernel", "x": 15, "y": 4, "minX": 3, "maxX": 26 }`.
 * `minX`/`maxX` (tiles) bound its hover path. Pair it with a `"sealed": true` goal.
 */
registerEntity(
  'boss.kernel',
  (scene, spec) =>
    new Kernel(scene, spec.x, spec.y, {
      minX: Number(spec.minX ?? 2) * GAME.TILE_SIZE + GAME.TILE_SIZE / 2,
      maxX: Number(spec.maxX ?? 20) * GAME.TILE_SIZE + GAME.TILE_SIZE / 2,
    }),
);

/** Terminal: `{ "type": "terminal", "x": 20, "y": 5, "link": "B" }`. Touch to hack. */
registerEntity(
  'terminal',
  (scene, spec) => new Terminal(scene, spec.x, spec.y, String(spec.link ?? 'A')),
);

/** Firewall gate (bottom tile + height): `{ "type": "firewall", "x": 29, "y": 5, "height": 5, "link": "B" }`. */
registerEntity(
  'firewall',
  (scene, spec) =>
    new Firewall(scene, spec.x, spec.y, {
      link: String(spec.link ?? 'A'),
      height: Number(spec.height ?? 4),
    }),
);

/** Pulse Orb: `{ "type": "orb.pulse", "x": 60, "y": 11 }`. One extra mid-air jump. */
registerEntity('orb.pulse', (scene, spec) => new PulseOrb(scene, spec.x, spec.y));

/**
 * Escape sequence: `{ "type": "hazard.corruption", "x": 0, "y": 8, "speed": 115, "delay": 2500 }`.
 * A wall of corruption chases the hero from tile column `x`. After a respawn
 * it restarts 12 tiles behind the lit checkpoint.
 */
registerEntity('hazard.corruption', (scene, spec) => {
  const tile = GAME.TILE_SIZE;
  let start = Number(spec.tileX ?? 0) * tile;
  const checkpoint = gameState.checkpoint;
  if (checkpoint && checkpoint.levelId === scene.levelDef?.id) {
    start = Math.max(start, (checkpoint.tile.x - 12) * tile);
  }
  const wall = new CorruptionWall(
    scene,
    start,
    { speed: Number(spec.speed ?? 115), delay: Number(spec.delay ?? 2500) },
    (scene.levelDef?.map.length ?? 17) * tile,
  );
  scene.corruption = wall;
  return wall;
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

// Pattern for more content:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
