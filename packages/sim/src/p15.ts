import { readFileSync } from 'node:fs';
import { trackItems } from '@nekotype/model';
import type { ModelState } from '@nekotype/model';
import { isSentenceOpen, sentenceEntry } from '@nekotype/model/session';
import type { SentenceEntry } from '@nekotype/model/session';
import { isObject } from '@nekotype/shared/runtime';
import type { Track } from '@nekotype/shared/types';
import { DAY_MS, REFERENCE } from './learner';
import { MEANING_REFERENCE } from './meaning-learner';
import { readSet } from './meanings';
import { createProductionPolicy } from './policies/production';
import { simulate } from './run';

/**
 * The days the sentences of P15 open (docs/spec/p15-spec.md, "Acceptance" 2): the production
 * session plan, fold and word session on a beginner who starts from zero and selects katakana once
 * the 46 basic hiragana are learned. `SEEDS` (8) and `DAYS` (140) change the sizes.
 */

const SEEDS = Number(process.env['SEEDS'] ?? 8);
const DAYS = Number(process.env['DAYS'] ?? 140);
const CHUNK = new URL(
  '../../../apps/web/src/entities/prompt/content/kana-sentences.json',
  import.meta.url,
);
const { set, meanings: list } = readSet();

/** The rows of the committed chunk, in the order they open. */
function readSentences(): readonly SentenceEntry[] {
  const data: unknown = JSON.parse(readFileSync(CHUNK, 'utf8'));
  if (!Array.isArray(data)) throw new Error('the chunk of the sentences is not an array');
  return data.map((row: unknown): SentenceEntry => {
    const text = isObject(row) ? row['text'] : undefined;
    const words = isObject(row) ? row['words'] : undefined;
    const entry =
      typeof text === 'string' && Array.isArray(words)
        ? sentenceEntry(
            text,
            words.filter((word) => typeof word === 'string'),
          )
        : null;
    if (entry === null) throw new Error(`a row cannot be read: ${JSON.stringify(row)}`);
    return entry;
  });
}

const sentences = readSentences();
const basic = trackItems('hiragana')
  .filter((item) => item.category === 'basic')
  .map((item) => item.key);

/**
 * The days (from 1) on which one learner's sentences opened, the earliest first. A sentence is
 * looked at when a session is planned, a kana session or a word session.
 */
function play(seed: number): readonly number[] {
  const opened = new Map<SentenceEntry, number>();
  let katakana = false;
  const track = (state: ModelState, now: number): Track => {
    for (const sentence of sentences) {
      if (!opened.has(sentence) && isSentenceOpen(state, sentence, now)) {
        opened.set(sentence, Math.floor(now / DAY_MS) + 1);
      }
    }
    katakana ||= basic.every((key) => state.items.get(key)?.phase === 'learned');
    return katakana ? 'katakana' : 'hiragana';
  };
  const factory = createProductionPolicy(track, { plan: true, meanings: set });
  simulate(
    factory,
    'beginner',
    seed,
    DAYS,
    { ...REFERENCE, slip: 0.03 },
    { tracks: 'both', meanings: { list, params: MEANING_REFERENCE } },
  );
  return [...opened.values()].sort((a, b) => a - b);
}

const runs = Array.from({ length: SEEDS }, (_, i) => play(i + 1));

/** The days of the `n`-th sentence to open, by seed; `Infinity` when it never did. */
const daysOf = (n: number): readonly number[] => runs.map((run) => run[n - 1] ?? Infinity);
const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  return ((sorted[Math.floor(mid)] ?? Infinity) + (sorted[Math.ceil(mid) - 1] ?? Infinity)) / 2;
};
const day = (value: number): string => (Number.isFinite(value) ? String(value) : '—');

console.log(`\n## The day the n-th sentence opens\n\n${SEEDS} learners, ${DAYS} days.\n`);
console.log('| n-th | median | by seed |\n| --- | --- | --- |');
for (const n of [1, 5, 10, 15, 25, 50, 100, sentences.length]) {
  const days = daysOf(n);
  console.log(`| ${n} | ${day(median(days))} | ${days.map(day).join(' ')} |`);
}
console.log('');

/** The lines of acceptance item 2: the n-th sentence opens by a day. */
const LINES: readonly (readonly [number, number])[] = [
  [1, 8],
  [10, 14],
  [15, 18],
  [50, 35],
  [sentences.length, 120],
];
let missed = 0;
for (const [n, line] of LINES) {
  const value = median(daysOf(n));
  if (!(value <= line)) missed += 1;
  console.log(`- ${value <= line ? 'met' : 'MISSED'}: ${n} by day ${line} (${day(value)})`);
}
if (missed > 0) console.log(`\n${missed} line(s) missed.`);
