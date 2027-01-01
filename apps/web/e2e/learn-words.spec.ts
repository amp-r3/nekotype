import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedLog } from './lib/app';
import { ownClock } from './lib/clock';
import { learnedLog, romajiOfWord } from './lib/kana';
import { answer, FIELD } from './lib/learn';
import { BASIC_HIRAGANA, rulesLog, serveWords, wordsFrom } from './lib/words';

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

  test('a rule comes on an example after 5 kana tasks, then a shipped word with its meaning', async ({
    page,
  }) => {
    await seedLog(page, '/', learnedLog(BASIC_HIRAGANA, MONTH_MS));
    await startSession(page);
    await playTo(page, 6);

    // The shipped words that need っ are readable but for the rule: it comes first.
    const task = page.getByTestId('kana-task');
    const caption = page.locator('.nk-task__caption');
    await expect(task).toHaveAttribute('data-kind', 'introduction');
    await expect(caption).toHaveText('rule');
    await expect(page.locator('.nk-word__mark')).toHaveText('っ');
    await expect(page.locator('.nk-word__note')).toHaveText('っ doubles the next consonant');
    await answer(page, false);

    await playTo(page, 12, false, 7);
    await expect(task).toHaveAttribute('data-kind', 'word');
    await expect(caption).toHaveText('word');
    const word = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
    // The two slots after a rule take words that need it.
    expect(word).toContain('っ');
    expect(word).toMatch(/^[ぁ-んー]+$/);
    const romaji = romajiOfWord(word);
    await page.keyboard.type(romaji.slice(0, -1));
    await expect(page.locator('.nk-word__t.is-typed').first()).toBeVisible();
    await expect(page.locator('.nk-word__meaning')).toHaveCount(0);
    await page.keyboard.type(romaji.slice(-1));
    await expect(page.locator('.nk-word__reading')).toHaveText(romaji);
    await expect(page.locator('.nk-word__meaning')).not.toBeEmpty();
    // It waits: letters do nothing.
    await page.keyboard.type('a');
    await expect(page.getByTestId('task-session')).toHaveText('learning · 12 of 30');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('task-session')).toHaveText('learning · 13 of 30');
  });

  test('a session with an error in a word closes on a word of its kana, then its round', async ({
    page,
  }) => {
    const kana = BASIC_HIRAGANA.slice(0, 10);
    await serveWords(page, wordsFrom(kana, 90));
    await seedLog(page, '/', learnedLog(kana, MONTH_MS));
    await startSession(page);
    await playTo(page, 6);

    const task = page.getByTestId('kana-task');
    const text = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
    const [first = ''] = text;
    // Two keys that begin no kana: the first kana is wrong, and no kana is named.
    await page.keyboard.type(`qq${romajiOfWord(text)}`);
    await expect(task).toHaveAttribute('data-kind', 'recall');
    await expect(page.locator('.nk-task__caption')).toHaveText(`word · ${text}`);
    await expect(page.locator('.nk-task__right [data-task-kana]')).toHaveText(first);
    await page.keyboard.press('Enter');
    await expect(page.locator('.nk-word__t.is-wrong')).toHaveText(first);
    await expect(page.locator('.nk-word__meaning')).toHaveText(`meaning of ${text}`);
    await expect(page.locator('.nk-task__promise')).toHaveText(
      `${first} comes back at the end of the session`,
    );
    await page.keyboard.press('Enter');

    await playTo(page, 30, false, 7);
    // The closing word: its screen, then a word of the session's kana.
    await expect(task).toHaveAttribute('data-kind', 'break');
    await expect(page.getByRole('heading', { name: 'one last word' })).toBeVisible();
    const seen = (await page.locator('.nk-break__k').textContent()) ?? '';
    await page.keyboard.press('Enter');
    await expect(page.locator('.nk-task__caption')).toHaveText("a word of today's kana");
    const closing = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
    expect(Array.from(closing).every((each) => seen.includes(each))).toBe(true);
    await page.keyboard.type(romajiOfWord(closing));
    await expect(page.locator('.nk-word__meaning')).toBeVisible();
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('task-session')).toHaveText('round · 1 kana');
    await expect(page.locator('.nk-break__k')).toHaveText(first);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('task-session')).toHaveText('round · 1 of 1');
    await answer(page, false);
    await expect(page.getByRole('heading', { name: 'session summary' })).toBeVisible();
  });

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
