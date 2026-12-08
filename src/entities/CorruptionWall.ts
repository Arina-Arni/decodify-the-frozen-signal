import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

export interface CorruptionOptions {
  /** Chase speed, px/s. */
  speed: number;
  /** Wait before it starts moving, ms. */
  delay: number;
}

/**
 * The collapsing core: a wall of corruption that sweeps the level from the
 * left at a steady speed. Touch its edge and you are erased.
 *
 * On a respawn it restarts a fixed distance behind the checkpoint (never
 * behind its original start), with the same delay, so every attempt is fair.
 * No physics body: GameScene compares the hero's left edge with `front`.
 */
export class CorruptionWall extends Phaser.GameObjects.Graphics {
  /** World x of the leading edge. */
  front: number;
  private readonly speed: number;
  private wait: number;
  private readonly heightPx: number;

  constructor(scene: GameScene, startX: number, options: CorruptionOptions, heightPx: number) {
    super(scene);
    this.front = startX;
    this.speed = Math.max(20, options.speed);
    this.wait = Math.max(0, options.delay);
    this.heightPx = heightPx;
    scene.add.existing(this);
    this.setDepth(DEPTH.effects - 1);
    this.draw(0);
  }

  /** Has the wall started moving? */
  get moving(): boolean {
    return this.wait <= 0;
  }

  /** Advance by `dt` ms of game time. */
  advance(dt: number, time: number): void {
    if (this.wait > 0) this.wait -= dt;
    else this.front += (this.speed * dt) / 1000;
    this.draw(time);
  }

  private draw(time: number): void {
    const cam = this.scene.cameras.main;
    const left = Math.min(this.front - 4, cam.scrollX - 64);
    this.clear();
    // The consumed area.
    this.fillStyle(0x1a0626, 0.92);
    this.fillRect(left, 0, this.front - left, this.heightPx + GAME.HEIGHT);
    // Scan bands inside it.
    for (let y = (time / 8) % 24; y < this.heightPx + GAME.HEIGHT; y += 24) {
      this.fillStyle(0x3a0d52, 0.6);
      this.fillRect(left, y, this.front - left, 6);
    }
    // A noisy, glitching edge.
    for (let y = 0; y < this.heightPx; y += 8) {
      const jitter = Math.sin(y * 0.37 + time / 45) * 10 + Math.random() * 10;
      const color = (Math.floor(time / 70) + y) % 3 === 0 ? 0x3ad8ff : 0xff5fa2;
      this.fillStyle(color, 0.85);
      this.fillRect(this.front - 14 + jitter, y, 12, 6);
    }
    this.lineStyle(3, 0xff5fa2, 0.9);
    this.lineBetween(this.front, 0, this.front, this.heightPx);
  }
}
