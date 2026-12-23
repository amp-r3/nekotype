import { defaultClock } from '@/shared/lib';
import { learnView, liveModelState, wordClock } from '@/entities/learn';
import { loadWordSet } from '@/entities/prompt';
import { learnTrack } from '@/entities/settings';
import { createWordsNow } from '../../../model/words-now';
import type { WordsNowDeps, WordsNowModel } from '../../../model/words-now';

/** The words of the set as the home shows them, on the app's store, set and clock (P13 plan, D14). */
export function homeWordsNow(ready: WordsNowDeps['ready']): WordsNowModel {
  return createWordsNow({
    load: () => loadWordSet().then((loaded) => loaded.set),
    view: learnView,
    track: learnTrack,
    ready,
    state: liveModelState,
    clock: () => wordClock(defaultClock.now()),
  });
}
