import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { drawFrost, UI } from '@/ui/frost';

export interface ButtonOptions {
  width?: number;
  height?: number;
  primary?: boolean;
  /** Draw depth; defaults above overlay panels so buttons are never dimmed. */
  depth?: number;
  onClick: () => void;
}

/**
 * A frosted-glass pill button. The primary action carries a mint accent.
 * Hover only brightens the edge: no movement, no blinking.
 */
export class Button extends Phaser.GameObjects.Container {
  private glass: Phaser.GameObjects.Graphics;
  private labelText: Phaser.GameObjects.Text;
  private readonly bw: number;
  private readonly bh: number;
  private readonly primary: boolean;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string, options: ButtonOptions) {
    super(scene, x, y);

    this.bw = options.width ?? 240;
    this.bh = options.height ?? 46;
    this.primary = options.primary ?? false;

    this.glass = scene.add.graphics({ x: -this.bw / 2, y: -this.bh / 2 });
    this.labelText = scene.add
      .text(0, 0, label, {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: this.primary ? UI.mintCss : UI.textCss,
      })
      .setOrigin(0.5);

    this.add([this.glass, this.labelText]);
    this.setSize(this.bw, this.bh);
    this.setInteractive({ useHandCursor: true });
    this.setSelected(false);

    this.on('pointerover', () => this.setSelected(true));
    this.on('pointerout', () => this.setSelected(false));
    this.on('pointerdown', () => options.onClick());

    this.setDepth(options.depth ?? DEPTH.overlay);
    scene.add.existing(this);
  }

  setSelected(selected: boolean): void {
    drawFrost(this.glass, this.bw, this.bh, {
      radius: this.bh / 2,
      accent: this.primary ? UI.mint : selected ? UI.ice : undefined,
      active: selected || this.primary,
    });
    this.labelText.setColor(selected ? '#ffffff' : this.primary ? UI.mintCss : UI.textCss);
  }
}
