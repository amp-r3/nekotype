import type { ReadingHint } from '@nekotype/engine';
import { broken, list, number, object, perLanguage, string, strings, texts } from './read-chunk';
import type { Texts } from './read-chunk';

/** The twelve kinds of forms of a word in a sentence (docs/spec/learning-sentences.md, "Forms"). */
const FORM_KINDS = [
  'not',
  'past',
  'polite',
  'polite-past',
  'polite-not',
  'polite-now',
  'want',
  'lets',
  'ask',
  'polite-ask',
  'ask-not',
  'order',
] as const;
export type FormKind = (typeof FORM_KINDS)[number];

export type SentenceForm = {
  readonly form: string;
  readonly word: string;
  readonly kind: FormKind;
};

/** What the words alone do not tell: the kana or `literally`, and what it says. */
export type SentenceNote = {
  readonly term: Texts;
  readonly text: Texts;
};

/** A sentence of Tatoeba as the app shows it (P15). */
export type Sentence = {
  readonly id: number;
  readonly text: string;
  readonly words: readonly string[];
  readonly readingHints: readonly ReadingHint[];
  readonly forms: readonly SentenceForm[];
  readonly translation: Texts;
  readonly note: SentenceNote | null;
  readonly author: string;
  readonly translators: Partial<Texts>;
};

const formKind = (value: unknown): FormKind => FORM_KINDS.find((k) => k === value) ?? broken();

/** The rows of a field the chunk leaves out when it is empty. */
const rows = (value: unknown): readonly Record<string, unknown>[] =>
  value === undefined ? [] : list(value).map(object);

const noteOf = (value: unknown): SentenceNote => {
  const note = object(value);
  return { term: texts(note['term']), text: texts(note['text']) };
};

/** Reads the chunk; a chunk of another shape is an error of the build. */
export function readSentences(value: unknown): readonly Sentence[] {
  return list(value)
    .map(object)
    .map((row) => ({
      id: number(row['id']),
      text: string(row['text']),
      words: strings(row['words']),
      readingHints: rows(row['readingHints']).map((hint) => ({
        tokenIndex: number(hint['tokenIndex']),
        learner: strings(hint['learner']),
      })),
      forms: rows(row['forms']).map((form) => ({
        form: string(form['form']),
        word: string(form['word']),
        kind: formKind(form['kind']),
      })),
      translation: texts(row['translation']),
      note: row['note'] === undefined ? null : noteOf(row['note']),
      author: string(row['author']),
      translators: perLanguage(row['translators'], string),
    }));
}

let loaded: Promise<readonly Sentence[]> | null = null;

/** The sentences in table order, by one request; a failure is not kept, so the next call retries. */
export function loadSentences(): Promise<readonly Sentence[]> {
  loaded ??= import('../content/kana-sentences.json')
    .then((module) => readSentences(module.default))
    .catch((error: unknown) => {
      loaded = null;
      throw error;
    });
  return loaded;
}
