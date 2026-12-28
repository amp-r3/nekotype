import { describe, expect, it, vi } from 'vitest';
import { sentenceEntry } from '@nekotype/model/session';
import chunk from '../content/kana-sentences.json';
import { loadSentences, readSentences } from './sentences';

const ROW = {
  id: 1,
  text: 'ねこ だ。',
  words: ['ねこ'],
  translation: { en: 'A cat.', ru: 'Кошка.' },
  author: 'someone',
};

describe('readSentences', () => {
  it('fills the fields a chunk leaves out', () => {
    expect(readSentences([ROW])).toEqual([
      { ...ROW, readingHints: [], forms: [], note: null, translators: {} },
    ]);
  });

  it('reads the fields a row may have', () => {
    const full = {
      ...ROW,
      readingHints: [{ tokenIndex: 2, learner: ['wa'] }],
      forms: [{ form: 'した', word: 'する', kind: 'past' }],
      note: { term: { en: 'した', ru: 'дословно' }, text: { en: 'note', ru: 'заметка' } },
      translators: { ru: 'other' },
    };
    expect(readSentences([full])).toEqual([full]);
  });

  it('rejects a chunk of another shape', () => {
    const broken = [
      undefined,
      {},
      [{ ...ROW, id: '1' }],
      [{ ...ROW, words: [1] }],
      [{ ...ROW, translation: { en: 'A cat.' } }],
      [{ ...ROW, author: undefined }],
      [{ ...ROW, note: { en: 'した: note', ru: 'した: заметка' } }],
      [{ ...ROW, forms: [{ form: 'した', word: 'する', kind: 'future' }] }],
    ];
    for (const value of broken) expect(() => readSentences(value)).toThrow();
  });

  it('reads the committed chunk, and the model takes every line of it', () => {
    const sentences = readSentences(chunk);
    expect(sentences).toHaveLength(chunk.length);
    for (const { text, words } of sentences) expect(sentenceEntry(text, words)).not.toBeNull();
  });
});

describe('loadSentences', () => {
  it('does not keep a failure: the next call asks again, and a success is kept', async () => {
    let asked = 0;
    vi.doMock('../content/kana-sentences.json', () => ({
      get default() {
        asked += 1;
        return asked === 1 ? {} : [ROW];
      },
    }));
    await expect(loadSentences()).rejects.toThrow();
    const loaded = await loadSentences();
    expect(loaded).toHaveLength(1);
    expect(await loadSentences()).toBe(loaded);
    expect(asked).toBe(2);
    vi.doUnmock('../content/kana-sentences.json');
  });
});
