import type { JSX, RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { LearnView, RowId } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t, tPluralParts } from '@/shared/i18n';
import type { TranslationPart } from '@/shared/i18n';
import { defaultClock } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { headOfRow } from '@/entities/learn';
import { KanaTable } from '@/widgets/kana-table';
import { formatCount } from '../lib/format-count';
import type { TestResult } from '../lib/test-result';

export type TestResultScreenProps = {
  readonly result: TestResult;
  /** The learn view after the test: the table's states. */
  readonly view: LearnView | null;
  /** Back to `/`, the home. */
  readonly onHome: () => void;
  /** A new test from the row this one did not check. */
  readonly onContinue: (from: RowId) => void;
  /** The hidden field of the page: it holds the focus, so Enter on it still means "go home". */
  readonly inputRef: RefObject<HTMLInputElement | null>;
};

/** `from the n row`, `from the vowels`: where learning starts (decision 184). */
function fromRow(row: RowId): string {
  const head = headOfRow(row);
  return head === '' ? t('test.result.fromVowels') : t('test.result.fromRow', { head });
}

/** A figure of the result: the number large, its unit small. */
function Figure({ parts }: { readonly parts: readonly TranslationPart[] }): JSX.Element {
  return (
    <>
      {parts.map((part, i) =>
        part.param ? (
          <span key={i} className="text-mono-stat font-mono">
            {part.text}
          </span>
        ) : (
          <span key={i} className="text-mono-romaji text-fur-dim font-mono whitespace-pre">
            {part.text}
          </span>
        ),
      )}
    </>
  );
}

/**
 * The number of words of `track` readable in `view`, once its word chunk is in; 0 before and after
 * a failed load. The content slice is a chunk of its own, not part of the session's.
 */
function useReadableCount(track: Track, view: LearnView | null): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (view === null) return undefined;
    let current = true;
    void import('@/entities/prompt')
      .then(async (prompt) => {
        const index = await prompt.loadWordIndex(track);
        if (current) setCount(prompt.readableWords(index, view.stats).length);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [track, view]);
  return count;
}

/**
 * The result of a placement test (P11 plan, D6; design decision 184), a page as the session summary:
 * the kana it placed, the words they make readable, the row learning starts from, the line on reviews, the track's table with the
 * placed kana and that row marked, the rows not checked, `go home` (Enter) and `continue the test`.
 * Below 640px the line and the actions stand over the table, so a phone reaches them.
 */
export function TestResultScreen({
  result,
  view,
  onHome,
  onContinue,
  inputRef,
}: TestResultScreenProps): JSX.Element {
  const { track, placed, next, continueFrom, left } = result;
  const count = placed.length;
  const all = t(`test.result.all.${track}`);
  const words = useReadableCount(track, view);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target !== inputRef.current &&
        target.closest('a, button, select, textarea, input, [role="radio"], dialog[open]') !== null
      ) {
        return;
      }
      if (document.querySelector('dialog[open]') !== null) return;
      event.preventDefault();
      onHome();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onHome, inputRef]);

  return (
    <section
      className="flex w-full max-w-[880px] flex-col items-start gap-8 pb-12"
      data-testid="test-result"
    >
      <h1 className="text-ui-heading text-fur">
        {t('test.result.title', { track: t(`learn.track.${track}`) })}
      </h1>
      {count === 0 ? (
        <p className="text-ui-body text-fur" data-testid="test-result-none">
          {`${t('test.result.none')} ${
            next === null ? all : t('test.result.startsFrom', { from: fromRow(next) })
          }`}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
            <div className="flex flex-col gap-1">
              <p className="text-ui-caption text-fur-dim">{t('test.result.placed')}</p>
              <p className="text-fur flex items-baseline" data-testid="test-result-count">
                <Figure parts={tPluralParts('test.result.kana', count)} />
              </p>
            </div>
            {words > 0 && (
              <div className="flex flex-col gap-1">
                <p className="text-ui-caption text-fur-dim">{t('test.words')}</p>
                <p className="text-fur flex items-baseline" data-testid="test-result-words">
                  <Figure
                    parts={tPluralParts('test.words.count', words, { count: formatCount(words) })}
                  />
                </p>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <p className="text-ui-caption text-fur-dim" aria-hidden={next === null}>
                {next === null ? ' ' : t('test.result.starts')}
              </p>
              <p className="text-ui-body text-fur leading-10" data-testid="test-result-start">
                {next === null ? all : fromRow(next)}
              </p>
            </div>
          </div>
          <p className="text-ui-body text-fur-dim max-w-[60ch]">{t('test.result.reviews')}</p>
        </div>
      )}
      {count > 0 && view !== null && (
        <div className="w-full max-sm:order-3">
          <KanaTable view={view} track={track} now={defaultClock.now()} startRow={next} />
        </div>
      )}
      <div className="flex flex-col items-start gap-4 max-sm:order-2">
        {continueFrom !== null && (
          <p className="text-ui-body text-fur-dim max-w-[60ch]" data-testid="test-result-unchecked">
            {t(left ? 'test.result.left' : 'test.result.stopped', {
              head: headOfRow(continueFrom),
            })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="lg"
            onClick={onHome}
            hint={t('key.enter')}
            hintClassName="pointer-coarse:hidden"
          >
            {t('test.result.home')}
          </Button>
          {continueFrom !== null && (
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                onContinue(continueFrom);
              }}
            >
              {t('test.result.continue', { head: headOfRow(continueFrom) })}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
