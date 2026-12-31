import type {
  KanaEntry,
  KanaRow,
  RowCategory,
  RowId,
  SoundedEntry,
  StandaloneRow,
  StandaloneRowId,
} from '../types';

// The kana tables are part of the first load, so they are written compactly and expanded into the
// `KanaRow` shape once, when the module loads. An entry is the kana, a space and the IME spellings
// (canonical first), separated by commas; the learner spellings follow a `/`. A kana of a row may
// have a third field after a space, the name of its sound; without it the sound is the canonical
// spelling. Entries are separated by `|`:
//   'しシ shi,si'          し and シ, IME spellings shi and si, no learner spelling
//   'ちゃチャ cha,tya/cya'  learner spelling cya
//   'ファ fa/fua,huxa'      katakana only
//   'をヲ wo/o o'           sounds as お
const KATAKANA = /[\u30a0-\u30ff]/;

function entryOf(text: string): KanaEntry {
  const [kana = '', spellings = ''] = text.split(' ');
  const [ime = '', learner = ''] = spellings.split('/');
  // Every entry has katakana; the hiragana, when there is one, comes before it.
  const split = Math.max(kana.search(KATAKANA), 0);
  const spelled = {
    katakana: kana.slice(split),
    ime: ime.split(','),
    learner: learner === '' ? [] : learner.split(','),
  };
  return split > 0 ? { hiragana: kana.slice(0, split), ...spelled } : spelled;
}

function soundedEntryOf(text: string): SoundedEntry {
  const entry = entryOf(text);
  const [, , sound] = text.split(' ');
  const [first = ''] = entry.ime;
  return { ...entry, sound: sound ?? first };
}

// A row is named after the canonical spellings of its kana (`Ka - Ki - Ku - Ke - Ko`), unless
// it gives a name of its own.
const nameOf = (entries: readonly KanaEntry[]): string =>
  entries
    .map(({ ime: [first = ''] }) => `${first.charAt(0).toUpperCase()}${first.slice(1)}`)
    .join(' - ');

/** The rows of a category: `[id, entries]`, or `[id, entries, name]` for a name of its own. */
export function rowsOf(
  category: RowCategory,
  rows: readonly (readonly [RowId, string, string?])[],
): readonly KanaRow[] {
  return rows.map(([id, text, name]) => {
    const entries = text.split('|').map(soundedEntryOf);
    return { id, name: name ?? nameOf(entries), category, entries };
  });
}

export function standaloneOf(id: StandaloneRowId, text: string): StandaloneRow {
  return { id, entries: text.split('|').map(entryOf) };
}
