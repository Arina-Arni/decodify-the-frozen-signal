import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { PLAYER_SPEC } from '@/content/player';
import { buildGlitchRoom } from '@/ai/glitchRoom';
import { WORLDS, registerLevel } from '@/levels/worlds';
import { decodeTo } from '@/scenes/OverlayScene';
import { openSettings } from '@/scenes/SettingsScene';
import { ACHIEVEMENTS, achievements, unlockSignals } from '@/systems/Achievements';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { settings } from '@/systems/Settings';
import { sfx } from '@/systems/Sfx';
import { formatTime, maskedWord, shardSlots, spaced } from '@/utils/cipher';
import {
  codebookComplete,
  codebookEntries,
  passphraseProgress,
  PASSPHRASE,
} from '@/utils/codebook';
import { browserStorage, loadGhost } from '@/utils/ghost';
import { RANK_COLORS } from '@/utils/rank';
import { crystalPoints, frostPanel, UI } from '@/ui/frost';
import type { LevelDef } from '@/types';

/** One zone on the map. `cards` keeps its old name for tools and tests. */
interface Card {
  level: LevelDef;
  locked: boolean;
  x: number;
  y: number;
  ring: Phaser.GameObjects.Polygon;
}

/** World accent colours (W1 cyan, W2 pink, W3 gold). */
const WORLD_COLORS: Record<number, number> = { 1: 0x3ad8ff, 2: 0xff5fa2, 3: 0xffd166 };

/** Node positions on the circuit board, in zone order (snake layout). */
const NODE_SLOTS: Array<[number, number]> = [
  [80, 150],
  [210, 150],
  [340, 150],
  [470, 150],
  [470, 290],
  [340, 290],
  [210, 290],
  [80, 290],
];

/** The Glitch Room sits off the main path, bottom-left. */
const GLITCH_SLOT: [number, number] = [80, 400];

/**
 * The zone map: a circuit board of zone nodes joined by traces. Byte walks
 * between nodes; the panel on the right decodes the selected zone's data.
 *
 * Keys: ← → / ↑ ↓ / A D select · ENTER play · 1-9 quick play · U unlock all
 * (judges) · G glitch room · C codebook · T trophies · O settings · ESC back.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private generating = false;
  private leaving = false;
  private glitchStatus?: Phaser.GameObjects.Text;
  private codebook?: Phaser.GameObjects.Container;
  private trophies?: Phaser.GameObjects.Container;
  private panel?: Phaser.GameObjects.Container;
  private avatar!: Phaser.GameObjects.Sprite;
  private pulses!: Phaser.GameObjects.Graphics;
  private pulseT = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.generating = false;
    this.leaving = false;
    this.codebook = undefined;
    this.trophies = undefined;
    this.panel = undefined;

    createBackground(this, resolveTheme('aurora'), GAME.WIDTH);

    this.add.text(30, 20, 'SIGNAL MAP', {
      fontFamily: GAME.FONT,
      fontSize: '40px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#0b1630',
      strokeThickness: 8,
    });
    this.add.text(34, 68, 'Clear a zone to send the thaw down the line.', {
      fontFamily: GAME.BODY,
      fontSize: '14px',
      color: UI.subCss,
    });

    // Board backdrop: one calm sheet of frosted glass.
    frostPanel(this, 24, 96, 572, 360, { radius: 18 });

    const levels = WORLDS.flatMap((world) => world.levels);
    this.drawTraces(levels);
    this.pulses = this.add.graphics();

    levels.forEach((level, index) => this.createNode(level, index));
    this.createGlitchNode(levels.length);

    this.avatar = this.add
      .sprite(0, 0, PLAYER_SPEC.texture, 0)
      .setScale(1.5)
      .setDepth(DEPTH.player);
    if (settings.data.golden) this.avatar.setTint(0xffd166);
    this.avatar.play('player-idle');

    frostPanel(this, 24, 496, 912, 32, { radius: 16 });
    this.add
      .text(
        GAME.WIDTH / 2,
        512,
        '←→ select   ENTER play   1-9 quick   U unlock all   G glitch   C codebook   T trophies   O settings   ESC back',
        { fontFamily: GAME.FONT, fontSize: '13px', color: UI.textCss },
      )
      .setOrigin(0.5);
    this.add.text(
      34,
      464,
      `CODEBOOK  ${spaced(passphraseProgress(this.codebookEntries()))}        TROPHIES  ${achievements.count}/${ACHIEVEMENTS.length}`,
      {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#e3d6ff',
        stroke: '#0b1630',
        strokeThickness: 4,
      },
    );

    const start = Math.min(this.firstUnplayedIndex(), Math.max(0, this.cards.length - 1));
    this.select(start, false);

    const keys = this.input.keyboard;
    keys?.on('keydown-LEFT', () => this.move(-1));
    keys?.on('keydown-RIGHT', () => this.move(1));
    keys?.on('keydown-UP', () => this.move(-1));
    keys?.on('keydown-DOWN', () => this.move(1));
    keys?.on('keydown-A', () => this.move(-1));
    keys?.on('keydown-D', () => this.move(1));
    keys?.on('keydown-ENTER', () => this.startSelected());
    keys?.on('keydown-SPACE', () => this.startSelected());
    keys?.on('keydown-C', () => this.toggleCodebook());
    keys?.on('keydown-T', () => this.toggleTrophies());
    keys?.on('keydown-O', () => {
      if (!this.overlayOpen()) openSettings(this);
    });
    // Judge shortcut: unlock every registered level. Keep this working.
    keys?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    keys?.on('keydown-G', () => void this.startGlitchRoom());
    keys?.on('keydown-ESC', () => {
      if (this.codebook) this.toggleCodebook();
      else if (this.trophies) this.toggleTrophies();
      else if (!this.leaving) {
        this.leaving = true;
        decodeTo(this, SCENES.TITLE);
      }
    });
    keys?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match || this.overlayOpen()) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  override update(_time: number, delta: number): void {
    // Data pulses running along unlocked traces.
    this.pulseT = (this.pulseT + delta / 2600) % 1;
    const g = this.pulses;
    g.clear();
    for (let i = 0; i < this.cards.length - 1; i++) {
      const a = this.cards[i];
      const b = this.cards[i + 1];
      if (b.locked) continue;
      const t = (this.pulseT + i * 0.17) % 1;
      const [x, y] = this.alongTrace(a, b, t);
      g.fillStyle(0xe8f4ff, 0.75).fillCircle(x, y, 2.5);
    }
  }

  private overlayOpen(): boolean {
    return Boolean(this.codebook || this.trophies);
  }

  private codebookEntries() {
    return codebookEntries(
      WORLDS.flatMap((world) => world.levels),
      (id) => save.bestFor(id)?.cipher,
    );
  }

  /** Default selection: the first unlocked level without a best yet. */
  private firstUnplayedIndex(): number {
    const index = this.cards.findIndex((card) => !card.locked && !save.bestFor(card.level.id));
    return index >= 0 ? index : 0;
  }

  /* ------------------------------------------------------------- board */

  private slot(index: number): [number, number] {
    return NODE_SLOTS[index] ?? [80 + (index % 4) * 130, 150 + Math.floor(index / 4) * 130];
  }

  /** Right-angle circuit routing between two nodes. */
  private alongTrace(
    a: { x: number; y: number },
    b: { x: number; y: number },
    t: number,
  ): [number, number] {
    const midX = a.y === b.y ? b.x : a.x;
    const legs: Array<[number, number, number, number]> =
      a.y === b.y
        ? [[a.x, a.y, b.x, b.y]]
        : [
            [a.x, a.y, midX, (a.y + b.y) / 2],
            [midX, (a.y + b.y) / 2, b.x, b.y],
          ];
    const lengths = legs.map(([x1, y1, x2, y2]) => Math.hypot(x2 - x1, y2 - y1));
    const total = lengths.reduce((sum, l) => sum + l, 0);
    let d = t * total;
    for (let i = 0; i < legs.length; i++) {
      if (d <= lengths[i] || i === legs.length - 1) {
        const [x1, y1, x2, y2] = legs[i];
        const f = lengths[i] === 0 ? 0 : Math.min(1, d / lengths[i]);
        return [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f];
      }
      d -= lengths[i];
    }
    return [b.x, b.y];
  }

  private drawTraces(levels: LevelDef[]): void {
    const g = this.add.graphics();
    for (let i = 0; i < levels.length - 1; i++) {
      const [ax, ay] = this.slot(i);
      const [bx, by] = this.slot(i + 1);
      const powered = save.isUnlocked(levels[i + 1].id);
      const color = WORLD_COLORS[levels[i + 1].world] ?? 0x3ad8ff;
      g.lineStyle(powered ? 4 : 2, powered ? color : 0x3b4d6b, powered ? 0.6 : 0.7);
      g.beginPath();
      g.moveTo(ax, ay);
      if (ay !== by) g.lineTo(ax, (ay + by) / 2).lineTo(bx, (ay + by) / 2);
      g.lineTo(bx, by);
      g.strokePath();
    }
    // Dashed side-branch to the Glitch Room.
    const [gx, gy] = GLITCH_SLOT;
    const [lx, ly] = this.slot(levels.length - 1);
    g.lineStyle(2, 0xff5fa2, 0.55);
    const steps = 10;
    for (let i = 0; i < steps; i += 2) {
      const t1 = 0.2 + (i / steps) * 0.6;
      const t2 = 0.2 + ((i + 1) / steps) * 0.6;
      g.lineBetween(
        lx + (gx - lx) * t1,
        ly + (gy - ly) * t1,
        lx + (gx - lx) * t2,
        ly + (gy - ly) * t2,
      );
    }
  }

  private createNode(level: LevelDef, index: number): void {
    const [x, y] = this.slot(index);
    const locked = !save.isUnlocked(level.id);
    const best = save.bestFor(level.id);
    const color = WORLD_COLORS[level.world] ?? 0x3ad8ff;
    const cleared = Boolean(best);

    // Each zone is an ice crystal: filled with its world colour once cleared.
    const ring = this.add
      .polygon(x, y, crystalPoints(34), 0x000000, 0)
      .setStrokeStyle(3, UI.gold, 0)
      .setDepth(DEPTH.items);
    this.add
      .polygon(
        x,
        y,
        crystalPoints(26),
        locked ? 0x16213a : cleared ? color : 0x15233b,
        locked ? 0.9 : cleared ? 0.85 : 0.95,
      )
      .setStrokeStyle(3, locked ? 0x3b4d6b : color, 1);
    this.add
      .text(x, y, locked ? '-' : level.id, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: locked ? UI.dimCss : cleared ? '#0b1630' : '#ffffff',
      })
      .setOrigin(0.5);
    this.add
      .text(x, y + 34, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: locked ? UI.dimCss : UI.textCss,
        stroke: '#0b1630',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0);
    if (best?.rank) {
      this.add
        .text(x + 24, y - 24, best.rank, {
          fontFamily: GAME.FONT,
          fontSize: '17px',
          fontStyle: 'bold',
          color: RANK_COLORS[best.rank],
          stroke: '#0b1630',
          strokeThickness: 4,
        })
        .setOrigin(0.5);
    }

    const hit = this.add.zone(x, y, 64, 64).setInteractive({ useHandCursor: true });
    const cardIndex = this.cards.length;
    hit.on('pointerover', () => this.select(cardIndex));
    hit.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, locked, x, y, ring });
  }

  private createGlitchNode(_index: number): void {
    const [x, y] = GLITCH_SLOT;
    this.add.polygon(x, y, crystalPoints(24), 0x2a0f2e, 0.95).setStrokeStyle(3, UI.pink, 1);
    this.add
      .zone(x, y, 56, 56)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => void this.startGlitchRoom());
    this.add
      .text(x, y, 'G', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: UI.pinkCss,
      })
      .setOrigin(0.5);
    this.add.text(x + 36, y - 20, 'GLITCH ROOM  ·  G', {
      fontFamily: GAME.FONT,
      fontSize: '16px',
      color: '#ff9fc0',
    });
    this.glitchStatus = this.add.text(x + 36, y + 2, 'a new generated zone every day', {
      fontFamily: GAME.BODY,
      fontSize: '12px',
      color: UI.subCss,
    });
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const c = 14;
    g.lineStyle(3, color, 1);
    g.beginPath();
    g.moveTo(x, y + c)
      .lineTo(x, y)
      .lineTo(x + c, y);
    g.moveTo(x + w - c, y)
      .lineTo(x + w, y)
      .lineTo(x + w, y + c);
    g.moveTo(x + w, y + h - c)
      .lineTo(x + w, y + h)
      .lineTo(x + w - c, y + h);
    g.moveTo(x + c, y + h)
      .lineTo(x, y + h)
      .lineTo(x, y + h - c);
    g.strokePath();
  }

  /* ------------------------------------------------------------ panel */

  private showPanel(card: Card): void {
    this.panel?.destroy();
    const level = card.level;
    const best = save.bestFor(level.id);
    const slots = shardSlots(level);
    const color = WORLD_COLORS[level.world] ?? 0x3ad8ff;
    const css = `#${color.toString(16).padStart(6, '0')}`;
    const x = 616;
    const y = 96;
    const w = 320;
    const h = 360;

    const g = frostPanel(this, x, y, w, h, { radius: 18, accent: color });

    const difficulty = Math.max(1, Math.min(5, level.difficulty ?? 1));
    const stars = '★'.repeat(difficulty) + '☆'.repeat(5 - difficulty);
    const word = best?.cipher ?? maskedWord(slots, new Set());
    const echo = loadGhost(browserStorage(), level.id);
    const rows: Array<[string, string]> = [
      ['DIFFICULTY', stars],
      ['PAR', formatTime((level.par ?? 60) * 1000)],
      ['BEST TIME', best?.timeMs !== undefined ? formatTime(best.timeMs) : '--:--.--'],
      ['BEST RANK', best?.rank ?? '-'],
      ['SHARDS', `${best?.shards ?? 0}/${slots.length}   ${spaced(word)}`],
      ['ECHO', echo ? formatTime(echo.timeMs) : 'none yet'],
    ];

    const items: Phaser.GameObjects.GameObject[] = [
      g,
      this.add.text(x + 20, y + 16, `ZONE ${level.id}  ·  WORLD ${level.world}`, {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: css,
      }),
      this.add.text(x + 20, y + 36, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffffff',
      }),
      this.add.text(x + 20, y + 78, level.story ?? '', {
        fontFamily: GAME.BODY,
        fontSize: '13px',
        color: UI.subCss,
        wordWrap: { width: w - 40 },
      }),
    ];
    rows.forEach(([label, value], i) => {
      const ry = y + 128 + i * 28;
      items.push(
        this.add.text(x + 20, ry, label, {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          color: UI.dimCss,
        }),
        this.add.text(x + 132, ry, value, {
          fontFamily: label === 'DIFFICULTY' ? GAME.BODY : GAME.FONT,
          fontSize: '15px',
          color: label === 'BEST RANK' && best?.rank ? RANK_COLORS[best.rank] : UI.textCss,
        }),
      );
    });
    const status = this.add.text(
      x + w / 2,
      y + h - 34,
      card.locked ? 'Locked: clear the previous zone' : 'ENTER  to play this zone',
      {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: card.locked ? '#e8a0a0' : UI.mintCss,
      },
    );
    status.setOrigin(0.5, 0);
    items.push(status);

    this.panel = this.add.container(0, 0, items);
  }

  /* ---------------------------------------------------------- overlays */

  /** The codebook: every zone's best decoded word, and the passphrase they spell. */
  private toggleCodebook(): void {
    if (this.trophies) return;
    if (this.codebook) {
      this.codebook.destroy();
      this.codebook = undefined;
      return;
    }
    sfx.play('blip');
    const entries = this.codebookEntries();
    const progress = passphraseProgress(entries);
    const complete = codebookComplete(entries);
    if (complete && unlockSignals()) sfx.play('unlock');

    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050a14, 0.55).setOrigin(0),
      frostPanel(this, GAME.WIDTH / 2 - 310, 50, 620, 420, {
        radius: 20,
        accent: 0xb28dff,
        alpha: 0.95,
      }),
      this.add
        .text(GAME.WIDTH / 2, 76, 'CODEBOOK', {
          fontFamily: GAME.FONT,
          fontSize: '30px',
          fontStyle: 'bold',
          color: '#d3bcff',
        })
        .setOrigin(0.5),
      this.add
        .text(
          GAME.WIDTH / 2,
          106,
          'Decoded words, zone by zone. Their first letters form the key.',
          {
            fontFamily: GAME.FONT,
            fontSize: '13px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5),
    ];
    entries.forEach((entry, i) => {
      const y = 140 + i * 32;
      items.push(
        this.add
          .text(GAME.WIDTH / 2 - 250, y, `${entry.levelId}  ${entry.name}`, {
            fontFamily: GAME.MONO,
            fontSize: '15px',
            color: '#dbe7ff',
          })
          .setOrigin(0, 0.5),
        this.add
          .text(GAME.WIDTH / 2 + 250, y, spaced(entry.word), {
            fontFamily: GAME.MONO,
            fontSize: '18px',
            fontStyle: 'bold',
            color: entry.decoded ? '#7ef2d0' : '#56657a',
          })
          .setOrigin(1, 0.5),
      );
    });
    const keyY = 140 + entries.length * 32 + 16;
    items.push(
      this.add
        .text(GAME.WIDTH / 2, keyY, `KEY   ${spaced(progress)}`, {
          fontFamily: GAME.MONO,
          fontSize: '22px',
          fontStyle: 'bold',
          color: complete ? '#ffd166' : '#d3bcff',
        })
        .setOrigin(0.5),
      this.add
        .text(
          GAME.WIDTH / 2,
          keyY + 30,
          complete
            ? `${PASSPHRASE}: Golden Byte unlocked! Toggle it in O settings.`
            : 'Find every shard in a zone to decode its word.   C / ESC close',
          { fontFamily: GAME.FONT, fontSize: '13px', color: complete ? '#ffd166' : '#9fb4cc' },
        )
        .setOrigin(0.5),
    );
    this.codebook = this.add.container(0, 0, items).setDepth(DEPTH.overlay);
  }

  /** Trophies: every achievement, locked or not. */
  private toggleTrophies(): void {
    if (this.codebook) return;
    if (this.trophies) {
      this.trophies.destroy();
      this.trophies = undefined;
      return;
    }
    sfx.play('blip');
    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050a14, 0.55).setOrigin(0),
      frostPanel(this, GAME.WIDTH / 2 - 380, 20, 760, 480, {
        radius: 20,
        accent: UI.gold,
        alpha: 0.95,
      }),
      this.add
        .text(GAME.WIDTH / 2, 50, `TROPHIES  ${achievements.count}/${ACHIEVEMENTS.length}`, {
          fontFamily: GAME.FONT,
          fontSize: '28px',
          fontStyle: 'bold',
          color: '#ffd166',
        })
        .setOrigin(0.5),
    ];
    ACHIEVEMENTS.forEach((a, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = GAME.WIDTH / 2 - 360 + col * 365;
      const y = 86 + row * 58;
      const got = achievements.has(a.id);
      items.push(
        this.add.text(x, y, `${got ? '★' : '☆'} ${a.title}`, {
          fontFamily: GAME.MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: got ? '#ffd166' : '#56657a',
        }),
        this.add.text(x + 24, y + 22, a.description, {
          fontFamily: GAME.FONT,
          fontSize: '12px',
          color: got ? '#dbe7ff' : '#64748b',
          wordWrap: { width: 330 },
        }),
      );
    });
    items.push(
      this.add
        .text(GAME.WIDTH / 2, 488, 'T / ESC close', {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#9fb4cc',
        })
        .setOrigin(0.5),
    );
    this.trophies = this.add.container(0, 0, items).setDepth(DEPTH.overlay);
  }

  /* ------------------------------------------------------- navigation */

  private select(index: number, animate = true): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    const card = this.cards[this.selected];
    this.cards.forEach((c, i) => {
      c.ring.setStrokeStyle(3, UI.gold, i === this.selected ? 1 : 0);
    });
    const targetY = card.y - 40;
    this.tweens.killTweensOf(this.avatar);
    if (!animate || !this.avatar.visible) {
      this.avatar.setPosition(card.x, targetY);
    } else {
      this.avatar.setFlipX(card.x < this.avatar.x);
      this.avatar.play('player-run', true);
      this.tweens.add({
        targets: this.avatar,
        x: card.x,
        y: targetY,
        duration: 220,
        ease: 'Sine.easeInOut',
        onComplete: () => this.avatar.play('player-idle', true),
      });
    }
    this.showPanel(card);
  }

  private move(delta: number): void {
    if (this.overlayOpen()) return;
    this.select(this.selected + delta);
    sfx.play('blip');
  }

  private startSelected(): void {
    if (this.overlayOpen() || this.leaving) return;
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      sfx.play('deny');
      this.cameras.main.shake(120, 0.004);
      return;
    }

    this.leaving = true;
    gameState.startRun(card.level.id);
    decodeTo(this, SCENES.GAME, { levelId: card.level.id });
  }

  private async startGlitchRoom(): Promise<void> {
    if (this.generating || this.overlayOpen() || this.leaving) return;
    this.generating = true;
    sfx.play('blip');
    this.glitchStatus?.setText('decoding a new zone…').setColor('#ffe9a8');

    const { level, source } = await buildGlitchRoom();
    if (!this.scene.isActive()) return;

    registerLevel(level);
    this.glitchStatus
      ?.setText(
        source === 'oracle' ? '◆ Oracle designed this zone' : 'procedural zone (offline seed)',
      )
      .setColor(source === 'oracle' ? '#7ef2d0' : '#d3bcff');

    this.time.delayedCall(350, () => {
      this.leaving = true;
      gameState.startRun(level.id);
      decodeTo(this, SCENES.GAME, { levelId: level.id });
    });
  }
}
