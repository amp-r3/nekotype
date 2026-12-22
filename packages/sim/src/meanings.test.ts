import { DAY_MS } from '@nekotype/model';
import { describe, expect, it } from 'vitest';
import { createMeaningLearner, MEANING_REFERENCE } from './meaning-learner';
import { setMeanings, sharesGroup } from './meanings';
import type { Meaning } from './meanings';
import { createProductionPolicy } from './policies/production';
import { WORD_RULES, WordModel } from './policies/word-rules';
import type { WordContext, WordOutcome, WordTask } from './policies/word-rules';
import { createRng } from './rng';
import { simulate } from './run';

const LIST = setMeanings();
const HOUR = 3_600_000;
const START = 100 * DAY_MS + 8 * HOUR;
const RIGHT: WordOutcome = { kind: 'right', chosen: undefined };
const UNKNOWN: WordOutcome = { kind: 'unknown', chosen: undefined };
const WRONG: WordOutcome = { kind: 'wrong', chosen: undefined };
const SHOWN: WordOutcome = { kind: 'shown' };

const ctx = (newKana = false): WordContext => ({
  track: 'hiragana',
  newKana,
  horizonMs: 12 * HOUR,
  available: () => true,
});

const at = (index: number): Meaning => {
  const meaning = LIST[index];
  if (meaning === undefined) throw new Error(`no meaning ${index}`);
  return meaning;
};

/** Plays a session: `answer` for the checks, the meaning shown at each introduction. */
function play(
  model: WordModel,
  now: number,
  answer: (task: WordTask) => WordOutcome = () => RIGHT,
  context: WordContext = ctx(),
): readonly WordTask[] {
  const session = model.session(context, now);
  const tasks: WordTask[] = [];
  for (let task = session.next(now); task !== undefined; task = session.next(now)) {
    tasks.push(task);
    session.record(task.kind === 'introduction' ? SHOWN : answer(task), [], now);
  }
  return tasks;
}

const introducedIn = (tasks: readonly WordTask[]): readonly number[] =>
  tasks.flatMap((task) => (task.kind === 'introduction' ? [task.meaning.index] : []));

describe('the table of the words', () => {
  it('reads every row, and the spare meanings after them', () => {
    const words = LIST.filter((m) => m.word !== null);
    expect(words).toHaveLength(373);
    expect(LIST.every((m, i) => m.index === i)).toBe(true);
    expect(words.map((m) => m.word?.text)).toContain('あっ');
  });

  it('has 12 spare meanings of each part of speech in hiragana, and 30 katakana nouns', () => {
    const counts: Record<string, number> = {};
    for (const { word, track, cls } of LIST) {
      if (word === null) counts[`${track} ${cls}`] = (counts[`${track} ${cls}`] ?? 0) + 1;
    }
    expect(counts).toEqual({
      'hiragana noun': 12,
      'hiragana verb': 12,
      'hiragana adjective': 12,
      'hiragana adverb': 12,
      'hiragana pointing': 12,
      'hiragana phrase': 12,
      'katakana noun': 30,
    });
  });

  it('names every meaning once, a spare one in lower case with hyphens', () => {
    expect(new Set(LIST.map((m) => m.id)).size).toBe(LIST.length);
    for (const { id, word } of LIST) if (word === null) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  /** The wordings of a meaning, without the notes in brackets. */
  const wordings = (text: string): readonly string[] =>
    text
      .replace(/\(.*?\)/g, '')
      .split(/[;,]/)
      .map((part) => part.replace(/[!?]/g, '').trim().toLowerCase())
      .filter((part) => part !== '');

  it('gives no spare meaning a wording of another meaning it can stand beside', () => {
    const clashes: string[] = [];
    for (const spare of LIST.filter((m) => m.word === null)) {
      expect(spare.shown.every((text) => wordings(text).length > 0)).toBe(true);
      for (const other of LIST) {
        if (other === spare || other.track !== spare.track || other.cls !== spare.cls) continue;
        if (sharesGroup(spare, other)) continue;
        spare.shown.forEach((text, language) => {
          const taken = wordings(other.shown[language] ?? '');
          if (wordings(text).some((part) => taken.includes(part))) {
            clashes.push(`${text} / ${other.shown[language] ?? ''}`);
          }
        });
      }
    }
    expect(clashes).toEqual([]);
  });

  it('names in a spare meaning only groups that a word has', () => {
    const known = new Set(LIST.flatMap((m) => (m.word === null ? [] : [...m.groups])));
    const unknown = LIST.flatMap((m) => [...m.groups]).filter((group) => !known.has(group));
    expect(unknown).toEqual([]);
  });

  it('leaves every word at least 6 spare meanings to stand beside it', () => {
    for (const word of LIST.filter((m) => m.word !== null)) {
      const beside = LIST.filter(
        (m) =>
          m.word === null && m.track === word.track && m.cls === word.cls && !sharesGroup(m, word),
      );
      expect(beside.length, word.word?.text).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('the rules of the word session', () => {
  it('introduces 3 words a day while there is new kana, 6 after, over all sessions', () => {
    const busy = new WordModel(LIST, createRng(1));
    expect(introducedIn(play(busy, START, undefined, ctx(true)))).toHaveLength(3);
    expect(introducedIn(play(busy, START + 8 * HOUR, undefined, ctx(true)))).toHaveLength(0);
    const free = new WordModel(LIST, createRng(1));
    expect(introducedIn(play(free, START))).toHaveLength(6);
  });

  it('asks each new word once in the round, which moves nothing', () => {
    const model = new WordModel(LIST, createRng(1));
    const tasks = play(model, START, () => WRONG);
    const asked = tasks.flatMap((task) => (task.kind === 'ask' ? [task.meaning.index] : []));
    expect(asked).toEqual(introducedIn(tasks));
    expect(model.state(asked[0] ?? -1)).toMatchObject({
      phase: 'learning',
      count: 0,
      memory: null,
    });
  });

  it('learns a word by its right checks, one a day; an error takes a learned word back', () => {
    const model = new WordModel(LIST, createRng(1));
    const [first = -1] = introducedIn(play(model, START));
    expect(play(model, START + 7 * HOUR).some((task) => task.kind === 'check')).toBe(false);
    for (let day = 1; day <= WORD_RULES.learnedAt; day += 1) {
      expect(model.state(first).phase).toBe('learning');
      play(model, START + day * DAY_MS);
    }
    expect(model.state(first).phase).toBe('learned');
    const due = START + 60 * DAY_MS;
    play(model, due, (task) =>
      task.kind === 'check' && task.meaning.index === first ? WRONG : RIGHT,
    );
    expect(model.state(first)).toMatchObject({ phase: 'learning', count: 1 });
  });

  it('takes one step back at "I don\'t know", and all of them at an error', () => {
    for (const [outcome, count] of [
      [UNKNOWN, 1],
      [WRONG, 0],
    ] as const) {
      const model = new WordModel(LIST, createRng(1));
      const [first = -1] = introducedIn(play(model, START));
      play(model, START + DAY_MS);
      play(model, START + 2 * DAY_MS);
      play(model, START + 3 * DAY_MS, () => outcome);
      expect(model.state(first).count).toBe(count);
    }
  });

  it('asks a known word again after 3 days, outside the limits', () => {
    const model = new WordModel(LIST, createRng(1));
    const session = model.session(ctx(true), START);
    let known = 0;
    let shown = 0;
    for (let task = session.next(START); task !== undefined; task = session.next(START)) {
      const claim = task.kind === 'introduction' && known < 4;
      if (claim) known += 1;
      else if (task.kind === 'introduction') shown += 1;
      session.record(claim ? RIGHT : SHOWN, [], START);
    }
    expect([known, shown]).toEqual([4, 3]);
    expect(model.isDue(0, START + 2 * DAY_MS, 0)).toBe(false);
    play(model, START + 3 * DAY_MS);
    expect(model.state(0).phase).toBe('learned');
  });

  it('skips the question of a misread word and asks it once more', () => {
    const model = new WordModel(LIST, createRng(1));
    const [first = -1] = introducedIn(play(model, START));
    const tasks = play(model, START + DAY_MS, (task) =>
      task.kind === 'check' && task.meaning.index === first ? { kind: 'misread' } : RIGHT,
    );
    const checks = tasks.filter((t) => t.kind === 'check' && t.meaning.index === first);
    expect(checks).toHaveLength(2);
    expect(model.state(first)).toMatchObject({ count: 0, memory: null });
    expect(model.isDue(first, START + DAY_MS + HOUR, 0)).toBe(true);
  });

  it('never learns two words of a group at a time', () => {
    const model = new WordModel(LIST, createRng(1));
    for (let day = 0; day < 40; day += 1) {
      play(model, START + day * DAY_MS, () => (day % 3 === 0 ? WRONG : RIGHT));
      // A relearned word may meet one introduced since: only the new ones are held back.
      const fresh = LIST.filter((m) => {
        const state = model.state(m.index);
        return state.phase === 'learning' && state.memory === null;
      });
      for (const a of fresh)
        for (const b of fresh) if (a !== b) expect(sharesGroup(a, b)).toBe(false);
    }
  });

  it('offers four meanings of one alphabet and part of speech, no group twice', () => {
    const model = new WordModel(LIST, createRng(1));
    for (let day = 0; day < 40; day += 1) {
      for (const task of play(model, START + day * DAY_MS)) {
        if (task.kind === 'kana') continue;
        const options = task.options.map(at);
        expect(new Set(task.options).size).toBe(4);
        for (const a of options) {
          expect([a.track, a.cls]).toEqual([task.meaning.track, task.meaning.cls]);
          for (const b of options) if (a !== b) expect(sharesGroup(a, b)).toBe(false);
        }
        expect(task.guess).toBeLessThanOrEqual(1 / 3);
      }
    }
  });
});

describe('the memory of a meaning', () => {
  it('fades after the meaning was shown and lasts longer after a right answer', () => {
    const memory = createMeaningLearner(LIST, createRng(1), { ...MEANING_REFERENCE, clear: 0 });
    expect(memory.recallProbability(0, START)).toBe(0);
    memory.study(0, START);
    expect(memory.recallProbability(0, START)).toBe(1);
    const next = memory.recallProbability(0, START + DAY_MS);
    expect(next).toBeLessThan(1);
    let now = START + DAY_MS;
    while (memory.answer(0, [0, 1, 2, 3], now).outcome !== 'right') now += HOUR;
    expect(memory.recallProbability(0, now + DAY_MS)).toBeGreaterThan(next);
  });
});

describe('the words in a run', () => {
  const run = (): ReturnType<typeof simulate> =>
    simulate(
      createProductionPolicy('hiragana', {
        plan: true,
        meanings: { list: LIST, rules: WORD_RULES },
      }),
      'beginner',
      1,
      40,
      undefined,
      { meanings: { list: LIST, params: MEANING_REFERENCE } },
    );

  it('is reproducible, keeps to the limits and learns words', () => {
    const { meaningDays } = run();
    expect(meaningDays).toHaveLength(40);
    expect(Math.max(...meaningDays.map((day) => day.introduced))).toBeLessThanOrEqual(6);
    for (const day of meaningDays) if (day.newKana) expect(day.introduced).toBeLessThanOrEqual(3);
    expect(meaningDays.at(-1)?.learnedTotal).toBeGreaterThan(20);
    expect(run().meaningDays).toEqual(meaningDays);
  });
});
