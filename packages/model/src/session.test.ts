import type { LearnKanaKey, LogEvent, Rng, RuleKey } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import { DAY_MS, ROUND_MAX, RULE_WORDS, SESSION_TASKS, WORD_EVERY, WORDS_START } from './constants';
import { createFold } from './fold';
import type { ItemState, ModelState, RuleState } from './fold';
import { ITEMS, trackItems } from './items';
import { nextTask } from './planner';
import { seededRng } from './rng';
import { createSessionPlan, PLAN_FEATURES } from './session';
import type { PlanFeature, SessionPlan, SessionTask } from './session';
import { answer, intro } from './testing';
import { verdictOf } from './verdict';
import { wordEntry } from './words';
import type { WordEntry } from './words';

const NOW = 100 * DAY_MS;

const learning = (over: Partial<ItemState> = {}): ItemState => ({
  phase: 'learning',
  memory: { difficulty: 5, stability: 0.1 },
  lastAt: NOW - DAY_MS,
  lastDay: 99,
  streak: 0,
  lastTask: 0,
  ...over,
});

/** Learned and far from due: the planner never asks for it. */
const learned = (): ItemState => ({
  phase: 'learned',
  memory: { difficulty: 5, stability: 1000 },
  lastAt: NOW,
  lastDay: 100,
  streak: 0,
  lastTask: 0,
});

const hira = (kana: string): LearnKanaKey => `hiragana:${kana}`;

type StateSpec = {
  readonly learning?: readonly string[];
  readonly learned?: readonly string[];
  readonly rules?: Readonly<Partial<Record<RuleKey, RuleState>>>;
  readonly recent?: readonly string[];
};

/** A state with hiragana kana learning (the planner asks for them) or learned and not due. */
function stateOf(spec: StateSpec): ModelState {
  const base = createFold({ stats: false }).state;
  const items = new Map<LearnKanaKey, ItemState>();
  (spec.learning ?? []).forEach((kana, i) => items.set(hira(kana), learning({ lastTask: i })));
  for (const kana of spec.learned ?? []) items.set(hira(kana), learned());
  const rules = new Map<RuleKey, RuleState>();
  for (const key of ['rule:sokuon', 'rule:choon'] as const) {
    const rule = spec.rules?.[key];
    if (rule !== undefined) rules.set(key, rule);
  }
  return { ...base, items, rules, learner: { ...base.learner, words: spec.recent ?? [] } };
}

function entry(text: string): WordEntry {
  const word = wordEntry(text);
  if (word === null) throw new Error(`not a word: ${text}`);
  return word;
}

/** Every word of two kana of `kana`: n² words. */
function pairsOf(kana: readonly string[]): WordEntry[] {
  return kana.flatMap((a) => kana.map((b) => entry(a + b)));
}

const VOWELS = ['あ', 'い', 'う', 'え', 'お'];
const K_ROW = ['か', 'き', 'く', 'け', 'こ'];
/** 25 words of the vowels: words open once the vowels are introduced. */
const VOWEL_WORDS = pairsOf(VOWELS);

/** An rng that keeps its draws, so a test can give the planner the draws of one call. */
function recording(seed: number): Rng & { draws: number[] } {
  const rng = seededRng(seed);
  const draws: number[] = [];
  return {
    draws,
    next() {
      const value = rng.next();
      draws.push(value);
      return value;
    },
  };
}

/** The tasks of `plan` on a fixed input until it ends, with `onTask` after each. */
function run(
  plan: SessionPlan,
  input: ModelState | ((given: number) => ModelState),
  onTask: (task: SessionTask, i: number) => void = () => undefined,
): SessionTask[] {
  const tasks: SessionTask[] = [];
  for (let i = 0; i < 500; i += 1) {
    const state = typeof input === 'function' ? input(i) : input;
    const task = plan.next({ state, stats: null }, NOW + i * 4000);
    if (task === null) return tasks;
    tasks.push(task);
    onTask(task, i);
  }
  throw new Error('the session did not end');
}

const kindsOf = (tasks: readonly SessionTask[]): string[] => tasks.map((task) => task.kind);

function plan(
  words: readonly WordEntry[],
  over: { features?: readonly PlanFeature[]; tasks?: number; seed?: number } = {},
): SessionPlan {
  return createSessionPlan({
    track: 'hiragana',
    words,
    rng: seededRng(over.seed ?? 1),
    ...(over.features === undefined ? {} : { features: new Set(over.features) }),
    ...(over.tasks === undefined ? {} : { tasks: over.tasks }),
  });
}

const PLANNER_KINDS = new Set(['introduction', 'recall', 'recognition']);

describe('the features', () => {
  it('lists every kind of D12', () => {
    expect(PLAN_FEATURES).toEqual([
      'word',
      'closing',
      'rule',
      'round',
      'contrast',
      'transfer',
      'build',
      'script',
      'mismatch',
      'fluency',
    ]);
  });
});

describe('words', () => {
  const vowels = stateOf({ learning: VOWELS });

  it('open at WORDS_START readable words of the selected track', () => {
    expect(VOWEL_WORDS).toHaveLength(WORDS_START);
    const tasks = run(plan(VOWEL_WORDS), vowels);
    expect(tasks.some((task) => task.kind === 'word')).toBe(true);
    const fewer = run(plan(VOWEL_WORDS.slice(1)), vowels);
    expect(fewer.some((task) => task.kind === 'word')).toBe(false);
  });

  it('never come from the other track, which does not count toward the start', () => {
    const katakana = pairsOf(['ア', 'イ', 'ウ', 'エ', 'オ']);
    const state: ModelState = {
      ...vowels,
      items: new Map([
        ...vowels.items,
        ...['ア', 'イ', 'ウ', 'エ', 'オ'].map((k): [LearnKanaKey, ItemState] => [
          `katakana:${k}`,
          learned(),
        ]),
      ]),
    };
    const mixed = [...VOWEL_WORDS.slice(1), ...katakana];
    expect(run(plan(mixed), state).some((task) => task.kind === 'word')).toBe(false);
    const open = run(plan([...VOWEL_WORDS, ...katakana]), state);
    const words = open.flatMap((task) => (task.kind === 'word' ? [task.word] : []));
    expect(words.length).toBeGreaterThan(0);
    expect(words.every((word) => word.track === 'hiragana')).toBe(true);
  });

  it('come after every WORD_EVERY planner tasks', () => {
    const tasks = run(plan(VOWEL_WORDS, { features: ['word'] }), vowels);
    const planner = Array.from({ length: WORD_EVERY }, () => 'p');
    const shape = kindsOf(tasks).map((kind) => (PLANNER_KINDS.has(kind) ? 'p' : kind));
    expect(shape).toEqual([
      ...planner,
      'word',
      ...planner,
      'word',
      ...planner,
      'word',
      ...planner,
      'word',
      ...planner,
      'word',
    ]);
    expect(tasks).toHaveLength(SESSION_TASKS);
  });

  it('wait in their slot while no word is readable, and the next call tries again', () => {
    const recent = stateOf({ learning: VOWELS, recent: VOWEL_WORDS.map((w) => w.text) });
    const p = plan(VOWEL_WORDS);
    const tasks = run(p, (i) => (i < 7 ? recent : vowels));
    const shape = kindsOf(tasks).map((kind) => (PLANNER_KINDS.has(kind) ? 'p' : kind));
    // Seven planner tasks while every word is recent, then the waiting slot gives its word.
    expect(shape.slice(0, 8)).toEqual(['p', 'p', 'p', 'p', 'p', 'p', 'p', 'word']);
    expect(shape.slice(8, 14)).toEqual(['p', 'p', 'p', 'p', 'p', 'word']);
  });

  it('give no word of learner.words and none twice in a session', () => {
    const recent = VOWEL_WORDS.slice(0, 10).map((w) => w.text);
    const state = stateOf({ learning: VOWELS, recent });
    for (let seed = 1; seed <= 20; seed += 1) {
      const texts = run(plan(VOWEL_WORDS, { tasks: 200, seed }), state).flatMap((task) =>
        task.kind === 'word' ? [task.word.text] : [],
      );
      expect(new Set(texts).size).toBe(texts.length);
      expect(texts.some((text) => recent.includes(text))).toBe(false);
      // The 15 fresh words, then the slots wait.
      expect(texts).toHaveLength(15);
    }
  });
});

describe('the closing word', () => {
  it('is the last task of a full session, made of the kana of its tasks', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const p = plan(VOWEL_WORDS, { seed });
      let seenBefore: readonly LearnKanaKey[] = [];
      const tasks = run(p, stateOf({ learning: VOWELS }), () => {
        if (p.count < SESSION_TASKS) seenBefore = [...p.seen];
      });
      expect(tasks).toHaveLength(SESSION_TASKS);
      const last = tasks.at(-1);
      expect(last?.kind === 'word' && last.closing).toBe(true);
      if (last?.kind === 'word') {
        expect(last.word.keys.every((key) => seenBefore.includes(key))).toBe(true);
      }
      expect(tasks.filter((task) => task.kind === 'word' && task.closing)).toHaveLength(1);
    }
  });

  it('comes when the planner ends early, at any count', () => {
    const p = plan(VOWEL_WORDS, { features: ['closing', 'word'] });
    // Three tasks on the vowels, then nothing is left for the planner.
    const done = stateOf({ learned: trackItems('hiragana').map((item) => item.kana) });
    const tasks = run(p, (i) => (i < 3 ? stateOf({ learning: VOWELS }) : done));
    expect(tasks).toHaveLength(4);
    const last = tasks.at(-1);
    expect(last?.kind === 'word' && last.closing).toBe(true);
    expect(p.count).toBe(4);
  });

  it('is not given when no word is made of the session kana', () => {
    // Words of the k row, learned: readable, but no task of this session met a kana of them.
    const state = stateOf({ learning: VOWELS, learned: K_ROW });
    const tasks = run(plan(pairsOf(K_ROW), { tasks: WORD_EVERY }), state);
    expect(tasks).toHaveLength(WORD_EVERY);
    expect(tasks.every((task) => PLANNER_KINDS.has(task.kind))).toBe(true);
  });

  it('is not given with `closing` off', () => {
    const tasks = run(plan(VOWEL_WORDS, { features: ['word'] }), stateOf({ learning: VOWELS }));
    expect(tasks.some((task) => task.kind === 'word' && task.closing)).toBe(false);
  });
});

describe('the round', () => {
  const state = stateOf({ learning: VOWELS });
  const A = hira('あ');
  const I = hira('い');
  const U = hira('う');
  const E = hira('え');
  const O = hira('お');
  const KA = hira('か');

  it('brings back the first ROUND_MAX kana answered wrong, in the order of their first error', () => {
    const p = plan([], { tasks: 6 });
    const wrong: Record<number, readonly LearnKanaKey[]> = {
      0: [U],
      1: [I, U],
      2: [A],
      4: [KA, E],
      5: [O],
    };
    expect(p.roundKana).toBeNull();
    expect(p.roundSize).toBeNull();
    const tasks = run(p, state, (_, i) => {
      p.record(wrong[i] ?? []);
    });
    const round = tasks.slice(6);
    expect(round).toEqual(
      [U, I, A, KA, E].map((key) => ({ kind: 'recall', key, review: false, round: true })),
    );
    expect(ROUND_MAX).toBe(5);
    expect(p.roundKana).toEqual([U, I, A, KA, E]);
    expect(p.roundSize).toBe(5);
    expect(p.roundCount).toBe(5);
    expect(p.count).toBe(6);
  });

  it('ignores `record` once it has started', () => {
    const p = plan([], { tasks: 2 });
    run(p, state, (task, i) => {
      if (i === 0) p.record([A]);
      if (task.kind === 'recall' && task.round) p.record([I, U]);
    });
    expect(p.roundKana).toEqual([A]);
    expect(p.roundCount).toBe(1);
    expect(p.next({ state, stats: null }, NOW)).toBeNull();
  });

  it('is empty when nothing was wrong', () => {
    const p = plan([], { tasks: 3 });
    expect(run(p, state)).toHaveLength(3);
    expect(p.roundSize).toBe(0);
    expect(p.roundKana).toEqual([]);
  });

  it('is not given with `round` off', () => {
    const p = plan([], { tasks: 3, features: [] });
    expect(
      run(p, state, () => {
        p.record([A]);
      }),
    ).toHaveLength(3);
    expect(p.roundSize).toBeNull();
    expect(p.roundKana).toBeNull();
    expect(p.next({ state, stats: null }, NOW)).toBeNull();
  });

  it('makes its kana the previous one of the planner', () => {
    // A round task leaves `previous` as its kana: the session after it would not repeat it.
    const p = plan([], { tasks: 1 });
    const tasks = run(p, state, () => {
      p.record([A]);
    });
    expect(tasks.at(-1)).toMatchObject({ kind: 'recall', key: A, round: true });
  });
});

describe('seen', () => {
  it('holds the kana of every kind of task, each once, in the order first met', () => {
    const p = plan(VOWEL_WORDS, { seed: 3 });
    const tasks = run(p, stateOf({ learning: VOWELS }), (task) => {
      if (task.kind === 'recall' && !task.round) p.record([hira('か')]);
    });
    const expected: LearnKanaKey[] = [];
    for (const task of tasks) {
      const keys =
        task.kind === 'word'
          ? task.word.keys
          : task.kind === 'rule'
            ? task.example.keys
            : 'key' in task
              ? [task.key]
              : [];
      for (const key of keys) if (!expected.includes(key)) expected.push(key);
    }
    expect(p.seen).toEqual(expected);
    expect(p.seen).toContain(hira('か'));
  });
});

describe('the rules', () => {
  const SOKUON = ['あっい', 'いっう', 'うっえ'].map(entry);
  const CHOON = ['あーい', 'いーう'].map(entry);
  const all = [...VOWEL_WORDS, ...SOKUON, ...CHOON];
  const rulesOf = (tasks: readonly SessionTask[]): SessionTask[] =>
    tasks.filter((task) => task.kind === 'rule');

  it('is due at the first word slot when not introduced and a word needs it; っ first', () => {
    const tasks = run(plan(all), stateOf({ learning: VOWELS }));
    const rules = rulesOf(tasks);
    expect(rules).toHaveLength(1);
    const [rule] = rules;
    expect(tasks.indexOf(rule ?? tasks[0] ?? { kind: 'build', key: 'hiragana:あ' })).toBe(
      WORD_EVERY,
    );
    expect(rule).toMatchObject({ kind: 'rule', key: 'rule:sokuon', again: false });
    if (rule?.kind === 'rule') expect(rule.example.rules).toContain('rule:sokuon');
  });

  it('is not due when no word needing it would be readable', () => {
    const k = ['かっき', 'きーく'].map(entry);
    expect(rulesOf(run(plan([...VOWEL_WORDS, ...k]), stateOf({ learning: VOWELS })))).toEqual([]);
  });

  it('asks for the other rules of the example introduced', () => {
    const both = entry('あっいー');
    const state = stateOf({ learning: VOWELS });
    expect(rulesOf(run(plan([...VOWEL_WORDS, both]), state))).toEqual([]);
    const withChoon = stateOf({ learning: VOWELS, rules: { 'rule:choon': { errors: 0 } } });
    expect(rulesOf(run(plan([...VOWEL_WORDS, both]), withChoon))).toMatchObject([
      { key: 'rule:sokuon', example: both },
    ]);
  });

  it('is shown again after RULE_ERRORS errors in a row', () => {
    const at = (errors: number): ModelState =>
      stateOf({
        learning: VOWELS,
        rules: { 'rule:sokuon': { errors }, 'rule:choon': { errors: 0 } },
      });
    expect(rulesOf(run(plan(all), at(1)))).toEqual([]);
    expect(rulesOf(run(plan(all), at(2)))).toMatchObject([{ key: 'rule:sokuon', again: true }]);
  });

  it('takes ー when っ is not due', () => {
    const state = stateOf({ learning: VOWELS, rules: { 'rule:sokuon': { errors: 0 } } });
    expect(rulesOf(run(plan(all), state))).toMatchObject([{ key: 'rule:choon', again: false }]);
  });

  it('is never given with `rule` off', () => {
    const tasks = run(plan(all, { features: ['word'] }), stateOf({ learning: VOWELS }));
    expect(rulesOf(tasks)).toEqual([]);
  });

  it('draws the next RULE_WORDS words from the words that need it', () => {
    const before = stateOf({ learning: VOWELS });
    const after = stateOf({ learning: VOWELS, rules: { 'rule:sokuon': { errors: 0 } } });
    for (let seed = 1; seed <= 10; seed += 1) {
      const p = plan([...VOWEL_WORDS, ...SOKUON], { seed, features: ['word', 'rule'] });
      let introduced = false;
      const tasks = run(
        p,
        () => (introduced ? after : before),
        (task) => {
          if (task.kind === 'rule') introduced = true;
        },
      );
      const words = tasks.flatMap((task) => (task.kind === 'word' ? [task.word] : []));
      expect(RULE_WORDS).toBe(2);
      expect(words.slice(0, RULE_WORDS).every((w) => w.rules.includes('rule:sokuon'))).toBe(true);
    }
  });
});

describe('the planner', () => {
  it('gives its own kind for every planner task while the mix is to come', () => {
    const tasks = run(plan(VOWEL_WORDS), stateOf({ learning: VOWELS }));
    for (const task of tasks) {
      if (task.kind === 'word') continue;
      expect(PLANNER_KINDS.has(task.kind)).toBe(true);
      if (task.kind === 'introduction') expect(task.via).toBe('plain');
    }
  });

  it('introduces new kana as plain introductions', () => {
    const tasks = run(plan([], { tasks: 3 }), stateOf({}));
    expect(tasks[0]).toEqual({ kind: 'introduction', key: 'hiragana:あ', via: 'plain' });
  });
});

/** Words of 2–4 basic hiragana, some with っ or ー: a learner's track as the property sees it. */
function propertyWords(): WordEntry[] {
  const rng = seededRng(7);
  const basic = trackItems('hiragana')
    .filter((item) => item.category === 'basic')
    .map((item) => item.kana);
  const pick = (): string => basic[Math.floor(rng.next() * basic.length)] ?? 'あ';
  const words = new Map<string, WordEntry>();
  while (words.size < 400) {
    const length = 2 + Math.floor(rng.next() * 3);
    let text = '';
    for (let i = 0; i < length; i += 1) {
      text += pick();
      const r = rng.next();
      if (i < length - 1 && r < 0.08) text += 'っ';
      else if (r > 0.95) text += 'ー';
    }
    const word = wordEntry(text);
    if (word !== null) words.set(text, word);
  }
  return [...words.values()];
}

describe('a property over 200 seeded sessions', () => {
  it('asks nextTask for every planner task, and every session ends', () => {
    const words = propertyWords();
    const fold = createFold({ stats: true });
    const answers = seededRng(11);
    let n = 0;
    let now = NOW;
    const apply = (event: LogEvent): void => {
      expect(fold.apply(event)).toBe('applied');
    };
    let wordTasks = 0;
    let ruleTasks = 0;
    let rounds = 0;
    for (let session = 0; session < 200; session += 1) {
      const rng = recording(session + 1);
      const p = createSessionPlan({ track: 'hiragana', words, rng });
      let previous: LearnKanaKey | null = null;
      let calls = 0;
      for (;;) {
        calls += 1;
        expect(calls).toBeLessThan(SESSION_TASKS + ROUND_MAX + 2);
        now += 4000;
        rng.draws.length = 0;
        const state = fold.state;
        const before = previous;
        const task = p.next({ state, stats: fold.stats }, now);
        if (task === null) break;
        if (task.kind === 'introduction' || task.kind === 'recognition') {
          // The planner's draws of this call, given again to `nextTask` on the same state.
          const replay = [...rng.draws];
          const planned = nextTask(state, {
            now,
            track: 'hiragana',
            previous: before,
            rng: { next: () => replay.shift() ?? 0 },
          });
          expect(planned?.key).toBe(task.key);
          previous = task.key;
        }
        if (task.kind === 'recall') {
          if (!task.round) {
            const replay = [...rng.draws];
            const planned = nextTask(state, {
              now,
              track: 'hiragana',
              previous: before,
              rng: { next: () => replay.shift() ?? 0 },
            });
            expect(planned?.key).toBe(task.key);
          } else rounds += 1;
          previous = task.key;
        }
        // The learner answers: right 85% of the time.
        const at = now;
        const wrong: LearnKanaKey[] = [];
        const answerKana = (
          k: LearnKanaKey,
          kind: 'recall' | 'recognition' | 'word',
          w: string | null,
        ): void => {
          const ok = answers.next() < 0.85;
          n += 1;
          const event = answer(k, {
            at,
            n,
            task: kind,
            ok,
            ms: 1200,
            wrong: ok ? null : 'hiragana:ぬ',
            misses: ok || kind === 'recognition' ? 0 : 1,
            w,
          });
          if (verdictOf(fold.state, event) === 'wrong') wrong.push(k);
          apply(event);
        };
        switch (task.kind) {
          case 'introduction':
            n += 1;
            apply(intro(task.key, { at, n }));
            break;
          case 'recall':
          case 'recognition':
            answerKana(task.key, task.kind, null);
            break;
          case 'word':
            wordTasks += 1;
            for (const rule of task.word.rules) {
              n += 1;
              apply(answer(rule, { at, n, task: 'word', ok: true, ms: 0, w: task.word.text }));
            }
            for (const key of task.word.keys) answerKana(key, 'word', task.word.text);
            break;
          case 'rule':
            ruleTasks += 1;
            n += 1;
            apply(intro(task.key, { at, n }));
            break;
          case 'contrast':
          case 'transfer':
          case 'build':
          case 'script':
          case 'mismatch':
          case 'fluency':
            throw new Error(`a kind of PR 14: ${task.kind}`);
        }
        p.record(wrong);
      }
      expect(p.count).toBeLessThanOrEqual(SESSION_TASKS);
      now += DAY_MS;
    }
    // The sessions met every kind of PR 12.
    expect(wordTasks).toBeGreaterThan(100);
    expect(ruleTasks).toBeGreaterThan(0);
    expect(rounds).toBeGreaterThan(0);
    expect(ITEMS.size).toBeGreaterThan(0);
  });
});
