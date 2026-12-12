import { test, expect } from '@playwright/test';
import { syntheticLog } from '@nekotype/model/testing';
import { seedLog, seedTrack } from './lib/app';
import {
  checkCost,
  checkKnownRunner,
  median,
  onStandard,
  speedIndex,
  timeReferenceApart,
} from './lib/reference';

// The cost of the learning home (docs/spec/quality.md, "Budgets"; P8 plan, D8; ADR 113): with 40,000
// answers in the log, the forecast, "since the last session" and the words the learner can read
// (P12) must be on screen within 300 ms of the moment the store is ready (the log read and folded;
// `model-cost.spec.ts` bounds that), under the 4x CPU throttling of the latency test. The probe
// build marks the moment (`nekotype:store-ready`); an init script records the first time the blocks appear in the DOM.
// Budget: the median of three loads, for each block, on the standard runner (ADR 125): after the
// loads a browser context of its own times the reference workload at 4x (`lib/reference.ts`), and
// a time on the standard runner is the median × the nominal ÷ the reference's median. No raw
// median may pass twice the budget. Until P14 a breach is a warning (ADR 135, `COSTS_BLOCK`). The
// track is katakana: with hiragana selected every hiragana of this log is introduced and there is
// nothing to forecast.
const THROTTLE = 4;
const ANSWERS = 40_000;
const LOADS = 3;
const BUDGET_MS = 300;
// A backstop for a slowdown that the reference shares: a raw median above this many budgets is a breach.
const RAW_CEILING = 2;

type Appeared = {
  forecast: number | null;
  stronger: number | null;
  words: number | null;
  ready: number | null;
};

test(`the time the forecast, what got stronger and the words take to appear after the store is ready is reported against ${String(BUDGET_MS)} ms at ${String(THROTTLE)}x CPU throttling`, async ({
  page,
}) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => {
    const seen: { forecast: number | null; stronger: number | null; words: number | null } = {
      forecast: null,
      stronger: null,
      words: null,
    };
    Object.assign(window, { __homeCost: seen });
    const look = (): void => {
      const now = performance.now();
      if (seen.forecast === null && document.querySelector('[data-testid="home-forecast"]')) {
        seen.forecast = now;
      }
      if (seen.stronger === null && document.querySelector('[data-testid="home-stronger"]')) {
        seen.stronger = now;
      }
      if (seen.words === null && document.querySelector('[data-testid="home-words"]')) {
        seen.words = now;
      }
    };
    new MutationObserver(look).observe(document, { childList: true, subtree: true });
  });

  // The log of a P9 learner: words, rules, runs, rounds and slips (P9 plan, D10).
  const events = syntheticLog({ answers: ANSWERS, seed: 1, words: true });
  await seedLog(page, '/', events);
  await seedTrack(page, 'katakana');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

  const forecast: number[] = [];
  const stronger: number[] = [];
  const words: number[] = [];
  for (let load = 0; load < LOADS; load += 1) {
    await page.reload();
    await expect(page.getByTestId('home-forecast')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('home-stronger')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('home-words')).toBeVisible({ timeout: 30_000 });
    const result = await page.evaluate((): Appeared => {
      const seen: unknown = Reflect.get(window, '__homeCost');
      const read = (key: string): number | null => {
        const value: unknown =
          seen === null || typeof seen !== 'object' ? null : Reflect.get(seen, key);
        return typeof value === 'number' ? value : null;
      };
      const mark = performance.getEntriesByName('nekotype:store-ready')[0];
      return {
        forecast: read('forecast'),
        stronger: read('stronger'),
        words: read('words'),
        ready: mark?.startTime ?? null,
      };
    });
    const missing = result.forecast === null || result.stronger === null || result.words === null;
    if (result.ready === null || missing) {
      throw new Error(`the probe saw nothing: ${JSON.stringify(result)}`);
    }
    forecast.push(result.forecast - result.ready);
    stronger.push(result.stronger - result.ready);
    words.push(result.words - result.ready);
  }

  const reference = await timeReferenceApart(page, THROTTLE);
  checkKnownRunner(reference, 'apart');
  const index = speedIndex(reference, 'apart');
  const forecastStd = onStandard(median(forecast), reference);
  const strongerStd = onStandard(median(stronger), reference);
  const wordsStd = onStandard(median(words), reference);

  const fixed = (values: readonly number[]): string => values.map((v) => v.toFixed(0)).join(', ');
  const report =
    `${String(events.length)} events, on the standard runner: forecast ${forecastStd.toFixed(0)} ms, ` +
    `what got stronger ${strongerStd.toFixed(0)} ms, the words ${wordsStd.toFixed(0)} ms; budget ${String(BUDGET_MS)} ms; ` +
    `this runner: speed index ${index.toFixed(2)} (reference ${median(reference).toFixed(1)} ms; runs ${fixed(reference)}), ` +
    `forecast ${median(forecast).toFixed(0)} ms (loads ${fixed(forecast)}), ` +
    `what got stronger ${median(stronger).toFixed(0)} ms (loads ${fixed(stronger)}), ` +
    `the words ${median(words).toFixed(0)} ms (loads ${fixed(words)})`;
  test.info().annotations.push({ type: 'home cost', description: report });
  console.log(`\nHome cost at ${String(THROTTLE)}x CPU throttling\n${report}`);

  checkCost('forecast on the standard runner', forecastStd, BUDGET_MS);
  checkCost('what got stronger on the standard runner', strongerStd, BUDGET_MS);
  checkCost('words on the standard runner', wordsStd, BUDGET_MS);
  checkCost('forecast, raw median', median(forecast), RAW_CEILING * BUDGET_MS);
  checkCost('what got stronger, raw median', median(stronger), RAW_CEILING * BUDGET_MS);
  checkCost('words, raw median', median(words), RAW_CEILING * BUDGET_MS);
});
