import type { Track } from '@nekotype/shared/types';
import { t, tPlural } from '@/shared/i18n';
import { headOfRow } from '@/entities/learn';
import type { ForecastState, ShownForecast } from '@/entities/learn';

// The words of the forecast line (design decision 142).

/** The forecast line of a shown forecast: a range, or `about n` when low and high are the same. */
export function forecastText(forecast: ShownForecast): string {
  const head = headOfRow(forecast.row);
  const vowels = head === '';
  if (forecast.low === forecast.high) {
    return tPlural(vowels ? 'home.forecast.aboutVowels' : 'home.forecast.about', forecast.low, {
      head,
    });
  }
  return tPlural(vowels ? 'home.forecast.rangeVowels' : 'home.forecast.range', forecast.high, {
    head,
    low: forecast.low,
    high: forecast.high,
  });
}

/** The line a forecast state shows, or null while it is pending. */
export function forecastLine(state: ForecastState, track: Track): string | null {
  switch (state.kind) {
    case 'pending':
      return null;
    case 'ready':
      return forecastText(state.forecast);
    case 'beyond': {
      const head = headOfRow(state.row);
      return head === '' ? t('home.forecast.beyondVowels') : t('home.forecast.beyond', { head });
    }
    case 'complete':
      return t(`home.forecast.complete.${track}`);
  }
}

/**
 * The end of the forecast line: the words its row opens (design decisions 197, 213). The vowels get
 * none: they open fewer words than `WORDS_COUNT_FROM` (a test holds this).
 */
export function opensText(state: ForecastState, count: number | null): string {
  if (count === null) return '';
  if (state.kind === 'ready') {
    return headOfRow(state.forecast.row) === '' ? '' : tPlural('home.forecast.opens', count);
  }
  if (state.kind === 'beyond') {
    return headOfRow(state.row) === '' ? '' : tPlural('home.forecast.beyondOpens', count);
  }
  return '';
}
