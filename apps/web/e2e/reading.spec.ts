import { test, expect } from '@playwright/test';
import { seedLog } from './lib/app';
import { romajiOfWord } from './lib/kana';
import { answer, FIELD } from './lib/learn';
import { nothingDueLog, readOffer, stored } from './lib/reading';

// A reading of words alone, left early: its end is the only list that marks a word, by a tip that
// only a stylesheet shows. The whole reading is in `sentences.spec.ts`.
test('with nothing due, a reading left early marks the word read wrong and leaves the log as it was (P12 plan, D10)', async ({
  page,
}) => {
  await seedLog(page, '/', nothingDueLog());
  const offer = readOffer(page);
  await expect(offer).toBeVisible();
  const before = await stored(page);
  await offer.click();
  await expect(page.locator(FIELD)).toBeFocused();
  const line = page.getByTestId('task-session');
  await expect(line).toHaveText('reading · 1 of 20');
  await answer(page, false);
  await expect(line).toHaveText('reading · 2 of 20');
  // Two keys that begin no kana: its first kana is wrong, shown first, then the word.
  const word = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
  await page.keyboard.type(`qq${romajiOfWord(word)}`);
  await expect(page.locator('.nk-task__right')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.nk-word__meaning')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(line).toHaveText('reading · 3 of 20');
  await page.getByRole('button', { name: 'leave session' }).click();

  await expect(page.getByTestId('reading-count')).toHaveText('2 words');
  await expect(page.getByTestId('reading-wrong')).toHaveText('1 word');
  // A word is a button to its card, and the one read wrong says so to a pointer.
  const wrong = page.locator(`[data-word="${word}"]`);
  await wrong.hover();
  await expect(page.getByRole('tooltip')).toHaveCSS('opacity', '1');
  await wrong.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(wrong).toBeFocused();
  await page.getByRole('button', { name: 'go home' }).click();
  await expect(offer).toBeVisible();
  expect(await stored(page)).toEqual(before);
});
