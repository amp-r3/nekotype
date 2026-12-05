import { test, expect } from '@playwright/test';
import { syntheticLog } from '@nekotype/model/testing';
import {
  NOMINAL_MS,
  addReference,
  checkCost,
  checkKnownRunner,
  median,
  pairedOnStandard,
  speedIndex,
} from './lib/reference';

// The cost of the knowledge model in the browser (docs/spec/quality.md, "Budgets"; ADR 100, point
// 10; ADR 125): the fold of 40,000 answers on both tracks, words, rules and runs among them (P9
// plan, D10), and the forecast of the next katakana row, under the 4x CPU throttling of the latency
// test, on the standard runner. The probe is in the test build only (`model-probe.ts`); it runs the
// reference workload (`lib/reference.ts`) right before each fold, and a cost on the standard runner
// is the median of cost ÷ reference × the nominal. Budgets: the fold within 100 ms and the forecast
// within 200 ms on the standard runner, and neither raw median above twice its budget; every run is
// printed. Until P14 a cost over its budget is a warning, not a failure (ADR 135, `COSTS_BLOCK`).
const THROTTLE = 4;
const ANSWERS = 40_000;
const RUNS = 7;
const FOLD_BUDGET_MS = 100;
const FORECAST_BUDGET_MS = 200;
// A raw median above this many budgets is a breach whatever the runner: a backstop for a slowdown
// that the reference shares (a browser that got slower for everything).
const RAW_CEILING = 2;

test(`the fold and the forecast of the model are reported against their budgets at ${THROTTLE}x CPU throttling`, async ({
  page,
}) => {
  // The log of a P9 learner: words, rules, runs, rounds and slips (P9 plan, D10).
  const events = syntheticLog({ answers: ANSWERS, seed: 1, words: true });
  await page.goto('/');
  await page.waitForFunction(
    () => typeof Reflect.get(window, '__nekotypeModelCost') === 'function',
  );
  await addReference(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

  const cost = await page.evaluate(
    ([log, runs]) => {
      const probe: unknown = Reflect.get(window, '__nekotypeModelCost');
      if (typeof probe !== 'function') throw new Error('the page has no model probe');
      const result: unknown = Reflect.apply(probe, window, [log, runs]);
      if (result === null || typeof result !== 'object') throw new Error('no result');
      const list = (key: string): number[] => {
        const value: unknown = Reflect.get(result, key);
        if (!Array.isArray(value)) throw new Error(`bad result: ${key}`);
        return value.map(Number);
      };
      return {
        fold: list('fold'),
        forecast: list('forecast'),
        reference: list('reference'),
        first: Number(Reflect.get(result, 'first')),
      };
    },
    [events, RUNS] as const,
  );

  expect(cost.fold, 'timed folds').toHaveLength(RUNS);
  expect(cost.reference, 'a reference run before each fold').toHaveLength(RUNS);
  checkKnownRunner(cost.reference, 'paired');
  const index = speedIndex(cost.reference, 'paired');
  const fold = pairedOnStandard(cost.fold, cost.reference);
  const forecast = pairedOnStandard(cost.forecast, cost.reference);
  const fixed = (values: readonly number[]): string => values.map((v) => v.toFixed(1)).join(', ');
  const report =
    `${String(events.length)} events, ${String(ANSWERS)} answers, on the standard runner: ` +
    `fold ${fold.toFixed(1)} ms (budget ${String(FOLD_BUDGET_MS)}), ` +
    `forecast ${forecast.toFixed(1)} ms (budget ${String(FORECAST_BUDGET_MS)}); ` +
    `this runner: speed index ${index.toFixed(2)} (reference ${median(cost.reference).toFixed(1)} ms, nominal ${String(NOMINAL_MS.paired)}; runs ${fixed(cost.reference)}), ` +
    `fold ${median(cost.fold).toFixed(1)} ms (runs ${fixed(cost.fold)}; first ${cost.first.toFixed(1)}), ` +
    `forecast ${median(cost.forecast).toFixed(1)} ms (runs ${fixed(cost.forecast)})`;
  test.info().annotations.push({ type: 'model cost', description: report });
  console.log(`\nModel cost at ${String(THROTTLE)}x CPU throttling\n${report}`);

  checkCost('fold on the standard runner', fold, FOLD_BUDGET_MS);
  checkCost('forecast on the standard runner', forecast, FORECAST_BUDGET_MS);
  checkCost('fold, raw median', median(cost.fold), RAW_CEILING * FOLD_BUDGET_MS);
  checkCost('forecast, raw median', median(cost.forecast), RAW_CEILING * FORECAST_BUDGET_MS);
});
