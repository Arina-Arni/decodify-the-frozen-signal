import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { BIT_COLORS, TEX } from '@/core/textures';
import { Glitch } from '@/entities/enemies/Glitch';
import { Walker } from '@/entities/enemies/Walker';
import { sfx } from '@/systems/Sfx';
import { canDamage, kernelTiming, shieldUp, type KernelMode } from '@/utils/bossRules';
import { clamp } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Bit } from '@/types';

export interface KernelOptions {
  /** Left/right limits of the hover path, in pixels. */
  minX: number;
  maxX: number;
}

/**
 * The Kernel: Decodify's boss, the corrupted core of the frozen signal.
 *
 * Loop: hover above the player → telegraph (shake + slam column) → slam down
 * → shockwaves run along the floor → stunned on the ground → rise, and its
 * shield swaps to the other bit. Drop the shield by flipping the world to the
 * other bit, then stomp it while it is stunned. Three hits; it gets faster
 * and calls minions as it weakens.
 */
export class Kernel extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly maxHp = 4;
  hp = 4;
  /** Phase 2 (half health): extra shockwaves and a shield that swaps mid-hover. */
  enraged = false;
  private swappedThisHover = false;
  /** The bit its shield is made of. */
  shieldBit: Bit = 0;
  mode: KernelMode = 'hover';

  private timer = 1800;
  private invulnUntil = 0;
  private announced = false;
  private readonly hoverY: number;
  private readonly minX: number;
  private readonly maxX: number;
  private readonly fx: Phaser.GameObjects.Graphics;

  constructor(scene: GameScene, x: number, y: number, options: KernelOptions) {
    super(scene, x, y, TEX.kernel);
    this.hoverY = y;
    this.minX = options.minX;
    this.maxX = options.maxX;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.bosses.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(50, 48);
    this.body.setOffset(8, 8);
    this.setDepth(DEPTH.enemies + 1);

    this.fx = scene.add.graphics().setDepth(DEPTH.enemies + 2);
    // Announce again shortly after spawn in case the HUD was still starting.
    scene.time.delayedCall(300, () => {
      if (this.active) this.announce();
    });
    this.once('destroy', () => this.fx.destroy());
  }

  private get game(): GameScene {
    return this.scene as GameScene;
  }

  private worldBit(): Bit {
    return this.game.level?.activeBit ?? 0;
  }

  isShieldUp(): boolean {
    return shieldUp(this.worldBit(), this.shieldBit);
  }

  canBeHit(time: number): boolean {
    return time >= this.invulnUntil && canDamage(this.mode, this.worldBit(), this.shieldBit);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.announced) {
      this.announced = true;
      this.announce();
    }
    if (this.mode === 'dead') return;

    const dt = delta * this.scene.time.timeScale;
    const player = this.game.player;
    const timing = kernelTiming(this.hp, this.maxHp);
    this.timer -= dt;

    switch (this.mode) {
      case 'hover': {
        const target = player ? clamp(player.x, this.minX, this.maxX) : this.x;
        const vx = clamp((target - this.x) * 2.2, -timing.hoverSpeed, timing.hoverSpeed);
        const bob = Math.sin(time / 260) * 10;
        this.setVelocity(vx, (this.hoverY + bob - this.y) * 4);
        // Phase 2: the shield swaps once more halfway through the hover.
        if (this.enraged && !this.swappedThisHover && this.timer <= timing.hoverMs / 2) {
          this.swappedThisHover = true;
          this.shieldBit = this.shieldBit === 0 ? 1 : 0;
          sfx.play('shield');
        }
        if (this.timer <= 0) {
          this.mode = 'warn';
          this.timer = timing.warnMs;
          this.setVelocity(0, 0);
          sfx.play('shield');
        }
        break;
      }
      case 'warn':
        this.setVelocity(0, Math.sin(time / 60) * 25);
        this.setTint(Math.floor(time / 140) % 2 === 0 ? 0xffffff : 0xff5fa2);
        if (this.timer <= 0) {
          if (this.enraged) this.setTint(0xff9fc0);
          else this.clearTint();
          this.mode = 'slam';
          this.setVelocity(0, timing.slamSpeed);
        }
        break;
      case 'slam':
        this.setVelocityX(0);
        if (this.body.blocked.down) this.impact(timing.stunMs);
        else if (this.y > (this.game.level?.heightPx ?? 9999)) this.startRise();
        break;
      case 'stunned':
        this.setVelocity(0, 0);
        if (this.timer <= 0) this.startRise();
        break;
      case 'rise':
        this.setVelocity(0, -300);
        if (this.y <= this.hoverY) {
          this.mode = 'hover';
          this.timer = timing.hoverMs;
          this.swappedThisHover = false;
        }
        break;
    }

    this.drawFx(time);
  }

  private impact(stunMs: number): void {
    this.mode = 'stunned';
    this.timer = stunMs;
    this.setVelocity(0, 0);
    sfx.play('slam');
    this.game.shake(220, 0.012);
    const floorY = this.body.bottom - 10;
    const x = this.x;
    this.game.spawnShockwave(x - 30, floorY, -1);
    this.game.spawnShockwave(x + 30, floorY, 1);
    if (this.enraged) {
      // A second pair, just late enough that you must jump twice.
      this.scene.time.delayedCall(420, () => {
        if (this.mode === 'dead') return;
        this.game.spawnShockwave(x - 30, floorY, -1);
        this.game.spawnShockwave(x + 30, floorY, 1);
      });
    }
  }

  private startRise(): void {
    this.mode = 'rise';
    if (this.enraged) this.setTint(0xff9fc0);
    else this.clearTint();
    // Each cycle the shield swaps bit: the player has to flip again.
    this.shieldBit = this.shieldBit === 0 ? 1 : 0;
    sfx.play('shield');
  }

  /** A successful stomp. */
  takeHit(time: number): void {
    if (!this.canBeHit(time)) return;
    this.hp -= 1;
    this.invulnUntil = time + 700;
    this.announce();
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () =>
      this.enraged ? this.setTint(0xff9fc0) : this.clearTint(),
    );

    if (this.hp <= 0) {
      this.die();
      return;
    }
    this.callMinion();
    if (!this.enraged && this.hp <= this.maxHp / 2) {
      this.enraged = true;
      this.setTint(0xff9fc0);
      this.game.shake(300, 0.012);
      this.game.flash(160, 255, 95, 162);
      bus.emit('toast', {
        text: 'KERNEL PHASE 2: double shockwaves, and the shield swaps mid-air!',
      });
      bus.emit('boss:hp', { name: 'THE KERNEL · ENRAGED', hp: this.hp, max: this.maxHp });
    }
    this.startRise();
  }

  private callMinion(): void {
    const scene = this.game;
    const side = scene.player && scene.player.x < this.x ? this.maxX : this.minX;
    const x = side;
    const y = this.hoverY;
    // Minions use the bit the shield will have next, so they are real when
    // the player flips to drop the shield... and dangerous.
    const bit: Bit = this.shieldBit === 0 ? 1 : 0;
    const minion =
      this.hp % 2 === 1 ? new Walker(scene, x, y) : new Glitch(scene, x, y, { hop: 2 });
    minion.setPhase(bit);
    scene.glitchTrail(this.x, this.y, x, y);
  }

  private die(): void {
    this.mode = 'dead';
    this.body.enable = false;
    this.fx.clear();
    this.announce();
    sfx.play('bossHit');
    this.game.shake(600, 0.02);
    for (let i = 0; i < 6; i++) {
      this.scene.time.delayedCall(i * 110, () => {
        this.game.burstAt(
          this.x + Phaser.Math.Between(-30, 30),
          this.y + Phaser.Math.Between(-30, 30),
          i % 2 ? 0x3ad8ff : 0xff5fa2,
          14,
        );
      });
    }
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scale: 1.6,
      angle: 25,
      duration: 800,
      delay: 300,
      onComplete: () => {
        this.game.bossDefeated();
        this.destroy();
      },
    });
  }

  private announce(): void {
    bus.emit('boss:hp', {
      name: this.enraged ? 'THE KERNEL · ENRAGED' : 'THE KERNEL',
      hp: Math.max(0, this.hp),
      max: this.maxHp,
    });
  }

  /** Shield ring + the slam column telegraph. */
  private drawFx(time: number): void {
    const g = this.fx;
    g.clear();
    const color = BIT_COLORS[this.shieldBit];

    if (this.mode === 'warn') {
      const floor = this.game.level?.heightPx ?? GAME.HEIGHT;
      g.fillStyle(0xff5fa2, 0.16);
      g.fillRect(this.x - 30, this.y, 60, floor - this.y);
    }

    const up = this.isShieldUp();
    const radius = 44 + Math.sin(time / 180) * 2;
    if (up) {
      g.lineStyle(4, color, 0.9);
      g.strokeCircle(this.x, this.y, radius);
      g.lineStyle(10, color, 0.15);
      g.strokeCircle(this.x, this.y, radius + 4);
    } else {
      // Shield down: a broken, dashed ring.
      g.lineStyle(2, color, 0.5);
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2 + time / 900;
        g.beginPath();
        g.arc(this.x, this.y, radius, a, a + 0.25);
        g.strokePath();
      }
    }
    // The shield's bit glyph floats above.
    g.fillStyle(color, up ? 1 : 0.4);
    g.fillRoundedRect(this.x - 9, this.y - 64, 18, 18, 4);
  }
}
