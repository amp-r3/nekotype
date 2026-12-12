import type { ComponentType } from 'preact';
import { loadDictionaryPart } from '@/shared/i18n';
import type { IndexedWord } from '@/entities/prompt';
import type { WordRef } from '../model/open';
import type { WordCardDialogProps } from '../ui/word-card-dialog';

// The dialog is a chunk of its own, with the dictionary part of the details: it shows only when a
// learner opens a word, so neither is in the first load (P12 plan, D5 and D11).
let loaded: Promise<ComponentType<WordCardDialogProps>> | undefined;

/** The dialog and its strings, fetched once; a failure is not kept, so a later call tries again. */
export function loadWordCard(): Promise<ComponentType<WordCardDialogProps>> {
  if (loaded !== undefined) return loaded;
  const request = Promise.all([import('../ui/word-card-dialog'), loadDictionaryPart('details')])
    .then(([module]) => module.WordCardDialog)
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  loaded = request;
  return request;
}

/** The word in the index of its track, whose chunk loads here; null when the index has no such word. */
export async function loadWord({ track, id }: WordRef): Promise<IndexedWord | null> {
  const { loadWordIndex } = await import('@/entities/prompt');
  return (await loadWordIndex(track)).byId.get(id) ?? null;
}

/** Fetches the dialog ahead of time; a failure is ignored (the dialog loads again when opened). */
export async function prefetchWordCard(): Promise<void> {
  await loadWordCard().catch(() => undefined);
}
