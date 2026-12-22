import type { LogEvent, MeaningEvent, WordKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  HORIZON_DEFAULT_MS,
  MASTERED_STABILITY_DAYS,
  RETENTION,
  WORD_GAP_MS,
  WORD_GRADE,
  WORD_KNOWN_DAYS,
  WORD_RIGHT,
} from './constants';
import { createFold, foldFromState, foldLog } from './fold';
import type { Fold, ModelState } from './fold';
import { firstMemory, intervalFactor, nextMemory } from './fsrs';
import { answer, end, intro, learnAts, meaning, start, testEvent, wordsEvent } from './testing';
import { describe as describeView } from './view';
import {
  heldTexts,
  isAvailable,
  isMastered,
  isWordDue,
  nextCheckDay,
  nextWord,
  wordDueAt,
} from './word-state';
import type { SetWord, WordSet, WordState } from './word-state';
import { wordEntry } from './words';

// The state of a word (P13 plan, D4 and D5).

const KORE = 'word:これ';
const SORE = 'word:それ';
const BAKA = 'word:バカ';
/** Noon of day 0. */
const NOON = DAY_MS / 2;
const HOUR = 3_600_000;

/** The events numbered 1, 2, 3, … per device, in their order. */
function numbered(events: readonly LogEvent[]): LogEvent[] {
  const counts = new Map<string, number>();
  return events.map((event) => {
    const n = (counts.get(event.dev) ?? 0) + 1;
    counts.set(event.dev, n);
    return { ...event, n };
  });
}

function folded(events: readonly LogEvent[]): Fold {
  return foldLog(numbered(events), { stats: true });
}

const wordOf = (fold: Fold, key: WordKey = KORE): WordState | undefined =>
  fold.state.words.get(key);

/** `count` right checks of `key`, one a day at noon from day 1 on. */
function checks(count: number, key: WordKey = KORE, from = 1): LogEvent[] {
  return Array.from({ length: count }, (_, i) => meaning(key, { at: NOON + (from + i) * DAY_MS }));
}

const LEARNED: readonly LogEvent[] = [intro(KORE, { at: NOON }), ...checks(WORD_RIGHT)];

const state = (over: Partial<WordState> = {}): WordState => ({
  phase: 'learning',
  right: 0,
  memory: null,
  lastAt: NOON,
  lastDay: 0,
  newDay: 0,
  confused: [],
  ...over,
});

describe('a new word', () => {
  it('is learning after its introduction, with no memory', () => {
    expect(wordOf(folded([intro(KORE, { at: NOON })]))).toEqual(state());
  });

  it('is known after a right "I already know it": a memory, and no place taken', () => {
    expect(wordOf(folded([meaning(KORE, { at: NOON, q: 'known' })]))).toEqual(
      state({ phase: 'known', memory: firstMemory(WORD_GRADE), newDay: null }),
    );
  });

  it.each<Partial<MeaningEvent>>([
    { q: 'known', a: 'wrong', wrong: SORE },
    { q: 'known', a: 'unknown' },
    { q: 'check', a: 'right' },
    { q: 'check', a: 'wrong', wrong: SORE },
    { q: 'check', a: 'unknown' },
  ])('is introduced by $q, $a', (over) => {
    const word = wordOf(folded([meaning(KORE, { at: NOON, ...over })]));
    expect(word).toEqual(state({ confused: over.a === 'wrong' ? [SORE] : [] }));
  });

  it('stays new after a question of the round', () => {
    const fold = folded([meaning(KORE, { q: 'round', a: 'wrong', wrong: SORE })]);
    expect(fold.state.words.size).toBe(0);
  });
});

describe('a word in the state', () => {
  const memory = { stability: 5, difficulty: 6 };
  const words = {
    known: state({ phase: 'known', memory, newDay: null }),
    first: state(),
    learning: state({ right: 2, memory }),
    last: state({ right: 3, memory }),
    learned: state({ phase: 'learned', right: 4, memory }),
  };
  /** Three days on, so that a check of a `known` word is due. */
  const at = NOON + 3 * DAY_MS;

  it.each<[keyof typeof words, MeaningEvent['a'], WordState['phase'], number]>([
    ['known', 'right', 'learned', 4],
    ['known', 'wrong', 'learning', 0],
    ['known', 'unknown', 'learning', 0],
    ['first', 'right', 'learning', 1],
    ['first', 'wrong', 'learning', 0],
    ['first', 'unknown', 'learning', 0],
    ['learning', 'right', 'learning', 3],
    ['learning', 'wrong', 'learning', 0],
    ['learning', 'unknown', 'learning', 1],
    ['last', 'right', 'learned', 4],
    ['learned', 'right', 'learned', 4],
    ['learned', 'wrong', 'learning', 1],
    ['learned', 'unknown', 'learning', 3],
  ])('%s, answered %s: %s with %i', (name, a, phase, right) => {
    const word = words[name];
    const grade = a === 'right' ? WORD_GRADE : 1;
    const expected = {
      phase,
      right,
      memory: word.memory === null ? firstMemory(grade) : nextMemory(memory, grade, 3, false),
      lastAt: at,
      lastDay: 3,
      newDay: word.newDay,
      confused: a === 'wrong' ? [SORE] : [],
    };
    const event = meaning(KORE, { at, a, wrong: a === 'wrong' ? SORE : null });
    expect(nextWord(word, event, 3)).toEqual(expected);
    // `known` of a word that another device introduced meanwhile is a check like any other.
    expect(nextWord(word, { ...event, q: 'known' }, 3)).toEqual(expected);
  });

  it.each(Object.entries(words))('%s: an introduction and the round change nothing', (_, word) => {
    expect(nextWord(word, intro(KORE, { at }), 3)).toBe(word);
    const round = meaning(KORE, { at, q: 'round', a: 'wrong', wrong: SORE });
    expect(nextWord(word, round, 3)).toBe(word);
  });

  it('said to be known is not confirmed within 3 days by a device that had not heard of it', () => {
    const known = meaning(KORE, { at: NOON, q: 'known' });
    const second = (day: number, over: Partial<MeaningEvent>) =>
      wordOf(folded([known, meaning(KORE, { at: NOON + day * DAY_MS, dev: 'd2', ...over })]));
    for (const q of ['known', 'check'] as const) {
      expect(second(WORD_KNOWN_DAYS - 1, { q })).toEqual(wordOf(folded([known])));
      expect(second(WORD_KNOWN_DAYS, { q })?.phase).toBe('learned');
    }
    // An error showed the meaning: the word goes the usual way at once.
    expect(second(1, { a: 'unknown' })).toMatchObject({ phase: 'learning', right: 0, lastDay: 1 });
  });

  it('is learned after four right checks on four days, days missed or not', () => {
    const fold = folded(LEARNED);
    expect(wordOf(fold)).toMatchObject({ phase: 'learned', right: 4, lastDay: 4, newDay: 0 });
    const missed = [1, 3, 9, 20].map((day) => meaning(KORE, { at: NOON + day * DAY_MS }));
    expect(wordOf(folded([intro(KORE, { at: NOON }), ...missed]))?.phase).toBe('learned');
  });

  it('keeps each confused meaning once, in the order they were chosen', () => {
    const wrong = (day: number, given: MeaningEvent['wrong']) =>
      meaning(KORE, { at: NOON + day * DAY_MS, a: 'wrong', wrong: given });
    const fold = folded([
      intro(KORE, { at: NOON }),
      wrong(1, SORE),
      wrong(2, 'spare:red'),
      wrong(3, SORE),
    ]);
    expect(wordOf(fold)?.confused).toEqual([SORE, 'spare:red']);
  });
});

describe('one check a day', () => {
  /** An introduction at `first`, then a check at `second`, on device `dev`. */
  const pair = (first: number, second: number, dev = 'd1') =>
    wordOf(folded([intro(KORE, { at: first }), meaning(KORE, { at: second, dev })]));

  it('moves nothing on the day of the introduction or of the last check', () => {
    expect(pair(1000, 23 * HOUR)).toEqual(state({ lastAt: 1000 }));
    const once = folded([intro(KORE, { at: NOON }), ...checks(1)]);
    const evening = meaning(KORE, { at: NOON + DAY_MS + 8 * HOUR, a: 'wrong', wrong: SORE });
    const twice = folded([intro(KORE, { at: NOON }), ...checks(1), evening]);
    expect(wordOf(twice)).toEqual(wordOf(once));
  });

  it('moves nothing within 6 hours across midnight, and counts from the sixth hour on', () => {
    const late = DAY_MS - HOUR;
    expect(pair(late, late + WORD_GAP_MS - 1)?.right).toBe(0);
    expect(pair(late, late + WORD_GAP_MS)?.right).toBe(1);
  });

  it('holds for a check of a second device', () => {
    const late = DAY_MS - HOUR;
    expect(pair(late, DAY_MS + HOUR, 'd2')?.right).toBe(0);
    expect(pair(late, late + WORD_GAP_MS, 'd2')?.right).toBe(1);
  });

  it('takes the day of the zone that `words` set on the device of the check', () => {
    // 20:00 and 04:00 UTC: one day at UTC+8, two at UTC.
    const events = (tz: number) => [
      wordsEvent(tz, { at: 20 * HOUR }),
      intro(KORE, { at: 20 * HOUR }),
      meaning(KORE, { at: 28 * HOUR }),
    ];
    expect(wordOf(folded(events(0)))?.right).toBe(1);
    expect(wordOf(folded(events(480)))?.right).toBe(0);
  });

  it('two devices that checked one word offline move it once, in any order of delivery', () => {
    const day = NOON + DAY_MS;
    const events = numbered([
      intro(KORE, { at: NOON }),
      meaning(KORE, { at: day }),
      meaning(KORE, { at: day + HOUR, dev: 'd2', a: 'wrong', wrong: SORE }),
      meaning(KORE, { at: day + 8 * HOUR, dev: 'd2' }),
    ]);
    const fold = foldLog(events, { stats: true });
    expect(wordOf(fold)).toMatchObject({ right: 1, lastAt: day, confused: [] });
    const reversed = foldLog([...events].reverse(), { stats: true });
    expect(reversed.snapshot()).toEqual(fold.snapshot());
  });
});

describe('the words in the fold', () => {
  it('are no kana, no answer of a day and no ignored event', () => {
    const fold = folded([
      wordsEvent(0, { at: NOON }),
      ...LEARNED,
      meaning(KORE, { at: 6 * DAY_MS, q: 'round' }),
    ]);
    expect(fold.ignored).toBe(0);
    expect(fold.state.items.size).toBe(0);
    expect(fold.stats?.days.size).toBe(0);
    expect(fold.stats?.started).toBe(0);
    // Only the question of the round is a task.
    expect(fold.state.learner.tasks).toBe(1);
    expect([...(fold.stats?.dayTasks ?? [])]).toEqual([[6, 1]]);
  });

  it('wordsBest is the most learned words at a `words` event, and does not fall', () => {
    const at = (day: number) => ({ at: day * DAY_MS });
    const best = (events: readonly LogEvent[]) => folded(events).state.wordsBest;
    expect(best(LEARNED)).toBe(0);
    const session = [...LEARNED, wordsEvent(0, at(5))];
    expect(best(session)).toBe(1);
    const lost = [...session, meaning(KORE, { ...at(6), a: 'wrong', wrong: SORE })];
    expect(best([...lost, wordsEvent(0, at(7))])).toBe(1);
  });

  it('are copied by a snapshot and a clone, not by foldFromState, and reach the view', () => {
    const events = numbered([...LEARNED, wordsEvent(0, { at: 5 * DAY_MS })]);
    const fold = foldLog(events, { stats: true });
    const snap = fold.snapshot();
    const clone = fold.clone();
    fold.apply(meaning(KORE, { at: 7 * DAY_MS, n: 50, a: 'unknown' }));
    fold.apply(intro(SORE, { at: 7 * DAY_MS, n: 51 }));
    expect(fold.state.words.size).toBe(2);
    for (const { words, wordsBest } of [snap.state, clone.state]) {
      expect(words.size).toBe(1);
      expect(words.get(KORE)?.phase).toBe('learned');
      expect(wordsBest).toBe(1);
    }
    clone.apply(meaning(KORE, { at: 7 * DAY_MS, n: 60, a: 'wrong', wrong: SORE }));
    expect(wordOf(fold)?.right).toBe(3);

    const from = foldFromState(snap.state, { stats: false });
    expect(from.state.words.size).toBe(0);
    expect(from.state.wordsBest).toBe(0);
    if (snap.stats === null) throw new Error('no statistics');
    const view = describeView(snap.state, snap.stats);
    expect(view.words).toBe(snap.state.words);
    expect(view.wordsBest).toBe(1);
  });

  it('a clone keeps the device in its word session', () => {
    const fold = createFold({ stats: false });
    fold.apply(wordsEvent(0, { at: 1000, n: 1 }));
    const clone = fold.clone();
    clone.apply(answer('hiragana:あ', { at: 1000, n: 2, task: 'word', w: 'ああ' }));
    expect(clone.state.learner.sittingStart).toBeNull();
  });
});

function setWord(text: string, also: string | null = null): SetWord {
  const entry = wordEntry(text);
  if (entry === null) throw new Error(`no entry for ${text}`);
  return { key: `word:${text}`, entry, also, cls: 'noun', groups: [] };
}

/** The state of the fold of `events` with the words of `words`. */
function withWords(words: Readonly<Record<WordKey, WordState>>, events: LogEvent[] = []) {
  const map = new Map<WordKey, WordState>();
  for (const [key, word] of Object.entries(words)) map.set(`word:${key.slice(5)}`, word);
  const result: ModelState = { ...folded(events).snapshot().state, words: map };
  return result;
}

describe('when a word is due', () => {
  const due = (word: WordState, tz = 0, events: LogEvent[] = []) =>
    wordDueAt(withWords({ [KORE]: word }, events), KORE, tz);

  it('a new word never', () => {
    const none = withWords({});
    expect(wordDueAt(none, KORE, 0)).toBeNull();
    expect(nextCheckDay(none, KORE, 0)).toBeNull();
    expect(isWordDue(none, KORE, { now: 1e15, tz: 0 })).toBe(false);
  });

  it('a word being learned on the next local day, whatever its memory, 6 hours later at least', () => {
    const memory = { stability: 90, difficulty: 5 };
    expect(due(state({ memory }))).toBe(DAY_MS);
    // The day starts 9 hours earlier at UTC+9, and 5 hours later at UTC−5.
    expect(due(state(), -300)).toBe(DAY_MS + 5 * HOUR);
    expect(due(state({ lastAt: 5 * HOUR }), 540)).toBe(DAY_MS - 9 * HOUR);
    const late = DAY_MS - HOUR;
    expect(due(state({ lastAt: late }))).toBe(late + WORD_GAP_MS);
  });

  it('a word said to be known 3 days later', () => {
    const memory = firstMemory(WORD_GRADE);
    expect(due(state({ phase: 'known', memory }))).toBe(WORD_KNOWN_DAYS * DAY_MS);
  });

  it('a learned word when its recall falls to 0.90 by the next session, a day later at least', () => {
    const learned = (stability: number) =>
      state({ phase: 'learned', right: 4, memory: { stability, difficulty: 5 } });
    const falls = NOON + 10 * intervalFactor(RETENTION) * DAY_MS;
    expect(due(learned(10))).toBeCloseTo(falls - HORIZON_DEFAULT_MS, 3);
    expect(due(learned(0.5))).toBe(DAY_MS);
    // The horizon is the learner's: here a gap of two days.
    const gap = [intro('hiragana:あ'), answer('hiragana:あ', { at: 2 * DAY_MS })];
    expect(due(learned(10), 0, gap)).toBeCloseTo(falls - 2 * DAY_MS, 3);
  });

  it('does not come sooner under the pressure of the kana reviews', () => {
    const word = state({ phase: 'learned', right: 4, memory: { stability: 10, difficulty: 5 } });
    const calm = withWords({ [KORE]: word });
    const pressed: ModelState = { ...calm, learner: { ...calm.learner, observed: 0.5 } };
    expect(wordDueAt(pressed, KORE, 0)).toBe(wordDueAt(calm, KORE, 0));
  });

  it('is due from that moment, and its next check is on that local day', () => {
    const model = withWords({ [KORE]: state() });
    expect(isWordDue(model, KORE, { now: DAY_MS - 1, tz: 0 })).toBe(false);
    expect(isWordDue(model, KORE, { now: DAY_MS, tz: 0 })).toBe(true);
    expect(nextCheckDay(model, KORE, 0)).toBe(1);
    expect(nextCheckDay(model, KORE, -300)).toBe(1);
  });

  it('a check at the moment it is due counts', () => {
    for (const tz of [-300, 0, 540]) {
      const events: LogEvent[] = [wordsEvent(tz, { at: NOON }), intro(KORE, { at: NOON })];
      for (let right = 1; right <= WORD_RIGHT + 2; right += 1) {
        const at = wordDueAt(folded(events).state, KORE, tz);
        if (at === null) throw new Error('not due');
        events.push(meaning(KORE, { at: Math.ceil(at) }));
        expect(wordOf(folded(events))).toMatchObject({
          right: Math.min(right, WORD_RIGHT),
          lastAt: Math.ceil(at),
        });
      }
    }
  });
});

describe('available, mastered and held words', () => {
  const learnKana = (key: 'hiragana:き' | 'hiragana:て', at: number): LogEvent[] => [
    intro(key, { at }),
    ...learnAts(at).map((t) => answer(key, { at: t })),
  ];

  it('is available with every kana learned and every rule introduced', () => {
    const kitte = setWord('きって');
    const kana = [...learnKana('hiragana:き', 1000), ...learnKana('hiragana:て', 5_000_000)];
    const rule = intro('rule:sokuon', { at: 9_000_000 });
    expect(isAvailable(folded([...kana, rule]).state, kitte)).toBe(true);
    expect(isAvailable(folded(kana).state, kitte)).toBe(false);
    expect(isAvailable(folded([...kana.slice(0, -1), rule]).state, kitte)).toBe(false);
    expect(isAvailable(folded([...learnKana('hiragana:き', 1000), rule]).state, kitte)).toBe(false);
  });

  it('is mastered when learned with a stability of 21 days', () => {
    const memory = { stability: MASTERED_STABILITY_DAYS, difficulty: 5 };
    expect(isMastered(state({ phase: 'learned', right: 4, memory }))).toBe(true);
    expect(isMastered(state({ phase: 'learning', memory }))).toBe(false);
    const short = { stability: MASTERED_STABILITY_DAYS - 0.1, difficulty: 5 };
    expect(isMastered(state({ phase: 'learned', right: 4, memory: short }))).toBe(false);
  });

  it('holds both spellings of a word known, being learned or due, and no other', () => {
    const set: WordSet = {
      words: [setWord('バカ', 'ばか'), setWord('これ'), setWord('それ'), setWord('あれ')],
      spares: [],
    };
    const memory = { stability: 10, difficulty: 5 };
    const model = withWords({
      [BAKA]: state({ memory }),
      [KORE]: state({ phase: 'known', memory }),
      [SORE]: state({ phase: 'learned', right: 4, memory }),
    });
    const held = (now: number) => [...heldTexts(model, set, { now, tz: 0 })];
    expect(held(NOON)).toEqual(['バカ', 'ばか', 'これ']);
    expect(held(NOON + 10 * DAY_MS)).toEqual(['バカ', 'ばか', 'これ', 'それ']);
  });
});

describe('the learner’s clock in a word session (P13 plan, D3)', () => {
  const A = 'hiragana:あ';
  const habits = (fold: Fold) => {
    const { gaps, sittings, taskMs } = fold.state.learner;
    return { gaps, sittings, taskMs };
  };
  /** The kana of a word read at `at`. */
  const read = (at: number, dev = 'd1') => answer(A, { at, dev, task: 'word', w: 'ああ' });
  /** A kana session of 3 tasks, 4 seconds apart. */
  const kana = (at: number, dev = 'd1'): LogEvent[] => [
    start(0, { at, dev }),
    ...[0, 4000, 8000].map((t) => answer(A, { at: at + t, dev })),
    end({ at: at + 9000, dev }),
  ];
  /** A word session: two words, the meaning 3 s after each, and a question of the round. */
  const words = (at: number, dev = 'd1'): LogEvent[] => [
    wordsEvent(0, { at, dev }),
    read(at, dev),
    intro(KORE, { at: at + 3000, dev }),
    read(at + 10_000, dev),
    meaning(SORE, { at: at + 13_000, dev }),
    meaning(KORE, { at: at + 20_000, dev, q: 'round' }),
  ];

  it('counts the tasks and their day: a meaning and an introduction belong to the reading', () => {
    const fold = folded(words(NOON));
    expect(fold.state.learner.tasks).toBe(3);
    expect([...(fold.stats?.dayTasks ?? [])]).toEqual([[0, 3]]);
    expect(fold.stats?.days.get(0)?.answers).toBe(2);
    expect(fold.state.learner.lastTaskAt).toBe(NOON + 20_000);
  });

  it('leaves the recent words of the kana session, and the word slots of its outline', () => {
    const slot = answer(A, { at: NOON, task: 'word', w: 'いい' });
    expect(folded([...words(NOON)]).state.learner.words).toEqual([]);
    expect(folded([slot, ...words(NOON + 10_000)]).state.learner.words).toEqual(['いい']);
    // The next kana session of the device notes its words again.
    const at = NOON + 60_000;
    const next = [start(0, { at }), answer(A, { at, task: 'word', w: 'あい' })];
    expect(folded([slot, ...words(NOON + 10_000), ...next]).state.learner.words).toEqual([
      'いい',
      'あい',
    ]);
  });

  it('a day of words alone gives its gap and no sitting', () => {
    const fold = folded([...words(NOON), ...words(NOON + DAY_MS), ...kana(NOON + 2 * DAY_MS)]);
    expect(habits(fold)).toEqual({
      gaps: [DAY_MS - 20_000, DAY_MS - 20_000],
      sittings: [],
      taskMs: [4000, 4000],
    });
    expect(folded(words(NOON)).state.learner.sittingStart).toBeNull();
    expect(fold.state.learner.sittingStart).toBe(NOON + 2 * DAY_MS);
  });

  it('is cut out of a sitting before, between and after its kana', () => {
    const next = kana(NOON + DAY_MS);
    const plain = habits(folded([...kana(NOON), ...next]));
    expect(plain).toMatchObject({ sittings: [8000], taskMs: [4000, 4000, 4000, 4000] });
    const { sittings, taskMs } = plain;
    const after = folded([...kana(NOON), ...words(NOON + 15_000), ...next]);
    expect(habits(after)).toMatchObject({ sittings, taskMs });
    const before = folded([...words(NOON - 30_000), ...kana(NOON), ...next]);
    expect(habits(before)).toMatchObject({ sittings, taskMs });
    // Between two kana sessions: the sitting is the 8 s of each.
    const between = [...kana(NOON), ...words(NOON + 15_000), ...kana(NOON + 40_000), ...next];
    expect(habits(folded(between))).toMatchObject({ sittings: [16_000] });
  });

  it('a kana task on another device keeps its own rule, and so does the round’s recall', () => {
    const fold = folded([
      wordsEvent(0, { at: NOON }),
      start(0, { at: NOON, dev: 'd2' }),
      answer(A, { at: NOON + 1000, dev: 'd2' }),
      answer(A, { at: NOON + 3000, dev: 'd2' }),
      // A recall of the round is a task of the word session of `d1`.
      answer(A, { at: NOON + 5000 }),
      answer(A, { at: NOON + 9000, dev: 'd2' }),
      answer(A, { at: NOON + 10_000, dev: 'd2' }),
    ]);
    expect(habits(fold).taskMs).toEqual([2000, 1000]);
  });

  it('ends with the next `start` or `test` of the device', () => {
    const at = NOON + 60_000;
    const row = answer(A, { at, task: 'place' });
    const tail = [answer(A, { at: at + 5000 }), answer(A, { at: at + 7000 })];
    const tested = folded([...words(NOON), testEvent('hiragana', 0, { at }), row, ...tail]);
    // The interval from the last word to the first kana is cut out; the next one is kept.
    expect(habits(tested).taskMs).toEqual([2000]);
    expect(tested.state.learner.sittingStart).toBe(at + 5000);
  });

  it('a test between the kana and the words keeps its rule', () => {
    const test = (at: number) => [
      testEvent('hiragana', 0, { at }),
      answer('hiragana:か', { at, task: 'place' }),
      answer('hiragana:さ', { at: at + 30_000, task: 'place' }),
    ];
    const next = kana(NOON + DAY_MS);
    const fold = folded([...kana(NOON), ...test(NOON + 15_000), ...words(NOON + 50_000), ...next]);
    expect(habits(fold).sittings).toEqual([8000]);
    expect(habits(fold).taskMs).toEqual([4000, 4000, 4000, 4000]);
  });
});
