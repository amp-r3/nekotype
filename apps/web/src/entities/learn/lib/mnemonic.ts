import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { hasString, t } from '@/shared/i18n';
import { displayRomaji } from './romaji';
import { keyOf, trackOfKey } from './tracks';

// The combining marks of a canonical decomposition, and the marks a text shows on their own.
const SPACING_MARK: Readonly<Record<string, string>> = { '゙': '゛', '゚': '゜' };
const SCRIPT_LETTER: Readonly<Record<Track, string>> = { hiragana: 'h', katakana: 'k' };

/**
 * The mnemonic of a kana's shape (P11 plan, D8): its own text for a basic kana, the shared hint of
 * its parts for a kana with ゛ or ゜ (by canonical decomposition, as `dependenciesOf` takes it) and
 * for a kana of two characters. Null while the optional `mnemonics` part is not loaded, and for a
 * kana with no text.
 */
export function mnemonicOf(key: LearnKanaKey): string | null {
  const track = trackOfKey(key);
  const kana = key.slice(key.indexOf(':') + 1);
  const to = displayRomaji(key);
  const [first, small, rest] = Array.from(kana);
  if (first !== undefined && small !== undefined && rest === undefined) {
    return hasString('mnemonic.small') ? t('mnemonic.small', { kana, first, small, to }) : null;
  }
  const [base, combining, extra] = Array.from(kana.normalize('NFD'));
  const mark = combining === undefined ? undefined : SPACING_MARK[combining];
  if (base !== undefined && mark !== undefined && extra === undefined) {
    if (!hasString('mnemonic.mark')) return null;
    const from = displayRomaji(keyOf(track, base));
    return t('mnemonic.mark', { kana, base, mark, from, to });
  }
  const own = `mnemonic.${SCRIPT_LETTER[track]}.${to}`;
  return hasString(own) ? t(own) : null;
}
