import { useEffect, useState } from 'preact/hooks';
import type { WordSet } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { loadWordIndex, loadWordSet } from '@/entities/prompt';
import type { WordIndex } from '@/entities/prompt';

/**
 * The word index of a track; null while it loads, after a failed load (the next visit asks again)
 * and for no track. For lazy chunks only: the import of the content slice is static.
 */
export function useWordIndex(track: Track | null): WordIndex | null {
  const [index, setIndex] = useState<WordIndex | null>(null);

  useEffect(() => {
    if (track === null) return undefined;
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
  return track !== null && index?.track === track ? index : null;
}

/** The set of words (P13); undefined while it loads and null after a failed load. For lazy chunks only. */
export function useWordSet(): WordSet | null | undefined {
  const [set, setSet] = useState<WordSet | null | undefined>(undefined);

  useEffect(() => {
    let current = true;
    void loadWordSet().then(
      (found) => {
        if (current) setSet(found.set);
      },
      () => {
        if (current) setSet(null);
      },
    );
    return () => {
      current = false;
    };
  }, []);

  return set;
}
