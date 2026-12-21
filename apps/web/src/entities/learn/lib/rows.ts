import { kanaRows } from '@nekotype/engine';
import type { RowCategory } from '@nekotype/engine';
import type { Track } from '@nekotype/shared/types';
import { headOfRow } from './row-label';

// The rows of a track as the chart and the path name them, from the kana table: lazy chunks only.

export type ChartRowInfo = {
  readonly id: string;
  readonly category: RowCategory;
  /** The consonant of the row, empty for the vowels. */
  readonly head: string;
  /** The name of the row from the kana table (romaji). */
  readonly name: string;
  /** One slot per column; `null` is a gap. */
  readonly kana: readonly (string | null)[];
};

const COLUMNS_OF_Y: readonly number[] = [0, 2, 4];

/** The rows of a track for the chart; only the row of や ゆ よ has gaps, to line up the vowels. */
export function chartRows(track: Track): readonly ChartRowInfo[] {
  return kanaRows(track).map((row) => ({
    id: row.id,
    category: row.category,
    head: headOfRow(`${track}:${row.id}`),
    name: row.name,
    kana:
      row.id === 'y'
        ? Array.from({ length: 5 }, (_, column) => {
            const at = COLUMNS_OF_Y.indexOf(column);
            return at === -1 ? null : (row.kana[at] ?? null);
          })
        : row.kana,
  }));
}
