/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/**
 * The kinds of tile the level loader understands.
 *
 * `bit0` / `bit1` are Decodify's Bit Flip blocks: only the blocks matching the
 * world's current bit are solid. The player flips the bit with X / K / Shift.
 */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring' | 'bit0' | 'bit1';

/** The world's current bit. */
export type Bit = 0 | 1;

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /**
   * Authored tips shown after the player dies several times in this level.
   * They are the offline fallback for the AI Oracle's adaptive hints.
   */
  hints?: string[];
  /** One-line story beat shown on the level card and result screen. */
  story?: string;
  /** Par time in seconds for the S-rank time bonus. */
  par?: number;
  /** 1 (gentle) to 5 (hard), shown on the zone map. */
  difficulty?: number;
}

export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'frost' | 'aurora' | 'glitch';

/** Which generated ground tiles a theme uses. */
export type GroundStyle = 'grass' | 'snow' | 'circuit';

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Ground tile family. Defaults to `grass`. */
  ground?: GroundStyle;
  /** Falling snow in front of the backdrop. */
  snow?: boolean;
  /** Twinkling stars on dark skies. */
  stars?: boolean;
  /** Slow aurora ribbons across the sky. */
  aurora?: boolean;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  'tuning:changed': { key: string; value: number };
  /** A cipher shard was picked up. `found` / `total` are for this level. */
  'shard:collected': { index: number; letter: string; found: number; total: number };
  /** The world bit changed (Bit Flip). */
  'bit:flipped': { bit: Bit };
  /** A checkpoint beacon was activated. */
  'checkpoint:reached': { levelId: string };
  /** The player died (before the respawn decision). */
  'player:died': { levelId: string; deaths: number };
  /** An achievement was unlocked for the first time. */
  'achievement:unlocked': { id: string; title: string; description: string };
  /** Distance from the hero to the corruption wall, in tiles (escape levels). */
  'corruption:distance': { tiles: number; moving: boolean };
  /** Boss health changed (also sent once when the boss appears). */
  'boss:hp': { name: string; hp: number; max: number };
  /** The AI Oracle's reachability changed. */
  'ai:status': { online: boolean };
  /** An NPC speech line or hint came from the model rather than authored text. */
  'ai:line': { source: 'oracle' | 'authored'; text: string };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
  /** Time spent in the level, ms (complete runs only). */
  timeMs?: number;
  /** Deaths during this level visit. */
  deaths?: number;
  /** Decoded word so far, with `_` for missing letters. */
  cipher?: string;
  /** Cipher shards found / available in this level. */
  shardsFound?: number;
  shardsTotal?: number;
  /** This run's time minus the previous Echo's time (negative = faster). */
  echoDeltaMs?: number;
  /** True when this run became the new Echo ghost. */
  newEcho?: boolean;
  /** Rank for a completed run (S-D). */
  rank?: 'S' | 'A' | 'B' | 'C' | 'D';
  /** Par time used for the rank, ms. */
  parMs?: number;
}
