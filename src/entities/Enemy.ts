import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import type { Bit } from '@/types';

/** Bit colours (kept local so this base class stays free of texture code). */
const PHASE_TINT = { 0: 0x7fe6ff, 1: 0xff8fc0 } as const;

/**
 * Base class for anything the player can stomp.
 *
 * Subclasses implement `tick(time, delta)` and get physics, death handling and
 * a squashed "defeated" animation for free.
 *
 * Adding a new enemy is three small steps — see docs/CHALLENGES.md, challenge 2.
 */
export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  alive = true;
  points = 100;
  /** How fast the enemy patrols, px/s. */
  speed = 60;
  /**
   * Phase enemies (`"bit": 0` or `1` in level JSON) only exist in one bit:
   * in the other bit they are harmless ghosts you can walk through.
   */
  phase?: Bit;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, frame = 0) {
    super(scene, x, y, texture, frame);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.body.setCollideWorldBounds(false);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    // Fell out of the world (e.g. its Bit Flip floor vanished): clean up.
    if (this.alive && this.y > this.scene.physics.world.bounds.bottom + 300) {
      this.alive = false;
      this.destroy();
      return;
    }
    if (!this.alive) return;
    if (this.phase !== undefined) this.setAlpha(this.isTangible() ? 1 : 0.28);
    this.tick(time, delta);
  }

  /** Make this a phase enemy of the given bit (tints it in the bit colour). */
  setPhase(bit: Bit): this {
    this.phase = bit;
    this.restoreTint();
    return this;
  }

  /** Solid and dangerous right now? Always true for normal enemies. */
  isTangible(): boolean {
    if (this.phase === undefined) return true;
    const level = (this.scene as { level?: { activeBit: Bit } }).level;
    return !level || level.activeBit === this.phase;
  }

  /** Clear temporary tints but keep the phase colour. */
  restoreTint(): void {
    if (this.phase === undefined) this.clearTint();
    else this.setTint(PHASE_TINT[this.phase]);
  }

  protected abstract tick(time: number, delta: number): void;

  /** Stomped: flatten, fade, then remove. */
  kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    this.scene.tweens.add({
      targets: this,
      scaleY: 0.15,
      alpha: 0,
      y: this.y + 10,
      duration: 160,
      onComplete: () => this.destroy(),
    });
  }
}
