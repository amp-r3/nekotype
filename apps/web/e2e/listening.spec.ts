import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { soundOf } from '@nekotype/engine';
import { intro } from '@nekotype/model/testing';
import { seedLog } from './lib/app';
import { ownClock } from './lib/clock';
import { FIELD, answer, goOn, heardOption, refuseToListen } from './lib/learn';
import { fakeSound } from './lib/sound';

// The tasks by ear (docs/spec/learning-sound.md, "Listening"; P10, acceptance 2, 4 and 5) in a real
// browser: the keyboard alone, taps alone, and the height a phone leaves over its keyboard.

// The same draws in every run, from the lower half: half of the tasks of a learning kana are then a
// choice, and every one of those is by ear.
const DRAWS = `{
  let state = 7;
  Math.random = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647 / 2;
  };
}`;

// Some look alike (ぬ, め, ね) and some do not; all are being learned, so the session asks them at once.
const KANA = ['あ', 'い', 'ぬ', 'め', 'ね'];

async function openByEar(page: Page): Promise<() => Promise<readonly string[]>> {
  const played = await fakeSound(page);
  await page.addInitScript(DRAWS);
  const now = Date.now();
  await seedLog(
    page,
    '/',
    KANA.map((kana, at) => intro(`hiragana:${kana}`, { at: now - 600_000 + at * 1000 })),
  );
  return played;
}

const onTask = (n: number): RegExp => new RegExp(` ${String(n)} (of|из) 30$`);

/** Plays on, right, until a task by ear is on screen; gives its number. */
async function toListening(page: Page, touch: boolean, from: number): Promise<number> {
  for (let n = from; n <= 30; n++) {
    await expect(page.getByTestId('task-session')).toHaveText(onTask(n));
    await expect(page.locator(FIELD)).toBeFocused();
    if ((await page.getByTestId('task-listen').count()) > 0) return n;
    await answer(page, touch);
  }
  throw new Error('the session asks nothing by ear');
}

test.beforeEach(({ page }) => ownClock(page));

test('a session asks by ear: right, wrong and refused, by the keys or by taps @mobile', async ({
  page,
  isMobile,
}) => {
  const played = await openByEar(page);
  await page.getByRole('button', { name: /^continue/ }).click();
  const task = page.getByTestId('kana-task');
  const cards = page.locator('.nk-opt');
  const pick = async (index: number): Promise<void> => {
    if (isMobile) await cards.nth(index).tap();
    else await page.keyboard.press(`Digit${String(index + 1)}`);
  };
  const last = async (): Promise<string | undefined> => (await played()).at(-1);

  // Right: nothing more is heard, and the session goes on by itself.
  let n = await toListening(page, isMobile, 1);
  await expect(page.locator('.nk-task__caption')).toHaveText('which kana do you hear?');
  let right = await heardOption(page, isMobile);
  const before = (await played()).length;
  await pick(right);
  await expect(page.getByTestId('task-session')).toHaveText(onTask(n + 1));
  expect((await played()).slice(before)).toHaveLength(
    (await page.getByTestId('task-listen').count()) > 0 ? 1 : 0,
  );

  // Wrong: held, with the right kana played; then each of the two cards plays its own.
  n = await toListening(page, isMobile, n + 1);
  right = await heardOption(page, isMobile);
  const wrong = (right + 1) % 4;
  const sounds = (await cards.locator('.nk-opt__label').allTextContents()).map(soundOf);
  const heard = (await played()).length;
  await pick(wrong);
  await expect(task).toHaveClass(/is-held/);
  await expect(page.getByTestId('task-prompt')).toHaveText(sounds[right] ?? '');
  await pick(wrong);
  await expect.poll(last).toBe(sounds[wrong]);
  await pick(right);
  await expect.poll(last).toBe(sounds[right]);
  expect((await played()).slice(heard)).toEqual([sounds[right], sounds[wrong], sounds[right]]);
  await expect(task).toHaveClass(/is-held/);
  await expect(page.locator(FIELD)).toBeFocused();
  await goOn(page, isMobile);

  // Refused: the same kana without sound, under the same number, which the keys answer at once.
  n = await toListening(page, isMobile, n + 1);
  await refuseToListen(page, isMobile);
  await expect(page.getByTestId('task-session')).toHaveText(onTask(n));
  await expect(page.locator('.nk-task__tick.is-miss')).toHaveCount(1);
  // None by ear comes back; to the end of the session in session-sound.test.ts.
  for (const end = n + 8; n < end && n <= 28; n++) {
    await expect(page.getByTestId('task-session')).toHaveText(onTask(n));
    await expect(page.getByTestId('task-listen')).toHaveCount(0);
    await answer(page, isMobile);
  }
});

test('the switch turned off during a task by ear asks it without sound', async ({ page }) => {
  await openByEar(page);
  await page.getByRole('button', { name: /^continue/ }).click();
  const n = await toListening(page, false, 1);
  const speaker = page.getByRole('switch', { name: 'sound' });
  await speaker.click();
  await expect(page.getByTestId('task-listen')).toHaveCount(0);
  await expect(page.getByTestId('task-session')).toHaveText(onTask(n));
  await speaker.click();
  await expect(speaker).toBeChecked();
  await answer(page, false);
  await expect(page.getByTestId('task-session')).toHaveText(onTask(n + 1));
});

for (const lang of ['en', 'ru'] as const) {
  test(`on a phone over its keyboard every state of it is in view, ${lang} @mobile`, async ({
    page,
    isMobile,
  }) => {
    await page.setViewportSize({ width: 360, height: 280 });
    await page.addInitScript(`localStorage.setItem('nekotype:locale', '${lang}');`);
    await openByEar(page);
    await page.getByRole('button', { name: /^(continue|продолжить)/ }).click();
    const bottom = async (): Promise<number | null> => {
      const box = await page.locator('.nk-task__foot').boundingBox();
      return box === null ? null : box.y + box.height;
    };
    const line = page.locator('.nk-task__fb-line');
    // Wrong with the line on how the two differ, and without it.
    const missing = new Set([true, false]);
    for (let n = 1; missing.size > 0; n++) {
      n = await toListening(page, isMobile, n);
      await expect.poll(bottom, 'before the answer').toBeLessThanOrEqual(280);
      const right = await heardOption(page, isMobile);
      const labels = await page.locator('.nk-opt__label').allTextContents();
      const alike = (index: number): boolean =>
        [labels[right], labels[index]].every((kana) => 'ぬめね'.includes(kana ?? ' '));
      const wrong = [0, 1, 2, 3].find((index) => index !== right && missing.has(alike(index)));
      if (wrong === undefined) {
        await answer(page, isMobile);
        continue;
      }
      missing.delete(alike(wrong));
      if (isMobile) await page.locator('.nk-opt').nth(wrong).tap();
      else await page.keyboard.press(`Digit${String(wrong + 1)}`);
      await expect(page.getByTestId('kana-task')).toHaveClass(/is-held/);
      await expect(line).toHaveCount(alike(wrong) ? 1 : 0);
      await expect.poll(bottom, 'held').toBeLessThanOrEqual(280);
      if (isMobile) await page.locator('.nk-task__next').tap();
      else await page.keyboard.press('Enter');
    }
  });
}
