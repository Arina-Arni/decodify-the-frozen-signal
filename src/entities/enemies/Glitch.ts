import { GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

type GlitchState = 'walk' | 'charge';

/**
 * Glitch: a corrupted byte that patrols like a walker, but every few seconds
 * it stutters (flickers + freezes) and then *teleports* a few tiles ahead.
 *
 * The stutter is the telegraph: the ghost marker shows exactly where it will
 * land, so a sharp player can stomp it mid-charge or step out of the way.
 * It never teleports into a wall, off a ledge, or out of the level.
 */
export class Glitch extends Enemy {
  private dir = -1;
  private mode: GlitchState = 'walk';
  private nextJumpAt: number;
  private chargeUntil = 0;
  private target?: { x: number; y: number };
  private marker?: Phaser.GameObjects.Image;

  /** Tiles per teleport. */
  private readonly hop: number;
  /** Walk time between teleports, ms. */
  private readonly interval: number;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    options: { hop?: number; interval?: number } = {},
  ) {
    super(scene, x, y, TEX.glitch, 0);
    this.body.setSize(22, 22);
    this.body.setOffset(5, 8);
    this.speed = 48;
    this.points = 250;
    this.hop = Math.max(2, Math.min(6, Math.round(options.hop ?? 3)));
    this.interval = Math.max(1200, options.interval ?? 2600);
    this.nextJumpAt = scene.time.now + this.interval * (0.6 + Math.random() * 0.6);
    this.play('glitch-idle');
    scene.groups.enemies.add(this);

    this.once('destroy', () => this.marker?.destroy());
  }

  override kill(): void {
    this.marker?.destroy();
    this.marker = undefined;
    this.restoreTint();
    super.kill();
  }

  protected tick(time: number): void {
    const level = (this.scene as GameScene).level;
    if (!level) return;

    if (this.mode === 'charge') {
      this.setVelocityX(0);
      // Fast flicker while charging.
      this.setAlpha(Math.floor(time / 110) % 2 === 0 ? 1 : 0.5);
      this.setTint(Math.floor(time / 160) % 2 === 0 ? 0x3ad8ff : 0xff5fa2);
      if (time >= this.chargeUntil) this.teleport();
      return;
    }

    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
    const footY = this.body.bottom + 4;
    if (this.body.blocked.down && !level.isSolidAt(aheadX, footY)) this.dir *= -1;

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);

    if (time >= this.nextJumpAt && this.body.blocked.down) {
      const target = this.findLanding();
      if (target) {
        this.target = target;
        this.mode = 'charge';
        this.chargeUntil = time + 650;
        this.marker = this.scene.add
          .image(target.x, target.y, TEX.glitch, 0)
          .setAlpha(0.3)
          .setTint(0xff5fa2)
          .setDepth(this.depth - 1);
        this.scene.tweens.add({
          targets: this.marker,
          alpha: 0.6,
          duration: 120,
          yoyo: true,
          repeat: -1,
        });
      } else {
        this.dir *= -1;
        this.nextJumpAt = time + 600;
      }
    }
  }

  /** Find an open tile `hop` tiles ahead with floor under it. */
  private findLanding(): { x: number; y: number } | undefined {
    const level = (this.scene as GameScene).level;
    const size = GAME.TILE_SIZE;
    const col = Math.floor(this.x / size);
    const row = Math.floor((this.body.bottom - 2) / size);

    for (const dir of [this.dir, -this.dir]) {
      for (let step = this.hop; step >= 2; step--) {
        const c = col + dir * step;
        if (!level.isOpenTile(c, row) || !level.isOpenTile(c, row - 1)) continue;
        if (!level.isSolidAt(c * size + size / 2, (row + 1) * size + 2)) continue;
        this.dir = dir;
        return { x: c * size + size / 2, y: (row + 1) * size - this.body.height / 2 - 8 + 4 };
      }
    }
    return undefined;
  }

  private teleport(): void {
    const target = this.target;
    this.marker?.destroy();
    this.marker = undefined;
    this.target = undefined;
    this.mode = 'walk';
    this.setAlpha(1);
    this.restoreTint();
    this.nextJumpAt = this.scene.time.now + this.interval;
    if (!target) return;

    (this.scene as GameScene).glitchTrail(this.x, this.y, target.x, target.y);
    this.body.reset(target.x, target.y);
  }
}
