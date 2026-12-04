import type { AnswerEvent, LearnKanaKey, LogEvent, RuleKey, Track } from '@nekotype/shared/types';
import { DAY_MS, PLAY_OK_MS, PLAY_WRONG_MS, SESSION_TASKS, TASK_DEFAULT_MS } from '../constants';
import { createFold } from '../fold';
import { retrievability } from '../fsrs';
import { ITEMS, trackItems } from '../items';
import { stepPassed } from '../learner';
import { nextTask } from '../planner';
import { seededRng } from '../rng';

/** Hours of the two daily sittings, and their length. */
const SITTING_HOURS = [8, 20] as const;
const SITTING_MS = 300_000;
/** The learner's chance of a correct answer: on reviews, and on everything else. */
const REVIEW_OK = 0.9;
const LEARNING_OK = 0.8;
/**
 * The chance of a correct answer on a learning kana met again before its step has passed: the
 * planner's fallback, a word or the round, seconds after the kana was last seen. Since ADR 131 such
 * an answer adds nothing to the streak and an error still resets it, so LEARNING_OK there would
 * keep most kana from being learned and the log from reaching katakana.
 */
const EARLY_OK = 0.99;
/** Katakana introduced before the track goes back to hiragana. */
const KATAKANA_STAGE = 80;
/** The log is a test fixture: a run that needs more days than this has a bug. */
const MAX_DAYS = 20_000;

// The shapes of a P9 session (P9 plan, D10), with `words: true` only.
/** A word task after this many kana tasks. */
const WORD_EVERY = 5;
/**
 * Word lengths in kana: 2–4 in 60% of the words, 5–7 in 30%, 8–11 in 10%. The longest committed
 * word has 11 kana (P9 plan, D10).
 */
const LENGTHS = [
  { below: 0.6, from: 2, span: 3 },
  { below: 0.9, from: 5, span: 3 },
  { below: 1, from: 8, span: 4 },
] as const;
/** A rule token in every this many words of a track. */
const RULE_EVERY: Readonly<Record<Track, number>> = { hiragana: 20, katakana: 4 };
/** A rule token is wrong in this share. */
const RULE_WRONG = 0.1;
/** The run: at this task of a session (0-based), of this many learned kana of the track. */
const RUN_AT = 14;
const RUN_KANA = 12;
/** The round after the session takes at most this many kana answered wrong. */
const ROUND_MAX = 5;
/** One recall in this many is a slip. */
const SLIP_EVERY = 30;
/** The rejected keys of a typed answer that is wrong: never a slip. */
const WRONG_MISSES = 2;

/**
 * The production planner played with a seeded learner (P7 plan, D23): two sittings of five minutes
 * a day at 8:00 and 20:00 in UTC, a task every TASK_DEFAULT_MS, recall in PLAY_OK_MS when correct
 * and PLAY_WRONG_MS when wrong. The selected track is hiragana until the 46 basic hiragana are
 * learned, katakana until KATAKANA_STAGE katakana are introduced, then hiragana. Stopped at
 * `answers` answers; with 40,000 it holds both tracks and a katakana row still to come.
 *
 * `words` (P9 plan, D10): a session has the shapes of a P9 session, drawn with the same `rng` —
 * after every WORD_EVERY kana tasks a word of 2–11 introduced kana of the track, each kana an
 * answer of task `word` at the task's `at`; a rule token in some words, with an introduction of the
 * rule before its first word; at the 15th task a run of RUN_KANA learned kana; after the 30th task
 * a recall of each kana answered wrong, at most ROUND_MAX; one recall in SLIP_EVERY a slip. Every
 * event of a word, a rule and a run counts as an answer. Without it, the log of P7.
 */
export function syntheticLog(options: {
  readonly answers: number;
  readonly seed: number;
  readonly words?: boolean;
}): readonly LogEvent[] {
  const words = options.words === true;
  const rng = seededRng(options.seed);
  // Every correct answer good, as under the 1500 ms target the log was made with (ADR 115): the
  // fixture, and the model's cost measured on it, stay the same log.
  const fold = createFold({ stats: false, line: () => Number.POSITIVE_INFINITY });
  const events: LogEvent[] = [];
  const dev = 'synthetic';
  let n = 0;
  let answers = 0;
  let stage: 0 | 1 | 2 = 0;
  const emit = (event: LogEvent): void => {
    events.push(event);
    if (fold.apply(event) !== 'applied') throw new Error('synthetic event did not apply');
  };
  const basicLearned = (): boolean =>
    trackItems('hiragana').every(
      (item) => item.category !== 'basic' || fold.state.items.get(item.key)?.phase === 'learned',
    );
  const katakanaIntroduced = (): number =>
    [...fold.state.items.keys()].filter((key) => ITEMS.get(key)?.track === 'katakana').length;
  const trackNow = (): Track => {
    if (stage === 0 && basicLearned()) stage = 1;
    if (stage === 1 && katakanaIntroduced() >= KATAKANA_STAGE) stage = 2;
    return stage === 1 ? 'katakana' : 'hiragana';
  };
  const learned = (key: LearnKanaKey): boolean => fold.state.items.get(key)?.phase === 'learned';
  /** An answer, unless the log has all its answers: a word or a run may stop part way. */
  const answerAt = (at: number, fields: Omit<AnswerEvent, 't' | 'at' | 'dev' | 'n'>): void => {
    if (answers >= options.answers) return;
    // The order of the fields of every other event: one shape, as a decoded page gives.
    emit({ t: 'answer', at, dev, n: (n += 1), ...fields });
    answers += 1;
  };
  /** A learning kana: EARLY_OK before its step has passed, else LEARNING_OK. */
  const learningChance = (key: LearnKanaKey, at: number): number => {
    const item = fold.state.items.get(key);
    return item !== undefined && !stepPassed(item, at) ? EARLY_OK : LEARNING_OK;
  };
  /**
   * The chance that a word's or a run's kana is read right: a learning kana's is a recall's; a
   * learned kana's is its retrievability, which is REVIEW_OK when a review falls due. A word or a
   * run meets a learned kana long before it is due, and REVIEW_OK there would send most learned
   * kana back to learning and stop the introductions.
   */
  const readChance = (key: LearnKanaKey, at: number): number => {
    const item = fold.state.items.get(key);
    if (item?.phase !== 'learned') return learningChance(key, at);
    return retrievability(item.memory.stability, Math.max(0, at - item.lastAt) / DAY_MS);
  };
  /** A typed answer of a kana of a word or a run; returns whether it was wrong. */
  const typed = (
    at: number,
    key: LearnKanaKey,
    task: 'word' | 'fluency',
    w: string | null,
  ): boolean => {
    const ok = rng.next() < readChance(key, at);
    answerAt(at, {
      task,
      k: key,
      ok,
      ms: ok ? PLAY_OK_MS : PLAY_WRONG_MS,
      hint: false,
      wrong: null,
      alt: null,
      misses: ok ? 0 : WRONG_MISSES,
      w,
    });
    return !ok;
  };
  const wordsOf: Record<Track, number> = { hiragana: 0, katakana: 0 };
  const pick = <T>(list: readonly T[]): T => {
    const item = list[Math.floor(rng.next() * list.length)];
    if (item === undefined) throw new Error('pick from an empty list');
    return item;
  };
  /**
   * A word task of introduced kana of `track` at `at`, after the introduction of its rule when the
   * rule is new; returns the `at` of the word, or null when the track has fewer than 2 kana.
   */
  const wordTask = (at: number, track: Track, erred: LearnKanaKey[]): number | null => {
    const known = [...fold.state.items.keys()].filter((key) => ITEMS.get(key)?.track === track);
    if (known.length < 2) return null;
    const roll = rng.next();
    const bucket = LENGTHS.find((l) => roll < l.below) ?? LENGTHS[0];
    const length = bucket.from + Math.floor(rng.next() * bucket.span);
    const keys = Array.from({ length }, () => pick(known));
    wordsOf[track] += 1;
    let rule: { readonly key: RuleKey; readonly at: number } | null = null;
    if (wordsOf[track] % RULE_EVERY[track] === 0) {
      const key: RuleKey = track === 'katakana' && rng.next() < 0.5 ? 'rule:choon' : 'rule:sokuon';
      // っ stands before a kana that is not the first, ー after any kana.
      const place =
        key === 'rule:sokuon'
          ? 1 + Math.floor(rng.next() * (length - 1))
          : Math.floor(rng.next() * length);
      rule = { key, at: place };
    }
    let wordAt = at;
    if (rule !== null && !fold.state.rules.has(rule.key)) {
      emit({ t: 'intro', at: wordAt, dev, n: (n += 1), k: rule.key });
      wordAt += TASK_DEFAULT_MS;
    }
    const sokuon = track === 'katakana' ? 'ッ' : 'っ';
    const text = keys
      .map((key, i) => {
        const kana = ITEMS.get(key)?.kana ?? '';
        if (rule?.at !== i) return kana;
        return rule.key === 'rule:sokuon' ? `${sokuon}${kana}` : `${kana}ー`;
      })
      .join('');
    const ruleAnswer = (key: RuleKey): void => {
      const ok = rng.next() >= RULE_WRONG;
      answerAt(wordAt, {
        task: 'word',
        k: key,
        ok,
        ms: 0,
        hint: false,
        wrong: null,
        alt: null,
        misses: ok ? 0 : 1,
        w: text,
      });
    };
    keys.forEach((key, i) => {
      if (rule?.at === i && rule.key === 'rule:sokuon') ruleAnswer(rule.key);
      if (typed(wordAt, key, 'word', text) && !erred.includes(key)) erred.push(key);
      if (rule?.at === i && rule.key === 'rule:choon') ruleAnswer(rule.key);
    });
    return wordAt;
  };
  /** A run of RUN_KANA learned kana of `track` at `at`; false when it has fewer. */
  const runTask = (at: number, track: Track, erred: LearnKanaKey[]): boolean => {
    const pool = [...fold.state.items.keys()].filter(
      (key) => ITEMS.get(key)?.track === track && learned(key),
    );
    if (pool.length < RUN_KANA) return false;
    for (let i = 0; i < RUN_KANA; i += 1) {
      const j = i + Math.floor(rng.next() * (pool.length - i));
      const chosen = pool[j];
      const here = pool[i];
      if (chosen === undefined || here === undefined) break;
      pool[i] = chosen;
      pool[j] = here;
    }
    for (const key of pool.slice(0, RUN_KANA)) {
      if (typed(at, key, 'fluency', null) && !erred.includes(key)) erred.push(key);
    }
    return true;
  };

  for (let day = 0; answers < options.answers; day += 1) {
    if (day > MAX_DAYS) throw new Error(`the synthetic log is not done after ${MAX_DAYS} days`);
    for (const hour of SITTING_HOURS) {
      const sittingEnd = day * DAY_MS + hour * 3_600_000 + SITTING_MS;
      let at = day * DAY_MS + hour * 3_600_000;
      while (at < sittingEnd && answers < options.answers) {
        emit({ t: 'start', at, dev, n: (n += 1), tz: 0 });
        let previous: LearnKanaKey | null = null;
        let tasks = 0;
        let sinceWord = 0;
        // The kana answered wrong in the session, in the order of their first error.
        const erred: LearnKanaKey[] = [];
        while (tasks < SESSION_TASKS && answers < options.answers) {
          if (words && tasks === RUN_AT && runTask(at, trackNow(), erred)) {
            tasks += 1;
            at += TASK_DEFAULT_MS;
            continue;
          }
          if (words && sinceWord >= WORD_EVERY) {
            const wordAt = wordTask(at, trackNow(), erred);
            if (wordAt !== null) {
              sinceWord = 0;
              tasks += wordAt === at ? 1 : 2;
              at = wordAt + TASK_DEFAULT_MS;
              continue;
            }
          }
          const task = nextTask(fold.state, { now: at, track: trackNow(), previous, rng });
          if (task === null) break;
          if (task.kind === 'introduction') {
            emit({ t: 'intro', at, dev, n: (n += 1), k: task.key });
          } else {
            const review = task.kind === 'recall' && task.review;
            // A slip: one rejected key that names no kana (D6).
            const slip = words && task.kind === 'recall' && rng.next() < 1 / SLIP_EVERY;
            const ok = !slip && rng.next() < (review ? REVIEW_OK : learningChance(task.key, at));
            const typedWrong = words && !ok && !slip && task.kind === 'recall';
            emit({
              t: 'answer',
              at,
              dev,
              n: (n += 1),
              task: task.kind,
              k: task.key,
              ok,
              ms: ok || slip ? PLAY_OK_MS : PLAY_WRONG_MS,
              hint: false,
              wrong: null,
              alt: null,
              misses: slip ? 1 : typedWrong ? WRONG_MISSES : 0,
              w: null,
            });
            answers += 1;
            if (words && !ok && !slip && !erred.includes(task.key)) erred.push(task.key);
          }
          previous = task.key;
          tasks += 1;
          sinceWord += 1;
          at += TASK_DEFAULT_MS;
        }
        // The round: each kana answered wrong once more, as a recall.
        if (words && tasks >= SESSION_TASKS) {
          for (const key of erred.slice(0, ROUND_MAX)) {
            const ok = rng.next() < (learned(key) ? REVIEW_OK : learningChance(key, at));
            answerAt(at, {
              task: 'recall',
              k: key,
              ok,
              ms: ok ? PLAY_OK_MS : PLAY_WRONG_MS,
              hint: false,
              wrong: null,
              alt: null,
              misses: ok ? 0 : WRONG_MISSES,
              w: null,
            });
            at += TASK_DEFAULT_MS;
          }
        }
        emit({ t: 'end', at, dev, n: (n += 1) });
        if (tasks === 0) break;
      }
    }
  }
  return events;
}
