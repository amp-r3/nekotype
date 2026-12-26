import { test, expect } from '@playwright/test';
import { seedLog } from './lib/app';
import { romajiOfWord } from './lib/kana';
import { answer, FIELD } from './lib/learn';
import { nothingDueLog, readOffer, stored } from './lib/reading';

test('with nothing due, reading words leaves the log as it was (P12 plan, D10)', async ({
  page,
}) => {
  await seedLog(page, '/', nothingDueLog());

  await expect(page.getByTestId('home-reason')).toHaveText('nothing to review now');
  const offer = readOffer(page);
  await expect(offer).toBeVisible();
  await expect(offer).not.toBeFocused();
  const before = await stored(page);

  await offer.click();
  await expect(page.locator(FIELD)).toBeFocused();
  const line = page.getByTestId('task-session');
  const read: string[] = [];
  for (let n = 1; n <= 20; n++) {
    await expect(line).toHaveText(`reading · ${String(n)} of 20`);
    const word = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
    read.push(word);
    if (n !== 3) {
      await answer(page, false);
      continue;
    }
    // Two keys that begin no kana: its first kana is wrong, shown first, then the word.
    await page.keyboard.type(`qq${romajiOfWord(word)}`);
    await expect(page.locator('.nk-task__right')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('.nk-word__meaning')).toBeVisible();
    await page.keyboard.press('Enter');
  }
  expect(new Set(read).size).toBe(20);

  await expect(line).toHaveText('round · 1 kana');
  await expect(page.locator('.nk-break__d')).toHaveText('each comes back once, then the end');
  await page.keyboard.press('Enter');
  await expect(line).toHaveText('round · 1 of 1');
  await answer(page, false);

  await expect(page.getByRole('heading', { name: 'reading' })).toBeVisible();
  await expect(page.getByTestId('reading-count')).toHaveText('20 words');
  await expect(page.getByTestId('reading-wrong')).toHaveText('1 word');
  const tiles = page.getByTestId('word-tile');
  await expect(tiles).toHaveCount(20);
  // A word is a button to its card, and the one read wrong says so to a pointer.
  const wrong = page.locator(`[data-word="${read[2] ?? ''}"]`);
  await wrong.hover();
  await expect(page.getByRole('tooltip')).toHaveCSS('opacity', '1');
  await wrong.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(wrong).toBeFocused();

  await page.getByRole('button', { name: 'go home' }).click();
  await expect(offer).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await page.reload();
  await expect(page.getByTestId('home-reason')).toHaveText('nothing to review now');
  expect(await stored(page)).toEqual(before);
});
