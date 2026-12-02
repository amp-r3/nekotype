import type { LogEvent } from '@nekotype/shared/types';
import { seededRng } from '@nekotype/shared/testing';
import { describe, expect, it } from 'vitest';
import { createFold, foldFromState, foldLog } from './fold';
import type { Fold, ModelState } from './fold';
import { forecastRow, habitsOf, nextRow } from './forecast';
import type { Forecast } from './forecast';
import { trackRows } from './items';
import type { LogStats } from './stats';
import { syntheticLog } from './testing';

// What the fold gives on long logs, as digests of every field of the state and the statistics:
// a change of the fold's inner workings keeps them all. They were recorded by the fold of `main` at
// 84b68fe, before the work on the fold's cost; a digest that changes is a bug of the change, not a
// digest to record again. The digests of the
// words logs were recorded again when their longest word grew from 10 to 11 kana (P9 plan, D10), by
// the fold and the forecast of `main` at 3dabf0a on the new log: only the input changed. They were
// recorded once more when ADR 127 changed the rules of the fold (a word's kana moves no outcome of
// a review, a slip has no line); the digests of the P7 logs, which have neither, stayed as they were.

const ANSWERS = 40_000;
const SEEDS = [1, 2, 3] as const;
/** The incremental fold takes a snapshot every this many events. */
const SNAPSHOT_EVERY = 5_000;
/** The forecast starts from a state of this many events: most of katakana still to come. */
const FORECAST_FROM = { words: 6_000, p7: 4_000 } as const;

const FOLDED: Readonly<Record<string, string>> = {
  'words-1': '1b5f3ff9791ced12',
  'words-2': '8c13138eaeb75099',
  'words-3': 'e966cab6817b0379',
  'p7-1': '75a9978e5d5b4a01',
  'p7-2': 'd49d4b1e933fc309',
  'p7-3': '0a823743c67fbdfc',
  'words-1-line': '5678cdc96d5be6be',
};
const INCREMENTAL: readonly string[] = [
  '9853710097107c5c',
  '3e86b12bd5a2a71d',
  'b138fc8a7efff005',
  '5250037c54dfdd37',
  '1cb085ba2ee67a7f',
  '379b493381114303',
  '15c38939ad1ac621',
  '0b9f6bcd1aed1a6f',
  '1b5f3ff9791ced12',
];
const CLONED = { clone: '92932d6478bab5d3', from: '8c13138eaeb75099' };
const FROM_STATE: Readonly<Record<string, string>> = {
  'words-1': '48b8d7ab88a12202',
  'words-2': '92932d6478bab5d3',
  'words-3': 'bf8641d95d85acb4',
};
const FORECAST: Readonly<Record<string, Forecast>> = {
  'words-1': { row: 'katakana:h', raw: 24, low: 15, median: 24, high: 59 },
  'words-2': { row: 'katakana:y', raw: 11, low: 6, median: 11, high: 18 },
  'words-3': { row: 'katakana:y', raw: 9, low: 4, median: 9, high: 19 },
  'p7-1': { row: 'katakana:t', raw: 14, low: 9, median: 14, high: 24 },
  'p7-2': { row: 'katakana:t', raw: 38, low: 23, median: 38, high: 61 },
  'p7-3': { row: 'katakana:k', raw: 15, low: 11, median: 15, high: 23 },
};

/**
 * FNV-1a in 32 bits beside a second hash of 32 bits that mixes its high bits down at every step:
 * the second half of `fold.format3.test.ts`'s hash multiplies by an even number at every odd
 * index, so it keeps only the end of the text.
 */
function hash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x050c5d1f;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 = (h2 ^ (h2 >>> 13)) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** JSON that tells -0, NaN and the infinities apart: every number exactly. */
function exact(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (typeof v !== 'number') return v;
    if (Object.is(v, -0)) return '-0';
    return Number.isFinite(v) ? v : String(v);
  });
}

/** Every field of the state, in the order of its maps, each object as a list of its values. */
function stateText(state: ModelState): string {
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

/** The digest of a fold: its snapshot, its counters, and its live state, which must agree. */
function digestOf(fold: Fold): string {
  const { state, stats } = fold.snapshot();
  const text = `${stateText(state)}|${statsText(stats)}|${exact([fold.ignored, fold.last])}`;
  expect(stateText(fold.state), 'live state').toBe(stateText(state));
  expect(statsText(fold.stats), 'live statistics').toBe(statsText(stats));
  return hash(text);
}

const logs = new Map<string, readonly LogEvent[]>();

function logOf(seed: number, words: boolean): readonly LogEvent[] {
  const name = `${words ? 'words' : 'p7'}-${String(seed)}`;
  let log = logs.get(name);
  if (log === undefined) {
    log = syntheticLog({ answers: ANSWERS, seed, words });
    logs.set(name, log);
  }
  return log;
}

/** The log as the browser holds it: every string of every event its own copy. */
function fresh(log: readonly LogEvent[]): LogEvent[] {
  const copy: unknown = JSON.parse(JSON.stringify(log));
  if (!Array.isArray(copy)) throw new Error('not a list');
  return copy.filter((e: unknown): e is LogEvent => e !== null && typeof e === 'object');
}

// Six logs of 40,000 answers take some seconds each to make under coverage.
describe('the fold of long logs keeps its digests', { timeout: 120_000 }, () => {
  it('foldLog: the words log and the log of P7, three seeds each, at the end', () => {
    const got: Record<string, string> = {};
    for (const words of [true, false]) {
      for (const seed of SEEDS) {
        const fold = foldLog(logOf(seed, words), { stats: true });
        got[`${words ? 'words' : 'p7'}-${String(seed)}`] = digestOf(fold);
      }
    }
    // Every correct answer good, as the forecast's plays and the simulator grade.
    got['words-1-line'] = digestOf(
      foldLog(logOf(1, true), { stats: false, line: () => Number.POSITIVE_INFINITY }),
    );
    expect(got).toEqual(FOLDED);
  });

  it('foldLog: fresh strings in every event fold as shared ones do', () => {
    const shared = digestOf(foldLog(logOf(1, true), { stats: true }));
    expect(digestOf(foldLog(fresh(logOf(1, true)), { stats: true }))).toBe(shared);
  });

  it('createFold and apply one event at a time, with a snapshot every 5,000 events', () => {
    const log = logOf(1, true);
    const fold = createFold({ stats: true });
    const got: string[] = [];
    // The first snapshot and its text: later applies must leave it as it was.
    let first: { snapshot: ReturnType<Fold['snapshot']>; text: string } | null = null;
    for (let i = 0; i < log.length; i += 1) {
      expect(fold.apply(log[i] ?? fail())).toBe('applied');
      if ((i + 1) % SNAPSHOT_EVERY !== 0) continue;
      got.push(digestOf(fold));
      if (first === null) {
        const snapshot = fold.snapshot();
        first = { snapshot, text: stateText(snapshot.state) + statsText(snapshot.stats) };
      }
    }
    got.push(digestOf(fold));
    expect(fold.apply(log[0] ?? fail()), 'a repeat').toBe('duplicate');
    expect(got).toEqual(INCREMENTAL);
    if (first === null) throw new Error('no snapshot');
    const { state, stats } = first.snapshot;
    expect(stateText(state) + statsText(stats)).toBe(first.text);
  });

  it('clone without statistics, both folds going on after it', () => {
    const log = logOf(2, true);
    const half = Math.floor(log.length / 2);
    const fold = createFold({ stats: true });
    for (const event of log.slice(0, half)) fold.apply(event);
    const clone = fold.clone({ stats: false });
    for (const event of log.slice(half)) {
      expect(clone.apply(event)).toBe('applied');
      expect(fold.apply(event)).toBe('applied');
    }
    expect(clone.stats).toBeNull();
    expect({ clone: digestOf(clone), from: digestOf(fold) }).toEqual(CLONED);
    // The clone folded the same events, so its state is the one of the whole log.
    expect(stateText(clone.state)).toBe(stateText(foldLog(log, { stats: false }).state));
  });

  it('foldFromState: a state of the first 30,000 events, the rest applied to it', () => {
    const got: Record<string, string> = {};
    for (const seed of SEEDS) {
      const log = logOf(seed, true);
      const { state } = foldLog(log.slice(0, 30_000), { stats: false }).snapshot();
      const fold = foldFromState(state, { stats: false });
      for (const event of log.slice(30_000)) fold.apply(event);
      got[`words-${String(seed)}`] = digestOf(fold);
    }
    expect(got).toEqual(FROM_STATE);
  });

  it('forecastRow: the second katakana row to come after the first events of each log', () => {
    const got: Record<string, Forecast> = {};
    const rows = trackRows('katakana').map((r) => r.id);
    for (const words of [true, false]) {
      for (const seed of SEEDS) {
        const log = logOf(seed, words).slice(0, FORECAST_FROM[words ? 'words' : 'p7']);
        const { state } = foldLog(log, { stats: true });
        // Some 10–40 sessions away: the plays differ, and few reach the cap of 60.
        const next = rows.indexOf(nextRow(state, 'katakana') ?? fail());
        const row = rows[next + 1] ?? fail();
        got[`${words ? 'words' : 'p7'}-${String(seed)}`] = forecastRow(state, row, {
          now: (log.at(-1)?.at ?? 0) + 3_600_000,
          track: 'katakana',
          rng: seededRng(seed),
          habits: habitsOf(state),
          history: [],
        });
      }
    }
    expect(got).toEqual(FORECAST);
  });
});

function fail(): never {
  throw new Error('missing');
}
