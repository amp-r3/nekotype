import { trackItems } from '@nekotype/model';
import type { ModelState } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { REFERENCE } from './learner';
import type { ReferenceParams } from './learner';
import { createProductionPolicy } from './policies/production';
import { simulate } from './run';
import type { Outcome, PolicyFactory, RunResult, SimOptions } from './run';

/**
 * The acceptance run of P9 on the production session plan (P9 plan, D19): `createSessionPlan` with
 * the committed words, the 3% slips of part 3, the kinds the plan gives. `PART=main|forecast|slow`
 * picks one table; without it all are printed and the lines of D19 are checked at the end. A slow
 * learner's line is one-sided: its review retention may be above its P7 value (ADR 127).
 * `SEEDS` (50), `DAYS` (60) and `SLOW_SEEDS` (30) change the sizes. With `SOUND=1` every kana can be
 * heard and the plan asks by ear too: the first half of `run p10`.
 */

const PART = process.env['PART'];
const want = (part: string): boolean => PART === undefined || PART === part;
const SEEDS = Number(process.env['SEEDS'] ?? 50);
const DAYS = Number(process.env['DAYS'] ?? 60);
const SLOW_SEEDS = Number(process.env['SLOW_SEEDS'] ?? 30);
const SLOW_DAYS = 30;
const FORECAST_DAYS = 30;
const SOUND = process.env['SOUND'] === '1';
/** Part 3, table 5. */
const SLIP = 0.03;

const BASIC_HIRAGANA = trackItems('hiragana')
  .filter((item) => item.category === 'basic')
  .map((item) => item.key);

/** The learner who takes the katakana suggestion: katakana once the basic hiragana are learned. */
function following(plan: boolean): PolicyFactory {
  return (items, rng) => {
    let katakana = false;
    const track = (state: ModelState): Track => {
      katakana ||= BASIC_HIRAGANA.every((key) => state.items.get(key)?.phase === 'learned');
      return katakana ? 'katakana' : 'hiragana';
    };
    return createProductionPolicy(track, { plan, sound: SOUND })(items, rng);
  };
}

const HIRAGANA_P7 = createProductionPolicy();
const HIRAGANA_PLAN = createProductionPolicy('hiragana', { plan: true, sound: SOUND });

const lines = (header: readonly string[], rows: readonly (readonly string[])[]): string =>
  [
    `| ${header.join(' | ')} |`,
    `|${' --- |'.repeat(header.length)}`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');

function quantile(values: readonly number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return Number.NaN;
  const pos = (sorted.length - 1) * q;
  const lo = sorted[Math.floor(pos)] ?? Number.NaN;
  const hi = sorted[Math.ceil(pos)] ?? lo;
  return lo + (hi - lo) * (pos - Math.floor(pos));
}

const median = (values: readonly number[]): number => quantile(values, 0.5);
const pct = (v: number): string => `${(100 * v).toFixed(1)}%`;

function reached(runs: readonly RunResult[], pick: (r: RunResult) => number | undefined): string {
  const days = runs.flatMap((r) => {
    const v = pick(r);
    return v === undefined ? [] : [v];
  });
  if (days.length === 0) return 'never';
  const share = Math.round((100 * days.length) / runs.length);
  return `${median(days).toFixed(0)}${share < 100 ? ` (${share}%)` : ''}`;
}

function play(
  factory: PolicyFactory,
  reference: ReferenceParams,
  days: number,
  seeds: number,
  options: SimOptions = {},
): RunResult[] {
  return Array.from({ length: seeds }, (_, seed) =>
    simulate(factory, 'beginner', seed + 1, days, reference, options),
  );
}

const failures: string[] = [];
const check = (name: string, ok: boolean, value: string): void => {
  console.log(`- ${ok ? 'met' : 'MISSED'}: ${name} (${value})`);
  if (!ok) failures.push(name);
};

const WITH_SLIPS: ReferenceParams = { ...REFERENCE, slip: SLIP };

if (SOUND) console.log('\nEvery sound is heard: the production plan asks by ear too.');

if (want('main')) {
  const cases: readonly (readonly [string, PolicyFactory, ReferenceParams, SimOptions])[] = [
    ['hiragana, P7 (no words)', HIRAGANA_P7, REFERENCE, {}],
    ['hiragana, production plan', HIRAGANA_PLAN, WITH_SLIPS, {}],
    ['both tracks, P7 (no words)', following(false), REFERENCE, { tracks: 'both' }],
    ['both tracks, production plan', following(true), WITH_SLIPS, { tracks: 'both' }],
  ];
  const rows = cases.map(([name, factory, reference, options]) => {
    const runs = play(factory, reference, DAYS, SEEDS, options);
    const words = runs.map((r) => (r.tasks === 0 ? 0 : r.words / r.tasks));
    const right = runs.flatMap((r) => (r.words === 0 ? [] : [r.wordsOk / r.words]));
    const row = [
      name,
      reached(runs, (r) => r.readsBasicDay),
      reached(runs, (r) => r.readsTrackDay),
      reached(runs, (r) => r.unlockedBasicDay),
      pct(median(runs.map((r) => r.reviewRetention))),
      median(runs.map((r) => r.reviews)).toFixed(0),
      pct(median(runs.map((r) => r.nextDay))),
      median(runs.map((r) => r.minutesPerDay)).toFixed(1),
      median(runs.map((r) => (r.sessions === 0 ? 0 : r.tasks / r.sessions))).toFixed(1),
      pct(median(words)),
      right.length === 0 ? '—' : pct(median(right)),
      reached(runs, (r) => r.firstWordSession),
      median(runs.map((r) => r.known[13] ?? 0)).toFixed(1),
      median(runs.map((r) => r.afterBreak[1])).toFixed(1),
    ];
    if (name === 'hiragana, production plan') {
      const day = median(runs.map((r) => r.readsBasicDay ?? DAYS + 1));
      const retention = median(runs.map((r) => r.reviewRetention));
      const minutes = median(runs.map((r) => r.minutesPerDay));
      // ADR 131: day 13 (day 8 before it); a recall before its step no longer learns a kana.
      check('the beginner reads the 46 basic hiragana by day 13', day <= 13, `median day ${day}`);
      check('review retention of at least 90%', retention >= 0.9, pct(retention));
      check('at most 10 minutes a day over days 1–14', minutes <= 10, `${minutes.toFixed(1)} min`);
    }
    return row;
  });
  console.log(
    `\n## Production plan\n\n${SEEDS} beginners, ${DAYS} days, the reference learner with ${100 * SLIP}% slips on the plan and none in the P7 rows (medians). "Both tracks": katakana once the 46 basic hiragana are learned.\n`,
  );
  console.log(
    lines(
      [
        'case',
        'reads 46 basic, day',
        'reads 104, day',
        'basic unlocked, day',
        'review retention',
        'reviews',
        'next-day recall',
        'min/day, days 1–14',
        'tasks a session',
        'words, share of tasks',
        'words read right',
        'first word, session',
        'known, day 14',
        'known after the break',
      ],
      rows,
    ),
  );
}

if (want('forecast')) {
  const share = (outcomes: readonly Outcome[], ok: (o: Outcome) => boolean): number =>
    Math.round((100 * outcomes.filter(ok).length) / outcomes.length);
  const stats = (outcomes: readonly Outcome[]): { abs: number; bias: number; within: number } => ({
    abs: median(outcomes.map((o) => Math.abs(o.forecast - o.actual))),
    bias: median(outcomes.map((o) => o.forecast - o.actual)),
    within: share(outcomes, (o) => Math.abs(o.forecast - o.actual) <= 1),
  });
  const cases: readonly (readonly [string, PolicyFactory, SimOptions])[] = [
    ['hiragana', HIRAGANA_PLAN, {}],
    ['both tracks', following(true), { tracks: 'both' }],
  ];
  const rows = cases.flatMap(([name, factory, options]) => {
    const runs = play(factory, WITH_SLIPS, FORECAST_DAYS, SEEDS, {
      ...options,
      forward: 1,
      daily: true,
    });
    return (['forward, observed', 'forward, corrected'] as const).map((column) => {
      const outcomes = runs.flatMap((r) => r.forecasts[column].row);
      const { abs, bias, within } = stats(outcomes);
      if (column === 'forward, corrected') {
        check(
          `the forecast of the next row, shown, off by at most 1 session (${name})`,
          abs <= 1,
          `median error ${abs}, bias ${bias}, within ±1 ${within}%`,
        );
      }
      return [
        name,
        column === 'forward, observed' ? 'raw' : 'shown',
        String(outcomes.length),
        String(abs),
        String(bias),
        `${within}%`,
      ];
    });
  });
  console.log(
    `\n## Forecast\n\nThe forecast of the next row on the production plan, ${SEEDS} beginners, ${FORECAST_DAYS} days, made at the first session of each day. "Raw" is the median the history keeps; "shown" is the one the app shows after the history's correction.\n`,
  );
  console.log(
    lines(
      ['track', 'forecast', 'forecasts', 'median error', 'median bias', 'within ±1 session'],
      rows,
    ),
  );
}

if (want('slow')) {
  const LEARNERS: readonly (readonly [string, ReferenceParams])[] = [
    ['reference', REFERENCE],
    ['recallGain ×0.5', { ...REFERENCE, recallGain: REFERENCE.recallGain * 0.5 }],
    ['gainExponent ×1.5', { ...REFERENCE, gainExponent: REFERENCE.gainExponent * 1.5 }],
    ['lapseKeep ×0.5', { ...REFERENCE, lapseKeep: REFERENCE.lapseKeep * 0.5 }],
    ['recallGain ×1.5', { ...REFERENCE, recallGain: REFERENCE.recallGain * 1.5 }],
  ];
  const cell = (runs: readonly RunResult[]): { text: string; retention: number } => {
    const day = median(runs.map((r) => r.readsBasicDay ?? SLOW_DAYS + 1));
    const retention = median(runs.map((r) => r.reviewRetention));
    const minutes = median(runs.map((r) => r.minutesPerDay));
    return {
      text: `${day > SLOW_DAYS ? `>${SLOW_DAYS}` : day} / ${(100 * retention).toFixed(1)}% / ${minutes.toFixed(1)}`,
      retention,
    };
  };
  const rows = LEARNERS.map(([name, reference]) => {
    const before = cell(play(HIRAGANA_P7, reference, SLOW_DAYS, SLOW_SEEDS));
    const after = cell(play(HIRAGANA_PLAN, { ...reference, slip: SLIP }, SLOW_DAYS, SLOW_SEEDS));
    const delta = 100 * (after.retention - before.retention);
    if (name !== 'reference') {
      // ADR 131: 3 points (2 before it).
      check(
        `the learner "${name}" at most 3 points under its P7 retention`,
        delta >= -3,
        `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} points`,
      );
    }
    return [name, before.text, after.text, `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`];
  });
  console.log(
    `\n## Slower learners\n\n${SLOW_SEEDS} beginners, ${SLOW_DAYS} days. Cells: day the basic 46 are read / review retention / min a day (medians). "P7" is the production model without words, as P7's table; the plan has ${100 * SLIP}% slips.\n`,
  );
  console.log(lines(['reference learner', 'P7', 'production plan', 'retention, points'], rows));
}

if (PART === undefined) {
  console.log(`\n## Lines of D19\n`);
  console.log(
    failures.length === 0
      ? 'Every line is met.'
      : `${failures.length} line(s) missed: ${failures.join('; ')}.`,
  );
}
