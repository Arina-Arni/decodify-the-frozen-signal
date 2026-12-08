import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The exit. Its origin is at the bottom so it always stands on the floor of
 * the tile it was placed in.
 */
export class Goal extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  /** A sealed goal is hidden and inert until `unseal()` (e.g. after a boss). */
  sealed = false;

  constructor(scene: GameScene, x: number, y: number, options: { sealed?: boolean } = {}) {
    super(scene, x, y, TEX.goal);
    this.setOrigin(0.5, 1);
    this.y = y + GAME.TILE_SIZE / 2;
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);

    if (options.sealed) {
      this.sealed = true;
      this.setVisible(false);
      this.body.enable = false;
    }

    scene.tweens.add({
      targets: this,
      scaleX: 1.04,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Reveal the goal with a drop-in. */
  unseal(): void {
    if (!this.sealed) return;
    this.sealed = false;
    this.setVisible(true).setAlpha(0);
    const finalY = this.y;
    this.y -= 60;
    this.scene.tweens.add({
      targets: this,
      y: finalY,
      alpha: 1,
      duration: 500,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        this.body.enable = true;
        this.body.updateFromGameObject();
      },
    });
  }
}
