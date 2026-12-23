import type { JSX, Ref } from 'preact';
import { t } from '@/shared/i18n';
import { Button, Parts } from '@/shared/ui';
import { dayOf } from '@/entities/learn';
import { whenOf } from '../../../lib/home-copy';
import { wordsHeld, wordsTitle } from '../../../lib/words-copy';
import type { WordsNow } from '../../../model/words-now';

/**
 * The words of the set as the second action (P13 plan, D14; design decisions 235, 237): `learn words`
 * with what one word session holds, or the day of the next check once they are done for today.
 */
export function LearnWords({
  words,
  now,
  onWords,
}: {
  readonly words: WordsNow;
  readonly now: number;
  readonly onWords: () => void;
}): JSX.Element | null {
  if (words.kind === 'done') {
    return (
      <p className="text-ui-label text-fur-dim" data-testid="home-learn-done">
        {t('home.learn.done', { when: dayOf(words.nextDay, now) })}
      </p>
    );
  }
  if (words.kind !== 'due') return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
      <Button variant="secondary" size="lg" onClick={onWords} ariaDescribedBy="home-learn-numbers">
        {t('home.learn')}
      </Button>
      <p
        id="home-learn-numbers"
        className="text-ui-label text-fur-dim"
        data-testid="home-learn-numbers"
      >
        <Parts
          parts={wordsHeld(words.reviews, words.fresh)}
          valueClass="text-mono-romaji text-fur font-mono"
        />
      </p>
    </div>
  );
}

export type WordsFirstProps = {
  readonly words: Extract<WordsNow, { kind: 'due' }>;
  /** The next review of the kana, and the time it is told from. */
  readonly nextAt: number;
  readonly now: number;
  /** Katakana can start: a second action in the row, and the line that says so. */
  readonly suggest: boolean;
  readonly suggestNote: JSX.Element | null;
  readonly onWords: () => void;
  readonly onSuggest: () => void;
  /** `learn words` is the main action here: it takes the focus. */
  readonly wordsRef: Ref<HTMLButtonElement>;
};

/** Nothing left for the kana and words waiting: the words are the main action (design decision 236). */
export function WordsFirst({
  words,
  nextAt,
  now,
  suggest,
  suggestNote,
  onWords,
  onSuggest,
  wordsRef,
}: WordsFirstProps): JSX.Element {
  return (
    <div className="flex flex-col items-start gap-4">
      <p
        id="home-learn-title"
        className="text-ui-title text-fur"
        data-testid="home-reason"
        data-kind="words"
      >
        {wordsTitle(words.reviews, words.fresh)}
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button
          variant="primary"
          size="lg"
          onClick={onWords}
          hint={t('key.enter')}
          hintClassName="pointer-coarse:hidden"
          buttonRef={wordsRef}
          ariaDescribedBy="home-learn-title"
        >
          {t('home.learn')}
        </Button>
        {suggest && (
          <Button variant="secondary" size="lg" onClick={onSuggest}>
            {t('learn.suggest.start')}
          </Button>
        )}
      </div>
      {suggest && (
        <p className="text-ui-body text-fur-dim" data-testid="home-suggest">
          {t('learn.suggest.text')}
          {suggestNote}
        </p>
      )}
      <p className="text-ui-label text-fur-dim" data-testid="home-next-review">
        {t('home.learn.kana', { when: whenOf(nextAt, now) })}
      </p>
    </div>
  );
}
