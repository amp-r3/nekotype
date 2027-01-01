import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedLog } from './lib/app';
import { ownClock } from './lib/clock';
import { learnedLog, romajiOfWord } from './lib/kana';
import { answer, FIELD } from './lib/learn';
import { rulesLog, serveWords, wordsFrom } from './lib/words';

const MONTH_MS = 30 * 864e5;

async function startSession(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'continue' }).click();
  await expect(page.locator(FIELD)).toBeFocused();
}

/** Answers the tasks before task `n`, each right. */
async function playTo(page: Page, n: number, touch = false, from = 1): Promise<void> {
  for (let i = from; i < n; i++) {
    await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(i)} of 30`);
    await answer(page, touch);
  }
  await expect(page.getByTestId('task-session')).toHaveText(`learning · ${String(n)} of 30`);
}

test.describe('words in a session (P9 plan, PR 17; decisions 163–166)', () => {
  test.beforeEach(({ page }) => ownClock(page));

  test('on a phone over its keyboard a word and its error keep their key line in view @mobile', async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width: 360, height: 280 });
    // A meaning of 60 characters, as the design draws it.
    const meaning = 'all; completely; thoroughly; entirely; quite; utterly; wholly';
    await serveWords(
      page,
      wordsFrom(Array.from('いしかきく'), 90).flatMap((w) => [w, `${w}お`]),
      () => meaning,
    );
    await seedLog(page, '/', [
      ...rulesLog(MONTH_MS + 1000),
      ...learnedLog(Array.from('いしかきくお'), MONTH_MS),
    ]);
    await startSession(page);
    await playTo(page, 6, isMobile);
    const type = async (romaji: string): Promise<void> => {
      if (isMobile) for (const char of romaji) await page.keyboard.insertText(char);
      else await page.keyboard.type(romaji);
    };
    const bottom = async (): Promise<number | null> => {
      const box = await page.locator('.nk-task__foot').boundingBox();
      return box === null ? null : box.y + box.height;
    };
    const text = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
    await expect.poll(bottom, 'typing').toBeLessThanOrEqual(280);
    // A reveal shows the mnemonic of the kana at the caret in the notice line (decision 210).
    if (isMobile) await page.locator('.nk-task__show').tap();
    else await page.keyboard.press('Escape');
    await expect(page.locator('.nk-task__notice .nk-mnemo').filter({ visible: true })).toHaveCount(
      1,
    );
    await expect.poll(bottom, 'revealed').toBeLessThanOrEqual(280);
    await type(`qq${romajiOfWord(text)}`);
    await expect(page.locator('.nk-task__right')).toBeVisible();
    await expect.poll(bottom, 'the first wrong kana').toBeLessThanOrEqual(280);
    if (isMobile) await page.getByRole('button', { name: 'next' }).tap();
    else await page.keyboard.press('Enter');
    await expect(page.locator('.nk-word__meaning')).toHaveText(meaning);
    await expect(page.locator('.nk-task__foot-promise')).toBeVisible();
    await expect(page.getByRole('button', { name: 'report a problem' })).toBeVisible();
    await expect.poll(bottom, 'the word and its meaning').toBeLessThanOrEqual(280);
  });
});
