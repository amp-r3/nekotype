// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { DAY_MS, trackItems } from '@nekotype/model';
import type * as I18n from '@/shared/i18n';
import { learnKey, seedLog } from '../lib/test-util';
import type { Reading } from './session-runtime';

// Opening a reading (P15 plan, D11) on the real store and the real chunks.

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

const load = vi.hoisted(() => ({ broken: '' }));
vi.mock('@/entities/prompt/content/kana-sentences.json', async (original) => {
  const actual = await original<{ readonly default: unknown }>();
  return {
    get default() {
      return load.broken === 'data' ? null : actual.default;
    },
  };
});
vi.mock('@/shared/i18n', async (original) => {
  const actual = await original<typeof I18n>();
  return {
    ...actual,
    loadDictionaryPart: (part: I18n.DictionaryPart) =>
      load.broken === 'strings' && part === 'sentences'
        ? Promise.reject(new Error('offline'))
        : actual.loadDictionaryPart(part),
  };
});

/** `openReading` in a copy of the app of its own; `known` are words said to be known, rightly. */
async function openWith(known: readonly string[], broken = ''): Promise<Reading> {
  vi.resetModules();
  load.broken = broken;
  if (broken === 'code') {
    vi.doMock('./session-sentences', () => {
      throw new Error('offline');
    });
  } else vi.doUnmock('./session-sentences');
  const { getDatabase } = await import('@/shared/lib');
  await seedLog(await getDatabase(), Date.now() - 2 * DAY_MS, (store, clock) => {
    for (const { key } of trackItems('hiragana')) learnKey(store, clock, key);
    for (const text of known) {
      store.recordMeaning({ key: `word:${text}`, q: 'known', a: 'right', ms: 900, wrong: null });
    }
  });
  const { initLearn } = await import('@/entities/learn');
  await initLearn();
  const { openReading } = await import('./session-runtime');
  const opened = await openReading();
  if (opened === null) throw new Error('no reading');
  return opened;
}

describe('openReading', () => {
  it('gives the sentences whose words are learned, before the words', async () => {
    const { session, words, sentences } = await openWith(['いい']);
    expect(sentences).not.toBeNull();
    session.startReading(words, sentences);
    expect(session.task.value).toMatchObject({ kind: 'break', of: 'sentences' });
    session.advance();
    expect(session.task.value).toMatchObject({
      kind: 'sentence',
      n: 1,
      sentence: { text: 'いい？' },
    });
    expect(session.total).toBe(20);
  });

  it('gives none while no sentence is open', async () => {
    const { words, sentences } = await openWith([]);
    expect(sentences).toBeNull();
    expect(words.length).toBeGreaterThan(20);
  });

  it.each(['code', 'strings', 'data'])(
    'gives a reading of words alone when the %s of the sentences does not load',
    async (broken) => {
      const { session, words, sentences } = await openWith(['いい'], broken);
      expect(sentences).toBeNull();
      session.startReading(words, sentences);
      expect(session.task.value).toMatchObject({ kind: 'word', n: 1 });
      expect(session.total).toBe(20);
    },
  );
});
