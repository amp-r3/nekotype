import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { allKanaRows } from '@nekotype/engine';
import { WORDS_NEW } from '@nekotype/model';
import type { EventDraft } from '@nekotype/shared/types';
import set from '../src/entities/prompt/content/kana-words.json' with { type: 'json' };
import { seedLog } from './lib/app';
import { learnedLog, romajiOfWord } from './lib/kana';
import { answer, FIELD } from './lib/learn';
import { rulesLog } from './lib/words';

const HOUR_MS = 3_600_000;

/** Every hiragana kana of the table: with all of them learned none is new. */
const HIRAGANA = allKanaRows.flatMap((row) =>
  row.entries.flatMap((entry) => (entry.hiragana === undefined ? [] : [entry.hiragana])),
);

/** Every record of the learning log and of `meta`, as IndexedDB holds them. */
function stored(page: Page): Promise<unknown> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('nekotype');
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
    const all = (store: string): Promise<unknown[]> =>
      new Promise((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(request.error);
        };
      });
    const records = { log: await all('log'), meta: await all('meta') };
    db.close();
    return records;
  });
}

test('with nothing due, reading words leaves the log as it was (P12 plan, D10)', async ({
  page,
}) => {
  // Learned today and reviewed every 2 hours since: by that habit nothing is due before the evening.
  const base = [...rulesLog(9 * HOUR_MS), ...learnedLog(HIRAGANA, 8 * HOUR_MS)];
  const last = base.slice(-HIRAGANA.length);
  const habit = [2, 4, 6].flatMap((hours) =>
    last.map((event) => ({ ...event, at: event.at + hours * HOUR_MS })),
  );
  // The new words of the day are taken too, or the words would be the main action (P13 plan, D14).
  const at = Date.now() - 60_000;
  const words: EventDraft[] = [
    { t: 'words', at, tz: -new Date().getTimezoneOffset() },
    ...set.words
      .slice(0, WORDS_NEW[1])
      .map(({ text }): EventDraft => ({ t: 'intro', at, k: `word:${text}` })),
  ];
  await seedLog(page, '/', [...base, ...habit, ...words]);

  await expect(page.getByTestId('home-reason')).toHaveText('nothing to review now');
  const offer = page.getByRole('button', { name: 'read words' });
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
