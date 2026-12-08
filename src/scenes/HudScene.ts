import Phaser from 'phaser';
import { oracleState } from '@/ai/oracle';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { BIT_COLORS, TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { settings } from '@/systems/Settings';
import { browserStorage, loadGhost } from '@/utils/ghost';
import { TouchControls } from '@/ui/TouchControls';
import { drawFrost, frostPanel, UI } from '@/ui/frost';
import { formatTime, maskedWord, shardSlots, spaced, type ShardSlot } from '@/utils/cipher';
import type { Bit } from '@/types';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 *
 * Layout: three frosted pills along the top (run stats · stage + cipher ·
 * time + lives), a bit pill and an Oracle pill below them, and a frosted toast.
 * Nothing pulses or blinks; values just update.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private deathsText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private cipherText?: Phaser.GameObjects.Text;
  private bitBg?: Phaser.GameObjects.Graphics;
  private bitText?: Phaser.GameObjects.Text;
  private oracleBg!: Phaser.GameObjects.Graphics;
  private oracleText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Container;
  private toastBg!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private corruptionText?: Phaser.GameObjects.Text;
  private bossBar?: {
    frame: Phaser.GameObjects.Graphics;
    fill: Phaser.GameObjects.Rectangle;
    label: Phaser.GameObjects.Text;
  };
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private slots: ShardSlot[] = [];

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string; showHint?: boolean }): void {
    // Scene objects are reused across restarts: drop references to the
    // previous run's (destroyed) optional widgets before building new ones.
    this.cipherText = undefined;
    this.bitBg = undefined;
    this.bitText = undefined;
    this.corruptionText = undefined;
    this.bossBar = undefined;
    this.toastTimer = undefined;
    this.touch = undefined;
    this.unsubscribers = [];
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);
    this.slots = level ? shardSlots(level) : [];

    const label = (x: number, y: number, size: number, color: string) =>
      this.add
        .text(x, y, '', { fontFamily: GAME.FONT, fontSize: `${size}px`, color })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.hud);

    // Left pill: coins · score · deaths.
    frostPanel(this, 10, 8, 236, 40, { radius: 20 }).setDepth(DEPTH.hud - 1);
    this.add.image(32, 28, TEX.coin).setDepth(DEPTH.hud);
    this.coinsText = label(48, 28, 19, '#ffe9a8');
    this.scoreText = label(96, 28, 17, UI.textCss);
    this.deathsText = label(180, 28, 17, '#ffb3c6');

    // Centre pill: stage + cipher word.
    const centerW = 330;
    frostPanel(this, GAME.WIDTH / 2 - centerW / 2, 6, centerW, this.slots.length > 0 ? 50 : 40, {
      radius: 20,
    }).setDepth(DEPTH.hud - 1);
    this.add
      .text(
        GAME.WIDTH / 2,
        this.slots.length > 0 ? 18 : 26,
        level ? `${this.stageLabel(level.id)}  ·  ${level.name}` : '',
        { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffffff' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);
    if (this.slots.length > 0) {
      this.cipherText = this.add
        .text(GAME.WIDTH / 2, 40, '', { fontFamily: GAME.FONT, fontSize: '16px', color: '#d9c7ff' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
    }

    // Right pill: timer (+ echo) · lives · pause.
    frostPanel(this, GAME.WIDTH - 262, 8, 252, 40, { radius: 20 }).setDepth(DEPTH.hud - 1);
    const echo = settings.data.echo ? loadGhost(browserStorage(), this.levelId) : null;
    this.timerText = label(GAME.WIDTH - 244, echo ? 22 : 28, 17, UI.textCss);
    if (echo) {
      label(GAME.WIDTH - 244, 39, 12, UI.mintCss).setText(`echo ${formatTime(echo.timeMs)}`);
    }
    this.livesText = this.add
      .text(GAME.WIDTH - 56, 28, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.add
      .text(GAME.WIDTH - 32, 28, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    // Bit pill: only in levels with Bit Flip blocks.
    const hasBits = level?.map.some((row) =>
      [...row].some((char) => {
        const kind = level.legend[char];
        return kind === 'bit0' || kind === 'bit1';
      }),
    );
    if (hasBits) {
      this.bitBg = this.add.graphics({ x: 10, y: 56 }).setDepth(DEPTH.hud - 1);
      this.bitText = this.add
        .text(80, 72, '', { fontFamily: GAME.FONT, fontSize: '16px', color: '#0b1630' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
      this.setBit(0);
    }

    // Oracle pill (top right, under the stats).
    this.oracleBg = this.add.graphics().setDepth(DEPTH.hud - 1);
    this.oracleText = this.add
      .text(GAME.WIDTH - 24, 72, '', { fontFamily: GAME.FONT, fontSize: '13px', color: UI.subCss })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.setOracle(oracleState() === 'online');

    // Toast: frosted panel sized to its text.
    this.toastBg = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: 600 },
      })
      .setOrigin(0.5);
    this.toast = this.add
      .container(GAME.WIDTH / 2, 140, [this.toastBg, this.toastText])
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.refreshCipher();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('player:died', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('shard:collected', () => this.refreshCipher(true)),
      bus.on('bit:flipped', ({ bit }) => this.setBit(bit)),
      bus.on('ai:status', ({ online }) => this.setOracle(online)),
      bus.on('boss:hp', ({ name, hp, max }) => this.setBoss(name, hp, max)),
      bus.on('corruption:distance', ({ tiles, moving }) => this.setCorruption(tiles, moving)),
    );

    if (data.showHint !== false && level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    this.timerText.setText(formatTime(gameState.levelTimeMs));
  }

  /** Short stage id for the HUD: `2-1`, or `GLITCH` for generated rooms. */
  private stageLabel(id: string): string {
    return id.startsWith('glitch') ? 'GLITCH' : id;
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`${gameState.score}`);
    this.deathsText.setText(`✕ ${gameState.deaths}`);
    if (settings.data.infiniteLives) {
      this.livesText.setText('♥ ∞');
      return;
    }
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private refreshCipher(pop = false): void {
    if (!this.cipherText) return;
    const word = maskedWord(this.slots, gameState.collected);
    this.cipherText.setText(`◆  ${spaced(word)}  ◆`);
    if (pop) {
      // One gentle pop; scaled around its own centre so nothing else moves.
      this.tweens.killTweensOf(this.cipherText);
      this.cipherText.setScale(1);
      this.tweens.add({ targets: this.cipherText, scale: 1.15, duration: 120, yoyo: true });
    }
  }

  private setBit(bit: Bit): void {
    if (!this.bitBg || !this.bitText) return;
    const color = BIT_COLORS[bit];
    this.bitBg.clear();
    this.bitBg.fillStyle(0x000000, 0.2).fillRoundedRect(2, 4, 140, 32, 16);
    this.bitBg.fillStyle(color, 0.92).fillRoundedRect(0, 0, 140, 32, 16);
    this.bitBg.lineStyle(2, 0xffffff, 0.5).strokeRoundedRect(0, 0, 140, 32, 16);
    this.bitText.setText(`BIT ${bit}  ·  E / X`).setPosition(80, 72);
  }

  private setOracle(online: boolean): void {
    this.oracleText
      .setText(online ? '◆ Oracle online' : '◇ Oracle offline · local hints')
      .setColor(online ? UI.mintCss : UI.subCss);
    const w = this.oracleText.width + 24;
    this.oracleBg.clear();
    this.oracleBg.setPosition(GAME.WIDTH - 12 - w, 58);
    drawFrost(this.oracleBg, w, 28, { radius: 14 });
  }

  private setCorruption(tiles: number, moving: boolean): void {
    if (!this.corruptionText) {
      this.corruptionText = this.add
        .text(GAME.WIDTH / 2, 74, '', {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          color: '#ffd1e6',
          backgroundColor: '#3a0d52cc',
          padding: { x: 12, y: 4 },
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.hud);
    }
    const danger = tiles < 6;
    const bar = '█'.repeat(Math.min(12, Math.ceil(tiles / 2))).padEnd(12, '·');
    this.corruptionText
      .setText(`${moving ? 'CORRUPTION' : 'CORE UNSTABLE'}  ${bar}  ${tiles}m`)
      .setColor(danger ? '#ff5fa2' : '#ffd1e6');
  }

  private setBoss(name: string, hp: number, max: number): void {
    const width = 320;
    if (this.bossBar) this.bossBar.label.setText(name);
    if (!this.bossBar) {
      const y = 108;
      const frame = frostPanel(this, GAME.WIDTH / 2 - width / 2 - 8, y - 10, width + 16, 20, {
        radius: 10,
        accent: UI.pink,
      }).setDepth(DEPTH.hud);
      const fill = this.add
        .rectangle(GAME.WIDTH / 2 - width / 2, y, width, 10, UI.pink, 1)
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.hud);
      const label = this.add
        .text(GAME.WIDTH / 2, y - 22, name, {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          color: '#ffd1e6',
          stroke: '#0b1630',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud);
      this.bossBar = { frame, fill, label };
    }
    const ratio = max > 0 ? Math.max(0, hp) / max : 0;
    this.tweens.add({
      targets: this.bossBar.fill,
      displayWidth: Math.max(0.001, width * ratio),
      duration: 250,
    });
    if (hp <= 0) {
      this.tweens.add({
        targets: [this.bossBar.frame, this.bossBar.fill, this.bossBar.label],
        alpha: 0,
        delay: 600,
        duration: 500,
      });
    }
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toastTimer?.remove();
    if (!text) {
      this.toast.setAlpha(0);
      return;
    }
    this.toastText.setText(text);
    const w = Math.min(660, this.toastText.width + 40);
    const h = this.toastText.height + 22;
    this.toastBg.setPosition(-w / 2, -h / 2);
    drawFrost(this.toastBg, w, h, { radius: Math.min(18, h / 2), alpha: 0.9 });
    this.toast.setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
