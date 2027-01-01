import type { BrowserContext, Page } from '@playwright/test';
import { ANSWER_PAUSE_MS } from '../../src/pages/learn/lib/constants';

// The session pauses after an answer, and `expect` looks for the next task 0.1, 0.35 and 0.85
// seconds after its first try: in real time each task takes a test 0.85 seconds, and a session half
// a minute. A test that owns the clock of its page jumps over the pauses instead.
//
// The clock also takes the place of `performance`, and it does not hurry the network. So a test that
// reads the resource timing stays in real time (`prefetched` in `app.ts` does), and one that owns the
// clock and checks that no request comes gives the network half a second with `waitForTimeout`. The
// latency test and one whole session on Chromium (`back.spec.ts`) stay in real time too: they play as
// a learner does.

const owned = new WeakSet<BrowserContext>();

/** Gives the test the clock of the page and of the other pages of its context; before the first `goto`. */
export async function ownClock(page: Page): Promise<void> {
  await page.clock.install();
  owned.add(page.context());
}

/** Lets `ms` pass on the page: at once when the test owns its clock, in real time otherwise. */
export async function pass(page: Page, ms: number): Promise<void> {
  if (!owned.has(page.context())) {
    await page.waitForTimeout(ms);
    return;
  }
  await page.clock.runFor(ms);
  // Without this a test would measure a card that is still sliding in.
  await endAnimations(page);
}

/** Ends every animation that has an end: CSS follows the time of the browser, not this clock. */
export async function endAnimations(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const animation of document.getAnimations())
      if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
  });
}

/** To the next task when the test owns the clock; in real time `expect` waits for it. */
export async function passPause(page: Page): Promise<void> {
  if (owned.has(page.context())) await pass(page, ANSWER_PAUSE_MS + 100);
}
