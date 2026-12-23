import type { JSX, RefObject } from 'preact';
import { DAY_MS } from '@nekotype/model';
import { wordEntry } from '@nekotype/model/session';
import { locale, t, tPluralParts } from '@/shared/i18n';
import type { TranslationPart } from '@/shared/i18n';
import { cx, defaultClock } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { focusThen } from '@/shared/ui/opener';
import { isWideWord, WordTiles } from '@/shared/ui/word-tiles';
import type { WordTile } from '@/shared/ui/word-tiles';
import { localDay } from '@/entities/learn';
import type { SetItem } from '@/entities/prompt';
import { openWordCard } from '@/features/word-card';
import { useEnterKey } from '../lib/use-enter-key';
import type { WordsEnd } from '../lib/words-end';
import { Figure } from './session-figure';

export type WordsEndScreenProps = {
  readonly end: WordsEnd;
  /** Back to `/`, the home. */
  readonly onHome: () => void;
  /** The hidden field of the page: it holds the focus, so Enter on it still means "go home". */
  readonly inputRef: RefObject<HTMLInputElement | null>;
};

type EndTile = WordTile & { readonly track: 'hiragana' | 'katakana' };

/** A word of the set as a tile; a spare meaning, which is no word, gives none. */
function tileOf(item: SetItem): readonly EndTile[] {
  const entry = item.text === null ? null : wordEntry(item.text);
  if (entry === null) return [];
  const language = locale.value;
  const { track, text } = entry;
  const short = item.meaning[language];
  return [{ id: `w:${track}:${text}`, track, text, short, lang: language, whole: true }];
}

/** A line with its number set as one. */
function counted(parts: readonly TranslationPart[]): JSX.Element[] {
  return parts.map((part, i) =>
    part.param ? (
      <span key={i} className="text-mono-romaji font-mono">
        {part.text}
      </span>
    ) : (
      <span key={i}>{part.text}</span>
    ),
  );
}

/** The day of the next check: `today`, `tomorrow`, then a day and a month. */
function dayOf(day: number): string {
  const today = localDay(defaultClock.now());
  if (day <= today) return t('words.end.today');
  if (day === today + 1) return t('words.end.tomorrow');
  // A local day is a number of days: read in UTC, it is its own date.
  return new Intl.DateTimeFormat(locale.value, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(day * DAY_MS);
}

function Section({ title, children }: { readonly title: string; readonly children: JSX.Element }) {
  return (
    <section className="flex flex-col gap-2 self-stretch">
      <h2 className="text-fur-dim text-ui-caption">{title}</h2>
      {children}
    </section>
  );
}

/**
 * The words with an error (design decision 234): tiles wider than a word's, the word over its
 * meaning and the learner's answer, each a button to its card.
 */
function Errors({ errors }: { readonly errors: WordsEnd['errors'] }): JSX.Element {
  return (
    <ul className="-mx-3 grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(152px,1fr))] gap-x-2 gap-y-1 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
      {errors.flatMap(({ word, chosen }) =>
        tileOf(word).map((tile) => (
          <li key={tile.id} className={cx('flex min-w-0', isWideWord(tile.text) && 'col-span-2')}>
            <button
              type="button"
              className="hover:bg-bg-hover flex min-w-0 flex-1 cursor-pointer flex-col items-start rounded-xs px-3 py-2 text-left wrap-anywhere transition-colors"
              aria-haspopup="dialog"
              data-testid="words-end-missed"
              data-word={tile.text}
              onClick={focusThen(() => {
                openWordCard(tile);
              })}
            >
              <span lang="ja" className="font-jp text-jp-cell text-fur whitespace-nowrap">
                {tile.text}
              </span>{' '}
              <span lang={tile.lang} className="text-ui-label text-fur">
                {tile.short}
              </span>{' '}
              <span className="text-ui-caption text-fur-dim mt-1">
                {`${t('words.end.answer')}: `}
                {chosen === null ? (
                  t('words.end.unknown')
                ) : (
                  <span lang={tile.lang} className="text-miss inline-block">
                    {chosen.meaning[locale.value]}
                  </span>
                )}
              </span>
            </button>
          </li>
        )),
      )}
    </ul>
  );
}

/**
 * The end of a word session (P13 plan, D13; design decisions 233, 234), a page as the session
 * summary, shown also with nothing to list: how many words were checked, when the next check comes
 * or how many words wait, then the errors, the new words and the learned ones.
 */
export function WordsEndScreen({ end, onHome, inputRef }: WordsEndScreenProps): JSX.Element {
  useEnterKey(inputRef, onHome);
  const { checked, errors, waiting, nextDay, clean, milestone } = end;
  const next =
    waiting > 0
      ? counted(tPluralParts('words.end.waiting', waiting))
      : nextDay === null
        ? null
        : t('words.end.next', { when: dayOf(nextDay) });
  // A session of new words alone has checked nothing to be without errors.
  const noErrors = clean && checked > 0;
  const lists = [
    { title: t('words.end.new'), words: end.introduced.flatMap(tileOf) },
    { title: t('words.end.learned'), words: end.learned.flatMap(tileOf) },
  ];

  return (
    <section
      className="flex w-full max-w-[880px] flex-col items-start gap-8 pb-12"
      data-testid="words-end"
    >
      <h1 className="text-ui-heading text-fur">{t('words.name')}</h1>
      <div className="flex flex-col gap-4">
        {checked > 0 && (
          <Figure
            lead={t('words.end.checked')}
            parts={tPluralParts('words.count', checked)}
            testId="words-end-checked"
          />
        )}
        <div className="flex flex-col gap-1">
          {milestone !== null && (
            <p className="text-ui-body text-fur" data-testid="words-end-milestone">
              {counted(
                tPluralParts(
                  milestone.all ? 'words.end.all' : 'words.end.milestone',
                  milestone.learned,
                ),
              )}
            </p>
          )}
          {(noErrors || next !== null) && (
            <p className="text-ui-body text-fur-dim" data-testid="words-end-next">
              {noErrors && t('words.end.clean')}
              {noErrors && next !== null && ' · '}
              {next}
            </p>
          )}
        </div>
      </div>
      {errors.length > 0 && (
        <Section title={t('words.end.errors')}>
          <Errors errors={errors} />
        </Section>
      )}
      {lists.map(
        ({ title, words }) =>
          words.length > 0 && (
            <Section key={title} title={title}>
              <WordTiles words={words} onOpen={openWordCard} wide />
            </Section>
          ),
      )}
      <Button
        variant="primary"
        size="lg"
        onClick={onHome}
        hint={t('key.enter')}
        hintClassName="pointer-coarse:hidden"
      >
        {t('words.end.home')}
      </Button>
    </section>
  );
}
