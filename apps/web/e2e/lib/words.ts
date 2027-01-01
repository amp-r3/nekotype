import type { Page } from '@playwright/test';
import type { EventDraft, RuleKey } from '@nekotype/shared/types';
import set from '../../src/entities/prompt/content/kana-words.json' with { type: 'json' };

/** The basic hiragana: with them learned, far more than 25 of the shipped words are readable. */
export const BASIC_HIRAGANA = Array.from(
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
);

/** The rules introduced `ago` ms before now: no rule introduction comes before the first word. */
export function rulesLog(ago: number, now: number = Date.now()): EventDraft[] {
  const rules: readonly RuleKey[] = ['rule:sokuon', 'rule:choon'];
  return rules.map((k) => ({ t: 'intro', at: now - ago, k }));
}

/**
 * Puts `texts` in place of the shipped hiragana words, each with a meaning: the session then draws
 * its words from them. The rest of the bundle stays as built. A session opens its words from 25.
 */
export async function serveWords(
  page: Page,
  texts: readonly string[],
  meaning: (text: string) => string = (text) => `meaning of ${text}`,
): Promise<void> {
  const items = texts.map((text) => ({
    id: `w:hiragana:${text}`,
    meaning: { en: meaning(text) },
    script: 'hiragana',
    text,
  }));
  await page.route(/assets\/words-hiragana-[^/]*\.js$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export default ${JSON.stringify(items)};`,
    }),
  );
}

/**
 * Every pair of two different `kana`, in order, at most `count` of them. Without the words of the
 * word sessions (こう among them): the app shows their own meaning, not the one `serveWords` gives.
 */
export function wordsFrom(kana: readonly string[], count: number): string[] {
  const words = kana.flatMap((a) => kana.flatMap((b) => (a === b ? [] : [`${a}${b}`])));
  const shipped = new Set(set.words.map(({ text }) => text));
  return words.filter((text) => !shipped.has(text)).slice(0, count);
}
