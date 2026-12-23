import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import type { JSX } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import { locale, t } from '@/shared/i18n';
import { WordTiles } from '@/shared/ui/word-tiles';
import { learnView, logStats, trackOfKey } from '@/entities/learn';
import { loadWordIndex, MeaningsNote, wordTile } from '@/entities/prompt';
import type { WordIndex } from '@/entities/prompt';
import { wordsWithKana } from '../lib/words';

export type KanaWordsProps = {
  readonly kanaKey: LearnKanaKey;
  readonly open: boolean;
  readonly onOpenWord: (word: { readonly track: Track; readonly id: string }) => void;
};

/**
 * The words with the kana the learner can read (design decision 195), each opening its card. The
 * index of the kana's track loads when the dialog opens; until then, after a failure and with no
 * such word there is no section, and the next opening asks again.
 */
export function KanaWords({ kanaKey, open, onOpenWord }: KanaWordsProps): JSX.Element | null {
  const track = trackOfKey(kanaKey);
  const [index, setIndex] = useState<WordIndex | null>(null);
  const titleId = useId();
  const loaded = index?.track === track;

  // Asked at every opening: the index is cached, but one built without the set of words is not.
  useEffect(() => {
    if (!open) return undefined;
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
  }, [open, track]);

  // The statistics are the fold's own and no signal: the view says when they have changed.
  const stats = learnView.value === null ? null : logStats();
  if (index === null || !loaded || stats === null) return null;
  const words = wordsWithKana(index, stats, kanaKey);
  if (words.length === 0) return null;
  return (
    <section
      className="border-line mt-2 flex flex-col gap-2 border-t pt-4"
      aria-labelledby={titleId}
      data-testid="kana-details-words"
    >
      <h3 id={titleId} className="text-ui-caption text-fur-dim">
        {t('details.words')}
      </h3>
      <MeaningsNote words={words} small />
      <WordTiles words={words.map((word) => wordTile(word, locale.value))} onOpen={onOpenWord} />
    </section>
  );
}
