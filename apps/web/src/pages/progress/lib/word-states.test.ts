import { describe, expect, it } from 'vitest';
import { foldLog, wordEntry } from '@nekotype/model';
import type { SetWord } from '@nekotype/model';
import { intro, meaning, wordsEvent } from '@nekotype/model/testing';
import { wordStates } from './word-states';

const DAY = 86_400_000;

function word(text: string): { readonly of: SetWord } {
  const entry = wordEntry(text);
  if (entry === null) throw new Error(`no word: ${text}`);
  return { of: { key: `word:${text}`, entry, also: null, cls: 'noun', groups: [] } };
}

const texts = (list: readonly { readonly of: SetWord }[]) => list.map(({ of }) => of.entry.text);
const placed = (list: readonly { readonly word: { readonly of: SetWord } }[]) =>
  texts(list.map((item) => item.word));

/** A right check of `key` on the day `day`. */
const check = (key: `word:${string}`, day: number, n: number) => meaning(key, { at: day * DAY, n });

describe('the words of a track by their state', () => {
  const words = ['いい', 'あい', 'うえ', 'いえ', 'ああ', 'かお'].map(word);

  it('puts the nearest to learned first and keeps the unreadable apart', () => {
    const { state, stats } = foldLog(
      [
        intro('hiragana:あ', { at: 1, n: 1 }),
        intro('hiragana:い', { at: 2, n: 2 }),
        intro('hiragana:う', { at: 3, n: 3 }),
        intro('hiragana:え', { at: 4, n: 4 }),
        wordsEvent(0, { at: 5, n: 5 }),
        intro('word:いい', { at: 6, n: 6 }),
        intro('word:あい', { at: 7, n: 7 }),
        check('word:あい', 1, 8),
        meaning('word:うえ', { q: 'known', at: 2 * DAY, n: 9 }),
      ],
      { stats: true },
    );
    if (stats === null) throw new Error('no statistics');
    const states = wordStates(words, state, stats, { now: 3 * DAY, tz: 0 });

    // Said to be known, then 1 of 4, then 0 of 4.
    expect(placed(states.learning)).toEqual(['うえ', 'あい', 'いい']);
    expect(states.learned).toEqual([]);
    expect(states.mastered).toEqual([]);
    expect(texts(states.readable)).toEqual(['いえ', 'ああ']);
    expect(texts(states.unreadable)).toEqual(['かお']);
  });

  it('parts the mastered from the learned and marks the due', () => {
    const events = [
      intro('word:いい', { at: 1, n: 1 }),
      intro('word:あい', { at: 2, n: 2 }),
      ...[1, 2, 3, 4].map((day) => check('word:いい', day, 2 + day)),
      // The same four checks, then ones far enough apart to make the memory stable.
      ...[1, 2, 3, 4, 14, 44, 134, 404].map((day, at) => check('word:あい', day, 10 + at)),
    ].sort((a, b) => a.at - b.at);
    const { state, stats } = foldLog(events, { stats: true });
    if (stats === null) throw new Error('no statistics');

    const soon = wordStates(words, state, stats, { now: 404 * DAY + 1, tz: 0 });
    expect(placed(soon.mastered)).toEqual(['あい']);
    expect(placed(soon.learned)).toEqual(['いい']);
    expect(soon.learning).toEqual([]);
    expect(soon.mastered[0]?.due).toBe(false);
    expect(soon.learned[0]?.due).toBe(true);
  });
});
