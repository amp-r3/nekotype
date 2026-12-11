import { beforeAll, describe, expect, it } from 'vitest';
import { parseJmdict } from './jmdict/parse';
import type { JmdictEntry, JmdictSense } from './jmdict/parse';
import {
  auditMeanings,
  auditWords,
  buildWords,
  checkShortMeanings,
  parseExclusions,
  parseMeaningOverrides,
  russianCoverage,
  selectKanaWords,
} from './words';
import type { Selection } from './words';

const dir = new URL('../fixtures/', import.meta.url).pathname;
let fixture: Map<number, JmdictEntry>;

beforeAll(async () => {
  fixture = await parseJmdict(`${dir}jmdict-sample.xml`, null);
});

function sense(over: Partial<JmdictSense> = {}): JmdictSense {
  return { misc: [], pos: ['n'], glossEn: ['x'], glossRu: [], ...over };
}

/** An entry written in kana whose readings are common, unless `over` says otherwise. */
function entry(seq: number, kana: string, over: Partial<JmdictEntry> = {}): JmdictEntry {
  return {
    seq,
    kanji: [],
    readings: [{ text: kana, searchOnly: false, pri: ['ichi1'] }],
    senses: [sense()],
    ...over,
  };
}

const kanji = [{ text: '橋', pri: [] }];
const readingsOf = (selection: Selection): string[] => selection.rows.map((r) => r.kana);
const byseq = (entries: readonly JmdictEntry[]): Map<number, JmdictEntry> =>
  new Map(entries.map((e) => [e.seq, e]));
const build = (entries: readonly JmdictEntry[]) =>
  buildWords(selectKanaWords(entries), byseq(entries), []);

describe('selectKanaWords: written in kana', () => {
  it('takes an entry without kanji, or one usually written in kana on its first sense', () => {
    const selection = selectKanaWords([
      entry(1, 'あめ'),
      entry(2, 'はし', { kanji }),
      entry(3, 'ねこ', { kanji, senses: [sense({ misc: ['uk'] })] }),
      entry(4, 'いぬ', { kanji, senses: [sense(), sense({ misc: ['uk'] })] }),
    ]);
    expect(readingsOf(selection)).toEqual(['あめ', 'ねこ']);
    expect(selection.excluded).toEqual({});
  });
});

describe('selectKanaWords: common', () => {
  it('reads the priority tags by script', () => {
    const tagged = (seq: number, kana: string, tag: string): JmdictEntry =>
      entry(seq, kana, { readings: [{ text: kana, searchOnly: false, pri: [tag] }] });
    const tags = ['news1', 'ichi1', 'spec1', 'spec2', 'gai1', 'news2', 'nf01'];
    const taken = (kana: string): string[] =>
      tags.filter((tag, i) => selectKanaWords([tagged(i, kana, tag)]).rows.length === 1);
    expect(taken('あめ')).toEqual(['news1', 'ichi1', 'spec1', 'spec2']);
    expect(taken('パン')).toEqual(['ichi1', 'spec1', 'spec2']);
  });

  it('takes the first common reading of each script that is not search-only', () => {
    const reading = (text: string, pri: string[] = ['spec1'], searchOnly = false) => ({
      text,
      pri,
      searchOnly,
    });
    const selection = selectKanaWords([
      entry(1, '', {
        readings: [
          reading('ふるい', []),
          reading('さがす', ['ichi1'], true),
          reading('くそ'),
          reading('ぬま'),
          reading('あカ'),
          reading('クソ'),
        ],
      }),
    ]);
    expect(selection.rows).toEqual([
      { seq: 1, kana: 'くそ', script: 'hiragana' },
      { seq: 1, kana: 'クソ', script: 'katakana' },
    ]);
  });
});

describe('selectKanaWords: fit to show, and a word', () => {
  const one = (...senses: JmdictSense[]): Selection =>
    selectKanaWords([entry(1, 'あめ', { senses })]);

  it.each(['vulg', 'X', 'derog', 'sens'])('leaves out `%s` on any sense', (tag) => {
    expect(one(sense(), sense({ misc: [tag] })).excluded).toEqual({ unfit: 1 });
  });

  it.each(['arch', 'obs', 'rare', 'dated', 'hist'])('leaves out `%s` on the first sense', (tag) => {
    expect(one(sense({ misc: [tag] })).excluded).toEqual({ archaicOrRare: 1 });
    expect(one(sense(), sense({ misc: [tag] })).rows).toHaveLength(1);
  });

  it('leaves out a name by its first sense', () => {
    expect(one(sense({ misc: ['place'] })).excluded).toEqual({ name: 1 });
    expect(one(sense(), sense({ misc: ['place'] })).rows).toHaveLength(1);
  });

  it('leaves out grammar only, and keeps grammar mixed with a word', () => {
    expect(one(sense({ pos: ['prt', 'conj'] })).excluded).toEqual({ grammar: 1 });
    expect(one(sense({ pos: ['exp'] }), sense()).excluded).toEqual({ grammar: 1 });
    expect(one(sense({ pos: ['exp', 'n'] })).rows).toHaveLength(1);
    // The expansions of these two tags hold the word "particle".
    expect(one(sense({ pos: ['adv-to'] })).rows).toHaveLength(1);
    expect(one(sense({ pos: ['exp', 'adj-no'] })).rows).toHaveLength(1);
  });

  it('needs an English gloss on the first sense', () => {
    expect(one(sense({ glossEn: [] }), sense()).excluded).toEqual({ noEnglishSense: 1 });
  });

  it('drops a euphemistic sense before the rule, and leaves out an entry of only such senses', () => {
    // The first kept sense is the one the rule reads.
    expect(one(sense({ misc: ['euph'] }), sense({ misc: ['place'] })).excluded).toEqual({
      name: 1,
    });
    expect(one(sense({ misc: ['euph'], pos: ['prt'] }), sense()).rows).toHaveLength(1);
    expect(one(sense({ misc: ['euph'] })).excluded).toEqual({ euphemism: 1 });
    expect(one(sense({ misc: ['euph'] }), sense({ misc: ['euph'] })).rows).toEqual([]);
  });

  it('reads "written in kana" on the first sense that is not euphemistic', () => {
    const kana = (senses: JmdictSense[]): Selection =>
      selectKanaWords([entry(1, 'あそこ', { kanji, senses })]);
    expect(kana([sense({ misc: ['euph', 'uk'] }), sense()]).rows).toEqual([]);
    expect(kana([sense({ misc: ['euph'] }), sense({ misc: ['uk'] })]).rows).toHaveLength(1);
    // With no sense kept, the first sense says it: the entry is counted, not skipped.
    expect(kana([sense({ misc: ['euph', 'uk'] })]).excluded).toEqual({ euphemism: 1 });
  });

  it('counts no entry that has no common reading', () => {
    const uncommon = entry(1, 'あめ', {
      readings: [{ text: 'あめ', searchOnly: false, pri: [] }],
      senses: [sense({ misc: ['vulg'] })],
    });
    expect(selectKanaWords([uncommon])).toEqual({ rows: [], excluded: {} });
  });
});

describe('buildWords', () => {
  it('leaves out what the learner cannot read and the listed words, and counts both', () => {
    const entries = [
      entry(1, 'レクリェーション'),
      entry(2, 'ナチス'),
      entry(3, 'きって'),
      entry(4, 'コーヒー'),
    ];
    const exclusions = [{ seq: 2, text: 'ナチス', reason: 'sensitive' }];
    const result = buildWords(selectKanaWords(entries), byseq(entries), exclusions);
    expect(result.items.hiragana.map((i) => i.text)).toEqual(['きって']);
    expect(result.items.katakana.map((i) => i.text)).toEqual(['コーヒー']);
    expect(result.report).toEqual({
      readings: { hiragana: 1, katakana: 3 },
      selected: 2,
      excluded: { notLearnable: 1, excludedByList: 1 },
      compileFailed: [],
    });
  });

  it('lists a word for its entry and reading only', () => {
    const entries = [entry(1, 'はし'), entry(2, 'はし')];
    const exclusions = [{ seq: 1, text: 'はし', reason: 'x' }];
    const result = buildWords(selectKanaWords(entries), byseq(entries), exclusions);
    expect(result.sources).toEqual({ 'w:hiragana:はし': [2] });
  });

  it('merges homonyms, first sense of up to three entries, and orders by reading', () => {
    const gloss = (seq: number, kana: string, ...en: string[]): JmdictEntry =>
      entry(seq, kana, { senses: en.map((g) => sense({ glossEn: [g] })) });
    const result = build([
      gloss(1, 'はし', 'bridge', 'span'),
      gloss(2, 'ねこ', 'cat'),
      gloss(3, 'はし', 'chopsticks'),
      gloss(4, 'あめ', 'rain'),
      gloss(5, 'はし', 'edge'),
      gloss(6, 'はし', 'beak'),
    ]);
    expect(result.items.hiragana.map((i) => [i.text, i.meaning.en])).toEqual([
      ['あめ', 'rain'],
      ['ねこ', 'cat'],
      ['はし', 'bridge; chopsticks; edge'],
    ]);
    expect(result.sources['w:hiragana:はし']).toEqual([1, 3, 5, 6]);
  });

  it('uses the first gloss of the first three senses that apply to the reading', () => {
    const entries = [...fixture.values()].filter((e) => e.seq === 1000002);
    const result = buildWords(selectKanaWords(entries), fixture, []);
    expect(result.items.hiragana).toEqual([
      {
        id: 'w:hiragana:こちら',
        text: 'こちら',
        script: 'hiragana',
        meaning: { en: 'this way; this person' },
        short: { en: 'this way' },
      },
    ]);
  });

  it('drops senses from the end while the meaning is over 60 characters', () => {
    const long = 'all day long, throughout the whole day, from morning till night';
    const result = build([
      entry(1, 'いちにちじゅう', {
        senses: [sense({ glossEn: [long] }), sense({ glossEn: ['whole day'] })],
      }),
    ]);
    expect(result.items.hiragana[0]?.meaning.en).toBe(long);
  });

  it('leaves a euphemistic sense out of the meaning and of the Russian coverage', () => {
    const result = build([
      entry(1, 'あそこ', {
        senses: [
          sense({ glossEn: ['there'] }),
          sense({ misc: ['col', 'uk', 'euph'], glossEn: ['genitals'], glossRu: ['x'] }),
          sense({ glossEn: ['that far'] }),
        ],
      }),
    ]);
    expect(result.items.hiragana[0]?.meaning.en).toBe('there; that far');
    expect(result.russian['w:hiragana:あそこ']).toBe(false);
  });

  it('counts a reading to which no English sense applies', () => {
    const result = build([entry(1, 'あめ', { senses: [sense({ stagr: ['あま'] })] })]);
    expect(result.report.excluded).toEqual({ noEnglishSense: 1 });
    expect(result.items.hiragana).toEqual([]);
  });

  it('reports Russian coverage per kept item', () => {
    const { russian } = build([
      entry(1, 'あめ', { senses: [sense({ glossRu: ['дождь'] })] }),
      entry(2, 'ねこ'),
    ]);
    expect(russianCoverage(russian)).toMatchObject({ total: 2, withRussian: 1, percent: 50 });
  });

  it('gives the same result and sample on a second build of the same entries', () => {
    const entries = [entry(2, 'ねこ'), entry(1, 'あめ'), entry(3, 'パン')];
    const first = build(entries);
    const second = build(entries);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(auditWords(second, [])).toBe(auditWords(first, []));
  });
});

describe('auditWords', () => {
  it('samples each script in the order of the hash, then lists the exclusions', () => {
    const words = build([entry(1, 'あめ'), entry(2, 'ねこ'), entry(3, 'いぬ'), entry(4, 'パン')]);
    const text = auditWords(words, [{ seq: 9, text: 'くそ', reason: 'a | b' }], 2);
    const rows = text.split('\n').filter((line) => /^\| \d/.test(line));
    expect(rows).toHaveLength(3);
    expect(text).toContain('| 1 | パン | x | 4 |');
    expect(text).toContain('| くそ | 9 | a \\| b |');
  });
});

describe('parseExclusions', () => {
  it('reads the list and refuses an entry without a reason', () => {
    expect(parseExclusions('[{"seq":1,"text":"くそ","reason":"crude"}]')).toHaveLength(1);
    expect(() => parseExclusions('[{"seq":1,"text":"くそ","reason":""}]')).toThrow(/reason/);
  });
});

describe('short meanings', () => {
  const gloss = (seq: number, kana: string, ...en: string[]): JmdictEntry =>
    entry(seq, kana, { senses: en.map((g) => sense({ glossEn: [g] })) });
  const override = (id: string, short = 'sky'): string =>
    JSON.stringify([{ id, short, reason: 'x' }]);

  it('is the first gloss of a word of several senses and of a homonym, brackets kept', () => {
    const { items } = build([
      gloss(1, 'あめ', 'rain (weather)', 'rainy day'),
      gloss(2, 'はし', 'bridge'),
      gloss(3, 'はし', 'chopsticks'),
    ]);
    expect(items.hiragana.map((i) => i.short?.en)).toEqual(['rain (weather)', 'bridge']);
  });

  it('is written only when it differs from the meaning', () => {
    const { items } = build([gloss(1, 'ねこ', 'cat (animal)')]);
    expect(items.hiragana[0]).not.toHaveProperty('short');
  });

  it('is set by an override, and dropped when the override repeats the meaning', () => {
    const entries = [gloss(1, 'あめ', 'rain', 'rainy day'), gloss(2, 'ねこ', 'cat')];
    const overrides = [
      { id: 'w:hiragana:あめ', short: 'rainfall', reason: 'x' },
      { id: 'w:hiragana:ねこ', short: 'cat', reason: 'x' },
    ];
    const { items } = buildWords(selectKanaWords(entries), byseq(entries), [], overrides);
    expect(items.hiragana.map((i) => i.short?.en)).toEqual(['rainfall', undefined]);
  });

  it('fails the build on an override that names no word of the chunks', () => {
    const entries = [gloss(1, 'あめ', 'rain')];
    const overrides = parseMeaningOverrides(override('w:hiragana:そら'));
    expect(() => buildWords(selectKanaWords(entries), byseq(entries), [], overrides)).toThrow(
      /w:hiragana:そら/,
    );
  });

  it('refuses a repeated id, an empty short meaning and an empty reason', () => {
    expect(parseMeaningOverrides(override('w:hiragana:そら'))).toHaveLength(1);
    const twice = { id: 'w:hiragana:そら', short: 'sky', reason: 'x' };
    expect(() => parseMeaningOverrides(JSON.stringify([twice, twice]))).toThrow(/twice/);
    expect(() => parseMeaningOverrides(override('w:hiragana:そら', ' '))).toThrow(/empty/);
    expect(() => parseMeaningOverrides(JSON.stringify([{ ...twice, reason: '' }]))).toThrow(
      /empty/,
    );
  });

  it('checks that every word has one and that none repeats the meaning', () => {
    const item = build([gloss(1, 'ねこ', 'cat')]).items.hiragana;
    const check = (over: object) => () => {
      checkShortMeanings({ hiragana: item.map((i) => ({ ...i, ...over })), katakana: [] });
    };
    expect(check({})).not.toThrow();
    expect(check({ meaning: { en: '' } })).toThrow(/no short meaning/);
    expect(check({ short: { en: '' } })).toThrow(/no short meaning/);
    expect(check({ short: { en: 'cat' } })).toThrow(/repeats/);
  });

  it('lists the short meanings with a bracket or over 40 characters, and marks overrides', () => {
    const long = 'a'.repeat(41);
    const entries = [
      gloss(1, 'あめ', 'rain (weather)', 'a | b'),
      gloss(2, 'いぬ', 'a'.repeat(40)),
      gloss(3, 'ねこ', 'cat'),
      gloss(4, 'パン', 'bread'),
    ];
    const overrides = [{ id: 'w:katakana:パン', short: long, reason: 'x' }];
    const { items } = buildWords(selectKanaWords(entries), byseq(entries), [], overrides);
    const rows = auditMeanings(items, overrides)
      .split('\n')
      .filter((line) => /^\| \d/.test(line));
    expect(rows).toEqual([
      '| 1 | あめ | rain (weather) | rain (weather); a \\| b |  |',
      `| 1 | パン | ${long} | bread | override |`,
    ]);
  });
});
