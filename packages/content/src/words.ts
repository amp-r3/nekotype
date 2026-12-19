import { createHash } from 'node:crypto';
import { readingTokens } from '@nekotype/engine';
import { isObject } from '@nekotype/shared/runtime';
import { compiles } from './compile';
import type { JmdictEntry, JmdictSense } from './jmdict/parse';
import type { ContentItem, SelectionReport } from './types';

type WordScript = 'hiragana' | 'katakana';
const SCRIPTS: readonly WordScript[] = ['hiragana', 'katakana'];

/** A (JMdict entry, reading) pair chosen for the word list, in file order. */
export interface WordRow {
  seq: number;
  kana: string;
  script: WordScript;
}

/** An entry of `word-exclusions.json`: a word the rule lets through that is not shown. */
export interface WordExclusion {
  seq: number;
  text: string;
  reason: string;
}

/** An entry of `word-meanings.json`: what a review by hand decided about a word. */
export interface MeaningOverride {
  id: string;
  /** The short meaning, in place of the first gloss. */
  short?: string;
  /** The meaning, in place of the dictionary's; only with `short`. */
  meaning?: string;
  /** The JMdict numbers of the homophones reviewed for this word. */
  homophones?: number[];
  reason: string;
}

/** An entry that is not shown but is read the same and has a top priority tag. */
export interface Homophone {
  seq: number;
  /** Its first kanji spelling, or the reading when it has none. */
  spelling: string;
  gloss: string;
}

export const MEANING_SENSES = 3;
export const MEANING_LIMIT = 60;
export const AUDIT_WORDS = 100;
/** A short meaning over this many characters, or with a bracket, is listed for review. */
export const SHORT_FLAG = 40;
/** The priority tags that make a homophone worth a look. */
const TOP_PRIORITY = new Set(['news1', 'ichi1']);

// The rule of docs/spec/content-selection.md, "Words" (ADR 116, point 2).
const PATTERNS: Readonly<Record<WordScript, RegExp>> = {
  hiragana: /^[ぁ-ゖー]+$/u,
  katakana: /^[ァ-ヺー]+$/u,
};
// `news1` gives no katakana entry; `gai1` marks loanwords only and is in neither set.
const COMMON: Readonly<Record<WordScript, ReadonlySet<string>>> = {
  hiragana: new Set(['news1', 'ichi1', 'spec1', 'spec2']),
  katakana: new Set(['ichi1', 'spec1', 'spec2']),
};
const UNFIT_ANYWHERE = new Set(['vulg', 'X', 'derog', 'sens']);
const UNFIT_FIRST = new Set(['arch', 'obs', 'rare', 'dated', 'hist']);
/** A sense with one of these tags is dropped before the rule: neither the rule nor the meaning reads it. */
const DROPPED_SENSE = new Set(['euph']);
const NAMES = new Set([
  'company',
  'given',
  'organization',
  'person',
  'place',
  'product',
  'ship',
  'surname',
  'unclass',
  'work',
]);
// `adj-no` and `adv-to` are not here: they name a particle, and the word is not one.
const GRAMMAR = new Set([
  'prt',
  'aux',
  'aux-adj',
  'aux-v',
  'conj',
  'cop',
  'pref',
  'n-pref',
  'suf',
  'n-suf',
  'ctr',
  'exp',
]);

/** Why the rule leaves out an entry that has a common reading, in the order it is checked. */
export type RuleReason =
  'euphemism' | 'unfit' | 'archaicOrRare' | 'name' | 'grammar' | 'noEnglishSense';

/** The senses the rule and the meaning read: every sense but a dropped one (`euph`). */
function kept(entry: JmdictEntry): JmdictSense[] {
  return entry.senses.filter((s) => !s.misc.some((tag) => DROPPED_SENSE.has(tag)));
}

function unfitReason(entry: JmdictEntry, first: JmdictSense | undefined): RuleReason | null {
  if (first === undefined) return 'euphemism';
  if (entry.senses.some((s) => s.misc.some((tag) => UNFIT_ANYWHERE.has(tag)))) return 'unfit';
  if (first.misc.some((tag) => UNFIT_FIRST.has(tag))) return 'archaicOrRare';
  if (first.misc.some((tag) => NAMES.has(tag))) return 'name';
  if (first.pos.length > 0 && first.pos.every((tag) => GRAMMAR.has(tag))) return 'grammar';
  return first.glossEn.length === 0 ? 'noEnglishSense' : null;
}

export interface Selection {
  /** One row per entry and script that passes the rule; homonyms are separate rows. */
  rows: WordRow[];
  excluded: Partial<Record<RuleReason, number>>;
}

/**
 * The common words written in kana: no kanji, or "usually written using kana alone" on the first
 * sense; the first reading of a script that is not search-only and has a priority tag.
 */
export function selectKanaWords(entries: Iterable<JmdictEntry>): Selection {
  const rows: WordRow[] = [];
  const excluded: Selection['excluded'] = {};
  for (const entry of entries) {
    const original = entry.senses[0];
    if (original === undefined) continue;
    // Written in kana by the first kept sense; with none kept, by the first sense, so that the
    // entry is counted as `euphemism` below.
    const first = kept(entry)[0];
    if (entry.kanji.length > 0 && !(first ?? original).misc.includes('uk')) continue;
    for (const script of SCRIPTS) {
      const reading = entry.readings.find(
        (r) =>
          !r.searchOnly &&
          PATTERNS[script].test(r.text) &&
          r.pri.some((tag) => COMMON[script].has(tag)),
      );
      if (reading === undefined) continue;
      const reason = unfitReason(entry, first);
      if (reason === null) rows.push({ seq: entry.seq, kana: reading.text, script });
      else excluded[reason] = (excluded[reason] ?? 0) + 1;
    }
  }
  return { rows, excluded };
}

function isWordExclusion(value: unknown): value is WordExclusion {
  return (
    isObject(value) &&
    typeof value['seq'] === 'number' &&
    typeof value['text'] === 'string' &&
    typeof value['reason'] === 'string' &&
    value['reason'] !== ''
  );
}

export function parseExclusions(text: string): WordExclusion[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || !data.every(isWordExclusion)) {
    throw new Error('word-exclusions.json does not match [{ seq, text, reason }]');
  }
  return data;
}

const isText = (value: unknown): boolean => typeof value === 'string' && value.trim() !== '';

function isMeaningOverride(value: unknown): value is MeaningOverride {
  if (!isObject(value) || !isText(value['id']) || !isText(value['reason'])) return false;
  const { short, meaning, homophones } = value;
  if (short !== undefined && !isText(short)) return false;
  if (meaning !== undefined && (!isText(meaning) || short === undefined)) return false;
  if (homophones === undefined) return short !== undefined;
  return Array.isArray(homophones) && homophones.every((seq) => typeof seq === 'number');
}

export function parseMeaningOverrides(text: string): MeaningOverride[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || !data.every(isMeaningOverride)) {
    throw new Error(
      'word-meanings.json does not match [{ id, short?, meaning?, homophones?, reason }]: ' +
        'no empty text, `meaning` only with `short`, and `short` or `homophones` in each entry',
    );
  }
  const ids = new Set<string>();
  for (const { id } of data) {
    if (ids.has(id)) throw new Error(`word-meanings.json lists ${id} twice`);
    ids.add(id);
  }
  return data;
}

/** Kept senses with an English gloss that apply to the reading (`stagr` absent or listing it). */
function sensesFor(entry: JmdictEntry, kana: string): JmdictSense[] {
  return kept(entry).filter(
    (s) => s.glossEn.length > 0 && (s.stagr === undefined || s.stagr.includes(kana)),
  );
}

/** Joins the parts with `; `, dropping parts from the end while too long; the first one stays. */
function joinMeaning(parts: readonly string[]): string {
  const kept = [...parts];
  while (kept.length > 1 && kept.join('; ').length > MEANING_LIMIT) kept.pop();
  return kept.join('; ');
}

/** C5: the first gloss of each of the first three senses. */
function entryGlosses(entry: JmdictEntry, kana: string): string[] {
  return sensesFor(entry, kana)
    .slice(0, MEANING_SENSES)
    .flatMap((s) => s.glossEn.slice(0, 1));
}

/** C6: the first sense's first gloss of up to three homonym entries. */
function homonymGlosses(group: readonly { entry: JmdictEntry; kana: string }[]): string[] {
  return group
    .slice(0, MEANING_SENSES)
    .flatMap(({ entry, kana }) => sensesFor(entry, kana).slice(0, 1))
    .flatMap((s) => s.glossEn.slice(0, 1));
}

export interface WordsResult {
  items: Record<WordScript, ContentItem[]>;
  report: SelectionReport;
  /** Per kept item: the JMdict entries it was built from. */
  sources: Record<string, number[]>;
  /** Per kept item: does any of its entries have a Russian gloss. */
  russian: Record<string, boolean>;
  /** Per kept item that has any: the homophones to review. */
  homophones: Record<string, Homophone[]>;
}

interface Group {
  script: WordScript;
  kana: string;
  members: { entry: JmdictEntry; kana: string }[];
}

/** The number of distinct readings of each script among the rows. */
function readingCounts(rows: readonly WordRow[]): Record<WordScript, number> {
  const count = (script: WordScript): number =>
    new Set(rows.filter((r) => r.script === script).map((r) => r.kana)).size;
  return { hiragana: count('hiragana'), katakana: count('katakana') };
}

/** A word item; `short` is written only when it differs from the meaning. */
function wordItem(
  id: string,
  text: string,
  script: WordScript,
  en: string,
  short: string,
): ContentItem {
  const item: ContentItem = { id, text, script, meaning: { en } };
  if (short !== en) item.short = { en: short };
  return item;
}

/**
 * The entries read as a kept word that it does not hold and that have a top priority tag on that
 * reading, mostly words written in kanji. Reported only: JMdict counts how often a word occurs in
 * any spelling, so a tag does not say what the kana alone means.
 */
function findHomophones(
  items: WordsResult['items'],
  sources: WordsResult['sources'],
  entries: ReadonlyMap<number, JmdictEntry>,
): Record<string, Homophone[]> {
  const byReading = new Map<string, JmdictEntry[]>();
  for (const entry of entries.values()) {
    for (const { text, searchOnly, pri } of entry.readings) {
      if (searchOnly || !pri.some((tag) => TOP_PRIORITY.has(tag))) continue;
      const list = byReading.get(text) ?? [];
      list.push(entry);
      byReading.set(text, list);
    }
  }
  const found: Record<string, Homophone[]> = {};
  for (const script of SCRIPTS) {
    for (const { id, text } of items[script]) {
      const own = new Set(sources[id]);
      const others = (byReading.get(text) ?? []).flatMap((entry) => {
        const gloss = sensesFor(entry, text)[0]?.glossEn[0];
        if (own.has(entry.seq) || gloss === undefined) return [];
        return [{ seq: entry.seq, spelling: entry.kanji[0]?.text ?? text, gloss }];
      });
      if (others.length > 0) found[id] = others;
    }
  }
  return found;
}

/**
 * Builds the word items of a selection: leaves out what the learner cannot read and the exclusion
 * list, merges homonyms, orders the items by reading, runs the compile check, applies the meaning
 * overrides and finds the homophones. `entries` must hold every `seq` of the rows; every override
 * must name a kept word.
 */
export function buildWords(
  selection: Selection,
  entries: ReadonlyMap<number, JmdictEntry>,
  exclusions: readonly WordExclusion[],
  overrides: readonly MeaningOverride[] = [],
): WordsResult {
  const unused = new Map(overrides.map((override) => [override.id, override]));
  const excluded: Record<string, number> = { ...selection.excluded };
  const exclude = (reason: string): void => {
    excluded[reason] = (excluded[reason] ?? 0) + 1;
  };
  const listed = new Set(exclusions.map(({ seq, text }) => `${seq}:${text}`));
  const groups = new Map<string, Group>();
  for (const { seq, kana, script } of selection.rows) {
    const entry = entries.get(seq);
    if (entry === undefined) throw new Error(`JMdict has no entry ${seq}`);
    if (readingTokens(kana) === null) {
      exclude('notLearnable');
      continue;
    }
    if (listed.has(`${seq}:${kana}`)) {
      exclude('excludedByList');
      continue;
    }
    if (sensesFor(entry, kana).length === 0) {
      exclude('noEnglishSense');
      continue;
    }
    const id = `w:${script}:${kana}`;
    const group = groups.get(id) ?? { script, kana, members: [] };
    group.members.push({ entry, kana });
    groups.set(id, group);
  }

  const items: Record<WordScript, ContentItem[]> = { hiragana: [], katakana: [] };
  const sources: Record<string, number[]> = {};
  const russian: Record<string, boolean> = {};
  const compileFailed: SelectionReport['compileFailed'] = [];
  // Code-point order: every reading is in the BMP, and the id's prefix is the same per script.
  const ordered = [...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [id, { script, kana, members }] of ordered) {
    if (!compiles(kana, script)) {
      compileFailed.push({ id, text: kana });
      continue;
    }
    const first = members[0];
    if (first === undefined) continue;
    const glosses =
      members.length === 1 ? entryGlosses(first.entry, kana) : homonymGlosses(members);
    const override = unused.get(id);
    const en = override?.meaning ?? joinMeaning(glosses);
    const short = override?.short ?? glosses[0] ?? '';
    items[script].push(wordItem(id, kana, script, en, short));
    unused.delete(id);
    sources[id] = members.map(({ entry }) => entry.seq);
    russian[id] = members.some(({ entry }) => kept(entry).some((s) => s.glossRu.length > 0));
  }
  if (unused.size > 0) {
    throw new Error(
      `word-meanings.json names no word of the chunks: ${[...unused.keys()].join(', ')}`,
    );
  }
  return {
    items,
    report: {
      readings: readingCounts(selection.rows),
      selected: groups.size,
      excluded,
      compileFailed,
    },
    sources,
    russian,
    homophones: findHomophones(items, sources, entries),
  };
}

const cell = (text: string): string => text.replaceAll('|', '\\|');

/** The sample the maintainer reads: words in a fixed pseudo-random order, then the exclusion list. */
export function auditWords(
  words: Pick<WordsResult, 'items' | 'sources'>,
  exclusions: readonly WordExclusion[],
  size = AUDIT_WORDS,
): string {
  const rank = (id: string): string => createHash('sha256').update(`audit:${id}`).digest('hex');
  const lines = [
    '# Word sample',
    '',
    `Generated by \`pnpm --filter @nekotype/content run generate\`: ${size} words of each script in the order of \`sha256("audit:<id>")\`, then the exclusion list (\`word-exclusions.json\`).`,
  ];
  for (const script of SCRIPTS) {
    const sample = words.items[script]
      .map((item) => ({ item, rank: rank(item.id) }))
      .sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0))
      .slice(0, size);
    lines.push(
      '',
      `## ${script}`,
      '',
      '| # | Reading | Meaning | JMdict |',
      '| --- | --- | --- | --- |',
    );
    sample.forEach(({ item }, i) => {
      const seqs = (words.sources[item.id] ?? []).join(', ');
      lines.push(`| ${i + 1} | ${item.text} | ${cell(item.meaning.en)} | ${seqs} |`);
    });
  }
  lines.push(
    '',
    '## Left out by the list',
    '',
    '| Reading | JMdict | Reason |',
    '| --- | --- | --- |',
  );
  for (const { seq, text, reason } of exclusions) {
    lines.push(`| ${text} | ${seq} | ${cell(reason)} |`);
  }
  return `${lines.join('\n')}\n`;
}

/** Build check: every word has a short meaning, and a written one differs from the meaning. */
export function checkShortMeanings(items: WordsResult['items']): void {
  for (const script of SCRIPTS) {
    for (const { id, meaning, short } of items[script]) {
      if ((short ?? meaning).en.trim() === '') throw new Error(`${id} has no short meaning`);
      if (short?.en === meaning.en) throw new Error(`${id} repeats its meaning as short`);
    }
  }
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  const line = (cells: readonly string[]): string => `| ${cells.map(cell).join(' | ')} |`;
  return [
    line(['#', ...header]),
    line(['---', ...header.map(() => '---')]),
    ...rows.map((cells, i) => line([String(i + 1), ...cells])),
  ];
}

/**
 * What the maintainer reads: the short meanings with a bracket or over `SHORT_FLAG` characters,
 * then the words with homophones, those not yet reviewed first.
 */
export function auditMeanings(
  words: Pick<WordsResult, 'items' | 'homophones'>,
  overrides: readonly MeaningOverride[],
): string {
  const byId = new Map(overrides.map((override) => [override.id, override]));
  const lines = [
    '# Meanings to review',
    '',
    'Generated by `pnpm --filter @nekotype/content run generate`.',
    '',
    `## Short meanings with a bracket or over ${SHORT_FLAG} characters`,
    '',
    '`override` marks one set by `word-meanings.json`.',
  ];
  for (const script of SCRIPTS) {
    const flagged = words.items[script]
      .map((item) => ({ item, short: (item.short ?? item.meaning).en }))
      .filter(({ short }) => short.length > SHORT_FLAG || /[()[\]]/.test(short))
      .map(({ item, short }) => [
        item.text,
        short,
        item.meaning.en,
        byId.get(item.id)?.short === undefined ? '' : 'override',
      ]);
    lines.push('', `### ${script}`, '', ...table(['Word', 'Short', 'Meaning', 'Set by'], flagged));
  }

  const open: string[][] = [];
  const closed: string[][] = [];
  for (const item of SCRIPTS.flatMap((script) => words.items[script])) {
    const others = words.homophones[item.id];
    if (others === undefined) continue;
    const override = byId.get(item.id);
    const reviewed = new Set(override?.homophones);
    const listed = others
      .map(({ seq, spelling, gloss }) => `${spelling} (${seq}): ${gloss}`)
      .join('<br>');
    const row = [item.text, item.meaning.en, listed];
    if (others.every(({ seq }) => reviewed.has(seq))) {
      closed.push([...row, override?.meaning === undefined ? 'kept' : 'meaning set']);
    } else open.push(row);
  }
  lines.push(
    '',
    '## Homophones',
    '',
    'Words read like an entry the chunks do not hold, one with `news1` or `ichi1`. Nothing changes by itself. A word is closed once its entry of `word-meanings.json` lists every number below in `homophones`; a homophone new to JMdict opens it again.',
    '',
    `### Open: ${open.length}`,
    '',
    ...table(['Word', 'Meaning', 'Homophones'], open),
    '',
    `### Closed by an override: ${closed.length}`,
    '',
    ...table(['Word', 'Meaning', 'Homophones', 'Decision'], closed),
  );
  return `${lines.join('\n')}\n`;
}

/** Counts of the Russian coverage report. */
export function russianCoverage(russian: Readonly<Record<string, boolean>>): {
  total: number;
  withRussian: number;
  percent: number;
  items: Record<string, boolean>;
} {
  const values = Object.values(russian);
  const withRussian = values.filter(Boolean).length;
  const total = values.length;
  const percent = total === 0 ? 0 : Math.round((withRussian / total) * 1000) / 10;
  return { total, withRussian, percent, items: { ...russian } };
}
