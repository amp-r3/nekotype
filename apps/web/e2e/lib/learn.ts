import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { soundOf } from '@nekotype/engine';
import { seedLog } from './app';
import { passPause } from './clock';
import { learnedLog, romajiOf, romajiOfWord } from './kana';

/** The hidden field of a learning session, in either language: every key of recall goes through it. */
export const FIELD = 'input:is([aria-label="Kana answer input"], [aria-label="Ввод ответа"])';

async function text(page: Page, selector: string): Promise<string> {
  return (await page.locator(selector).first().textContent()) ?? '';
}

// A touch screen types through the on-screen keyboard: beforeinput/input events without keydown.
async function typeRomaji(page: Page, romaji: string, screenKeyboard: boolean): Promise<void> {
  if (!screenKeyboard) {
    await page.keyboard.type(romaji);
    return;
  }
  for (const char of romaji) await page.keyboard.insertText(char);
}

/** On from a held answer: Enter, or the `next` button of a touch screen. */
export async function goOn(page: Page, touch: boolean): Promise<void> {
  if (touch) await page.getByRole('button', { name: 'next' }).tap();
  else await page.keyboard.press('Enter');
}

/** The home of `/` once it is ready: its reason, or the question of a first visit. */
export function homeReady(page: Page): Locator {
  return page.getByTestId('home-reason').or(page.getByTestId('home-first'));
}

/** Starts a learning session from the home: `continue`, or on a first visit `start from zero`. */
export async function startFromHome(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(continue|start from zero)/ }).click();
}

const played = (page: Page): Promise<readonly string[] | undefined> =>
  page.evaluate<readonly string[] | undefined>('window.__played');

/**
 * Listens to the task by ear on screen once more and gives the position of the kana it asks: the
 * page names it nowhere, so only the audio of `fakeSound` tells.
 */
export async function heardOption(page: Page, touch: boolean): Promise<number> {
  const before = (await played(page))?.length ?? 0;
  // A key pressed before the task is on screen is ignored by design.
  await expect(async () => {
    if (touch) await page.getByTestId('task-listen').tap();
    else await page.keyboard.press('Space');
    expect((await played(page))?.length).toBeGreaterThan(before);
  }).toPass();
  const sound = (await played(page))?.at(-1);
  const labels = await page.locator('.nk-opt .nk-opt__label').allTextContents();
  const index = labels.findIndex((label) => soundOf(label) === sound);
  expect(index, `${String(sound)} among ${labels.join(' ')}`).toBeGreaterThanOrEqual(0);
  return index;
}

/** `can't listen now`: the same kana asked without sound takes the place of the task by ear. */
export async function refuseToListen(page: Page, touch: boolean): Promise<void> {
  if (touch) await page.locator('.nk-task__show').tap();
  else await page.keyboard.press('Escape');
  await expect(page.getByTestId('task-listen')).toHaveCount(0);
}

// Plays one task of whatever kind is on screen, correctly; a task by ear needs `fakeSound`, and
// without it is asked another way. On a page whose clock the test owns the next task follows at once.
export async function answer(page: Page, tapOptions: boolean): Promise<void> {
  await answerTask(page, tapOptions);
  await passPause(page);
}

async function answerTask(page: Page, tapOptions: boolean): Promise<void> {
  const task = page.getByTestId('kana-task');
  const kind = await task.getAttribute('data-kind');
  if (kind === 'introduction') {
    const hint = await page.locator('.nk-task__ghost').getAttribute('aria-label');
    await typeRomaji(page, hint ?? '', tapOptions);
  } else if (kind === 'recall') {
    const romaji = romajiOf.get(await text(page, '[data-task-kana]'));
    expect(romaji).toBeDefined();
    await typeRomaji(page, romaji ?? '', tapOptions);
  } else if (kind === 'word') {
    const word = await page.locator('.nk-word__kana').getAttribute('aria-label');
    await typeRomaji(page, romajiOfWord(word ?? ''), tapOptions);
    // A word waits with its meaning; a fluency run (the same kind of card) with `done`.
    await expect(task).toHaveClass(/is-held/);
    await goOn(page, tapOptions);
  } else if (kind === 'break') {
    // The screen of the closing word (the round's is its test's own), then the word.
    await page.getByRole('button', { name: 'start' }).click();
    await expect(task).not.toHaveAttribute('data-kind', 'break');
    await answerTask(page, tapOptions);
  } else {
    const byEar = (await page.getByTestId('task-listen').count()) > 0;
    if (byEar && (await played(page)) === undefined) {
      await refuseToListen(page, tapOptions);
      await answerTask(page, tapOptions);
      return;
    }
    const options = page.locator('.nk-opt');
    let index: number;
    if (byEar) index = await heardOption(page, tapOptions);
    else {
      const wanted = await text(page, '[data-testid="task-prompt"]');
      const labels = await options.locator('.nk-opt__label').allTextContents();
      index = labels.findIndex((label) => romajiOf.get(label) === wanted);
    }
    expect(index).toBeGreaterThanOrEqual(0);
    if (tapOptions) {
      await options.nth(index).tap();
      // A tap keeps the focus in the field: the on-screen keyboard stays open.
      await expect(page.locator(FIELD)).toBeFocused();
    } else await page.keyboard.press(`Digit${String(index + 1)}`);
  }
}

/** A month: long enough for any learned kana to be due again. */
const MONTH_MS = 30 * 864e5;

/**
 * Starts a session whose first task is the recall of `kana`: it was learned a month ago, so it is
 * the one due kana, and the planner takes it first. Waits until the hidden field has the focus: a
 * key pressed before the task is on screen is ignored by design.
 */
export async function openRecall(page: Page, kana = 'あ'): Promise<void> {
  await seedLog(page, '/', learnedLog([kana], MONTH_MS));
  await page.getByRole('button', { name: 'continue' }).click();
  await expect(page.getByTestId('task-session')).toHaveText('learning · 1 of 30');
  await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'recall');
  await expect(page.locator(FIELD)).toBeFocused();
}
