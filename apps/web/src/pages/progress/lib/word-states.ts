import { isMastered, isWordDue, readableFrom, wordDueAt } from '@nekotype/model';
import type { LogStats, ModelState, SetWord, WordClock, WordState } from '@nekotype/model';

/** A word of the set as the section on "Progress" places it. */
export type StateWord<W> = {
  readonly word: W;
  readonly state: WordState;
  /** A check of it is due. */
  readonly due: boolean;
};

export type WordStates<W> = {
  /** Said to be known first, then the nearest to learned, then by the next check. */
  readonly learning: readonly StateWord<W>[];
  /** By the next check; without the mastered ones. */
  readonly learned: readonly StateWord<W>[];
  readonly mastered: readonly StateWord<W>[];
  /** Not started: those the learner can read, then those that need more kana or a rule. */
  readonly readable: readonly W[];
  readonly unreadable: readonly W[];
};

/** How near a word being learned is to learned: one said to be known needs one check. */
const nearness = ({ phase, right }: WordState): number => (phase === 'known' ? 4 : right);

/** The words of one track, given in table order, by their state; equal words keep that order. */
export function wordStates<W extends { readonly of: SetWord }>(
  words: readonly W[],
  model: ModelState,
  stats: LogStats,
  clock: WordClock,
): WordStates<W> {
  const started: (StateWord<W> & { readonly dueAt: number })[] = [];
  const readable: W[] = [];
  const unreadable: W[] = [];
  for (const word of words) {
    const { key, entry } = word.of;
    const state = model.words.get(key);
    const dueAt = wordDueAt(model, key, clock.tz);
    if (state === undefined || dueAt === null) {
      (readableFrom(stats, entry) === null ? unreadable : readable).push(word);
      continue;
    }
    started.push({ word, state, due: isWordDue(model, key, clock), dueAt });
  }
  started.sort((a, b) => a.dueAt - b.dueAt);
  const learned = started.filter(({ state }) => state.phase === 'learned');
  return {
    learning: started
      .filter(({ state }) => state.phase !== 'learned')
      .sort((a, b) => nearness(b.state) - nearness(a.state)),
    learned: learned.filter(({ state }) => !isMastered(state)),
    mastered: learned.filter(({ state }) => isMastered(state)),
    readable,
    unreadable,
  };
}
