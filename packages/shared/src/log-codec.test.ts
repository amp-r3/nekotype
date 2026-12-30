import { describe, expect, it } from 'vitest';
import { MAX_PAGE_EVENTS, decodePage, encodePage, isLogPage } from './runtime';
import type { LogEvent, LogPage } from './types';

const DEV = '11111111-1111-4111-8111-111111111111';

const events: readonly LogEvent[] = [
  { at: 1_000, dev: DEV, n: 5, t: 'start', tz: 180 },
  { at: 1_000, dev: DEV, n: 6, t: 'intro', k: 'hiragana:あ' },
  {
    at: 4_200,
    dev: DEV,
    n: 7,
    t: 'answer',
    task: 'recall',
    k: 'hiragana:あ',
    ok: true,
    ms: 812,
    hint: false,
    wrong: null,
    alt: null,
    misses: 0,
    w: null,
  },
  {
    at: 9_000,
    dev: DEV,
    n: 8,
    t: 'answer',
    task: 'contrast',
    k: 'katakana:シ',
    ok: false,
    ms: 10_000,
    hint: true,
    wrong: 'katakana:ツ',
    alt: 'katakana:ツ',
    misses: 0,
    w: null,
  },
  {
    at: 9_001,
    dev: DEV,
    n: 9,
    t: 'answer',
    task: 'word',
    k: 'hiragana:ね',
    ok: true,
    ms: 0,
    hint: false,
    wrong: null,
    alt: null,
    misses: 0,
    w: 'ねこ',
  },
  { at: 12_000, dev: DEV, n: 10, t: 'end' },
];

function ev(index: number): LogEvent {
  const event = events[index];
  if (event === undefined) throw new Error('no event');
  return event;
}

const page = (): LogPage => encodePage(events);
const answer = ['a', 'recall', 'hiragana:あ', 1, 5, 0, '', ''] as const;

/** The fields of a `meaning` event after its kind, each list with one fault. */
const badMeanings: readonly (readonly [string, ...unknown[]])[] = [
  ['a field short', 'word:バカ', 'check', 'right', 5],
  ['a field more', 'word:バカ', 'check', 'right', 5, '', 1],
  ['of a kana', 'hiragana:あ', 'check', 'right', 5, ''],
  ['of a spare meaning', 'spare:red', 'check', 'right', 5, ''],
  ['of an empty word', 'word:', 'check', 'right', 5, ''],
  ['of a word too long', `word:${'あ'.repeat(60)}`, 'check', 'right', 5, ''],
  ['unknown question', 'word:バカ', 'new', 'right', 5, ''],
  ['unknown answer', 'word:バカ', 'check', 'slip', 5, ''],
  ['ms 10001', 'word:バカ', 'check', 'right', 10_001, ''],
  ['ms negative', 'word:バカ', 'check', 'right', -1, ''],
  ['ms fraction', 'word:バカ', 'check', 'right', 5.5, ''],
  ['wrong null', 'word:バカ', 'check', 'right', 5, null],
  ['right with a wrong meaning', 'word:バカ', 'check', 'right', 5, 'word:マッチ'],
  ['unknown with a wrong meaning', 'word:バカ', 'check', 'unknown', 5, 'spare:red'],
  ['wrong without the meaning chosen', 'word:バカ', 'check', 'wrong', 5, ''],
  ['wrong with its own meaning', 'word:バカ', 'check', 'wrong', 5, 'word:バカ'],
  ['wrong with a kana', 'word:バカ', 'check', 'wrong', 5, 'katakana:カ'],
  ['wrong with an empty spare meaning', 'word:バカ', 'check', 'wrong', 5, 'spare:'],
  [
    'wrong with a spare meaning too long',
    'word:バカ',
    'check',
    'wrong',
    5,
    `spare:${'a'.repeat(35)}`,
  ],
];

/** The facts of a session, each list with one fault. */
const badFacts: readonly (readonly [string, ...unknown[]])[] = [
  ['the sound alone', 1],
  ['without the touch', 1, 'en'],
  ['a fact more', 1, 'en', 0, 0],
  ['sound true', true, 'en', 0],
  ['no language', 1, '', 0],
  ['a region', 1, 'en-US', 0],
  ['a language in capitals', 1, 'EN', 0],
  ['a language that is a number', 1, 1, 0],
  ['touch 2', 1, 'en', 2],
];

describe('log codec', () => {
  it('round-trips every kind of event, with relative times and null as an empty string', () => {
    const encoded = page();
    expect(encoded.n0).toBe(5);
    expect(encoded.at0).toBe(1_000);
    expect(encoded.e.map((event) => event[0])).toEqual([0, 0, 3_200, 4_800, 1, 2_999]);
    expect(encoded.e[2]).toEqual([3_200, 'a', 'recall', 'hiragana:あ', 1, 812, 0, '', '']);
    expect(decodePage(JSON.parse(JSON.stringify(encoded)))).toEqual(events);
  });

  it('refuses to encode what is not one device, without gaps and in time order', () => {
    expect(() => encodePage([])).toThrow();
    expect(() => encodePage([ev(0), ev(2)])).toThrow(/gaps/);
    expect(() => encodePage([ev(1), ev(0)])).toThrow();
    expect(() => encodePage([ev(0), { ...ev(1), dev: 'b', n: 6 }])).toThrow(/device/);
    expect(() => encodePage([ev(1), { ...ev(0), n: 7, at: 999 }])).toThrow(/decrease/);
  });

  it('accepts a page and rejects every broken bound', () => {
    const ok = page();
    expect(isLogPage(ok)).toBe(true);
    const bad: [string, unknown][] = [
      ['not an object', null],
      ['a key more', { ...ok, extra: 1 }],
      ['dev not a UUID', { ...ok, dev: 'device-a' }],
      ['n0 zero', { ...ok, n0: 0 }],
      ['n0 fraction', { ...ok, n0: 1.5 }],
      ['at0 negative', { ...ok, at0: -1 }],
      ['no events', { ...ok, e: [] }],
      ['dt negative', { ...ok, e: [[-1, 'e']] }],
      ['dt fraction', { ...ok, e: [[0.5, 'e']] }],
      ['unknown kind', { ...ok, e: [[0, 'x']] }],
      ['end with a field', { ...ok, e: [[0, 'e', 1]] }],
      ['intro of an empty word', { ...ok, e: [[0, 'i', 'word:']] }],
      ['intro of a word too long', { ...ok, e: [[0, 'i', `word:${'あ'.repeat(60)}`]] }],
      ['intro of a spare meaning', { ...ok, e: [[0, 'i', 'spare:red']] }],
      ['intro key too long', { ...ok, e: [[0, 'i', `hiragana:${'あ'.repeat(16)}`]] }],
      ['tz too low', { ...ok, e: [[0, 's', -721]] }],
      ['tz too high', { ...ok, e: [[0, 's', 841]] }],
      ['unknown task', { ...ok, e: [[0, ...answer].map((x, i) => (i === 2 ? 'typing' : x))] }],
      ['word key with recall', { ...ok, e: [[0, 'a', 'recall', 'word:ねこ', 1, 5, 0, '', '']] }],
      ['ok 2', { ...ok, e: [[0, 'a', 'recall', 'hiragana:あ', 2, 5, 0, '', '']] }],
      ['hint true', { ...ok, e: [[0, 'a', 'recall', 'hiragana:あ', 1, 5, true, '', '']] }],
      ['ms 10001', { ...ok, e: [[0, 'a', 'recall', 'hiragana:あ', 1, 10_001, 0, '', '']] }],
      ['ms fraction', { ...ok, e: [[0, 'a', 'recall', 'hiragana:あ', 1, 5.5, 0, '', '']] }],
      ['wrong not a kana', { ...ok, e: [[0, 'a', 'recall', 'hiragana:あ', 0, 5, 0, 'x', '']] }],
      ['alt null', { ...ok, e: [[0, 'a', 'recall', 'hiragana:あ', 0, 5, 0, '', null]] }],
      ['answer one field short', { ...ok, e: [[0, 'a', 'recall', 'hiragana:あ', 1, 5, 0, '']] }],
      ['answer one field long', { ...ok, e: [[0, ...answer, 1, 'ねこ', 1]] }],
      ['misses 10', { ...ok, e: [[0, ...answer, 10]] }],
      ['misses negative', { ...ok, e: [[0, ...answer, -1]] }],
      ['misses fraction', { ...ok, e: [[0, ...answer, 1.5]] }],
      ['w empty', { ...ok, e: [[0, ...answer, 0, '']] }],
      ['w null', { ...ok, e: [[0, ...answer, 0, null]] }],
      ['w of 33 characters', { ...ok, e: [[0, ...answer, 0, 'あ'.repeat(33)]] }],
      ['rule with recall', { ...ok, e: [[0, 'a', 'recall', 'rule:sokuon', 1, 0, 0, '', '']] }],
      ['unknown rule', { ...ok, e: [[0, 'a', 'word', 'rule:x', 1, 0, 0, '', '']] }],
      ['intro of an unknown rule', { ...ok, e: [[0, 'i', 'rule:x']] }],
      ['rule as wrong', { ...ok, e: [[0, 'a', 'word', 'hiragana:あ', 0, 5, 0, 'rule:choon', '']] }],
      [
        'word answer with a word key',
        { ...ok, e: [[0, 'a', 'word', 'word:ねこ', 1, 5, 0, '', '']] },
      ],
      ['mismatch of a word', { ...ok, e: [[0, 'a', 'mismatch', 'word:ねこ', 1, 5, 0, '', '']] }],
      ['script of a rule', { ...ok, e: [[0, 'a', 'script', 'rule:choon', 1, 5, 0, '', '']] }],
      ['place of a word', { ...ok, e: [[0, 'a', 'place', 'word:ねこ', 1, 5, 0, '', '']] }],
      ['place of a rule', { ...ok, e: [[0, 'a', 'place', 'rule:sokuon', 1, 0, 0, '', '']] }],
      ['test without a track', { ...ok, e: [[0, 't', 0]] }],
      ['test with a field more', { ...ok, e: [[0, 't', 0, 'hiragana', 1]] }],
      ['test of an unknown track', { ...ok, e: [[0, 't', 0, 'kanji']] }],
      ['test with the track first', { ...ok, e: [[0, 't', 'katakana', 0]] }],
      ['test tz too low', { ...ok, e: [[0, 't', -721, 'hiragana']] }],
      ['test tz too high', { ...ok, e: [[0, 't', 841, 'hiragana']] }],
      ['test tz fraction', { ...ok, e: [[0, 't', 0.5, 'hiragana']] }],
      ['words without a zone', { ...ok, e: [[0, 'w']] }],
      ['words with a field more', { ...ok, e: [[0, 'w', 0, 1]] }],
      ['words tz too low', { ...ok, e: [[0, 'w', -721]] }],
      ['words tz too high', { ...ok, e: [[0, 'w', 841]] }],
      ['words tz fraction', { ...ok, e: [[0, 'w', 0.5]] }],
      ['task dictation', { ...ok, e: [[0, 'a', 'dictation', 'hiragana:あ', 1, 5, 0, '', '']] }],
      ['pair of a word', { ...ok, e: [[0, 'a', 'pair', 'word:ビル', 1, 5, 0, '', '']] }],
      ['pair of an unknown rule', { ...ok, e: [[0, 'a', 'pair', 'rule:x', 1, 5, 0, '', '']] }],
      ['mnemonic true', { ...ok, e: [[0, 'i', 'hiragana:あ', true]] }],
      ['mnemonic of a rule', { ...ok, e: [[0, 'i', 'rule:sokuon', 0]] }],
      ['mnemonic of a word', { ...ok, e: [[0, 'i', 'word:バカ', 1]] }],
      ['intro with a field more', { ...ok, e: [[0, 'i', 'hiragana:あ', 1, 1]] }],
      ...badFacts.flatMap(([name, ...facts]): [string, unknown][] => [
        [`start: ${name}`, { ...ok, e: [[0, 's', 0, ...facts]] }],
        [`words: ${name}`, { ...ok, e: [[0, 'w', 0, ...facts]] }],
        [`test: ${name}`, { ...ok, e: [[0, 't', 0, 'hiragana', ...facts]] }],
      ]),
      ...badMeanings.map(([name, ...fields]): [string, unknown] => [
        `meaning: ${name}`,
        { ...ok, e: [[0, 'm', ...fields]] },
      ]),
      ['at overflows', { ...ok, at0: Number.MAX_SAFE_INTEGER, e: [[1, 'e']] }],
    ];
    for (const [name, value] of bad) expect([name, isLogPage(value)]).toEqual([name, false]);
    expect(decodePage(bad[1]?.[1])).toBeNull();
  });

  it('writes an answer in the shortest of its three forms and reads each back', () => {
    const base = ev(2);
    if (base.t !== 'answer') throw new Error('not an answer');
    const forms: readonly LogEvent[] = [
      base,
      { ...base, n: 8, misses: 9 },
      { ...base, n: 9, task: 'word', w: 'あ'.repeat(32) },
      { ...base, n: 10, task: 'word', k: 'rule:sokuon', misses: 2, w: 'きって' },
      { ...base, n: 11, task: 'mismatch', alt: 'hiragana:い' },
      { ...base, n: 12, task: 'script' },
    ];
    const encoded = encodePage(forms);
    expect(encoded.e.map((event) => event.length)).toEqual([9, 10, 11, 11, 9, 9]);
    expect(encoded.e[2]?.slice(9)).toEqual([0, 'あ'.repeat(32)]);
    expect(decodePage(JSON.parse(JSON.stringify(encoded)))).toEqual(forms);
  });

  it('round-trips the test event and the answers of a test row (format 5)', () => {
    const row: readonly LogEvent[] = [
      { at: 2_000, dev: DEV, n: 1, t: 'test', tz: -720, track: 'katakana' },
      {
        at: 2_000,
        dev: DEV,
        n: 2,
        t: 'answer',
        task: 'place',
        k: 'katakana:カ',
        ok: true,
        ms: 640,
        hint: false,
        wrong: null,
        alt: null,
        misses: 0,
        w: null,
      },
      {
        at: 2_000,
        dev: DEV,
        n: 3,
        t: 'answer',
        task: 'place',
        k: 'katakana:キ',
        ok: false,
        ms: 1_900,
        hint: false,
        wrong: 'katakana:ケ',
        alt: null,
        misses: 2,
        w: null,
      },
      { at: 2_000, dev: DEV, n: 4, t: 'test', tz: 840, track: 'hiragana' },
    ];
    const encoded = encodePage(row);
    expect(encoded.e).toEqual([
      [0, 't', -720, 'katakana'],
      [0, 'a', 'place', 'katakana:カ', 1, 640, 0, '', ''],
      [0, 'a', 'place', 'katakana:キ', 0, 1_900, 0, 'katakana:ケ', '', 2],
      [0, 't', 840, 'hiragana'],
    ]);
    expect(isLogPage(encoded)).toBe(true);
    expect(decodePage(JSON.parse(JSON.stringify(encoded)))).toEqual(row);
  });

  it('round-trips the events of a word session (format 6)', () => {
    const id = (n: number) => ({ at: 2_000, dev: DEV, n });
    const session: readonly LogEvent[] = [
      { ...id(1), t: 'words', tz: 180 },
      { ...id(2), t: 'intro', k: 'word:バカ' },
      { ...id(3), t: 'meaning', k: 'word:バカ', q: 'known', a: 'unknown', ms: 0, wrong: null },
      {
        ...id(4),
        t: 'meaning',
        k: 'word:これ',
        q: 'check',
        a: 'wrong',
        ms: 10_000,
        wrong: `spare:${'a'.repeat(34)}`,
      },
      {
        ...id(5),
        t: 'meaning',
        k: 'word:これ',
        q: 'round',
        a: 'wrong',
        ms: 900,
        wrong: 'word:バカ',
      },
      {
        ...id(6),
        at: 2_500,
        t: 'meaning',
        k: 'word:これ',
        q: 'check',
        a: 'right',
        ms: 1,
        wrong: null,
      },
    ];
    const encoded = encodePage(session);
    expect(encoded.e).toEqual([
      [0, 'w', 180],
      [0, 'i', 'word:バカ'],
      [0, 'm', 'word:バカ', 'known', 'unknown', 0, ''],
      [0, 'm', 'word:これ', 'check', 'wrong', 10_000, `spare:${'a'.repeat(34)}`],
      [0, 'm', 'word:これ', 'round', 'wrong', 900, 'word:バカ'],
      [500, 'm', 'word:これ', 'check', 'right', 1, ''],
    ]);
    expect(isLogPage(encoded)).toBe(true);
    expect(decodePage(JSON.parse(JSON.stringify(encoded)))).toEqual(session);
  });

  it('round-trips the events of format 7: the facts, the mnemonic and a pair', () => {
    const id = (n: number) => ({ at: 2_000, dev: DEV, n });
    const pair = {
      t: 'answer',
      task: 'pair',
      ms: 1_200,
      hint: false,
      wrong: null,
      alt: null,
      misses: 0,
      w: 'ビール',
    } as const;
    const facts = { sound: true, lang: 'ru', touch: false };
    const session: readonly LogEvent[] = [
      { ...id(1), t: 'start', tz: 180, facts },
      { ...id(2), t: 'intro', k: 'hiragana:あ', mnemonic: true },
      { ...id(3), t: 'intro', k: 'hiragana:い', mnemonic: false },
      { ...id(4), t: 'intro', k: 'rule:choon' },
      { ...id(5), ...pair, k: 'rule:choon', ok: false },
      { ...id(6), ...pair, k: 'katakana:ビ', ok: true },
      { ...id(7), t: 'words', tz: 0, facts: { sound: false, lang: 'en', touch: true } },
      { ...id(8), t: 'test', tz: 0, track: 'katakana', facts },
    ];
    const encoded = encodePage(session);
    expect(encoded.e).toEqual([
      [0, 's', 180, 1, 'ru', 0],
      [0, 'i', 'hiragana:あ', 1],
      [0, 'i', 'hiragana:い', 0],
      [0, 'i', 'rule:choon'],
      [0, 'a', 'pair', 'rule:choon', 0, 1_200, 0, '', '', 0, 'ビール'],
      [0, 'a', 'pair', 'katakana:ビ', 1, 1_200, 0, '', '', 0, 'ビール'],
      [0, 'w', 0, 0, 'en', 1],
      [0, 't', 0, 'katakana', 1, 'ru', 0],
    ]);
    expect(isLogPage(encoded)).toBe(true);
    expect(decodePage(JSON.parse(JSON.stringify(encoded)))).toEqual(session);
  });

  it('reads a page of format 6 and writes its bytes again', () => {
    const stored = JSON.stringify({
      dev: DEV,
      n0: 1,
      at0: 1_000,
      e: [
        [0, 's', 180],
        [0, 'i', 'hiragana:あ'],
        [9, ...answer],
        [2, 'e'],
        [0, 't', 180, 'katakana'],
        [5, 'w', 180],
        [0, 'i', 'word:バカ'],
        [7, 'm', 'word:これ', 'check', 'wrong', 900, 'word:バカ'],
      ],
    });
    const events = decodePage(JSON.parse(stored));
    expect(events).toHaveLength(8);
    // What it does not say is absent, not `false`.
    for (const event of events ?? []) {
      expect(event).not.toHaveProperty('facts');
      expect(event).not.toHaveProperty('mnemonic');
    }
    expect(JSON.stringify(encodePage(events ?? []))).toBe(stored);
  });

  it('reads a page of format 5 and writes its bytes again', () => {
    const stored = JSON.stringify({
      dev: DEV,
      n0: 1,
      at0: 1_000,
      e: [
        [0, 't', 300, 'hiragana'],
        [0, 'a', 'place', 'hiragana:き', 0, 700, 0, 'hiragana:さ', '', 2],
        [5, 's', 300],
        [0, 'i', 'hiragana:あ'],
        [9, ...answer],
        [2, 'e'],
      ],
    });
    const events = decodePage(JSON.parse(stored));
    expect(events).toHaveLength(6);
    expect(JSON.stringify(encodePage(events ?? []))).toBe(stored);
  });

  it('reads a page of format 4 and writes its bytes again', () => {
    const stored = JSON.stringify({
      dev: DEV,
      n0: 1,
      at0: 1_000,
      e: [
        [0, 's', 300],
        [0, 'i', 'rule:sokuon'],
        [5, 'a', 'word', 'hiragana:き', 0, 700, 0, '', '', 1, 'きって'],
        [0, 'a', 'word', 'rule:sokuon', 1, 0, 0, '', '', 0, 'きって'],
        [9, 'a', 'mismatch', 'hiragana:し', 0, 2_100, 0, 'hiragana:ち', 'hiragana:ち'],
        [3, 'a', 'fluency', 'hiragana:ぬ', 0, 900, 1, '', '', 3],
        [4, 'a', 'script', 'katakana:リ', 1, 800, 0, '', ''],
        [2, 'e'],
      ],
    });
    const events = decodePage(JSON.parse(stored));
    expect(events).toHaveLength(8);
    expect(JSON.stringify(encodePage(events ?? []))).toBe(stored);
  });

  it('takes an introduction of a rule', () => {
    const rule: LogEvent = { at: 1_000, dev: DEV, n: 1, t: 'intro', k: 'rule:choon' };
    expect(decodePage(encodePage([rule]))).toEqual([rule]);
  });

  it('reads a page of format 3 with no misses and no word, and writes its bytes again', () => {
    const stored = JSON.stringify({
      dev: DEV,
      n0: 1,
      at0: 1_000,
      e: [
        [0, 'i', 'hiragana:あ'],
        [5, ...answer],
        [7, 'a', 'word', 'hiragana:ね', 0, 0, 0, '', ''],
      ],
    });
    const events = decodePage(JSON.parse(stored));
    expect(events?.slice(1)).toMatchObject([
      { misses: 0, w: null },
      { misses: 0, w: null },
    ]);
    expect(JSON.stringify(encodePage(events ?? []))).toBe(stored);
  });

  it('holds at most MAX_PAGE_EVENTS events', () => {
    const many = (count: number): unknown => ({
      ...page(),
      e: Array.from({ length: count }, () => [0, 'e']),
    });
    expect(isLogPage(many(MAX_PAGE_EVENTS))).toBe(true);
    expect(isLogPage(many(MAX_PAGE_EVENTS + 1))).toBe(false);
  });
});
