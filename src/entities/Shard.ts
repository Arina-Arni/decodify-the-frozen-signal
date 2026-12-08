import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A cipher shard: one letter of the level's secret word.
 *
 * Shards live in their own group (not `coins`) because they do not count as
 * coins — the HUD fills in the word as they are found, and finding every shard
 * in a level is worth a decode bonus. The letter stays hidden until pickup.
 */
export class Shard extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly letter: string;
  collected = false;
  private halo: Phaser.GameObjects.Arc;

  constructor(scene: GameScene, x: number, y: number, letter: string) {
    super(scene, x, y, TEX.shard);
    this.letter = (letter[0] ?? '?').toUpperCase();
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items + 1);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(18, 22);
    this.body.setOffset(3, 3);
    scene.groups.shards.add(this);

    this.halo = scene.add
      .circle(x, y, 15, 0xb28dff, 0.18)
      .setDepth(DEPTH.items)
      .setStrokeStyle(1, 0xd3bcff, 0.5);

    scene.tweens.add({
      targets: [this, this.halo],
      y: y - 5,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    scene.tweens.add({
      targets: this.halo,
      scale: 1.35,
      alpha: 0.05,
      duration: 1100,
      yoyo: true,
      repeat: -1,
    });

    this.once('destroy', () => this.halo.destroy());
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf([this, this.halo]);
    this.halo.destroy();

    // Reveal the letter where the shard was.
    const reveal = this.scene.add
      .text(this.x, this.y, this.letter, {
        fontFamily: 'ui-monospace, Menlo, monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#f3ecff',
        stroke: '#2a1650',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: reveal,
      y: this.y - 46,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => reveal.destroy(),
    });

    this.scene.tweens.add({
      targets: this,
      scale: 1.8,
      alpha: 0,
      angle: 90,
      duration: 260,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
