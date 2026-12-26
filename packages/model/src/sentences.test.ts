import type { LearnKanaKey, LogEvent, RuleKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { DAY_MS, WORD_RIGHT } from './constants';
import { foldLog } from './fold';
import type { ModelState } from './fold';
import { isSentenceOpen, sentenceEntry } from './sentences';
import type { SentenceEntry } from './sentences';
import { intro, meaning } from './testing';

function entry(text: string, words: readonly string[]): SentenceEntry {
  const sentence = sentenceEntry(text, words);
  if (sentence === null) throw new Error(`not a sentence: ${text}`);
  return sentence;
}

/** The events numbered in their order, one device. */
function stateOf(events: readonly LogEvent[]): ModelState {
  return foldLog(
    events.map((event, i) => ({ ...event, n: i + 1 })),
    { stats: false },
  ).state;
}

/** The kana and rules entered at the start of day 0. */
const introduced = (keys: readonly (LearnKanaKey | RuleKey)[]): LogEvent[] =>
  keys.map((key, i) => intro(key, { at: i * 1000 }));

/** `word:いい` introduced on day 0 and answered right `count` times, one a day. */
const learning = (count: number): LogEvent[] => [
  intro('word:いい', { at: DAY_MS }),
  ...Array.from({ length: count }, (_, i) => meaning('word:いい', { at: (i + 2) * DAY_MS })),
];

/** Long after every learning step. */
const LATER = 100 * DAY_MS;

describe('sentenceEntry', () => {
  it('reads each kana once, past the spaces and the marks', () => {
    expect(sentenceEntry('いい、 いいね。', ['いい'])).toEqual({
      keys: ['hiragana:い', 'hiragana:ね'],
      rules: [],
      words: ['word:いい'],
    });
    expect(sentenceEntry('そうなのかな？！', ['そう'])?.keys).toEqual([
      'hiragana:そ',
      'hiragana:う',
      'hiragana:な',
      'hiragana:の',
      'hiragana:か',
    ]);
  });

  it('takes both scripts and names each rule once', () => {
    expect(entry('コーヒーを のんで いって。', ['コーヒー', 'のむ', 'いう'])).toEqual({
      keys: [
        'katakana:コ',
        'katakana:ヒ',
        'hiragana:を',
        'hiragana:の',
        'hiragana:ん',
        'hiragana:で',
        'hiragana:い',
        'hiragana:て',
      ],
      rules: ['rule:choon', 'rule:sokuon'],
      words: ['word:コーヒー', 'word:のむ', 'word:いう'],
    });
  });

  it('is null for a character the kana table does not have', () => {
    expect(sentenceEntry('いい本。', ['いい'])).toBeNull();
    expect(sentenceEntry('OK？', [])).toBeNull();
  });
});

describe('isSentenceOpen', () => {
  const sentence = entry('いいね。', ['いい']);
  const kana = introduced(['hiragana:い', 'hiragana:ね']);
  const open = (events: readonly LogEvent[], of = sentence, now = LATER): boolean =>
    isSentenceOpen(stateOf(events), of, now);

  it('waits for each of its words to be learned', () => {
    expect(open(kana)).toBe(false);
    expect(open([...kana, ...learning(0)])).toBe(false);
    expect(open([...kana, ...learning(WORD_RIGHT - 1)])).toBe(false);
    expect(open([...kana, ...learning(WORD_RIGHT)])).toBe(true);
    // Every kana of the second is readable: only its second word keeps it closed.
    const both = [
      ...introduced(['hiragana:い', 'hiragana:ね', 'hiragana:そ', 'hiragana:う']),
      ...learning(WORD_RIGHT),
    ];
    expect(open(both)).toBe(true);
    expect(open(both, entry('いいね、 そうね。', ['いい', 'そう']))).toBe(false);
  });

  it('counts a word said to be known from its right answer', () => {
    expect(open([...kana, meaning('word:いい', { q: 'known', at: DAY_MS })])).toBe(true);
  });

  it('closes when a learned word is answered wrong', () => {
    const wrong = meaning('word:いい', {
      a: 'wrong',
      wrong: 'word:そう',
      at: (WORD_RIGHT + 2) * DAY_MS,
    });
    expect(open([...kana, ...learning(WORD_RIGHT), wrong])).toBe(false);
  });

  it('waits for every kana to be readable', () => {
    const words = learning(WORD_RIGHT);
    expect(open([...introduced(['hiragana:い']), ...words])).toBe(false);
    // A kana just introduced waits for its step.
    expect(open([...kana, ...words], sentence, 1000)).toBe(false);
  });

  it('waits for a rule to be introduced', () => {
    const sokuon = entry('いいって。', ['いい']);
    const events = [...introduced(['hiragana:い', 'hiragana:て']), ...learning(WORD_RIGHT)];
    expect(open(events, sokuon)).toBe(false);
    expect(open([...events, intro('rule:sokuon', { at: 10 * DAY_MS })], sokuon)).toBe(true);
  });
});
