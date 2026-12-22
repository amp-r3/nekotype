import type {
  IntroductionEvent,
  LearnKanaKey,
  MeaningEvent,
  MeaningKey,
  Track,
  WordClass,
  WordKey,
} from '@nekotype/shared/types';
import { describe, expect, it } from 'vitest';
import {
  CHOICE_OPTIONS,
  DAY_MS,
  ROUND_MAX,
  SESSION_TASKS,
  WORD_KNOWN_DAYS,
  WORD_RIGHT,
  WORDS_NEW,
  WORDS_PLACES,
} from './constants';
import { createFold } from './fold';
import type { ItemState, ModelState } from './fold';
import { trackItems } from './items';
import { seededRng } from './rng';
import { createWordPlan } from './session';
import type { WordOutcome, WordPlan, WordPlanTask } from './session';
import { localDay } from './order';
import { intro, meaning } from './testing';
import { newWords, nextWord, sharesGroup, wordOutline } from './word-state';
import type { SetWord, SpareMeaning, WordSet, WordState } from './word-state';
import { wordEntry } from './words';

// The plan of a word session (P13 plan, D6) and what the home says of it (D5, `wordOutline`).

const HOUR = 3_600_000;
/** Eight in the morning of day 100. */
const START = 100 * DAY_MS + 8 * HOUR;
/** A task of a played session takes ten seconds. */
const TASK = 10_000;

const HIRAGANA = trackItems('hiragana').slice(0, 20);
const KATAKANA = trackItems('katakana').slice(0, 20);

function setWord(
  text: string,
  over: Partial<Pick<SetWord, 'also' | 'cls' | 'groups'>> = {},
): SetWord {
  const entry = wordEntry(text);
  if (entry === null) throw new Error(`not a word: ${text}`);
  return { key: `word:${text}`, entry, also: null, cls: 'noun', groups: [], ...over };
}

/** `count` words of two different kana, nouns without a group. */
function nouns(track: Track, count: number): SetWord[] {
  const items = track === 'hiragana' ? HIRAGANA : KATAKANA;
  return items
    .flatMap((a) => items.filter((b) => b !== a).map((b) => setWord(a.kana + b.kana)))
    .slice(0, count);
}

const spares = (track: Track, cls: WordClass, count = 4): SpareMeaning[] =>
  Array.from({ length: count }, (_, i) => ({
    key: `spare:${track}-${cls}-${i}`,
    track,
    cls,
    groups: [],
  }));

const setOf = (words: readonly SetWord[], more: readonly SpareMeaning[] = []): WordSet => ({
  words,
  spares: [...spares('hiragana', 'noun'), ...spares('katakana', 'noun'), ...more],
});

/** The word at `index` of `words`. */
function at<T>(words: readonly T[], index: number): T {
  const word = words[index];
  if (word === undefined) throw new Error(`nothing at ${index}`);
  return word;
}

const LEARNED: ItemState = {
  phase: 'learned',
  memory: { difficulty: 5, stability: 1000 },
  lastAt: START - DAY_MS,
  lastDay: 99,
  streak: 0,
  lastTask: 0,
  stepAt: START - DAY_MS,
};

type States = readonly (readonly [WordKey, WordState])[];

/** Every kana learned but the last of each track of `without`, and the words of `words`. */
function stateOf(words: States = [], without: readonly Track[] = []): ModelState {
  const items = new Map<LearnKanaKey, ItemState>();
  for (const track of ['hiragana', 'katakana'] as const) {
    const all = trackItems(track);
    const known = without.includes(track) ? all.slice(0, -1) : all;
    for (const { key } of known) items.set(key, LEARNED);
  }
  return { ...createFold({ stats: false }).state, items, words: new Map(words) };
}

/** The words of a fold: their events move the state by the fold's own rule. */
class Log {
  constructor(
    public state: ModelState,
    private readonly tz = 0,
  ) {}

  apply(event: IntroductionEvent | MeaningEvent): void {
    const { k } = event;
    if (!k.startsWith('word:')) throw new Error(`${k} is no word`);
    const key: WordKey = `word:${k.slice('word:'.length)}`;
    const words = new Map(this.state.words);
    const word = nextWord(words.get(key), event, localDay(event.at, this.tz));
    if (word !== undefined) words.set(key, word);
    this.state = { ...this.state, words };
  }
}

/** A word being learned, last seen a day before `START`. */
const learning = (over: Partial<WordState> = {}): WordState => ({
  phase: 'learning',
  right: 0,
  memory: null,
  lastAt: START - DAY_MS,
  lastDay: 99,
  newDay: 99,
  confused: [],
  ...over,
});
/** A learned word, not due for years. */
const learned = (over: Partial<WordState> = {}): WordState =>
  learning({
    phase: 'learned',
    right: WORD_RIGHT,
    memory: { difficulty: 5, stability: 2000 },
    ...over,
  });
const all = (words: readonly SetWord[], state: WordState): States =>
  words.map(({ key }) => [key, state] as const);
const three = (): [SetWord, SetWord, SetWord] => {
  const words = nouns('hiragana', 3);
  return [at(words, 0), at(words, 1), at(words, 2)];
};

type Asked = Extract<WordPlanTask, { word: SetWord }>;
type Played = { readonly task: WordPlanTask; readonly size: number };
type Options = {
  readonly track?: Track;
  readonly answer?: (task: Asked) => WordOutcome;
  /** The kana read wrong in a task. */
  readonly wrong?: (task: Asked) => readonly LearnKanaKey[];
  readonly seed?: number;
};

const planOf = (set: WordSet, track: Track = 'hiragana', seed = 1): WordPlan =>
  createWordPlan({ set, track, rng: seededRng(seed), tz: 0 });

/** The event of an answer: what the application writes for it, without the reading. */
function eventOf(
  task: Asked,
  outcome: WordOutcome,
  now: number,
): IntroductionEvent | MeaningEvent | null {
  const { key } = task.word;
  const over = { at: now };
  if (outcome === 'misread') return null;
  if (outcome === 'shown') return intro(key, over);
  const wrong = task.question.options.find((_, i) => i !== task.question.right) ?? null;
  return meaning(key, {
    ...over,
    q: task.kind === 'new' ? 'known' : task.kind === 'check' ? 'check' : 'round',
    a: outcome,
    wrong: outcome === 'wrong' ? wrong : null,
  });
}

/** Plays a session to its end: the checks right and the new words shown, unless `answer` says. */
function play(fold: Log, set: WordSet, now: number, options: Options = {}): readonly Played[] {
  const plan = planOf(set, options.track, options.seed);
  const played: Played[] = [];
  let time = now;
  for (let task = plan.next(fold.state, time); task !== null; task = plan.next(fold.state, time)) {
    if (played.length > 2 * SESSION_TASKS) throw new Error('the session does not end');
    played.push({ task, size: plan.size(fold.state, time) });
    if (task.kind === 'recall') continue;
    const outcome = options.answer?.(task) ?? (task.kind === 'new' ? 'shown' : 'right');
    const event = eventOf(task, outcome, time);
    if (event !== null) fold.apply(event);
    plan.record(outcome, options.wrong?.(task) ?? []);
    time += TASK;
  }
  expect(plan.next(fold.state, time)).toBeNull();
  return played;
}

const keysOf = (played: readonly Played[], ...kinds: readonly WordPlanTask['kind'][]): WordKey[] =>
  played.flatMap(({ task }) =>
    task.kind !== 'recall' && kinds.includes(task.kind) ? [task.word.key] : [],
  );
/** The kinds of the session without its round, a letter each. */
const shape = (played: readonly Played[]): string =>
  played.map(({ task }) => (task.kind === 'new' ? 'n' : task.kind === 'check' ? 'c' : '')).join('');

describe('the checks of a word session', () => {
  it('come by predicted recall, the lowest first, and at most 30', () => {
    const words = nouns('hiragana', 40);
    // A greater stability for each next word, so the last are the best remembered.
    const states = words.map(({ key }, i): [WordKey, WordState] => [
      key,
      learning({ memory: i === 5 ? null : { difficulty: 5, stability: 1 + i } }),
    ]);
    const fold = new Log(stateOf(states));
    const played = play(fold, setOf(words), START);
    const order = [at(words, 5), ...words.filter((_, i) => i !== 5)].map(({ key }) => key);
    expect(keysOf(played, 'check')).toEqual(order.slice(0, SESSION_TASKS));
    expect(keysOf(played, 'new')).toEqual([]);
    expect(at(played, 0).size).toBe(SESSION_TASKS);
  });

  it('leave a word that is not due, and take one whose kana went back to learning', () => {
    const [a, b, c] = three();
    const state = stateOf([
      [a.key, learning()],
      [b.key, learning({ lastAt: START - HOUR, lastDay: 100 })],
      [c.key, learned()],
    ]);
    const items = new Map(state.items);
    for (const key of a.entry.keys) items.set(key, { ...LEARNED, phase: 'learning' });
    const fold = new Log({ ...state, items });
    expect(keysOf(play(fold, setOf([a, b, c]), START), 'check')).toEqual([a.key]);
  });

  it('drop a word whose check came from another device meanwhile', () => {
    const words = nouns('hiragana', 3);
    const fold = new Log(stateOf(all(words, learning())));
    const plan = planOf(setOf(words));
    plan.next(fold.state, START);
    plan.record('misread', []);
    fold.apply(meaning(at(words, 1).key, { at: START + 1, dev: 'd2' }));
    expect(plan.size(fold.state, START + TASK)).toBe(3);
    expect(plan.next(fold.state, START + TASK)).toMatchObject({ kind: 'check', word: words[2] });
  });

  it('keep a word that the first answer of the sitting makes due later', () => {
    const words = nouns('hiragana', 2);
    // Due within the 12 hours ahead of the default horizon, and not within two.
    const state = stateOf(all(words, learned({ memory: { difficulty: 5, stability: 1.3 } })));
    const set = setOf(words);
    const plan = planOf(set);
    const reviews = (of: ModelState) =>
      wordOutline(of, set, { clock: { now: START, tz: 0 }, track: 'hiragana' }).reviews;
    expect(reviews(state)).toBe(2);
    plan.next(state, START);
    plan.record('misread', []);
    // The first answer brings the gap before it.
    const after = { ...state, learner: { ...state.learner, gaps: [2 * HOUR] } };
    expect(reviews(after)).toBe(0);
    expect(plan.next(after, START + TASK)).toMatchObject({ kind: 'check', word: words[1] });
  });

  it('ask a word read wrong once more, at the end of the queue', () => {
    const words = nouns('hiragana', 3);
    const first = at(words, 0);
    const fold = new Log(stateOf(all(words, learning())));
    const played = play(fold, setOf(words), START, {
      answer: ({ word }) => (word === first ? 'misread' : 'right'),
    });
    expect(keysOf(played, 'check')).toEqual([...words, first].map(({ key }) => key));
    expect(played.map(({ size }) => size)).toEqual([3, 4, 4, 4]);
    // Nothing is recorded about its meaning, and it has no place in the round.
    expect(fold.state.words.get(first.key)).toEqual(learning());
    expect(keysOf(played, 'again')).toEqual([]);
  });

  it('do not pass 30 tasks for a word read wrong', () => {
    const words = nouns('hiragana', 29);
    const fold = new Log(stateOf(all(words, learning())));
    const played = play(fold, setOf(words), START, { answer: () => 'misread' });
    expect(played).toHaveLength(SESSION_TASKS);
    expect(played.map(({ size }) => size)).toEqual([29, ...Array<number>(29).fill(30)]);
    expect(keysOf(played, 'check').slice(-1)).toEqual([at(words, 0).key]);
  });
});

describe('the new words of a word session', () => {
  it.each([
    [['hiragana'] as const, 0],
    [[], 1],
  ] as const)('are limited by the day, over all its sessions (new kana: %j)', (without, limit) => {
    const words = nouns('hiragana', 40);
    const fold = new Log(stateOf([], without));
    const set = setOf(words);
    const first = keysOf(play(fold, set, START), 'new');
    expect(first).toEqual(words.slice(0, WORDS_NEW[limit]).map(({ key }) => key));
    expect(play(fold, set, START + 10 * HOUR)).toEqual([]);
    expect(keysOf(play(fold, set, START + DAY_MS), 'new')).toHaveLength(WORDS_NEW[limit]);
  });

  it('count the day in the zone of the device', () => {
    const words = nouns('hiragana', 20);
    const fold = new Log(stateOf(), 540);
    play(fold, setOf(words), START);
    const next = (now: number) =>
      newWords(fold.state, setOf(words), { clock: { now, tz: 540 }, track: 'hiragana' }, 30);
    // Midnight there is 15:00 UTC.
    expect(next(100 * DAY_MS + 15 * HOUR - 1)).toHaveLength(0);
    expect(next(100 * DAY_MS + 15 * HOUR)).toHaveLength(WORDS_NEW[1]);
  });

  it.each([
    [['hiragana'] as const, 0],
    [[], 1],
  ] as const)('come only into a free place (new kana: %j)', (without, limit) => {
    const words = nouns('hiragana', 40);
    const places = WORDS_PLACES[limit];
    const open = (taken: number): number => {
      const state = stateOf(all(words.slice(0, taken), learning()), without);
      const ctx = { clock: { now: START, tz: 0 }, track: 'hiragana' } as const;
      return newWords(state, setOf(words), ctx, SESSION_TASKS).length;
    };
    expect(open(places - 2)).toBe(2);
    expect(open(places)).toBe(0);
    expect(open(places + 1)).toBe(0);
  });

  it('wait while a failed learned word takes the last place', () => {
    const words = nouns('hiragana', 40);
    const failed = at(words, 0);
    const state = stateOf([
      ...all(words.slice(1, WORDS_PLACES[1]), learning({ lastAt: START, lastDay: 100 })),
      [failed.key, learned({ memory: { difficulty: 5, stability: 0.5 } })],
    ]);
    const set = setOf(words);
    const session = (outcome: WordOutcome): string =>
      shape(
        play(new Log(state), set, START, {
          answer: ({ kind }) => (kind === 'check' ? outcome : 'shown'),
        }),
      );
    expect(session('right')).toBe('cn');
    expect(session('wrong')).toBe('c');
    expect(session('unknown')).toBe('c');
  });

  it('stand between the checks, one after every step of them', () => {
    const words = nouns('hiragana', 40);
    // Learned words that are due hold no place.
    const due = learned({ memory: { difficulty: 5, stability: 0.5 } });
    const session = (count: number, without: readonly Track[] = []): string =>
      shape(play(new Log(stateOf(all(words.slice(0, count), due), without)), setOf(words), START));
    // 8 checks and 3 a day: a step of 2.
    expect(session(8, ['hiragana'])).toBe('ccnccnccncc');
    expect(session(0, ['hiragana'])).toBe('nnn');
    // 8 checks and 6 a day: a step of 2, and the rest after the checks.
    expect(session(8)).toBe('ccnccnccnccnnn');
  });

  it('take only the room the checks leave', () => {
    const words = nouns('hiragana', 60);
    // Learned words that are due hold no place.
    const due = learned({ memory: { difficulty: 5, stability: 0.5 } });
    for (const [count, fresh] of [
      [28, 2],
      [30, 0],
    ] as const) {
      const fold = new Log(stateOf(all(words.slice(0, count), due)));
      const played = play(fold, setOf(words), START);
      expect(keysOf(played, 'new')).toHaveLength(fresh);
      expect(shape(played)).toHaveLength(SESSION_TASKS);
    }
  });

  it('are those of the selected track first, then the other one, once available', () => {
    const katakana = nouns('katakana', 2);
    const hiragana = nouns('hiragana', 2);
    const set = setOf([...hiragana, setWord('あっか'), ...katakana]);
    const fold = new Log(stateOf());
    // あっか waits for its rule.
    expect(keysOf(play(fold, set, START, { track: 'katakana' }), 'new')).toEqual(
      [...katakana, ...hiragana].map(({ key }) => key),
    );
  });

  it('wait for a word of their group until it is learned', () => {
    const groups = ['this-that'];
    const [a, b, c] = three();
    const set = setOf([{ ...a, groups }, { ...b, groups: ['very', ...groups] }, c]);
    const fold = new Log(stateOf());
    expect(keysOf(play(fold, set, START), 'new')).toEqual([a.key, c.key]);
    for (let day = 1; day < WORD_RIGHT; day += 1) {
      expect(keysOf(play(fold, set, START + day * DAY_MS), 'new')).toEqual([]);
    }
    // Learned in this session, so the next word of the group comes in it.
    expect(keysOf(play(fold, set, START + WORD_RIGHT * DAY_MS), 'new')).toEqual([b.key]);
  });
});

describe('a word said to be known', () => {
  it('uses neither limit nor its group, has no place in the round and comes back in 3 days', () => {
    const groups = ['this-that'];
    const words = nouns('hiragana', 12).map((word, i) => (i < 2 ? { ...word, groups } : word));
    const set = setOf(words);
    const known = words.slice(0, 4).map(({ key }) => key);
    const fold = new Log(stateOf([], ['hiragana']));
    const played = play(fold, set, START, {
      answer: ({ kind, word }) => (kind === 'new' && !known.includes(word.key) ? 'shown' : 'right'),
    });
    const fresh = keysOf(played, 'new');
    expect(fresh).toEqual(words.slice(0, 7).map(({ key }) => key));
    expect(keysOf(played, 'again')).toEqual(fresh.slice(4));
    const due = (day: number) => keysOf(play(fold, set, START + day * DAY_MS), 'check');
    expect(due(WORD_KNOWN_DAYS - 1)).not.toContain(known[0]);
    expect(due(WORD_KNOWN_DAYS)).toEqual(expect.arrayContaining(known));
    expect(fold.state.words.get(at(known, 0))?.phase).toBe('learned');
  });

  it('is introduced after an error or "I don\'t know"', () => {
    const words = nouns('hiragana', 2);
    const fold = new Log(stateOf());
    const played = play(fold, setOf(words), START, {
      answer: ({ kind, word }) =>
        kind === 'again' ? 'right' : word === words[0] ? 'wrong' : 'unknown',
    });
    expect(keysOf(played, 'again')).toEqual(words.map(({ key }) => key));
    expect(fold.state.words.get(at(words, 0).key)).toMatchObject({ phase: 'learning', right: 0 });
  });
});

describe('the round of a word session', () => {
  it('holds the kana read wrong, the new words, then the missed ones, and moves nothing', () => {
    const words = nouns('hiragana', 12);
    const due = words.slice(0, 7);
    const kana = HIRAGANA.map(({ key }) => key);
    const fold = new Log(stateOf(all(due, learning()), ['hiragana']));
    const plan = planOf(setOf(words));
    let time = START;
    let i = 0;
    while (plan.round === null) {
      const task = plan.next(fold.state, time);
      if (task === null || task.kind === 'recall' || task.kind === 'again') break;
      const outcome = task.kind === 'new' ? 'shown' : i % 2 === 0 ? 'wrong' : 'unknown';
      const event = eventOf(task, outcome, time);
      if (event !== null) fold.apply(event);
      // The same kana again with each task: it stands in the round once.
      plan.record(outcome, [at(kana, 0), at(kana, i)]);
      i += 1;
      time += TASK;
    }
    const before = fold.state.words;
    expect(plan.count).toBe(10);
    expect(plan.round).toEqual([
      ...kana.slice(0, ROUND_MAX).map((key) => ({ kind: 'kana', key })),
      ...words.slice(7, 10).map((word) => ({ kind: 'new', word })),
      ...due.slice(0, ROUND_MAX).map((word) => ({ kind: 'missed', word })),
    ]);
    const size = plan.round?.length ?? 0;
    for (let given = 1; given < size; given += 1) {
      expect(plan.roundCount).toBe(given);
      plan.record('wrong', [at(kana, 9)]);
      const task = plan.next(fold.state, time);
      if (given < ROUND_MAX) {
        const key = at(kana, given);
        expect(task).toEqual({ kind: 'recall', key, review: false, round: true });
      } else {
        const item = at(plan.round ?? [], given);
        expect(task).toMatchObject({
          kind: 'again',
          word: item.kind === 'kana' ? null : item.word,
        });
      }
      const event = task?.kind === 'again' ? eventOf(task, 'wrong', (time += TASK)) : null;
      if (event !== null) fold.apply(event);
    }
    expect(plan.next(fold.state, time)).toBeNull();
    expect(plan.size(fold.state, time)).toBe(10);
    expect(fold.state.words).toEqual(before);
  });

  it('is empty after a session without a new word or an error, and with nothing to do', () => {
    const words = nouns('hiragana', 1);
    const fold = new Log(stateOf(all(words, learning())));
    expect(play(fold, setOf(words), START)).toHaveLength(1);
    const plan = planOf(setOf(words));
    expect(plan.next(fold.state, START + HOUR)).toBeNull();
    expect(plan.round).toEqual([]);
    expect(plan.count).toBe(0);
  });
});

describe('the options of a question', () => {
  const VERBS = nouns('hiragana', 60)
    .slice(40)
    .map((word): SetWord => ({ ...word, cls: 'verb' }));
  const grouped = nouns('hiragana', 40).map((word, i): SetWord => {
    const pair = `pair-${Math.floor(i / 2)}`;
    return { ...word, groups: i % 5 === 0 ? [pair, 'fives'] : [pair] };
  });
  const katakana = nouns('katakana', 10);
  const set = setOf([...grouped, ...VERBS, ...katakana], spares('hiragana', 'verb'));
  const meanings = new Map<MeaningKey, { track: Track; cls: WordClass; groups: readonly string[] }>(
    [
      ...set.words.map(
        ({ key, entry, cls, groups }) => [key, { track: entry.track, cls, groups }] as const,
      ),
      ...set.spares.map((spare) => [spare.key, spare] as const),
    ],
  );

  it('are four, of one alphabet, class and no common group, and give no check away', () => {
    const fold = new Log(stateOf());
    let asked = 0;
    for (let day = 0; day < 40; day += 1) {
      const played = play(fold, set, START + day * DAY_MS, {
        seed: day,
        answer: ({ kind }) =>
          kind === 'new' ? 'shown' : day % 4 === 1 ? 'wrong' : day % 7 === 1 ? 'misread' : 'right',
      });
      const checks = played.map(({ task }) => (task.kind === 'check' ? task.word.key : null));
      played.forEach(({ task }, i) => {
        if (task.kind === 'recall') return;
        asked += 1;
        const { options, right } = task.question;
        expect(options[right]).toBe(task.word.key);
        expect(new Set(options).size).toBe(CHOICE_OPTIONS);
        const found = options.map((key) => meanings.get(key));
        for (const [n, option] of found.entries()) {
          expect(option).toMatchObject({ track: task.word.entry.track, cls: task.word.cls });
          for (const other of found.slice(n + 1)) {
            expect(sharesGroup(option?.groups ?? [], other?.groups ?? [])).toBe(false);
          }
        }
        for (const later of checks.slice(i + 1)) {
          if (later !== task.word.key) expect(options).not.toContain(later);
        }
      });
    }
    expect(asked).toBeGreaterThan(200);
  });

  /** How the wrong options of `word` split, over many draws. */
  function split(state: ModelState, words: readonly SetWord[]): ReadonlySet<string> {
    const found = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      const task = planOf(setOf(words), 'hiragana', seed).next(state, START);
      if (task === null || task.kind === 'recall') throw new Error('no question');
      const kinds = task.question.options
        .filter((key) => key !== task.word.key)
        .map((key) => {
          const word = words.find((w) => w.key === key);
          return word === undefined ? 'spare' : (state.words.get(word.key)?.phase ?? 'new');
        });
      found.add(kinds.sort().join(' '));
    }
    return found;
  }

  it('are not learned yet in two of three: being learned, then new, then spare', () => {
    const words = nouns('hiragana', 12);
    const asked = at(words, 0);
    const rest = words.slice(1);
    const due = [[asked.key, learning()]] as const;
    // Not due today, so none of them is a check to come.
    const sameDay = learning({ lastAt: START, lastDay: 100 });
    const learnedRest = all(rest, learned());
    expect(split(stateOf([...due, ...learnedRest]), words)).toEqual(
      new Set(['learned spare spare']),
    );
    const oneNew = learnedRest.slice(1);
    expect(split(stateOf([...due, ...oneNew]), words)).toEqual(new Set(['learned new spare']));
    const two = all(rest.slice(0, 2), sameDay);
    expect(split(stateOf([...due, ...learnedRest, ...two]), words)).toEqual(
      new Set(['learned learning learning']),
    );
    // A word said to be known stands with the learned ones.
    const known = all(rest, learned({ phase: 'known', lastAt: START, lastDay: 100 }));
    expect(split(stateOf([...due, ...known]), words)).toEqual(new Set(['known spare spare']));
  });

  it('start with a meaning the learner has confused with the word', () => {
    const words = nouns('hiragana', 40);
    const confused = [at(words, 20).key, at(words, 30).key];
    const state = stateOf([[at(words, 0).key, learning({ confused })]]);
    for (let seed = 0; seed < 20; seed += 1) {
      const task = planOf(setOf(words), 'hiragana', seed).next(state, START);
      if (task?.kind !== 'check') throw new Error('no check');
      expect(task.question.options).toEqual(expect.arrayContaining(confused));
    }
  });

  it('and their places change with the draws, and only with them', () => {
    const words = nouns('hiragana', 40);
    const state = stateOf(all(words.slice(0, 1), learning()));
    const task = (seed: number) => planOf(setOf(words), 'hiragana', seed).next(state, START);
    expect(task(3)).toEqual(task(3));
    const places = new Set<number>();
    for (let seed = 0; seed < 40; seed += 1) {
      const given = task(seed);
      if (given?.kind === 'check') places.add(given.question.right);
    }
    expect(places.size).toBe(CHOICE_OPTIONS);
  });
});

describe('what a hint may name', () => {
  it('is a word introduced, with no check of it to come', () => {
    const [a, b, c] = three();
    const states = all([a, b], learning());
    const fold = new Log(stateOf(states));
    const plan = planOf(setOf([a, b, c]));
    const named = () => [a, b, c].map(({ key }) => plan.mayName(fold.state, key));
    plan.next(fold.state, START);
    expect(named()).toEqual([true, false, false]);
    // Read wrong, it is asked once more.
    plan.record('misread', []);
    expect(named()).toEqual([false, false, false]);
    // A step of 1: the new word comes after the first check.
    expect(plan.next(fold.state, START + TASK)).toMatchObject({ kind: 'new', word: c });
    fold.apply(intro(c.key, { at: START + TASK }));
    plan.record('shown', []);
    expect(named()).toEqual([false, false, true]);
    plan.next(fold.state, START + 2 * TASK);
    expect(named()).toEqual([false, true, true]);
  });
});

describe('the size of a word session', () => {
  const words = nouns('hiragana', 100);
  const ctx = { clock: { now: START, tz: 0 }, track: 'hiragana' } as const;
  const due = learned({ memory: { difficulty: 5, stability: 0.5 } });

  it.each([
    [0, 0],
    [0, 4],
    [5, 3],
    [12, 9],
    [25, 0],
    [28, 0],
    [40, 5],
  ])('is what the outline says before it: %i learned words due, %i being learned', (a, b) => {
    const states = [...all(words.slice(0, a), due), ...all(words.slice(a, a + b), learning())];
    for (const without of [[], ['hiragana']] as const) {
      const fold = new Log(stateOf(states, without));
      const set = setOf(words);
      const { reviews, fresh, more, nextDay } = wordOutline(fold.state, set, ctx);
      expect(planOf(set).size(fold.state, START)).toBe(reviews + fresh);
      expect(reviews + more).toBe(a + b);
      expect(nextDay).toBe(a + b === 0 ? null : 100);
      const played = play(fold, set, START);
      expect(keysOf(played, 'check')).toHaveLength(reviews);
      expect(keysOf(played, 'new')).toHaveLength(fresh);
      const session = played.filter(({ task }) => task.kind !== 'again');
      expect(session.map(({ size }) => size)).toEqual(
        Array<number>(reviews + fresh).fill(reviews + fresh),
      );
    }
  });

  it('is never under the outline when the checks set places free', () => {
    const states = all(words.slice(0, WORDS_PLACES[1]), learning({ right: WORD_RIGHT - 1 }));
    const fold = new Log(stateOf(states));
    const set = setOf(words);
    expect(wordOutline(fold.state, set, ctx)).toMatchObject({ reviews: 20, fresh: 0 });
    const played = play(fold, set, START);
    expect(keysOf(played, 'new')).toHaveLength(WORDS_NEW[1]);
  });

  it('has the first check day of all its words', () => {
    const [a, b, c] = three();
    const later = learning({ lastAt: START, lastDay: 100 });
    const state = stateOf([
      [a.key, learned()],
      [b.key, later],
    ]);
    expect(wordOutline(state, setOf([a, b, c]), ctx)).toMatchObject({ reviews: 0, nextDay: 101 });
    // A word that left the set counts for nothing.
    expect(wordOutline(state, setOf([c]), ctx).nextDay).toBeNull();
  });
});
