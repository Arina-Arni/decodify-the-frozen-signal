import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface LaserOptions {
  /** Beam length in tiles, pointing down from the emitter. */
  length?: number;
  /** Time the beam is lethal, ms. */
  on?: number;
  /** Time the beam is off (including the warning), ms. */
  off?: number;
  /** Phase offset, ms, so neighbouring lasers can alternate. */
  offset?: number;
}

import { laserPhase, type LaserPhase } from '@/utils/laserTiming';

export { laserPhase, LASER_WARNING_MS, type LaserPhase } from '@/utils/laserTiming';

/**
 * Firewall laser: a ceiling emitter that fires a vertical beam on a timer.
 * A thin flickering line warns you before it turns lethal.
 *
 * The beam is drawn with plain rectangles. Its hitbox is an invisible static
 * zone in `scene.groups.lasers`; the GameScene overlap only kills while
 * `lethal` is true (looked up through the zone's `laser` data).
 */
export class Laser extends Phaser.GameObjects.Image {
  lethal = false;
  readonly zone: Phaser.GameObjects.Zone;
  private beam: Phaser.GameObjects.Rectangle;
  private core: Phaser.GameObjects.Rectangle;
  private readonly lengthPx: number;
  private readonly onMs: number;
  private readonly offMs: number;
  private readonly offsetMs: number;
  private phase: LaserPhase = 'off';
  /** Level-local clock (scaled by game speed), so every attempt starts in sync. */
  private elapsed = 0;

  constructor(scene: GameScene, x: number, y: number, options: LaserOptions = {}) {
    // Emitter sits at the top of its tile.
    super(scene, x, y - GAME.TILE_SIZE / 2 + 8, TEX.laserEmitter);
    this.lengthPx = Math.max(1, options.length ?? 4) * GAME.TILE_SIZE - 8;
    this.onMs = Math.max(300, options.on ?? 1400);
    this.offMs = Math.max(700, options.off ?? 1800);
    this.offsetMs = options.offset ?? 0;

    scene.add.existing(this);
    this.setDepth(DEPTH.hazards + 1);

    const top = this.y + 6;
    this.beam = scene.add
      .rectangle(x, top, 14, this.lengthPx, 0xff4d6d, 0.35)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hazards);
    this.core = scene.add
      .rectangle(x, top, 4, this.lengthPx, 0xffe3ea, 0.9)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hazards);

    // Hitbox: a 10px-wide zone covering the beam.
    this.zone = scene.add.zone(x, top + this.lengthPx / 2, 10, this.lengthPx);
    this.zone.setData('laser', this);
    scene.physics.add.existing(this.zone, true);
    scene.groups.lasers.add(this.zone);

    this.once('destroy', () => {
      this.beam.destroy();
      this.core.destroy();
      this.zone.destroy();
    });
    this.render(0);
  }

  preUpdate(_time: number, delta: number): void {
    this.elapsed += delta * this.scene.time.timeScale;
    this.render(this.elapsed);
  }

  private render(time: number): void {
    const phase = laserPhase(time, this.onMs, this.offMs, this.offsetMs);
    this.lethal = phase === 'on';

    if (phase === 'on') {
      // Steady beam with a slow shimmer (no strobing).
      const shimmer = 0.92 + Math.sin(time / 240) * 0.08;
      this.beam.setVisible(true).setAlpha(0.42 * shimmer);
      this.core.setVisible(true).setAlpha(shimmer);
      this.core.setSize(4, this.lengthPx);
    } else if (phase === 'warn') {
      const blink = Math.floor(time / 130) % 2 === 0;
      this.beam.setVisible(false);
      this.core.setVisible(blink).setAlpha(0.7);
      this.core.setSize(1, this.lengthPx);
    } else {
      this.beam.setVisible(false);
      this.core.setVisible(false);
    }

    if (phase !== this.phase) {
      if (phase === 'on') (this.scene as GameScene).laserFired(this.x, this.y);
      this.phase = phase;
    }
  }
}
