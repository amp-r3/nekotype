import type { LearnKanaKey, RuleKey } from '@nekotype/shared/types';
import { MISSED_SHOWN } from '../lib/constants';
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
 * an `intro` of `key`. `sound`: the kana played after it, none for a rule. `mnemonic`: whether the
 * introduction of a kana has one, for the log.
 */
export function introductionRun(
  {
    key,
    romaji,
    sound,
    mnemonic,
  }: {
    readonly key: LearnKanaKey | RuleKey;
    readonly romaji: string;
    readonly sound: LearnKanaKey | null;
    readonly mnemonic?: boolean;
  },
  ctx: TaskContext,
): TaskRun {
  let port: TaskPort | null = null;
  let typed = 0;
  /** The keys rejected since the last letter typed: the letter due is shown `miss` (decision 205). */
  let missed = '';
  const clearMissed = (current: TaskPort): void => {
    if (missed === '') return;
    missed = '';
    current.setMissed('');
  };
  return {
    attach(next) {
      port = next;
      typed = 0;
      missed = '';
    },
    type(char) {
      if (port === null || typed === romaji.length) return;
      if (romaji[typed] !== char) {
        missed = (missed + char).slice(-MISSED_SHOWN);
        port.setMissed(missed);
        port.reject();
        return;
      }
      clearMissed(port);
      typed += 1;
      port.type(typed);
      if (typed < romaji.length) return;
      port.finish('correct');
      ctx.answered({
        key: sound,
        record: (store) => {
          if (mnemonic === undefined) store.introduce(key);
          else store.introduce(key, mnemonic);
          return NOTHING_WRONG;
        },
      });
    },
    reveal: () => null,
    erase() {
      if (port === null || typed === romaji.length) return;
      if (missed !== '') {
        clearMissed(port);
        return;
      }
      if (typed === 0) return;
      typed -= 1;
      port.type(typed);
    },
    choose: () => undefined,
    restart() {
      if (port === null) return false;
      typed = 0;
      missed = '';
      port.reset();
      return true;
    },
  };
}
