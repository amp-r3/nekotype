import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import type { Judged, TaskContext, TaskPort, TaskRun } from './session';

// An introduction of a session, a kana's (the typed mechanic) or a rule's (the stream mechanic): the
// learner types the romaji it shows, once.

/** An answer that brings nothing back, marks nothing and moves on after the pause. */
export const NOTHING_WRONG: Judged = {
  wrong: [],
  miss: false,
  held: false,
  error: null,
  choice: null,
  mixup: null,
};

/**
 * An introduction takes only the romaji it shows (ADR 062): another spelling is a rejected key, so
 * the ghost hint and the typed letters always agree. Nothing is timed or judged; typed in full, it is
 * an `intro` of `key`. `sound`: the kana played after it, none for a rule.
 */
export function introductionRun(
  {
    key,
    romaji,
    sound,
  }: {
    readonly key: LearnKanaKey | RuleKey;
    readonly romaji: string;
    readonly sound: LearnKanaKey | null;
  },
  ctx: TaskContext,
): TaskRun {
  let port: TaskPort | null = null;
  let typed = 0;
  return {
    attach(next) {
      port = next;
      typed = 0;
    },
    type(char) {
      if (port === null || typed === romaji.length) return;
      if (romaji[typed] !== char) {
        port.reject();
        return;
      }
      typed += 1;
      port.type(typed);
      if (typed < romaji.length) return;
      port.finish('correct');
      ctx.answered({
        key: sound,
        record: (store) => {
          store.introduce(key);
          return NOTHING_WRONG;
        },
      });
    },
    reveal: () => null,
    choose: () => undefined,
    restart() {
      if (port === null) return false;
      typed = 0;
      port.reset();
      return true;
    },
  };
}
