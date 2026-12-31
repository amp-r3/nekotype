import { readingTokens } from '@nekotype/engine';
import { isRuleKey, verdictOf } from '@nekotype/model';
import type { Fold } from '@nekotype/model';
import type { RowId } from '@nekotype/model';
import { createPlacementPlan, createSessionPlan } from '@nekotype/model/session';
import type { SessionPlan, SessionTask, WordEntry } from '@nekotype/model/session';
import type { AnswerEvent, LearnKanaKey, LogEvent, Track } from '@nekotype/shared/types';
import { recognitionOptions } from '../options';
import type { Item } from '../items';
import type { Rng } from '../rng';
import type { Answer, KanaRead, Session, Task } from '../policy';

/** The longest answer time an event holds. */
const MS_CAP = 10_000;

/** What the adapter takes from the production policy: it holds no rule of the plan (D19). */
export interface PlanHost {
  readonly items: readonly Item[];
  readonly fold: Fold;
  readonly rng: Rng;
  readonly words: readonly WordEntry[];
  /** The words the kana session leaves to the word session, worked out when it opens (P13). */
  readonly held: ReadonlySet<string>;
  /** Whether the sound of a kana can be heard (`SessionPlanDeps.heard`); none can without it. */
  readonly heard?: ((key: LearnKanaKey) => boolean) | undefined;
  /** The track selected when a session starts. */
  readonly track: () => Track;
  readonly idOf: (key: LearnKanaKey) => number;
  readonly keyOfId: (id: number) => LearnKanaKey;
  readonly introduced: (id: number) => boolean;
  /** Applies one event; the host numbers it. */
  readonly emit: (event: LogEvent) => void;
  /** The `dev` of the events at a time. */
  readonly deviceOf: (at: number) => string;
  /** The next event number. */
  readonly number: () => number;
}

type AnswerBase = Pick<AnswerEvent, 't' | 'at' | 'dev' | 'n'>;

/** The conversions between the plan's tasks, the harness's tasks and their answers' events. */
export function adapter(host: PlanHost): {
  readonly convert: (task: SessionTask) => Task;
  readonly apply: (events: readonly LogEvent[]) => LearnKanaKey[];
  readonly eventsOf: (shape: SessionTask, answer: Answer) => LogEvent[];
} {
  const ms = (value: number): number => Math.min(MS_CAP, Math.max(0, Math.round(value)));
  const base = (at: number): AnswerBase => ({
    t: 'answer',
    at,
    dev: host.deviceOf(at),
    n: host.number(),
  });
  const keyOrNull = (id: number | undefined): LearnKanaKey | null =>
    id === undefined ? null : host.keyOfId(id);

  /** The harness's task of a plan task, and the plan task kept to log its answer. */
  const convert = (task: SessionTask): Task => {
    const id = (key: LearnKanaKey): number => host.idOf(key);
    const choice = (
      key: LearnKanaKey,
      kind: 'recognition' | 'listening' = 'recognition',
    ): Task => ({
      item: id(key),
      kind,
      options: recognitionOptions(host.items, id(key), host.introduced, host.rng),
      review: false,
    });
    switch (task.kind) {
      case 'introduction':
        return { item: id(task.key), kind: 'introduction', options: [], review: false };
      case 'recall':
        return { item: id(task.key), kind: 'recall', options: [], review: task.review };
      case 'build':
        return { item: id(task.key), kind: 'recall', options: [], review: false };
      case 'recognition':
      case 'transfer':
      case 'mismatch':
        return choice(task.key);
      case 'listening':
        return choice(task.key, 'listening');
      case 'contrast':
        return {
          item: id(task.key),
          kind: 'recognition',
          options: task.options.map(id),
          review: false,
        };
      case 'script':
        return { item: id(task.key), kind: 'script', options: [], review: false };
      case 'word': {
        const ids = task.word.keys.map(id);
        return { item: ids[0] ?? 0, kind: 'word', options: [], review: false, word: ids };
      }
      case 'rule': {
        const [first] = task.example.keys;
        if (first === undefined) throw new Error(`the example of ${task.key} has no kana`);
        return { item: id(first), kind: 'rule', options: [], review: false };
      }
      case 'fluency': {
        const ids = task.keys.map(id);
        return { item: ids[0] ?? 0, kind: 'run', options: [], review: false, word: ids };
      }
      case 'place': {
        const ids = task.keys.map(id);
        return { item: ids[0] ?? 0, kind: 'place', options: [], review: false, word: ids };
      }
    }
  };

  /**
   * The rejected keys and the reveal the app logs for a typed kana: a slip is one rejected key
   * and the answer is not `ok`; a wrong kana typed one more; a kana not known a reveal.
   */
  const typed = (
    ok: boolean,
    slip: boolean | undefined,
    wrong: LearnKanaKey | null,
    typo?: boolean,
  ): Pick<AnswerEvent, 'ok' | 'hint' | 'misses'> => {
    // A typo of the placement test (P11 plan, D4): 2 rejected keys that name no kana.
    if (typo === true) return { ok: false, hint: false, misses: 2 };
    if (slip === true) return { ok: false, hint: false, misses: 1 };
    if (ok) return { ok: true, hint: false, misses: 0 };
    return wrong === null
      ? { ok: false, hint: true, misses: 0 }
      : { ok: false, hint: false, misses: 1 };
  };

  /** Folds the events and returns the kana whose verdict was `wrong`. */
  const apply = (events: readonly LogEvent[]): LearnKanaKey[] => {
    const wrong: LearnKanaKey[] = [];
    for (const event of events) {
      if (event.t === 'answer' && !isRuleKey(event.k)) {
        if (verdictOf(event) === 'wrong' && !wrong.includes(event.k)) wrong.push(event.k);
      }
      host.emit(event);
    }
    return wrong;
  };

  const kanaEvent = (
    at: number,
    task: AnswerEvent['task'],
    key: LearnKanaKey,
    read: {
      readonly ok: boolean;
      readonly ms: number;
      readonly confusedWith: number | undefined;
      readonly slip?: boolean | undefined;
      readonly typo?: boolean | undefined;
    },
    w: string | null,
  ): AnswerEvent => {
    const wrong = keyOrNull(read.confusedWith);
    return {
      ...base(at),
      task,
      k: key,
      ...typed(read.ok, read.slip, wrong, read.typo),
      ms: ms(read.ms),
      wrong,
      alt: null,
      w,
    };
  };

  const eventsOf = (shape: SessionTask, answer: Answer): LogEvent[] => {
    const { at } = answer;
    switch (shape.kind) {
      case 'introduction':
        return [{ ...base(at), t: 'intro', k: shape.key }];
      case 'rule':
        return [{ ...base(at), t: 'intro', k: shape.key }];
      case 'recall':
      case 'build':
        return [
          kanaEvent(
            at,
            shape.kind,
            shape.key,
            { ok: answer.ok, ms: answer.ms, confusedWith: answer.wrong, slip: answer.slip },
            null,
          ),
        ];
      case 'recognition':
      case 'contrast':
      case 'transfer':
      case 'listening':
      case 'mismatch': {
        const chosen = answer.ok ? null : keyOrNull(answer.wrong);
        const alt = shape.kind === 'contrast' || shape.kind === 'mismatch' ? shape.alt : null;
        return [
          {
            ...base(at),
            task: shape.kind,
            k: shape.key,
            ok: answer.ok,
            ms: ms(answer.ms),
            hint: false,
            wrong: chosen,
            alt,
            misses: 0,
            w: null,
          },
        ];
      }
      case 'script':
        return [
          {
            ...base(at),
            task: 'script',
            k: shape.key,
            ok: true,
            ms: ms(answer.ms),
            hint: false,
            wrong: null,
            alt: null,
            misses: 0,
            w: null,
          },
        ];
      case 'word': {
        const { text } = shape.word;
        const reads = answer.reads ?? [];
        const events: LogEvent[] = [];
        let next = 0;
        for (const token of readingTokens(text) ?? []) {
          if (token.kind === 'kana') {
            const read = reads[next];
            const key = shape.word.keys[next];
            next += 1;
            if (read !== undefined && key !== undefined) {
              events.push(kanaEvent(at, 'word', key, read, text));
            }
            continue;
          }
          // The reference learner has no rules: a rule token is always right (D19).
          events.push({
            ...base(at),
            task: 'word',
            k: token.kind === 'sokuon' ? 'rule:sokuon' : 'rule:choon',
            ok: true,
            ms: 0,
            hint: false,
            wrong: null,
            alt: null,
            misses: 0,
            w: text,
          });
        }
        return events;
      }
      case 'fluency':
      case 'place':
        return (answer.reads ?? []).map((read: KanaRead) =>
          kanaEvent(at, shape.kind, host.keyOfId(read.item), read, null),
        );
    }
  };

  return { convert, apply, eventsOf };
}

/**
 * One session on the production plan (P9 plan, D19): `createSessionPlan` gives the tasks, the
 * adapter turns each into the harness's task and its answer into the events of D4, and tells the
 * plan the kana whose verdict was `wrong`.
 */
export function planSession(host: PlanHost): Session {
  const { fold } = host;
  const plan = createSessionPlan({
    track: host.track(),
    words: host.words,
    held: host.held,
    rng: host.rng,
    ...(host.heard === undefined ? {} : { heard: host.heard }),
  });
  const { convert, apply, eventsOf } = adapter(host);
  const shapes = new WeakMap<Task, SessionTask>();
  let started = false;
  let ended = false;

  return {
    kind: 'learning',
    next(now) {
      if (ended) return undefined;
      if (!started) {
        host.emit({ t: 'start', at: now, dev: host.deviceOf(now), n: host.number(), tz: 0 });
        started = true;
      }
      const planned = plan.next({ state: fold.state, stats: fold.stats }, now);
      if (planned === null) {
        host.emit({ t: 'end', at: now, dev: host.deviceOf(now), n: host.number() });
        ended = true;
        return undefined;
      }
      const task = convert(planned);
      shapes.set(task, planned);
      return task;
    },
    record(answer) {
      const shape = shapes.get(answer.task);
      if (shape === undefined) throw new Error('an answer to a task the plan did not give');
      plan.record(apply(eventsOf(shape, answer)));
    },
  };
}

/**
 * A placement test on the production placement plan (P11 plan, D4): each row a `place` task whose
 * answers are `place` events, the `test` event written with the first row, at its `at`.
 */
export function placementSession(host: PlanHost, track: Track, from: RowId | undefined): Session {
  const { fold } = host;
  const plan: SessionPlan = createPlacementPlan(
    from === undefined ? { track, rng: host.rng } : { track, rng: host.rng, from },
  );
  const { convert, apply, eventsOf } = adapter(host);
  const shapes = new WeakMap<Task, SessionTask>();
  let recorded = false;
  return {
    kind: 'learning',
    next(now) {
      const planned = plan.next({ state: fold.state, stats: fold.stats }, now);
      if (planned === null) return undefined;
      const task = convert(planned);
      shapes.set(task, planned);
      return task;
    },
    record(answer) {
      const shape = shapes.get(answer.task);
      if (shape === undefined) throw new Error('an answer to a row the test did not give');
      if (!recorded) {
        const { at } = answer;
        host.emit({ t: 'test', at, dev: host.deviceOf(at), n: host.number(), tz: 0, track });
        recorded = true;
      }
      plan.record(apply(eventsOf(shape, answer)));
    },
  };
}
