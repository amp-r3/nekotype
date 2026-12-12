import { useEffect, useState } from 'preact/hooks';
import type { Track } from '@nekotype/shared/types';
import { loadWordIndex } from '@/entities/prompt';
import type { WordIndex } from '@/entities/prompt';

/** The word index of a track; null while it loads and after a failed load (the next visit asks again). */
export function useWordIndex(track: Track): WordIndex | null {
  const [index, setIndex] = useState<WordIndex | null>(null);

  useEffect(() => {
    let current = true;
    void loadWordIndex(track).then(
      (found) => {
        if (current) setIndex(found);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [track]);

  // Of the track asked for: the index of the one before is not shown while this one loads.
  return index?.track === track ? index : null;
}
