import type { Locale } from './locale';
import type { DictionaryPart, TranslationKey } from './keys';
import { en } from './en';

/**
 * The strings in hand. A screen part is missing until its screen has asked for it; the routes do
 * not show a screen before then, and `t` falls back to the key.
 */
export type Dictionary = Readonly<Partial<Record<TranslationKey, string>>>;

type Words = Readonly<Partial<Record<TranslationKey, string>>>;
type Piece = 'core' | DictionaryPart;

// The English core is in the initial chunk; everything else is a chunk of its own, fetched when it
// is wanted.
const LOADERS: Readonly<Record<Locale, Readonly<Record<Piece, () => Promise<Words>>>>> = {
  en: {
    core: () => Promise.resolve(en),
    progress: () => import('./parts/progress/en').then((module) => module.progressEn),
    home: () => import('./parts/home/en').then((module) => module.homeEn),
    session: () => import('./parts/session/en').then((module) => module.sessionEn),
    details: () => import('./parts/details/en').then((module) => module.detailsEn),
    profile: () => import('./parts/profile/en').then((module) => module.profileEn),
    about: () => import('./parts/about/en').then((module) => module.aboutEn),
    mnemonics: () => import('./parts/mnemonics/en').then((module) => module.mnemonicsEn),
    sentences: () => import('./parts/sentences/en').then((module) => module.sentencesEn),
  },
  ru: {
    core: () => import('./ru').then((module) => module.ru),
    progress: () => import('./parts/progress/ru').then((module) => module.progressRu),
    home: () => import('./parts/home/ru').then((module) => module.homeRu),
    session: () => import('./parts/session/ru').then((module) => module.sessionRu),
    details: () => import('./parts/details/ru').then((module) => module.detailsRu),
    profile: () => import('./parts/profile/ru').then((module) => module.profileRu),
    about: () => import('./parts/about/ru').then((module) => module.aboutRu),
    mnemonics: () => import('./parts/mnemonics/ru').then((module) => module.mnemonicsRu),
    sentences: () => import('./parts/sentences/ru').then((module) => module.sentencesRu),
  },
};

const id = (locale: Locale, piece: Piece): string => `${locale}:${piece}`;
const loaded = new Map<string, Words>([[id('en', 'core'), en]]);
const inflight = new Map<string, Promise<Words>>();

/** The piece of a dictionary, if it has been loaded already. */
export function loadedWords(locale: Locale, piece: Piece): Words | undefined {
  return loaded.get(id(locale, piece));
}

/** Loads a piece of a dictionary once. A failure rejects, and a later call tries again. */
export function loadWords(locale: Locale, piece: Piece): Promise<Words> {
  const key = id(locale, piece);
  const ready = loaded.get(key);
  if (ready !== undefined) return Promise.resolve(ready);
  const pending = inflight.get(key);
  if (pending !== undefined) return pending;

  const request = LOADERS[locale][piece]()
    .then((words) => {
      loaded.set(key, words);
      return words;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, request);
  return request;
}

/** The core of a language and the given parts, as one dictionary; undefined if a piece is missing. */
export function assemble(locale: Locale, parts: Iterable<DictionaryPart>): Dictionary | undefined {
  const core = loadedWords(locale, 'core');
  if (core === undefined) return undefined;
  let words: Dictionary = core;
  for (const part of parts) {
    const piece = loadedWords(locale, part);
    if (piece === undefined) return undefined;
    words = { ...words, ...piece };
  }
  return words;
}
