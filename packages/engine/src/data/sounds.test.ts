import { describe, expect, it } from 'vitest';
import { heardAs, soundName, soundOf } from './sounds';
import { standaloneRows } from './standalone';
import { kanaOf } from './tracks';

const learnable = [...kanaOf('hiragana'), ...kanaOf('katakana')];

/** The learnable kana under one name, for every name that stands for more than `over` of them. */
function sharing(nameOf: (kana: string) => string | null, over: number): Record<string, string> {
  const groups = new Map<string, string[]>();
  for (const kana of learnable) {
    const name = nameOf(kana) ?? '';
    groups.set(name, [...(groups.get(name) ?? []), kana]);
  }
  return Object.fromEntries(
    [...groups]
      .filter(([, kana]) => kana.length > over)
      .map(([name, kana]) => [name, kana.join(' ')]),
  );
}

describe('the sounds of the kana', () => {
  it('names a sound for every learnable kana, one for both scripts', () => {
    expect(learnable.filter((kana) => soundOf(kana) === null)).toEqual([]);
    expect(new Set(learnable.map(soundOf)).size).toBe(122);
    expect([soundOf('し'), soundOf('シ'), soundOf('ん'), soundOf('ウォ')]).toEqual([
      'shi',
      'shi',
      'nn',
      'who',
    ]);
  });

  it('shares a file between お and を, じ and ぢ, ず and づ alone', () => {
    // Two is one sound in its two scripts.
    expect(sharing(soundOf, 2)).toEqual({
      o: 'お を オ ヲ',
      ji: 'じ ぢ ジ ヂ',
      zu: 'ず づ ズ ヅ',
    });
  });

  it('hears ヴ and its row as ブ and its row', () => {
    expect(sharing(heardAs, 2)).toEqual({
      o: 'お を オ ヲ',
      ji: 'じ ぢ ジ ヂ',
      zu: 'ず づ ズ ヅ',
      ba: 'ば バ ヴァ',
      bi: 'び ビ ヴィ',
      bu: 'ぶ ブ ヴ',
      be: 'べ ベ ヴェ',
      bo: 'ぼ ボ ヴォ',
    });
  });

  it('has none for a small kana, ゐ, ゑ or what is no kana', () => {
    const standalone = standaloneRows.flatMap((row) =>
      row.entries.flatMap((e) => (e.hiragana ? [e.hiragana, e.katakana] : [e.katakana])),
    );
    for (const kana of [...standalone, 'っ', 'ー', 'a', '']) {
      expect(soundOf(kana), kana).toBeNull();
      expect(heardAs(kana), kana).toBeNull();
    }
  });
});

describe('the name of the sound of a word', () => {
  it('joins the sounds of its kana, with a sign for っ and for ー', () => {
    const names = ['ちょっと', 'コーヒー', 'ベッド', 'こんにちは', 'パーティー'].map(soundName);
    expect(names).toEqual(['choqto', 'ko-hi-', 'beqdo', 'konnnichiha', 'pa-thi-']);
  });

  it('is one for both scripts, so a name does not tell which word has the sound', () => {
    expect(soundName('まま')).toBe(soundName('ママ'));
  });

  it('is null for a character without a sound', () => {
    for (const text of ['', '犬', 'いい？', 'ょ', 'a']) expect(soundName(text), text).toBeNull();
  });
});
