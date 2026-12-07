import type { en } from './en';
import type { aboutEn } from './parts/about/en';
import type { settingsEn } from './parts/settings/en';
import type { detailsEn } from './parts/details/en';
import type { progressEn } from './parts/progress/en';
import type { homeEn } from './parts/home/en';
import type { sessionEn } from './parts/session/en';
import type { mnemonicsEn } from './parts/mnemonics/en';

/**
 * A part of the dictionary that only one lazy screen uses: it is a chunk of its own, loaded with
 * that screen, so the strings of a screen do not weigh on the first load. `mnemonics` is the one
 * part no screen waits for (P11 plan, D9).
 */
export type DictionaryPart =
  'progress' | 'home' | 'session' | 'details' | 'settings' | 'about' | 'mnemonics';

export const DICTIONARY_PARTS: readonly DictionaryPart[] = [
  'progress',
  'home',
  'session',
  'details',
  'settings',
  'about',
  'mnemonics',
];

/** Every key: the core dictionary (shell, `/`, `learn.session.*`) and the screen parts. */
export type TranslationKey =
  | keyof typeof en
  | keyof typeof progressEn
  | keyof typeof homeEn
  | keyof typeof sessionEn
  | keyof typeof detailsEn
  | keyof typeof settingsEn
  | keyof typeof aboutEn
  | keyof typeof mnemonicsEn;
