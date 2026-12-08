import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A checkpoint: a signal beacon. Touch it and it lights up; dying respawns
 * you here, with coins and score rolled back to the moment you lit it.
 *
 * Like the goal, it is anchored at its bottom so it stands on the floor of
 * the tile it was placed in.
 */
export class Beacon extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  lit = false;
  readonly tileX: number;
  readonly tileY: number;

  constructor(scene: GameScene, x: number, y: number, tileX: number, tileY: number) {
    super(scene, x, y, TEX.beaconOff);
    this.tileX = tileX;
    this.tileY = tileY;
    this.setOrigin(0.5, 1);
    this.y = y + GAME.TILE_SIZE / 2;
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.checkpoints.add(this);
  }

  /** Light the beacon. Returns false if it was already lit. */
  activate(animate = true): boolean {
    if (this.lit) return false;
    this.lit = true;
    this.setTexture(TEX.beaconOn);
    if (!animate) return true;

    const ring = this.scene.add
      .circle(this.x, this.y - 58, 8, 0x7ef2d0, 0)
      .setStrokeStyle(3, 0x7ef2d0, 0.9)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: ring,
      scale: 6,
      alpha: 0,
      duration: 600,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    this.scene.tweens.add({ targets: this, scaleY: 1.12, duration: 90, yoyo: true });
    return true;
  }
}
