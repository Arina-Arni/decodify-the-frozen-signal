import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/** Time before a used orb comes back, ms. */
export const ORB_RESPAWN_MS = 1500;

/**
 * Pulse Orb: touch it in mid-air to get one extra jump (the charge is lost
 * when you land). It recharges after a moment, so orbs can be chained.
 */
export class PulseOrb extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  ready = true;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.orb);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.orbs.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    // A generous hitbox: orbs are touched mid-jump.
    this.body.setCircle(17, -3, -3);
    this.setDepth(DEPTH.items + 1);
    scene.tweens.add({ targets: this, angle: 360, duration: 3000, repeat: -1 });
  }

  /** Spend the orb. Returns false while it is recharging. */
  use(): boolean {
    if (!this.ready) return false;
    this.ready = false;
    this.setAlpha(0.2).setScale(0.6);
    this.scene.time.delayedCall(ORB_RESPAWN_MS, () => {
      if (!this.active) return;
      this.ready = true;
      this.scene.tweens.add({
        targets: this,
        alpha: 1,
        scale: 1,
        duration: 200,
        ease: 'Back.easeOut',
      });
    });
    return true;
  }
}
