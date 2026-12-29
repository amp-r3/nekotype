import type { Page } from '@playwright/test';
import type { EventDraft, RuleKey } from '@nekotype/shared/types';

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

/** Every word of two or three of `kana`, in order, at most `count` of them. */
export function wordsFrom(kana: readonly string[], count: number): string[] {
  const words = kana.flatMap((a) => kana.flatMap((b) => (a === b ? [] : [`${a}${b}`])));
  return words.slice(0, count);
}
