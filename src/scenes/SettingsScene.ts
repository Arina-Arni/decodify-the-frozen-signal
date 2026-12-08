import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { settings } from '@/systems/Settings';
import { sfx } from '@/systems/Sfx';
import { frostPanel, UI } from '@/ui/frost';
import { raiseMenu } from '@/scenes/OverlayScene';

interface Row {
  label: string;
  value: () => string;
  note: string;
  change: () => void;
}

/**
 * Settings and assist options, as an overlay on top of whichever scene opened
 * it (title, zone select or pause). ↑/↓ choose, Enter/Space/←/→ change,
 * Esc/O close.
 */
export class SettingsScene extends Phaser.Scene {
  private from: string = SCENES.TITLE;
  private rows: Row[] = [];
  private texts: Phaser.GameObjects.Text[] = [];
  private noteText!: Phaser.GameObjects.Text;
  private index = 0;

  constructor() {
    super(SCENES.SETTINGS);
  }

  create(data: { from?: string }): void {
    this.from = data.from ?? SCENES.TITLE;
    this.index = 0;
    this.texts = [];
    raiseMenu(this);

    const onOff = (value: boolean) => (value ? 'ON' : 'OFF');
    this.rows = [
      {
        label: 'Game speed (assist)',
        value: () => `${Math.round(settings.data.speed * 100)}%`,
        note: 'Slow the whole game down. Applies from the next level start or restart.',
        change: () => settings.cycleSpeed(),
      },
      {
        label: 'Infinite lives (assist)',
        value: () => onOff(settings.data.infiniteLives),
        note: 'Lives never run out. Checkpoints still matter.',
        change: () => settings.toggle('infiniteLives'),
      },
      {
        label: 'Reduce motion',
        value: () => onOff(settings.data.reduceMotion),
        note: 'No screen shake and no full-screen flashes.',
        change: () => settings.toggle('reduceMotion'),
      },
      {
        label: 'Echo ghost',
        value: () => onOff(settings.data.echo),
        note: 'Race a translucent replay of your best run in each zone.',
        change: () => settings.toggle('echo'),
      },
      {
        label: 'Music',
        value: () => onOff(settings.data.music),
        note: 'Background loop. Sound effects follow the M mute key.',
        change: () => {
          sfx.musicOn = settings.toggle('music');
        },
      },
      {
        label: 'Frost vignette',
        value: () => onOff(settings.data.crt),
        note: 'A soft, cold darkening at the screen edges.',
        change: () => settings.toggle('crt'),
      },
      {
        label: 'Golden Byte skin',
        value: () => (settings.data.goldenUnlocked ? onOff(settings.data.golden) : 'LOCKED'),
        note: settings.data.goldenUnlocked
          ? 'Your reward for decoding the passphrase.'
          : 'Decode every cipher word to learn the passphrase…',
        change: () => settings.toggle('golden'),
      },
    ];

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050a14, 0.75)
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 1);
    frostPanel(this, GAME.WIDTH / 2 - 300, 28, 600, 484, {
      radius: 22,
      accent: UI.ice,
      alpha: 0.92,
    }).setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 70, 'SETTINGS & ASSIST', {
        fontFamily: GAME.FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1630',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.rows.forEach((row, i) => {
      const text = this.add
        .text(GAME.WIDTH / 2, 130 + i * 42, '', {
          fontFamily: GAME.MONO,
          fontSize: '17px',
          color: '#dbe7ff',
          backgroundColor: '#1b2a44',
          padding: { x: 16, y: 7 },
          fixedWidth: 520,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.select(i))
        .on('pointerdown', () => {
          this.select(i);
          this.change();
        });
      this.texts.push(text);
    });

    this.noteText = this.add
      .text(GAME.WIDTH / 2, 130 + this.rows.length * 42 + 4, '', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 30,
        '↑ ↓  choose      ENTER / ← →  change      ESC / O  close',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#c9d6e8',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.refresh();

    const keys = this.input.keyboard;
    keys?.on('keydown-UP', () => this.select(this.index - 1));
    keys?.on('keydown-W', () => this.select(this.index - 1));
    keys?.on('keydown-DOWN', () => this.select(this.index + 1));
    keys?.on('keydown-S', () => this.select(this.index + 1));
    keys?.on('keydown-ENTER', () => this.change());
    keys?.on('keydown-SPACE', () => this.change());
    keys?.on('keydown-LEFT', () => this.change());
    keys?.on('keydown-RIGHT', () => this.change());
    keys?.on('keydown-ESC', () => this.close());
    keys?.on('keydown-O', () => this.close());
  }

  private select(index: number): void {
    this.index = (index + this.rows.length) % this.rows.length;
    sfx.play('blip');
    this.refresh();
  }

  private change(): void {
    this.rows[this.index]?.change();
    sfx.play('coin');
    this.refresh();
  }

  private refresh(): void {
    this.rows.forEach((row, i) => {
      const active = i === this.index;
      const label = `${active ? '▶ ' : '  '}${row.label}`;
      this.texts[i]
        .setText(`${label.padEnd(30, ' ')}${row.value().padStart(7, ' ')}`)
        .setColor(active ? '#ffd166' : '#dbe7ff')
        .setBackgroundColor(active ? '#2a4066' : '#1b2a44');
    });
    this.noteText.setText(this.rows[this.index]?.note ?? '');
  }

  private close(): void {
    this.scene.resume(this.from);
    this.scene.stop();
  }
}

/** Open the settings overlay from any scene (pauses it until closed). */
export function openSettings(scene: Phaser.Scene): void {
  scene.scene.pause();
  scene.scene.launch(SCENES.SETTINGS, { from: scene.scene.key });
}
