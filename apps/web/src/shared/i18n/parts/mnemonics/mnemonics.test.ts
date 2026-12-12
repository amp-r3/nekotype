import { describe, it, expect } from 'vitest';
import { basicRows, engineTable, kanaOf, similarPairs } from '@nekotype/engine';
import type { Script } from '@nekotype/engine';
import { mnemonicsEn } from './en';
import { mnemonicsRu } from './ru';

// The texts as written (P11 plan, D8). `mnemonicOf` in `entities/learn` builds the text of every
// learnable kana from them and is tested there; this file checks the strings themselves.

// The romaji of a kana as learning shows it (`displayRomaji` of `entities/learn`, which `shared`
// cannot import): the table's first IME spelling, but `n` for ん and ン.
const romaji = new Map<string, string>();
// The same kana in the other script.
const twin = new Map<string, string>();
const basic: Record<Script, string[]> = { hiragana: [], katakana: [] };
for (const row of engineTable) {
  for (const entry of row.entries) {
    const spelling = entry.ime[0] ?? '';
    romaji.set(entry.katakana, spelling);
    if (entry.hiragana !== undefined) {
      romaji.set(entry.hiragana, spelling);
      twin.set(entry.hiragana, entry.katakana);
      twin.set(entry.katakana, entry.hiragana);
    }
  }
}
for (const row of basicRows) {
  for (const entry of row.entries) {
    if (entry.hiragana !== undefined) basic.hiragana.push(entry.hiragana);
    basic.katakana.push(entry.katakana);
  }
}
romaji.set('ん', 'n');
romaji.set('ン', 'n');

const SCRIPT_LETTER: Readonly<Record<Script, string>> = { hiragana: 'h', katakana: 'k' };
const SCRIPTS: readonly Script[] = ['hiragana', 'katakana'];

const own = SCRIPTS.flatMap((script) =>
  basic[script].map((kana) => {
    const spelling = romaji.get(kana) ?? '?';
    const order = kanaOf(script);
    // The kana a text may hold: the kana, its twin and the kana before it in track order.
    const allowed = new Set([kana, twin.get(kana) ?? kana, ...order.slice(0, order.indexOf(kana))]);
    return {
      key: `mnemonic.${SCRIPT_LETTER[script]}.${spelling}`,
      kana,
      romaji: spelling,
      allowed,
    };
  }),
);

const TEMPLATES: Readonly<Record<string, readonly string[]>> = {
  'mnemonic.mark': ['base', 'from', 'kana', 'mark', 'to'],
  'mnemonic.small': ['first', 'kana', 'small', 'to'],
};

const DICTIONARIES: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
  ['en', mnemonicsEn],
  ['ru', mnemonicsRu],
];

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu;
// Words that name what a shape lacks: `no dot`, `без петли`. Whatever a kana lacks is told only
// against a kana the learner has met (content.md, "Mnemonics").
const ABSENCE: Readonly<Record<string, RegExp>> = {
  en: /(?<!\p{L})(?:no|not|nothing|none|without|unlike|empty|never)(?!\p{L})/iu,
  ru: /(?<!\p{L})(?:не|нет|без|ни|ничего|пусто)(?!\p{L})/iu,
};

// The kana of a similar pair that comes first in track order: the other is not met yet when it is
// introduced, so its text describes its own shape and names nothing it lacks.
const earlier = new Set(
  SCRIPTS.flatMap((script) => {
    const order = kanaOf(script);
    return similarPairs[script].map(([a, b]) => (order.indexOf(a) < order.indexOf(b) ? a : b));
  }),
);
const KANJI = /\p{Script=Han}/u;
const EMOJI = /\p{Extended_Pictographic}/u;

describe('the mnemonics (D8)', () => {
  it('has a key for each of the 46 basic kana of each script, and the two templates', () => {
    expect(basic.hiragana).toHaveLength(46);
    expect(basic.katakana).toHaveLength(46);
    const keys = [...own.map((text) => text.key), ...Object.keys(TEMPLATES)].sort();
    expect(new Set(keys).size).toBe(46 * 2 + 2);
    expect(Object.keys(mnemonicsEn).sort()).toEqual(keys);
  });

  it.each(DICTIONARIES)(
    'gives each basic kana a text of at most 80 characters with its romaji as a word: %s',
    (_name, dictionary) => {
      for (const { key, romaji: spelling } of own) {
        const text = dictionary[key] ?? '';
        expect(text.length, key).toBeGreaterThan(0);
        expect(text.length, key).toBeLessThanOrEqual(80);
        expect(text, key).toMatch(new RegExp(`(?<!\\p{L})${spelling}(?!\\p{L})`, 'u'));
      }
    },
  );

  it.each(DICTIONARIES)(
    'names only the kana, its twin or a kana before it in track order: %s',
    (_name, dictionary) => {
      for (const { key, allowed } of own) {
        const strays = [...(dictionary[key] ?? '').matchAll(KANA)]
          .map((match) => match[0])
          .filter((kana) => !allowed.has(kana));
        expect(strays, key).toEqual([]);
      }
    },
  );

  it.each(DICTIONARIES)(
    'gives each template exactly its placeholders and no kana of its own: %s',
    (_name, dictionary) => {
      for (const [key, names] of Object.entries(TEMPLATES)) {
        const text = dictionary[key] ?? '';
        const found = [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
        expect(found, key).toEqual(names);
        expect(text.match(KANA), key).toBeNull();
      }
    },
  );

  it.each(DICTIONARIES)(
    'says nothing a kana lacks, ahead of the similar kana that has it: %s',
    (name, dictionary) => {
      const absence = ABSENCE[name];
      if (absence === undefined) throw new Error(`no words of absence for ${name}`);
      for (const { key, kana, romaji: spelling } of own) {
        if (!earlier.has(kana)) continue;
        // Its romaji is a word of its own (`no` for の): not a word of absence.
        const text = (dictionary[key] ?? '').replace(
          new RegExp(`(?<!\\p{L})${spelling}(?!\\p{L})`, 'gu'),
          '',
        );
        // A text may tell the kana from one met before it, by name: `unlike さ`.
        const named = [...text.matchAll(KANA)].some((match) => match[0] !== kana);
        if (!named) expect(text, key).not.toMatch(absence);
      }
    },
  );

  it.each(DICTIONARIES)('holds no kanji or emoji: %s', (_name, dictionary) => {
    for (const [key, text] of Object.entries(dictionary)) {
      expect(KANJI.test(text), key).toBe(false);
      expect(EMOJI.test(text), key).toBe(false);
    }
  });
});
