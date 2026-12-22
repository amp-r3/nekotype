import {
  createFold,
  describe,
  dueFrom,
  forecastRow,
  habitsOf,
  horizonMs,
  ITEMS,
  nextRow,
  nextTask,
  SESSION_TASKS,
  trackItems,
  trackRows,
} from '@nekotype/model';
import type { Fold, ModelState, RowId } from '@nekotype/model';
import type { AnswerEvent, LearnKanaKey, LogEvent, Track } from '@nekotype/shared/types';
import type { Item } from '../items';
import { planWords } from '../words';
import type { Meaning } from '../meanings';
import { adapter, placementSession, planSession } from './production-plan';
import type { PlanHost } from './production-plan';
import { WordModel } from './word-rules';
import type { WordContext, WordRules, WordTask } from './word-rules';
import { recognitionOptions } from '../options';
import { createRng } from '../rng';
import type { Answer, MeaningPolicy, Policy, Session, Task } from '../policy';
import type { PolicyFactory } from '../run';

/** The longest answer time an event holds. */
const MS_CAP = 10_000;

/**
 * How the model hears of a word task (P9 research, part 2):
 * - `none`: not at all (the learner reads, the log has nothing);
 * - `credit`: a `word` answer, which the fold grades by ADR 100's table (each learned kana a hard
 *   review on success, nothing on an error);
 * - `again`: `credit`, and the first kana read wrong as a failed recall;
 * - `recalls`: each kana of the word as a recall of its own, right or wrong, with its own time.
 */
export type WordMode = 'none' | 'credit' | 'again' | 'recalls';

export interface WordOptions {
  /** The words the planner may give: the sim item ids of each word's kana, in reading order. */
  readonly words: readonly (readonly number[])[];
  /** A word task after every this many kana tasks of a session (part 2); none without it. */
  readonly every?: number | undefined;
  readonly mode: WordMode;
  /** Words of learned kana only (the default), or of every introduced kana, learning ones too. */
  readonly of?: 'learned' | 'introduced';
  /**
   * Part 3: the share of the planner's recalls given as a word that holds the kana asked, when
   * one is readable (the word carries the recall); none without it.
   */
  readonly carrier?: number | undefined;
  /** Part 3: no word before this many words are readable at the start of a session. */
  readonly minPool?: number | undefined;
  /** Part 3: a word among the last this many words given is not given again. */
  readonly recent?: number | undefined;
  /** Part 3: the last task of a session is a word whose kana were all in the session. */
  readonly closing?: boolean | undefined;
}

export interface ProductionOptions {
  readonly line?: ((answer: AnswerEvent) => number) | undefined;
  readonly deviceOf?: ((at: number) => string) | undefined;
  /** Word tasks between the kana tasks (P9 research, part 2); none without it. */
  readonly words?: WordOptions | undefined;
  /**
   * Part 3: after a wrong answer, the kana comes back as a recall this many tasks later in the
   * same session, beside the model's own learning step; none without it.
   */
  readonly recheck?: number | undefined;
  /**
   * Part 3: how the fold hears of a recall with one slip that the learner then typed right:
   * `error` (today: a wrong recall, "again") or `hard` (a right recall with a hint, "hard").
   */
  readonly slips?: 'error' | 'hard' | undefined;
  /**
   * Part 3: after the session's last task, each kana answered wrong in it comes back once as a
   * recall, at most this many, in the order of their first error; none without it.
   */
  readonly endRound?: number | undefined;
  /**
   * The production session plan (P9 plan, D19): each session is `createSessionPlan` with the words
   * of the committed chunks, the fold keeps statistics and logs the events of D4. The research
   * options above (`words`, `recheck`, `slips`, `endRound`) stay outside this path.
   */
  readonly plan?: boolean | undefined;
  /** The word session of P13 beside the kana session, which then leaves its words alone. */
  readonly meanings?: { readonly list: readonly Meaning[]; readonly rules: WordRules } | undefined;
}

/**
 * The production knowledge model as a policy (P7 plan, D10): a `Fold` of the log and `nextTask`
 * of `@nekotype/model`. It converts the simulator's tasks and answers to keys and events and
 * writes no rule of the fold or the planner (rule 3a). Sim items map to keys by position: the
 * simulator's items are in `ITEMS` order, hiragana first. `track`: the selected track, or a
 * function of the state and the time that picks it (the learner who follows the katakana suggestion).
 * `options.line`: the fold's line for a timed answer instead of the learner's pace (ADR 115), for
 * the research rules of the adaptive answer-time note. `options.deviceOf`: the `dev` of the events
 * at a time ('sim' without it).
 */
export function createProductionPolicy(
  selected: Track | ((state: ModelState, now: number) => Track) = 'hiragana',
  options: ProductionOptions = {},
): PolicyFactory {
  const { line } = options;
  const deviceOf = options.deviceOf ?? ((): string => 'sim');
  return (items, rng) => {
    // The time of the last session asked for: what a `selected` that waits for a day reads.
    let clock = 0;
    const trackOf = (state: ModelState): Track =>
      typeof selected === 'string' ? selected : selected(state, clock);
    const keys = keysOf(items);
    const ids = new Map(keys.map((key, id) => [key, id]));
    const idOf = (key: LearnKanaKey): number => {
      const id = ids.get(key);
      if (id === undefined) throw new Error(`no item for ${key}`);
      return id;
    };
    const keyOfId = (id: number): LearnKanaKey => {
      const key = keys[id];
      if (key === undefined) throw new Error(`no key for item ${id}`);
      return key;
    };
    // The forecast draws from a stream of its own: asking for one never changes the run.
    const forecastRng = createRng(0x2545f491);
    // Words draw from their own stream too, so the planner's choices stay those of a run without.
    const wordRng = createRng(0x51ed270b);
    const words = options.words;
    const pool = words?.words ?? [];
    // The words that hold each kana, for a carried recall.
    const byKana = new Map<number, number[]>();
    pool.forEach((ids, index) => {
      for (const id of new Set(ids)) {
        const list = byKana.get(id) ?? [];
        list.push(index);
        byKana.set(id, list);
      }
    });
    const recentWords: number[] = [];
    const known = (id: number): boolean => {
      const state = fold.state.items.get(keyOfId(id));
      return words?.of === 'introduced' ? state !== undefined : state?.phase === 'learned';
    };
    const readable = (index: number): boolean =>
      !recentWords.includes(index) && (pool[index] ?? []).every(known);
    /** A readable word among `indexes` (all words without), drawn on the word stream. */
    const drawWord = (indexes?: readonly number[]): Task | undefined => {
      const candidates = (indexes ?? pool.map((_, i) => i)).filter(readable);
      const index = candidates[Math.floor(wordRng.next() * candidates.length)];
      const word = index === undefined ? undefined : pool[index];
      if (index === undefined || word === undefined || word[0] === undefined) return undefined;
      recentWords.push(index);
      if (recentWords.length > (words?.recent ?? 0)) recentWords.shift();
      return { item: word[0], kind: 'word', options: [], review: false, word };
    };
    const stats = options.plan === true;
    const fold: Fold = createFold(line === undefined ? { stats } : { stats, line });
    let n = 0;
    const emit = (event: LogEvent): void => {
      if (fold.apply(event) !== 'applied') {
        throw new Error(`event ${event.t} at ${event.at} did not apply`);
      }
    };
    const introduced = (id: number): boolean => fold.state.items.has(keyOfId(id));

    const ms = (value: number): number => Math.min(MS_CAP, Math.max(0, Math.round(value)));
    const keyOrNull = (id: number | undefined): LearnKanaKey | null =>
      id === undefined ? null : keyOfId(id);
    const recall = (
      at: number,
      id: number,
      ok: boolean,
      time: number,
      wrong: number | undefined,
      hint = false,
    ): void => {
      emit({
        t: 'answer',
        at,
        dev: deviceOf(at),
        n: (n += 1),
        task: 'recall',
        k: keyOfId(id),
        ok,
        ms: ms(time),
        hint,
        wrong: keyOrNull(wrong),
        alt: null,
        misses: 0,
        w: null,
      });
    };
    const slipsHard = options.slips === 'hard';
    /**
     * The rejected keys and the reveal the app logs (P9 plan, D4). Without `slips`, as the app
     * logs a recall: a slip is one rejected key, a wrong kana typed one more, a kana not known
     * a reveal; a choice has none. With `slips` (part 3), a slip is a hint, as the research had it.
     */
    const seenKeys = (
      answer: Answer,
      wrong: LearnKanaKey | null,
    ): { readonly hint: boolean; readonly misses: number } => {
      if (options.slips !== undefined) return { hint: answer.slip === true, misses: 0 };
      if (answer.task.kind !== 'recall') return { hint: false, misses: 0 };
      if (answer.slip === true) return { hint: false, misses: 1 };
      if (answer.ok) return { hint: false, misses: 0 };
      return wrong === null ? { hint: true, misses: 0 } : { hint: false, misses: 1 };
    };
    /** What the app sees of a right answer with a slip: an error, unless slips are forgiven. */
    const seenOk = (ok: boolean, slip: boolean | undefined): boolean =>
      ok && (slip !== true || slipsHard);
    function recordWord(answer: Answer): void {
      const reads = answer.reads ?? [];
      const mode = words?.mode ?? 'none';
      if (mode === 'none') return;
      if (mode === 'recalls') {
        for (const r of reads)
          recall(answer.at, r.item, seenOk(r.ok, r.slip), r.ms, r.confusedWith, r.slip === true);
        return;
      }
      const text = reads.map((r) => ITEMS.get(keyOfId(r.item))?.kana ?? '').join('');
      emit({
        t: 'answer',
        at: answer.at,
        dev: deviceOf(answer.at),
        n: (n += 1),
        task: 'word',
        k: `word:${text}`,
        ok: answer.ok,
        ms: ms(answer.ms),
        hint: false,
        wrong: keyOrNull(answer.wrong),
        alt: null,
        misses: 0,
        w: null,
      });
      const miss = reads.find((r) => !r.ok);
      if (mode === 'again' && miss !== undefined)
        recall(answer.at, miss.item, false, miss.ms, miss.confusedWith);
    }

    const words13 = options.meanings;
    // A stream of its own: the kana planner draws as in a run without the words.
    const wordModel =
      words13 === undefined
        ? undefined
        : new WordModel(words13.list, createRng(0x6a09e667), words13.rules);
    const host = (held?: ReadonlySet<string>): PlanHost => ({
      items,
      fold,
      rng,
      words: held === undefined ? planWords() : planWords().filter((word) => !held.has(word.text)),
      track: () => trackOf(fold.state),
      idOf,
      keyOfId,
      introduced,
      emit,
      deviceOf,
      number: () => (n += 1),
    });
    const rowOf = (track: Track, from: string): RowId => {
      const row = trackRows(track).find((r) => r.id === from);
      if (row === undefined) throw new Error(`no row ${from} in ${track}`);
      return row.id;
    };

    const newKana = (track: Track): boolean =>
      trackItems(track).some((item) => ids.has(item.key) && !fold.state.items.has(item.key));
    function meaningPolicy(model: WordModel, list: readonly Meaning[]): MeaningPolicy {
      // The words the run can reach: a run of one track never meets those of the other.
      const states = list
        .filter((m) => m.word?.keys.every((key) => ids.has(key)) === true)
        .map((m) => model.state(m.index));
      return {
        newKana(now) {
          clock = now;
          return newKana(trackOf(fold.state));
        },
        progress: () => ({
          fresh: states.filter(({ phase }) => phase === 'new').length,
          learned: states.filter(({ phase }) => phase === 'learned').length,
        }),
        session(now) {
          clock = now;
          const track = trackOf(fold.state);
          const ctx: WordContext = {
            track,
            newKana: newKana(track),
            horizonMs: horizonMs(fold.state),
            available: (word) =>
              word.keys.every((key) => fold.state.items.get(key)?.phase === 'learned') &&
              word.rules.every((rule) => fold.state.rules.has(rule)),
          };
          const session = model.session(ctx, now);
          const { apply, eventsOf } = adapter(host());
          let current: WordTask | undefined;
          return {
            next(at) {
              current = session.next(at);
              if (current === undefined) return undefined;
              if (current.kind === 'kana') return { shape: current, reads: [idOf(current.key)] };
              const { keys: read } = current.word;
              return { shape: current, reads: current.kind === 'ask' ? [] : read.map(idOf) };
            },
            record(at, reads, outcome) {
              if (current === undefined) throw new Error('an answer to no word task');
              const first = reads[0];
              let wrong: readonly LearnKanaKey[] = [];
              if (first !== undefined) {
                const task: Task = {
                  item: first.item,
                  kind: current.kind === 'kana' ? 'recall' : 'word',
                  options: [],
                  review: false,
                };
                const answer: Answer = {
                  task,
                  at,
                  ok: first.ok,
                  ms: first.ms,
                  wrong: first.confusedWith,
                  reads,
                  slip: first.slip === true,
                };
                wrong = apply(
                  eventsOf(
                    current.kind === 'kana'
                      ? { kind: 'recall', key: current.key, review: false, round: true }
                      : {
                          kind: 'word',
                          closing: false,
                          word: { ...current.word, track: current.meaning.track },
                        },
                    answer,
                  ),
                );
              }
              session.record(outcome, wrong, at);
              current = undefined;
            },
          };
        },
      };
    }

    const policy: Policy = {
      name: 'production model',
      ...(wordModel === undefined || words13 === undefined
        ? {}
        : { meanings: meaningPolicy(wordModel, words13.list) }),
      learned: (id) => fold.state.items.get(keyOfId(id))?.phase === 'learned',
      placement(track, from) {
        if (options.plan !== true) throw new Error('the placement test needs `plan`');
        return placementSession(host(), track, from === undefined ? undefined : rowOf(track, from));
      },
      continueFrom(track) {
        const { stats } = fold;
        if (stats === null) return undefined;
        return describe(fold.state, stats).continueFrom[track] ?? undefined;
      },
      difficulty: (id) => fold.state.items.get(keyOfId(id))?.memory.difficulty,
      due(now) {
        let due = 0;
        for (const key of fold.state.items.keys()) {
          const from = dueFrom(fold.state, key);
          if (from !== null && from <= now) due += 1;
        }
        return due;
      },
      session(now): Session {
        clock = now;
        if (options.plan === true) {
          return planSession(host(wordModel?.held(now, horizonMs(fold.state))));
        }
        let count = 0;
        let sinceWord = 0;
        let previous: LearnKanaKey | null = null;
        let closed = false;
        // The kana answered wrong in the session, for the round after its last task (`endRound`).
        const erred: number[] = [];
        let round: number[] | undefined;
        const seen = new Set<number>();
        const rechecks: { readonly id: number; readonly at: number }[] = [];
        // Whether words may come in this session: enough of them readable at its start.
        let wordsOpen: boolean | undefined;
        const open = (): boolean => {
          if (words === undefined) return false;
          if (words.minPool === undefined) return true;
          wordsOpen ??= pool.filter((_, i) => readable(i)).length >= words.minPool;
          return wordsOpen;
        };
        const closingWord = (): Task | undefined => {
          if (words?.closing !== true || closed || !open()) return undefined;
          closed = true;
          const inSession = pool.flatMap((ids, i) => (ids.every((id) => seen.has(id)) ? [i] : []));
          return drawWord(inSession);
        };
        const give = (task: Task): Task => {
          count += 1;
          for (const id of task.word ?? [task.item]) seen.add(id);
          return task;
        };
        let started = false;
        let ended = false;
        const finish = (now: number): void => {
          if (started && !ended) emit({ t: 'end', at: now, dev: deviceOf(now), n: (n += 1) });
          ended = true;
        };
        return {
          kind: 'learning',
          next(now) {
            if (ended) return undefined;
            if (!started) {
              emit({ t: 'start', at: now, dev: deviceOf(now), n: (n += 1), tz: 0 });
              started = true;
            }
            const roundTask = (): Task | undefined => {
              if (options.endRound === undefined) return undefined;
              round ??= erred.slice(0, options.endRound);
              const id = round.shift();
              return id === undefined
                ? undefined
                : { item: id, kind: 'recall', options: [], review: false };
            };
            if (round !== undefined || count >= SESSION_TASKS) {
              const task = roundTask();
              if (task !== undefined) {
                previous = keyOfId(task.item);
                return give(task);
              }
              finish(now);
              return undefined;
            }
            if (count === SESSION_TASKS - 1) {
              const last = closingWord();
              if (last !== undefined) return give(last);
            }
            const recheckAt = rechecks.findIndex((r) => r.at <= count);
            const recheck = rechecks[recheckAt];
            if (recheck !== undefined) {
              rechecks.splice(recheckAt, 1);
              previous = keyOfId(recheck.id);
              return give({ item: recheck.id, kind: 'recall', options: [], review: false });
            }
            const every = words?.every;
            if (every !== undefined && sinceWord >= every && open()) {
              const word = drawWord();
              if (word !== undefined) {
                sinceWord = 0;
                return give(word);
              }
            }
            const planned = nextTask(fold.state, {
              now,
              track: trackOf(fold.state),
              previous,
              rng,
            });
            if (planned === null) {
              const last = closingWord();
              if (last !== undefined) return give(last);
              const task = roundTask();
              if (task !== undefined) {
                previous = keyOfId(task.item);
                return give(task);
              }
              finish(now);
              return undefined;
            }
            sinceWord += 1;
            previous = planned.key;
            const id = idOf(planned.key);
            const carrier = words?.carrier;
            if (
              planned.kind === 'recall' &&
              carrier !== undefined &&
              open() &&
              wordRng.next() < carrier
            ) {
              const word = drawWord(byKana.get(id) ?? []);
              if (word !== undefined) return give(word);
            }
            const task: Task = {
              item: id,
              kind: planned.kind,
              options:
                planned.kind === 'recognition'
                  ? recognitionOptions(items, id, introduced, rng)
                  : [],
              review: planned.kind === 'recall' && planned.review,
            };
            return give(task);
          },
          record(answer: Answer) {
            if (options.endRound !== undefined && round === undefined) {
              const wrong =
                answer.task.kind === 'word'
                  ? (answer.reads ?? []).filter((r) => !seenOk(r.ok, r.slip)).map((r) => r.item)
                  : answer.task.kind !== 'introduction' && !seenOk(answer.ok, answer.slip)
                    ? [answer.task.item]
                    : [];
              for (const id of wrong) if (!erred.includes(id)) erred.push(id);
            }
            const gap = options.recheck;
            if (gap !== undefined) {
              const wrong =
                answer.task.kind === 'word'
                  ? (answer.reads ?? []).filter((r) => !r.ok).map((r) => r.item)
                  : answer.task.kind !== 'introduction' && !answer.ok
                    ? [answer.task.item]
                    : [];
              for (const id of wrong) rechecks.push({ id, at: count + gap });
            }
            const key = keyOfId(answer.task.item);
            const base = { at: answer.at, dev: deviceOf(answer.at), n: (n += 1) };
            if (answer.task.kind === 'introduction') {
              emit({ ...base, t: 'intro', k: key });
              return;
            }
            if (answer.task.kind === 'word') {
              recordWord(answer);
              return;
            }
            // The kinds of the production plan come with `plan`, which has its own session.
            const { kind } = answer.task;
            if (kind === 'rule' || kind === 'script' || kind === 'run') return;
            const wrong = answer.wrong === undefined ? null : keyOfId(answer.wrong);
            emit({
              ...base,
              t: 'answer',
              task: kind,
              k: key,
              ok: seenOk(answer.ok, answer.slip),
              ms: Math.min(MS_CAP, Math.max(0, Math.round(answer.ms))),
              wrong,
              alt: null,
              w: null,
              ...seenKeys(answer, wrong),
            });
          },
        };
      },
      unlocked: () => fold.state.items.size,
      nextRow() {
        const row = nextRow(fold.state, trackOf(fold.state));
        return row === null
          ? undefined
          : keys.flatMap((key, id) => (ITEMS.get(key)?.row === row ? [id] : []));
      },
      forecast(ids, now, history) {
        const first = ids[0];
        const row = first === undefined ? undefined : ITEMS.get(keyOfId(first))?.row;
        if (row === undefined) return undefined;
        const { raw, low, median, high } = forecastRow(fold.state, row, {
          now,
          track: trackOf(fold.state),
          rng: forecastRng,
          habits: habitsOf(fold.state),
          history,
        });
        return { raw, low, median, high };
      },
    };
    return policy;
  };
}

/** The key of each sim item, by position; throws when the simulator's items are not the model's. */
function keysOf(items: readonly Item[]): readonly LearnKanaKey[] {
  const all = [...ITEMS.values()];
  return items.map((item) => {
    const entry = all[item.id];
    if (entry === undefined || entry.kana !== item.kana || entry.track !== item.track) {
      throw new Error(`item ${item.id} (${item.kana}) is not the model's`);
    }
    return entry.key;
  });
}
