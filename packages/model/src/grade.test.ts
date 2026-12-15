import type { LearnKanaKey, TaskKind } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { effectsOf, isAgain } from './grade';
import type { Effect } from './grade';
import { answer } from './testing';

const LINE = 1500;
const all = (): boolean => true;
const none = (): boolean => false;
const only =
  (...keys: LearnKanaKey[]) =>
  (key: LearnKanaKey): boolean =>
    keys.includes(key);

const grade = (key: LearnKanaKey, g: 1 | 2 | 3 | 4, main = true): Effect => ({
  kind: 'grade',
  key,
  grade: g,
  main,
});
const confusion = (asked: LearnKanaKey, given: LearnKanaKey, delta: 1 | -1): Effect => ({
  kind: 'confusion',
  asked,
  given,
  delta,
});

const GA = 'hiragana:が';
const KA = 'hiragana:か';
const KYA = 'hiragana:きゃ';
const KI = 'hiragana:き';
const YA = 'hiragana:や';
const SA = 'hiragana:さ';

describe('grades by task type (ADR 100, point 4)', () => {
  describe('recall', () => {
    it('is good within its line and hard after it', () => {
      expect(effectsOf(answer(KA, { ms: LINE }), LINE, none)).toEqual([grade(KA, 3)]);
      expect(effectsOf(answer(KA, { ms: LINE + 1 }), LINE, none)).toEqual([grade(KA, 2)]);
    });
    it('is hard when a hint was used', () => {
      expect(effectsOf(answer(KA, { ms: 500, hint: true }), LINE, none)).toEqual([grade(KA, 2)]);
    });
    it('credits only the learned parts, hard and not main', () => {
      expect(effectsOf(answer(KYA), LINE, only(KI))).toEqual([grade(KYA, 3), grade(KI, 2, false)]);
      expect(effectsOf(answer(KYA), LINE, all)).toEqual([
        grade(KYA, 3),
        grade(KI, 2, false),
        grade(YA, 2, false),
      ]);
      expect(effectsOf(answer(KYA), LINE, none)).toEqual([grade(KYA, 3)]);
    });
    it('is again when wrong, with a confusion when the wrong kana is known', () => {
      expect(effectsOf(answer(KA, { ok: false, wrong: SA }), LINE, all)).toEqual([
        grade(KA, 1),
        confusion(KA, SA, 1),
      ]);
      expect(effectsOf(answer(KA, { ok: false }), LINE, all)).toEqual([grade(KA, 1)]);
    });
  });

  describe('recognition and listening', () => {
    for (const task of ['recognition', 'listening'] as const) {
      it(`${task} is hard when correct and again when wrong, with confusions`, () => {
        expect(effectsOf(answer(KA, { task, ms: 100 }), LINE, all)).toEqual([grade(KA, 2)]);
        expect(effectsOf(answer(KA, { task, ok: false, wrong: SA }), LINE, all)).toEqual([
          grade(KA, 1),
          confusion(KA, SA, 1),
        ]);
        expect(effectsOf(answer(KA, { task, ok: false }), LINE, all)).toEqual([grade(KA, 1)]);
      });
    }
  });

  describe('contrast', () => {
    it('is hard and lowers the confusion with the other option when correct', () => {
      expect(effectsOf(answer(KA, { task: 'contrast', alt: GA }), LINE, all)).toEqual([
        grade(KA, 2),
        confusion(KA, GA, -1),
      ]);
    });
    it('is again and raises it when wrong', () => {
      expect(
        effectsOf(answer(KA, { task: 'contrast', ok: false, alt: GA, wrong: GA }), LINE, all),
      ).toEqual([grade(KA, 1), confusion(KA, GA, 1)]);
    });
    it('has no confusion without the other option', () => {
      expect(effectsOf(answer(KA, { task: 'contrast' }), LINE, all)).toEqual([grade(KA, 2)]);
    });
    it('raises the confusion with the option chosen when it is not the other option (P9)', () => {
      expect(
        effectsOf(answer(KA, { task: 'contrast', ok: false, alt: GA, wrong: SA }), LINE, all),
      ).toEqual([grade(KA, 1), confusion(KA, SA, 1)]);
      expect(effectsOf(answer(KA, { task: 'contrast', ok: false, alt: GA }), LINE, all)).toEqual([
        grade(KA, 1),
        confusion(KA, GA, 1),
      ]);
    });
  });

  describe('transfer', () => {
    it('is hard, and hard for the pair when it is learned', () => {
      expect(effectsOf(answer('katakana:カ', { task: 'transfer' }), LINE, only(KA))).toEqual([
        grade('katakana:カ', 2),
        grade(KA, 2, false),
      ]);
      expect(effectsOf(answer('katakana:カ', { task: 'transfer' }), LINE, none)).toEqual([
        grade('katakana:カ', 2),
      ]);
      expect(effectsOf(answer('katakana:ヴ', { task: 'transfer' }), LINE, all)).toEqual([
        grade('katakana:ヴ', 2),
      ]);
    });
    it('is again when wrong and has no confusion', () => {
      expect(
        effectsOf(answer('katakana:カ', { task: 'transfer', ok: false, wrong: SA }), LINE, all),
      ).toEqual([grade('katakana:カ', 1)]);
    });
  });

  describe('build', () => {
    it('is by time and credits the learned parts', () => {
      expect(effectsOf(answer(GA, { task: 'build', ms: 900 }), LINE, all)).toEqual([
        grade(GA, 3),
        grade(KA, 2, false),
      ]);
      expect(effectsOf(answer(GA, { task: 'build', ms: 9000 }), LINE, none)).toEqual([
        grade(GA, 2),
      ]);
    });
    it('is again when wrong, with no confusion and no credit', () => {
      expect(effectsOf(answer(GA, { task: 'build', ok: false, wrong: KA }), LINE, all)).toEqual([
        grade(GA, 1),
      ]);
      expect(effectsOf(answer(GA, { task: 'build', ok: false, misses: 2 }), LINE, all)).toEqual([
        grade(GA, 1),
      ]);
    });
    it('is hard with the credit after a slip, as a recall (P16 plan, D4)', () => {
      const slip = answer(GA, { task: 'build', ok: false, misses: 1, ms: 900 });
      expect(effectsOf(slip, LINE, all)).toEqual([grade(GA, 2), grade(KA, 2, false)]);
      expect(isAgain(slip)).toBe(false);
      expect(isAgain({ ...slip, misses: 2 })).toBe(true);
    });
  });

  describe('fluency', () => {
    it('is good within its line and has no effect when slower', () => {
      expect(effectsOf(answer(KA, { task: 'fluency', ms: LINE }), LINE, all)).toEqual([
        grade(KA, 3),
      ]);
      expect(effectsOf(answer(KA, { task: 'fluency', ms: LINE + 1 }), LINE, all)).toEqual([]);
    });
    it('is again when wrong', () => {
      expect(effectsOf(answer(KA, { task: 'fluency', ok: false }), LINE, all)).toEqual([
        grade(KA, 1),
      ]);
    });
    it('is again with a confusion when the typed romaji named a kana, a slip or not', () => {
      const wrong = answer(KA, { task: 'fluency', ok: false, misses: 1, wrong: SA, ms: 100 });
      expect(effectsOf(wrong, LINE, all)).toEqual([grade(KA, 1), confusion(KA, SA, 1)]);
    });
    it('has no effect on a slip, within its line or not', () => {
      const slip = answer(KA, { task: 'fluency', ok: false, misses: 1, ms: LINE });
      expect(effectsOf(slip, LINE, all)).toEqual([]);
      expect(effectsOf({ ...slip, ms: LINE + 1 }, LINE, all)).toEqual([]);
      expect(effectsOf({ ...slip, misses: 2 }, LINE, all)).toEqual([grade(KA, 1)]);
      expect(effectsOf({ ...slip, hint: true }, LINE, all)).toEqual([grade(KA, 1)]);
    });
  });

  describe('place (P11 plan, D2)', () => {
    const place = answer(KA, { task: 'place', ms: 10_000 });
    it('is good when right, whatever its time and its line, with no credit', () => {
      expect(effectsOf(place, 0, all)).toEqual([grade(KA, 3)]);
      expect(effectsOf(answer(GA, { task: 'place' }), LINE, all)).toEqual([grade(GA, 3)]);
    });
    it('is good with one or two rejected keys that named no kana and no reveal', () => {
      const typo = { ...place, ok: false, misses: 2 };
      expect(effectsOf({ ...typo, misses: 1 }, LINE, all)).toEqual([grade(KA, 3)]);
      expect(effectsOf(typo, LINE, all)).toEqual([grade(KA, 3)]);
      expect(effectsOf({ ...typo, misses: 3 }, LINE, all)).toEqual([grade(KA, 1)]);
      expect(effectsOf({ ...typo, misses: 0, hint: true }, LINE, all)).toEqual([grade(KA, 1)]);
      // Not `ok` with no rejected key and no reveal is no typo.
      expect(effectsOf({ ...typo, misses: 0 }, LINE, all)).toEqual([grade(KA, 1)]);
    });
    it('is again with a confusion when the typed romaji named a kana', () => {
      const named = answer(KA, { task: 'place', ok: false, misses: 1, wrong: SA });
      expect(effectsOf(named, LINE, all)).toEqual([grade(KA, 1), confusion(KA, SA, 1)]);
    });
  });

  describe('dictation', () => {
    it('is by time, again when wrong', () => {
      expect(effectsOf(answer(KA, { task: 'dictation', ms: 100 }), LINE, all)).toEqual([
        grade(KA, 3),
      ]);
      expect(effectsOf(answer(KA, { task: 'dictation', ms: 5000 }), LINE, all)).toEqual([
        grade(KA, 2),
      ]);
      expect(effectsOf(answer(KA, { task: 'dictation', ok: false, wrong: SA }), LINE, all)).toEqual(
        [grade(KA, 1)],
      );
    });
  });

  describe('pair', () => {
    it('is hard when correct, again with a confusion when wrong', () => {
      expect(effectsOf(answer(KA, { task: 'pair', alt: GA }), LINE, all)).toEqual([grade(KA, 2)]);
      expect(effectsOf(answer(KA, { task: 'pair', ok: false, alt: GA }), LINE, all)).toEqual([
        grade(KA, 1),
        confusion(KA, GA, 1),
      ]);
    });
  });

  describe('word', () => {
    it('is hard for each learned kana of the reading, in order', () => {
      expect(
        effectsOf(
          answer('word:きょうと', { task: 'word' }),
          LINE,
          only('hiragana:きょ', 'hiragana:と'),
        ),
      ).toEqual([grade('hiragana:きょ', 2, false), grade('hiragana:と', 2, false)]);
    });
    it('has no effect when wrong', () => {
      expect(effectsOf(answer('word:きょうと', { task: 'word', ok: false }), LINE, all)).toEqual(
        [],
      );
    });
    it('has no effect when the task is not a word', () => {
      expect(effectsOf(answer('word:きょうと', { task: 'recall' }), LINE, all)).toEqual([]);
    });
  });

  describe('a slip of a recall (P9 plan, D6)', () => {
    const slip = answer(KYA, { ok: false, misses: 1, ms: LINE });
    it('is a correct recall with a hint: hard, with the credit', () => {
      expect(effectsOf(slip, LINE, all)).toEqual([
        grade(KYA, 2),
        grade(KI, 2, false),
        grade(YA, 2, false),
      ]);
    });
    it('is hard past its line too, as a slow right recall is (ADR 127)', () => {
      expect(effectsOf({ ...slip, ms: LINE + 1 }, LINE, none)).toEqual([grade(KYA, 2)]);
      expect(effectsOf({ ...slip, ms: 10_000 }, LINE, none)).toEqual([grade(KYA, 2)]);
    });
    it('is again with two rejected keys, a wrong kana, a reveal, or none at all', () => {
      expect(effectsOf({ ...slip, misses: 2 }, LINE, all)).toEqual([grade(KYA, 1)]);
      expect(effectsOf({ ...slip, wrong: SA }, LINE, all)).toEqual([
        grade(KYA, 1),
        confusion(KYA, SA, 1),
      ]);
      expect(effectsOf({ ...slip, hint: true }, LINE, all)).toEqual([grade(KYA, 1)]);
      // An answer of format 3 has no misses: never a slip.
      expect(effectsOf({ ...slip, misses: 0 }, LINE, all)).toEqual([grade(KYA, 1)]);
    });
  });

  describe('a kana of a word (P9 plan, D6)', () => {
    const word = { task: 'word', w: 'きゃく' } as const;
    it('is a recall: by time, with the credit', () => {
      expect(effectsOf(answer(KYA, { ...word, ms: LINE }), LINE, only(KI))).toEqual([
        grade(KYA, 3),
        grade(KI, 2, false),
      ]);
      expect(effectsOf(answer(KYA, { ...word, ms: LINE + 1 }), LINE, none)).toEqual([
        grade(KYA, 2),
      ]);
      expect(effectsOf(answer(KYA, { ...word, hint: true }), LINE, none)).toEqual([grade(KYA, 2)]);
    });
    it('is again when wrong, and hard on a slip', () => {
      expect(effectsOf(answer(KA, { ...word, ok: false, wrong: SA }), LINE, all)).toEqual([
        grade(KA, 1),
        confusion(KA, SA, 1),
      ]);
      expect(effectsOf(answer(KA, { ...word, ok: false, misses: 1 }), LINE, all)).toEqual([
        grade(KA, 2),
      ]);
    });
  });

  describe('find the error (P9 plan, D6)', () => {
    it('is hard and lowers the confusion with the kana whose romaji it wore', () => {
      expect(effectsOf(answer(KA, { task: 'mismatch', alt: GA }), LINE, all)).toEqual([
        grade(KA, 2),
        confusion(KA, GA, -1),
      ]);
    });
    it('is again and raises it when missed', () => {
      expect(
        effectsOf(answer(KA, { task: 'mismatch', ok: false, alt: GA, wrong: SA }), LINE, all),
      ).toEqual([grade(KA, 1), confusion(KA, GA, 1)]);
    });
  });

  describe('hiragana or katakana, and a rule', () => {
    it('has no effect, wrong or right', () => {
      for (const ok of [true, false]) {
        expect(effectsOf(answer(KA, { task: 'script', ok, wrong: SA }), LINE, all)).toEqual([]);
        expect(
          effectsOf(answer('rule:sokuon', { task: 'word', ok, misses: 1 }), LINE, all),
        ).toEqual([]);
      }
    });
  });

  it('never gives easy', () => {
    const tasks: TaskKind[] = [
      'recall',
      'recognition',
      'contrast',
      'transfer',
      'build',
      'fluency',
      'listening',
      'dictation',
      'pair',
      'word',
      'mismatch',
      'script',
    ];
    for (const task of tasks) {
      for (const ok of [true, false]) {
        const over: Parameters<typeof answer>[1] = { task, ok, ms: 1, alt: GA, misses: ok ? 0 : 1 };
        for (const effect of effectsOf(answer(KYA, over), LINE, all)) {
          if (effect.kind === 'grade') expect(effect.grade).not.toBe(4);
        }
      }
    }
  });
});
