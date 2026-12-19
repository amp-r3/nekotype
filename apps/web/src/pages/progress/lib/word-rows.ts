import type { LogStats } from '@nekotype/model';
import { chartRows, keyOf } from '@/entities/learn';
import type { RowId } from '@/entities/learn';
import { readableWords } from '@/entities/prompt';
import type { IndexedWord, WordIndex } from '@/entities/prompt';

/** How many of the last rows with a kana introduced start unfolded (design decision 202). */
export const ROWS_OPEN = 2;

export type WordRow = {
  readonly id: RowId;
  /** The consonant of the row, empty for the vowels. */
  readonly head: string;
  readonly kana: readonly string[];
  /** A kana of the row is introduced. */
  readonly intro: boolean;
  /**
   * The words the row opens, each list shortest first: those the learner can read, those that wait
   * for a rule only (their kana are all introduced), and those that need more kana.
   */
  readonly readable: readonly IndexedWord[];
  readonly waiting: readonly IndexedWord[];
  readonly others: readonly IndexedWord[];
  /** How many words the row opens. */
  readonly total: number;
};

export type WordRows = {
  /** The rows of the track that open a word, in track order. */
  readonly rows: readonly WordRow[];
  /** The rows that start unfolded. */
  readonly open: ReadonlySet<RowId>;
  /** Every word of the track can be read. */
  readonly every: boolean;
};

export function wordRows(index: WordIndex, stats: LogStats): WordRows {
  const canRead = new Set(readableWords(index, stats).map((word) => word.id));
  const rows: WordRow[] = [];
  for (const { id, head, kana } of chartRows(index.track)) {
    const rowId = `${index.track}:${id}` as const;
    const words = index.byRow.get(rowId);
    if (words === undefined) continue;
    const chars = kana.filter((char) => char !== null);
    const waits = (word: IndexedWord): boolean =>
      !canRead.has(word.id) && word.entry.keys.every((key) => stats.introOrder.has(key));
    rows.push({
      id: rowId,
      head,
      kana: chars,
      intro: chars.some((char) => stats.introOrder.has(keyOf(index.track, char))),
      readable: words.filter((word) => canRead.has(word.id)),
      waiting: words.filter(waits),
      others: words.filter((word) => !canRead.has(word.id) && !waits(word)),
      total: words.length,
    });
  }
  const open = new Set(
    rows
      .filter((row) => row.intro)
      .slice(-ROWS_OPEN)
      .map((row) => row.id),
  );
  return { rows, open, every: index.words.length > 0 && canRead.size === index.words.length };
}
