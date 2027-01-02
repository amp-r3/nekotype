import { describe, expect, it, vi } from 'vitest';
import { soundName } from '@nekotype/engine';
import chunk from '../content/kana-words.json';
import { createWordLoader, joinedPerTrack } from './content';
import type { WordItem } from './content';
import { loadWordSet, readWordSet } from './word-set';
import type { LoadedSet } from './word-set';

const NEKO = { id: 'w:hiragana:ねこ', meaning: { en: 'cat' }, script: 'hiragana', text: 'ねこ' };

const WORD = {
  text: 'ねこ',
  also: 'ネコ',
  class: 'noun',
  meaning: { en: 'cat', ru: 'кошка' },
  groups: ['pet'],
};
const SPARE = {
  id: 'umbrella',
  script: 'hiragana',
  class: 'noun',
  meaning: { en: 'umbrella', ru: 'зонт' },
  groups: [],
};

const items: readonly WordItem[] = [
  { id: 'w:hiragana:ねこ', text: 'ねこ', meaning: 'feline', short: 'feline', set: null },
];

describe('readWordSet', () => {
  it('gives the model its words and spares, and the screens their meanings', () => {
    const { set, byText, byKey } = readWordSet({ words: [WORD], spares: [SPARE] });
    expect(set.words).toMatchObject([
      { key: 'word:ねこ', also: 'ネコ', cls: 'noun', groups: ['pet'] },
    ]);
    expect(set.spares).toEqual([
      { key: 'spare:umbrella', track: 'hiragana', cls: 'noun', groups: [] },
    ]);
    expect(byText.get('ネコ')).toBe(byText.get('ねこ'));
    expect(byKey.get('word:ねこ')).toMatchObject({ meaning: { ru: 'кошка' }, hint: {} });
    expect(byKey.get('spare:umbrella')).toMatchObject({ text: null, also: null });
  });

  it('rejects a chunk of another shape', () => {
    const broken = [
      [],
      { words: [WORD] },
      { words: [{ ...WORD, meaning: { en: 'cat' } }], spares: [] },
      { words: [{ ...WORD, class: 'article' }], spares: [] },
      { words: [{ ...WORD, groups: [1] }], spares: [] },
      { words: [{ ...WORD, hint: { ru: 1 } }], spares: [] },
      { words: [], spares: [{ ...SPARE, script: 'kanji' }] },
    ];
    for (const value of broken) expect(() => readWordSet(value)).toThrow();
  });

  it('has no key for a word outside the set whose sound has the name of one inside', async () => {
    const { byText } = await loadWordSet();
    expect(byText.get('ママ')?.key).toBe('word:ママ');
    for (const [outside, inside] of [
      ['まま', 'ママ'],
      ['ハイ', 'はい'],
      ['ホット', 'ほっと'],
    ] as const) {
      expect(byText.get(inside)?.text).toBe(inside);
      expect(byText.get(outside), outside).toBeUndefined();
      expect(soundName(outside)).toBe(soundName(inside));
    }
  });

  it('reads the shipped chunk, whole and once', async () => {
    const loaded = await loadWordSet();
    expect(loaded.set.words).toHaveLength(chunk.words.length);
    expect(loaded.set.spares).toHaveLength(chunk.spares.length);
    expect(await loadWordSet()).toBe(loaded);
  });
});

describe('the words joined to the set', () => {
  const set = (): Promise<LoadedSet> => Promise.resolve(readWordSet({ words: [WORD], spares: [] }));

  it('gives a word of the set its item', async () => {
    const chunkOf = () => Promise.resolve({ default: [NEKO] });
    const loader = createWordLoader({ hiragana: chunkOf, katakana: chunkOf }, set);
    const [word] = await loader.loadWordItems('hiragana');
    expect(word?.set?.meaning.ru).toBe('кошка');
  });

  it('keeps nothing built without the set, and asks again', async () => {
    const load = vi
      .fn<() => Promise<LoadedSet>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(set);
    const join = vi.fn((_, joined: readonly WordItem[]) => joined);
    const loader = joinedPerTrack(() => Promise.resolve(items), load, join);
    expect((await loader('hiragana'))[0]?.set).toBeNull();
    expect((await loader('hiragana'))[0]?.set?.key).toBe('word:ねこ');
    await loader('hiragana');
    expect(join).toHaveBeenCalledTimes(2);
  });
});
