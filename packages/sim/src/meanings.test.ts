import { DAY_MS } from '@nekotype/model';
import { describe, expect, it } from 'vitest';
import { createMeaningLearner, MEANING_REFERENCE } from './meaning-learner';
import { readSet } from './meanings';
import type { Meaning } from './meanings';
import { createProductionPolicy } from './policies/production';
import { createRng } from './rng';
import { simulate } from './run';

const { set: SET, meanings: LIST } = readSet();
const WORDS = LIST.filter(({ key }) => key.startsWith('word:'));
const SPARES = LIST.filter(({ key }) => key.startsWith('spare:'));
const HOUR = 3_600_000;
const START = 100 * DAY_MS + 8 * HOUR;

const sharesGroup = (a: Meaning, b: Meaning): boolean =>
  a.groups.some((group) => b.groups.includes(group));

describe('the table of the words', () => {
  it('reads every word, without あっ, which the app cannot ask, and the spare meanings after them', () => {
    expect(WORDS).toHaveLength(372);
    expect(SET.words.map(({ key }) => key)).toEqual(WORDS.map(({ key }) => key));
    expect(SET.spares.map(({ key }) => key)).toEqual(SPARES.map(({ key }) => key));
    expect(SET.words.map(({ entry }) => entry.text)).not.toContain('あっ');
    expect(SET.words.find(({ key }) => key === 'word:バカ')).toMatchObject({ also: 'ばか' });
  });

  it('has 12 spare meanings of each part of speech in hiragana, and 30 katakana nouns', () => {
    const counts: Record<string, number> = {};
    for (const { track, cls } of SPARES) {
      counts[`${track} ${cls}`] = (counts[`${track} ${cls}`] ?? 0) + 1;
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
    expect(new Set(LIST.map(({ key }) => key)).size).toBe(LIST.length);
    for (const { key } of SPARES) expect(key).toMatch(/^spare:[a-z]+(-[a-z]+)*$/);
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
    for (const spare of SPARES) {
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
    const known = new Set(WORDS.flatMap((m) => m.groups));
    const unknown = LIST.flatMap((m) => m.groups).filter((group) => !known.has(group));
    expect(unknown).toEqual([]);
  });

  it('leaves every word at least 6 spare meanings to stand beside it', () => {
    for (const word of WORDS) {
      const beside = SPARES.filter(
        (m) => m.track === word.track && m.cls === word.cls && !sharesGroup(m, word),
      );
      expect(beside.length, word.key).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('the memory of a meaning', () => {
  it('fades after the meaning was shown and lasts longer after a right answer', () => {
    const memory = createMeaningLearner(LIST, createRng(1), { ...MEANING_REFERENCE, clear: 0 });
    const OPTIONS = LIST.slice(0, 4).map(({ key }) => key);
    const [KEY = 'word:する'] = OPTIONS;
    expect(memory.recallProbability(KEY, START)).toBe(0);
    memory.study(KEY, START);
    expect(memory.recallProbability(KEY, START)).toBe(1);
    const next = memory.recallProbability(KEY, START + DAY_MS);
    expect(next).toBeLessThan(1);
    let now = START + DAY_MS;
    while (memory.answer(KEY, OPTIONS, now).outcome.kind !== 'right') now += HOUR;
    expect(memory.recallProbability(KEY, now + DAY_MS)).toBeGreaterThan(next);
  });
});

describe('the words in a run', () => {
  const run = (): ReturnType<typeof simulate> =>
    simulate(
      createProductionPolicy('hiragana', {
        plan: true,
        meanings: SET,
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
    // On the day of the last new kana the limit changes between the two sittings.
    const withNew = meaningDays.filter((day) => day.newKana);
    expect(withNew.length).toBeGreaterThan(20);
    for (const day of withNew.slice(0, -1)) expect(day.introduced).toBeLessThanOrEqual(3);
    expect(meaningDays.at(-1)?.learnedTotal).toBeGreaterThan(20);
    expect(run().meaningDays).toEqual(meaningDays);
  });
});
