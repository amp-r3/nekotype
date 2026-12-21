import type { RowId } from '@nekotype/model';
import { t } from '@/shared/i18n';

// The name of a row from its id alone. The home's reason names a row, so this is in the initial
// chunk: it reads no kana table, and `row-label.test.ts` compares it with the table.

/** The rows whose head is not their id. */
const HEADS: Readonly<Record<string, string>> = {
  vowels: '',
  w_n: 'w',
  ext_fa: 'fa',
  ext_va: 'va',
  ext_wi: 'wi',
  ext_ti: 'thi',
  ext_che: 'she',
};

/** The head of a row as the chart shows it (`k`, `sh`, `fa`); '' for the vowels. */
export function headOfRow(id: RowId): string {
  const row = id.slice(id.indexOf(':') + 1);
  return HEADS[row] ?? row;
}

/** The name of a row, one on every screen: `the vowels`, `the k row` (design decision 219). */
export function rowLabel(row: RowId): string {
  const head = headOfRow(row);
  return head === '' ? t('learn.row.vowels') : t('learn.row.of', { head });
}
