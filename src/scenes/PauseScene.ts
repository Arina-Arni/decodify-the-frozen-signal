import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { frostPanel, UI } from '@/ui/frost';
import { input } from '@/systems/InputManager';
import { openSettings } from '@/scenes/SettingsScene';
import { raiseMenu } from '@/scenes/OverlayScene';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();
    raiseMenu(this);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050a14, 0.55)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);
    frostPanel(this, GAME.WIDTH / 2 - 190, 70, 380, 380, { radius: 22, accent: UI.ice }).setDepth(
      DEPTH.overlay - 1,
    );

    this.add
      .text(GAME.WIDTH / 2, 132, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1630',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 232, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    });
    new Button(this, GAME.WIDTH / 2, 292, 'Restart level', { onClick: () => this.restart() });
    new Button(this, GAME.WIDTH / 2, 352, 'Settings & assist', {
      onClick: () => openSettings(this),
    });
    new Button(this, GAME.WIDTH / 2, 412, 'Quit to level select', { onClick: () => this.quit() });

    this.add
      .text(
        GAME.WIDTH / 2,
        520,
        'Move A/D ←→    Jump Space/W/Z    Bit Flip E/X/K/Shift    Hint H    Mute M    Tuning ~',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#9fb4cc' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 494, 'ESC / P  resume      R  restart      O  settings      Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
    this.input.keyboard?.on('keydown-O', () => openSettings(this));
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId, mode: 'restart' });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
