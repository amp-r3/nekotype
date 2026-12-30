import { trackItems } from '@nekotype/model';
import type { ModelState } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { REFERENCE } from './learner';
import { createProductionPolicy } from './policies/production';
import { simulate } from './run';
import type { RunResult, SimOptions } from './run';

/**
 * The listening tasks of P10 (docs/spec/phases.md, "Acceptance" 3): the production plan with every
 * sound heard, a listening task answered as a recognition. `run p10` prints the tables and the lines
 * of P9 with the sound first (`p9.ts` with `SOUND=1`), then these: the listening tasks a session, with
 * their lines, and without a line the difficulty of the kana (O10) and one sitting a day (O23).
 * `SEEDS` (50) and `DIFFICULTY_SEEDS` (30) change the sizes.
 */

const SEEDS = Number(process.env['SEEDS'] ?? 50);
const DIFFICULTY_SEEDS = Number(process.env['DIFFICULTY_SEEDS'] ?? 30);
const DAYS = 30;
const DIFFICULTY_DAYS = 90;
/** The difficulty from which O10 calls a kana hard. */
const HARD = 9;
/** Part 3, table 5, as `p9.ts`. */
const LEARNER = { ...REFERENCE, slip: 0.03 };
/** The least mean of listening tasks a session. */
const LISTENINGS = 2;

const BASIC_HIRAGANA = trackItems('hiragana')
  .filter((item) => item.category === 'basic')
  .map((item) => item.key);

/** The learner of `p9.ts` who takes the katakana suggestion: a function for one run. */
function following(): (state: ModelState) => Track {
  let katakana = false;
  return (state) => {
    katakana ||= BASIC_HIRAGANA.every((key) => state.items.get(key)?.phase === 'learned');
    return katakana ? 'katakana' : 'hiragana';
  };
}

const both = (sound: boolean, days: number, seeds: number, options: SimOptions = {}): RunResult[] =>
  Array.from({ length: seeds }, (_, seed) =>
    simulate(
      createProductionPolicy(following(), { plan: true, sound }),
      'beginner',
      seed + 1,
      days,
      LEARNER,
      { tracks: 'both', ...options },
    ),
  );

const hiragana = (options: SimOptions = {}): RunResult[] =>
  Array.from({ length: SEEDS }, (_, seed) =>
    simulate(
      createProductionPolicy('hiragana', { plan: true, sound: true }),
      'beginner',
      seed + 1,
      DAYS,
      LEARNER,
      options,
    ),
  );

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return ((sorted[Math.floor(mid)] ?? Number.NaN) + (sorted[Math.ceil(mid) - 1] ?? Number.NaN)) / 2;
}

/** The mean of listening tasks a session over the days `from` to `to` (from 1) of all the runs. */
function perSession(runs: readonly RunResult[], from: number, to: number): number {
  const days = runs.flatMap((run) => run.load.slice(from - 1, to));
  return sum(days.map((day) => day.listenings)) / sum(days.map((day) => day.sessions));
}

const lines = (header: readonly string[], rows: readonly (readonly string[])[]): string =>
  [
    `| ${header.join(' | ')} |`,
    `|${' --- |'.repeat(header.length)}`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');

const failures: string[] = [];
const check = (name: string, value: number): void => {
  const ok = value >= LISTENINGS;
  console.log(`- ${ok ? 'met' : 'MISSED'}: ${name} (${value.toFixed(2)})`);
  if (!ok) failures.push(name);
};

const ONE_SITTING: SimOptions = { sittings: () => [8] };

const cases: readonly (readonly [string, readonly RunResult[], boolean])[] = [
  ['hiragana, two sittings a day', hiragana(), true],
  ['both tracks, two sittings a day', both(true, DAYS, SEEDS), true],
  ['hiragana, one sitting a day', hiragana(ONE_SITTING), false],
  ['both tracks, one sitting a day', both(true, DAYS, SEEDS, ONE_SITTING), false],
];
console.log(
  `\n## Listening tasks\n\n${SEEDS} beginners, ${DAYS} days, every sound heard. The mean of listening tasks a session.\n`,
);
console.log(
  lines(
    ['case', 'days 1–30', 'days 14–30', 'sessions, median'],
    cases.map(([name, runs]) => [
      name,
      perSession(runs, 1, DAYS).toFixed(2),
      perSession(runs, 14, DAYS).toFixed(2),
      median(runs.map((run) => run.sessions)).toFixed(0),
    ]),
  ),
);

const difficulty = [false, true].map((sound) => {
  const runs = both(sound, DIFFICULTY_DAYS, DIFFICULTY_SEEDS);
  const kana = runs.flatMap((run) => run.difficulties);
  return [
    sound ? 'with listening' : 'without',
    median(kana).toFixed(2),
    `${((100 * kana.filter((d) => d >= HARD).length) / kana.length).toFixed(1)}%`,
    median(runs.map((run) => run.reviews)).toFixed(0),
    `${(100 * median(runs.map((run) => run.reviewRetention))).toFixed(1)}%`,
  ];
});
console.log(
  `\n## Difficulty (O10)\n\n${DIFFICULTY_SEEDS} beginners, both tracks, ${DIFFICULTY_DAYS} days.\n`,
);
console.log(
  lines(['plan', 'median difficulty', `${HARD} or more`, 'reviews, median', 'right'], difficulty),
);

console.log('\n## Lines of acceptance 3\n');
for (const [name, runs, line] of cases) {
  if (!line) continue;
  check(
    `at least ${LISTENINGS} listening tasks a session, ${name}, days 1–30`,
    perSession(runs, 1, DAYS),
  );
  check(`the same, days 14–30`, perSession(runs, 14, DAYS));
}
console.log(
  failures.length === 0
    ? '\nEvery line is met.'
    : `\n${failures.length} line(s) missed: ${failures.join('; ')}.`,
);
