import type { LearnKanaKey, LogEvent, RuleKey, TaskKind, WordKey } from '@nekotype/shared/types';
import { intIn, seededRng } from '@nekotype/shared/testing';
import { describe, expect, it } from 'vitest';
import { compareEvents } from '../order';
import { createFold, foldFromState, foldLog } from '../fold';
import type { Fold, FoldOptions, ModelState } from '../fold';
import type { LogStats } from '../stats';
import { answer, end, intro, start } from '../testing';
import * as oracle from './fold';

// TEMPORARY, removed before the merge: the fold before the work on its cost (`./fold.ts` and the
// modules it changes, copied at 84b68fe) is the oracle of the fold after it. Seeded logs of 1–3
// devices with every task, words, word items, rules, unknown kana, hints, repeats and events out
// of order; after every event both folds must give the same apply result, snapshot, live state,
// `ignored` and `last`.

const SEEDS = 300;
const KEYS: readonly LearnKanaKey[] = [
  'hiragana:あ',
  'hiragana:い',
  'hiragana:か',
  'hiragana:き',
  'hiragana:が',
  'hiragana:きゃ',
  'hiragana:や',
  'katakana:ア',
  'katakana:カ',
  'katakana:キ',
  'katakana:ガ',
];
/** A key the kana table does not have: the fold counts it in `ignored`. */
const UNKNOWN: LearnKanaKey = 'hiragana:x';
const WORD_ITEMS: readonly WordKey[] = ['word:かき', 'word:あい', 'word:きゃく'];
const TASKS: readonly TaskKind[] = [
  'recall',
  'recall',
  'recall',
  'recall',
  'recognition',
  'contrast',
  'transfer',
  'build',
  'build',
  'listening',
  'dictation',
  'dictation',
  'pair',
  'mismatch',
  'fluency',
  'script',
];
const RULES: readonly RuleKey[] = ['rule:sokuon', 'rule:choon'];
const HOUR = 3_600_000;

type Rng = ReturnType<typeof seededRng>;

function pick<T>(rng: Rng, list: readonly T[]): T {
  const item = list[intIn(rng, 0, list.length - 1)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

function taskEvents(rng: Rng, dev: string, at: number, n0: number): LogEvent[] {
  let n = n0 - 1;
  const id = () => ({ at, dev, n: (n += 1) });
  const key = (): LearnKanaKey => (rng.next() < 0.02 ? UNKNOWN : pick(rng, KEYS));
  const typed = (k: LearnKanaKey, task: TaskKind, w: string | null) => {
    const ok = rng.next() < 0.75;
    const slip = !ok && rng.next() < 0.5;
    return answer(k, {
      ...id(),
      task,
      ok,
      ms: rng.next() < 0.5 ? intIn(rng, 300, 4000) : pick(rng, [800, 1200, 1500, 2500]),
      hint: rng.next() < 0.08,
      wrong: ok || slip ? null : pick(rng, KEYS),
      misses: ok ? 0 : slip ? 1 : intIn(rng, 2, 9),
      w,
    });
  };
  const roll = rng.next();
  if (roll < 0.04) return [start(pick(rng, [-300, 0, 60, 540]), id())];
  if (roll < 0.07) return [end(id())];
  if (roll < 0.17) return [intro(key(), id())];
  if (roll < 0.19) return [intro(pick(rng, RULES), id())];
  if (roll < 0.21) {
    const ok = rng.next() < 0.7;
    return [answer(pick(rng, WORD_ITEMS), { ...id(), task: 'word', ok, ms: 2000 })];
  }
  if (roll < 0.33) {
    const keys = Array.from({ length: intIn(rng, 2, 4) }, key);
    const w = keys.join('').replaceAll(/hiragana:|katakana:/gu, '');
    const events = keys.map((k) => typed(k, 'word', w));
    if (rng.next() < 0.4) {
      const ok = rng.next() < 0.7;
      const rule = answer(pick(rng, RULES), {
        ...id(),
        task: 'word',
        ok,
        ms: 0,
        misses: ok ? 0 : 1,
        w,
      });
      events.splice(intIn(rng, 0, events.length), 0, rule);
      return events.map((e, i) => ({ ...e, n: n0 + i }));
    }
    return events;
  }
  if (roll < 0.38) {
    return Array.from({ length: intIn(rng, 3, 5) }, () => typed(key(), 'fluency', null));
  }
  const task = pick(rng, TASKS);
  if (task === 'recall' || task === 'build' || task === 'dictation') {
    return [typed(key(), task, null)];
  }
  const ok = rng.next() < 0.75;
  return [
    answer(key(), {
      ...id(),
      task,
      ok,
      ms: intIn(rng, 300, 4000),
      hint: rng.next() < 0.05,
      wrong: ok ? pick(rng, [null, null, pick(rng, KEYS)]) : pick(rng, [null, pick(rng, KEYS)]),
      alt: pick(rng, [null, pick(rng, KEYS)]),
    }),
  ];
}

function deviceLog(rng: Rng, dev: string, length: number, startAt: number): LogEvent[] {
  const log: LogEvent[] = [];
  let at = startAt;
  while (log.length < length) {
    at += rng.next() < 0.08 ? intIn(rng, HOUR, 30 * HOUR) : intIn(rng, 0, 20_000);
    log.push(...taskEvents(rng, dev, at, log.length + 1));
  }
  return log;
}

function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = intIn(rng, 0, i);
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/** Sorted, with repeats later on and some neighbours swapped: what a device receives. */
function delivery(rng: Rng, events: readonly LogEvent[]): LogEvent[] {
  const list = [...events].sort(compareEvents);
  for (const e of events) {
    if (rng.next() < 0.15) list.splice(intIn(rng, 0, list.length), 0, { ...e });
  }
  for (let i = 0; i + 1 < list.length; i++) {
    const a = list[i];
    const b = list[i + 1];
    if (a !== undefined && b !== undefined && rng.next() < 0.05) {
      list[i] = b;
      list[i + 1] = a;
    }
  }
  return list;
}

function fresh(log: readonly LogEvent[]): LogEvent[] {
  const copy: unknown = JSON.parse(JSON.stringify(log));
  if (!Array.isArray(copy)) throw new Error('not a list');
  return copy.filter((e: unknown): e is LogEvent => e !== null && typeof e === 'object');
}

function exact(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (typeof v !== 'number') return v;
    if (Object.is(v, -0)) return '-0';
    return Number.isFinite(v) ? v : String(v);
  });
}

function stateText(state: ModelState | oracle.ModelState): string {
  const { learner } = state;
  return exact({
    items: [...state.items].map(([key, item]) => [
      key,
      item.phase,
      item.memory.stability,
      item.memory.difficulty,
      item.lastAt,
      item.lastDay,
      item.streak,
      item.lastTask,
    ]),
    learner: [
      learner.tasks,
      learner.lastTaskAt,
      learner.sittingStart,
      learner.gaps,
      learner.sittings,
      learner.taskMs,
      learner.observed,
      learner.outcomes.learning,
      learner.outcomes.review,
      Object.entries(learner.tz),
      [...learner.pace].map(([key, pace]) => [key, pace.level, pace.count]),
      learner.words,
    ],
    confusions: [...state.confusions].map(([asked, row]) => [asked, [...row]]),
    rules: [...state.rules].map(([key, rule]) => [key, rule.errors]),
  });
}

function statsText(stats: LogStats | null): string {
  if (stats === null) return 'null';
  return exact({
    kana: [...stats.kana].map(([key, log]) => [
      key,
      log.recall.map((r) => [r.ms, r.ok]),
      log.recognitions,
      log.recognitionErrors,
    ]),
    days: [...stats.days].map(([day, log]) => [
      day,
      log.answers,
      log.recall.hiragana,
      log.recall.katakana,
    ]),
    started: stats.started,
    finished: stats.finished,
    introducedIn: [...stats.introducedIn],
  });
}

function textOf(fold: Fold | oracle.Fold): string {
  const { state, stats } = fold.snapshot();
  const live = `${stateText(fold.state)}|${statsText(fold.stats)}`;
  const copy = `${stateText(state)}|${statsText(stats)}`;
  if (live !== copy) throw new Error('the live state differs from its snapshot');
  return `${copy}|${exact([fold.ignored, fold.last])}`;
}

const OPTIONS: readonly FoldOptions[] = [
  { stats: true },
  { stats: false },
  { stats: true, line: () => Number.POSITIVE_INFINITY },
  { stats: true, line: (a) => (a.ms % 7 === 0 ? 0 : 1500) },
];

function logOf(rng: Rng): LogEvent[] {
  const devs = ['dev-a', 'dev-b', 'dev-c'].slice(0, intIn(rng, 1, 3));
  const length = rng.next() < 0.3 ? intIn(rng, 150, 300) : intIn(rng, 10, 100);
  const events = devs.flatMap((dev) => deviceLog(rng, dev, length, 1_000_000));
  return rng.next() < 0.5 ? fresh(events) : events;
}

describe(
  'the fold agrees with the fold before the work on its cost (oracle)',
  { timeout: 300_000 },
  () => {
    it('apply one event at a time, with clones and folds from a state along the way', () => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const rng = seededRng(seed);
        const options = pick(rng, OPTIONS);
        const events = delivery(rng, logOf(rng));
        // Up to two clones or folds from a state, at random events.
        const branchAt = new Set([intIn(rng, 0, events.length), intIn(rng, 0, 2 * events.length)]);
        const pairs: { got: Fold; want: oracle.Fold; name: string }[] = [
          { got: createFold(options), want: oracle.createFold(options), name: 'fold' },
        ];
        events.forEach((event, i) => {
          for (const pair of pairs) {
            const at = `seed ${String(seed)} event ${String(i)} ${pair.name}`;
            expect(pair.got.apply(event), at).toBe(pair.want.apply(event));
            expect(textOf(pair.got), at).toBe(textOf(pair.want));
          }
          const main = pairs[0];
          if (main === undefined || !branchAt.has(i)) return;
          if (rng.next() < 0.6) {
            const over = { stats: rng.next() < 0.5 };
            pairs.push({
              got: main.got.clone(over),
              want: main.want.clone(over),
              name: `clone ${String(i)}`,
            });
          } else {
            const { state } = main.want.snapshot();
            const from: FoldOptions =
              options.line === undefined ? { stats: false } : { stats: false, line: options.line };
            pairs.push({
              got: foldFromState(state, from),
              want: oracle.foldFromState(state, from),
              name: `from state ${String(i)}`,
            });
          }
        });
      }
    });

    it('foldLog of any order of delivery, with repeats', () => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const rng = seededRng(10_000 + seed);
        const options = pick(rng, OPTIONS);
        const events = logOf(rng);
        const lists = [
          [...events].sort(compareEvents),
          delivery(rng, events),
          shuffle(rng, [...events, ...events.filter(() => rng.next() < 0.3)]),
        ];
        for (const [i, list] of lists.entries()) {
          const at = `seed ${String(seed)} list ${String(i)}`;
          expect(textOf(foldLog(list, options)), at).toBe(textOf(oracle.foldLog(list, options)));
        }
      }
    });
  },
);
