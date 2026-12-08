import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface NpcOptions {
  name: string;
  lines: string[];
  /** Optional texture key. Defaults to the built-in robot. */
  texture?: string;
  /** Who this character is, for the AI Oracle prompt ("archivist", "engineer"…). */
  role?: string;
  /** Let the AI Oracle rewrite this NPC's lines (authored lines stay as fallback). */
  oracle?: boolean;
}

/**
 * A friendly NPC with a speech bubble.
 *
 * This is the smallest possible "my own content" example: give it a name and
 * some lines in level JSON and it is alive. See docs/CHALLENGES.md.
 */
export class Npc extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly npcName: string;
  readonly role: string;
  readonly oracle: boolean;
  /** The lines from the level JSON: the offline fallback. */
  readonly authoredLines: string[];
  private lines: string[];
  /** True when the current lines came from the AI Oracle. */
  private fromOracle = false;
  private lineIndex = 0;
  private nextTalkAt = 0;
  private bubble?: Phaser.GameObjects.Text;
  private label: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, options: NpcOptions) {
    super(scene, x, y, options.texture ?? TEX.npc);
    this.npcName = options.name;
    this.role = options.role ?? 'resident';
    this.oracle = options.oracle ?? false;
    this.lines = options.lines.length > 0 ? options.lines : ['...'];
    this.authoredLines = [...this.lines];

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.npcs);
    this.body.setSize(26, 28);
    this.body.setOffset(3, 4);
    scene.groups.npcs.add(this);

    this.label = scene.add
      .text(x, y + 19, this.oracle ? `${this.npcName} ◆` : this.npcName, {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#dbe7ff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.npcs);

    this.once('destroy', () => {
      this.label.destroy();
      this.bubble?.destroy();
    });
  }

  /**
   * Replace the dialogue and restart at the first line.
   *
   * Use this for dynamic dialogue: give the NPC fallback lines in level JSON,
   * then swap in generated lines when (and if) they arrive. See docs/AI.md.
   */
  setLines(lines: string[], fromOracle = false): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.fromOracle = fromOracle;
    this.lineIndex = 0;
  }

  /** Show the next line. Ignored if the player is still reading. */
  talk(time: number): void {
    if (time < this.nextTalkAt) return;
    this.nextTalkAt = time + 1200;

    const line = this.lines[this.lineIndex % this.lines.length];
    this.lineIndex += 1;
    this.showBubble(line);
  }

  private showBubble(line: string): void {
    this.bubble?.destroy();

    const bubble = this.scene.add
      .text(this.x, this.y - 24, this.fromOracle ? `◆ ${line}` : line, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#0d1117',
        // Oracle (AI) lines get a lavender bubble so judges can tell them apart.
        backgroundColor: this.fromOracle ? '#ece2ff' : '#f4f8ff',
        padding: { x: 8, y: 6 },
        align: 'center',
        wordWrap: { width: 200 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.npcs + 1)
      .setAlpha(0);

    this.bubble = bubble;

    this.scene.tweens.add({
      targets: bubble,
      alpha: 1,
      y: bubble.y - 6,
      duration: 140,
      ease: 'Back.easeOut',
    });

    this.scene.time.delayedCall(3600, () => {
      if (this.bubble !== bubble) return;
      this.scene.tweens.add({
        targets: bubble,
        alpha: 0,
        duration: 200,
        onComplete: () => {
          if (this.bubble === bubble) this.bubble = undefined;
          bubble.destroy();
        },
      });
    });
  }
}
