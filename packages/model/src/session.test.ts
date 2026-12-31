import { heardAs, similarKana } from '@nekotype/engine';
import type { LearnKanaKey, LogEvent, Rng, RuleKey, TaskKind } from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import {
  CHOICE_OPTIONS,
  CONTRAST_OPTIONS,
  DAY_MS,
  FLUENCY_AT,
  FLUENCY_MAX,
  FLUENCY_MIN,
  LISTENING_SHARE,
  MISMATCH_MAX_KANA,
  ROUND_MAX,
  RULE_WORDS,
  SESSION_TASKS,
  WORD_EVERY,
  WORDS_START,
} from './constants';
import { createFold } from './fold';
import type { ItemState, ModelState, RuleState } from './fold';
import { ITEMS, trackItems } from './items';
import { nextTask } from './planner';
import { seededRng } from './rng';
import { createSessionPlan, PLAN_FEATURES } from './session';
import type { LogStats, RecallStat } from './stats';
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
  stepAt: over.lastAt ?? NOW - DAY_MS,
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
  stepAt: NOW,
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
  over: {
    features?: readonly PlanFeature[];
    tasks?: number;
    seed?: number;
    held?: readonly string[];
  } = {},
): SessionPlan {
  return createSessionPlan({
    track: 'hiragana',
    words,
    rng: seededRng(over.seed ?? 1),
    ...(over.features === undefined ? {} : { features: new Set(over.features) }),
    ...(over.tasks === undefined ? {} : { tasks: over.tasks }),
    ...(over.held === undefined ? {} : { held: new Set(over.held) }),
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
      'listening',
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

  it('take a learning kana only once its step has passed (ADR 127)', () => {
    // あ was answered at the start of the session and its step lasts longer than the session.
    const items = new Map(vowels.items);
    items.set(hira('あ'), learning({ lastAt: NOW, streak: 4 }));
    const waiting: ModelState = { ...vowels, items };
    const more = [...VOWEL_WORDS, ...pairsOf(['い', 'う', 'え', 'お', 'か'])];
    const withKa: ModelState = { ...waiting, items: new Map(items).set(hira('か'), learned()) };
    const words = run(plan(more, { features: ['word', 'closing'] }), withKa).flatMap((task) =>
      task.kind === 'word' ? [task.word] : [],
    );
    expect(words.length).toBeGreaterThan(0);
    expect(words.some((word) => word.keys.includes(hira('あ')))).toBe(false);
    // The words that wait do not count toward the start either: 16 of the 25 are readable.
    expect(run(plan(VOWEL_WORDS), waiting).some((task) => task.kind === 'word')).toBe(false);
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

describe('the held words (P13 plan, D9)', () => {
  const vowels = stateOf({ learning: VOWELS });
  const textOf = (task: SessionTask): readonly string[] => {
    if (task.kind === 'word' || task.kind === 'mismatch') return [task.word.text];
    return task.kind === 'rule' ? [task.example.text] : [];
  };

  it('are given in no place: the slot, the closing word, the example of a rule', () => {
    const words = [...VOWEL_WORDS, ...['あっい', 'いっう', 'あーい', 'いーう'].map(entry)];
    const held = words.filter((_, i) => i % 2 === 0).map((word) => word.text);
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const task of run(plan(words, { seed, held }), vowels)) {
        for (const text of textOf(task)) expect(held).not.toContain(text);
        kinds.add(task.kind === 'word' && task.closing ? 'closing' : task.kind);
      }
    }
    expect([...kinds]).toEqual(expect.arrayContaining(['word', 'closing', 'rule']));
  });

  it('leave a rule without another example for later', () => {
    const words = [...VOWEL_WORDS, entry('あっい')];
    const rules = (held: readonly string[]): number =>
      run(plan(words, { held }), vowels).filter((task) => task.kind === 'rule').length;
    expect(rules([])).toBe(1);
    expect(rules(['あっい'])).toBe(0);
  });

  it('count for WORDS_START, so the other words stay in the session', () => {
    // 25 readable words, 20 of them held: the 5 others are given, and then the slots wait.
    const held = VOWEL_WORDS.slice(0, 20).map((word) => word.text);
    const given = run(plan(VOWEL_WORDS, { held, tasks: 200 }), vowels).flatMap(textOf);
    expect(new Set(given)).toEqual(new Set(VOWEL_WORDS.slice(20).map((word) => word.text)));
    expect(given).toHaveLength(5);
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

/** A learned kana long past due: the planner gives it as a review. */
const due = (): ItemState => ({
  ...learned(),
  memory: { difficulty: 5, stability: 0.1 },
  lastAt: 0,
});

type MixSpec = {
  /** Keys by phase. */
  readonly learning?: readonly LearnKanaKey[];
  readonly learned?: readonly LearnKanaKey[];
  readonly due?: readonly LearnKanaKey[];
  /** `[asked, given, count]`. */
  readonly confusions?: readonly (readonly [LearnKanaKey, LearnKanaKey, number])[];
  readonly recent?: readonly string[];
};

function mixState(spec: MixSpec): ModelState {
  const base = stateOf({ recent: spec.recent ?? [] });
  const items = new Map<LearnKanaKey, ItemState>();
  for (const key of spec.learned ?? []) items.set(key, learned());
  for (const key of spec.due ?? []) items.set(key, due());
  for (const key of spec.learning ?? []) items.set(key, learning());
  const confusions = new Map<LearnKanaKey, Map<LearnKanaKey, number>>();
  for (const [asked, given, count] of spec.confusions ?? []) {
    const row = confusions.get(asked) ?? new Map<LearnKanaKey, number>();
    confusions.set(asked, row.set(given, count));
  }
  return { ...base, items, confusions };
}

const hiras = (...kana: string[]): LearnKanaKey[] => kana.map(hira);
const katas = (...kana: string[]): LearnKanaKey[] => kana.map((k): LearnKanaKey => `katakana:${k}`);
const BASIC = trackItems('hiragana')
  .filter((item) => item.category === 'basic')
  .map((item) => item.key);

/** The first task of a plan whose every draw is 0: a learning kana is then a recognition. */
function first(
  state: ModelState,
  over: {
    track?: 'hiragana' | 'katakana';
    features?: readonly PlanFeature[];
    words?: readonly WordEntry[];
    held?: ReadonlySet<string>;
  } = {},
): SessionTask | null {
  const p = createSessionPlan({
    track: over.track ?? 'hiragana',
    words: over.words ?? [],
    rng: { next: () => 0 },
    ...(over.held === undefined ? {} : { held: over.held }),
    ...(over.features === undefined ? {} : { features: new Set(over.features) }),
  });
  return p.next({ state, stats: null }, NOW);
}

const without = (...off: PlanFeature[]): PlanFeature[] =>
  PLAN_FEATURES.filter((feature) => !off.includes(feature));

describe('the mix of an introduction', () => {
  it('builds a kana with parts', () => {
    expect(first(mixState({ learned: BASIC }))).toEqual({
      kind: 'introduction',
      key: hira('が'),
      via: 'build',
    });
  });

  it('transfers a katakana whose hiragana is learned, once learned only', () => {
    const state = mixState({ learned: hiras('あ') });
    expect(first(state, { track: 'katakana' })).toEqual({
      kind: 'introduction',
      key: 'katakana:ア',
      via: 'transfer',
    });
    expect(first(mixState({ due: [], learned: [] }), { track: 'katakana' })).toMatchObject({
      via: 'plain',
    });
    const off = first(state, { track: 'katakana', features: without('transfer') });
    expect(off).toMatchObject({ via: 'plain' });
  });

  it('takes build before transfer, and the next row with build off', () => {
    // Every basic katakana learned: ガ has the part カ, and its hiragana が is learned.
    const basic = trackItems('katakana')
      .filter((item) => item.category === 'basic')
      .map((item) => item.key);
    const state = mixState({ learned: [...basic, ...BASIC, ...hiras('が')] });
    const track = 'katakana';
    expect(first(state, { track })).toMatchObject({ key: 'katakana:ガ', via: 'build' });
    expect(first(state, { track, features: without('build') })).toMatchObject({ via: 'transfer' });
    expect(first(state, { track, features: without('build', 'transfer') })).toMatchObject({
      via: 'plain',
    });
  });
});

describe('the contrast set', () => {
  /** The options of the contrast of `key`, its only learning kana, confused twice with `given`. */
  const options = (
    key: LearnKanaKey,
    others: readonly LearnKanaKey[],
    confusions: readonly (readonly [LearnKanaKey, number])[],
  ): readonly LearnKanaKey[] | null => {
    const task = first(
      mixState({
        learning: [key],
        learned: others,
        confusions: confusions.map(([given, count]) => [key, given, count]),
      }),
      { features: ['contrast'] },
    );
    return task?.kind === 'contrast' ? task.options : null;
  };

  it('is ordered by confusions, then the similar table, then the track', () => {
    // Similar to ね: ぬ, め, わ, れ in this order. か and あ are only confused with it.
    const others = hiras('ぬ', 'め', 'わ', 'れ', 'か', 'あ');
    expect(options(hira('ね'), others, [[hira('れ'), 2]])).toEqual(hiras('ね', 'れ', 'ぬ', 'め'));
    expect(
      options(hira('ね'), others, [
        [hira('か'), 2],
        [hira('あ'), 2],
      ]),
    ).toEqual(hiras('ね', 'あ', 'か', 'ぬ'));
    expect(CONTRAST_OPTIONS).toBe(4);
  });

  it('holds introduced kana of the track only', () => {
    expect(
      options(
        hira('ね'),
        [...hiras('れ'), ...katas('ネ')],
        [
          [hira('れ'), 2],
          [katas('ネ')[0] ?? hira('ぬ'), 5],
        ],
      ),
    ).toEqual(hiras('ね', 'れ'));
    // ぬ is not introduced: neither an option nor the cause of a contrast.
    expect(options(hira('ね'), hiras('れ'), [[hira('ぬ'), 3]])).toBeNull();
  });

  it.each([
    ['じ', 'ぢ'],
    ['ず', 'づ'],
    ['お', 'を'],
    ['ジ', 'ヂ'],
    ['ズ', 'ヅ'],
    ['オ', 'ヲ'],
  ])('leaves out %s and %s, which share a spelling', (a, b) => {
    const script = a.charCodeAt(0) < 0x30a0 ? 'hiragana' : 'katakana';
    const key: LearnKanaKey = `${script}:${a}`;
    const other: LearnKanaKey = `${script}:${b}`;
    expect(options(key, [other], [[other, 4]])).toBeNull();
  });

  it('needs WEAK_CONFUSIONS confusions with a kana of the set', () => {
    expect(options(hira('ね'), hiras('れ'), [[hira('れ'), 1]])).toBeNull();
    expect(options(hira('ね'), hiras('れ'), [[hira('れ'), 2]])).toEqual(hiras('ね', 'れ'));
  });

  it('names the first of the set as `alt`', () => {
    const state = mixState({
      learning: hiras('ね'),
      learned: hiras('ぬ', 'れ'),
      confusions: [[hira('ね'), hira('れ'), 2]],
    });
    expect(first(state)).toEqual({
      kind: 'contrast',
      key: hira('ね'),
      options: hiras('ね', 'れ', 'ぬ'),
      alt: hira('れ'),
    });
  });
});

describe('the mix of a recognition', () => {
  const GA = katas('ガ')[0] ?? hira('が');
  const NE = katas('ネ')[0] ?? hira('ね');
  // ガ has a part, a learned pair, a contrast and three katakana to choose from; both tracks have
  // a learned kana.
  const state = mixState({
    learning: [GA],
    learned: [...katas('カ', 'キ', 'ク'), ...hiras('が')],
    confusions: [[GA, katas('カ')[0] ?? NE, 2]],
  });
  const kind = (off: readonly PlanFeature[]): string | undefined =>
    first(state, { track: 'katakana', features: without(...off) })?.kind;

  it('takes the rows in their order, each with its feature on', () => {
    expect(kind([])).toBe('contrast');
    expect(kind(['contrast'])).toBe('script');
    expect(kind(['contrast', 'script'])).toBe('build');
    expect(kind(['contrast', 'script', 'build'])).toBe('transfer');
    expect(kind(['contrast', 'script', 'build', 'transfer'])).toBe('recognition');
  });

  it('transfers from the learned pair', () => {
    const task = first(state, { track: 'katakana', features: ['transfer'] });
    expect(task).toEqual({ kind: 'transfer', key: GA, from: hira('が') });
  });

  it('asks the script only with a learned kana of both tracks', () => {
    const one = mixState({ learning: hiras('あ'), learned: hiras('い', 'う', 'え') });
    expect(first(one)?.kind).toBe('recognition');
    const both = mixState({ learning: hiras('あ'), learned: [...hiras('い'), ...katas('ア')] });
    expect(first(both)).toEqual({ kind: 'script', key: hira('あ') });
  });

  it('asks the script once a session', () => {
    const both = mixState({
      learning: hiras('あ', 'い'),
      learned: [...hiras('う', 'え'), ...katas('ア')],
    });
    const p = createSessionPlan({
      track: 'hiragana',
      words: [],
      rng: { next: () => 0 },
      features: new Set<PlanFeature>(['script']),
      tasks: 12,
    });
    const kinds = kindsOf(run(p, both));
    expect(kinds.filter((k) => k === 'script')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'recognition').length).toBeGreaterThan(0);
  });
});

describe('the options of a choice', () => {
  const recall = (key: LearnKanaKey): SessionTask => ({
    kind: 'recall',
    key,
    review: false,
    round: false,
  });
  // Both tracks have a learned kana in some states: the script would come first.
  const noScript = without('script');

  it('recalls a kana while its track has fewer than three other introduced kana', () => {
    expect(CHOICE_OPTIONS).toBe(4);
    expect(first(mixState({ learning: hiras('あ') }))).toEqual(recall(hira('あ')));
    expect(first(mixState({ learning: hiras('あ'), learned: hiras('い', 'う') }))).toEqual(
      recall(hira('あ')),
    );
    expect(first(mixState({ learning: hiras('あ'), learned: hiras('い', 'う', 'え') }))).toEqual({
      kind: 'recognition',
      key: hira('あ'),
    });
  });

  it('does not count a kana that shares a spelling, nor one of the other track', () => {
    // を is "o" in relaxed mode, as お; the katakana are of the other track.
    const few = mixState({
      learning: hiras('お'),
      learned: [...hiras('を', 'い', 'う'), ...katas('ア', 'イ')],
    });
    expect(first(few, { features: noScript })).toEqual(recall(hira('お')));
    const enough = mixState({ learning: hiras('お'), learned: hiras('を', 'い', 'う', 'え') });
    expect(first(enough)).toEqual({ kind: 'recognition', key: hira('お') });
  });

  it('holds a transfer as a recognition, until three katakana are introduced', () => {
    const A = katas('ア')[0] ?? hira('あ');
    const hiragana = hiras('あ', 'い', 'う', 'え', 'お');
    const few = mixState({ learning: [A], learned: [...hiragana, ...katas('イ', 'ウ')] });
    expect(first(few, { track: 'katakana', features: noScript })).toEqual(recall(A));
    const enough = mixState({ learning: [A], learned: [...hiragana, ...katas('イ', 'ウ', 'エ')] });
    expect(first(enough, { track: 'katakana', features: noScript })).toEqual({
      kind: 'transfer',
      key: A,
      from: hira('あ'),
    });
  });

  it('leaves a contrast and the script out of the rule: they offer no other kana', () => {
    const contrast = mixState({
      learning: hiras('ね'),
      learned: hiras('れ'),
      confusions: [[hira('ね'), hira('れ'), 2]],
    });
    expect(first(contrast)?.kind).toBe('contrast');
    const script = mixState({ learning: hiras('あ'), learned: [...hiras('い'), ...katas('ア')] });
    expect(first(script)?.kind).toBe('script');
  });
});

describe('listening (P10 plan, D12)', () => {
  const heard = (): boolean => true;
  type Over = {
    readonly track?: 'hiragana' | 'katakana';
    readonly features?: readonly PlanFeature[];
    readonly heard?: (key: LearnKanaKey) => boolean;
    readonly rng?: Rng;
    readonly tasks?: number;
    readonly words?: readonly WordEntry[];
  };
  /** A plan that hears every kana and whose every draw is 0, unless `over` says otherwise. */
  const ears = (over: Over = {}): SessionPlan =>
    createSessionPlan({
      track: over.track ?? 'hiragana',
      words: over.words ?? [],
      rng: over.rng ?? { next: () => 0 },
      heard: over.heard ?? heard,
      ...(over.features === undefined ? {} : { features: new Set(over.features) }),
      ...(over.tasks === undefined ? {} : { tasks: over.tasks }),
    });
  const ask = (state: ModelState, over: Over = {}): SessionTask | null =>
    ears(over).next({ state, stats: null }, NOW);

  const A = hira('あ');
  const four = mixState({ learning: [A], learned: hiras('い', 'う', 'え') });
  const GA = hira('が');
  const withParts = mixState({ learning: [GA], learned: hiras('か', 'き', 'く') });

  it('takes the place of a recognition, of a transfer and of a build', () => {
    expect(ask(four)).toEqual({ kind: 'listening', key: A });
    expect(ask(withParts)).toEqual({ kind: 'listening', key: GA });
    expect(ask(withParts, { heard: () => false })).toEqual({ kind: 'build', key: GA });
    const [KATA_A = A, ...others] = katas('ア', 'イ', 'ウ', 'エ');
    const katakana = mixState({ learning: [KATA_A], learned: [...others, A] });
    const track = 'katakana';
    const features = without('script');
    expect(ask(katakana, { track, features })).toEqual({ kind: 'listening', key: KATA_A });
    expect(ask(katakana, { track, features, heard: () => false })?.kind).toBe('transfer');
  });

  it('comes after the contrast and "hiragana or katakana?"', () => {
    const NE = hira('ね');
    const confused = mixState({
      learning: [NE],
      learned: [...hiras('れ', 'あ', 'い'), ...katas('ア')],
      confusions: [[NE, hira('れ'), 2]],
    });
    expect(ask(confused)?.kind).toBe('contrast');
    expect(ask(confused, { features: without('contrast') })?.kind).toBe('script');
    expect(ask(confused, { features: without('contrast', 'script') })?.kind).toBe('listening');
  });

  it('is given for the kana that can be heard, with its feature on', () => {
    expect(ask(four, { heard: (key) => key === A })?.kind).toBe('listening');
    expect(ask(four, { heard: (key) => key !== A })?.kind).toBe('recognition');
    expect(ask(four, { features: without('listening') })?.kind).toBe('recognition');
  });

  it('needs four kana of the track that sound different, its own among them', () => {
    // お and を, じ and ぢ, ヴ and ブ are one sound each; the katakana are of the other track.
    const none = [
      mixState({ learning: [A], learned: hiras('い', 'う') }),
      mixState({ learning: [A], learned: hiras('い', 'お', 'を') }),
      mixState({ learning: hiras('お'), learned: hiras('を', 'い', 'う') }),
      mixState({ learning: [A], learned: [...hiras('い', 'う'), ...katas('エ', 'オ')] }),
    ];
    for (const state of none) {
      expect(ask(state, { features: without('script') })?.kind).not.toBe('listening');
    }
    const BU = katas('ブ');
    const bu = (...others: string[]): SessionTask | null =>
      ask(mixState({ learning: BU, learned: katas(...others) }), { track: 'katakana' });
    expect(bu('ヴ', 'カ', 'キ')?.kind).not.toBe('listening');
    expect(bu('ヴ', 'カ', 'キ', 'ク')?.kind).toBe('listening');
  });

  it('leaves a review and a learning recall as they are', () => {
    const review = mixState({ due: [A], learned: hiras('い', 'う', 'え') });
    expect(ask(review)).toEqual({ kind: 'recall', key: A, review: true, round: false });
    // The planner's own draw makes this one a recall.
    expect(ask(four, { rng: { next: () => 0.9 } })?.kind).toBe('recall');
  });

  it('takes LISTENING_SHARE of the choices, builds included', () => {
    for (const state of [four, withParts]) {
      let choices = 0;
      let byEar = 0;
      for (let seed = 1; seed <= 4000; seed += 1) {
        const task = ask(state, { rng: seededRng(seed) });
        if (task === null || task.kind === 'recall') continue;
        choices += 1;
        if (task.kind === 'listening') byEar += 1;
      }
      expect(choices).toBeGreaterThan(800);
      expect(Math.abs(byEar / choices - LISTENING_SHARE)).toBeLessThan(0.05);
    }
  });

  it('gives the tasks of a plan without it, draw for draw, when nothing is heard', () => {
    const state = mixState({
      learning: hiras('あ', 'い', 'が'),
      learned: hiras('う', 'え', 'お', 'か', 'き'),
    });
    let byEar = 0;
    for (let seed = 1; seed <= 50; seed += 1) {
      const session = (
        over: Partial<Parameters<typeof createSessionPlan>[0]>,
      ): { readonly tasks: SessionTask[]; readonly draws: readonly number[] } => {
        const rng = recording(seed);
        const p = createSessionPlan({ track: 'hiragana', words: VOWEL_WORDS, rng, ...over });
        return { tasks: run(p, state), draws: rng.draws };
      };
      const before = session({ features: new Set(without('listening')) });
      expect(session({})).toEqual(before);
      expect(session({ heard: () => false })).toEqual(before);
      byEar += session({ heard }).tasks.filter((task) => task.kind === 'listening').length;
    }
    expect(byEar).toBeGreaterThan(50);
  });

  describe('instead', () => {
    const input = (state: ModelState): { state: ModelState; stats: null } => ({
      state,
      stats: null,
    });

    it('gives the task without sound for the same kana, under the same count, once', () => {
      for (const [state, kind] of [
        [four, 'recognition'],
        [withParts, 'build'],
      ] as const) {
        let muted = false;
        const p = ears({ heard: () => !muted });
        const task = p.next(input(state), NOW);
        expect(task?.kind).toBe('listening');
        const seen = [...p.seen];
        muted = true;
        expect(p.instead(input(state), NOW)).toEqual({ ...task, kind });
        expect(p.count).toBe(1);
        expect(p.seen).toEqual(seen);
        expect(p.instead(input(state), NOW)).toBeNull();
      }
    });

    it('leaves the rest of the session its length, with nothing by ear once muted', () => {
      const state = mixState({ learning: hiras('あ', 'い'), learned: hiras('う', 'え', 'か') });
      let muted = false;
      const p = ears({ heard: () => !muted, tasks: 12 });
      const kinds = kindsOf(
        run(p, state, (task) => {
          if (task.kind !== 'listening') return;
          muted = true;
          expect(p.instead(input(state), NOW)?.kind).toBe('recognition');
        }),
      );
      expect(kinds).toHaveLength(12);
      expect(kinds.filter((kind) => kind === 'listening')).toHaveLength(1);
    });

    it('is null before the first task, after another one and after the end', () => {
      const p = ears({ tasks: 1 });
      expect(p.instead(input(four), NOW)).toBeNull();
      expect(p.next(input(four), NOW)?.kind).toBe('listening');
      expect(p.next(input(four), NOW)).toBeNull();
      expect(p.instead(input(four), NOW)).toBeNull();
      const silent = ears({ heard: () => false });
      expect(silent.next(input(four), NOW)?.kind).toBe('recognition');
      expect(silent.instead(input(four), NOW)).toBeNull();
    });
  });
});

describe('find the error', () => {
  const NE = hira('ね');
  const others = hiras('れ', 'こ', 'ま');
  const spec: MixSpec = { due: [NE], learned: others, confusions: [[NE, hira('れ'), 2]] };
  const WORD = entry('こねこ');

  it('takes a review recall whose first contrast kana it was confused with', () => {
    expect(first(mixState(spec), { words: [WORD] })).toEqual({
      kind: 'mismatch',
      key: NE,
      alt: hira('れ'),
      word: WORD,
      index: 1,
    });
  });

  it('wears the romaji at the first position of the kana', () => {
    expect(first(mixState(spec), { words: [entry('こねまね')] })).toMatchObject({ index: 1 });
  });

  it('stays a recall without such confusions, with the feature off or without a word', () => {
    const recall = { kind: 'recall', key: NE, review: true, round: false };
    const few = mixState({ ...spec, confusions: [[NE, hira('れ'), 1]] });
    expect(first(few, { words: [WORD] })).toEqual(recall);
    expect(first(mixState(spec), { words: [WORD], features: without('mismatch') })).toEqual(recall);
    expect(first(mixState(spec), { words: [] })).toEqual(recall);
    // A recent word, and one with a kana not introduced.
    const recent = mixState({ ...spec, recent: [WORD.text] });
    expect(first(recent, { words: [WORD] })).toEqual(recall);
    expect(first(mixState(spec), { words: [entry('ねこぬ')] })).toEqual(recall);
  });

  it('stays a recall when its only word is held (P13 plan, D9)', () => {
    const held = new Set([WORD.text]);
    expect(first(mixState(spec), { words: [WORD], held })).toMatchObject({ kind: 'recall' });
  });

  it(`takes words of at most ${String(MISMATCH_MAX_KANA)} kana`, () => {
    const nine = entry(`ね${'こ'.repeat(MISMATCH_MAX_KANA - 1)}`);
    const ten = entry(`ね${'ま'.repeat(MISMATCH_MAX_KANA)}`);
    expect(first(mixState(spec), { words: [ten] })?.kind).toBe('recall');
    expect(first(mixState(spec), { words: [ten, nine] })).toMatchObject({ word: nine });
  });

  it('comes once a session, and its word is not given again', () => {
    const state = mixState({
      due: hiras('ね', 'こ'),
      learned: hiras('れ', 'に'),
      confusions: [
        [NE, hira('れ'), 2],
        [hira('こ'), hira('に'), 2],
      ],
    });
    const p = createSessionPlan({
      track: 'hiragana',
      words: [WORD],
      rng: { next: () => 0 },
      features: new Set<PlanFeature>(['mismatch']),
      tasks: 6,
    });
    const tasks = run(p, state);
    expect(kindsOf(tasks).filter((kind) => kind === 'mismatch')).toHaveLength(1);
    // The kana of the word that were not asked are not `seen`.
    expect(p.seen).toEqual(expect.arrayContaining(hiras('ね', 'こ')));
    expect(p.seen).toHaveLength(2);
  });
});

describe('the fluency run', () => {
  const K = BASIC.slice(5, 20);
  /** Ten recalls of `ms` each, `wrong` of them not right. */
  const recalls = (ms: number, wrong = 0, count = 10): readonly RecallStat[] =>
    Array.from({ length: count }, (_, i) => ({ ms, ok: i >= wrong }));
  const statsOf = (logs: ReadonlyMap<LearnKanaKey, readonly RecallStat[]>): LogStats => ({
    kana: new Map(
      [...logs].map(([key, recall]) => [key, { recall, recognitions: 0, recognitionErrors: 0 }]),
    ),
    days: new Map(),
    started: 0,
    finished: 0,
    introducedIn: new Map(),
    placedIn: new Map(),
    tested: { hiragana: 0, katakana: 0 },
    testedTo: { hiragana: null, katakana: null },
    introOrder: new Map(),
    rightInARow: new Map(),
    dayTasks: new Map(),
    byEar: new Map(),
  });
  const state = mixState({ learning: hiras(...VOWELS), learned: K });
  /** The i-th kana of K takes 1000 + 100·i ms. */
  const logs = new Map(K.map((key, i) => [key, recalls(1000 + 100 * i)]));

  const session = (
    stats: LogStats | null,
    over: { seed?: number; features?: readonly PlanFeature[]; on?: ModelState } = {},
  ): { tasks: SessionTask[]; plan: SessionPlan } => {
    const p = plan([], {
      ...(over.seed === undefined ? {} : { seed: over.seed }),
      ...(over.features === undefined ? {} : { features: over.features }),
    });
    const tasks: SessionTask[] = [];
    for (;;) {
      const task = p.next({ state: over.on ?? state, stats }, NOW);
      if (task === null) return { tasks, plan: p };
      tasks.push(task);
    }
  };
  const runOf = (tasks: readonly SessionTask[]): readonly LearnKanaKey[] | null => {
    const task = tasks.find((t) => t.kind === 'fluency');
    return task?.kind === 'fluency' ? task.keys : null;
  };

  it('is the FLUENCY_AT-th task, once, and counts as one task', () => {
    const { tasks, plan: p } = session(statsOf(logs));
    expect(tasks.findIndex((t) => t.kind === 'fluency')).toBe(FLUENCY_AT - 1);
    expect(kindsOf(tasks).filter((kind) => kind === 'fluency')).toHaveLength(1);
    expect(tasks).toHaveLength(SESSION_TASKS);
    expect(p.seen).toEqual(expect.arrayContaining([...(runOf(tasks) ?? [])]));
  });

  it('takes the FLUENCY_MAX slowest, each once, shuffled by the rng', () => {
    const slowest = K.slice(K.length - FLUENCY_MAX);
    const orders = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const keys = runOf(session(statsOf(logs), { seed }).tasks) ?? [];
      expect([...keys].sort()).toEqual([...slowest].sort());
      orders.add(keys.join(' '));
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it('breaks ties by the track order and times a kana by its median', () => {
    const tied = new Map(K.map((key) => [key, recalls(1000)]));
    expect([...(runOf(session(statsOf(tied)).tasks) ?? [])].sort()).toEqual(
      K.slice(0, FLUENCY_MAX).sort(),
    );
    // The last kana is slow in most answers; one slow answer of the one before it changes nothing.
    const last = K.at(-1) ?? hira('あ');
    const outlier = K.at(-2) ?? hira('あ');
    tied.set(last, recalls(2000));
    tied.set(outlier, [...recalls(900, 0, 9), { ms: 60_000, ok: true }]);
    const keys = runOf(session(statsOf(tied)).tasks) ?? [];
    expect(keys).toContain(last);
    expect(keys).not.toContain(outlier);
  });

  it('takes accurate learned kana with WEAK_MIN_RECALLS recalls only', () => {
    const eight = K.slice(0, FLUENCY_MIN);
    const base = eight.map((key): [LearnKanaKey, readonly RecallStat[]] => [key, recalls(1000)]);
    expect(runOf(session(statsOf(new Map(base))).tasks)).toHaveLength(FLUENCY_MIN);
    const but = (recall: readonly RecallStat[]): readonly LearnKanaKey[] | null => {
      const changed = new Map(base);
      changed.set(eight[0] ?? hira('あ'), recall);
      return runOf(session(statsOf(changed)).tasks);
    };
    expect(but(recalls(1000, 0, 4))).toBeNull();
    expect(but(recalls(1000, 3))).toBeNull();
    expect(but(recalls(1000, 2))).toHaveLength(FLUENCY_MIN);
    expect(but(recalls(1000, 0, 5))).toHaveLength(FLUENCY_MIN);
  });

  it('takes learned kana of the track only', () => {
    const vowels = new Map(
      [...hiras(...VOWELS), ...K.slice(0, FLUENCY_MIN - 1)].map((key) => [key, recalls(1000)]),
    );
    expect(runOf(session(statsOf(vowels)).tasks)).toBeNull();
    const katakana = trackItems('katakana')
      .slice(0, FLUENCY_MIN)
      .map((item) => item.key);
    const other = mixState({ learning: hiras(...VOWELS), learned: katakana });
    const stats = statsOf(new Map(katakana.map((key) => [key, recalls(1000)])));
    expect(runOf(session(stats, { on: other }).tasks)).toBeNull();
  });

  it('is not given without statistics or with the feature off', () => {
    expect(runOf(session(null).tasks)).toBeNull();
    const off = session(statsOf(logs), { features: without('fluency') });
    expect(runOf(off.tasks)).toBeNull();
    expect(off.tasks).toHaveLength(SESSION_TASKS);
  });
});

describe('the planner', () => {
  it('keeps its own kinds with the features of the mix off', () => {
    const tasks = run(
      plan(VOWEL_WORDS, { features: ['word', 'closing', 'rule', 'round'] }),
      stateOf({ learning: VOWELS }),
    );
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

/** Words of 2–4 basic kana of a track, some with っ or ー: the track as the property sees it. */
function propertyWords(track: 'hiragana' | 'katakana'): WordEntry[] {
  const rng = seededRng(7);
  const sokuon = track === 'hiragana' ? 'っ' : 'ッ';
  const basic = trackItems(track)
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
      if (i < length - 1 && r < 0.08) text += sokuon;
      else if (r > 0.95) text += 'ー';
    }
    const word = wordEntry(text);
    if (word !== null) words.set(text, word);
  }
  return [...words.values()];
}

describe('a property over 200 seeded sessions', () => {
  it('asks nextTask for every planner task, holds the limits of the mix, and ends', () => {
    const words = { hiragana: propertyWords('hiragana'), katakana: propertyWords('katakana') };
    const fold = createFold({ stats: true });
    const answers = seededRng(11);
    let n = 0;
    let now = NOW;
    const apply = (event: LogEvent): void => {
      expect(fold.apply(event)).toBe('applied');
    };
    /** Tasks of each kind over the run. */
    const met = new Map<string, number>();
    let rounds = 0;
    for (let session = 0; session < 200; session += 1) {
      // Hiragana first, then katakana beside it, so that both tracks hold learned kana.
      const track = session < 100 ? 'hiragana' : 'katakana';
      const rng = recording(session + 1);
      // Every second session hears every kana.
      const heard = (): boolean => session % 2 === 1;
      const p = createSessionPlan({ track, words: words[track], rng, heard });
      let previous: LearnKanaKey | null = null;
      let calls = 0;
      const ofSession = new Map<string, number>();
      for (;;) {
        calls += 1;
        expect(calls).toBeLessThan(SESSION_TASKS + ROUND_MAX + 2);
        // A task every 8 s: since ADR 131 a kana counts a recall only once its step has passed, and
        // at 4 s the sessions of hiragana end before a kana with parts is introduced.
        now += 8000;
        rng.draws.length = 0;
        const state = fold.state;
        const before = previous;
        const task = p.next({ state, stats: fold.stats }, now);
        if (task === null) break;
        const via = task.kind === 'introduction' ? `introduction:${task.via}` : task.kind;
        met.set(via, (met.get(via) ?? 0) + 1);
        ofSession.set(task.kind, (ofSession.get(task.kind) ?? 0) + 1);
        const round = task.kind === 'recall' && task.round;
        if (round) {
          rounds += 1;
          previous = task.key;
        } else if (
          task.kind !== 'word' &&
          task.kind !== 'rule' &&
          task.kind !== 'fluency' &&
          task.kind !== 'place'
        ) {
          // The planner's draws of this call, given again to `nextTask` on the same state.
          const replay = [...rng.draws];
          const planned = nextTask(state, {
            now,
            track,
            previous: before,
            rng: { next: () => replay.shift() ?? 0 },
          });
          expect(planned?.key).toBe(task.key);
          previous = task.key;
        }
        // The learner answers: right 95% of the time, and mistakes a kana for one that looks like it.
        const at = now;
        const wrong: LearnKanaKey[] = [];
        const answerKana = (
          k: LearnKanaKey,
          kind: TaskKind,
          w: string | null,
          alt: LearnKanaKey | null = null,
        ): void => {
          const ok = kind === 'script' || answers.next() < 0.95;
          const item = ITEMS.get(k);
          const looksLike = item === undefined ? undefined : similarKana(item.kana)[0];
          const given: LearnKanaKey =
            looksLike === undefined
              ? `${track}:${track === 'hiragana' ? 'ぬ' : 'ヌ'}`
              : `${item?.track ?? track}:${looksLike}`;
          const typed = kind === 'recall' || kind === 'word' || kind === 'build';
          n += 1;
          const event = answer(k, {
            at,
            n,
            task: kind,
            ok,
            ms: 1200,
            wrong: ok || given === k ? null : given,
            alt,
            misses: ok || !(typed || kind === 'fluency') ? 0 : 1,
            w,
          });
          if (verdictOf(event) === 'wrong') wrong.push(k);
          apply(event);
        };
        switch (task.kind) {
          case 'introduction':
            n += 1;
            apply(intro(task.key, { at, n }));
            break;
          case 'recall':
          case 'recognition':
          case 'transfer':
          case 'build':
          case 'script':
            answerKana(task.key, task.kind, null);
            break;
          case 'listening': {
            expect(heard()).toBe(true);
            const kana = [...state.items.keys()].flatMap((key) => {
              const item = ITEMS.get(key);
              return item?.track === ITEMS.get(task.key)?.track ? [item?.kana ?? ''] : [];
            });
            expect(new Set(kana.map(heardAs)).size).toBeGreaterThanOrEqual(CHOICE_OPTIONS);
            answerKana(task.key, 'listening', null);
            break;
          }
          case 'contrast':
            expect(task.options[0]).toBe(task.key);
            expect(task.options).toContain(task.alt);
            expect(new Set(task.options).size).toBe(task.options.length);
            expect(task.options.length).toBeLessThanOrEqual(CONTRAST_OPTIONS);
            answerKana(task.key, 'contrast', null, task.alt);
            break;
          case 'mismatch':
            expect(task.word.keys[task.index]).toBe(task.key);
            expect(task.word.keys.length).toBeLessThanOrEqual(MISMATCH_MAX_KANA);
            answerKana(task.key, 'mismatch', null, task.alt);
            break;
          case 'fluency':
            expect(task.keys.length).toBeGreaterThanOrEqual(FLUENCY_MIN);
            expect(task.keys.length).toBeLessThanOrEqual(FLUENCY_MAX);
            expect(new Set(task.keys).size).toBe(task.keys.length);
            for (const key of task.keys) answerKana(key, 'fluency', null);
            break;
          case 'word':
            for (const rule of task.word.rules) {
              n += 1;
              apply(answer(rule, { at, n, task: 'word', ok: true, ms: 0, w: task.word.text }));
            }
            for (const key of task.word.keys) answerKana(key, 'word', task.word.text);
            break;
          case 'rule':
            n += 1;
            apply(intro(task.key, { at, n }));
            break;
          case 'place':
            throw new Error('a learning session gives no placement row');
        }
        p.record(wrong);
      }
      expect(p.count).toBeLessThanOrEqual(SESSION_TASKS);
      for (const kind of ['script', 'mismatch', 'fluency', 'rule']) {
        expect(ofSession.get(kind) ?? 0).toBeLessThanOrEqual(1);
      }
      now += DAY_MS;
    }
    // The sessions met every kind of the plan.
    expect([...met.keys()].sort()).toEqual(
      [
        'build',
        'contrast',
        'fluency',
        'introduction:build',
        'introduction:plain',
        'introduction:transfer',
        'listening',
        'mismatch',
        'recall',
        'recognition',
        'rule',
        'script',
        'transfer',
        'word',
      ].sort(),
    );
    expect(met.get('word')).toBeGreaterThan(100);
    expect(rounds).toBeGreaterThan(0);
  });
});
