import { describe, it, expect } from 'vitest';
import { hasString, loadDictionaryPart } from '@/shared/i18n';
import { keyOf, keysOfTrack, mnemonicOf } from '@/entities/learn';
import {
  choiceError,
  differenceOf,
  mismatchError,
  promised,
  runError,
  scriptError,
  transferError,
  twinOf,
  typedError,
} from './feedback';

const hira = (kana: string) => keyOf('hiragana', kana);
const kata = (kana: string) => keyOf('katakana', kana);

describe('the difference of a similar pair (D23)', () => {
  it('has no line until the session part of the dictionary is in', () => {
    expect(hasString('session.pair.h.nu.me')).toBe(false);
    expect(differenceOf(hira('ぬ'), hira('め'))).toBeNull();
  });

  it('names the pair in the table order, whichever kana is the right one', async () => {
    await loadDictionaryPart('session');
    expect(differenceOf(hira('ぬ'), hira('め'))).toBe('session.pair.h.nu.me');
    expect(differenceOf(hira('め'), hira('ぬ'))).toBe('session.pair.h.nu.me');
    // The romaji learning shows: ン is `n`.
    expect(differenceOf(kata('ン'), kata('ソ'))).toBe('session.pair.k.so.n');
  });

  it('has none for kana the table does not pair, nor for kana of two tracks', async () => {
    await loadDictionaryPart('session');
    expect(differenceOf(hira('し'), hira('す'))).toBeNull();
    expect(differenceOf(hira('ぬ'), kata('メ'))).toBeNull();
  });
});

describe('what an error shows (D23)', () => {
  it('compares a typed kana with the one its keys named', async () => {
    await loadDictionaryPart('session');
    expect(typedError(hira('は'), hira('ほ'))).toEqual({
      compare: { yours: { kana: 'ほ', romaji: 'ho' }, right: { kana: 'は', romaji: 'ha' } },
      pair: {
        kind: 'typed',
        yours: { kana: 'ほ', romaji: 'ho' },
        right: { kana: 'は', romaji: 'ha' },
      },
      difference: 'session.pair.h.ha.ho',
      mnemonic: null,
    });
  });

  it('shows the right kana alone when the keys named none', () => {
    expect(typedError(hira('ん'), null)).toEqual({
      compare: { yours: null, right: { kana: 'ん', romaji: 'n' } },
      pair: { kind: 'revealed', right: { kana: 'ん', romaji: 'n' } },
      difference: null,
      mnemonic: null,
    });
  });

  it('leaves a choice to its marked options: no comparison in the stage', async () => {
    await loadDictionaryPart('session');
    expect(choiceError(hira('ぬ'), hira('め'))).toEqual({
      compare: null,
      pair: {
        kind: 'chosen',
        yours: { kana: 'め', romaji: 'me' },
        right: { kana: 'ぬ', romaji: 'nu' },
      },
      difference: 'session.pair.h.nu.me',
      mnemonic: null,
    });
  });
});

describe('the promise (D23, Q5)', () => {
  const errors = ['あ', 'い', 'う', 'え', 'お', 'か'].map(hira);

  it('names the kana of the task among the first 5 wrong kana, in the order answered', () => {
    expect(promised([hira('い')], errors, false)).toEqual(['い']);
    expect(promised([hira('お'), hira('あ')], errors, false)).toEqual(['お', 'あ']);
  });

  it('names none once the round is full, and none in the round', () => {
    expect(promised([hira('か')], errors, false)).toEqual([]);
    expect(promised([hira('あ'), hira('か')], errors, false)).toEqual(['あ']);
    expect(promised([hira('あ')], errors, true)).toEqual([]);
  });
});

describe('the lines of hiragana or katakana? and find the error (decisions 171, 172)', () => {
  it('finds the twin of a kana in the other script, and of every basic one', () => {
    expect(twinOf(hira('あ'))).toBe(kata('ア'));
    expect(twinOf(kata('ヲ'))).toBe(hira('を'));
    // Hiragana has none of the sounds katakana added.
    expect(twinOf(kata('ファ'))).toBeNull();
    for (const key of keysOfTrack('hiragana')) {
      const twin = twinOf(key);
      expect(twin, key).not.toBeNull();
      if (twin !== null) expect(twinOf(twin)).toBe(key);
    }
  });

  it('names the script, the kana and its twin; no pair, no difference', () => {
    expect(scriptError(kata('ファ')).line).toMatchObject({ kind: 'script', twin: null });
    expect(scriptError(kata('リ'))).toEqual({
      compare: null,
      pair: null,
      difference: null,
      mnemonic: null,
      line: { kind: 'script', script: 'katakana', kana: 'リ', twin: 'り' },
    });
  });

  it('names the odd kana, the romaji it wore and its own', () => {
    expect(mismatchError(hira('し'), hira('ち')).line).toEqual({
      kind: 'mismatch',
      kana: 'し',
      wrong: 'chi',
      right: 'shi',
    });
  });
});

describe('transferError (decision 169)', () => {
  it('names the katakana chosen, the hiragana asked and the katakana it is', () => {
    const error = transferError(kata('カ'), kata('タ'), hira('か'));
    expect(error).toEqual({
      compare: null,
      pair: null,
      difference: null,
      mnemonic: null,
      line: {
        kind: 'transfer',
        yours: { kana: 'タ', romaji: 'ta' },
        from: { kana: 'か', romaji: 'ka' },
        right: 'カ',
      },
    });
  });
});

describe('the mnemonic of an error (P11 plan, D9)', () => {
  it('comes with a typed kana whose keys named no kana, and with such a run', async () => {
    await loadDictionaryPart('mnemonics');
    const own = mnemonicOf(hira('ぬ'));
    expect(own).not.toBeNull();
    expect(typedError(hira('ぬ'), null).mnemonic).toBe(own);
    expect(runError({ key: hira('ぬ'), named: null }).mnemonic).toBe(own);
  });

  it('comes with no error that named a kana, and with no right run', async () => {
    await loadDictionaryPart('mnemonics');
    expect(typedError(hira('ぬ'), hira('め')).mnemonic).toBeNull();
    expect(runError({ key: hira('ぬ'), named: hira('め') }).mnemonic).toBeNull();
    expect(runError(null).mnemonic).toBeNull();
    expect(choiceError(hira('ぬ'), hira('め')).mnemonic).toBeNull();
  });
});
