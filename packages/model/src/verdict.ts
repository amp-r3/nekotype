import type { AnswerEvent } from '@nekotype/shared/types';
import type { ModelState } from './fold';
import { isAgain } from './grade';
import { isRuleKey, isWordKey } from './items';
import { allDevices, isTimed, isTimedAnswer, lineOf, oneDevice } from './pace';

/** `wrong`: the main grade is "again" (the round takes the kana); `slip`: not `ok`, spared by the slip rule. */
export type Verdict = 'right' | 'slip' | 'wrong';

/**
 * The verdict of an answer against the line it is graded with: the rule of the fold (P9 plan, D7).
 * An answer that is not `ok` and whose main grade is not "again" is a `slip`: a slip of a recall, a
 * word's kana or a run's kana, and a wrong `script`, which grades nothing. A rule's answer, and a
 * word item's: `right` when `ok`, else `wrong`. Not part of the package's index.
 */
export function verdictAt(answer: AnswerEvent, line: number): Verdict {
  if (answer.ok) return 'right';
  if (isRuleKey(answer.k) || isWordKey(answer.k)) return 'wrong';
  return isAgain(answer, line) ? 'wrong' : 'slip';
}

/**
 * The verdict of an answer whose `k` is a kana, folded on `state` now: the same `line` and the same
 * rule as the fold. A rule's answer: `right` when `ok`, else `wrong`.
 */
export function verdictOf(state: ModelState, answer: AnswerEvent): Verdict {
  const { task } = answer;
  if (!isTimed(task) || !isTimedAnswer(answer)) return verdictAt(answer, Number.POSITIVE_INFINITY);
  const { pace } = state.learner;
  const line = lineOf(pace.get(oneDevice(task, answer.dev)), pace.get(allDevices(task)));
  return verdictAt(answer, line);
}
