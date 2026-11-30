import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

// The cost gates on the standard runner (ADR 125). The speed of a CI runner depends on the CPU of
// the machine it gets, about twofold, so a cost is measured next to a reference workload in the
// same page: `fixtures/reference-fold.js`, the fold of the model frozen at commit 0bdb582
// (`scripts/build-reference-workload.mjs`). A cost on the standard runner is its time × the
// nominal ÷ the reference's time on this runner.

/**
 * The reference's time at 4× on the standard runner, ms: the runner on which main's fold of the
 * same log took 64.0 ms at 4× (the median of the CI runs of 25–28.11). Measured on 30.11 on ten
 * runners of four CPUs: the reference takes 0.998 of main's fold, within 2.3% (ADR 125).
 */
export const REF_NOMINAL_MS = 63.9;

/**
 * The speed indices a gate accepts (the reference's time over the nominal; 0.81–1.70 on the
 * runners of 30.11). Outside them the CPU was not throttled or the machine is not one the gate
 * was calibrated on, and no number of the run means anything.
 */
const SPEED_RANGE = { min: 0.5, max: 3 } as const;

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
 * Times the reference in a page of its own, at `throttle`, and closes it. A page that holds the
 * application with a long log, or two sessions' worth of objects, slows the reference by 10–70%
 * (its garbage collection has more to mark), so a test that is not paired with the reference
 * measures it apart, as the nominal was measured: in a page with little else in it.
 */
export async function timeReferenceApart(
  context: BrowserContext,
  throttle: number,
  runs: number,
): Promise<number[]> {
  const page = await context.newPage();
  try {
    const client = await context.newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await addReference(page);
    return await timeReference(page, runs);
  } finally {
    await page.close();
  }
}

/** The runner's speed index: the reference's median over the nominal; above 1 it is slower. */
export function speedIndex(reference: readonly number[]): number {
  return median(reference) / REF_NOMINAL_MS;
}

/** Fails unless the runner's speed index is one a cost gate can turn into the standard runner. */
export function expectKnownRunner(reference: readonly number[]): void {
  const index = speedIndex(reference);
  const what = `speed index ${index.toFixed(2)} (reference ${median(reference).toFixed(1)} ms, nominal ${String(REF_NOMINAL_MS)})`;
  expect(index, `${what}: is the CPU throttled?`).toBeGreaterThanOrEqual(SPEED_RANGE.min);
  expect(index, `${what}: a machine the gate was not calibrated on`).toBeLessThanOrEqual(
    SPEED_RANGE.max,
  );
}

/**
 * Costs measured each right after a run of the reference, on the standard runner: the median of
 * cost ÷ reference, × the nominal. A pair shares the moment, so a runner that slows down for a
 * while slows both.
 */
export function pairedOnStandard(costs: readonly number[], reference: readonly number[]): number {
  if (costs.length !== reference.length || costs.length === 0) {
    throw new Error(`${String(costs.length)} costs for ${String(reference.length)} reference runs`);
  }
  return median(costs.map((cost, run) => cost / (reference[run] ?? Number.NaN))) * REF_NOMINAL_MS;
}

/** A cost measured apart from the reference, on the standard runner: × the nominal ÷ its median. */
export function onStandard(cost: number, reference: readonly number[]): number {
  return (cost * REF_NOMINAL_MS) / median(reference);
}
