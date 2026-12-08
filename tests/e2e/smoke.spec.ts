import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke tests.
 *
 * They prove the built game boots, reaches a level, survives input, completes
 * a level, unlocks the next one, and starts it — all without a runtime error.
 *
 *   npx playwright install chromium
 *   npm run test:e2e
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await expect.poll(() => activeScenes(page)).toContain('Title');
}

async function bootToLevel(page: Page): Promise<void> {
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  expect(await activeScenes(page)).toContain('LevelSelect');

  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);

  const scenes = await activeScenes(page);
  expect(scenes).toContain('Game');
  expect(scenes).toContain('Hud');
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  // Move the player onto the goal instead of playing the whole level. This
  // tests the completion -> save -> next-level path without a long input
  // sequence that would be brittle.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '1-2';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Decodify: Bit Flip toggles the world and the Glitch Room works offline', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);

  // Judge shortcut, then quick-play 2-1 (third card).
  await page.keyboard.press('u');
  await page.waitForTimeout(400);
  await page.keyboard.press('Digit3');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.isActive('Game') && game.scene.getScene('Game').levelDef?.id === '2-1';
  });
  await page.waitForTimeout(300);

  const bitBefore = await page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').level.activeBit,
  );
  await page.keyboard.press('x');
  await page.waitForTimeout(250);
  const bitAfter = await page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').level.activeBit,
  );
  expect(bitBefore).toBe(0);
  expect(bitAfter).toBe(1);

  // E is the guide's phase-shift key; H shows a hint without blocking play.
  await page.keyboard.press('e');
  await page.keyboard.press('h');
  await page.waitForTimeout(250);
  const bitAgain = await page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game').level.activeBit,
  );
  expect(bitAgain).toBe(0);

  // Back to level select and open a Glitch Room: no gateway, so it must be procedural.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('q');
  await page.waitForTimeout(500);
  await page.keyboard.press('g');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const id: string | undefined = game.scene.getScene('Game')?.levelDef?.id;
      return game.scene.isActive('Game') && Boolean(id?.startsWith('glitch-'));
    },
    null,
    { timeout: 8000 },
  );

  expect(errors, errors.join('\n')).toEqual([]);
});

test('Decodify: settings overlay, codebook, and the Kernel boss arena load cleanly', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await page.keyboard.press('u');
  await page.waitForTimeout(400);

  // Settings overlay opens and closes (arrow keys must reach Phaser).
  await page.keyboard.press('o');
  await page.waitForTimeout(300);
  expect(await activeScenes(page)).toContain('Settings');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  expect(await activeScenes(page)).not.toContain('Settings');

  // Codebook overlay.
  await page.keyboard.press('c');
  await page.waitForTimeout(200);
  await page.keyboard.press('c');

  // Boss arena: 2-4 is the sixth card.
  await page.keyboard.press('Digit6');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    return game.scene.isActive('Game') && scene?.levelDef?.id === '2-4';
  });
  await page.waitForTimeout(800);
  const boss = await page.evaluate(() => {
    const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
    const kernel = scene.groups.bosses.getChildren()[0];
    return { hp: kernel?.hp, sealed: scene.level.goal.sealed };
  });
  expect(boss).toEqual({ hp: 4, sealed: true });
  expect(errors, errors.join('\n')).toEqual([]);
});
