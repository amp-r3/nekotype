import type { RowId } from '@/entities/learn';
import type { LearnTrack } from '@/entities/settings';

// What "Progress" remembers while the tab lives, never stored (design decisions 216, 238): the track
// shown and the rows the learner folded or unfolded. The page reads it when it mounts.

let chosen: { readonly home: LearnTrack; readonly shown: LearnTrack } | null = null;
const folds = new Map<RowId, boolean>();
/** The rows of the words in kana, by the state they hold, for both tracks. */
export type SetRow = 'learning' | 'learned' | 'todo';
const setFolds = new Map<SetRow, boolean>();

/** `shown` was chosen while the learning track of `/` was `home`. */
export function rememberTrack(home: LearnTrack, shown: LearnTrack): void {
  chosen = { home, shown };
}

/** The track last chosen, while `home` is still the learning track it was chosen beside. */
export function rememberedTrack(home: LearnTrack): LearnTrack | null {
  return chosen?.home === home ? chosen.shown : null;
}

export function rememberFold(row: RowId, open: boolean): void {
  folds.set(row, open);
}

/** The rows with a choice of the learner; a copy, so that a view can hold it as state. */
export function rememberedFolds(): ReadonlyMap<RowId, boolean> {
  return new Map(folds);
}

export function rememberSetFold(row: SetRow, open: boolean): void {
  setFolds.set(row, open);
}

export function rememberedSetFolds(): ReadonlyMap<SetRow, boolean> {
  return new Map(setFolds);
}

/** For tests: a new tab. */
export function forgetProgress(): void {
  chosen = null;
  folds.clear();
  setFolds.clear();
}
