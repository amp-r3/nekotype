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
    k: 'word:ねこ',
    ok: true,
    ms: 0,
    hint: false,
    wrong: null,
    alt: null,
    misses: 0,
    w: null,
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
      ['intro with a word', { ...ok, e: [[0, 'i', 'word:ねこ']] }],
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
        [7, 'a', 'word', 'word:ねこ', 0, 0, 0, '', ''],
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
