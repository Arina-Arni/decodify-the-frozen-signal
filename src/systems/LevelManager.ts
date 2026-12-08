import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { groundTextures, resolveTheme } from '@/config/theme';
import { createEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { tileCenter, type Rect } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { Bit, LevelDef, TileKind } from '@/types';

/** Data key under which every spawned level object stores its JSON index. */
export const OBJECT_INDEX = 'objectIndex';

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles (themed: grass, snow or circuit)
 *  - build *merged* static bodies for solid, one-way and Bit Flip runs
 *  - place objects through the entity registry (skipping taken pickups)
 *  - answer `isSolidAt()` for enemies and other systems
 *
 * It knows nothing about the player, HUD, or scoring.
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;
  /** Bit Flip bodies, indexed by the bit that makes them solid. */
  readonly bits: [Phaser.Physics.Arcade.StaticGroup, Phaser.Physics.Arcade.StaticGroup];

  goal?: Goal;
  /** True when the map contains any Bit Flip tiles. */
  hasBits = false;
  /** The world's current bit: blocks of this kind are solid. */
  activeBit: Bit = 0;

  private solidGrid = new Set<string>();
  private bitGrid: [Set<string>, Set<string>] = [new Set(), new Set()];
  private bitImages: [Phaser.GameObjects.Image[], Phaser.GameObjects.Image[]] = [[], []];
  private bitRectList: [Rect[], Rect[]] = [[], []];
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
    this.bits = [scene.physics.add.staticGroup(), scene.physics.add.staticGroup()];
  }

  /**
   * @param skip object indices not to spawn (pickups taken before the
   *             active checkpoint).
   */
  build(skip: ReadonlySet<number> = new Set()): void {
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects(skip);
    this.applyBitVisuals(false);

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    const key = `${col},${row}`;
    return this.solidGrid.has(key) || this.bitGrid[this.activeBit].has(key);
  }

  /** Is this tile empty space a body could stand in (not solid, not an active bit)? */
  isOpenTile(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= this.widthTiles || row >= this.heightTiles) return false;
    const key = `${col},${row}`;
    return !this.solidGrid.has(key) && !this.bitGrid[this.activeBit].has(key);
  }

  /** Pixel rectangles of the Bit Flip runs that are solid when `bit` is active. */
  bitRects(bit: Bit): readonly Rect[] {
    return this.bitRectList[bit];
  }

  /** Switch the world bit and redraw the blocks. Colliders are the scene's job. */
  setActiveBit(bit: Bit): void {
    if (this.activeBit === bit) return;
    this.activeBit = bit;
    this.applyBitVisuals(true);
  }

  /** Every object spawned from the level JSON (alive or not). */
  get objects(): readonly Phaser.GameObjects.GameObject[] {
    return this.spawned;
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    const ground = groundTextures(resolveTheme(this.def.theme));

    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            const exposedTop = this.kindAt(x, y - 1) !== 'solid';
            this.scene.add
              .image(px, py, exposedTop ? ground.top : ground.fill)
              .setDepth(DEPTH.tiles);
            break;
          }
          case 'oneway':
            this.scene.add.image(px, py, ground.oneway).setDepth(DEPTH.oneway);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
          case 'bit0':
          case 'bit1': {
            const bit: Bit = kind === 'bit0' ? 0 : 1;
            this.hasBits = true;
            this.bitGrid[bit].add(`${x},${y}`);
            const image = this.scene.add.image(px, py, TEX.bit0On).setDepth(DEPTH.tiles + 2);
            this.bitImages[bit].push(image);
            break;
          }
        }
      }
    }
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', this.solids, false);
      this.buildRunsInRow(y, 'oneway', this.oneways, true);
      this.buildRunsInRow(y, 'bit0', this.bits[0], false);
      this.buildRunsInRow(y, 'bit1', this.bits[1], false);
    }
  }

  private buildRunsInRow(
    y: number,
    kind: TileKind,
    group: Phaser.Physics.Arcade.StaticGroup,
    oneWay: boolean,
  ): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        // Only the top face collides: jump up through it, stand on top.
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
      }
      group.add(rect);

      if (kind === 'bit0' || kind === 'bit1') {
        this.bitRectList[kind === 'bit0' ? 0 : 1].push({
          left: cx - width / 2,
          right: cx + width / 2,
          top: cy - this.tileSize / 2,
          bottom: cy + this.tileSize / 2,
        });
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private applyBitVisuals(animate: boolean): void {
    const textures = [
      [TEX.bit0On, TEX.bit0Off],
      [TEX.bit1On, TEX.bit1Off],
    ] as const;

    ([0, 1] as const).forEach((bit) => {
      const solid = bit === this.activeBit;
      for (const image of this.bitImages[bit]) {
        image.setTexture(solid ? textures[bit][0] : textures[bit][1]);
        image.setDepth(solid ? DEPTH.tiles + 2 : DEPTH.tiles - 1);
        if (animate && solid) {
          image.setScale(0.7);
          this.scene.tweens.add({
            targets: image,
            scale: 1,
            duration: 160,
            ease: 'Back.easeOut',
          });
        } else {
          image.setScale(1);
        }
      }
    });
  }

  private spawnObjects(skip: ReadonlySet<number>): void {
    (this.def.objects ?? []).forEach((spec, index) => {
      if (skip.has(index)) return;

      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
        tileX: spec.x,
        tileY: spec.y,
        index,
      };

      const object = createEntity(this.scene, world);
      if (!object) return;
      object.setData(OBJECT_INDEX, index);
      this.spawned.push(object);

      if (spec.type === 'goal') this.goal = object as Goal;
    });
  }
}
