import { hasString, loadDictionaryPart } from '@/shared/i18n';

// A file of its own: the loaders of the first chunk ask for the part, and `mnemonic.ts`, which only
// lazy screens use, stays out of that chunk.

/**
 * Asks for the `mnemonics` part, and returns at once: nothing waits for a mnemonic (P11 plan, D9).
 * A failure is ignored, and the next call tries again.
 */
export function requestMnemonics(): void {
  if (hasString('mnemonic.mark')) return;
  void loadDictionaryPart('mnemonics').catch(() => undefined);
}
