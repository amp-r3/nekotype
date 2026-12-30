import type { LearnKanaKey, LogEvent } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { DAY_MS, GAP_MIN_MS, PACE_MIN, STEP_MS, WORDS_RECENT } from './constants';
import { createFold, foldLog } from './fold';
import type { Fold, FoldOptions } from './fold';
import { firstMemory, nextMemory } from './fsrs';
import { answer, end, intro, start, testEvent, wordsEvent } from './testing';

const TARGET = 1500;
const KA = 'hiragana:か';
const KI = 'hiragana:き';
const KYA = 'hiragana:きゃ';
const SA = 'hiragana:さ';
const TA = 'hiragana:た';
const KATA_KA = 'katakana:カ';
const THREE: readonly LearnKanaKey[] = [KA, KI, TA];
/** A gap past the longest learning step: a correct recall after it adds to the streak (ADR 131). */
const LATE = 16 * STEP_MS;

/** A fold that numbers and spaces events itself: `at` and `n` grow with every call. */
function session(startAt = 0, options: FoldOptions = { stats: false }) {
  const fold = createFold(options);
  let at = startAt;
  let n = 0;
  const next = (step = 1000) => ({ at: (at += step), n: (n += 1) });
  return {
    fold,
    add(make: (id: { at: number; n: number }) => LogEvent, step?: number) {
      return fold.apply(make(next(step)));
    },
    intro(k: Parameters<typeof intro>[0], step?: number) {
      return fold.apply(intro(k, next(step)));
    },
    answer(
      k: Parameters<typeof answer>[0],
      over: Parameters<typeof answer>[1] = {},
      step?: number,
    ) {
      return fold.apply(answer(k, { ...over, ...next(step) }));
    },
    /** Live: a later apply changes it in place. */
    item: (k: LearnKanaKey) => fold.state.items.get(k),
    /** A copy from a snapshot, which later applies leave as it is. */
    copy: (k: LearnKanaKey) => fold.snapshot().state.items.get(k),
  };
}

describe('introduction', () => {
  it('makes a learning kana with the memory of "again"', () => {
    const s = session();
    s.intro(KA);
    expect(s.item(KA)).toEqual({
      phase: 'learning',
      memory: firstMemory(1),
      lastAt: 1000,
      lastDay: 0,
      streak: 0,
      lastTask: 0,
      stepAt: 1000,
    });
    expect(s.fold.state.learner.tasks).toBe(1);
  });

  it('is ignored for a kana that is not new (two devices introduced it)', () => {
    const s = session();
    s.intro(KA);
    s.answer(KA);
    const before = s.copy(KA);
    s.intro(KA);
    expect(s.item(KA)).toEqual(before);
  });

  it('is introduced by an answer that sorts before any introduction', () => {
    const viaAnswer = session();
    viaAnswer.answer(KA);
    const viaIntro = session();
    viaIntro.intro(KA, 0);
    viaIntro.answer(KA, {}, 0);
    expect(viaAnswer.item(KA)).toBeDefined();
    expect(viaAnswer.item(KA)?.phase).toBe('learning');
    // At the moment of its introduction: before its first step, so no recall counts (ADR 131).
    expect(viaAnswer.item(KA)?.streak).toBe(0);
    expect(viaIntro.item(KA)?.streak).toBe(0);
    expect(viaAnswer.item(KA)?.memory).toEqual(nextMemory(firstMemory(1), 3, 0, true));
    expect(viaIntro.item(KA)?.memory).toEqual(viaAnswer.item(KA)?.memory);
  });
});

describe('streak and phase', () => {
  it('counts correct recalls, keeps it on recognition, resets on an error', () => {
    const s = session();
    s.intro(KA);
    s.answer(KA, {}, LATE);
    s.answer(KA, {}, LATE);
    expect(s.item(KA)?.streak).toBe(2);
    s.answer(KA, { task: 'recognition' });
    expect(s.item(KA)?.streak).toBe(2);
    s.answer(KA, { ok: false, wrong: KI });
    expect(s.item(KA)?.streak).toBe(0);
    expect(s.item(KA)?.phase).toBe('learning');
  });

  it('is learned at 5 correct recalls', () => {
    const s = session();
    s.intro(KA);
    for (let i = 0; i < 4; i++) s.answer(KA, {}, LATE);
    expect(s.item(KA)?.phase).toBe('learning');
    s.answer(KA, {}, LATE);
    expect(s.item(KA)?.phase).toBe('learned');
  });

  it('does not learn a kana from 5 recalls in a row before their steps pass (ADR 131)', () => {
    const s = session();
    s.intro(KA);
    // The planner's fallback: KA again every 5 s, each answer right.
    for (let i = 0; i < 5; i++) s.answer(KA, {}, 5000);
    expect(s.item(KA)).toMatchObject({ phase: 'learning', streak: 0, stepAt: 1000 });
  });

  it('counts a recall once its step has passed from stepAt, which early answers leave (ADR 131)', () => {
    const s = session();
    s.intro(KA); // at 1000: the step of 30 s counts from here
    s.answer(KA, {}, STEP_MS - 1000); // at STEP_MS: 1 s short
    expect(s.item(KA)).toMatchObject({ streak: 0, stepAt: 1000 });
    s.answer(KA, {}, 1000); // at STEP_MS + 1000: the step has passed
    const passed = STEP_MS + 1000;
    expect(s.item(KA)).toMatchObject({ streak: 1, stepAt: passed });
    // Early answers in between, right and recognition, do not move the next step of 2 × STEP_MS.
    s.answer(KA, {}, 10_000);
    s.answer(KA, { task: 'recognition' }, 10_000);
    expect(s.item(KA)).toMatchObject({ streak: 1, stepAt: passed });
    s.answer(KA, {}, 2 * STEP_MS - 20_000); // at passed + 2 × STEP_MS
    expect(s.item(KA)).toMatchObject({ streak: 2, stepAt: passed + 2 * STEP_MS });
    // Each step after the last counted recall: 4, 8 and 16 × STEP_MS.
    for (const k of [4, 8]) s.answer(KA, {}, k * STEP_MS);
    expect(s.item(KA)).toMatchObject({ phase: 'learning', streak: 4 });
    s.answer(KA, {}, 16 * STEP_MS);
    expect(s.item(KA)).toMatchObject({ phase: 'learned', streak: 5 });
  });

  it('restarts the step from an error', () => {
    const s = session();
    s.intro(KA);
    s.answer(KA, {}, STEP_MS);
    s.answer(KA, { ok: false, wrong: KI }, 5000);
    const at = s.fold.last?.at;
    expect(s.item(KA)).toMatchObject({ streak: 0, stepAt: at });
  });

  it('is learned at 5 + round(2p) under pressure', () => {
    const s = session();
    // Three learned kana, each lapsing on a review: `observed` falls under 0.80, full pressure.
    for (const k of THREE) {
      s.intro(k);
      for (let i = 0; i < 5; i++) s.answer(k, {}, LATE);
    }
    for (const k of THREE) s.answer(k, { ok: false, wrong: SA });
    expect(s.fold.state.learner.observed).toBeLessThan(0.8);
    s.intro(SA);
    // The steps double up to 2⁶ × STEP_MS before the seventh recall.
    const longest = 64 * STEP_MS;
    for (let i = 0; i < 6; i++) s.answer(SA, {}, longest);
    expect(s.item(SA)?.phase).toBe('learning');
    s.answer(SA, {}, longest);
    expect(s.item(SA)?.phase).toBe('learned');
  });

  it('sends a learned kana back to learning on a lapse', () => {
    const s = session();
    s.intro(KA);
    for (let i = 0; i < 5; i++) s.answer(KA, {}, LATE);
    expect(s.item(KA)?.phase).toBe('learned');
    s.answer(KA, { ok: false, wrong: KI });
    expect(s.item(KA)).toMatchObject({ phase: 'learning', streak: 0 });
  });

  it('keeps a learned kana learned on a correct answer of another task', () => {
    const s = session();
    s.intro(KA);
    for (let i = 0; i < 5; i++) s.answer(KA, {}, LATE);
    s.answer(KA, { task: 'recognition' });
    expect(s.item(KA)?.phase).toBe('learned');
  });

  it('keeps lastTask of the main kana only: tasks before the task', () => {
    const s = session();
    s.intro(KA); // task 0
    s.intro(SA); // task 1
    s.answer(KA); // task 2
    expect(s.item(KA)?.lastTask).toBe(2);
    expect(s.item(SA)?.lastTask).toBe(1);
  });
});

describe('observed and outcomes', () => {
  it('starts at 0.90 and moves on reviews only', () => {
    const s = session();
    expect(s.fold.state.learner.observed).toBe(0.9);
    s.intro(KA);
    for (let i = 0; i < 5; i++) s.answer(KA, {}, LATE);
    expect(s.fold.state.learner.observed).toBe(0.9);
    expect(s.fold.state.learner.outcomes.review).toEqual([]);
    expect(s.fold.state.learner.outcomes.learning).toHaveLength(5);
    s.answer(KA); // a review
    expect(s.fold.state.learner.observed).toBeCloseTo(0.905, 10);
    s.answer(KA, { task: 'recognition' }); // not a review
    expect(s.fold.state.learner.observed).toBeCloseTo(0.905, 10);
    expect(s.fold.state.learner.outcomes.review).toEqual([true]);
    s.answer(KA, { ok: false, wrong: KI });
    expect(s.fold.state.learner.observed).toBeCloseTo(0.905 * 0.95, 10);
    expect(s.fold.state.learner.outcomes.review).toEqual([true, false]);
  });

  it('keeps the last 200 outcomes of each kind', () => {
    const s = session();
    s.intro(KA);
    for (let i = 0; i < 250; i++) s.answer(KA, { task: 'recognition' });
    expect(s.fold.state.learner.outcomes.learning).toHaveLength(200);
  });
});

describe('gaps, sittings and task intervals', () => {
  it('keeps gaps over an hour, the sittings they end and the intervals inside', () => {
    const s = session();
    s.intro(KA); // at 1000, sitting starts
    s.answer(KA, {}, 5000); // 6000: interval 5000
    s.answer(KA, {}, 3000); // 9000: interval 3000
    s.answer(KA, {}, GAP_MIN_MS); // exactly an hour: still one sitting
    s.answer(KA, {}, GAP_MIN_MS + 1); // a gap
    const l = s.fold.state.learner;
    expect(l.taskMs).toEqual([5000, 3000, GAP_MIN_MS]);
    expect(l.gaps).toEqual([GAP_MIN_MS + 1]);
    expect(l.sittings).toEqual([9000 + GAP_MIN_MS - 1000]);
    expect(l.sittingStart).toBe(9000 + GAP_MIN_MS + GAP_MIN_MS + 1);
    expect(l.lastTaskAt).toBe(9000 + GAP_MIN_MS + GAP_MIN_MS + 1);
  });

  it('keeps the last 10 gaps and sittings and the last 200 intervals', () => {
    const s = session();
    s.intro(KA);
    for (let i = 1; i <= 12; i++) s.answer(KA, {}, GAP_MIN_MS + i);
    expect(s.fold.state.learner.gaps).toEqual(
      Array.from({ length: 10 }, (_, i) => GAP_MIN_MS + i + 3),
    );
    expect(s.fold.state.learner.sittings).toHaveLength(10);
    for (let i = 0; i < 250; i++) s.answer(KA, {}, 10);
    expect(s.fold.state.learner.taskMs).toHaveLength(200);
  });

  it('does not count session starts and ends as tasks', () => {
    const s = session();
    s.add((id) => start(0, id));
    s.add((id) => end(id), GAP_MIN_MS * 3);
    expect(s.fold.state.learner).toMatchObject({ tasks: 0, lastTaskAt: null, gaps: [] });
  });
});

describe('local days', () => {
  const HOUR = 3_600_000;

  it('uses the zone of the device that wrote the event for the same-day formula', () => {
    // 23:30 and 00:30 UTC: one local day at +60 minutes (00:30 and 01:30), two at UTC.
    const run = (tz: number) => {
      const fold = createFold({ stats: false });
      const t0 = DAY_MS - HOUR / 2;
      fold.apply(start(tz, { at: t0 - 1, n: 1 }));
      fold.apply(intro(KA, { at: t0, n: 2 }));
      fold.apply(answer(KA, { at: t0 + HOUR, n: 3 }));
      return fold.state.items.get(KA);
    };
    const east = run(60);
    const utc = run(0);
    expect(east?.lastDay).toBe(1);
    expect(utc?.lastDay).toBe(1);
    expect(east?.memory).toEqual(nextMemory(firstMemory(1), 3, HOUR / DAY_MS, true));
    expect(utc?.memory).toEqual(nextMemory(firstMemory(1), 3, HOUR / DAY_MS, false));
  });

  it('keeps a zone per device and tz 0 for a device with no start', () => {
    const fold = createFold({ stats: false });
    fold.apply(start(-300, { dev: 'a', at: 1, n: 1 }));
    fold.apply(start(540, { dev: 'b', at: 2, n: 1 }));
    expect(fold.state.learner.tz).toEqual({ a: -300, b: 540 });
    fold.apply(intro(KA, { dev: 'c', at: DAY_MS - 1, n: 1 }));
    expect(fold.state.items.get(KA)?.lastDay).toBe(0);
    fold.apply(intro(KI, { dev: 'b', at: DAY_MS, n: 2 }));
    expect(fold.state.items.get(KI)?.lastDay).toBe(1);
    fold.apply(start(0, { dev: 'a', at: DAY_MS + 1, n: 2 }));
    expect(fold.state.learner.tz['a']).toBe(0);
  });
});

describe('credit, pairs and confusions', () => {
  it('credits a learned part only', () => {
    const s = session();
    s.intro(KI);
    s.intro(KYA);
    s.answer(KYA, {}, 50_000);
    expect(s.item(KI)?.lastAt).toBe(1000); // き is learning: no credit
    for (let i = 0; i < 5; i++) s.answer(KI, {}, LATE);
    const before = s.copy(KI);
    s.answer(KYA, {}, 50_000);
    const after = s.item(KI);
    expect(after?.lastAt).toBe(s.item(KYA)?.lastAt);
    expect(after?.memory).not.toEqual(before?.memory);
    expect(after?.phase).toBe('learned');
    expect(after?.streak).toBe(before?.streak);
    expect(after?.lastTask).toBe(before?.lastTask);
  });

  it('reviews the pair of a transfer only when it is learned', () => {
    const s = session();
    s.intro(KA);
    s.intro(KATA_KA);
    s.answer(KATA_KA, { task: 'transfer' });
    expect(s.item(KA)?.lastAt).toBe(1000);
    for (let i = 0; i < 5; i++) s.answer(KA, {}, LATE);
    s.answer(KATA_KA, { task: 'transfer' }, 10_000);
    expect(s.item(KA)?.lastAt).toBe(s.item(KATA_KA)?.lastAt);
  });

  it('counts a wrong answer and never goes below 0', () => {
    const s = session();
    s.intro(KA);
    s.answer(KA, { ok: false, wrong: KI });
    s.answer(KA, { ok: false, wrong: KI });
    expect(s.fold.state.confusions.get(KA)?.get(KI)).toBe(2);
    s.answer(KA, { task: 'contrast', ok: true, alt: KI });
    expect(s.fold.state.confusions.get(KA)?.get(KI)).toBe(1);
    s.answer(KA, { task: 'contrast', ok: true, alt: KI });
    expect(s.fold.state.confusions.has(KA)).toBe(false);
    s.answer(KA, { task: 'contrast', ok: true, alt: KI });
    expect(s.fold.state.confusions.size).toBe(0);
    s.answer(KA, { task: 'contrast', ok: false, alt: SA });
    s.answer(KA, { ok: false, wrong: KI });
    expect(s.fold.state.confusions.get(KA)).toEqual(
      new Map([
        [SA, 1],
        [KI, 1],
      ]),
    );
  });

  it('gives no effect to a slow fluency answer and does not touch the streak', () => {
    const s = session(0, { stats: false, line: () => TARGET });
    s.intro(KA);
    s.answer(KA);
    const before = s.copy(KA);
    s.answer(KA, { task: 'fluency', ms: TARGET + 1 });
    expect(s.item(KA)).toEqual(before);
    expect(s.fold.state.learner.tasks).toBe(3);
  });
});

describe('ignored events', () => {
  it('skips an unknown kana, counts it and never throws', () => {
    const fold = createFold({ stats: false });
    expect(fold.apply(intro('hiragana:x', { n: 1 }))).toBe('applied');
    expect(fold.apply(answer('katakana:zz', { at: 1, n: 2 }))).toBe('applied');
    expect(fold.ignored).toBe(2);
    expect(fold.state.items.size).toBe(0);
    expect(fold.state.learner.tasks).toBe(0);
    expect(fold.last).toEqual({ at: 1, dev: 'd1', n: 2 });
  });
});

describe('rules (P9 plan, D8)', () => {
  const rule = (over: Parameters<typeof answer>[1] = {}) =>
    answer('rule:sokuon', { task: 'word', ms: 0, w: 'きって', ...over });

  it('are introduced by an introduction with no errors, and are no item', () => {
    const s = session();
    s.intro('rule:sokuon');
    expect(s.fold.state.rules).toEqual(new Map([['rule:sokuon', { errors: 0 }]]));
    expect(s.fold.state.items.size).toBe(0);
    expect(s.fold.ignored).toBe(0);
    expect(s.fold.state.learner.tasks).toBe(1);
  });

  it('count errors in a row, reset by a right token and by an introduction', () => {
    const s = session();
    s.intro('rule:choon');
    s.add((id) => rule({ ...id, ok: false, misses: 1 }));
    s.add((id) => rule({ ...id, ok: false, misses: 2 }));
    expect(s.fold.state.rules.get('rule:sokuon')).toEqual({ errors: 2 });
    s.add((id) => rule({ ...id }));
    expect(s.fold.state.rules.get('rule:sokuon')).toEqual({ errors: 0 });
    s.add((id) => rule({ ...id, ok: false, misses: 1 }));
    s.intro('rule:sokuon');
    expect(s.fold.state.rules.get('rule:sokuon')).toEqual({ errors: 0 });
    expect(s.fold.state.rules.get('rule:choon')).toEqual({ errors: 0 });
  });

  it('are introduced by an answer on a rule not introduced', () => {
    const right = session();
    right.add((id) => rule(id));
    expect(right.fold.state.rules.get('rule:sokuon')).toEqual({ errors: 0 });
    const wrong = session();
    wrong.add((id) => rule({ ...id, ok: false, misses: 1 }));
    expect(wrong.fold.state.rules.get('rule:sokuon')).toEqual({ errors: 1 });
  });

  it('grade no kana and keep no statistics but the day', () => {
    const s = session(0, { stats: true });
    s.intro(KA);
    const before = s.copy(KA);
    s.add((id) => rule({ ...id, ok: false, misses: 3 }));
    expect(s.item(KA)).toEqual(before);
    expect(s.fold.stats?.kana.get(KA)).toBeUndefined();
    expect(s.fold.stats?.days.get(0)?.answers).toBe(1);
    expect(s.fold.state.learner.pace.size).toBe(0);
  });

  it('are copied by a snapshot and a clone', () => {
    const s = session();
    s.intro('rule:sokuon');
    const snap = s.fold.snapshot();
    const copy = s.fold.clone();
    s.add((id) => rule({ ...id, ok: false, misses: 1 }));
    expect(snap.state.rules.get('rule:sokuon')).toEqual({ errors: 0 });
    expect(copy.state.rules.get('rule:sokuon')).toEqual({ errors: 0 });
    copy.apply(rule({ at: 10_000_000, n: 99, ok: false, misses: 1 }));
    copy.apply(rule({ at: 10_000_001, n: 100, ok: false, misses: 1 }));
    expect(s.fold.state.rules.get('rule:sokuon')).toEqual({ errors: 1 });
  });
});

describe('"which one did you hear?" (P10 plan, D4)', () => {
  const DAY = 0;

  /** A learned か, a rule with an error, a confusion and a word of the set. */
  function known() {
    const s = session(0, { stats: true });
    s.add((id) => start(0, id));
    s.intro(KA);
    for (let i = 0; i < 5; i += 1) s.answer(KA, {}, LATE);
    s.answer(KA, { task: 'recognition', ok: false, wrong: SA });
    s.intro('rule:choon');
    s.answer('rule:choon', { task: 'word', ok: false, w: 'カー' });
    s.intro('word:ビル');
    return s;
  }

  it('changes no kana, rule, word, confusion, outcome or pace, right or wrong', () => {
    for (const ok of [true, false]) {
      // か is known, き has not been introduced, and the rule has an error counted.
      for (const k of [KA, KI, 'rule:choon', 'rule:sokuon'] as const) {
        const s = known();
        const before = s.fold.snapshot();
        s.answer(k, { task: 'pair', ok, w: 'ビル' });
        const after = s.fold.snapshot();
        for (const part of ['items', 'rules', 'words', 'confusions', 'wordsBest'] as const) {
          expect(after.state[part], part).toEqual(before.state[part]);
        }
        const { learner } = after.state;
        expect(learner.observed).toBe(before.state.learner.observed);
        expect(learner.outcomes).toEqual(before.state.learner.outcomes);
        expect(learner.pace).toEqual(before.state.learner.pace);
      }
    }
  });

  it('is a task and an answer of the day, and its word is a recent one', () => {
    for (const k of [KA, 'rule:choon'] as const) {
      const s = known();
      const before = s.fold.snapshot();
      s.answer(k, { task: 'pair', ok: false, w: 'ビル' });
      const { state, stats } = s.fold.snapshot();
      expect(state.learner.tasks).toBe(before.state.learner.tasks + 1);
      expect(state.learner.taskMs).toHaveLength(before.state.learner.taskMs.length + 1);
      expect(state.learner.words).toEqual([...before.state.learner.words, 'ビル']);
      const answers = before.stats?.days.get(DAY)?.answers ?? 0;
      const tasks = before.stats?.dayTasks.get(DAY) ?? 0;
      expect(stats?.days.get(DAY)?.answers).toBe(answers + 1);
      expect(stats?.dayTasks.get(DAY)).toBe(tasks + 1);
      // Nothing else of the statistics moves.
      expect({ ...stats, days: null, dayTasks: null }).toEqual({
        ...before.stats,
        days: null,
        dayTasks: null,
      });
    }
  });

  it('is ignored for an unknown kana, as every answer', () => {
    const s = session();
    s.answer('hiragana:x', { task: 'pair', w: 'ビル' });
    expect(s.fold.ignored).toBe(1);
    expect(s.fold.state.learner.tasks).toBe(0);
  });
});

describe('the facts of a session and the mnemonic of an introduction (ADR 143)', () => {
  it('change nothing: no rule reads them', () => {
    const facts = { sound: true, lang: 'ru', touch: true };
    const events = (told: boolean): LogEvent[] => [
      start(60, { at: 1, n: 1, ...(told && { facts }) }),
      intro(KA, { at: 2, n: 2, ...(told && { mnemonic: true }) }),
      answer(KA, { at: 3, n: 3 }),
      testEvent('katakana', 60, { at: 4, n: 4, ...(told && { facts }) }),
      wordsEvent(60, { at: 5, n: 5, ...(told && { facts }) }),
    ];
    const plain = foldLog(events(false), { stats: true }).snapshot();
    expect(foldLog(events(true), { stats: true }).snapshot()).toEqual(plain);
  });
});

describe('one task per moment (P9 plan, D9)', () => {
  /** A word of three kana at one `at`, after an introduction of each and a gap of a second. */
  function word(over: Parameters<typeof answer>[1] = {}) {
    const s = session();
    for (const key of THREE) s.intro(key);
    const tasks = s.fold.state.learner.tasks;
    const taskMs = s.fold.state.learner.taskMs.length;
    const at = 100_000;
    THREE.forEach((key, i) => {
      s.fold.apply(answer(key, { task: 'word', w: 'かきた', at, n: 10 + i, ...over }));
    });
    return { s, tasks, taskMs, at };
  }

  it('makes a word of three kana one task with one interval', () => {
    const { s, tasks, taskMs, at } = word();
    expect(s.fold.state.learner.tasks).toBe(tasks + 1);
    expect(s.fold.state.learner.taskMs).toHaveLength(taskMs + 1);
    expect(s.fold.state.learner.lastTaskAt).toBe(at);
    for (const key of THREE) expect(s.item(key)?.lastTask).toBe(tasks);
  });

  it('starts a new task at another at or another device', () => {
    const s = session();
    s.intro(KA);
    s.fold.apply(answer(KA, { at: 50_000, n: 10 }));
    s.fold.apply(answer(KA, { at: 50_000, dev: 'd2', n: 1 }));
    s.fold.apply(answer(KA, { at: 50_001, dev: 'd2', n: 2 }));
    expect(s.fold.state.learner.tasks).toBe(4);
  });

  it('keeps the word of each task once, the last WORDS_RECENT', () => {
    const { s } = word();
    expect(s.fold.state.learner.words).toEqual(['かきた']);
    let n = 100;
    for (let i = 0; i < WORDS_RECENT + 5; i++) {
      const at = 200_000 + i * 5000;
      s.fold.apply(answer(KA, { task: 'word', w: `か${String(i)}`, at, n: (n += 1) }));
      s.fold.apply(answer(KI, { task: 'word', w: `か${String(i)}`, at, n: (n += 1) }));
    }
    const { words } = s.fold.state.learner;
    expect(words).toHaveLength(WORDS_RECENT);
    expect(words[0]).toBe('か5');
    expect(words.at(-1)).toBe(`か${String(WORDS_RECENT + 4)}`);
  });

  it('copies the recent words in a snapshot and a clone', () => {
    const { s } = word();
    const snap = s.fold.snapshot();
    s.fold.apply(answer(KA, { task: 'word', w: 'かか', at: 900_000, n: 99 }));
    expect(snap.state.learner.words).toEqual(['かきた']);
    expect(s.fold.clone().state.learner.words).toEqual(['かきた', 'かか']);
  });
});

describe('verdicts in the fold (P9 plan, D7)', () => {
  /** KA learned by five correct recalls. */
  function learned(options: FoldOptions = { stats: true }) {
    const s = session(0, options);
    s.intro(KA);
    for (let i = 0; i < 5; i++) s.answer(KA, {}, LATE);
    expect(s.item(KA)?.phase).toBe('learned');
    return s;
  }
  const slip = { ok: false, misses: 1, ms: 1000 } as const;

  it('keeps a learned kana learned on a slip, as a right review', () => {
    const s = learned();
    s.answer(KA, slip);
    expect(s.item(KA)?.phase).toBe('learned');
    expect(s.fold.state.learner.outcomes.review).toEqual([true]);
    expect(s.fold.state.learner.observed).toBeGreaterThan(0.9);
    expect(s.fold.stats?.kana.get(KA)?.recall.at(-1)).toEqual({ ms: 1000, ok: true });
  });

  it('adds a slip to the streak of a learning kana', () => {
    const s = session();
    s.intro(KA);
    s.answer(KA, {}, LATE);
    s.answer(KA, slip, LATE);
    expect(s.item(KA)?.streak).toBe(2);
    s.answer(KA, { ...slip, misses: 2 });
    expect(s.item(KA)?.streak).toBe(0);
  });

  it('keeps a learned kana learned on a slip slower than its pace (ADR 127)', () => {
    const s = learned({ stats: false, line: () => 500 });
    s.answer(KA, slip);
    expect(s.item(KA)?.phase).toBe('learned');
    expect(s.fold.state.learner.outcomes.review).toEqual([true]);
  });

  it('moves no outcome of a review for a word kana that is learned, right or wrong (ADR 127)', () => {
    const s = learned();
    const { observed } = s.fold.state.learner;
    s.answer(KA, { task: 'word', w: 'かき' });
    s.answer(KA, { task: 'word', w: 'かき', ok: false, wrong: SA });
    expect(s.fold.state.learner.outcomes.review).toEqual([]);
    expect(s.fold.state.learner.observed).toBe(observed);
    // A learning kana of a word is an answer on a learning kana, as before.
    const { learning } = s.fold.snapshot().state.learner.outcomes;
    s.answer(KA, { task: 'word', w: 'かき' });
    expect(s.fold.state.learner.outcomes.learning).toEqual([...learning, true]);
  });

  it('counts a word kana in the phase and the streak, but not in the recall statistics', () => {
    const s = learned();
    s.answer(KA, { task: 'word', w: 'かき', ok: false, wrong: SA });
    expect(s.item(KA)?.phase).toBe('learning');
    s.answer(KA, { task: 'word', w: 'かき' }, LATE);
    expect(s.item(KA)?.streak).toBe(1);
    expect(s.fold.stats?.kana.get(KA)?.recall).toHaveLength(5);
  });

  it('moves no outcome for another task on a learned kana, nor for script on a learning one', () => {
    const s = learned();
    const before = s.fold.snapshot().state.learner.outcomes;
    s.answer(KA, { task: 'recognition' });
    s.answer(KA, { task: 'contrast', ok: false, alt: KI });
    expect(s.fold.state.learner.outcomes).toEqual(before);
    const t = session();
    t.intro(KI);
    t.answer(KI, { task: 'script', ok: false });
    expect(t.fold.state.learner.outcomes.learning).toEqual([]);
    t.answer(KI, { task: 'recognition', ok: false, wrong: KA });
    expect(t.fold.state.learner.outcomes.learning).toEqual([false]);
  });
});

describe('apply', () => {
  it('returns duplicate and out-of-order and changes nothing', () => {
    const fold = createFold({ stats: false });
    expect(fold.apply(intro(KA, { at: 10, n: 2 }))).toBe('applied');
    const before = fold.snapshot();
    expect(fold.apply(intro(KA, { at: 10, n: 2 }))).toBe('duplicate');
    expect(fold.apply(answer(KA, { at: 5, n: 1 }))).toBe('out-of-order');
    expect(fold.apply(answer(KA, { at: 10, dev: 'a', n: 3 }))).toBe('out-of-order');
    expect(fold.snapshot()).toEqual(before);
    expect(fold.last).toEqual({ at: 10, dev: 'd1', n: 2 });
    expect(fold.apply(answer(KA, { at: 10, dev: 'z', n: 1 }))).toBe('applied');
  });

  it('knows a repeated n of any number, as a set would, in a clone too', () => {
    // Whole numbers from 0 up are kept as bits; any other number (and a large one) in a set.
    const odd = [0, -0, 8192, 2 ** 22, 2 ** 40, 1.5, -3, Number.NaN];
    const fold = createFold({ stats: false });
    let at = 0;
    const applied = odd.map((n) => fold.apply(end({ at: (at += 1), n })));
    expect(applied).toEqual(['applied', 'duplicate', ...odd.slice(2).map(() => 'applied')]);
    const clone = fold.clone();
    for (const f of [fold, clone]) {
      for (const n of odd) expect(f.apply(end({ at: (at += 1), n })), `n ${n}`).toBe('duplicate');
      expect(f.apply(end({ at: (at += 1), n: 1 }))).toBe('applied');
    }
  });
});

describe('foldLog, snapshot, clone', () => {
  const log: LogEvent[] = [
    start(0, { at: 1, n: 1 }),
    intro(KA, { at: 2, n: 2 }),
    answer(KA, { at: 3, n: 3 }),
    answer(KA, { at: 4, n: 4, ok: false, wrong: KI }),
    end({ at: 5, n: 5 }),
  ];

  it('equals applying the sorted events one by one, in any order, with repeats', () => {
    const one = createFold({ stats: false });
    for (const e of log) one.apply(e);
    const shuffled = [log[3], log[0], log[4], log[3], log[1], log[2], log[0]].flatMap((e) =>
      e === undefined ? [] : [e],
    );
    const all = foldLog(shuffled, { stats: false });
    expect(all.snapshot()).toEqual(one.snapshot());
    expect(all.last).toEqual(one.last);
  });

  it('gives a snapshot that a later apply does not change', () => {
    const fold = foldLog(log, { stats: false });
    const snap = fold.snapshot();
    const frozen = structuredClone({
      items: [...snap.state.items],
      learner: snap.state.learner,
      confusions: [...snap.state.confusions].map(([k, v]) => [k, [...v]]),
    });
    fold.apply(answer(KA, { at: 100, n: 6, ok: false, wrong: SA }));
    fold.apply(intro(TA, { at: 101, n: 7 }));
    expect({
      items: [...snap.state.items],
      learner: snap.state.learner,
      confusions: [...snap.state.confusions].map(([k, v]) => [k, [...v]]),
    }).toEqual(frozen);
  });

  it('gives a clone that is independent of the original', () => {
    const fold = foldLog(log, { stats: false });
    const copy: Fold = fold.clone();
    const before = fold.snapshot();
    expect(copy.snapshot().state.items).toEqual(before.state.items);
    copy.apply(answer(KA, { at: 100, n: 6, ok: false, wrong: SA }));
    copy.apply(start(60, { at: 101, n: 7 }));
    expect(fold.snapshot()).toEqual(before);
    expect(fold.apply(answer(KA, { at: 100, n: 6 }))).toBe('applied');
    expect(copy.apply(answer(KA, { at: 100, n: 6 }))).toBe('duplicate');
  });

  it('gives a clone the line of its original, or the one it is given', () => {
    const fold = foldLog(log, { stats: false, line: () => 0 });
    const hard = fold.clone();
    hard.apply(answer(KA, { at: 100, n: 6, ms: 1 }));
    const good = fold.clone({ line: () => Number.POSITIVE_INFINITY });
    good.apply(answer(KA, { at: 100, n: 6, ms: 1 }));
    const hardMemory = hard.state.items.get(KA)?.memory;
    const goodMemory = good.state.items.get(KA)?.memory;
    expect(goodMemory?.difficulty).toBeLessThan(hardMemory?.difficulty ?? 0);
  });
});

describe('pace (ADR 115)', () => {
  /** A fold with KA learning, and a correct recall of `ms` on `dev` that returns KA's grade. */
  function grader() {
    const s = session();
    s.intro(KA);
    return {
      s,
      recall(ms: number, over: Partial<Parameters<typeof answer>[1]> = {}): 2 | 3 {
        const before = s.item(KA)?.memory.difficulty ?? 0;
        s.answer(KA, { ms, ...over });
        const after = s.item(KA)?.memory.difficulty ?? 0;
        // A good grade lowers the difficulty toward its target; a hard one raises it.
        return after > before ? 2 : 3;
      },
    };
  }

  it('grades every correct answer good until a pace has PACE_MIN answers', () => {
    const g = grader();
    for (let i = 0; i < PACE_MIN; i++) expect(g.recall(9000)).toBe(3);
    expect(g.s.fold.state.learner.pace.get('recall:d1')?.count).toBe(PACE_MIN);
    expect(g.s.fold.state.learner.pace.get('recall')?.count).toBe(PACE_MIN);
  });

  it('grades a correct recall slower than the device pace hard', () => {
    const g = grader();
    for (let i = 0; i < PACE_MIN; i++) g.recall(1000);
    expect(g.recall(1000)).toBe(3);
    expect(g.recall(3000)).toBe(2);
    expect(g.recall(3000, { hint: true })).toBe(2);
  });

  it('gives a new device the pace of every device until it has its own', () => {
    const g = grader();
    for (let i = 0; i < PACE_MIN; i++) g.recall(1000);
    expect(g.recall(3000, { dev: 'd2' })).toBe(2);
    for (let i = 0; i < PACE_MIN; i++) g.recall(3000, { dev: 'd2' });
    // d2's own pace is about 3000 ms now; d1 keeps its own.
    expect(g.recall(2900, { dev: 'd2' })).toBe(3);
    expect(g.recall(2900)).toBe(2);
  });

  it('times a kana of a word against the pace word, apart from recall (P9 plan, D10)', () => {
    const g = grader();
    for (let i = 0; i < PACE_MIN; i++) g.recall(1000);
    // A word's kana with no pace of its own yet: every correct one is good.
    for (let i = 0; i < PACE_MIN; i++) expect(g.recall(3000, { task: 'word', w: 'かか' })).toBe(3);
    const { pace } = g.s.fold.state.learner;
    expect(pace.get('word:d1')?.count).toBe(PACE_MIN);
    expect(pace.get('word')?.count).toBe(PACE_MIN);
    expect(pace.get('recall:d1')?.count).toBe(PACE_MIN);
    expect(g.recall(2900, { task: 'word', w: 'かか' })).toBe(3);
    expect(g.recall(2900)).toBe(2);
  });

  it('never times a rule', () => {
    const s = session();
    s.add((id) => answer('rule:choon', { task: 'word', w: 'カー', ...id }));
    expect(s.fold.state.learner.pace.size).toBe(0);
  });

  it('moves only on correct timed answers without a hint, per task', () => {
    const g = grader();
    g.recall(1000);
    g.recall(9000, { ok: false });
    g.recall(9000, { hint: true });
    g.s.answer(KA, { task: 'recognition', ms: 9000 });
    g.s.answer(KA, { task: 'listening', ms: 9000 });
    g.s.answer(KA, { task: 'pair', ms: 9000, w: 'かき' });
    const { pace } = g.s.fold.state.learner;
    expect(pace.get('recall:d1')).toEqual({ level: Math.log(1000), count: 1 });
    expect([...pace.keys()].sort()).toEqual(['recall', 'recall:d1']);
  });

  it('takes an answer of 0 ms as not timed: the builds logged before P16 (P16 plan, D5)', () => {
    const g = grader();
    expect(g.recall(0, { task: 'build' })).toBe(3);
    g.recall(0);
    g.recall(1500, { task: 'build' });
    const { pace } = g.s.fold.state.learner;
    expect(pace.has('recall:d1')).toBe(false);
    expect(pace.get('build:d1')).toEqual({ level: Math.log(1500), count: 1 });
  });

  it('follows a streaming 90th percentile: about one correct recall in ten is hard', () => {
    const s = session();
    s.intro(KA);
    let hard = 0;
    let state = 7;
    for (let i = 0; i < 2000; i++) {
      // A deterministic spread of times around 1200 ms.
      state = (state * 48271) % 2147483647;
      const ms = Math.round(1200 * Math.exp(0.3 * ((state / 2147483647) * 2 - 1) * 1.7));
      const before = s.item(KA)?.memory.difficulty ?? 0;
      s.answer(KA, { ms });
      if (i >= 200 && (s.item(KA)?.memory.difficulty ?? 0) > before) hard += 1;
    }
    expect(hard / 1800).toBeGreaterThan(0.07);
    expect(hard / 1800).toBeLessThan(0.13);
  });
});
