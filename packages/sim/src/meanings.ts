import { readFileSync } from 'node:fs';
import { readingTokens } from '@nekotype/engine';
import type { LearnKanaKey, RuleKey, Track } from '@nekotype/shared/types';

/** The parts of speech of the table; a question's options are of one. */
const CLASSES = ['noun', 'verb', 'adjective', 'adverb', 'pointing', 'phrase'] as const;
export type WordClass = (typeof CLASSES)[number];

/** A meaning a question can show: that of a word of the set, or a spare one. */
export interface Meaning {
  /** Its place in the list of `setMeanings`: the words in table order, then the spare meanings. */
  readonly index: number;
  readonly track: Track;
  /** The part of speech a question goes by: every katakana word counts as a noun. */
  readonly cls: WordClass;
  readonly groups: ReadonlySet<string>;
  /** What the option says, in English and in Russian. */
  readonly shown: readonly [string, string];
  /** What the log names it by: the main spelling of a word, the `id` of a spare meaning. */
  readonly id: string;
  /** Null for a spare meaning. */
  readonly word: SetWord | null;
}

/** A word of the set of P13 (docs/spec/learning-words.md). */
export interface SetWord {
  readonly text: string;
  readonly keys: readonly LearnKanaKey[];
  readonly rules: readonly RuleKey[];
}

const WORDS = 'kana-words.tsv';
const SPARES = 'spare-meanings.tsv';

/** Unlike `wordEntry`, takes a word of one kana and a rule (あっ): the set has it. */
function setWord(text: string): SetWord {
  const keys: LearnKanaKey[] = [];
  const rules: RuleKey[] = [];
  for (const token of readingTokens(text) ?? []) {
    if (token.kind === 'kana') keys.push(`${token.script}:${token.kana}`);
    else {
      const rule: RuleKey = token.kind === 'sokuon' ? 'rule:sokuon' : 'rule:choon';
      if (!rules.includes(rule)) rules.push(rule);
    }
  }
  if (keys.length === 0) throw new Error(`${text} has no kana to read`);
  return { text, keys, rules };
}

/** The rows of a table of `packages/content`: the cell of a column, empty when there is none. */
function readTable(file: string): readonly ((column: string) => string)[] {
  const url = new URL(`../../content/${file}`, import.meta.url);
  const [head = '', ...rows] = readFileSync(url, 'utf8').trimEnd().split('\n');
  const names = head.split('\t');
  return rows.map((row) => {
    const cells = row.split('\t');
    return (column) => cells[names.indexOf(column)] ?? '';
  });
}

/** The words of the set in the order they are learned, then the spare meanings. */
export function setMeanings(): readonly Meaning[] {
  return [WORDS, SPARES]
    .flatMap((file) => readTable(file).map((cell, row) => ({ file, cell, row })))
    .map(({ file, cell, row }, index): Meaning => {
      const track = cell('script');
      const cls = CLASSES.find((c) => c === cell('class'));
      if ((track !== 'hiragana' && track !== 'katakana') || cls === undefined) {
        throw new Error(`row ${row + 2} of ${file} cannot be read`);
      }
      return {
        index,
        track,
        cls: track === 'katakana' ? 'noun' : cls,
        groups: new Set(
          cell('groups')
            .split(' ')
            .filter((group) => group !== ''),
        ),
        shown: [cell('meaning_en'), cell('meaning_ru')],
        id: cell(file === WORDS ? 'word' : 'id'),
        word: file === WORDS ? setWord(cell('word')) : null,
      };
    });
}

export function sharesGroup(a: Meaning, b: Meaning): boolean {
  for (const group of a.groups) if (b.groups.has(group)) return true;
  return false;
}
