import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

// The cost gates on the standard runner (ADR 125). The speed of a CI runner depends on the CPU of
// the machine it gets, about twofold, so a cost is measured next to a reference workload:
// `fixtures/reference-fold.js`, the fold of the model frozen at commit 0bdb582
// (`scripts/build-reference-workload.mjs`). A cost on the standard runner is its time × the
// nominal ÷ the reference's time on this runner.
//
// The reference's time also depends on how it is timed: what ran before it in the page and how
// many live objects the page holds (its garbage collection has more to mark). So each of the two
// ways of timing it has a nominal of its own, and a test uses exactly one of them:
// - `paired`: the model probe runs it right before each fold, two warm-ups and seven runs;
// - `apart`: a browser context of its own runs it, two warm-ups and five runs (`timeReferenceApart`).

export type Procedure = 'paired' | 'apart';

/**
 * The reference's time at 4× on the standard runner, ms, for each procedure: the runner on which
 * main's fold of the same log took 64.0 ms at 4× in `model-cost.spec.ts` (the median of the CI runs
 * of 25–28.11). Calibrated on 30.11 on ten runners of three CPUs against main's fold (ADR 125):
 * main's fold took a median 0.962 of its paired reference run, and the reference timed apart a
 * median 73.0 ÷ 64.0 of main's fold.
 */
export const NOMINAL_MS: Readonly<Record<Procedure, number>> = { paired: 66.5, apart: 73.0 };

/**
 * The speed indices a gate accepts (the reference's time over its nominal; 0.9–1.8 on the runners
 * of 30.11). Outside them the CPU was not throttled or the machine is not one the gate
 * was calibrated on, and no number of the run means anything.
 */
const SPEED_RANGE = { min: 0.5, max: 3 } as const;

const APART_WARMUPS = 2;
const APART_RUNS = 5;

const BUNDLE = readFileSync(new URL('../fixtures/reference-fold.js', import.meta.url), 'utf-8');

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
}

/** Adds `window.__nekotypeReference` to the page; a reload removes it. */
export async function addReference(page: Page): Promise<void> {
  await page.addScriptTag({ content: BUNDLE });
}

/**
 * Times the reference in the page: `warmups` untimed calls (the first one builds its log), then
 * `runs` timed calls, ms.
 */
export async function timeReference(page: Page, runs: number, warmups = 2): Promise<number[]> {
  return page.evaluate(
    ([timed, untimed]) => {
      const reference: unknown = Reflect.get(window, '__nekotypeReference');
      if (typeof reference !== 'function') throw new Error('the page has no reference workload');
      const times: number[] = [];
      for (let call = 0; call < untimed + timed; call += 1) {
        const t0 = performance.now();
        Reflect.apply(reference, window, []);
        if (call >= untimed) times.push(performance.now() - t0);
      }
      return times;
    },
    [runs, warmups] as const,
  );
}

/**
 * Times the reference by the `apart` procedure: in a page of a browser context of its own, so it
 * shares no process and no heap with the page under test, at `throttle`. A page that holds the
 * application with a long log, or two sessions, slowed it by 12–70% on one runner.
 */
export async function timeReferenceApart(page: Page, throttle: number): Promise<number[]> {
  const browser = page.context().browser();
  if (browser === null) throw new Error('the page has no browser to open a context in');
  const context = await browser.newContext();
  try {
    const apart = await context.newPage();
    const client = await context.newCDPSession(apart);
    await client.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await addReference(apart);
    return await timeReference(apart, APART_RUNS, APART_WARMUPS);
  } finally {
    await context.close();
  }
}

/** The runner's speed index: the reference's median over its nominal; above 1 it is slower. */
export function speedIndex(reference: readonly number[], procedure: Procedure): number {
  return median(reference) / NOMINAL_MS[procedure];
}

/** Fails unless the runner's speed index is one a cost gate can turn into the standard runner. */
export function expectKnownRunner(reference: readonly number[], procedure: Procedure): void {
  const index = speedIndex(reference, procedure);
  const what = `speed index ${index.toFixed(2)} (reference ${median(reference).toFixed(1)} ms, nominal ${String(NOMINAL_MS[procedure])})`;
  expect(index, `${what}: is the CPU throttled?`).toBeGreaterThanOrEqual(SPEED_RANGE.min);
  expect(index, `${what}: a machine the gate was not calibrated on`).toBeLessThanOrEqual(
    SPEED_RANGE.max,
  );
}

/**
 * Costs measured each right after a run of the reference (`paired`), on the standard runner: the
 * median of cost ÷ reference, × the nominal. A pair shares the moment, so a runner that slows down
 * for a while slows both.
 */
export function pairedOnStandard(costs: readonly number[], reference: readonly number[]): number {
  if (costs.length !== reference.length || costs.length === 0) {
    throw new Error(`${String(costs.length)} costs for ${String(reference.length)} reference runs`);
  }
  const ratios = costs.map((cost, run) => cost / (reference[run] ?? Number.NaN));
  return median(ratios) * NOMINAL_MS.paired;
}

/** A cost on the standard runner, given the reference timed `apart`: × the nominal ÷ its median. */
export function onStandard(cost: number, reference: readonly number[]): number {
  return (cost * NOMINAL_MS.apart) / median(reference);
}
