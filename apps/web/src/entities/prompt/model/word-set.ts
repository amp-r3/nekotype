import { wordEntry } from '@nekotype/model';
import type { SetWord, SpareMeaning, WordSet } from '@nekotype/model';
import { isObject } from '@nekotype/shared/runtime';
import type { MeaningKey, Track, WordClass } from '@nekotype/shared/types';

// The chunk of the set of words as the app reads it (P13 plan, D7 and D8): the words the model
// plans a session from, and the meanings it never sees.

/** A meaning or a hint in the languages of the interface. */
export type Texts = { readonly en: string; readonly ru: string };

/** What the screens show of a word of the set or of a spare meaning. */
export type SetItem = {
  readonly key: MeaningKey;
  /** The main spelling; null for a spare meaning. */
  readonly text: string | null;
  /** The other spelling, or null. */
  readonly also: string | null;
  readonly meaning: Texts;
  readonly hint: Partial<Texts>;
  /** The words of the set each hint names, by main spelling. */
  readonly names: Partial<Readonly<Record<keyof Texts, readonly string[]>>>;
};

export type LoadedSet = {
  readonly set: WordSet;
  /** The words of the set, under both spellings. */
  readonly byText: ReadonlyMap<string, SetItem>;
  readonly byKey: ReadonlyMap<MeaningKey, SetItem>;
};

const CLASSES: readonly WordClass[] = ['noun', 'verb', 'adjective', 'adverb', 'pointing', 'phrase'];

function broken(): never {
  throw new Error('The chunk of the set of words has another shape');
}

function object(value: unknown): Record<string, unknown> {
  return isObject(value) ? value : broken();
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : broken();
}

function string(value: unknown): string {
  return typeof value === 'string' ? value : broken();
}

const strings = (value: unknown): readonly string[] => list(value).map(string);

function texts(value: unknown): Texts {
  const { en, ru } = object(value);
  return { en: string(en), ru: string(ru) };
}

/** The languages `value` writes, each read by `read`; a chunk leaves out an empty field. */
function perLanguage<T>(
  value: unknown,
  read: (written: unknown) => T,
): Partial<Record<keyof Texts, T>> {
  const out: Partial<Record<keyof Texts, T>> = {};
  if (value === undefined) return out;
  const written = object(value);
  for (const language of ['en', 'ru'] as const) {
    if (written[language] !== undefined) out[language] = read(written[language]);
  }
  return out;
}

const wordClass = (value: unknown): WordClass => CLASSES.find((c) => c === value) ?? broken();

const track = (value: unknown): Track =>
  value === 'hiragana' || value === 'katakana' ? value : broken();

/** Reads the chunk; a chunk of another shape is an error of the build. */
export function readWordSet(value: unknown): LoadedSet {
  const chunk = object(value);
  const words: SetWord[] = [];
  const spares: SpareMeaning[] = [];
  const byText = new Map<string, SetItem>();
  const byKey = new Map<MeaningKey, SetItem>();
  for (const row of list(chunk['words']).map(object)) {
    const text = string(row['text']);
    const also = row['also'] === undefined ? null : string(row['also']);
    const key = `word:${text}` as const;
    const entry = wordEntry(text) ?? broken();
    words.push({
      key,
      entry,
      also,
      cls: wordClass(row['class']),
      groups: strings(row['groups']),
    });
    const item: SetItem = {
      key,
      text,
      also,
      meaning: texts(row['meaning']),
      hint: perLanguage(row['hint'], string),
      names: perLanguage(row['names'], strings),
    };
    byKey.set(key, item);
    byText.set(text, item);
    if (also !== null) byText.set(also, item);
  }
  for (const row of list(chunk['spares']).map(object)) {
    const key = `spare:${string(row['id'])}` as const;
    spares.push({
      key,
      track: track(row['script']),
      cls: wordClass(row['class']),
      groups: strings(row['groups']),
    });
    byKey.set(key, {
      key,
      text: null,
      also: null,
      meaning: texts(row['meaning']),
      hint: {},
      names: {},
    });
  }
  return { set: { words, spares }, byText, byKey };
}

let loaded: Promise<LoadedSet> | null = null;

/** The set, by one request; it rejects when the chunk cannot be loaded, and the next call retries. */
export function loadWordSet(): Promise<LoadedSet> {
  loaded ??= import('../content/kana-words.json')
    .then((module) => readWordSet(module.default))
    .catch((error: unknown) => {
      loaded = null;
      throw error;
    });
  return loaded;
}
