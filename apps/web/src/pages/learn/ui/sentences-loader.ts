import { loadDictionaryPart } from '@/shared/i18n';
import type * as Sentences from './session-sentences';

let sentences: typeof Sentences | null = null;

/**
 * The chunk `session-sentences` with its strings, the part `sentences` of the dictionary; it rejects
 * when one of them does not load, and a later call retries.
 */
export async function loadSentencesUi(): Promise<typeof Sentences> {
  const [module] = await Promise.all([
    import('./session-sentences'),
    loadDictionaryPart('sentences'),
  ]);
  sentences = module;
  return module;
}

/** The same chunk once it is in, else null: a sentence is on screen only after the load. */
export function sentencesUi(): typeof Sentences | null {
  return sentences;
}
