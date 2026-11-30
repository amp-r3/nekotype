import type { AnswerEvent, LearnKanaKey, WordKey } from '@nekotype/shared/types';
import type { Grade } from './fsrs';
import { ITEMS, isRuleKey, isWordKey, kanaOfReading } from './items';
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
 * learned at that point.
 */
export interface EffectSink {
  grade(key: LearnKanaKey, grade: Grade, main: boolean): void;
  confusion(asked: LearnKanaKey, given: LearnKanaKey, delta: 1 | -1): void;
  learned(key: LearnKanaKey): boolean;
}

/**
 * A slip (ADR 117; P9 plan, D6): one rejected key that names no kana, no reveal, and the answer
 * still within its line. Read only on a `recall`, a kana of a `word` and a `fluency` kana.
 */
export function isSlip(answer: AnswerEvent, line: number): boolean {
  return (
    !answer.ok && answer.misses === 1 && answer.wrong === null && !answer.hint && answer.ms <= line
  );
}

/**
 * Whether the main grade of an answer on a kana that is not `ok` is "again": the one rule the fold
 * and `verdictOf` share. A slip spares a recall and a word's kana; a fluency kana is spared by a
 * slip; `script` grades nothing.
 */
export function isAgain(answer: AnswerEvent, line: number): boolean {
  switch (answer.task) {
    case 'recall':
    case 'word':
      return !isSlip(answer, line);
    case 'fluency':
      return answer.wrong !== null || !isSlip(answer, line);
    case 'script':
      return false;
    case 'recognition':
    case 'contrast':
    case 'transfer':
    case 'build':
    case 'listening':
    case 'dictation':
    case 'pair':
    case 'mismatch':
      return true;
  }
}

/** Credit: a hard review of each learned part of `item`. */
function credit(item: KanaItem | undefined, sink: EffectSink): void {
  const parts = item?.parts;
  if (parts !== undefined)
    for (const key of parts) if (sink.learned(key)) sink.grade(key, 2, false);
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
    if (sink.learned(part)) sink.grade(part, 2, false);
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
        if (isSlip(answer, line)) {
          sink.grade(k, 2, true);
          credit(item, sink);
          return;
        }
        sink.grade(k, 1, true);
        if (answer.wrong !== null) sink.confusion(k, answer.wrong, 1);
        return;
      case 'recognition':
      case 'listening':
        sink.grade(k, 1, true);
        if (answer.wrong !== null) sink.confusion(k, answer.wrong, 1);
        return;
      case 'contrast': {
        sink.grade(k, 1, true);
        // The option chosen: with four options it is not always `alt`.
        const given = answer.wrong ?? answer.alt;
        if (given !== null) sink.confusion(k, given, 1);
        return;
      }
      case 'pair':
      case 'mismatch':
        sink.grade(k, 1, true);
        if (answer.alt !== null) sink.confusion(k, answer.alt, 1);
        return;
      case 'fluency':
        if (answer.wrong !== null) {
          sink.grade(k, 1, true);
          sink.confusion(k, answer.wrong, 1);
        } else if (!isSlip(answer, line)) {
          sink.grade(k, 1, true);
        }
        return;
      case 'script':
        return;
      case 'transfer':
      case 'build':
      case 'dictation':
        sink.grade(k, 1, true);
        return;
    }
  }

  const byTime: Grade = answer.ms <= line && !answer.hint ? 3 : 2;
  switch (task) {
    case 'recall':
    case 'build':
    case 'word':
      sink.grade(k, byTime, true);
      credit(item, sink);
      return;
    case 'recognition':
    case 'listening':
      sink.grade(k, 2, true);
      if (answer.wrong !== null) sink.confusion(k, answer.wrong, 1);
      return;
    case 'contrast':
    case 'mismatch':
      sink.grade(k, 2, true);
      if (answer.alt !== null) sink.confusion(k, answer.alt, -1);
      return;
    case 'pair':
      sink.grade(k, 2, true);
      return;
    case 'transfer': {
      sink.grade(k, 2, true);
      const pair = item?.pair ?? null;
      if (pair !== null && sink.learned(pair)) sink.grade(pair, 2, false);
      return;
    }
    case 'fluency':
      if (answer.ms <= line) sink.grade(k, 3, true);
      return;
    case 'dictation':
      sink.grade(k, byTime, true);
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
  eachEffect(
    answer,
    line,
    {
      grade(key, grade, main) {
        effects.push({ kind: 'grade', key, grade, main });
      },
      confusion(asked, given, delta) {
        effects.push({ kind: 'confusion', asked, given, delta });
      },
      learned,
    },
    item,
  );
  return effects;
}
