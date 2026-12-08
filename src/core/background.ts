import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors,
 * plus optional stars, aurora ribbons and falling snow from the theme.
 * No textures, no assets.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  heightPx: number = GAME.HEIGHT,
): void {
  scene.cameras.main.setBackgroundColor(theme.sky);
  // Tall levels: shift each parallax layer so it sits at the screen bottom
  // when the camera is at the bottom of the level.
  const extra = Math.max(0, heightPx - GAME.HEIGHT);
  const lift = (factor: number) => extra * factor;

  if (theme.stars) createStars(scene);
  if (theme.aurora) createAurora(scene);

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, theme.stars ? 0.1 : 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, theme.stars ? 0.22 : 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.y = lift(0.25);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.y = lift(0.45);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  // Snow caps on the near hills for winter themes.
  if (theme.ground === 'snow') {
    near.fillStyle(0xffffff, 0.55);
    for (let x = 40; x < nearWidth + 200; x += 240) {
      near.fillEllipse(x, GAME.HEIGHT - 76, 150, 34);
    }
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.y = lift(0.1);
  clouds.fillStyle(theme.cloud, theme.ground === 'circuit' ? 0.18 : 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }

  if (theme.snow) createSnow(scene);
  if (theme.ground === 'circuit') createDataRain(scene);
}

function createStars(scene: Phaser.Scene): void {
  const rand = seededRandom(42);
  const stars = scene.add
    .graphics()
    .setScrollFactor(0.05)
    .setDepth(DEPTH.background + 1);
  for (let i = 0; i < 90; i++) {
    const size = rand() < 0.15 ? 2 : 1;
    stars.fillStyle(0xffffff, 0.35 + rand() * 0.55);
    stars.fillRect(Math.floor(rand() * GAME.WIDTH * 1.4), Math.floor(rand() * 300), size, size);
  }
  scene.tweens.add({
    targets: stars,
    alpha: 0.6,
    duration: 1800,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
}

function createAurora(scene: Phaser.Scene): void {
  const colors = [0x7ef2d0, 0x3ad8ff, 0xb28dff];
  colors.forEach((color, i) => {
    const ribbon = scene.add
      .graphics()
      .setScrollFactor(0.08)
      .setDepth(DEPTH.background + 2)
      .setAlpha(0.16);
    ribbon.fillStyle(color, 1);
    const baseY = 70 + i * 26;
    for (let x = -100; x < GAME.WIDTH * 1.5; x += 14) {
      const y = baseY + Math.sin((x + i * 80) / 90) * 22;
      ribbon.fillRect(x, y, 14, 44 + Math.sin(x / 40) * 14);
    }
    scene.tweens.add({
      targets: ribbon,
      alpha: 0.3,
      x: 30 - i * 20,
      duration: 3200 + i * 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  });
}

function createSnow(scene: Phaser.Scene): void {
  // Two layers: small slow flakes behind the action, a few big ones in front.
  const back = scene.add.particles(0, -10, TEX.snowflake, {
    x: { min: -40, max: GAME.WIDTH + 40 },
    lifespan: 9000,
    speedY: { min: 22, max: 46 },
    speedX: { min: -14, max: 10 },
    scale: { min: 0.35, max: 0.7 },
    alpha: { min: 0.45, max: 0.85 },
    frequency: 110,
    quantity: 1,
  });
  back.setScrollFactor(0).setDepth(DEPTH.clouds + 1);
  back.fastForward(8000);

  const front = scene.add.particles(0, -10, TEX.snowflake, {
    x: { min: -40, max: GAME.WIDTH + 40 },
    lifespan: 6000,
    speedY: { min: 60, max: 95 },
    speedX: { min: -30, max: 0 },
    scale: { min: 0.9, max: 1.3 },
    alpha: { min: 0.5, max: 0.8 },
    frequency: 420,
    quantity: 1,
  });
  front.setScrollFactor(0).setDepth(DEPTH.effects + 1);
  front.fastForward(5000);
}

function createDataRain(scene: Phaser.Scene): void {
  const rain = scene.add.particles(0, -10, TEX.particle, {
    x: { min: 0, max: GAME.WIDTH },
    lifespan: 5000,
    speedY: { min: 90, max: 160 },
    scaleX: 0.25,
    scaleY: { min: 0.8, max: 1.6 },
    alpha: { start: 0.5, end: 0 },
    tint: [0x3ad8ff, 0xff5fa2, 0x7ef2d0],
    frequency: 90,
  });
  rain.setScrollFactor(0).setDepth(DEPTH.clouds + 1);
  rain.fastForward(4000);
}
