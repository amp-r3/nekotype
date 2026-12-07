import { REFERENCE } from './learner';
import type { Profile, ReferenceParams } from './learner';
import type { PlacementOptions } from './placement';
import { createProductionPolicy } from './policies/production';
import { simulate } from './run';
import type { PlacementRun, RunResult } from './run';

/**
 * The acceptance run of P11 (P11 plan, D4): the placement test before day 1 on
 * `createPlacementPlan`, then the production plan, for each prior memory. 3% slips, `typos` 0,
 * `motor` 1 and `continues` 0 unless a line says otherwise. The lines are checked at the end; the
 * rest is printed without one. `SEEDS` (30) and `DAYS` (30) change the sizes.
 */

const SEEDS = Number(process.env['SEEDS'] ?? 30);
const DAYS = Number(process.env['DAYS'] ?? 30);
/** Part 3, table 5, as `p9.ts`. */
const SLIP = 0.03;
const WITH_SLIPS: ReferenceParams = { ...REFERENCE, slip: SLIP };
/** The kana of the hiragana track. */
const HIRAGANA_KANA = 104;

const PROFILES: readonly Profile[] = [
  'knower',
  'basic',
  'fading',
  'rusty',
  'forgot',
  'patchy',
  'holes',
  'beginner',
];

const DEFAULTS: PlacementOptions = { track: 'hiragana', typos: 0, motor: 1, continues: 0 };

const memo = new Map<string, readonly RunResult[]>();

/** `SEEDS` runs of `profile` with the test of `over` (the defaults otherwise), memoized. */
function play(profile: Profile, over: Partial<PlacementOptions> = {}): readonly RunResult[] {
  const placement = { ...DEFAULTS, ...over };
  const id = `${profile} ${JSON.stringify(placement)}`;
  const known = memo.get(id);
  if (known !== undefined) return known;
  const tracks = placement.track === 'katakana' ? 'both' : 'hiragana';
  const runs = Array.from({ length: SEEDS }, (_, seed) =>
    simulate(
      createProductionPolicy(placement.track, { plan: true }),
      profile,
      seed + 1,
      DAYS,
      WITH_SLIPS,
      { tracks, placement },
    ),
  );
  memo.set(id, runs);
  return runs;
}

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
const mean = (values: readonly number[]): number =>
  values.length === 0 ? Number.NaN : values.reduce((a, b) => a + b, 0) / values.length;

function testOf(run: RunResult): PlacementRun {
  if (run.placement === undefined) throw new Error('a run without its test');
  return run.placement;
}

/** The median over the runs of a figure of the test. */
const ofTest = (runs: readonly RunResult[], pick: (t: PlacementRun) => number): number =>
  median(runs.map((run) => pick(testOf(run))));

const seconds = (runs: readonly RunResult[]): number => ofTest(runs, (t) => t.ms) / 1000;

const lines = (header: readonly string[], rows: readonly (readonly string[])[]): string =>
  [
    `| ${header.join(' | ')} |`,
    `|${' --- |'.repeat(header.length)}`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');

const failures: string[] = [];
const check = (name: string, ok: boolean, value: string): void => {
  console.log(`- ${ok ? 'met' : 'MISSED'}: ${name} (${value})`);
  if (!ok) failures.push(name);
};

/** The columns of a case: the test, the placements and what followed. */
function row(name: string, runs: readonly RunResult[]): string[] {
  const difficulties = runs.flatMap((run) => testOf(run).difficulties);
  const hard = difficulties.filter((d) => d >= 8).length;
  return [
    name,
    `${seconds(runs).toFixed(0)} (${(
      quantile(
        runs.map((r) => testOf(r).ms),
        0.9,
      ) / 1000
    ).toFixed(0)})`,
    ofTest(runs, (t) => t.rows).toFixed(0),
    ofTest(runs, (t) => t.known).toFixed(0),
    ofTest(runs, (t) => t.placed).toFixed(0),
    ofTest(runs, (t) => t.falsePlacements).toFixed(0),
    ofTest(runs, (t) => t.knownAsNew).toFixed(0),
    pct(median(runs.map((r) => r.reviewRetention))),
    median(runs.map((r) => r.reviews)).toFixed(0),
    median(runs.map((r) => r.minutesPerDay)).toFixed(1),
    difficulties.length === 0 ? '—' : mean(difficulties).toFixed(2),
    difficulties.length === 0 ? '—' : pct(hard / difficulties.length),
  ];
}

const HEADER = [
  'case',
  'test s (p90)',
  'rows',
  'known before',
  'placed',
  'false placements',
  'known met as new',
  'review retention',
  'reviews',
  'min/day, days 1–14',
  'placed difficulty, mean',
  'placed at 8+',
];

console.log(
  `## Placement\n\n${SEEDS} learners a case, ${DAYS} days on the production plan, the reference learner with ${100 * SLIP}% slips; the test before day 1 (medians; the difficulty is the model's at the end, over every run). Hiragana, \`typos\` 0, \`motor\` 1 and \`continues\` 0 unless the case says otherwise.\n`,
);
console.log(
  lines(HEADER, [
    ...PROFILES.map((profile) => row(profile, play(profile))),
    row('knower, katakana', play('knower', { track: 'katakana' })),
    row('knower, typos 0.05', play('knower', { typos: 0.05 })),
    row('knower, typos 0.1', play('knower', { typos: 0.1 })),
    row('knower, motor 1.6', play('knower', { motor: 1.6 })),
    row('knower, motor 2.5', play('knower', { motor: 2.5 })),
    row('patchy, continues 1', play('patchy', { continues: 1 })),
  ]),
);

console.log(
  `\n## The first week\n\nEach cell: the reviews waiting in the morning / the reviews of the day / its minutes (medians).\n`,
);
console.log(
  lines(
    ['profile', ...Array.from({ length: 7 }, (_, i) => `day ${i + 1}`)],
    PROFILES.map((profile) => {
      const runs = play(profile);
      return [
        profile,
        ...Array.from({ length: 7 }, (_, day) => {
          const at = (pick: (r: RunResult) => number): number => median(runs.map(pick));
          const waiting = at((r) => r.load[day]?.waiting ?? 0);
          const reviews = at((r) => r.load[day]?.reviews ?? 0);
          const minutes = at((r) => r.load[day]?.minutes ?? 0);
          return `${waiting.toFixed(0)} / ${reviews.toFixed(0)} / ${minutes.toFixed(1)}`;
        }),
      ];
    }),
  ),
);

console.log(`\n## Lines of D4\n`);

{
  const runs = play('knower');
  const s = seconds(runs);
  const placed = ofTest(runs, (t) => t.placed);
  const asNew = ofTest(runs, (t) => t.knownAsNew);
  check('knower, hiragana: the test takes at most 180 s', s <= 180, `${s.toFixed(0)} s`);
  check(
    `knower, hiragana: at least 95 of ${HIRAGANA_KANA} kana placed`,
    placed >= 95,
    placed.toFixed(0),
  );
  check('knower, hiragana: at most 5 known kana met as new', asNew <= 5, asNew.toFixed(0));
}
{
  const asNew = ofTest(play('knower', { typos: 0.05 }), (t) => t.knownAsNew);
  check(
    'knower, hiragana, typos 0.05: at most 5 known kana met as new',
    asNew <= 5,
    asNew.toFixed(0),
  );
}
{
  const s = seconds(play('knower', { track: 'katakana' }));
  check('knower, katakana: the test takes at most 180 s', s <= 180, `${s.toFixed(0)} s`);
}
for (const profile of PROFILES) {
  const retention = median(play(profile).map((r) => r.reviewRetention));
  check(`${profile}, hiragana: review retention of at least 90%`, retention >= 0.9, pct(retention));
}
{
  const runs = play('knower', { typos: 0.1 });
  console.log(
    `- no line: knower, hiragana, typos 0.1: ${seconds(runs).toFixed(0)} s, ${ofTest(runs, (t) => t.placed).toFixed(0)} placed, ${ofTest(runs, (t) => t.knownAsNew).toFixed(0)} known kana met as new`,
  );
}

console.log(
  failures.length === 0
    ? '\nEvery line is met.'
    : `\n${failures.length} line(s) missed: ${failures.join('; ')}.`,
);
