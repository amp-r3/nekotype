import type { ComponentType, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { currentPath, immersive } from '@/shared/lib';
import type { IndexedWord } from '@/entities/prompt';
import { loadWord, loadWordCard } from '../lib/loader';
import { closeWordCard, wordCard } from '../model/open';
import type { WordRef } from '../model/open';
import type { WordCardDialogProps } from './word-card-dialog';

export type WordCardHostProps = {
  /** Opens the details of a kana of the word; the caller closes the card first (one dialog at a time). */
  readonly onOpenKana: (key: LearnKanaKey) => void;
};

type Loaded = {
  readonly asked: WordRef;
  readonly n: number;
  readonly Dialog: ComponentType<WordCardDialogProps>;
  readonly word: IndexedWord;
};

/**
 * Renders the word card once, for the whole application. It is in the first chunk and small: the
 * dialog, its strings and the index of the word's track load when a word is first opened (the first
 * two also on idle, `prefetchWordCard`). The dialog stays mounted once closed, so closing gives the
 * focus back; each opening is a new card, with its reading hidden.
 */
export function WordCardHost({ onOpenKana }: WordCardHostProps): JSX.Element | null {
  const asked = wordCard.value;
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  // The card belongs to the screen that opened it: another screen (Back, a link) closes it.
  const path = currentPath.value;
  const shownOn = useRef(path);
  useEffect(() => {
    if (shownOn.current === path) return;
    shownOn.current = path;
    closeWordCard();
  }, [path]);

  useEffect(() => {
    if (asked === null) return undefined;
    let current = true;
    Promise.all([loadWordCard(), loadWord(asked)]).then(
      ([Dialog, word]) => {
        if (!current) return;
        // A session may have started while the card loaded: it never shows one.
        if (word === null || immersive.value) closeWordCard();
        else setLoaded((before) => ({ asked, n: (before?.n ?? 0) + 1, Dialog, word }));
      },
      () => {
        // Nothing is drawn while it loads; a failed load closes the request, and the next click tries again.
        if (current) closeWordCard();
      },
    );
    return () => {
      current = false;
    };
  }, [asked]);

  if (loaded === null) return null;
  return (
    <loaded.Dialog
      key={loaded.n}
      open={asked === loaded.asked}
      word={loaded.word}
      onClose={closeWordCard}
      onOpenKana={onOpenKana}
    />
  );
}
