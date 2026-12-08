import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { createGameTextures } from '@/core/textures';
import { probeOracle } from '@/ai/oracle';
import { PLAYER_SPEC } from '@/content/player';
import { save } from '@/systems/SaveManager';
import { settings } from '@/systems/Settings';
import { unlockSignals } from '@/systems/Achievements';
import { sfx } from '@/systems/Sfx';
import { openSettings } from '@/scenes/SettingsScene';
import { decodeTo } from '@/scenes/OverlayScene';
import { passphraseTyped } from '@/utils/codebook';
import { Button } from '@/ui/Button';
import { frostPanel, UI } from '@/ui/frost';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    // Optional AI: one quick, non-blocking reachability check. Offline is fine.
    void probeOracle();
    this.scene.launch(SCENES.OVERLAY);
    this.scene.start(SCENES.TITLE);
  }
}

const FOOTER = 'v1.4  ·  Decode December 2026  ·  R twice: reset progress  ·  M: mute';

/**
 * Title: a calm winter night. Aurora, falling snow, and the frozen Signal
 * Tower whose single red light is the only thing that blinks (slowly).
 * Keep "DECODIFY" here: the submission check looks for it.
 */
export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private typed = '';
  private leaving = false;
  private hero!: Phaser.GameObjects.Sprite;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    this.resetArmed = false;
    this.leaving = false;
    this.typed = '';
    const theme = resolveTheme('aurora');
    createBackground(this, theme, GAME.WIDTH);
    this.drawTower(812, 476);

    // Ground.
    for (let x = 0; x < GAME.WIDTH; x += 32) {
      this.add.image(x + 16, GAME.HEIGHT - 16, 'tile-frost');
      this.add.image(x + 16, GAME.HEIGHT - 48, 'tile-snow');
    }

    const cx = 380;
    this.add
      .text(cx, 120, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '96px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1630',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setShadow(0, 8, '#000000', 0, false, true);

    // Subtitle flanked by the two bits.
    this.add
      .text(cx, 190, 'THE FROZEN SIGNAL', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        color: '#bfe3ff',
        stroke: '#0b1630',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.add.image(cx - 150, 190, 'bit0-on').setScale(0.75);
    this.add.image(cx + 150, 190, 'bit1-on').setScale(0.75);

    // One-time typewriter story (no blinking cursor afterwards).
    const story = this.add
      .text(cx, 226, '', {
        fontFamily: GAME.BODY,
        fontSize: '15px',
        color: '#dbe7ff',
        align: 'center',
        lineSpacing: 4,
      })
      .setOrigin(0.5, 0);
    const full =
      'Winter froze the signal into bits. Flip the world between 0 and 1,\nfind the cipher shards, and climb the tower to thaw it.';
    let shown = 0;
    this.time.addEvent({
      delay: 18,
      repeat: full.length - 1,
      callback: () => {
        shown += 1;
        story.setText(full.slice(0, shown));
      },
    });

    new Button(this, cx, 316, 'PLAY', { primary: true, width: 230, onClick: () => this.play() });
    new Button(this, cx, 372, 'SETTINGS', { width: 230, onClick: () => openSettings(this) });

    // Controls strip.
    frostPanel(this, 106, 414, 548, 34, { radius: 17 });
    this.add
      .text(
        380,
        431,
        'A/D move  ·  SPACE jump  ·  E / X flip bit  ·  H hint  ·  ESC pause  ·  O settings',
        {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          color: UI.textCss,
        },
      )
      .setOrigin(0.5);

    this.hero = this.add.sprite(58, GAME.HEIGHT - 80, PLAYER_SPEC.texture, 0).setScale(2);
    if (settings.data.golden) this.hero.setTint(0xffd166);
    this.tweens.add({
      targets: this.hero,
      y: GAME.HEIGHT - 84,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.footer = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 14, FOOTER, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#d6ecff',
        stroke: '#0b1630',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-O', () => openSettings(this));
    // Secret: type the codebook passphrase on the title screen.
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (!/^Key[A-Z]$/.test(event.code)) return;
      const { buffer, matched } = passphraseTyped(this.typed, event.code.slice(3));
      this.typed = buffer;
      if (!matched) return;
      unlockSignals();
      sfx.play('unlock');
      this.hero.setTint(0xffd166);
      this.footer.setText('PASSPHRASE ACCEPTED · Golden Byte unlocked (toggle it in Settings)');
    });
    this.input.keyboard?.on('keydown-M', () => {
      const muted = sfx.toggleMute();
      this.footer.setText(muted ? 'Sound off (M)' : 'Sound on (M)');
    });
  }

  /** The frozen Signal Tower silhouette with one slow red beacon. */
  private drawTower(x: number, groundY: number): void {
    const g = this.add.graphics();
    const height = 300;
    const top = groundY - height;
    const halfBase = 64;
    const halfTop = 12;
    g.lineStyle(4, 0x1b2a4a, 1);
    g.lineBetween(x - halfBase, groundY, x - halfTop, top);
    g.lineBetween(x + halfBase, groundY, x + halfTop, top);
    g.lineStyle(2, 0x22355e, 1);
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
      const y = groundY - height * t;
      const half = halfBase + (halfTop - halfBase) * t;
      const nextHalf = halfBase + (halfTop - halfBase) * (t + 1 / 8);
      g.lineBetween(x - half, y, x + half, y);
      g.lineBetween(x - half, y, x + nextHalf, y - height / 8);
      g.lineBetween(x + half, y, x - nextHalf, y - height / 8);
      // snow on each crossbar
      g.fillStyle(0xe8f4ff, 0.85).fillRoundedRect(x - half, y - 3, half * 2, 4, 2);
    }
    // dish + mast
    g.fillStyle(0x22355e, 1).fillRect(x - 3, top - 40, 6, 40);
    g.fillStyle(0x2c4473, 1)
      .slice(x + 6, top - 20, 22, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340), false)
      .fillPath();
    g.fillStyle(0xe8f4ff, 0.9).fillRoundedRect(x - 14, top - 2, 28, 5, 2);
    // icicles
    g.fillStyle(0xcfe9ff, 0.8);
    for (let i = 0; i < 6; i++) {
      const ix = x - 40 + i * 16;
      g.fillTriangle(ix, groundY - 150, ix + 4, groundY - 150, ix + 2, groundY - 138 - (i % 3) * 4);
    }
    // the beacon: the only blinking thing on the screen, and it is slow
    const light = this.add.circle(x, top - 44, 6, 0xff4d6d, 1);
    const glow = this.add.circle(x, top - 44, 16, 0xff4d6d, 0.25);
    this.tweens.add({
      targets: [light, glow],
      alpha: 0.25,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private play(): void {
    if (this.leaving) return;
    this.leaving = true;
    sfx.play('blip');
    decodeTo(this, SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb3c6');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer.setText(FOOTER).setColor('#d6ecff');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#9ff5d2');
  }
}
