import type { AnswerEvent } from '@nekotype/shared/types';
import { isAgain } from './grade';
import { isRuleKey, isWordKey } from './items';

/** `wrong`: the main grade is "again" (the round takes the kana); `slip`: not `ok`, spared by the slip rule. */
export type Verdict = 'right' | 'slip' | 'wrong';

/**
 * The verdict of an answer: the rule of the fold (P9 plan, D7). It reads the answer alone: no grade
 * of "again" depends on the pace (ADR 127). An answer that is not `ok` and whose main grade is not
 * "again" is a `slip`: a slip of a recall, a word's kana, a run's kana or a test's kana (up to two
 * rejected keys there, P11 plan, D2), and a wrong `script`, which grades nothing. A rule's answer, and a word item's: `right` when `ok`, else `wrong`.
 */
export function verdictOf(answer: AnswerEvent): Verdict {
  if (answer.ok) return 'right';
  if (isRuleKey(answer.k) || isWordKey(answer.k)) return 'wrong';
  return isAgain(answer) ? 'wrong' : 'slip';
}
