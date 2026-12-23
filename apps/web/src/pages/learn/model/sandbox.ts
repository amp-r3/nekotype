import { isRuleKey } from '@nekotype/model';
import type { Verdict } from '@nekotype/model';
import type { AnswerEvent } from '@nekotype/shared/types';
import type { SessionStore } from './session';

/**
 * The store of a reading session (P12 plan, D10): it reads what `store` holds and writes nothing.
 * The verdicts are those the store would give, from the events it would write; its own record
 * functions are never called, so neither the log nor the intervals of K move.
 */
export function sandboxStore(
  store: SessionStore,
  verdictOf: (answer: AnswerEvent) => Verdict,
): SessionStore {
  // An event that is never written: no verdict reads its identity or its times.
  const verdict = (
    fields: Pick<AnswerEvent, 'task' | 'k' | 'ok' | 'hint' | 'wrong' | 'alt' | 'misses' | 'w'>,
  ): Verdict => verdictOf({ ...fields, t: 'answer', dev: '', n: 0, at: 0, ms: 0 });

  return {
    view: store.view,
    liveModelState: store.liveModelState,
    stats: store.stats,
    startSession: () => undefined,
    startWords: () => undefined,
    endSession: () => undefined,
    introduce: () => undefined,
    recordAnswer: ({ task, key, ok, hint, wrong, alt, misses }) =>
      verdict({ task, k: key, ok, hint, wrong, alt, misses, w: null }),
    recordMeaning: () => undefined,
    recordTokens: ({ task, w, answers }) =>
      answers
        .filter((token) => !isRuleKey(token.key))
        .map(({ key, ok, hint, wrong, misses }) =>
          verdict({ task, k: key, ok, hint, wrong, alt: null, misses, w }),
        ),
  };
}
