import { trackItems } from '@nekotype/model';
import type { ModelState } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { DAY_MS, REFERENCE } from './learner';
import type { Profile } from './learner';
import { MEANING_REFERENCE } from './meaning-learner';
import type { MeaningParams } from './meaning-learner';
import type { MeaningDay } from './meaning-run';
import { setMeanings } from './meanings';
import { createProductionPolicy } from './policies/production';
import { WORD_RULES } from './policies/word-rules';
import type { WordRules } from './policies/word-rules';
import { simulate } from './run';
import type { RunResult, SimOptions } from './run';

/**
 * The acceptance run of the word session of P13 (docs/spec/phases.md, "Acceptance"): the production
 * session plan for the kana, the rules of docs/spec/learning-words.md for the words, and a
 * reference memory of the meanings. `PART=main|memory|rules|kana` prints one table, so that the
 * parts can run side by side; without it all are printed. `SEEDS` (4) and `DAYS` (200) change the sizes.
 */

const PART = process.env['PART'];
const want = (part: string): boolean => PART === undefined || PART === part;
const SEEDS = Number(process.env['SEEDS'] ?? 4);
const DAYS = Number(process.env['DAYS'] ?? 200);
const KANA = { ...REFERENCE, slip: 0.03 };
const LIST = setMeanings();

const keysOf = (track: Track, basic: boolean): readonly LearnKanaKey[] =>
  trackItems(track)
    .filter((item) => !basic || item.category === 'basic')
    .map((item) => item.key);

/** Katakana `days` after every kana of `keys` is learned. */
function katakanaAfter(
  keys: readonly LearnKanaKey[],
  days: number,
): (state: ModelState, now: number) => Track {
  let learnedAt: number | undefined;
  return (state, now) => {
    if (keys.every((key) => state.items.get(key)?.phase === 'learned')) learnedAt ??= now;
    return learnedAt !== undefined && now - learnedAt >= days * DAY_MS ? 'katakana' : 'hiragana';
  };
}

interface Path {
  readonly name: string;
  readonly profile: Profile;
  readonly track: () => Track | ((state: ModelState, now: number) => Track);
  readonly options: SimOptions;
}

const BOTH: SimOptions = { tracks: 'both' };
const AT_BASIC: Path = {
  name: 'katakana at 46 hiragana',
  profile: 'beginner',
  track: () => katakanaAfter(keysOf('hiragana', true), 0),
  options: BOTH,
};
const MONTH: Path = {
  name: 'a month of words between',
  profile: 'beginner',
  track: () => katakanaAfter(keysOf('hiragana', false), 30),
  options: BOTH,
};
const PATHS: readonly Path[] = [
  AT_BASIC,
  {
    name: 'katakana after all hiragana',
    profile: 'beginner',
    track: () => katakanaAfter(keysOf('hiragana', false), 0),
    options: BOTH,
  },
  MONTH,
  {
    name: 'hiragana placed by the test',
    profile: 'knower',
    track: () => 'hiragana',
    options: { placement: { track: 'hiragana', typos: 0, motor: 1, continues: 0 } },
  },
];

interface Setup {
  readonly rules?: Partial<WordRules>;
  readonly memory?: Partial<MeaningParams>;
  readonly within?: boolean;
  /** No word session at all. */
  readonly off?: boolean;
}

function play(path: Path, setup: Setup = {}): readonly RunResult[] {
  const rules = { ...WORD_RULES, ...setup.rules };
  const params = { ...MEANING_REFERENCE, ...setup.memory };
  const meanings = { list: LIST, params, within: setup.within === true };
  return Array.from({ length: SEEDS }, (_, seed) => {
    const factory = createProductionPolicy(path.track(), {
      plan: true,
      ...(setup.off === true ? {} : { meanings: { list: LIST, rules } }),
    });
    const options = setup.off === true ? path.options : { ...path.options, meanings };
    return simulate(factory, path.profile, seed + 1, DAYS, KANA, options);
  });
}

const sum = (days: readonly MeaningDay[], pick: (day: MeaningDay) => number): number =>
  days.reduce((total, day) => total + pick(day), 0);
const ratio = (a: number, b: number): number => (b === 0 ? Number.NaN : a / b);
const pct = (v: number): string => (Number.isNaN(v) ? '—' : `${(100 * v).toFixed(1)}%`);
const num = (v: number, digits = 1): string => (Number.isNaN(v) ? '—' : v.toFixed(digits));
const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return ((sorted[Math.floor(mid)] ?? Number.NaN) + (sorted[Math.ceil(mid) - 1] ?? Number.NaN)) / 2;
};

/** The day (from 1) the last word that can come was introduced, and the day all were learned once. */
function ends(run: RunResult): { readonly introduced: number; readonly learned: number } {
  const days = run.meaningDays;
  const left = days.at(-1)?.freshLeft ?? 0;
  const most = Math.max(...days.map((day) => day.learnedTotal));
  return {
    introduced: days.findIndex((day) => day.freshLeft === left) + 1,
    learned: days.findIndex((day) => day.learnedTotal >= 0.95 * most) + 1,
  };
}

interface Figures {
  readonly right: number;
  readonly recalled: number;
  readonly kana: number;
  readonly first: number;
  readonly guess: number;
  readonly guessEnd: number;
  readonly notKnown: number;
  readonly late: number;
  readonly mostNew: number;
  readonly minutesNew: number;
  readonly minutesAfter: number;
  readonly longest: number;
  readonly idle: number;
  readonly introduced: number;
  readonly learned: number;
  readonly unmet: number;
}

function figures(runs: readonly RunResult[]): Figures {
  const all = runs.flatMap((run) => run.meaningDays);
  // From the first word on, as the days before it have no word session.
  const active = runs.flatMap((run) => {
    const from = run.meaningDays.findIndex((day) => day.tasks > 0);
    return run.meaningDays.slice(from).filter((day) => day.practised);
  });
  const until = runs.flatMap((run) =>
    run.meaningDays.slice(0, ends(run).introduced).filter((day) => day.practised),
  );
  const after = runs.flatMap((run) => run.meaningDays.slice(ends(run).introduced));
  const minutes = (days: readonly MeaningDay[]): number =>
    ratio(
      sum(days, (d) => d.minutes),
      days.length,
    );
  return {
    right: ratio(
      sum(all, (d) => d.reviewsRight),
      sum(all, (d) => d.reviews),
    ),
    recalled: ratio(
      sum(all, (d) => d.reviewsRecalled),
      sum(all, (d) => d.reviews),
    ),
    kana: median(runs.map((run) => run.reviewRetention)),
    first: ratio(
      sum(all, (d) => d.firstRight),
      sum(all, (d) => d.firstChecks),
    ),
    guess: ratio(
      sum(until, (d) => d.guess),
      sum(until, (d) => d.checks),
    ),
    guessEnd: ratio(
      sum(after, (d) => d.guess),
      sum(after, (d) => d.checks),
    ),
    notKnown: ratio(
      sum(all, (d) => d.notKnown),
      sum(all, (d) => d.learned),
    ),
    late: ratio(
      sum(all, (d) => d.late),
      sum(all, (d) => d.checks),
    ),
    mostNew: Math.max(...all.map((d) => d.introduced)),
    minutesNew: minutes(active.filter((d) => d.newKana)),
    minutesAfter: minutes(until.filter((d) => !d.newKana)),
    longest: Math.max(...all.map((d) => d.minutes)),
    idle: until.filter((d) => !d.newKana && d.tasks === 0 && d.kanaTasks === 0).length,
    introduced: median(runs.map((run) => ends(run).introduced)),
    learned: median(runs.map((run) => ends(run).learned)),
    unmet: median(runs.map((run) => run.meaningDays.at(-1)?.freshLeft ?? 0)),
  };
}

const COLUMNS: readonly (readonly [string, (f: Figures) => string])[] = [
  ['reviews right', (f) => pct(f.right)],
  ['truly recalled', (f) => pct(f.recalled)],
  ['first check right', (f) => pct(f.first)],
  ['learned, not known', (f) => pct(f.notKnown)],
  ['guess, before / after the last word', (f) => `${pct(f.guess)} / ${pct(f.guessEnd)}`],
  ['late, days', (f) => num(f.late, 2)],
  ['most new in a day', (f) => String(f.mostNew)],
  ['min a day, new kana / after', (f) => `${num(f.minutesNew)} / ${num(f.minutesAfter)}`],
  ['longest day, min', (f) => num(f.longest)],
  ['last word met / 95% learned, day', (f) => `${num(f.introduced, 0)} / ${num(f.learned, 0)}`],
  ['words never met', (f) => num(f.unmet, 0)],
];

const table = (header: readonly string[], rows: readonly (readonly string[])[]): string =>
  [
    `| ${header.join(' | ')} |`,
    `|${' --- |'.repeat(header.length)}`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
const report = (cases: readonly (readonly [string, Figures])[]): void => {
  console.log(
    table(
      ['case', ...COLUMNS.map(([name]) => name)],
      cases.map(([name, f]) => [name, ...COLUMNS.map(([, cell]) => cell(f))]),
    ),
  );
};

const failures: string[] = [];
const check = (name: string, ok: boolean, value: string): void => {
  console.log(`- ${ok ? 'met' : 'MISSED'}: ${name} (${value})`);
  if (!ok) failures.push(name);
};

if (want('main')) {
  console.log(`\n## The lines\n\n${SEEDS} learners a path, ${DAYS} days, two sittings a day.\n`);
  const cases = PATHS.map((path) => [path.name, figures(play(path))] as const);
  report(cases);
  console.log('');
  for (const [name, f] of cases) {
    check(`${name}: 90% of the reviews of words right`, f.right >= 0.9, pct(f.right));
    check(`${name}: 90% of the reviews of kana right`, f.kana >= 0.9, pct(f.kana));
    const guess = Math.max(f.guess, Number.isNaN(f.guessEnd) ? 0 : f.guessEnd);
    check(`${name}: a chance of at most 40% to guess`, guess <= 0.4, pct(guess));
    check(`${name}: at most 5% learned, not known`, f.notKnown <= 0.05, pct(f.notKnown));
    check(`${name}: at most half a day late`, f.late <= 0.5, num(f.late, 2));
    check(`${name}: at most 6 new words a day`, f.mostNew <= 6, String(f.mostNew));
    if (!Number.isNaN(f.minutesNew)) {
      check(`${name}: at most 3 min a day with new kana`, f.minutesNew <= 3, num(f.minutesNew));
    }
    if (!Number.isNaN(f.minutesAfter)) {
      check(`${name}: at most 7 min a day after it`, f.minutesAfter <= 7, num(f.minutesAfter));
    }
    check(`${name}: something to do every day`, f.idle === 0, `${f.idle} days with nothing`);
  }
}

if (want('memory')) {
  const cases: readonly (readonly [string, Partial<MeaningParams>])[] = [
    ['shown once lasts 0.5 days', { firstStability: 0.5 }],
    ['shown once lasts 2.5 days', { firstStability: 2.5 }],
    ['gain ×0.5', { memory: { ...REFERENCE, recallGain: REFERENCE.recallGain / 2 } }],
    ['never says "I don\'t know"', { honest: 0 }],
    ['always says it', { honest: 1 }],
    ['no clear katakana word', { clear: 0 }],
    ['80% of them clear (English)', { clear: 0.8 }],
  ];
  console.log(`\n## Other memories\n\nThe path "${AT_BASIC.name}".\n`);
  report(cases.map(([name, memory]) => [name, figures(play(AT_BASIC, { memory }))]));
}

if (want('rules')) {
  const cases: readonly (readonly [string, Partial<WordRules>])[] = [
    ['the rules of the spec', {}],
    ['a right answer is "good"', { grade: 3 }],
    ['"good", due at 95% of recall', { grade: 3, retention: 0.95 }],
    ['learned at 3 right checks', { learnedAt: 3 }],
    ['the last check 2 days later', { lastGap: 2 }],
    ['new words not asked in the round', { askNew: false }],
    ['no spare meanings', { spares: false }],
    ['2 and 6 new words a day', { newADay: [2, 6] }],
    ['3 and 8 new words a day', { newADay: [3, 8] }],
  ];
  console.log(`\n## Other rules\n\nThe path "${AT_BASIC.name}".\n`);
  report(cases.map(([name, rules]) => [name, figures(play(AT_BASIC, { rules }))]));
}

if (want('kana')) {
  const cases: readonly (readonly [string, Setup])[] = [
    ['no word session', { off: true }],
    ['words on top of the sitting', {}],
    ['words inside the same 5 minutes', { within: true }],
  ];
  console.log(`\n## What the words cost the kana\n\nThe path "${AT_BASIC.name}" (medians).\n`);
  const day = (runs: readonly RunResult[], pick: (r: RunResult) => number | undefined): string =>
    num(median(runs.map((r) => pick(r) ?? DAYS + 1)), 0);
  console.log(
    table(
      [
        'case',
        'reads 46 hiragana, day',
        'reads 46 katakana, day',
        'reads all, day',
        'reviews right',
      ],
      cases.map(([name, setup]) => {
        const runs = play(AT_BASIC, setup);
        return [
          name,
          day(runs, (r) => r.readsBasicDay),
          day(runs, (r) => r.readsKatakanaDay),
          day(runs, (r) => r.readsTrackDay),
          pct(median(runs.map((r) => r.reviewRetention))),
        ];
      }),
    ),
  );
}

if (failures.length > 0) console.log(`\n${failures.length} line(s) missed.`);
