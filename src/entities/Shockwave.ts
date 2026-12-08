import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A ground shockwave from the Kernel's slam. It races along the floor and
 * hurts on touch; jump over it. Lives in `scene.groups.shocks`.
 */
export class Shockwave extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.Body;

  constructor(scene: GameScene, x: number, y: number, dir: -1 | 1) {
    super(scene, x, y, 16, 20, 0xff5fa2, 0.9);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.shocks.add(this);
    this.setStrokeStyle(2, 0xffe3ea, 0.9);
    this.setDepth(DEPTH.hazards + 2);
    this.body.setAllowGravity(false);
    this.body.setVelocityX(dir * 290);

    scene.tweens.add({ targets: this, scaleY: 1.5, duration: 90, yoyo: true, repeat: -1 });
    scene.time.delayedCall(1500, () => {
      scene.tweens.add({
        targets: this,
        alpha: 0,
        duration: 150,
        onComplete: () => this.destroy(),
      });
    });
  }
}
