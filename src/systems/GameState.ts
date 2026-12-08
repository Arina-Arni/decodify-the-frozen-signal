import { bus } from '@/core/EventBus';
import { settings } from '@/systems/Settings';
import type { TilePoint } from '@/types';

/** Run values that a respawn rolls back to. */
export interface RunSnapshot {
  coins: number;
  score: number;
  levelCoins: number;
  /** Indices (into `level.objects`) of pickups already taken. */
  collected: number[];
  /** Indices of terminals already hacked (their firewalls are open). */
  switches: number[];
}

export interface Checkpoint {
  levelId: string;
  /** Tile position to respawn at. */
  tile: TilePoint;
  /** Object index of the beacon, so it can be shown as already lit. */
  beaconIndex: number;
  snapshot: RunSnapshot;
}

/**
 * Run state that must survive a scene restart: lives, coins, score, the
 * active checkpoint, and which pickups were taken.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 *
 * Respawns roll coins/score back to the last checkpoint (or to the level
 * entry), so dying can never farm points and a coin is never counted twice.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';

  /** Deaths during the current level visit. */
  deaths = 0;
  /** Hits taken (damage or death) during the current level visit. */
  hits = 0;
  /** Time spent in the current level visit, ms. Pauses do not count. */
  levelTimeMs = 0;
  /** Object indices of pickups (coins, shards) taken in the current attempt. */
  collected = new Set<number>();
  checkpoint?: Checkpoint;
  /** Echo recording of this level visit: x, y, frame triples every GHOST_INTERVAL ms. */
  echoSamples: number[] = [];

  /** Deaths per level across retries in this session (for adaptive hints). */
  private deathLog = new Map<string, number>();
  private entry: RunSnapshot = { coins: 0, score: 0, levelCoins: 0, collected: [], switches: [] };
  /** Indices of terminals hacked in the current attempt. */
  switches = new Set<number>();

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.enterLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level counters. */
  enterLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.deaths = 0;
    this.hits = 0;
    this.levelTimeMs = 0;
    this.collected.clear();
    this.switches.clear();
    this.checkpoint = undefined;
    this.echoSamples = [];
    this.entry = this.snapshot();
  }

  /** @deprecated kept for older call sites; use `enterLevel`. */
  startLevel(levelId: string): void {
    this.enterLevel(levelId);
  }

  /**
   * Prepare a respawn after a death: roll back to the checkpoint (if one is
   * active in this level) or to the level entry. Returns the checkpoint used.
   */
  respawn(): Checkpoint | undefined {
    const checkpoint =
      this.checkpoint?.levelId === this.currentLevelId ? this.checkpoint : undefined;
    this.restore(checkpoint?.snapshot ?? this.entry);
    return checkpoint;
  }

  /** Manual restart (R / pause menu): back to the level entry, timer reset. */
  restartLevel(): void {
    this.checkpoint = undefined;
    this.levelTimeMs = 0;
    this.echoSamples = [];
    this.restore(this.entry);
  }

  setCheckpoint(levelId: string, tile: TilePoint, beaconIndex: number): void {
    this.checkpoint = { levelId, tile: { ...tile }, beaconIndex, snapshot: this.snapshot() };
    bus.emit('checkpoint:reached', { levelId });
  }

  /** Count a death in the current level (this visit and the session total). */
  recordDeath(): void {
    this.deaths += 1;
    this.hits += 1;
    this.deathLog.set(this.currentLevelId, this.totalDeaths(this.currentLevelId) + 1);
  }

  /** Deaths in a level across every attempt this session. */
  totalDeaths(levelId: string): number {
    return this.deathLog.get(levelId) ?? 0;
  }

  markCollected(index: number): void {
    if (index >= 0) this.collected.add(index);
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    // Assist mode: lives never run out.
    if (settings.data.infiniteLives) {
      bus.emit('lives:changed', { lives: this.lives });
      return true;
    }
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.deaths = 0;
    this.levelTimeMs = 0;
    this.collected.clear();
    this.switches.clear();
    this.checkpoint = undefined;
    this.entry = this.snapshot();
  }

  private snapshot(): RunSnapshot {
    return {
      coins: this.coins,
      score: this.score,
      levelCoins: this.levelCoins,
      collected: [...this.collected],
      switches: [...this.switches],
    };
  }

  private restore(snapshot: RunSnapshot): void {
    this.coins = snapshot.coins;
    this.score = snapshot.score;
    this.levelCoins = snapshot.levelCoins;
    this.collected = new Set(snapshot.collected);
    this.switches = new Set(snapshot.switches);
    bus.emit('coins:changed', { coins: this.coins });
    bus.emit('score:changed', { score: this.score });
  }
}

export { GameState };
export const gameState = new GameState();
