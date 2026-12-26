import { ROUND_MAX } from '@nekotype/model';
import type { SetWord } from '@nekotype/model';
import { createWordPlan } from '@nekotype/model/session';
import type { MeaningQuestion, WordPlan } from '@nekotype/model/session';
import type { MeaningEvent, MeaningKey, Rng, Track, WordKey } from '@nekotype/shared/types';
import type { LoadedSet, SetItem, Texts } from '@/entities/prompt';
import { MEANING_GUARD_MS } from '../lib/constants';
import { MARKED_ERROR } from '../lib/feedback';
import { wordsEnd } from '../lib/words-end';
import { pickRun } from './choice';
import { NOTHING_WRONG } from './introduction';
import { wordLine, wordTask } from './stream';
import type {
  BuiltTask,
  HeldScreen,
  Judged,
  SessionStore,
  TaskContext,
  TaskRun,
  TokenMarks,
  WordKit,
} from './session';
import { typedTask } from './typed';

// The tasks of a word session (P13 plan, D11; docs/spec/learning-words.md): the reading of a word is
// the stream of any word, its question a pick of four, both under one number. The module is in the
// chunk `session-words`, which a kana session never loads.

export type WordKitDeps = {
  readonly loaded: LoadedSet;
  /** `settings.learn.track` when the session opens. */
  readonly track: Track;
  readonly rng: Rng;
  /** Minutes east of UTC of this device. */
  readonly tz: number;
};

/** The kit of one word session: its plan, its tasks and its end. */
export function createWordKit({ loaded, track, rng, tz }: WordKitDeps): WordKit {
  const plan = createWordPlan({ set: loaded.set, track, rng, tz });
  const checked = new Set<WordKey>();
  /** The words with an error or `I don't know`, with the meaning chosen last. */
  const errors = new Map<WordKey, SetItem | null>();
  /** Checks answered wrong or with `I don't know`: the round takes the first of them. */
  let missed = 0;

  const itemOf = (key: MeaningKey): SetItem => {
    const item = loaded.byKey.get(key);
    if (item === undefined) throw new Error(`${key} is not in the set`);
    return item;
  };

  /** The word with its meaning, and the hints whose words may be named now. */
  const meaningScreen = (
    { key, entry }: SetWord,
    { chosen, marks }: { readonly chosen: SetItem | null; readonly marks: TokenMarks },
    ctx: TaskContext,
    store: SessionStore,
  ): HeldScreen['word'] => {
    const word = itemOf(key);
    return {
      kind: 'meaning',
      marks,
      word,
      chosen,
      hint: hintOf(word, plan, store),
      item: ctx.items.get(entry.text) ?? null,
    };
  };

  /** `q`: what the question is for; a question of the round tells the plan nothing. */
  const questionTask = (
    word: SetWord,
    { options, right }: MeaningQuestion,
    q: MeaningEvent['q'],
    ctx: TaskContext,
  ): BuiltTask => {
    const { key, entry } = word;
    const { tokens, reading, particles } = wordLine(entry.text, ctx);
    const judge = (
      store: SessionStore,
      a: MeaningEvent['a'],
      picked: MeaningKey | null,
      ms: number,
    ): Omit<Judged, 'choice'> => {
      const wrong = a === 'wrong' ? picked : null;
      store.recordMeaning({ key, q, a, ms, wrong });
      if (q === 'check') checked.add(key);
      const outcome = q === 'round' ? {} : { outcome: a };
      if (a === 'right') return { ...NOTHING_WRONG, ...outcome };
      const chosen = wrong === null ? null : itemOf(wrong);
      errors.set(key, chosen);
      if (q === 'check') missed += 1;
      return {
        wrong: [],
        // Saying so is no error: the tick stays (decision 231).
        miss: a === 'wrong',
        held: true,
        error: null,
        mixup: null,
        screens: [
          {
            word: meaningScreen(word, { chosen, marks: {} }, ctx, store),
            error: MARKED_ERROR,
            promise: [],
            ...(q === 'check' && missed <= ROUND_MAX ? { comesBack: entry.text } : {}),
          },
        ],
        ...outcome,
      };
    };
    return {
      view: {
        kind: 'meaning',
        n: ctx.n,
        round: ctx.round,
        text: entry.text,
        tokens,
        reading,
        particles,
        options: options.map(itemOf),
        right,
      },
      run: questionRun(options, right, ctx, judge),
    };
  };

  return {
    plan,

    build(task, ctx) {
      if (task.kind === 'recall') {
        const built = typedTask(task, ctx);
        if (built === null) throw new Error('a recall is a typed task');
        return built;
      }
      const { kind, word, question } = task;
      if (kind === 'again') return questionTask(word, question, 'round', ctx);

      if (kind === 'check') {
        return wordTask(word.entry, { use: 'check' }, ctx, ({ wrong, missed, marks, screens }) => {
          const base = { ...NOTHING_WRONG, wrong, miss: missed, held: missed };
          // A rule broken leaves the question; a kana read wrong puts the word off (227).
          if (wrong.length === 0) {
            return { ...base, screens, then: questionTask(word, question, 'check', ctx) };
          }
          const later: HeldScreen = {
            word: { kind: 'later', marks },
            error: MARKED_ERROR,
            promise: wrong,
          };
          return { ...base, screens: [...screens, later], outcome: 'misread' };
        });
      }

      return wordTask(
        word.entry,
        { use: 'new' },
        ctx,
        ({ wrong, missed, marks, screens }, store) => {
          const meaning: HeldScreen = {
            word: meaningScreen(word, { chosen: null, marks }, ctx, store),
            error: missed ? MARKED_ERROR : null,
            promise: wrong,
            introduces: word.key,
          };
          const base = { ...NOTHING_WRONG, wrong, miss: missed, held: true };
          if (missed) return { ...base, screens: [...screens, meaning] };
          return {
            ...base,
            screens: [{ word: { kind: 'new' }, error: null, promise: [] }, meaning],
            second: questionTask(word, question, 'known', ctx),
          };
        },
      );
    },

    end: (input) => wordsEnd({ checked, errors }, { loaded, track, tz, ...input }),
  };
}

/**
 * The hints of `word` that may be shown now, by language. One that names another word waits until
 * that word is introduced and has no check to come in the session.
 */
function hintOf(word: SetItem, plan: WordPlan, store: SessionStore): Partial<Texts> {
  const state = store.liveModelState();
  const shown: { -readonly [L in keyof Texts]?: string } = {};
  for (const language of ['en', 'ru'] as const) {
    const text = word.hint[language];
    const names = word.names[language] ?? [];
    const may = names.every((name) => state !== null && plan.mayName(state, `word:${name}`));
    if (text !== undefined && may) shown[language] = text;
  }
  return shown;
}

/**
 * A pick of four meanings, or `I don't know` by Esc. It takes nothing in its first
 * `MEANING_GUARD_MS`, so that a double tap or a held key on the screen before does not answer it.
 */
function questionRun(
  options: readonly MeaningKey[],
  right: number,
  ctx: TaskContext,
  judge: (
    store: SessionStore,
    a: MeaningEvent['a'],
    picked: MeaningKey | null,
    ms: number,
  ) => Omit<Judged, 'choice'>,
): TaskRun {
  const pick = pickRun(options.length, right, null, ctx, (store, index, correct, ms) =>
    judge(store, correct ? 'right' : 'wrong', options[index] ?? null, ms),
  );
  let shownAt: number | null = null;
  const open = (): boolean => shownAt !== null && ctx.clock.now() - shownAt >= MEANING_GUARD_MS;
  return {
    ...pick,
    attach(port) {
      shownAt = ctx.clock.now();
      pick.attach(port);
    },
    choose(index) {
      if (open()) pick.choose(index);
    },
    reveal() {
      if (shownAt === null || !open()) return null;
      const ms = ctx.clock.now() - shownAt;
      ctx.answered({
        key: null,
        record: (store) => ({ ...judge(store, 'unknown', null, ms), choice: null }),
      });
      return null;
    },
  };
}
