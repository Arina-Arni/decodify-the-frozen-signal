import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import {
  oracleHint,
  oracleLines,
  oracleState,
  templateLines,
  type OracleContext,
} from '@/ai/oracle';
import { canRequestHint, pickHint } from '@/utils/hints';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { BIT_COLORS, TEX } from '@/core/textures';
import { createPlayer, PLAYER_SPEC } from '@/content/player';
import type { Beacon } from '@/entities/Beacon';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { Laser } from '@/entities/Laser';
import type { Kernel } from '@/entities/bosses/Kernel';
import { Shockwave } from '@/entities/Shockwave';
import type { Firewall } from '@/entities/Firewall';
import type { PulseOrb } from '@/entities/PulseOrb';
import type { Terminal } from '@/entities/Terminal';
import type { CorruptionWall } from '@/entities/CorruptionWall';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Shard } from '@/entities/Shard';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager, OBJECT_INDEX } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { settings } from '@/systems/Settings';
import { achievements } from '@/systems/Achievements';
import { sfx } from '@/systems/Sfx';
import { TuningPanel } from '@/ui/TuningPanel';
import { maskedWord, shardSlots, shardsFound, type ShardSlot } from '@/utils/cipher';
import { type Rect } from '@/utils/math';
import { crushedBy, flipBlocked } from '@/utils/bits';
import { DEFAULT_PAR_S, rankFor } from '@/utils/rank';
import {
  browserStorage,
  GHOST_INTERVAL,
  GHOST_MAX_MS,
  loadGhost,
  packSample,
  sampleAt,
  saveGhostIfBetter,
  type GhostRun,
} from '@/utils/ghost';
import type { Bit, LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  shards: Phaser.Physics.Arcade.Group;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  lasers: Phaser.Physics.Arcade.StaticGroup;
  bosses: Phaser.Physics.Arcade.Group;
  shocks: Phaser.Physics.Arcade.Group;
  terminals: Phaser.Physics.Arcade.StaticGroup;
  firewalls: Phaser.Physics.Arcade.StaticGroup;
  orbs: Phaser.Physics.Arcade.Group;
}

/**
 * How the scene was entered:
 *  - `enter`   a fresh visit (level select, next level, retry)
 *  - `respawn` after a death: back to the checkpoint, run rolled back
 *  - `restart` R / pause menu: back to the level start, checkpoint cleared
 */
export type EnterMode = 'enter' | 'respawn' | 'restart';

interface GameSceneData {
  levelId?: string;
  mode?: EnterMode;
}

/** Points for each pickup / action. */
const SCORE = { shard: 50, cipherComplete: 500, crush: 150 } as const;

/** Delay between Bit Flips, ms. */
const FLIP_COOLDOWN_MS = 200;

/** H-hint bookkeeping that must survive scene restarts (stale-reply guard). */
let hintToken = 0;
let lastAiHintAt = -Infinity;

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, flip, checkpoint, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  /** Escape levels: the chasing corruption wall. */
  corruption?: CorruptionWall;
  private corruptionReport = 0;
  private corruptionAnnounced = false;
  player!: Player;
  levelDef!: LevelDef;

  private finished = false;
  /** Stomps/crushes chained without touching the ground. */
  private combo = 0;
  private wasGrounded = true;
  private lastVy = 0;
  /** Echo: the ghost of your best run in this level. */
  private echo?: Phaser.GameObjects.Sprite;
  private echoRun?: GhostRun | null;
  /** Ring around the hero while a Pulse Orb jump is stored. */
  private aura?: Phaser.GameObjects.Arc;
  private dying = false;
  private tuning?: TuningPanel;
  private slots: ShardSlot[] = [];
  private flipReadyAt = 0;
  private hintPresses = 0;
  private bitColliders: [Phaser.Physics.Arcade.Collider[], Phaser.Physics.Arcade.Collider[]] = [
    [],
    [],
  ];
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    const mode: EnterMode = data.mode && gameState.currentLevelId === def.id ? data.mode : 'enter';
    let checkpoint: ReturnType<typeof gameState.respawn>;
    if (mode === 'respawn') checkpoint = gameState.respawn();
    else if (mode === 'restart') gameState.restartLevel();
    else gameState.enterLevel(def.id);

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.flipReadyAt = 0;
    this.hintPresses = 0;
    this.bitColliders = [[], []];
    this.platformPrev.clear();
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;
    this.physics.world.resume();
    this.combo = 0;
    this.wasGrounded = true;

    // Assist: game speed (slow-mo) applies to physics, timers and tweens.
    const speed = settings.data.speed;
    this.physics.world.timeScale = 1 / speed;
    this.time.timeScale = speed;
    this.tweens.timeScale = speed;

    const theme = resolveTheme(def.theme);
    createBackground(
      this,
      theme,
      (def.map[0]?.length ?? 0) * GAME.TILE_SIZE,
      def.map.length * GAME.TILE_SIZE,
    );

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      shards: this.physics.add.group({ allowGravity: false }),
      checkpoints: this.physics.add.staticGroup(),
      lasers: this.physics.add.staticGroup(),
      bosses: this.physics.add.group({ allowGravity: false }),
      shocks: this.physics.add.group({ allowGravity: false }),
      terminals: this.physics.add.staticGroup(),
      firewalls: this.physics.add.staticGroup(),
      orbs: this.physics.add.group({ allowGravity: false }),
    };

    this.slots = shardSlots(def);
    this.corruption = undefined;
    this.corruptionAnnounced = false;
    this.level = new LevelManager(this, def);
    this.level.build(gameState.collected);

    const start = checkpoint?.tile ?? def.playerStart;
    const spawn = this.level.tileToWorld(start.x, start.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    if (settings.data.golden) {
      // Golden Byte leaves a sparkle trail.
      this.add
        .particles(0, 0, TEX.particle, {
          follow: this.player,
          followOffset: { x: 0, y: 6 },
          lifespan: 420,
          speed: { min: 5, max: 25 },
          scale: { start: 0.45, end: 0 },
          alpha: { start: 0.85, end: 0 },
          tint: 0xffd166,
          frequency: 70,
        })
        .setDepth(DEPTH.player - 1);
    }

    // Terminals hacked before the checkpoint stay hacked; their gates stay open.
    for (const child of this.groups.terminals.getChildren()) {
      const terminal = child as Terminal;
      if (gameState.switches.has(Number(terminal.getData(OBJECT_INDEX)))) {
        terminal.hack(false);
        this.openFirewalls(terminal.link, false);
      }
    }

    if (checkpoint) {
      const beacon = this.groups.checkpoints
        .getChildren()
        .find((child) => child.getData(OBJECT_INDEX) === checkpoint?.beaconIndex) as
        Beacon | undefined;
      beacon?.activate(false);
    }

    this.aura = this.add
      .circle(spawn.x, spawn.y, 20, 0x7ef2d0, 0)
      .setStrokeStyle(2, 0x7ef2d0, 0.9)
      .setDepth(DEPTH.player + 1)
      .setVisible(false);

    this.setupEcho();
    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id, showHint: mode === 'enter' });
    this.scene.bringToTop(SCENES.HUD);
    if (this.scene.isActive(SCENES.OVERLAY)) this.scene.bringToTop(SCENES.OVERLAY);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    sfx.musicOn = settings.data.music;
    sfx.setMusicBit(0);
    sfx.setTempo(
      (def.objects ?? []).some((o) => o.type.startsWith('boss.') || o.type === 'hazard.corruption'),
    );
    if (this.corruption) {
      this.time.delayedCall(450, () =>
        bus.emit('toast', { text: 'THE CORE IS COLLAPSING. RUN!  Hack both terminals.' }),
      );
    }
    sfx.startMusic();
    this.wakeOracle();
    if (mode !== 'restart') this.offerHint();

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    gameState.levelTimeMs += delta;
    if (input.consumeFlip()) this.tryFlip(time);
    if (input.consumeHint()) this.showHint(time);

    this.player.update(time, delta);
    this.carryRiders();
    this.trackLanding();
    this.recordEcho();
    this.playEcho();
    if (this.aura) {
      const charged = this.player.airCharges > 0;
      this.aura.setVisible(charged).setPosition(this.player.x, this.player.y);
      if (charged) this.aura.setScale(1 + Math.sin(time / 60) * 0.08);
    }

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
    this.updateCorruption(time, delta);
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    // Bit Flip blocks: one collider pair per bit, toggled by `applyBit`.
    ([0, 1] as const).forEach((bit) => {
      this.bitColliders[bit] = [
        this.physics.add.collider(this.player, this.level.bits[bit]),
        this.physics.add.collider(this.groups.enemies, this.level.bits[bit]),
      ];
    });
    this.applyBit();

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.shards, (_p, object) => {
      this.handleShard(object as Shard);
    });

    this.physics.add.overlap(
      this.player,
      this.groups.enemies,
      (_p, object) => this.handleEnemy(object as Enemy),
      // Phase enemies of the other bit are ghosts: no stomp, no damage.
      (_p, object) => (object as Enemy).isTangible(),
    );

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(
      this.player,
      this.groups.lasers,
      () => this.killPlayer(),
      (_p, zone) => Boolean(((zone as Phaser.GameObjects.Zone).getData('laser') as Laser)?.lethal),
    );

    this.physics.add.collider(this.player, this.groups.firewalls);
    this.physics.add.collider(this.groups.enemies, this.groups.firewalls);
    this.physics.add.overlap(this.player, this.groups.terminals, (_p, object) => {
      this.handleTerminal(object as Terminal);
    });
    this.physics.add.overlap(this.player, this.groups.orbs, (_p, object) => {
      this.handleOrb(object as PulseOrb);
    });

    this.physics.add.collider(this.groups.bosses, this.level.solids);
    this.physics.add.overlap(this.player, this.groups.bosses, (_p, object) => {
      this.handleBoss(object as Kernel);
    });
    this.physics.add.overlap(this.player, this.groups.shocks, (_p, object) => {
      this.hurtPlayer((object as Shockwave).x);
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Beacon);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    const goal = this.level.goal;
    if (goal) {
      this.physics.add.overlap(
        this.player,
        goal,
        () => this.completeLevel(),
        () => !goal.sealed,
      );
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id, mode: 'restart' });
    });
    this.input.keyboard?.on('keydown-M', () => {
      const muted = sfx.toggleMute();
      bus.emit('toast', { text: muted ? 'Sound off  (M)' : 'Sound on  (M)' });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ---------------------------------------------------------- Bit Flip */

  /** Enable the colliders for the active bit only. */
  private applyBit(): void {
    const active = this.level.activeBit;
    ([0, 1] as const).forEach((bit) => {
      for (const collider of this.bitColliders[bit]) collider.active = bit === active;
    });
  }

  private playerRect(): Rect {
    const body = this.player.body;
    return { left: body.left, right: body.right, top: body.top, bottom: body.bottom };
  }

  /**
   * Flip the world bit. Refused (with a buzz) when the hero is standing inside
   * a block that would turn solid, so a flip can never trap or kill you.
   * Enemies caught inside a block that turns solid are crushed.
   */
  private tryFlip(time: number): void {
    if (!this.level.hasBits || time < this.flipReadyAt) return;
    const next: Bit = this.level.activeBit === 0 ? 1 : 0;
    const blocks = this.level.bitRects(next);

    if (flipBlocked(this.playerRect(), blocks)) {
      this.flipReadyAt = time + 150;
      sfx.play('deny');
      this.floatText(this.player.x, this.player.y - 30, 'BLOCKED: step out first', '#ff8a8a');
      this.player.setTint(0xff6b6b);
      this.time.delayedCall(120, () => this.player.restoreLook());
      this.shake(60, 0.002);
      return;
    }

    this.flipReadyAt = time + FLIP_COOLDOWN_MS;
    this.level.setActiveBit(next);
    this.applyBit();
    sfx.play(next === 0 ? 'flip0' : 'flip1');
    const color = BIT_COLORS[next];
    // No full-screen flash on flips (they are frequent): a ring at the hero instead.
    this.flipRing(color);
    this.burst(this.player.x, this.player.y, color, 6);
    bus.emit('bit:flipped', { bit: next });
    achievements.unlock('first-flip');
    sfx.setMusicBit(next);

    // Only enemies you can see get crushed: no surprise kills off-screen.
    const view = this.cameras.main.worldView;
    for (const child of [...this.groups.enemies.getChildren()]) {
      const enemy = child as Enemy;
      if (!enemy.alive || !enemy.body || !enemy.isTangible()) continue;
      if (!view.contains(enemy.x, enemy.y)) continue;
      const rect: Rect = {
        left: enemy.body.left,
        right: enemy.body.right,
        top: enemy.body.top,
        bottom: enemy.body.bottom,
      };
      if (crushedBy(rect, blocks)) {
        enemy.kill();
        this.scoreKill(enemy.x, enemy.y, SCORE.crush, 'CRUSHED ');
        achievements.unlock('crusher');
        this.burst(enemy.x, enemy.y, color, 10);
        sfx.play('stomp');
        this.hitstop(50);
      }
    }
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.markCollected(Number(coin.getData(OBJECT_INDEX) ?? -1));
    gameState.addCoin();
    sfx.play('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleShard(shard: Shard): void {
    if (!shard.collect()) return;
    const index = Number(shard.getData(OBJECT_INDEX) ?? -1);
    gameState.markCollected(index);
    gameState.addScore(SCORE.shard);

    const found = shardsFound(this.slots, gameState.collected);
    const total = this.slots.length;
    bus.emit('shard:collected', { index, letter: shard.letter, found, total });
    sfx.play('shard');
    this.burst(shard.x, shard.y, 0xb28dff, 12);

    if (total > 0 && found === total) {
      gameState.addScore(SCORE.cipherComplete);
      sfx.play('decoded');
      achievements.unlock('decoder');
      bus.emit('toast', {
        text: `CIPHER DECODED: ${maskedWord(this.slots, gameState.collected)}   +${SCORE.cipherComplete}`,
      });
    }
  }

  private handleTerminal(terminal: Terminal): void {
    if (this.dying || !terminal.hack()) return;
    achievements.unlock('hacker');
    gameState.switches.add(Number(terminal.getData(OBJECT_INDEX) ?? -1));
    sfx.play('terminal');
    this.time.delayedCall(320, () => sfx.play('firewall'));
    this.openFirewalls(terminal.link, true);
    bus.emit('toast', {
      text: `Terminal ${terminal.link} hacked: firewall ${terminal.link} is down`,
    });
  }

  private openFirewalls(link: string, animate: boolean): void {
    for (const child of this.groups.firewalls.getChildren()) {
      const wall = child as Firewall;
      if (wall.link === link) wall.unlock(animate);
    }
  }

  private handleOrb(orb: PulseOrb): void {
    // Only useful in the air; on the ground the charge would vanish at once.
    if (this.player.body.blocked.down || this.player.airCharges > 0 || !orb.use()) return;
    this.player.airCharges = 1;
    sfx.play('orb');
    achievements.unlock('orb');
    this.burst(orb.x, orb.y, 0x7ef2d0, 8);
    this.floatText(orb.x, orb.y - 22, 'JUMP!', '#7ef2d0');
  }

  private handleCheckpoint(beacon: Beacon): void {
    if (this.dying || !beacon.activate()) return;
    gameState.setCheckpoint(
      this.levelDef.id,
      { x: beacon.tileX, y: beacon.tileY },
      Number(beacon.getData(OBJECT_INDEX) ?? -1),
    );
    sfx.play('checkpoint');
    bus.emit('toast', { text: 'Checkpoint: signal saved' });
    // NPCs react at checkpoints too (fallback-first, like at level start).
    this.wakeOracle();
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      this.scoreKill(enemy.x, enemy.y, enemy.points);
      sfx.play('stomp');
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.shake(70, 0.0035);
      this.hitstop(45);
      return;
    }

    this.hurtPlayer(enemy.x);
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    sfx.play('spring');
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- boss */

  private handleBoss(kernel: Kernel): void {
    if (kernel.mode === 'dead' || this.dying) return;
    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= kernel.body.top + 22;

    if (stomping) {
      if (kernel.canBeHit(this.time.now)) {
        kernel.takeHit(this.time.now);
        player.bounce(TUNING.stompBounce * 1.2);
        this.scoreKill(kernel.x, kernel.y - 30, 500, 'KERNEL HIT ');
        sfx.play('bossHit');
        this.flash(120, 255, 95, 162);
        this.shake(160, 0.01);
        this.hitstop(110);
        return;
      }
      player.bounce();
      if (kernel.isShieldUp()) {
        sfx.play('shield');
        this.floatText(kernel.x, kernel.y - 56, 'SHIELD UP! FLIP THE BIT', '#ffffff');
      }
      return;
    }
    this.hurtPlayer(kernel.x);
  }

  /** Move the escape wall, erase the hero on contact, report the gap to the HUD. */
  private updateCorruption(time: number, delta: number): void {
    const wall = this.corruption;
    if (!wall || this.dying || this.finished) return;
    const wasMoving = wall.moving;
    wall.advance(delta * this.time.timeScale, time);
    if (!wasMoving && wall.moving && !this.corruptionAnnounced) {
      this.corruptionAnnounced = true;
      sfx.play('slam');
      this.shake(250, 0.006);
    }
    const gap = (this.player.body.left - wall.front) / GAME.TILE_SIZE;
    if (gap <= 0) {
      this.flash(200, 255, 95, 162);
      this.killPlayer();
      return;
    }
    if (time >= this.corruptionReport) {
      this.corruptionReport = time + 120;
      bus.emit('corruption:distance', { tiles: Math.max(0, Math.floor(gap)), moving: wall.moving });
    }
  }

  /** Called by the Kernel on each slam. */
  spawnShockwave(x: number, y: number, dir: -1 | 1): void {
    new Shockwave(this, x, y, dir);
  }

  /** Called by the Kernel when it is destroyed: open the exit. */
  bossDefeated(): void {
    achievements.unlock('kernel');
    sfx.play('unlock');
    sfx.setTempo(false);
    this.level.goal?.unseal();
    bus.emit('toast', { text: 'THE KERNEL IS DECODED. The signal core is open!' });
  }

  /** Public particle burst for entities (boss explosions). */
  burstAt(x: number, y: number, tint: number, quantity: number): void {
    this.burst(x, y, tint, quantity);
  }

  /** Take a hit from something at `fromX` (knockback, lose a life). */
  hurtPlayer(fromX: number): void {
    if (this.dying || this.finished) return;
    if (!this.player.hurt(fromX, this.time.now)) return;
    gameState.hits += 1;
    sfx.play('hurt');
    this.burst(this.player.x, this.player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  /** Award points for a kill, multiplied by the current air combo. */
  private scoreKill(x: number, y: number, base: number, label = ''): void {
    this.combo += 1;
    const points = base * this.combo;
    gameState.addScore(points);
    const comboText = this.combo > 1 ? `  x${this.combo}` : '';
    this.floatText(
      x,
      y - 20,
      `${label}+${points}${comboText}`,
      this.combo > 1 ? '#7ef2d0' : '#ffe9a8',
    );
    if (this.combo > 1) {
      sfx.play('combo');
      if (this.combo >= 3) {
        bus.emit('toast', { text: `COMBO x${this.combo}!` });
        achievements.unlock('combo3');
      }
    }
  }

  /** Landing dust, jump puffs, and the combo reset when you touch down. */
  private trackLanding(): void {
    const body = this.player.body;
    const grounded = body.blocked.down;
    if (grounded && !this.wasGrounded) {
      if (this.lastVy > 380) this.dust(this.player.x, body.bottom, 8);
      this.combo = 0;
    } else if (!grounded && this.wasGrounded && body.velocity.y < -300) {
      this.dust(this.player.x, body.bottom, 4);
    }
    this.wasGrounded = grounded;
    this.lastVy = body.velocity.y;
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    sfx.play('death');
    gameState.recordDeath();
    const alive = gameState.loseLife();
    bus.emit('player:died', { levelId: this.levelDef.id, deaths: gameState.deaths });
    this.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id, mode: 'respawn' });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    // Echo: keep this run if it is the fastest so far.
    this.recordEcho(true);
    const previousEcho = this.echoRun;
    const newEcho = saveGhostIfBetter(browserStorage(), this.levelDef.id, {
      v: 1,
      interval: GHOST_INTERVAL,
      timeMs: Math.round(gameState.levelTimeMs),
      data: gameState.echoSamples,
    });
    this.echoResult = {
      newEcho,
      echoDeltaMs: previousEcho
        ? Math.round(gameState.levelTimeMs - previousEcho.timeMs)
        : undefined,
    };

    const found = shardsFound(this.slots, gameState.collected);
    const parMs = (this.levelDef.par ?? DEFAULT_PAR_S) * 1000;
    const rank = rankFor({
      timeMs: gameState.levelTimeMs,
      parMs,
      deaths: gameState.deaths,
      shardsFound: found,
      shardsTotal: this.slots.length,
    });
    this.echoResult = { ...this.echoResult, rank, parMs };
    if (gameState.hits === 0) achievements.unlock('untouchable');
    if (rank === 'S') achievements.unlock('speed');
    if (this.echoResult.newEcho && (this.echoResult.echoDeltaMs ?? 0) < 0)
      achievements.unlock('echo');
    if (this.levelDef.objects?.some((o) => o.type === 'hazard.corruption'))
      achievements.unlock('escape');
    if (this.levelDef.id.startsWith('glitch')) achievements.unlock('glitch');
    save.recordBest(this.levelDef.id, {
      rank,
      coins: gameState.levelCoins,
      score: gameState.score,
      timeMs: Math.round(gameState.levelTimeMs),
      shards: found,
      cipher: maskedWord(this.slots, gameState.collected),
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    sfx.play('win');
    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      timeMs: Math.round(gameState.levelTimeMs),
      deaths: gameState.deaths,
      cipher: maskedWord(this.slots, gameState.collected),
      shardsFound: shardsFound(this.slots, gameState.collected),
      shardsTotal: this.slots.length,
      ...(outcome === 'complete' ? this.echoResult : {}),
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* ------------------------------------------------------------ Echo */

  private echoResult: Pick<RunResult, 'newEcho' | 'echoDeltaMs' | 'rank' | 'parMs'> = {};

  /** Spawn the translucent Echo of your best run, if there is one. */
  private setupEcho(): void {
    this.echo = undefined;
    this.echoResult = {};
    this.echoRun = loadGhost(browserStorage(), this.levelDef.id);
    if (!this.echoRun || !settings.data.echo) return;
    this.echo = this.add
      .sprite(-100, -100, PLAYER_SPEC.texture, 0)
      .setAlpha(0.38)
      .setTint(0x7ef2d0)
      .setDepth(DEPTH.player - 1)
      .setVisible(false);
  }

  /** Append a sample every GHOST_INTERVAL ms of level time. */
  private recordEcho(force = false): void {
    const samples = gameState.echoSamples;
    const t = gameState.levelTimeMs;
    if (t > GHOST_MAX_MS) return;
    if (!force && t < (samples.length / 3) * GHOST_INTERVAL) return;
    const frame = Number(this.player.frame.name) || 0;
    samples.push(...packSample(this.player.x, this.player.y, frame, this.player.flipX));
  }

  private playEcho(): void {
    if (!this.echo || !this.echoRun) return;
    const pose = sampleAt(this.echoRun, gameState.levelTimeMs);
    if (!pose) {
      if (this.echo.visible) {
        this.burst(this.echo.x, this.echo.y, 0x7ef2d0, 8);
        this.echo.setVisible(false);
      }
      return;
    }
    this.echo.setVisible(true).setPosition(pose.x, pose.y).setFrame(pose.frame).setFlipX(pose.flip);
  }

  /* ------------------------------------------------------ AI Oracle */

  private oracleContext(): OracleContext {
    return {
      levelName: this.levelDef.name,
      story: this.levelDef.story,
      theme: this.levelDef.theme,
      mechanic: this.levelDef.hint ?? 'Reach the signal tower at the end.',
      deaths: gameState.totalDeaths(this.levelDef.id),
      shardsFound: shardsFound(this.slots, gameState.collected),
      shardsTotal: this.slots.length,
      seconds: gameState.levelTimeMs / 1000,
    };
  }

  /**
   * Oracle NPCs: deterministic reactive lines right away (or the authored
   * lines on a fresh visit), then model lines if — and when — they arrive.
   * Nothing here blocks the game loop.
   */
  private wakeOracle(): void {
    const ctx = this.oracleContext();
    for (const child of this.groups.npcs.getChildren()) {
      const npc = child as Npc;
      if (!npc.oracle) continue;
      const persona = { name: npc.npcName, role: npc.role };
      if (ctx.deaths > 0) npc.setLines(templateLines(persona, ctx));

      void oracleLines(persona, ctx).then((lines) => {
        if (!lines || !npc.active || this.finished) return;
        npc.setLines(lines, true);
        bus.emit('ai:line', { source: 'oracle', text: lines[0] });
      });
    }
  }

  /**
   * Adaptive hints: once the player has died twice in this level (counting
   * retries after a game over), every respawn/retry shows the next hint.
   */
  private offerHint(): void {
    const deaths = gameState.totalDeaths(this.levelDef.id);
    if (deaths < 2) return;

    const authored = this.levelDef.hints ?? [];
    const pick = authored.length > 0 ? authored[(deaths - 2) % authored.length] : undefined;
    const fallback = pick ?? 'Take a breath: watch one full cycle of the hazards before you move.';
    this.time.delayedCall(500, () => bus.emit('toast', { text: `Hint: ${fallback}` }));

    const levelId = this.levelDef.id;
    void oracleHint(this.oracleContext()).then((hint) => {
      if (!hint || this.finished || !this.scene.isActive() || this.levelDef.id !== levelId) return;
      sfx.play('oracle');
      bus.emit('toast', { text: `◆ Oracle: ${hint}` });
      bus.emit('ai:line', { source: 'oracle', text: hint });
    });
  }

  /**
   * H: a stage-specific hint, shown at once from local data (stage, lit
   * checkpoint, deaths). If the Oracle is online, a refined hint is requested
   * in the background: rate-limited, and ignored if it arrives after another
   * H press, a level change or the end of the level.
   */
  private showHint(time: number): void {
    const def = this.levelDef;
    const local = pickHint(def.hints ?? [], def.hint ?? 'Reach the signal tower at the end.', {
      checkpoint: gameState.checkpoint?.levelId === def.id,
      deaths: gameState.totalDeaths(def.id),
      presses: this.hintPresses,
    });
    this.hintPresses += 1;
    sfx.play('blip');
    bus.emit('toast', { text: `Hint: ${local}` });

    const token = ++hintToken;
    if (oracleState() !== 'online' || !canRequestHint(time, lastAiHintAt)) return;
    lastAiHintAt = time;
    const levelId = def.id;
    void oracleHint(this.oracleContext()).then((hint) => {
      if (!hint || token !== hintToken || this.finished || this.levelDef?.id !== levelId) return;
      if (!this.scene.isActive()) return;
      sfx.play('oracle');
      bus.emit('toast', { text: `◆ Oracle: ${hint}` });
      bus.emit('ai:line', { source: 'oracle', text: hint });
    });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  /** Called by `Laser` when a beam turns on. Only audible near the camera. */
  laserFired(x: number, y: number): void {
    const view = this.cameras.main.worldView;
    if (view.contains(x, Math.min(Math.max(y, view.top + 1), view.bottom - 1))) sfx.play('laser');
  }

  /** Called by `Glitch` when it teleports: a short pixel trail between points. */
  glitchTrail(x1: number, y1: number, x2: number, y2: number): void {
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const square = this.add
        .rectangle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 6, 6, i % 2 ? 0x3ad8ff : 0xff5fa2, 0.9)
        .setDepth(DEPTH.effects);
      this.tweens.add({
        targets: square,
        alpha: 0,
        scale: 0.2,
        duration: 260,
        delay: i * 18,
        onComplete: () => square.destroy(),
      });
    }
    if (this.cameras.main.worldView.contains(x2, y2)) sfx.play('teleport');
  }

  /** Camera shake (gentle: half strength), skipped in reduced-motion mode. */
  shake(duration: number, intensity: number): void {
    if (!settings.data.reduceMotion) this.cameras.main.shake(duration, intensity * 0.5);
  }

  /** Expanding ring in the bit colour: the flip's visual cue. */
  private flipRing(color: number): void {
    const ring = this.add
      .circle(this.player.x, this.player.y, 10, color, 0)
      .setStrokeStyle(3, color, 0.9)
      .setDepth(DEPTH.effects);
    this.tweens.add({
      targets: ring,
      scale: 3.2,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  /** Full-screen flash, skipped in reduced-motion mode. */
  flash(duration: number, r = 255, g = 255, b = 255, force = false): void {
    if (!settings.data.reduceMotion) this.cameras.main.flash(duration, r, g, b, force);
  }

  /** Freeze physics for a few ms: makes hits feel heavy. */
  hitstop(ms: number): void {
    this.physics.world.pause();
    this.time.delayedCall(ms, () => this.physics.world.resume());
  }

  private dust(x: number, y: number, quantity: number): void {
    const emitter = this.add.particles(x, y - 2, TEX.particle, {
      speed: { min: 20, max: 80 },
      angle: { min: 180, max: 360 },
      lifespan: 360,
      gravityY: -40,
      scale: { start: 0.6, end: 0 },
      alpha: { start: 0.7, end: 0 },
      tint: 0xe8f2ff,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(500, () => emitter.destroy());
  }

  floatText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.tweens.add({
      targets: label,
      y: y - 30,
      alpha: 0,
      duration: 700,
      onComplete: () => label.destroy(),
    });
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
