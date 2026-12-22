import { DAY_MS, intervalFactor, RETENTION, trackItems, WORD_KNOWN_DAYS } from '@nekotype/model';
import type { ModelState, SetWord, WordSet, WordState } from '@nekotype/model';
import { createWordPlan } from '@nekotype/model/session';
import type { WordPlanTask } from '@nekotype/model/session';
import type {
  LearnKanaKey,
  LogEvent,
  MeaningEvent,
  MeaningKey,
  WordKey,
} from '@nekotype/shared/types';
import type { Answer, MeaningOutcome, MeaningPolicy, MeaningTask, Task } from '../policy';
import { adapter } from './production-plan';
import type { PlanHost } from './production-plan';

/** The longest answer time an event holds. */
const MS_CAP = 10_000;
const INTERVAL_FACTOR = intervalFactor(RETENTION);

const isWord = (key: MeaningKey): key is WordKey => key.startsWith('word:');
const dayOf = (at: number): number => Math.floor(at / DAY_MS);

/** The day a word is due whatever the look-ahead: what "late" is counted from. */
function dueDay(word: WordState): number {
  const last = dayOf(word.lastAt);
  if (word.phase === 'known') return last + WORD_KNOWN_DAYS;
  if (word.phase === 'learning') return last + 1;
  const days = (word.memory?.stability ?? 0) * INTERVAL_FACTOR;
  return Math.max(last + 1, dayOf(word.lastAt + days * DAY_MS));
}

/** The figures of a task before its answer; the plan does not see them. */
function measure(
  state: ModelState,
  task: WordPlanTask,
  now: number,
): Pick<MeaningTask, 'review' | 'late' | 'guess'> {
  if (task.kind === 'recall') return { review: false, late: 0, guess: 0 };
  const word = state.words.get(task.word.key);
  // The learned words can be ruled out; the right one and the others are left.
  const { options, right } = task.question;
  const open = options.filter(
    (key, i) => i === right || !isWord(key) || state.words.get(key)?.phase !== 'learned',
  );
  return {
    review: word?.phase === 'learned',
    late: word === undefined ? 0 : Math.max(0, dayOf(now) - dueDay(word)),
    guess: 1 / open.length,
  };
}

/** What the log says of an answer; a check read wrong writes nothing about the meaning. */
function eventOf(
  task: Extract<WordPlanTask, { word: SetWord }>,
  outcome: Exclude<MeaningOutcome, { kind: 'misread' }>,
  id: Pick<LogEvent, 'at' | 'dev' | 'n'>,
): LogEvent {
  const k = task.word.key;
  if (outcome.kind === 'shown') return { ...id, t: 'intro', k };
  const asked: Record<typeof task.kind, MeaningEvent['q']> = {
    new: 'known',
    check: 'check',
    again: 'round',
  };
  return {
    ...id,
    t: 'meaning',
    k,
    q: asked[task.kind],
    a: outcome.kind,
    ms: Math.min(MS_CAP, Math.max(0, Math.round(outcome.ms))),
    wrong: outcome.kind === 'wrong' ? outcome.chosen : null,
  };
}

/**
 * The word sessions of P13 on the production fold and plan (P13 plan, D6): it writes the events the
 * application writes and holds no rule. `sessionHost` gives the host of a session that starts at
 * `now`; `reachable`: the kana that the run has.
 */
export function wordSessions(
  set: WordSet,
  sessionHost: (now: number) => PlanHost,
  state: () => ModelState,
  reachable: (key: LearnKanaKey) => boolean,
): MeaningPolicy {
  // A run of one track never meets the words of the other.
  const words = set.words.filter(({ entry }) => entry.keys.every(reachable));
  return {
    newKana(now) {
      const track = sessionHost(now).track();
      return trackItems(track).some(({ key }) => !state().items.has(key));
    },
    progress() {
      const found = words.map(({ key }) => state().words.get(key)?.phase);
      return {
        fresh: found.filter((phase) => phase === undefined).length,
        learned: found.filter((phase) => phase === 'learned').length,
      };
    },
    session(start) {
      const host = sessionHost(start);
      const { fold } = host;
      const plan = createWordPlan({ set, track: host.track(), rng: host.rng, tz: 0 });
      const { apply, eventsOf } = adapter(host);
      const id = (at: number): Pick<LogEvent, 'at' | 'dev' | 'n'> => ({
        at,
        dev: host.deviceOf(at),
        n: host.number(),
      });
      let current: WordPlanTask | null = null;
      let started = false;
      return {
        next(now) {
          current = plan.next(fold.state, now);
          if (current === null) return undefined;
          let reads: readonly LearnKanaKey[] = [];
          if (current.kind === 'recall') reads = [current.key];
          else if (current.kind !== 'again') reads = current.word.entry.keys;
          return {
            shape: current,
            reads: reads.map(host.idOf),
            ...measure(fold.state, current, now),
          };
        },
        record(at, reads, outcome, shownAt) {
          const task = current;
          if (task === null) throw new Error('an answer to no word task');
          current = null;
          if (!started) host.emit({ ...id(at), t: 'words', tz: 0 });
          started = true;
          let wrong: readonly LearnKanaKey[] = [];
          const [first] = reads;
          if (first !== undefined) {
            const kana: Task = {
              item: first.item,
              kind: task.kind === 'recall' ? 'recall' : 'word',
              options: [],
              review: false,
            };
            const answer: Answer = {
              task: kana,
              at,
              ok: first.ok,
              ms: first.ms,
              wrong: first.confusedWith,
              reads,
              slip: first.slip === true,
            };
            wrong = apply(
              eventsOf(
                task.kind === 'recall'
                  ? task
                  : { kind: 'word', word: task.word.entry, closing: false },
                answer,
              ),
            );
          }
          if (task.kind !== 'recall') {
            if (outcome.kind !== 'misread') host.emit(eventOf(task, outcome, id(shownAt)));
          }
          plan.record(outcome.kind, wrong);
        },
      };
    },
  };
}
