import { describe, expect, it, vi } from 'vitest';
import {
  createWordLoader,
  loadContentVersion,
  loadWordItems,
  readWordChunk,
  type WordItem,
} from './content';

const NEKO = { id: 'w:hiragana:ねこ', meaning: { en: 'cat' }, script: 'hiragana', text: 'ねこ' };

describe('readWordChunk', () => {
  it('reads each entry into a WordItem with its English meaning', () => {
    expect(readWordChunk([NEKO])).toEqual([
      { id: 'w:hiragana:ねこ', text: 'ねこ', meaning: 'cat', short: 'cat', set: null },
    ]);
  });

  it('reads the short meaning a chunk writes', () => {
    const [word] = readWordChunk([{ ...NEKO, meaning: { en: 'cat; puss' }, short: { en: 'cat' } }]);
    expect(word).toMatchObject({ meaning: 'cat; puss', short: 'cat' });
  });

  it('reads the particles of a word, and gives most words none', () => {
    const readingHints = [{ tokenIndex: 1, learner: ['wa'] }];
    expect(readWordChunk([{ ...NEKO, readingHints }])[0]?.readingHints).toEqual(readingHints);
    expect(readWordChunk([NEKO])[0]).not.toHaveProperty('readingHints');
  });

  it('rejects a chunk of another shape', () => {
    expect(() => readWordChunk({})).toThrow();
    expect(() => readWordChunk([{ ...NEKO, meaning: 'cat' }])).toThrow();
    expect(() => readWordChunk([{ ...NEKO, text: 1 }])).toThrow();
    expect(() => readWordChunk([{ ...NEKO, short: 'cat' }])).toThrow();
    expect(() => readWordChunk([{ ...NEKO, readingHints: 'wa' }])).toThrow();
    expect(() => readWordChunk([{ ...NEKO, readingHints: [{ tokenIndex: 1 }] }])).toThrow();
  });
});

describe('createWordLoader', () => {
  it('imports a track’s chunk once and reads it', async () => {
    const hiragana = vi.fn(() => Promise.resolve({ default: [NEKO] }));
    const katakana = vi.fn(() => Promise.resolve({ default: [] }));
    const loader = createWordLoader({ hiragana, katakana });
    const first = await loader.loadWordItems('hiragana');
    expect(first.map((item: WordItem) => item.text)).toEqual(['ねこ']);
    expect(await loader.loadWordItems('hiragana')).toBe(first);
    expect(hiragana).toHaveBeenCalledTimes(1);
    expect(katakana).not.toHaveBeenCalled();
  });

  it('rejects on a failure, and the next call tries again', async () => {
    const hiragana = vi
      .fn<() => Promise<{ default: unknown }>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ default: [NEKO] });
    const loader = createWordLoader({ hiragana, katakana: () => Promise.resolve({ default: [] }) });
    await expect(loader.loadWordItems('hiragana')).rejects.toThrow('offline');
    expect(await loader.loadWordItems('hiragana')).toHaveLength(1);
    expect(hiragana).toHaveBeenCalledTimes(2);
  });

  it('rejects a chunk of another shape, and tries again after it', async () => {
    const hiragana = vi
      .fn<() => Promise<{ default: unknown }>>()
      .mockResolvedValueOnce({ default: {} })
      .mockResolvedValueOnce({ default: [NEKO] });
    const loader = createWordLoader({ hiragana, katakana: () => Promise.resolve({ default: [] }) });
    await expect(loader.loadWordItems('hiragana')).rejects.toThrow();
    expect(await loader.loadWordItems('hiragana')).toHaveLength(1);
  });

  it('prefetches without throwing on a failure', async () => {
    const loader = createWordLoader({
      hiragana: () => Promise.reject(new Error('offline')),
      katakana: () => Promise.resolve({ default: [] }),
    });
    await expect(loader.prefetchWords('hiragana')).resolves.toBeUndefined();
  });
});

describe('the shipped chunks', () => {
  it('read every word of each track, of that track only', async () => {
    for (const track of ['hiragana', 'katakana'] as const) {
      const items = await loadWordItems(track);
      expect(items.length, track).toBeGreaterThan(500);
      expect(items.every((item) => item.id === `w:${track}:${item.text}`)).toBe(true);
      expect(items.every((item) => item.meaning.length > 0)).toBe(true);
      expect(items.every((item) => item.short.length > 0)).toBe(true);
    }
  });

  it('give the content version of the manifest', async () => {
    expect(await loadContentVersion()).toMatch(/^[0-9a-f]{12}$/);
  });
});
