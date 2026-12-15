import { describe, expect, it } from 'vitest';
import { foldLog } from './fold';
import type { ModelState } from './fold';
import type { LogStats } from './stats';
import { syntheticLog } from './testing';

// P9 plan, D6: a log of format 3 folds to the state and the statistics it folded to before the
// fold of P9. The digests were recorded by the fold of `main` at 0bdb582, before the change, and
// again with ADR 131, which changed the rule of the streak and the synthetic log. Recorded once more
// when the planner kept two places for the selected track (P16 plan, D1): the planner plays the
// synthetic log, so only the input changed, and no file of the fold was in that change.
const DIGEST_40K = { state: '6a393f4dae4b6779', stats: '7cf4ab6266edaf5f' };

/** FNV-1a, 64 bits as two halves: enough to tell two folds apart, with no Node module. */
function hash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x01000193 ^ i) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** The fields of format 3's state only: the fold of P9 adds `rules` and `learner.words`. */
function stateText(state: ModelState): string {
  const { learner } = state;
  return JSON.stringify({
    items: [...state.items],
    learner: {
      tasks: learner.tasks,
      lastTaskAt: learner.lastTaskAt,
      sittingStart: learner.sittingStart,
      gaps: learner.gaps,
      sittings: learner.sittings,
      taskMs: learner.taskMs,
      observed: learner.observed,
      outcomes: learner.outcomes,
      tz: learner.tz,
      pace: [...learner.pace],
    },
    confusions: [...state.confusions].map(([asked, row]) => [asked, [...row]]),
  });
}

function statsText(stats: LogStats): string {
  return JSON.stringify({
    kana: [...stats.kana],
    days: [...stats.days],
    started: stats.started,
    finished: stats.finished,
    introducedIn: [...stats.introducedIn],
  });
}

describe('a log of format 3', () => {
  it('folds to the state and the statistics of the fold before P9', () => {
    const { state, stats } = foldLog(syntheticLog({ answers: 40_000, seed: 1 }), {
      stats: true,
    }).snapshot();
    if (stats === null) throw new Error('no statistics');
    expect({ state: hash(stateText(state)), stats: hash(statsText(stats)) }).toEqual(DIGEST_40K);
  });
});
