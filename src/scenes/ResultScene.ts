import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { sfx } from '@/systems/Sfx';
import { Button } from '@/ui/Button';
import { frostPanel, UI } from '@/ui/frost';
import { createBackground } from '@/core/background';
import { resolveTheme } from '@/config/theme';
import { decodeTo, raiseMenu } from '@/scenes/OverlayScene';
import { formatTime, spaced } from '@/utils/cipher';
import { RANK_COLORS } from '@/utils/rank';
import { codebookComplete, codebookEntries, PASSPHRASE } from '@/utils/codebook';
import { settings } from '@/systems/Settings';
import { unlockSignals } from '@/systems/Achievements';
import { WORLDS } from '@/levels/worlds';
import type { RunResult } from '@/types';

/** End-of-level / game-over screen, with run stats and the decoded word. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private leaving = false;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.leaving = false;
    raiseMenu(this);
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = complete ? nextLevel(data.levelId) : undefined;
    const best = save.bestFor(data.levelId);
    const total = data.shardsTotal ?? 0;
    const found = data.shardsFound ?? 0;
    const decoded = total > 0 && found === total;

    createBackground(this, resolveTheme(complete ? 'aurora' : 'cave'), GAME.WIDTH);
    frostPanel(this, 110, 24, 740, 470, {
      radius: 24,
      accent: complete ? UI.mint : UI.pink,
      alpha: 0.86,
    }).setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 70, complete ? 'ZONE CLEARED' : 'SIGNAL LOST', {
        fontFamily: GAME.FONT,
        fontSize: '50px',
        fontStyle: 'bold',
        color: complete ? '#c8ffe9' : '#ffc2cf',
        stroke: '#0b1630',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 118, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // The cipher word, letter tiles that flip in one by one.
    if (total > 0 && data.cipher) this.showCipher(data.cipher, decoded, 172);

    const lines = [
      `Coins        ${data.coins}`,
      `Score        ${data.score}`,
      complete ? `Time         ${formatTime(data.timeMs ?? 0)}` : '',
      `Deaths       ${data.deaths ?? 0}`,
      complete ? `Lives left   ${data.lives}` : '',
      complete ? this.echoLine(data) : '',
    ].filter(Boolean);

    this.add
      .text(GAME.WIDTH / 2, 214, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#dbe7ff',
        align: 'left',
        lineSpacing: 4,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      const bestParts = [`${best.score} pts`];
      if (best.rank) bestParts.unshift(`rank ${best.rank}`);
      if (best.timeMs !== undefined) bestParts.push(`⏱ ${formatTime(best.timeMs)}`);
      if (total > 0) bestParts.push(`◆ ${best.shards ?? 0}/${total}`);
      this.add
        .text(GAME.WIDTH / 2, 378, `personal best   ${bestParts.join('  ·  ')}`, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#9fb4cc',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, GAME.WIDTH / 2 - 130, 428, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, GAME.WIDTH / 2 + 130, 428, 'Retry this zone', {
        onClick: () => this.retry(),
      });
    } else if (complete) {
      new Button(this, GAME.WIDTH / 2 - 130, 428, 'Back to zones', {
        primary: true,
        onClick: () => this.toSelect(),
      });
      new Button(this, GAME.WIDTH / 2 + 130, 428, 'Retry this zone', {
        onClick: () => this.retry(),
      });
    } else {
      new Button(this, GAME.WIDTH / 2 - 130, 428, 'Try again', {
        primary: true,
        onClick: () => this.retry(),
      });
      new Button(this, GAME.WIDTH / 2 + 130, 428, 'Back to zones', {
        onClick: () => this.toSelect(),
      });
    }

    if (complete) this.checkPassphrase();
    if (complete && data.rank) this.showRank(data.rank, data.parMs ?? 60_000);

    if (complete && !next && data.levelId === '3-1') {
      this.add
        .text(
          GAME.WIDTH / 2,
          474,
          'The signal thaws. Thank you, Byte.  Try G on the zone screen for a Glitch Room.',
          {
            fontFamily: GAME.FONT,
            fontSize: '15px',
            color: '#7ef2d0',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        complete && next
          ? 'ENTER  next      R  retry      ESC  zones'
          : complete
            ? 'ENTER / ESC  zones      R  retry'
            : 'ENTER / R  try again      ESC  zones',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (complete && next) this.startNext(next.id);
      else if (complete) this.toSelect();
      else this.retry();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
  }

  private showRank(rank: NonNullable<RunResult['rank']>, parMs: number): void {
    const x = GAME.WIDTH / 2 + 290;
    const y = 270;
    this.add
      .text(x, y - 74, 'RANK', { fontFamily: GAME.MONO, fontSize: '14px', color: '#9fb4cc' })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    const letter = this.add
      .text(x, y, rank, {
        fontFamily: GAME.FONT,
        fontSize: '96px',
        fontStyle: 'bold',
        color: RANK_COLORS[rank],
        stroke: '#0b1220',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setScale(2.4)
      .setAlpha(0);
    this.tweens.add({
      targets: letter,
      scale: 1,
      alpha: 1,
      duration: 380,
      delay: 650,
      ease: 'Back.easeOut',
    });
    this.time.delayedCall(700, () => sfx.play(rank === 'S' ? 'decoded' : 'blip'));
    this.add
      .text(x, y + 70, `par ${formatTime(parMs)}`, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
  }

  private echoLine(data: RunResult): string {
    if (data.newEcho && data.echoDeltaMs !== undefined) {
      return `Echo         NEW BEST ${(data.echoDeltaMs / 1000).toFixed(1)}s`;
    }
    if (data.newEcho) return 'Echo         recorded!';
    if (data.echoDeltaMs !== undefined)
      return `Echo         +${(data.echoDeltaMs / 1000).toFixed(1)}s behind`;
    return '';
  }

  /** Decoding the last word completes the codebook and unlocks Golden Byte. */
  private checkPassphrase(): void {
    const entries = codebookEntries(
      WORLDS.flatMap((world) => world.levels),
      (id) => save.bestFor(id)?.cipher,
    );
    if (!codebookComplete(entries) || !unlockSignals()) return;
    this.time.delayedCall(900, () => sfx.play('unlock'));
    this.add
      .text(GAME.WIDTH / 2, 16, ` PASSPHRASE ${PASSPHRASE} DECODED · GOLDEN BYTE UNLOCKED `, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#0b1220',
        backgroundColor: '#ffd166',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);
  }

  private showCipher(word: string, decoded: boolean, y: number): void {
    const letters = word.split('');
    const size = 34;
    const gap = 8;
    const width = letters.length * size + (letters.length - 1) * gap;
    letters.forEach((letter, i) => {
      const x = GAME.WIDTH / 2 - width / 2 + size / 2 + i * (size + gap);
      const found = letter !== '_';
      const tile = this.add
        .rectangle(x, y, size, size + 6, found ? 0x6b3fd6 : 0x1b2430, 1)
        .setStrokeStyle(2, found ? 0xd3bcff : 0x4b5563)
        .setDepth(DEPTH.overlay)
        .setScale(1, 0);
      const text = this.add
        .text(x, y, found ? letter : '?', {
          fontFamily: GAME.MONO,
          fontSize: '22px',
          fontStyle: 'bold',
          color: found ? '#ffffff' : '#4b5563',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setAlpha(0);
      this.tweens.add({ targets: tile, scaleY: 1, duration: 160, delay: 200 + i * 110 });
      this.tweens.add({ targets: text, alpha: 1, duration: 160, delay: 260 + i * 110 });
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        y + 32,
        decoded ? `CIPHER DECODED: ${word}` : `cipher  ${spaced(word)}  ·  find the missing shards`,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: decoded ? '#d3bcff' : '#8fa1b8',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    if (decoded) this.time.delayedCall(250, () => sfx.play('decoded'));
  }

  private startNext(levelId: string): void {
    if (this.leaving) return;
    this.leaving = true;
    gameState.enterLevel(levelId);
    decodeTo(this, SCENES.GAME, { levelId });
  }

  private retry(): void {
    if (this.leaving) return;
    this.leaving = true;
    gameState.startRun(this.result.levelId);
    decodeTo(this, SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    if (this.leaving) return;
    this.leaving = true;
    bus.emit('toast', { text: '' });
    gameState.reset();
    decodeTo(this, SCENES.LEVEL_SELECT);
  }
}
