import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { settings } from '@/systems/Settings';
import { sfx } from '@/systems/Sfx';
import { frostPanel, UI } from '@/ui/frost';

/**
 * Always-on top layer:
 *  - a soft, static frost vignette (Settings → Frost vignette)
 *  - calm fade transitions between scenes
 *  - achievement toasts that survive scene changes
 *
 * Nothing here moves on its own, so it never makes the screen shimmer, and
 * it takes no input, so it can never block gameplay.
 */
export class OverlayScene extends Phaser.Scene {
  private vignette!: Phaser.GameObjects.Image;
  private fade!: Phaser.GameObjects.Rectangle;
  private fading = false;
  private toastQueue: Array<{ title: string; description: string }> = [];
  private toastBusy = false;

  constructor() {
    super(SCENES.OVERLAY);
  }

  create(): void {
    this.makeVignette();
    this.vignette = this.add.image(0, 0, 'frost-vignette').setOrigin(0);
    this.fade = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x0a1424, 1)
      .setOrigin(0)
      .setAlpha(0);

    const off = bus.on('achievement:unlocked', ({ title, description }) => {
      this.toastQueue.push({ title, description });
      this.nextToast();
    });
    this.events.once('shutdown', off);
  }

  override update(): void {
    this.vignette.setVisible(settings.data.crt);
  }

  /** Fade to night-blue, run `swap`, fade back in. */
  wipe(swap: () => void): void {
    if (this.fading || settings.data.reduceMotion) {
      swap();
      return;
    }
    this.fading = true;
    this.scene.bringToTop();
    this.tweens.killTweensOf(this.fade);
    this.tweens.add({
      targets: this.fade,
      alpha: 1,
      duration: 140,
      ease: 'Sine.easeIn',
      onComplete: () => {
        swap();
        this.tweens.add({
          targets: this.fade,
          alpha: 0,
          duration: 260,
          delay: 40,
          ease: 'Sine.easeOut',
          onComplete: () => {
            this.fading = false;
          },
        });
      },
    });
  }

  private nextToast(): void {
    if (this.toastBusy) return;
    const next = this.toastQueue.shift();
    if (!next) return;
    this.toastBusy = true;
    this.scene.bringToTop();
    sfx.play('unlock');

    const width = 300;
    const height = 58;
    const bg = frostPanel(this, 0, 0, width, height, { accent: UI.gold, radius: 12 });
    const head = this.add.text(18, 9, `★ ${next.title}`, {
      fontFamily: GAME.FONT,
      fontSize: '17px',
      fontStyle: 'bold',
      color: UI.goldCss,
    });
    const body = this.add.text(18, 32, next.description, {
      fontFamily: GAME.BODY,
      fontSize: '12px',
      color: UI.textCss,
      wordWrap: { width: width - 30 },
    });
    const panel = this.add.container(GAME.WIDTH - width - 14, GAME.HEIGHT + 10, [bg, head, body]);
    this.tweens.add({
      targets: panel,
      y: GAME.HEIGHT - height - 14,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.time.delayedCall(2600, () => {
          this.tweens.add({
            targets: panel,
            alpha: 0,
            duration: 260,
            onComplete: () => {
              panel.destroy();
              this.toastBusy = false;
              this.nextToast();
            },
          });
        });
      },
    });
  }

  /** A soft, cold vignette: darker, bluish corners. Drawn once. */
  private makeVignette(): void {
    if (this.textures.exists('frost-vignette')) return;
    const texture = this.textures.createCanvas('frost-vignette', GAME.WIDTH, GAME.HEIGHT);
    const ctx = texture?.getContext();
    if (!texture || !ctx) return;
    const gradient = ctx.createRadialGradient(
      GAME.WIDTH / 2,
      GAME.HEIGHT / 2,
      GAME.HEIGHT * 0.5,
      GAME.WIDTH / 2,
      GAME.HEIGHT / 2,
      GAME.WIDTH * 0.66,
    );
    gradient.addColorStop(0, 'rgba(4, 10, 24, 0)');
    gradient.addColorStop(1, 'rgba(4, 10, 24, 0.45)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    texture.refresh();
  }
}

/** Switch scenes behind a soft fade (falls back to a plain switch). */
export function decodeTo(scene: Phaser.Scene, key: string, data?: object): void {
  const overlay = scene.scene.get(SCENES.OVERLAY) as OverlayScene | null;
  const go = () => scene.scene.start(key, data);
  if (overlay && overlay.sys.isActive()) overlay.wipe(go);
  else go();
}

/**
 * Put a menu scene (pause, settings, result) above the HUD, while keeping the
 * overlay (vignette, wipes, toasts) above everything.
 */
export function raiseMenu(scene: Phaser.Scene): void {
  scene.scene.bringToTop();
  if (scene.scene.isActive(SCENES.OVERLAY)) scene.scene.bringToTop(SCENES.OVERLAY);
}
