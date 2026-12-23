import type { WordClock } from '@nekotype/model';
import { locale, t } from '@/shared/i18n';

const DAY_MS = 86_400_000;

/** The local calendar day: days from 1970-01-01 to the date in the device's time zone. */
export function localDay(ms: number): number {
  const date = new Date(ms);
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

/** The start (local midnight) of a local calendar day, Unix ms. */
export function dayStart(day: number): number {
  const date = new Date(day * DAY_MS);
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()).getTime();
}

/** `now` with the zone of the device: what the model needs to say which words are due (P13). */
export function wordClock(now: number): WordClock {
  return { now, tz: -new Date(now).getTimezoneOffset() };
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
