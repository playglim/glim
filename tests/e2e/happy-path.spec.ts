import { test, expect } from '@playwright/test';
import { createSmokeLevel, deleteLevel } from './test-helpers';

test.describe('Glim happy path', () => {
  let levelId: string;

  test.beforeAll(async () => {
    levelId = await createSmokeLevel();
  });

  test.afterAll(async () => {
    if (levelId) await deleteLevel(levelId);
  });

  test('player loads, character can move and reach the EXIT', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

    await page.goto(`/?levelId=${levelId}`);

    await page.waitForSelector('canvas', { timeout: 10_000 });

    // The level name moved from #message to the document title in 7db0717.
    await expect(page).toHaveTitle(/E2E Smoke/, { timeout: 10_000 });

    await page.locator('canvas').click();

    for (let i = 0; i < 80; i++) {
      await page.keyboard.down('ArrowRight');
      if (i % 20 === 0) await page.keyboard.press('Space');
      await page.waitForTimeout(50);
    }
    await page.keyboard.up('ArrowRight');

    await expect(page.locator('#modal.show')).toBeVisible({ timeout: 8_000 });
    await expect(page.locator('#modal-title')).toHaveText('You won!');

    const unexpectedErrors = consoleErrors.filter((e) =>
      !e.includes('Multiplayer')
      && !e.includes('WebSocket')
      && !e.includes('matchmake')
      && !e.includes('ERR_FAILED')
      && !e.includes('CORS'),
    );
    expect(unexpectedErrors).toEqual([]);
  });
});
