import { locale } from '@/shared/i18n';

/** A number of words, grouped as the language writes it: `1,067`, `1 067`. */
export const formatCount = (count: number): string =>
  new Intl.NumberFormat(locale.value).format(count);
