import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';

/**
 * All art in the starter is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',

  // ---- Decodify: The Frozen Signal ----------------------------------------
  tileSnow: 'tile-snow',
  tileFrost: 'tile-frost',
  tileOnewayIce: 'tile-oneway-ice',
  tileCircuitTop: 'tile-circuit-top',
  tileCircuit: 'tile-circuit',
  tileOnewayCircuit: 'tile-oneway-circuit',
  bit0On: 'bit0-on',
  bit0Off: 'bit0-off',
  bit1On: 'bit1-on',
  bit1Off: 'bit1-off',
  shard: 'shard',
  beaconOff: 'beacon-off',
  beaconOn: 'beacon-on',
  glitch: 'glitch',
  laserEmitter: 'laser-emitter',
  snowflake: 'snowflake',
  kernel: 'kernel',
  terminalOff: 'terminal-off',
  terminalOn: 'terminal-on',
  orb: 'pulse-orb',
} as const;

/** Bit colours, shared by tiles, HUD and particles. */
export const BIT_COLORS = { 0: 0x3ad8ff, 1: 0xff5fa2 } as const;
export const BIT_CSS = { 0: '#3ad8ff', 1: '#ff5fa2' } as const;

/** The hero sheet is 8 frames of 32×32, laid out left to right. */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = 8;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawDirt(ctx: Ctx): void {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawGrassTop(ctx: Ctx): void {
  drawDirt(ctx);

  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#6fd272';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 9, 32, 2);

  // little blades poking down into the dirt
  ctx.fillStyle = '#4fae56';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8ab63';
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 12, 32, 2);
  // a hint of support so the platform reads as solid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(6, 14, 3, 4);
  ctx.fillRect(23, 14, 3, 4);
}

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#b07a3c';
  rounded(ctx, 0, 2, 96, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#d79a55';
  ctx.fillRect(2, 3, 92, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(2, 17, 92, 3);
  ctx.fillStyle = '#5d3d1c';
  [10, 48, 86].forEach((x) => {
    circle(ctx, x, 11, 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#c98a12';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 12, 12, 5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(9, 8, 3, Math.PI * 0.9, Math.PI * 1.7);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 7, 2, 10);
}

function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);
  // pole
  ctx.fillStyle = '#b9c2cc';
  ctx.fillRect(13, 6, 6, 90);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(13, 6, 2, 90);
  // ball on top
  circle(ctx, 16, 6, 4);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // flag
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(31, 18);
  ctx.lineTo(19, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8ba5';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(26, 14);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

function drawWalker(ctx: Ctx): void {
  // two 32×32 frames side by side
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    ctx.fillStyle = '#8f5cf7';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#b58bff';
    rounded(ctx, ox + 8, top + 2, 16, 7, 5);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 12.8, top + 8.4, 1.4);
    ctx.fill();
    circle(ctx, ox + 20.8, top + 8.4, 1.4);
    ctx.fill();

    // feet
    ctx.fillStyle = '#4a2f99';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

/**
 * Byte, the hero of Decodify: a courier in a teal parka, yellow scarf and a
 * red bobble hat, sent to decode the frozen signal.
 */
function drawHero(ctx: Ctx): void {
  const ink = '#10202a';
  const body = '#2ec4b6';
  const bodyDark = '#1f8f86';
  const scarf = '#ffd166';
  const shoe = '#2c2f3a';
  const hat = '#ef476f';

  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const hurt = index === 7;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (index === 5) {
      // jump: feet tucked
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (index === 6) {
      // fall: feet spread
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    }

    // shoes
    ctx.fillStyle = shoe;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    // body
    ctx.fillStyle = body;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.fill();
    ctx.fillStyle = bodyDark;
    rounded(ctx, ox + 8, 21 + bob, 16, 6, 5);
    ctx.fill();

    // scarf
    ctx.fillStyle = scarf;
    rounded(ctx, ox + 8, 16 + bob, 16, 4, 2);
    ctx.fill();
    ctx.fillRect(ox + 21, 18 + bob, 5, 3);

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 13, 12.5 + bob, 2.9);
    ctx.fill();
    circle(ctx, ox + 20, 12.5 + bob, 2.9);
    ctx.fill();

    if (hurt) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      [13, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.6, 11 + bob);
        ctx.lineTo(ox + x + 1.6, 14.2 + bob);
        ctx.moveTo(ox + x + 1.6, 11 + bob);
        ctx.lineTo(ox + x - 1.6, 14.2 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = ink;
      circle(ctx, ox + 14, 13.2 + bob, 1.3);
      ctx.fill();
      circle(ctx, ox + 21, 13.2 + bob, 1.3);
      ctx.fill();
    }

    // arms
    ctx.fillStyle = body;
    if (index === 5) {
      rounded(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      rounded(ctx, ox + 5, 15 + bob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 15 + bob, 4, 7, 2);
      ctx.fill();
    }

    // outline
    ctx.strokeStyle = 'rgba(16, 32, 42, 0.7)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.stroke();

    // bobble hat
    ctx.fillStyle = hat;
    rounded(ctx, ox + 8, 4 + bob, 16, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + 8, 8 + bob, 16, 2);
    circle(ctx, ox + 16, 3 + bob, 2.4);
    ctx.fill();

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

/* -------------------------------------------- Decodify: winter + circuit */

function drawFrost(ctx: Ctx): void {
  ctx.fillStyle = '#3e5577';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(0, 22, 32, 10);
  const rand = seededRandom(19);
  ctx.fillStyle = 'rgba(190, 225, 255, 0.22)';
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(rand() * 26);
    const y = 4 + Math.floor(rand() * 22);
    ctx.fillRect(x, y, 4, 1);
    ctx.fillRect(x + 1, y + 1, 2, 1);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 8 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawSnowTop(ctx: Ctx): void {
  drawFrost(ctx);
  ctx.fillStyle = '#dfeeff';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 32, 4);
  // drifts and icicles
  ctx.fillStyle = '#dfeeff';
  [2, 13, 24].forEach((x, i) => {
    ctx.fillRect(x, 9, 5, 2);
    ctx.fillRect(x + 1, 11, 3, i === 1 ? 4 : 2);
  });
  ctx.fillStyle = 'rgba(120, 170, 230, 0.35)';
  ctx.fillRect(0, 7, 32, 2);
}

function drawOnewayIce(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#8fd3ff';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8f7ff';
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(30, 80, 140, 0.35)';
  ctx.fillRect(0, 12, 32, 2);
  ctx.fillStyle = 'rgba(200, 240, 255, 0.8)';
  ctx.fillRect(5, 14, 2, 4);
  ctx.fillRect(20, 14, 2, 3);
}

function drawCircuit(ctx: Ctx): void {
  ctx.fillStyle = '#1a2233';
  ctx.fillRect(0, 0, 32, 32);
  ctx.strokeStyle = 'rgba(58, 216, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(4.5, 32);
  ctx.lineTo(4.5, 20.5);
  ctx.lineTo(14.5, 20.5);
  ctx.moveTo(26.5, 0);
  ctx.lineTo(26.5, 12.5);
  ctx.lineTo(18.5, 12.5);
  ctx.stroke();
  ctx.fillStyle = 'rgba(58, 216, 255, 0.4)';
  ctx.fillRect(13, 19, 3, 3);
  ctx.fillRect(17, 11, 3, 3);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawCircuitTop(ctx: Ctx): void {
  drawCircuit(ctx);
  ctx.fillStyle = '#2b3a55';
  ctx.fillRect(0, 0, 32, 7);
  ctx.fillStyle = '#3ad8ff';
  ctx.fillRect(0, 0, 32, 2);
  ctx.fillStyle = 'rgba(58, 216, 255, 0.35)';
  ctx.fillRect(0, 2, 32, 1);
}

function drawOnewayCircuit(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#2b3a55';
  ctx.fillRect(0, 6, 32, 7);
  ctx.fillStyle = '#7ef2d0';
  ctx.fillRect(0, 6, 32, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillRect(0, 11, 32, 2);
}

function drawBit(ctx: Ctx, glyph: string, color: string, on: boolean): void {
  ctx.clearRect(0, 0, 32, 32);
  if (on) {
    ctx.fillStyle = color;
    rounded(ctx, 1, 1, 30, 30, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    rounded(ctx, 3, 3, 26, 7, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(3, 26, 26, 3);
    ctx.strokeStyle = 'rgba(10, 16, 30, 0.75)';
    ctx.lineWidth = 2;
    rounded(ctx, 1, 1, 30, 30, 5);
    ctx.stroke();
    ctx.fillStyle = '#0b1220';
  } else {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    rounded(ctx, 3, 3, 26, 26, 4);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
  }
  ctx.font = 'bold 18px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, 16, 17);
  ctx.globalAlpha = 1;
}

function drawShard(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 28);
  // glow
  circle(ctx, 12, 14, 11);
  ctx.fillStyle = 'rgba(178, 141, 255, 0.25)';
  ctx.fill();
  // crystal
  ctx.beginPath();
  ctx.moveTo(12, 2);
  ctx.lineTo(21, 12);
  ctx.lineTo(12, 26);
  ctx.lineTo(3, 12);
  ctx.closePath();
  ctx.fillStyle = '#9b6bff';
  ctx.fill();
  ctx.strokeStyle = '#2a1650';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(12, 2);
  ctx.lineTo(16, 12);
  ctx.lineTo(12, 26);
  ctx.lineTo(8, 12);
  ctx.closePath();
  ctx.fillStyle = '#d3bcff';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 9, 2, 4);
}

function drawBeacon(ctx: Ctx, lit: boolean): void {
  ctx.clearRect(0, 0, 32, 64);
  // base
  ctx.fillStyle = '#3d4450';
  rounded(ctx, 6, 56, 20, 8, 2);
  ctx.fill();
  // mast
  ctx.fillStyle = '#9aa6b5';
  ctx.fillRect(14, 16, 4, 42);
  ctx.fillStyle = '#d5dde7';
  ctx.fillRect(14, 16, 1, 42);
  // struts
  ctx.strokeStyle = '#7b8696';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, 56);
  ctx.lineTo(15, 34);
  ctx.moveTo(24, 56);
  ctx.lineTo(17, 34);
  ctx.stroke();
  // dish
  ctx.fillStyle = '#c3cdd8';
  ctx.beginPath();
  ctx.arc(16, 18, 9, Math.PI * 1.1, Math.PI * 1.9);
  ctx.lineTo(16, 18);
  ctx.closePath();
  ctx.fill();
  // light
  circle(ctx, 16, 6, 5);
  ctx.fillStyle = lit ? '#7ef2d0' : '#7a3a46';
  ctx.fill();
  if (lit) {
    circle(ctx, 16, 6, 8);
    ctx.fillStyle = 'rgba(126, 242, 208, 0.3)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, 3, 2, 2);
  }
}

function drawGlitch(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, shift: number) => {
    // chromatic offsets
    ctx.fillStyle = 'rgba(58, 216, 255, 0.75)';
    rounded(ctx, ox + 5 - shift, 7, 22, 22, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 95, 162, 0.75)';
    rounded(ctx, ox + 5 + shift, 7, 22, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#1b1030';
    rounded(ctx, ox + 6, 8, 20, 20, 4);
    ctx.fill();
    // scanlines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let y = 10; y < 27; y += 3) ctx.fillRect(ox + 7, y, 18, 1);
    // x eyes
    ctx.strokeStyle = '#ff5fa2';
    ctx.lineWidth = 2;
    [12, 20].forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(ox + x - 2.5, 13);
      ctx.lineTo(ox + x + 2.5, 18);
      ctx.moveTo(ox + x + 2.5, 13);
      ctx.lineTo(ox + x - 2.5, 18);
      ctx.stroke();
    });
    // jagged mouth
    ctx.strokeStyle = '#3ad8ff';
    ctx.beginPath();
    ctx.moveTo(ox + 10, 23);
    ctx.lineTo(ox + 13, 21);
    ctx.lineTo(ox + 16, 24);
    ctx.lineTo(ox + 19, 21);
    ctx.lineTo(ox + 22, 23);
    ctx.stroke();
    // broken pixel
    ctx.fillStyle = '#7ef2d0';
    ctx.fillRect(ox + 22 + shift, 6, 3, 3);
  };
  frame(0, 1);
  frame(32, 2);
}

function drawLaserEmitter(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 16);
  ctx.fillStyle = '#2b3442';
  rounded(ctx, 2, 0, 28, 12, 3);
  ctx.fill();
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(4, 2, 24, 3);
  ctx.fillStyle = '#ff4d6d';
  rounded(ctx, 11, 9, 10, 7, 2);
  ctx.fill();
  ctx.fillStyle = '#ffb3c1';
  ctx.fillRect(13, 10, 3, 2);
}

/** The Kernel: a corrupted core with one big eye. 64×64. */
function drawKernel(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 64);
  // chromatic ghosts
  ctx.fillStyle = 'rgba(58, 216, 255, 0.55)';
  rounded(ctx, 6, 8, 52, 50, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 95, 162, 0.55)';
  rounded(ctx, 10, 6, 52, 50, 10);
  ctx.fill();
  // body
  ctx.fillStyle = '#1b1030';
  rounded(ctx, 8, 7, 50, 50, 10);
  ctx.fill();
  ctx.strokeStyle = '#7ef2d0';
  ctx.lineWidth = 2;
  rounded(ctx, 8, 7, 50, 50, 10);
  ctx.stroke();
  // circuit veins
  ctx.strokeStyle = 'rgba(126, 242, 208, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, 48.5);
  ctx.lineTo(22, 48.5);
  ctx.lineTo(26, 44.5);
  ctx.moveTo(54, 14.5);
  ctx.lineTo(44, 14.5);
  ctx.lineTo(40, 18.5);
  ctx.stroke();
  // eye
  circle(ctx, 33, 30, 13);
  ctx.fillStyle = '#f4f8ff';
  ctx.fill();
  circle(ctx, 33, 30, 7);
  ctx.fillStyle = '#ff5fa2';
  ctx.fill();
  circle(ctx, 33, 30, 3);
  ctx.fillStyle = '#0b1220';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(29, 25, 3, 3);
  // teeth
  ctx.fillStyle = '#3ad8ff';
  for (let i = 0; i < 5; i++) ctx.fillRect(18 + i * 7, 48, 4, 5);
}

function drawTerminal(ctx: Ctx, on: boolean): void {
  ctx.clearRect(0, 0, 32, 32);
  // stand
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(13, 22, 6, 8);
  ctx.fillRect(8, 29, 16, 3);
  // monitor
  ctx.fillStyle = '#2b3442';
  rounded(ctx, 3, 3, 26, 20, 3);
  ctx.fill();
  ctx.fillStyle = on ? '#0f3d33' : '#3a1020';
  ctx.fillRect(6, 6, 20, 14);
  ctx.fillStyle = on ? '#7ef2d0' : '#ff4d6d';
  if (on) {
    // check mark
    ctx.fillRect(9, 13, 3, 3);
    ctx.fillRect(12, 15, 3, 3);
    ctx.fillRect(15, 12, 3, 3);
    ctx.fillRect(18, 9, 3, 3);
  } else {
    // code lines + cursor
    ctx.fillRect(8, 8, 10, 2);
    ctx.fillRect(8, 12, 14, 2);
    ctx.fillRect(8, 16, 6, 2);
    ctx.fillRect(16, 16, 3, 2);
  }
}

function drawOrb(ctx: Ctx): void {
  ctx.clearRect(0, 0, 28, 28);
  circle(ctx, 14, 14, 13);
  ctx.fillStyle = 'rgba(126, 242, 208, 0.22)';
  ctx.fill();
  ctx.strokeStyle = '#7ef2d0';
  ctx.lineWidth = 2;
  circle(ctx, 14, 14, 10);
  ctx.stroke();
  circle(ctx, 14, 14, 5);
  ctx.fillStyle = '#e9fff8';
  ctx.fill();
  // up arrow: it gives you a jump
  ctx.fillStyle = '#0f3d33';
  ctx.beginPath();
  ctx.moveTo(14, 10);
  ctx.lineTo(17, 15);
  ctx.lineTo(11, 15);
  ctx.closePath();
  ctx.fill();
}

/* ------------------------------------------------------------------- entry */

function createWorldTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.terminalOff, 32, 32, (ctx) => drawTerminal(ctx, false));
  makeCanvas(scene, TEX.terminalOn, 32, 32, (ctx) => drawTerminal(ctx, true));
  makeCanvas(scene, TEX.orb, 28, 28, drawOrb);
  makeCanvas(scene, TEX.kernel, 64, 64, drawKernel);
  makeCanvas(scene, TEX.tileFrost, 32, 32, drawFrost);
  makeCanvas(scene, TEX.tileSnow, 32, 32, drawSnowTop);
  makeCanvas(scene, TEX.tileOnewayIce, 32, 32, drawOnewayIce);
  makeCanvas(scene, TEX.tileCircuit, 32, 32, drawCircuit);
  makeCanvas(scene, TEX.tileCircuitTop, 32, 32, drawCircuitTop);
  makeCanvas(scene, TEX.tileOnewayCircuit, 32, 32, drawOnewayCircuit);
  makeCanvas(scene, TEX.bit0On, 32, 32, (ctx) => drawBit(ctx, '0', '#3ad8ff', true));
  makeCanvas(scene, TEX.bit0Off, 32, 32, (ctx) => drawBit(ctx, '0', '#3ad8ff', false));
  makeCanvas(scene, TEX.bit1On, 32, 32, (ctx) => drawBit(ctx, '1', '#ff5fa2', true));
  makeCanvas(scene, TEX.bit1Off, 32, 32, (ctx) => drawBit(ctx, '1', '#ff5fa2', false));
  makeCanvas(scene, TEX.shard, 24, 28, drawShard);
  makeCanvas(scene, TEX.beaconOff, 32, 64, (ctx) => drawBeacon(ctx, false));
  makeCanvas(scene, TEX.beaconOn, 32, 64, (ctx) => drawBeacon(ctx, true));
  makeCanvas(scene, TEX.glitch, 64, 32, drawGlitch);
  makeCanvas(scene, TEX.laserEmitter, 32, 16, drawLaserEmitter);
  makeCanvas(scene, TEX.snowflake, 6, 6, (ctx) => {
    circle(ctx, 3, 3, 3);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fill();
  });
  addStripFrames(scene, TEX.glitch, 2, 32);
}

export function createGameTextures(scene: Phaser.Scene): void {
  createWorldTextures(scene);
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and walker are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawHero(ctx);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  addStripFrames(scene, TEX.walker, 2, 32);
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, size: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, size);
  }
}
