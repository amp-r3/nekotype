import type { Outline, Reason, RowId } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { hasString, locale, t, tPluralParts } from '@/shared/i18n';
import type { TranslationPart } from '@/shared/i18n';
import { localDay, rowLabel, trackOfKey } from '@/entities/learn';

// The words of the learning home (P8 plan, D1, D7; design decisions 140–145). Pure functions of the
// data and the language: the views only lay them out.

export const kanaOfKey = (key: string): string => key.slice(key.indexOf(':') + 1);

/** The weak kana of a reason as one string, in the order of the reason. */
export function weakKana(reason: Extract<Reason, { kind: 'weak' }>): string {
  return reason.keys.map(kanaOfKey).join(' ');
}

/**
 * The row of a `new` reason, with `and the rows after` when the session introduces a kana of another
 * row of its track (design decision 213). The words come with the lazy `home` part.
 */
function newRow(row: RowId, outline: Outline | null): string {
  const label = rowLabel(row);
  const track = row.slice(0, row.indexOf(':') + 1);
  const more = outline?.rows.some((other) => other !== row && other.startsWith(track)) === true;
  const key = row.endsWith(':vowels') ? 'home.reason.moreVowels' : 'home.reason.more';
  // `t` falls back to the key, so the part is asked for first, as in `outlineParts`.
  return more && hasString(key) ? t(key, { row: label }) : label;
}

/** The reason as the pieces of one line; the parameters (counts and kana) are the values. */
export function reasonParts(
  reason: Reason,
  track: Track,
  outline: Outline | null,
): readonly TranslationPart[] {
  switch (reason.kind) {
    case 'review':
      return tPluralParts('learn.reason.review', reason.due);
    case 'weak':
      return tPluralParts('learn.reason.weak', reason.keys.length, { kana: weakKana(reason) });
    case 'learning':
      return tPluralParts('learn.reason.learning', reason.learning);
    case 'new': {
      const row = newRow(reason.row, outline);
      const own = reason.row.startsWith(`${track}:`);
      const text = own
        ? t('learn.reason.new', { row })
        : t('learn.reason.newOther', { row, track: t(`learn.track.${trackOfKey(reason.key)}`) });
      return [{ text, param: false }];
    }
    case 'none':
      return [{ text: t('learn.reason.none'), param: false }];
  }
}

/** When the next review comes: `at 18:40` today, `tomorrow at 9:15`, `12 Nov, 9:15` later. */
export function whenOf(at: number, now: number): string {
  const time = new Intl.DateTimeFormat(locale.value, { hour: 'numeric', minute: '2-digit' }).format(
    at,
  );
  const days = localDay(at) - localDay(now);
  if (days <= 0) return t('learn.when.today', { time });
  if (days === 1) return t('learn.when.tomorrow', { time });
  const date = new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short' }).format(at);
  return t('learn.when.later', { date, time });
}

/** A local day without an hour, as a check of a word comes: `today`, `tomorrow`, `12 Nov` later. */
export function dayOf(day: number, now: number): string {
  const days = day - localDay(now);
  if (days <= 0) return t('learn.day.today');
  if (days === 1) return t('learn.day.tomorrow');
  // A local day is a number of days: read in UTC, it is its own date.
  return new Intl.DateTimeFormat(locale.value, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(day * 86_400_000);
}

/** The tasks of an outline, its learning tasks and word slots included. */
export function outlineTotal(outline: Outline): number {
  return outline.reviews + outline.learning + outline.introductions + outline.words;
}

/**
 * The outline of a session: `about 30 tasks: 6 reviews, 2 new kana, 5 words to read`; a part at 0 is left
 * out. The words' string comes with the lazy `home` part: until it is in, the words are left out.
 */
export function outlineParts(outline: Outline): readonly TranslationPart[] {
  const listed: (readonly TranslationPart[])[] = [];
  if (outline.reviews > 0) listed.push(tPluralParts('learn.outline.reviews', outline.reviews));
  if (outline.introductions > 0) {
    listed.push(tPluralParts('learn.outline.new', outline.introductions));
  }
  // `t` falls back to the key, so the part is asked for first; a render reads the signal and runs
  // again when the part arrives.
  if (outline.words > 0 && hasString('home.outline.words.other')) {
    listed.push(tPluralParts('home.outline.words', outline.words));
  }
  const parts: TranslationPart[] = [...tPluralParts('learn.outline.total', outlineTotal(outline))];
  listed.forEach((piece, at) => {
    parts.push({ text: at === 0 ? ': ' : ', ', param: false }, ...piece);
  });
  return parts;
}
