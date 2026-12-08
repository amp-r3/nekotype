import type { ComponentType } from 'preact';
import { loadDictionaryPart } from '@/shared/i18n';
import { requestMnemonics } from '@/entities/learn';
import type { KanaDetailsDialogProps } from '../ui/kana-details-dialog';

// The dialog is a chunk of its own, with its part of the dictionary and the stylesheet of the
// strokes: it shows only when a learner opens a kana, so none is in the first load (P8 plan, D12).
let loaded: Promise<ComponentType<KanaDetailsDialogProps>> | undefined;

/** The dialog, its strings and styles, fetched once; a failure is not kept, so a later call tries again. */
export function loadKanaDetails(): Promise<ComponentType<KanaDetailsDialogProps>> {
  // The mnemonic is optional: the dialog never waits for it (P11 plan, D9).
  requestMnemonics();
  if (loaded !== undefined) return loaded;
  const dialog = import('../ui/kana-details-dialog').then(async (module) => {
    await module.loadDialogStyles();
    return module.KanaDetailsDialog;
  });
  const request = Promise.all([dialog, loadDictionaryPart('details')])
    .then(([component]) => component)
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  loaded = request;
  return request;
}

/** Fetches the dialog ahead of time; a failure is ignored (the dialog loads again when opened). */
export async function prefetchKanaDetails(): Promise<void> {
  await loadKanaDetails().catch(() => undefined);
}
