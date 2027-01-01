import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { seedLog } from './lib/app';
import { learnedLog, romajiOf, romajiOfWord } from './lib/kana';
import { median, speedIndex, timeReferenceApart } from './lib/reference';
import { soundOn } from './lib/sound';
import { rulesLog, serveWords } from './lib/words';

// Keystroke latency (docs/spec/quality.md, "Budgets" and "Latency measurement"), measured by the
// probe of the test build under 4x CPU throttling on recall and on words (P9 PR 17): two learning
// sessions of 30 tasks, with words of 8 to 10 kana. Two checks: the p95 against the budget, and the worst keystroke against a
// ceiling (ADR 048). The p95 alone cannot see a redraw that happens about one key in sixty. The
// budgets stay absolute (ADR 125): a frame includes the wait for the next frame, which a runner's
// speed does not change; the runner's speed index is printed with the result. The sessions are played
// once more with the sound on and the player of the page (P10 plan, D18), within the same budgets.
const THROTTLE = 4;
const WORK_BUDGET_MS = 8;
// Two frames at 60 Hz.
const FRAME_BUDGET_MS = 2 * (1000 / 60);
// The ceilings of the worst keystroke, not to be loosened.
const WORK_MAX_MS = 25;
const FRAME_MAX_MS = 50;

type Sample = { readonly work: number; readonly frame: number };

function percentile(values: readonly number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? Number.NaN;
}

async function readSamples(page: Page): Promise<Sample[]> {
  return page.evaluate(() => {
    const probe: unknown = Reflect.get(window, '__nekotypeProbe');
    const samples: unknown =
      probe === null || typeof probe !== 'object' ? null : Reflect.get(probe, 'samples');
    if (!Array.isArray(samples)) throw new Error('the page has no latency probe');
    return samples.map((sample: { work: number; frame: number }) => ({
      work: sample.work,
      frame: sample.frame,
    }));
  });
}

// The keys go through the input source, and the task controller writes the buffer and the caret.
const SESSIONS = 2;
const SESSION_TASKS = 30;

// The kana the log knows, and the words the session draws from them: each of 8, 9 or 10 kana, since
// the shipped chunk has six hiragana words that long and a session of 5 words may meet none.
const KANA = Array.from('あいうえおかきくけこ');
const LONG_WORDS = Array.from({ length: 60 }, (_, i) =>
  Array.from({ length: 8 + (i % 3) }, (_, k) => KANA[(i * 7 + k * (1 + (i % 4))) % 10]).join(''),
);

type Typed = {
  /** The words typed, by their number of kana. */
  readonly words: number[];
  /** The fluency runs typed. */
  runs: number;
};

// How many sounds have started: the test with the sound on would else pass on a silent player.
const COUNT_SOUNDS = `{
  window.__sounds = 0;
  const { start } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.__sounds += 1;
    return start.apply(this, args);
  };
}`;
const soundsStarted = (page: Page): Promise<number> =>
  page.evaluate(() => Number(Reflect.get(window, '__sounds')));

// Plays one task of whatever kind is on screen, correctly, with the keys of a typist.
async function answerTask(page: Page, typed: Typed): Promise<void> {
  const kind = await page.getByTestId('kana-task').getAttribute('data-kind');
  if (kind === 'break') {
    // The screen of the closing word: Enter starts it.
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('kana-task')).toHaveAttribute('data-kind', 'word');
    await answerTask(page, typed);
    return;
  }
  if (kind === 'word') {
    const word = (await page.locator('.nk-word__kana').getAttribute('aria-label')) ?? '';
    // The fluency run (decision 173) is a word card of kana in a row: its keys count among the samples.
    if ((await page.locator('.nk-word__kana.is-run').count()) > 0) typed.runs += 1;
    else typed.words.push(Array.from(word).length);
    for (const key of romajiOfWord(word)) {
      await page.keyboard.press(key);
      await page.waitForTimeout(50);
    }
    await expect(page.getByTestId('kana-task')).toHaveClass(/is-held/);
    await page.keyboard.press('Enter');
    return;
  }
  if (kind === 'recognition' && (await page.getByTestId('task-listen').count()) > 0) {
    // By ear, which the real player does not tell the test: refused, so none comes in this session.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('task-listen')).toHaveCount(0);
    await answerTask(page, typed);
    return;
  }
  if (kind === 'recognition') {
    const wanted = (await page.getByTestId('task-prompt').textContent()) ?? '';
    const labels = await page.locator('.nk-opt .nk-opt__label').allTextContents();
    const index = labels.findIndex((label) => romajiOf.get(label) === wanted);
    expect(index).toBeGreaterThanOrEqual(0);
    await page.keyboard.press(`Digit${String(index + 1)}`);
    return;
  }
  const romaji =
    kind === 'introduction'
      ? ((await page.locator('.nk-task__ghost').getAttribute('aria-label')) ?? '')
      : romajiOf.get((await page.locator('[data-task-kana]').first().textContent()) ?? '');
  expect(romaji).toBeTruthy();
  for (const key of romaji ?? '') {
    await page.keyboard.press(key);
    await page.waitForTimeout(50);
  }
}

async function measure(page: Page, sound: 'off' | 'on'): Promise<void> {
  const typed: Typed = { words: [], runs: 0 };
  // Ten kana learned a month ago: both sessions open on reviews, then go on to new kana, with a long
  // word after every 5 kana tasks.
  await serveWords(page, LONG_WORDS);
  await seedLog(page, '/', [...rulesLog(30 * 864e5 + 1000), ...learnedLog(KANA, 30 * 864e5)]);
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

  await expect(page.getByTestId('home-reason')).toBeVisible();
  await page.getByRole('button', { name: 'continue' }).click();
  // The input source, and the probe with it, loads with the session chunk (ADR 067).
  await expect(page.getByTestId('task-session')).toHaveText(
    `learning · 1 of ${String(SESSION_TASKS)}`,
  );
  await page.waitForFunction(() => Reflect.get(window, '__nekotypeProbe') !== undefined);
  await page.evaluate(() => {
    const probe: unknown = Reflect.get(window, '__nekotypeProbe');
    if (probe === null || typeof probe !== 'object') throw new Error('no probe');
    const reset: unknown = Reflect.get(probe, 'reset');
    if (typeof reset === 'function') Reflect.apply(reset, probe, []);
  });

  for (let session = 1; session <= SESSIONS; session++) {
    for (let n = 1; n <= SESSION_TASKS; n++) {
      // In real time (`lib/clock.ts`), but asked often: `toHaveText` would notice a task 0.4 s late.
      await expect
        .poll(() => page.getByTestId('task-session').textContent(), { intervals: [50] })
        .toBe(`learning · ${String(n)} of ${String(SESSION_TASKS)}`);
      await answerTask(page, typed);
    }
    await expect(page.getByRole('heading', { name: 'session summary' })).toBeVisible();
    // A click, not Enter: the test does not depend on the hidden field's Enter handling.
    if (session < SESSIONS) await page.getByRole('button', { name: /continue/ }).click();
  }
  await page.waitForTimeout(200);

  const samples = (await readSamples(page)).filter(
    (s) => Number.isFinite(s.work) && Number.isFinite(s.frame),
  );
  expect(samples.length, 'a sample for the keys of two sessions').toBeGreaterThan(40);
  expect(typed.words.length, 'words among the tasks').toBeGreaterThanOrEqual(8);
  expect(typed.runs, 'a run in each session').toBeGreaterThanOrEqual(SESSIONS);
  expect(Math.min(...typed.words), 'kana of the shortest word').toBeGreaterThanOrEqual(8);
  const works = samples.map((s) => s.work);
  const frames = samples.map((s) => s.frame);
  const work = percentile(works, 0.95);
  const frame = percentile(frames, 0.95);
  const reference = await timeReferenceApart(page, THROTTLE);
  const index = speedIndex(reference, 'apart');
  const report =
    `speed index ${index.toFixed(2)} (reference ${median(reference).toFixed(1)} ms); ` +
    `recall and ${String(typed.words.length)} words of 8 to 10 kana: ${String(samples.length)} keys, work p95 ${work.toFixed(2)} ms (budget ${WORK_BUDGET_MS}, max ${Math.max(...works).toFixed(2)}, ceiling ${WORK_MAX_MS}), ` +
    `frame p95 ${frame.toFixed(2)} ms (budget ${FRAME_BUDGET_MS.toFixed(1)}, max ${Math.max(...frames).toFixed(2)}, ceiling ${FRAME_MAX_MS})`;
  test.info().annotations.push({ type: 'latency', description: report });
  console.log(
    `\nKeystroke latency of recall and words at ${THROTTLE}x CPU throttling, the sound ${sound}\n${report}`,
  );

  expect(work, 'keystroke work, p95').toBeLessThanOrEqual(WORK_BUDGET_MS);
  expect(frame, 'keystroke to next frame, p95').toBeLessThanOrEqual(FRAME_BUDGET_MS);
  expect(Math.max(...works), 'keystroke work, worst').toBeLessThanOrEqual(WORK_MAX_MS);
  expect(Math.max(...frames), 'keystroke to next frame, worst').toBeLessThanOrEqual(FRAME_MAX_MS);
}

test(`keystroke latency of recall and words stays within the budgets at ${THROTTLE}x CPU throttling`, async ({
  page,
}) => {
  await measure(page, 'off');
});

test('and with the sound on, played by the page', async ({ page }) => {
  await soundOn(page);
  await page.addInitScript(COUNT_SOUNDS);
  await measure(page, 'on');
  // A sound for each kana task: about 25 of the 30 tasks of a session.
  expect(await soundsStarted(page), 'sounds started').toBeGreaterThan(SESSIONS * 15);
});
