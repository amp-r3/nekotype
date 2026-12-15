import { describe, it, expect } from 'vitest';
import { SESSION_TASKS as MODEL_SESSION_TASKS } from '@nekotype/model';
import { SESSION_TASKS } from './constants';
import { key } from './test-util';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { looksLike, namedKana, wrongKana } from './wrong-kana';

describe('wrongKana', () => {
  it('names the kana a typed spelling stands for', () => {
    expect(wrongKana('hiragana', 'learner', 'su')).toBe(key('す'));
    expect(wrongKana('hiragana', 'learner', 'a')).toBe(key('あ'));
    expect(wrongKana('katakana', 'learner', 'su')).toBe('katakana:ス');
  });
  it('is null for a spelling that is not complete or belongs to no kana', () => {
    expect(wrongKana('hiragana', 'learner', 'g')).toBeNull();
    expect(wrongKana('hiragana', 'learner', 'x')).toBeNull();
    expect(wrongKana('hiragana', 'learner', '')).toBeNull();
  });
  it('is null when two kana of the track accept the spelling (ji: じ and ぢ in relaxed)', () => {
    expect(wrongKana('hiragana', 'learner', 'ji')).toBeNull();
    expect(wrongKana('hiragana', 'ime', 'ji')).toBe(key('じ'));
  });
});

describe('namedKana (ADR 132)', () => {
  const kata = (kana: string): LearnKanaKey => `katakana:${kana}`;
  const keyIn = (kana: string): LearnKanaKey =>
    kana.charCodeAt(0) >= 0x30a0 ? kata(kana) : key(kana);
  const all = (): boolean => true;
  const named = (
    asked: string,
    typed: string,
    more = '',
    introduced: (k: LearnKanaKey) => boolean = all,
    strictness: 'learner' | 'ime' = 'learner',
  ): LearnKanaKey | null => namedKana({ asked: keyIn(asked), strictness, typed, more, introduced });

  it('names a whole spelling as wrongKana does, similar or not', () => {
    expect(named('し', 'su')).toBe(key('す'));
    expect(named('か', 'ga')).toBe(key('が'));
  });

  it.each([
    ['ね', 'r', 'れ'],
    ['ね', 'w', 'わ'],
    ['ね', 'm', 'め'],
    ['シ', 't', 'ツ'],
    ['シ', 'n', 'ン'],
    ['ソ', 'n', 'ン'],
    ['ソ', 't', 'ツ'],
    ['さ', 'c', 'ち'],
    ['さ', 't', 'ち'],
    ['さ', 'k', 'き'],
    ['ぬ', 'm', 'め'],
    ['ワ', 'h', 'フ'],
    ['ワ', 'f', 'フ'],
    ['ブ', 'v', 'ヴ'],
  ])('names the similar kana a first key starts: %s typed %s is %s', (asked, typed, given) => {
    expect(named(asked, typed)).toBe(keyIn(given));
  });

  it('reads the accepted prefix with the key', () => {
    // ち typed `t` (ti), then `s`: no spelling of さ or ら starts with `ts`.
    expect(named('ち', 'ts')).toBeNull();
    // ン in strict mode: `n` accepted, then `s`; ソ and シ do not start with `ns`.
    expect(named('ン', 'ns', '', all, 'ime')).toBeNull();
  });

  it('is null for a key no similar kana starts: a slip of the finger', () => {
    // ね typed `h`: へ is not like ね.
    expect(named('ね', 'h')).toBeNull();
    expect(named('か', 'g')).toBeNull();
    expect(named('あ', 'q')).toBeNull();
  });

  it.each([
    ['ツ', 's', 'o', 'ソ'],
    ['ツ', 's', 'h', 'シ'],
    ['ツ', 's', 'i', 'シ'],
    ['ン', 's', 'o', 'ソ'],
    ['ン', 's', 'hi', 'シ'],
    ['タ', 'k', 'u', 'ク'],
    ['タ', 'k', 'e', 'ケ'],
  ])(
    'tells two similar kana of one first key by the next rejected key: %s %s%s is %s',
    (asked, typed, more, given) => {
      expect(named(asked, typed, more)).toBe(keyIn(given));
    },
  );

  it.each([
    ['メ', 'a', 'ナ'],
    ['メ', 'o', 'ノ'],
    ['め', 'u', 'ぬ'],
    ['め', 'e', 'ね'],
  ])('tells them apart after `n` in strict mode: %s n%s is %s', (asked, more, given) => {
    expect(named(asked, 'n', more, all, 'ime')).toBe(keyIn(given));
  });

  it.each([
    ['わ', 'n', '', 'ね'],
    ['め', 'n', 'e', 'ね'],
    ['め', 'n', 'u', 'ぬ'],
    ['メ', 'n', 'a', 'ナ'],
    ['メ', 'n', 'o', 'ノ'],
    ['ソ', 'n', '', 'ン'],
    ['シ', 'n', '', 'ン'],
  ])(
    'in relaxed mode takes a similar kana before ん: %s %s%s is %s',
    (asked, typed, more, given) => {
      expect(named(asked, typed, more)).toBe(keyIn(given));
    },
  );

  it('in relaxed mode names none for a tie after `n`, not ん', () => {
    expect(named('め', 'n')).toBeNull();
    expect(named('メ', 'n')).toBeNull();
  });

  it('falls back to a whole spelling when no similar kana fits', () => {
    // `nn` starts neither ぬ nor ね: relaxed `n` is ん.
    expect(named('め', 'n', 'n')).toBe(key('ん'));
    expect(named('メ', 'n', 'n')).toBe(kata('ン'));
    // A key after `n` that starts neither (`nx`) leaves none too.
    expect(named('め', 'n', 'x')).toBe(key('ん'));
    // ね not introduced: わ typed `n` is ん, as before ADR 132.
    expect(named('わ', 'n', '', (k) => k !== key('ね'))).toBe(key('ん'));
    expect(named('し', 'su')).toBe(key('す'));
  });

  it('is null when two similar kana still fit: it does not guess', () => {
    expect(named('ツ', 's')).toBeNull();
    expect(named('タ', 'k')).toBeNull();
    expect(named('メ', 'n', 'x', all, 'ime')).toBeNull();
    expect(named('め', 'n', '', all, 'ime')).toBeNull();
  });

  it('names an introduced kana only', () => {
    const only =
      (...kana: string[]) =>
      (k: LearnKanaKey): boolean =>
        kana.some((each) => keyIn(each) === k);
    expect(named('ね', 'r', '', only('わ'))).toBeNull();
    expect(named('ね', 'r', '', only('れ'))).toBe(key('れ'));
    // One of the two is introduced: the first key is enough.
    expect(named('め', 'n', '', only('ね'), 'ime')).toBe(key('ね'));
    expect(named('ツ', 's', '', only('ソ'))).toBe(kata('ソ'));
    // A whole spelling names its kana as before, introduced or not.
    expect(named('し', 'su', '', only())).toBe(key('す'));
  });
});

describe('namedKana: the keys rejected after the first (P16 plan, D6)', () => {
  const all = (): boolean => true;
  const named = (asked: LearnKanaKey, typed: string, more: string): LearnKanaKey | null =>
    namedKana({ asked, strictness: 'learner', typed, more, introduced: all });

  it.each([
    ['ひ', 'f', 'u', 'ふ'],
    ['だ', 't', 'a', 'た'],
    ['え', 'k', 'o', 'こ'],
    ['し', 's', 'ux', 'す'],
  ])('%s typed %s then %s names %s', (asked, typed, more, given) => {
    expect(named(key(asked), typed, more)).toBe(key(given));
  });

  it('names none when the keys spell no kana, and keeps a tie of similar kana', () => {
    expect(named(key('ひ'), 'x', 'q')).toBeNull();
    expect(named(key('ひ'), 'f', '')).toBeNull();
    // シ and ソ both start with `s`, and `x` narrows them to none: what `s` and `sx` spell, none.
    expect(named('katakana:ツ', 's', '')).toBeNull();
    expect(named('katakana:ツ', 's', 'x')).toBeNull();
  });
});

describe('looksLike (P16 plan, D3)', () => {
  it('holds for a pair of the table of similar kana, of one track', () => {
    expect(looksLike(key('め'), key('ぬ'))).toBe(true);
    expect(looksLike(key('は'), key('ほ'))).toBe(true);
    expect(looksLike('katakana:シ', 'katakana:ツ')).toBe(true);
    expect(looksLike(key('な'), key('ね'))).toBe(false);
    expect(looksLike(key('め'), 'katakana:ヌ')).toBe(false);
  });
});

describe('session constants', () => {
  it('hold as many tasks as the model plans for', () => {
    expect(SESSION_TASKS).toBe(MODEL_SESSION_TASKS);
  });
});
