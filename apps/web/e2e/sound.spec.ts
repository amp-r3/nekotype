import { test, expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { putRecord, seedLog } from './lib/app';
import { ownClock } from './lib/clock';
import { learnedLog } from './lib/kana';
import { FIELD, answer, homeReady, openRecall, startFromHome } from './lib/learn';
import { fakeSound } from './lib/sound';
import { answerSession } from './lib/sync';

// The sounds of a session and `listen` of the kana details (docs/spec/learning-sound.md), with the
// audio of the page replaced: what is checked is the keyboard, the focus and which sound starts.

test('the first session plays あ as it appears, then each kana, until the switch is turned off', async ({
  page,
}) => {
  const played = await fakeSound(page);
  await page.goto('/');
  await expect(homeReady(page)).toBeVisible();
  await startFromHome(page);
  await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'introduction');
  await expect.poll(played).toEqual(['a']);
  // `listen again`, by its key and by the speaker beside the romaji, which leaves the field its focus.
  await page.keyboard.press('Space');
  await expect.poll(played).toEqual(['a', 'a']);
  await page.getByRole('button', { name: 'listen again' }).click();
  await expect.poll(played).toEqual(['a', 'a', 'a']);
  await answer(page, false);
  await expect.poll(played).toEqual(['a', 'a', 'a', 'i']);

  const speaker = page.getByRole('switch', { name: 'sound' });
  await expect(speaker).toBeChecked();
  await speaker.click();
  await expect(speaker).not.toBeChecked();
  // The click leaves the field its focus: the task is typed on.
  await answer(page, false);
  await expect(page.getByTestId('task-session')).toHaveText('learning · 3 of 30');
  await answer(page, false);
  await expect(page.getByTestId('task-session')).toHaveText('learning · 4 of 30');
  expect(await played()).toEqual(['a', 'a', 'a', 'i']);
});

// Only a browser draws the new sign between the handlers of one click, which takes the pressed sign
// out of the page before the screen asks where the click was.
test('the switch pressed on its sign leaves a held answer on screen', async ({ page }) => {
  await fakeSound(page);
  await openRecall(page, 'し');
  await page.keyboard.press('Escape');
  await page.keyboard.type('shi');
  const task = page.getByTestId('kana-task');
  await expect(task).toHaveClass(/is-held/);

  const speaker = page.getByRole('switch', { name: 'sound' });
  await speaker.locator('svg').click();
  await expect(speaker).not.toBeChecked();
  await expect(page.locator(FIELD)).toBeFocused();
  await expect(task).toHaveClass(/is-held/);
  // A click beside the buttons still goes on.
  await page.locator('.nk-task__stage').click();
  await expect(page.getByTestId('task-session')).toHaveText('learning · 2 of 30');
});

/**
 * Reaches `listen` of the open details with `Tab`, presses it with `Enter` and `Space` and closes
 * the dialog by its `✕`, then waits for the focus on `opener`. Not by `Esc`: there the browser gives
 * the focus back at once and the dialog once more on its `close` event, a moment later, which would
 * take it from whatever the test focuses next.
 */
async function listenByKeys(
  page: Page,
  played: () => Promise<readonly string[]>,
  opener: Locator,
): Promise<void> {
  const listen = page.getByRole('dialog').getByRole('button', { name: 'listen' });
  await expect(listen).toBeEnabled();
  for (let tab = 0; tab < 8; tab += 1) {
    if (await listen.evaluate((button) => button === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(listen).toBeFocused();
  const before = (await played()).length;
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await played()).length).toBe(before + 1);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await played()).length).toBe(before + 2);
  await expect(listen).toBeFocused();
  const [first, second] = (await played()).slice(before);
  expect(second).toBe(first);
  await page.getByRole('dialog').getByRole('button', { name: 'close' }).press('Enter');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(opener).toBeFocused();
}

test('`listen` is pressed from the table, in the voice of the settings', async ({ page }) => {
  const played = await fakeSound(page);
  const voices: string[] = [];
  page.on('request', (request) => {
    const voice = /\/assets\/(calm|male)-[^/]+\.js$/.exec(request.url())?.[1];
    if (voice !== undefined) voices.push(voice);
  });
  await seedLog(page, '/progress', learnedLog(['く'], 20 * 60_000));
  await putRecord(page, 'settings', 'current', {
    learn: { strictness: 'learner', track: 'hiragana', voice: 'male' },
    updatedAt: 1,
  });
  // Only what the last load asks for counts: the loads that write the records have the default voice.
  await page.goto('about:blank');
  voices.length = 0;
  await page.goto('/progress');
  const cell = page.locator('[data-testid="kana-cell"][data-kana="く"]');
  await cell.click();
  // Opening the dialog plays nothing.
  await expect(page.getByRole('dialog').getByRole('button', { name: 'listen' })).toBeEnabled();
  expect(await played()).toEqual([]);
  await listenByKeys(page, played, cell);
  expect(await played()).toEqual(['ku', 'ku']);
  expect(voices).toEqual(['male']);
});

test('`listen` is pressed from the summary, the word card and the home, with the switch off', async ({
  page,
}) => {
  await ownClock(page);
  const played = await fakeSound(page, 'off');
  await page.goto('/');
  await expect(homeReady(page)).toBeVisible();
  await expect(page.getByTestId('home-block-basic')).toBeVisible();
  await startFromHome(page);
  await answerSession(page);
  expect(await played()).toEqual([]);

  const cell = page.getByTestId('summary-introduced').getByTestId('summary-cell').first();
  await cell.press('Enter');
  await listenByKeys(page, played, cell);

  const word = page.getByTestId('summary-words').getByTestId('word-tile').first();
  await word.press('Enter');
  // `Space` shows the reading once the card has put the focus on its button.
  await expect(page.getByRole('button', { name: 'show the reading' })).toBeFocused();
  await page.keyboard.press('Space');
  await page.getByTestId('word-card-kana').first().press('Enter');
  await listenByKeys(page, played, word);

  await page.getByRole('button', { name: 'home' }).click();
  const stronger = page.getByTestId('home-stronger').getByTestId('since-cell').first();
  await stronger.press('Enter');
  await listenByKeys(page, played, stronger);
});

test('a voice pressed in the profile is heard, the chosen one too', async ({ page }) => {
  const played = await fakeSound(page);
  await page.goto('/profile');
  const female = page.getByRole('radio', { name: 'female' });
  await female.click();
  await expect.poll(played).toEqual(['ka']);
  await female.press('ArrowRight');
  await expect.poll(played).toEqual(['ka', 'ka']);
  await expect(page.getByRole('radio', { name: 'male', exact: true })).toBeChecked();
});

test('the switch of the profile keeps its box on a touch screen, with a target of 44px @mobile', async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, 'a mouse has no wider target');
  await page.goto('/profile');
  const speaker = page.getByRole('switch', { name: 'sound' });
  // As the configuration leaves it.
  await expect(speaker).not.toBeChecked();
  // A tap takes a point of the window, so the switch is brought into it.
  await speaker.scrollIntoViewIfNeeded();
  const box = await speaker.boundingBox();
  if (box === null) throw new Error('no switch');
  expect(box).toMatchObject({ width: 34, height: 20 });
  // Above the box, inside its target.
  await page.touchscreen.tap(box.x + box.width / 2, box.y - 10);
  await expect(speaker).toBeChecked();
});
