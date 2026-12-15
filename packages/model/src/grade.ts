import type { AnswerEvent, LearnKanaKey, WordKey } from '@nekotype/shared/types';
import { PLACE_SLIP_MISSES } from './constants';
import type { Grade } from './fsrs';
import { ITEMS, isRuleKey, isWordKey, itemAt, kanaOfReading } from './items';
import type { KanaItem } from './items';

export type { Grade } from './fsrs';

export type Effect =
  /** A memory update. `main`: the kana the task asked, whose phase and streak follow it. */
  | {
      readonly kind: 'grade';
      readonly key: LearnKanaKey;
      readonly grade: Grade;
      readonly main: boolean;
    }
  /** A confusion count of the ordered pair (asked, given), raised or lowered by one, never below 0. */
  | {
      readonly kind: 'confusion';
      readonly asked: LearnKanaKey;
      readonly given: LearnKanaKey;
      readonly delta: 1 | -1;
    };

/**
 * Receives the effects of one answer in the order of `effectsOf`, and says whether a kana is
 * learned at that point. A kana other than the one asked comes as its `KanaItem.slot`: the fold
 * finds it in an array.
 */
export interface EffectSink {
  /** The main grade (`main: true`), of `key`, the kana the answer asked. */
  gradeAsked(key: LearnKanaKey, grade: Grade): void;
  /** A grade of the kana at `slot` (`main: false`): a credit, a pair, a kana of a word item. */
  gradeOther(slot: number, grade: Grade): void;
  confusion(asked: LearnKanaKey, given: LearnKanaKey, delta: 1 | -1): void;
  /** Whether the kana at `slot` is learned. */
  learned(slot: number): boolean;
}

/**
 * A slip (ADR 117; P9 plan, D6): one rejected key that names no kana, and no reveal. Its time does
 * not matter (ADR 127): a slow right recall is hard, and so is a slip. A `place` answer is a slip
 * with 1 to PLACE_SLIP_MISSES rejected keys (P11 plan, D2), and is then right. Read only on a
 * `recall`, a `build` (P16 plan, D4), a kana of a `word`, a `fluency` kana and a `place` answer.
 */
export function isSlip(answer: AnswerEvent): boolean {
  if (answer.ok || answer.wrong !== null || answer.hint) return false;
  if (answer.task !== 'place') return answer.misses === 1;
  // Not `ok` with no rejected key and no reveal is no typo: nothing says the kana is known.
  return answer.misses >= 1 && answer.misses <= PLACE_SLIP_MISSES;
}

/**
 * Whether the main grade of an answer on a kana that is not `ok` is "again": the one rule the fold
 * and `verdictOf` share. A slip spares a recall, a build (P16 plan, D4), a word's kana, a fluency
 * kana and a `place` answer; `script` grades nothing.
 */
export function isAgain(answer: AnswerEvent): boolean {
  switch (answer.task) {
    case 'recall':
    case 'build':
    case 'word':
    case 'fluency':
    case 'place':
      return !isSlip(answer);
    case 'script':
      return false;
    case 'recognition':
    case 'contrast':
    case 'transfer':
    case 'listening':
    case 'dictation':
    case 'pair':
    case 'mismatch':
      return true;
  }
}

/** Credit: a hard review of each learned part of `item`. */
function credit(item: KanaItem | undefined, sink: EffectSink): void {
  const parts = item?.partSlots;
  if (parts !== undefined)
    for (const slot of parts) if (sink.learned(slot)) sink.gradeOther(slot, 2);
}

/**
 * The effects of `effectsOf`, in its order, given to `sink` one at a time: the fold applies them
 * without a list per answer. Each `sink.learned` call comes after the effects before it are applied; no
 * effect changes the answer it reads (a credit, a pair or a word's kana is never the kana asked, and
 * only the main grade moves a phase), so the result is the one of `effectsOf`. `item`: the entry
 * of `answer.k` in `ITEMS`, which the fold has already looked up. Not part of the package's index.
 */
export function eachEffect(
  answer: AnswerEvent,
  line: number,
  sink: EffectSink,
  item: KanaItem | undefined,
): void {
  const { k } = answer;
  if (isWordKey(k)) eachWordEffect(answer, k, sink);
  // A rule has no memory (P9 plan, D8).
  else if (!isRuleKey(k)) eachKanaEffect(answer, k, line, sink, item);
}

/**
 * `eachEffect` for a word item, `key` its `answer.k`: the fold, which has told a word item from a
 * kana and a rule once, calls it directly. Not part of the package's index.
 */
export function eachWordEffect(answer: AnswerEvent, key: WordKey, sink: EffectSink): void {
  // ADR 100's sketch, kept for the word items of P13.
  if (answer.task !== 'word' || !answer.ok) return;
  for (const part of kanaOfReading(key.slice('word:'.length))) {
    const slot = ITEMS.get(part)?.slot;
    if (slot !== undefined && sink.learned(slot)) sink.gradeOther(slot, 2);
  }
}

/**
 * `eachEffect` for a kana, `k` its `answer.k` and `item` its entry in `ITEMS`: the fold, which has
 * told a word item from a kana and a rule once, calls it directly. Not part of the package's index.
 */
export function eachKanaEffect(
  answer: AnswerEvent,
  k: LearnKanaKey,
  line: number,
  sink: EffectSink,
  item: KanaItem | undefined,
): void {
  const { ok, task } = answer;
  if (!ok) {
    switch (task) {
      case 'recall':
      case 'word':
        // A slip is a correct recall with a hint: hard, with the credit (D6).
        if (isSlip(answer)) {
          sink.gradeAsked(k, 2);
          credit(item, sink);
          return;
        }
        sink.gradeAsked(k, 1);
        if (answer.wrong !== null) sink.confusion(k, answer.wrong, 1);
        return;
      case 'build':
        // A slip as a recall's (P16 plan, D4); an error names no confusion.
        if (isSlip(answer)) {
          sink.gradeAsked(k, 2);
          credit(item, sink);
          return;
        }
        sink.gradeAsked(k, 1);
        return;
      case 'recognition':
      case 'listening':
        sink.gradeAsked(k, 1);
        if (answer.wrong !== null) sink.confusion(k, answer.wrong, 1);
        return;
      case 'contrast': {
        sink.gradeAsked(k, 1);
        // The option chosen: with four options it is not always `alt`.
        const given = answer.wrong ?? answer.alt;
        if (given !== null) sink.confusion(k, given, 1);
        return;
      }
      case 'pair':
      case 'mismatch':
        sink.gradeAsked(k, 1);
        if (answer.alt !== null) sink.confusion(k, answer.alt, 1);
        return;
      case 'fluency':
        if (answer.wrong !== null) {
          sink.gradeAsked(k, 1);
          sink.confusion(k, answer.wrong, 1);
        } else if (!isSlip(answer)) {
          sink.gradeAsked(k, 1);
        }
        return;
      case 'place':
        // Right with its slip (P11 plan, D2): good, as an answer that is `ok`.
        if (isSlip(answer)) {
          sink.gradeAsked(k, 3);
          return;
        }
        sink.gradeAsked(k, 1);
        if (answer.wrong !== null) sink.confusion(k, answer.wrong, 1);
        return;
      case 'script':
        return;
      case 'transfer':
      case 'dictation':
        sink.gradeAsked(k, 1);
        return;
    }
  }

  const byTime: Grade = answer.ms <= line && !answer.hint ? 3 : 2;
  switch (task) {
    case 'recall':
    case 'build':
    case 'word':
      sink.gradeAsked(k, byTime);
      credit(item, sink);
      return;
    case 'recognition':
    case 'listening':
      sink.gradeAsked(k, 2);
      if (answer.wrong !== null) sink.confusion(k, answer.wrong, 1);
      return;
    case 'contrast':
    case 'mismatch':
      sink.gradeAsked(k, 2);
      if (answer.alt !== null) sink.confusion(k, answer.alt, -1);
      return;
    case 'pair':
      sink.gradeAsked(k, 2);
      return;
    case 'transfer': {
      sink.gradeAsked(k, 2);
      const pair = item?.pairSlot ?? null;
      if (pair !== null && sink.learned(pair)) sink.gradeOther(pair, 2);
      return;
    }
    case 'fluency':
      if (answer.ms <= line) sink.gradeAsked(k, 3);
      return;
    case 'place':
      // Not timed, and no credit (P11 plan, D2).
      sink.gradeAsked(k, 3);
      return;
    case 'dictation':
      sink.gradeAsked(k, byTime);
      return;
    case 'script':
      return;
  }
}

/**
 * The memory updates and confusion changes of one answer: the table of ADR 100, point 4, as ADRs
 * 115, 117 and 118 amend it (P9 plan, D6). A grade is computed when the log is folded and is never
 * stored. `learned`: whether a kana is learned at this point of the fold.
 *
 * "By time" is good (3) when `ms <= line` and no hint, else hard (2). `line` is the answer's
 * pace in ms (ADR 115), which the fold works out; Infinity for a task not graded by time. A wrong
 * answer is "again" (1) on the kana asked unless `isAgain` spares it (a slip; `script`). Credit and
 * pair reviews are `main: false`.
 */
export function effectsOf(
  answer: AnswerEvent,
  line: number,
  learned: (key: LearnKanaKey) => boolean,
): readonly Effect[] {
  const effects: Effect[] = [];
  const { k } = answer;
  const item = isWordKey(k) || isRuleKey(k) ? undefined : ITEMS.get(k);
  const keyAt = (slot: number): LearnKanaKey | undefined => itemAt(slot)?.key;
  eachEffect(
    answer,
    line,
    {
      gradeAsked(key, grade) {
        effects.push({ kind: 'grade', key, grade, main: true });
      },
      gradeOther(slot, grade) {
        const key = keyAt(slot);
        if (key !== undefined) effects.push({ kind: 'grade', key, grade, main: false });
      },
      confusion(asked, given, delta) {
        effects.push({ kind: 'confusion', asked, given, delta });
      },
      learned: (slot) => {
        const key = keyAt(slot);
        return key !== undefined && learned(key);
      },
    },
    item,
  );
  return effects;
}
