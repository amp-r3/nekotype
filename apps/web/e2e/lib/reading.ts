import type { Locator, Page } from '@playwright/test';
import { allKanaRows } from '@nekotype/engine';
import { WORDS_NEW } from '@nekotype/model';
import type { EventDraft } from '@nekotype/shared/types';
import set from '../../src/entities/prompt/content/kana-words.json' with { type: 'json' };
import { learnedLog } from './kana';
import { rulesLog } from './words';

const HOUR_MS = 3_600_000;

/** Every kana of a track of the table: with all of them learned none is new. */
const kanaOf = (track: 'hiragana' | 'katakana'): string[] =>
  allKanaRows.flatMap((row) => row.entries.flatMap((entry) => entry[track] ?? []));

/** The rules and `kana` learned today and reviewed since, so that none of them is due now. */
export function settledLog(kana: readonly string[], now: number = Date.now()): EventDraft[] {
  // Reviewed every 2 hours: by that habit nothing is due before the evening.
  const base = [...rulesLog(9 * HOUR_MS, now), ...learnedLog(kana, 8 * HOUR_MS, now)];
  const last = base.slice(-kana.length);
  const habit = [2, 4, 6].flatMap((hours) =>
    last.map((event) => ({ ...event, at: event.at + hours * HOUR_MS })),
  );
  return [...base, ...habit];
}

/**
 * A log with nothing to do now, so that `/` offers a reading: every hiragana kana learned today, and
 * the katakana ones when a word of `known` needs them. `known` are words of the set said to be known
 * and answered right, which opens their sentences.
 */
export function nothingDueLog(
  known: readonly string[] = [],
  now: number = Date.now(),
): EventDraft[] {
  const kana = known.some((text) => /[ァ-ヺ]/.test(text))
    ? [...kanaOf('hiragana'), ...kanaOf('katakana')]
    : kanaOf('hiragana');
  // The new words of the day are taken too, or the words would be the main action (P13 plan, D14).
  const at = now - 60_000;
  const taken = set.words.map(({ text }) => text).filter((text) => !known.includes(text));
  return [
    ...settledLog(kana, now),
    { t: 'words', at, tz: -new Date().getTimezoneOffset() },
    ...taken
      .slice(0, WORDS_NEW[1])
      .map((text): EventDraft => ({ t: 'intro', at, k: `word:${text}` })),
    ...known.map((text): EventDraft => ({
      t: 'meaning',
      at,
      k: `word:${text}`,
      q: 'known',
      a: 'right',
      ms: 900,
      wrong: null,
    })),
  ];
}

/** The button of a reading on `/`, in English or in Russian. */
export const readOffer = (page: Page): Locator =>
  page.getByRole('button', { name: /^(read|читать)$/ });

/** Every record of the learning log and of `meta`, as IndexedDB holds them. */
export function stored(page: Page): Promise<unknown> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('nekotype');
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
    const all = (store: string): Promise<unknown[]> =>
      new Promise((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(request.error);
        };
      });
    const records = { log: await all('log'), meta: await all('meta') };
    db.close();
    return records;
  });
}
