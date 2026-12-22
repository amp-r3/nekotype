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
  /** Null for a spare meaning. */
  readonly word: SetWord | null;
}

/** A word of the set of P13 (docs/spec/learning-words.md). */
export interface SetWord {
  readonly text: string;
  readonly keys: readonly LearnKanaKey[];
  readonly rules: readonly RuleKey[];
}

const TABLE = new URL('../../content/kana-words.tsv', import.meta.url);

/** Spare meanings of each part of speech in hiragana, and the katakana nouns. */
const SPARE_HIRAGANA = 12;
const SPARE_KATAKANA = 30;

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

/**
 * The words of `kana-words.tsv` in the order they are learned, then the spare meanings. Their table
 * is not drafted yet, so they are blanks: a part of speech and no exclusion group.
 */
export function setMeanings(): readonly Meaning[] {
  const [head = '', ...rows] = readFileSync(TABLE, 'utf8').trimEnd().split('\n');
  const names = head.split('\t');
  const meanings = rows.map((row, index): Meaning => {
    const cells = row.split('\t');
    const cell = (name: string): string => cells[names.indexOf(name)] ?? '';
    const track = cell('script');
    const cls = CLASSES.find((c) => c === cell('class'));
    if ((track !== 'hiragana' && track !== 'katakana') || cls === undefined) {
      throw new Error(`row ${index + 2} of the table of words cannot be read`);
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
      word: setWord(cell('word')),
    };
  });
  const spare = (track: Track, cls: WordClass, count: number): void => {
    for (let i = 0; i < count; i += 1) {
      meanings.push({ index: meanings.length, track, cls, groups: new Set(), word: null });
    }
  };
  for (const cls of CLASSES) spare('hiragana', cls, SPARE_HIRAGANA);
  spare('katakana', 'noun', SPARE_KATAKANA);
  return meanings;
}

export function sharesGroup(a: Meaning, b: Meaning): boolean {
  for (const group of a.groups) if (b.groups.has(group)) return true;
  return false;
}
