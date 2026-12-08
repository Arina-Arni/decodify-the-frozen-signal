import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A firewall gate: a solid wall of red light that blocks the player and
 * enemies until a `terminal` with the same `link` is hacked.
 *
 * Placed by its bottom tile: `{ "type": "firewall", "x": 29, "y": 5, "height": 5, "link": "B" }`
 * fills rows y-height+1 … y in column x.
 */
export class Firewall extends Phaser.GameObjects.Zone {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly link: string;
  locked = true;
  private gfx: Phaser.GameObjects.Graphics;
  private readonly heightPx: number;

  constructor(scene: GameScene, x: number, y: number, options: { link: string; height: number }) {
    const tiles = Math.max(1, Math.round(options.height));
    const heightPx = tiles * GAME.TILE_SIZE;
    const bottom = y + GAME.TILE_SIZE / 2;
    super(scene, x, bottom - heightPx / 2, 22, heightPx);
    this.link = options.link;
    this.heightPx = heightPx;

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.firewalls.add(this);

    this.gfx = scene.add.graphics().setDepth(DEPTH.hazards + 1);
    this.draw();
    scene.tweens.add({ targets: this.gfx, alpha: 0.65, duration: 260, yoyo: true, repeat: -1 });
    this.once('destroy', () => this.gfx.destroy());
  }

  private draw(): void {
    const g = this.gfx;
    const left = this.x - 11;
    const top = this.y - this.heightPx / 2;
    g.clear();
    g.fillStyle(0xff4d6d, 0.25);
    g.fillRect(left, top, 22, this.heightPx);
    g.lineStyle(2, 0xff4d6d, 0.95);
    g.strokeRect(left, top, 22, this.heightPx);
    // hex-ish lattice
    g.lineStyle(1, 0xffb3c1, 0.7);
    for (let yy = top + 6; yy < top + this.heightPx; yy += 12) {
      g.lineBetween(left + 2, yy, left + 20, yy + 6);
      g.lineBetween(left + 20, yy, left + 2, yy + 6);
    }
    // lock glyph
    g.fillStyle(0xffe3ea, 1);
    g.fillRect(this.x - 4, top - 10, 8, 6);
    g.lineStyle(2, 0xffe3ea, 1);
    g.strokeCircle(this.x, top - 11, 3);
  }

  /** Open the gate. */
  unlock(animate = true): void {
    if (!this.locked) return;
    this.locked = false;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this.gfx);
    if (!animate) {
      this.gfx.setVisible(false);
      return;
    }
    this.scene.tweens.add({
      targets: this.gfx,
      alpha: 0,
      scaleX: 0,
      duration: 450,
      onComplete: () => this.gfx.setVisible(false),
    });
    (this.scene as GameScene).burstAt(this.x, this.y, 0xff4d6d, 16);
  }
}
