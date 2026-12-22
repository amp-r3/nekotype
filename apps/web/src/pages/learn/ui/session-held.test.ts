// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY_MS, trackItems } from '@nekotype/model';
import type { WordEntry } from '@nekotype/model/session';
import type { WordKey } from '@nekotype/shared/types';
import { getDatabase } from '@/shared/lib';
import { initLearn, learnView } from '@/entities/learn';
import type { LearnSessionDeps } from '../model/session';
import { seedLog } from '../lib/test-util';
import { openReading, openSession } from './session-runtime';

// What a session of kana and a reading session leave to the word session (P13 plan, D9), on the real
// store and the real chunks. The store is read once per page load, so the file has one log.

vi.mock('@/shared/ui/stylesheet', () => ({ loadStylesheet: () => Promise.resolve() }));

const opened: LearnSessionDeps[] = [];
// Only what the core is given is looked at: the plan's own tests say what it does with it.
vi.mock('../model/session', () => ({
  createLearnSession: (deps: LearnSessionDeps) => {
    opened.push(deps);
    return {};
  },
}));

const set = vi.hoisted(() => ({ broken: false }));
// The chunk itself: a failure goes the way it goes in the app, through the slice.
vi.mock('@/entities/prompt/content/kana-words.json', async (original) => {
  const actual = await original<{ readonly default: unknown }>();
  return {
    get default() {
      return set.broken ? null : actual.default;
    },
  };
});

const BAKA: WordKey = 'word:バカ';
const KORE: WordKey = 'word:これ';

beforeAll(async () => {
  await seedLog(await getDatabase(), Date.now() - DAY_MS, (store) => {
    for (const track of ['hiragana', 'katakana'] as const) {
      for (const { key } of trackItems(track)) store.introduce(key);
    }
    store.introduce('rule:sokuon');
    store.introduce('rule:choon');
    store.startWords();
    // One word being learned, with another spelling, and one said to be known.
    store.introduce(BAKA);
    store.recordMeaning({ key: KORE, q: 'known', a: 'right', ms: 900, wrong: null });
  });
  await initLearn();
  expect(learnView.value).not.toBeNull();
});

beforeEach(() => {
  opened.length = 0;
  set.broken = false;
});

const texts = (words: readonly WordEntry[] | undefined): readonly string[] =>
  (words ?? []).map((word) => word.text);

describe('the words left to the word session', () => {
  // First, because the set is kept once it has loaded.
  it('are none when the set does not load', async () => {
    set.broken = true;
    await openSession('hiragana');
    expect(opened.at(-1)?.held?.size).toBe(0);
    expect(texts(opened.at(-1)?.words)).toContain('これ');
    expect(texts((await openReading())?.words)).toEqual(
      expect.arrayContaining(['これ', 'ばか', 'バカ']),
    );
  });

  it('are held in a kana session of either track, both spellings, and stay in its words', async () => {
    for (const [track, text] of [
      ['hiragana', 'ばか'],
      ['katakana', 'バカ'],
    ] as const) {
      await openSession(track);
      const deps = opened.at(-1);
      expect([...(deps?.held ?? [])].sort()).toEqual(['これ', 'ばか', 'バカ']);
      // They count for `WORDS_START`, so the plan gets them.
      expect(texts(deps?.words)).toContain(text);
    }
  });

  it('are not among the words of a reading session', async () => {
    const reading = texts((await openReading())?.words);
    expect(reading).toContain('それ');
    for (const text of ['これ', 'ばか', 'バカ']) expect(reading).not.toContain(text);
  });
});
