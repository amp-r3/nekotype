import type { JSX, RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { LearnView, RowId } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t, tPluralParts } from '@/shared/i18n';
import { defaultClock } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { headOfRow } from '@/entities/learn';
import { KanaTable } from '@/widgets/kana-table';
import { formatCount } from '../lib/format-count';
import type { TestResult } from '../lib/test-result';
import { useEnterKey } from '../lib/use-enter-key';
import { Figure } from './session-figure';
import { jp, kanaOfKey, rich } from './session-text';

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
 * the kana the track's tests placed and those
 * of this one, the words they make readable, the row learning starts from, the line on reviews, the track's table with the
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
  const { track, placed, total, missed, next, continueFrom, left } = result;
  const count = placed.length;
  const all = t(`test.result.all.${track}`);
  const words = useReadableCount(track, view);

  useEnterKey(inputRef, onHome);

  return (
    <section
      className="flex w-full max-w-[880px] flex-col items-start gap-8 pb-12"
      data-testid="test-result"
    >
      <h1 className="text-ui-heading text-fur">
        {t('test.result.title', { track: t(`learn.track.${track}`) })}
      </h1>
      {total === 0 ? (
        <p className="text-ui-body text-fur" data-testid="test-result-none">
          {`${t('test.result.none')} ${
            next === null ? all : t('test.result.startsFrom', { from: fromRow(next) })
          }`}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start gap-x-12 gap-y-4">
            <div className="flex flex-col gap-1">
              <Figure
                lead={t('test.result.placed')}
                parts={tPluralParts('test.result.kana', total)}
                testId="test-result-count"
              />
              {count < total && (
                <p className="text-ui-label text-fur-dim" data-testid="test-result-in-test">
                  {rich('test.result.inTest', {
                    count: <span className="text-fur">{count}</span>,
                  })}
                </p>
              )}
            </div>
            {words > 0 && (
              <Figure
                lead={t('test.words')}
                parts={tPluralParts('test.words.count', words, { count: formatCount(words) })}
                testId="test-result-words"
              />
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
          <div className="flex flex-col gap-1">
            <p className="text-ui-body text-fur-dim max-w-[60ch]">{t('test.result.reviews')}</p>
            {missed.length > 0 && (
              <p
                className="text-ui-body text-fur-dim max-w-[60ch]"
                data-testid="test-result-missed"
              >
                {rich('test.result.missed', {
                  kana: <span className="text-fur">{jp(missed.map(kanaOfKey).join(' '))}</span>,
                })}
              </p>
            )}
          </div>
        </div>
      )}
      {total > 0 && view !== null && (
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
