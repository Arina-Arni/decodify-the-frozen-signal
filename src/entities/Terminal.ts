import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A terminal. Touch it to hack it: every `firewall` with the same `link`
 * opens. Hacked terminals are part of the checkpoint snapshot, so a respawn
 * after the checkpoint keeps the firewall open.
 */
export class Terminal extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly link: string;
  hacked = false;
  private label: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, link: string) {
    super(scene, x, y, TEX.terminalOff);
    this.link = link;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.items);
    scene.groups.terminals.add(this);

    this.label = scene.add
      .text(x, y - 26, `TERMINAL ${link}`, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#ff8a9a',
        backgroundColor: '#0b1220cc',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.items + 1);
    scene.tweens.add({ targets: this.label, alpha: 0.5, duration: 600, yoyo: true, repeat: -1 });
    this.once('destroy', () => this.label.destroy());
  }

  /** Hack it. Returns false if it was already hacked. */
  hack(animate = true): boolean {
    if (this.hacked) return false;
    this.hacked = true;
    this.setTexture(TEX.terminalOn);
    this.scene.tweens.killTweensOf(this.label);
    this.label.setText('ACCESS GRANTED').setColor('#7ef2d0').setAlpha(1);
    if (animate) {
      this.scene.tweens.add({
        targets: this,
        scaleX: 1.15,
        scaleY: 1.15,
        duration: 90,
        yoyo: true,
      });
    }
    return true;
  }
}
