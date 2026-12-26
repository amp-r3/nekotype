import type { JSX, RefObject } from 'preact';
import { useMemo } from 'preact/hooks';
import { locale, t, tPluralParts } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { WordTiles } from '@/shared/ui/word-tiles';
import { MeaningsNote, wordTile } from '@/entities/prompt';
import { openWordCard } from '@/features/word-card';
import { useEnterKey } from '../lib/use-enter-key';
import type { Read } from '../model/session';
import { sentencesUi } from './sentences-loader';
import { Figure } from './session-figure';

export type ReadingEndScreenProps = {
  /** What was read: words, sentences or both. */
  readonly read: Read;
  /** Back to `/`, the home. */
  readonly onHome: () => void;
  /** The hidden field of the page: it holds the focus, so Enter on it still means "go home". */
  readonly inputRef: RefObject<HTMLInputElement | null>;
};

/**
 * The end of a reading session (P12 plan, D10; design decisions 201, 251), never the session summary:
 * how many sentences and words were read and how many of the words wrong, that the schedule did not
 * move, the sentences, and the words, each a button to its card, those read wrong with the bar that
 * stands beside their number too. A kind of which nothing was read is left out.
 */
export function ReadingEndScreen({ read, onHome, inputRef }: ReadingEndScreenProps): JSX.Element {
  useEnterKey(inputRef, onHome);
  const { words, missed } = useMemo(() => {
    const tiles = read.words.map(({ word, item, wrong }) => ({
      id: `w:${word.track}:${word.text}`,
      track: word.track,
      text: word.text,
      // A word read came from the index, so it has its item.
      meaning: item?.meaning ?? '',
      short: item?.short ?? '',
      set: item?.set ?? null,
      wrong,
    }));
    return { words: tiles, missed: new Set(tiles.filter((w) => w.wrong).map((w) => w.id)) };
  }, [read]);
  const { sentences } = read;
  // The chunk of the sentences is in before a reading that has one starts.
  const ui = sentences.length > 0 ? sentencesUi() : null;
  const count = [
    ui?.sentenceCount(sentences.length) ?? [],
    words.length > 0 ? tPluralParts('read.words', words.length) : [],
  ]
    .filter((parts) => parts.length > 0)
    .flatMap((parts, i) => (i === 0 ? parts : [{ text: ', ', param: false }, ...parts]));

  return (
    <section
      className="flex w-full max-w-[880px] flex-col items-start gap-8 pb-12"
      data-testid="reading-end"
    >
      <div className="flex flex-col gap-4">
        <h1 className="text-ui-heading text-fur">{t('read.name')}</h1>
        <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
          <Figure lead={t('read.count')} parts={count} testId="reading-count" />
          {missed.size > 0 && (
            // The same bar as on the tiles: the figure is its key.
            <Figure
              lead={t('read.wrong')}
              parts={tPluralParts('read.words', missed.size)}
              className="nk-read__key"
              testId="reading-wrong"
            />
          )}
        </div>
        <p className="text-ui-body text-fur-dim max-w-[60ch]">{t('read.practice')}</p>
      </div>
      {ui !== null && <ui.SentenceList sentences={sentences} />}
      {words.length > 0 && (
        <div className="flex flex-col gap-2 self-stretch">
          <MeaningsNote words={words} />
          <WordTiles
            words={words.map((word) => wordTile(word, locale.value))}
            onOpen={openWordCard}
            column="page"
            missed={{ ids: missed, label: t('read.missed') }}
          />
        </div>
      )}
      <Button
        variant="primary"
        size="lg"
        onClick={onHome}
        hint={t('key.enter')}
        hintClassName="pointer-coarse:hidden"
      >
        {t('read.home')}
      </Button>
    </section>
  );
}
