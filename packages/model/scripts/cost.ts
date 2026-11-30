import { performance } from 'node:perf_hooks';
import type { LogEvent } from '@nekotype/shared/types';
import { foldLog, forecastRow, habitsOf, nextRow } from '../src/index';
import { syntheticLog } from '../src/testing/synthetic-log';

/** Prints the fold and the forecast timings in Node, for information (the gate is Chromium, 4x). */
const ANSWERS = Number(process.env['ANSWERS'] ?? 40_000);
const RUNS = Number(process.env['RUNS'] ?? 5);

function seeded(seed: number): { next(): number } {
  let s = seed >>> 0;
  return {
    next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/**
 * FRESH=1: the log after a JSON round trip, as the browser holds it after a structured clone: each
 * event has strings of its own. `syntheticLog` shares one `dev` string, and a fold of shared
 * strings is 7–12% cheaper in Node (their comparison stops at the pointer).
 */
function fresh(log: readonly LogEvent[]): readonly LogEvent[] {
  const copy: unknown = JSON.parse(JSON.stringify(log));
  if (!Array.isArray(copy)) throw new Error('not a list');
  return copy.filter((e: unknown): e is LogEvent => e !== null && typeof e === 'object');
}

// WORDS=0: the log of P7, without the words, rules and runs of P9 (P9 plan, D10).
const made = syntheticLog({ answers: ANSWERS, seed: 1, words: process.env['WORDS'] !== '0' });
const events = process.env['FRESH'] === '1' ? fresh(made) : made;
const fold: number[] = [];
const forecast: number[] = [];
let last = foldLog(events, { stats: true });
for (let run = 0; run <= RUNS; run += 1) {
  const t0 = performance.now();
  last = foldLog(events, { stats: true });
  const t1 = performance.now();
  const row = nextRow(last.state, 'katakana');
  if (row === null) throw new Error('every katakana is introduced: the log has no row to come');
  forecastRow(last.state, row, {
    now: (events.at(-1)?.at ?? 0) + 3_600_000,
    track: 'hiragana',
    rng: seeded(run + 1),
    habits: habitsOf(last.state),
    history: [],
  });
  const t2 = performance.now();
  if (run > 0) {
    fold.push(t1 - t0);
    forecast.push(t2 - t1);
  }
}
const fixed = (list: readonly number[]): string => list.map((v) => v.toFixed(1)).join(', ');
const median = (list: readonly number[]): number =>
  [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? Number.NaN;
const least = (list: readonly number[]): number => Math.min(...list);
const fresh1 = process.env['FRESH'] === '1' ? ', fresh strings' : '';
console.log(`${events.length} events, ${ANSWERS} answers${fresh1}`);
console.log(
  `fold ms: median ${median(fold).toFixed(1)}, min ${least(fold).toFixed(1)} (${fixed(fold)})`,
);
console.log(
  `forecast ms: median ${median(forecast).toFixed(1)}, min ${least(forecast).toFixed(1)} (${fixed(forecast)})`,
);
