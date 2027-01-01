import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { EventDraft, WordKey } from '@nekotype/shared/types';
import set from '../src/entities/prompt/content/kana-words.json' with { type: 'json' };
import { seedLog } from './lib/app';
import { ownClock, pass } from './lib/clock';
import { learnedLog, romajiOfWord } from './lib/kana';
import { answer, FIELD } from './lib/learn';
import { BASIC_HIRAGANA, rulesLog } from './lib/words';

// The word session from the home (P13 plan, D14; docs/spec/learning-words.md), by keyboard alone.

const DAY_MS = 864e5;
const MONTH_MS = 30 * DAY_MS;

const meaningOf = new Map(set.words.map((word) => [word.text, word.meaning.en]));

/** Two words of the set introduced two days ago: their first check is due. */
const DUE = ['これ', 'それ'] as const;
function wordsLog(): EventDraft[] {
  const at = Date.now() - 2 * DAY_MS;
  return [
    { t: 'words', at, tz: 0 },
    ...DUE.map((text, i): EventDraft => {
      const k: WordKey = `word:${text}`;
      return { t: 'intro', at: at + i * 1000, k };
    }),
  ];
}

const line = (page: Page) => page.getByTestId('task-session');
const task = (page: Page) => page.getByTestId('kana-task');
const learnWords = (page: Page) => page.getByRole('button', { name: /^learn words/ });

/** The action of the key `1` on a new word once it is read; the live region says it too. */
const knowIt = (page: Page) => task(page).getByText('I already know it');

async function wordOnScreen(page: Page): Promise<string> {
  return (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
}

/** Types the reading of the word on screen. */
async function read(page: Page): Promise<string> {
  await expect(page.locator(FIELD)).toBeFocused();
  const word = await wordOnScreen(page);
  await page.keyboard.type(romajiOfWord(word));
  return word;
}

/** Answers the question about `word` with a digit: its meaning, or another one. */
async function answerMeaning(page: Page, word: string, right: boolean): Promise<string> {
  const options = page.locator('.nk-opt');
  await expect(options).toHaveCount(4);
  const labels = await options.locator('.nk-opt__label').allTextContents();
  const at = labels.findIndex((label) => (label === meaningOf.get(word)) === right);
  expect(at).toBeGreaterThanOrEqual(0);
  // The question takes no answer in its first 0.4 seconds.
  await pass(page, 450);
  await page.keyboard.press(`Digit${String(at + 1)}`);
  return labels[at] ?? '';
}

test('a word session by keyboard alone: new words, checks, a wrong meaning, the round, the end', async ({
  page,
}) => {
  await ownClock(page);
  await seedLog(page, '/', [
    ...rulesLog(MONTH_MS + 1000),
    ...learnedLog(BASIC_HIRAGANA, MONTH_MS),
    ...wordsLog(),
  ]);
  await expect(page.getByTestId('home-learn-numbers')).toHaveText('2 to review, 3 new');
  await expect(page.getByRole('button', { name: /^continue/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(learnWords(page)).toBeFocused();
  await page.keyboard.press('Enter');

  // The numbers of the row are the tasks of the session: 2 + 3.
  const fresh: string[] = [];
  let missed = '';
  let chosen = '';
  for (let n = 1; n <= 5; n++) {
    await expect(line(page)).toHaveText(`words · ${String(n)} of 5`);
    const isNew = (await page.locator('.nk-task__caption').textContent()) === 'new word';
    const word = await read(page);
    if (isNew) {
      fresh.push(word);
      await expect(knowIt(page)).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(page.locator('.nk-word__meaning')).toHaveText(meaningOf.get(word) ?? '');
      await page.keyboard.press('Enter');
    } else if (missed === '') {
      missed = word;
      chosen = await answerMeaning(page, word, false);
      await expect(page.locator('.nk-opt')).toHaveCount(2);
      await page.keyboard.press('Enter');
    } else {
      await answerMeaning(page, word, true);
    }
  }
  expect(fresh).toHaveLength(3);
  expect(DUE).toContain(missed);

  // The round: the new words, then the one with a wrong meaning.
  await expect(task(page)).toHaveAttribute('data-kind', 'break');
  await expect(
    page.getByRole('heading', { name: 'once more: new words and errors' }),
  ).toBeVisible();
  await page.keyboard.press('Enter');
  for (const [at, expected] of [...fresh, missed].entries()) {
    await expect(line(page)).toHaveText(`round · ${String(at + 1)} of 4`);
    if ((await page.locator('.nk-opt').count()) === 0) await read(page);
    expect(await wordOnScreen(page)).toBe(expected);
    await answerMeaning(page, expected, true);
  }

  await expect(page.getByTestId('words-end')).toBeVisible();
  await expect(page.getByTestId('words-end-checked')).toContainText('2 words');
  const error = page.getByTestId('words-end-missed');
  await expect(error).toHaveCount(1);
  await expect(error).toHaveAttribute('data-word', missed);
  await expect(error).toContainText(chosen);
  await page.keyboard.press('Enter');

  // Home: the words are done for today, and the kana wait as before.
  await expect(page.getByTestId('home-learn-done')).toHaveText('words: next check tomorrow');
  await expect(learnWords(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^continue/ })).toBeFocused();
  await page.reload();
  await expect(page.getByTestId('home-learn-done')).toHaveText('words: next check tomorrow');
});

test('a learner of both tracks takes a word session offline, once the prefetch is done', async ({
  page,
  context,
}) => {
  // The session needs the word chunks of both tracks; the home loads that of the selected one.
  await seedLog(page, '/', [
    ...rulesLog(MONTH_MS + 1000),
    ...learnedLog([...BASIC_HIRAGANA, 'ア', 'イ', 'ウ'], MONTH_MS),
  ]);
  await expect(learnWords(page)).toBeVisible();
  // What the idle prefetch brings last: the code of a word session.
  const loaded = (name: string): Promise<unknown> =>
    page.waitForFunction(
      (part) => performance.getEntriesByType('resource').some(({ name }) => name.includes(part)),
      name,
    );
  await loaded('/session-words-');
  await loaded('/words-hiragana-');
  await loaded('/words-katakana-');
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  await learnWords(page).focus();
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveText('words · 1 of 3');
  const word = await read(page);
  await expect(knowIt(page)).toBeVisible();
  await page.keyboard.press('Digit1');
  // `I already know it`: the question at once.
  await answerMeaning(page, word, true);
  await expect(line(page)).toHaveText(/^words · 2 of /);
  await page.getByRole('button', { name: 'leave session' }).click();
  await expect(learnWords(page)).toBeVisible();
});

test('a kana session leads into the words with one Enter', async ({ page }) => {
  await ownClock(page);
  await seedLog(page, '/', learnedLog(['あ', 'い', 'う', 'え', 'お'], MONTH_MS));
  await expect(page.getByRole('button', { name: /^continue/ })).toBeFocused();
  await page.keyboard.press('Enter');
  for (let n = 1; n <= 30; n++) {
    await expect(line(page)).toHaveText(`learning · ${String(n)} of 30`);
    await answer(page, false);
  }

  await expect(page.getByRole('heading', { name: 'session summary' })).toBeVisible();
  await expect(page.getByTestId('summary-learn-numbers')).toContainText('new');
  await expect(learnWords(page)).toContainText('enter');
  await page.keyboard.press('Enter');
  await expect(line(page)).toHaveText(/^words · 1 of /);
});
