import { DAY_MS, firstMemory, intervalFactor, nextMemory, retrievability } from '@nekotype/model';
import type { Grade, Memory } from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { sharesGroup } from '../meanings';
import type { Meaning, SetWord } from '../meanings';
import type { Rng } from '../rng';

/** The rules of docs/spec/learning-words.md, with the numbers and the choices the runs compare. */
export interface WordRules {
  /** Tasks of a session before its round. */
  readonly tasks: number;
  /** New words a day, and words learned at a time: while there is new kana, and after it. */
  readonly newADay: readonly [number, number];
  readonly places: readonly [number, number];
  /** The grade of a right answer: 3 "good", 2 "hard". */
  readonly grade: Grade;
  /** Right checks that learn a word. */
  readonly learnedAt: number;
  /** The least days between the last two of them; between the others, one. */
  readonly lastGap: number;
  /** The predicted recall at which a learned word is due. */
  readonly retention: number;
  /** A new word is asked once in the round of its session. */
  readonly askNew: boolean;
  /** Spare meanings stand in as wrong options. */
  readonly spares: boolean;
}

export const WORD_RULES: WordRules = {
  tasks: 30,
  newADay: [3, 6],
  places: [10, 20],
  grade: 2,
  learnedAt: 4,
  lastGap: 1,
  retention: 0.9,
  askNew: true,
  spares: true,
};

/** The least time between an introduction or a check and the next check. */
const CHECK_GAP_MS = 6 * 3_600_000;
/** Days before a word said to be known is asked again. */
const KNOWN_DAYS = 3;
/** Kana, and words with a wrong meaning, in the round. */
const ROUND = 5;

const dayOf = (at: number): number => Math.floor(at / DAY_MS);

/** `known`: `I already know it`, right once; it takes no place. */
export type WordPhase = 'new' | 'known' | 'learning' | 'learned';

export interface WordState {
  phase: WordPhase;
  count: number;
  /** Set by the first check, not by the introduction. */
  memory: Memory | null;
  /** The introduction or the last check. */
  lastAt: number;
  /** Meanings chosen instead of this one. */
  readonly confused: Set<number>;
}

/** What the word session takes from the kana side when it starts. */
export interface WordContext {
  readonly track: Track;
  /** The selected track has a kana not introduced. */
  readonly newKana: boolean;
  /** The look-ahead of the kana planner. */
  readonly horizonMs: number;
  /** The kana of the word are learned and its rules introduced. */
  readonly available: (word: SetWord) => boolean;
}

interface Asked {
  readonly meaning: Meaning;
  readonly word: SetWord;
  /** The four meanings, the right one first. */
  readonly options: readonly number[];
  /** The chance to be right by ruling out the learned words. */
  readonly guess: number;
}

/** `ask` is a word of the round: the question alone, the reading is not typed again. */
export type WordTask =
  | (Asked & { readonly kind: 'introduction' | 'ask' })
  | (Asked & {
      readonly kind: 'check';
      /** A check of a learned word. */
      readonly review: boolean;
      /** Whole days since the day the check was due. */
      readonly late: number;
    })
  | { readonly kind: 'kana'; readonly key: LearnKanaKey };

export type WordOutcome =
  | { readonly kind: 'right' | 'wrong' | 'unknown'; readonly chosen: number | undefined }
  /** An introduction without `I already know it`: the meaning was shown. */
  | { readonly kind: 'shown' }
  /** A kana was read wrong: the question was skipped. */
  | { readonly kind: 'misread' };

export interface WordSession {
  next(now: number): WordTask | undefined;
  /** `wrongKana`: the kana of the reading whose verdict was wrong. */
  record(outcome: WordOutcome, wrongKana: readonly LearnKanaKey[], now: number): void;
}

/** The state of every word of the set, and the sessions made from it. */
export class WordModel {
  private readonly states: readonly WordState[];
  private readonly factor: number;
  private newDay = -1;
  private newToday = 0;

  constructor(
    private readonly meanings: readonly Meaning[],
    private readonly rng: Rng,
    private readonly rules: WordRules = WORD_RULES,
  ) {
    this.factor = intervalFactor(rules.retention);
    this.states = meanings.map(() => ({
      phase: 'new',
      count: 0,
      memory: null,
      lastAt: 0,
      confused: new Set(),
    }));
  }

  state(index: number): WordState {
    const state = this.states[index];
    if (state === undefined) throw new Error(`no word ${index}`);
    return state;
  }

  /** The day a word that is not new is due, whatever the look-ahead. */
  private dueDay(state: WordState): number {
    const last = dayOf(state.lastAt);
    if (state.phase === 'learning') {
      return last + (state.count === this.rules.learnedAt - 1 ? this.rules.lastGap : 1);
    }
    if (state.phase === 'known') return last + KNOWN_DAYS;
    const days = (state.memory?.stability ?? 0) * this.factor;
    return Math.max(last + 1, dayOf(state.lastAt + days * DAY_MS));
  }

  isDue(index: number, now: number, horizonMs: number): boolean {
    const state = this.state(index);
    if (state.phase === 'new') return false;
    if (dayOf(now) <= dayOf(state.lastAt) || now - state.lastAt < CHECK_GAP_MS) return false;
    if (state.phase !== 'learned') return dayOf(now) >= this.dueDay(state);
    const days = (state.memory?.stability ?? 0) * this.factor;
    return state.lastAt + days * DAY_MS <= now + horizonMs;
  }

  /** The words a kana session leaves alone: those being learned, and those due. */
  held(now: number, horizonMs: number): ReadonlySet<string> {
    const held = new Set<string>();
    for (const { index, word } of this.meanings) {
      if (word === null) continue;
      const { phase } = this.state(index);
      if (phase === 'learning' || phase === 'known' || this.isDue(index, now, horizonMs)) {
        held.add(word.text);
      }
    }
    return held;
  }

  private predicted(index: number, now: number): number {
    const { memory, lastAt } = this.state(index);
    return memory === null ? 0 : retrievability(memory.stability, (now - lastAt) / DAY_MS);
  }

  /** The three wrong meanings of a question; `pending`: the words still to be checked. */
  private distractors(asked: Meaning, pending: ReadonlySet<number>): readonly Meaning[] {
    const drawn = this.meanings
      .filter(
        (m) =>
          m !== asked &&
          m.track === asked.track &&
          m.cls === asked.cls &&
          (m.word !== null || this.rules.spares) &&
          !pending.has(m.index) &&
          !sharesGroup(m, asked),
      )
      .map((m) => ({ m, draw: this.rng.next() }))
      .sort((a, b) => a.draw - b.draw)
      .map(({ m }) => m);
    const { confused } = this.state(asked.index);
    const pool = [
      ...drawn.filter((m) => confused.has(m.index)),
      ...drawn.filter((m) => !confused.has(m.index)),
    ];
    const picked: Meaning[] = [];
    const take = (from: readonly Meaning[], upTo: number): void => {
      for (const m of from) {
        if (picked.length >= upTo) return;
        if (!picked.includes(m) && !picked.some((other) => sharesGroup(other, m))) picked.push(m);
      }
    };
    const rank = (m: Meaning): number => {
      if (m.word === null) return 2;
      const { phase } = this.state(m.index);
      if (phase === 'learning') return 0;
      return phase === 'new' ? 1 : 3;
    };
    for (const wanted of [0, 1, 2])
      take(
        pool.filter((m) => rank(m) === wanted),
        2,
      );
    // The third is any meaning: a word of the set first, so that spare ones stay a stand-in.
    take(
      pool.filter((m) => m.word !== null),
      3,
    );
    take(pool, 3);
    return picked;
  }

  private asked(meaning: Meaning, pending: ReadonlySet<number>): Asked {
    if (meaning.word === null) throw new Error('a spare meaning is never asked');
    const wrong = this.distractors(meaning, pending);
    const open = wrong.filter(
      (m) => m.word === null || this.state(m.index).phase !== 'learned',
    ).length;
    return {
      meaning,
      word: meaning.word,
      options: [meaning.index, ...wrong.map((m) => m.index)],
      guess: 1 / (1 + open),
    };
  }

  /** The next new word under the limits, or undefined. */
  private nextNew(ctx: WordContext, now: number): Meaning | undefined {
    if (dayOf(now) !== this.newDay) {
      this.newDay = dayOf(now);
      this.newToday = 0;
    }
    const at = ctx.newKana ? 0 : 1;
    const learning = this.meanings.filter((m) => this.state(m.index).phase === 'learning');
    if (this.newToday >= this.rules.newADay[at] || learning.length >= this.rules.places[at]) {
      return undefined;
    }
    const open = (m: Meaning): boolean =>
      m.word !== null &&
      this.state(m.index).phase === 'new' &&
      !learning.some((other) => sharesGroup(other, m)) &&
      ctx.available(m.word);
    return (
      this.meanings.find((m) => m.track === ctx.track && open(m)) ??
      this.meanings.find((m) => m.track !== ctx.track && open(m))
    );
  }

  /** Moves the word by the outcome of a check, or of the question of `I already know it`. */
  private move(index: number, outcome: WordOutcome, now: number): void {
    const state = this.state(index);
    const introduced = state.phase === 'new';
    const right = outcome.kind === 'right';
    if (outcome.kind === 'wrong' && outcome.chosen !== undefined) {
      state.confused.add(outcome.chosen);
    }
    // An introduction, a failed `I already know it` included, leaves the memory to the first check.
    if (!introduced || right) {
      const grade: Grade = right ? this.rules.grade : 1;
      state.memory =
        state.memory === null
          ? firstMemory(grade)
          : nextMemory(state.memory, grade, (now - state.lastAt) / DAY_MS, false);
    }
    state.lastAt = now;
    if (right) {
      if (introduced) state.phase = 'known';
      else if (state.phase === 'known') state.phase = 'learned';
      else if (state.phase === 'learning') {
        state.count += 1;
        if (state.count >= this.rules.learnedAt) state.phase = 'learned';
      }
      return;
    }
    const steps = state.phase === 'learned' ? this.rules.learnedAt : state.count;
    if (introduced || state.phase === 'known' || outcome.kind === 'shown') state.count = 0;
    else if (outcome.kind === 'unknown') state.count = Math.max(0, steps - 1);
    else state.count = state.phase === 'learned' ? 1 : 0;
    state.phase = 'learning';
    if (introduced) this.newToday += 1;
  }

  session(ctx: WordContext, start: number): WordSession {
    const queue = this.meanings
      .filter((m) => m.word !== null && this.isDue(m.index, start, ctx.horizonMs))
      .map((m) => ({ meaning: m, p: this.predicted(m.index, start), retry: false }))
      .sort((a, b) => a.p - b.p)
      .slice(0, this.rules.tasks);
    // The new words stand between the checks: one after every `step` of them.
    const expected = this.rules.newADay[ctx.newKana ? 0 : 1];
    const step = Math.max(1, Math.ceil(queue.length / (expected + 1)));
    let given = 0;
    let sinceNew = 0;
    let current: { readonly task: WordTask; readonly retry: boolean } | undefined;
    let round: WordTask[] | undefined;
    const introduced: Meaning[] = [];
    const erred: Meaning[] = [];
    const kana: LearnKanaKey[] = [];
    const give = (task: WordTask, retry = false): WordTask => {
      current = { task, retry };
      return task;
    };
    const pending = (): ReadonlySet<number> => new Set(queue.map((q) => q.meaning.index));

    return {
      next: (now) => {
        if (round === undefined && given < this.rules.tasks) {
          const room = given + queue.length < this.rules.tasks;
          const fresh =
            room && (sinceNew >= step || queue.length === 0) ? this.nextNew(ctx, now) : undefined;
          if (fresh !== undefined) {
            given += 1;
            sinceNew = 0;
            return give({ kind: 'introduction', ...this.asked(fresh, pending()) });
          }
          const due = queue.shift();
          if (due !== undefined) {
            given += 1;
            sinceNew += 1;
            const state = this.state(due.meaning.index);
            return give(
              {
                kind: 'check',
                ...this.asked(due.meaning, pending()),
                review: state.phase === 'learned',
                late: Math.max(0, dayOf(now) - this.dueDay(state)),
              },
              due.retry,
            );
          }
        }
        round ??= [
          ...kana.slice(0, ROUND).map((key): WordTask => ({ kind: 'kana', key })),
          ...[...(this.rules.askNew ? introduced : []), ...erred.slice(0, ROUND)].map(
            (m): WordTask => ({ kind: 'ask', ...this.asked(m, new Set()) }),
          ),
        ];
        const task = round.shift();
        return task === undefined ? undefined : give(task);
      },
      record: (outcome, wrongKana, now) => {
        if (current === undefined) throw new Error('an answer to no task');
        const { task, retry } = current;
        current = undefined;
        // The round moves nothing.
        if (task.kind === 'ask' || task.kind === 'kana') return;
        for (const key of wrongKana) if (!kana.includes(key)) kana.push(key);
        const { meaning } = task;
        if (outcome.kind === 'misread') {
          if (!retry) queue.push({ meaning, p: 0, retry: true });
          return;
        }
        this.move(meaning.index, outcome, now);
        if (task.kind === 'introduction') {
          if (outcome.kind !== 'right') introduced.push(meaning);
        } else if (outcome.kind !== 'right') erred.push(meaning);
      },
    };
  }
}
