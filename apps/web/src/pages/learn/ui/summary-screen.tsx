import type { JSX } from 'preact';
import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';
import { t } from '@/shared/i18n';
import { Button, Notice, Parts } from '@/shared/ui';
import type { Track } from '@nekotype/shared/types';
import { defaultClock } from '@/shared/lib';
import { openKanaDetails } from '@/features/kana-details';
import { whenOf } from '../lib/home-copy';
import { useEnterKey } from '../lib/use-enter-key';
import { wordsHeld } from '../lib/words-copy';
import type { SessionSummary } from '../lib/summary';
import type { SummaryModel } from '../model/summary';
import { loadSummaryPanel, summaryLoadFailed, summaryPanel } from '../summary-loader';

export type SummaryScreenProps = {
  readonly summary: SessionSummary;
  /** The forecast change and whether there is something to do next (P8 plan, D2, D9). */
  readonly model: SummaryModel;
  /** The session's track, for the forecast's words. */
  readonly track: Track;
  /**
   * Starts another learning session; called inside the click so a phone keeps its keyboard. Only
   * called when there is something to do.
   */
  readonly onContinue: () => void;
  /** `learn words`: a word session, called inside the click as well. */
  readonly onWords: () => void;
  /** Back to `/`, the home. */
  readonly onHome: () => void;
  /** The hidden field of the page: it holds the focus, so Enter on it still means "continue". */
  readonly inputRef: RefObject<HTMLInputElement | null>;
};

/**
 * The end of a session: the summary (a chunk of its own) and its actions; `continue` and `home`
 * work while the chunk loads or has failed. With words waiting, `learn words` stands over them once
 * the chunk, which brings its strings, is in (design decision 236). Enter is the primary action
 * wherever the focus is, except on a link, a control other than the page's hidden field, or in a
 * dialog: "learn words", else "continue", or "home" when the model has nothing to offer (148).
 */
export function SummaryScreen({
  summary,
  model,
  track,
  onContinue,
  onWords,
  onHome,
  inputRef,
}: SummaryScreenProps): JSX.Element {
  const Panel = summaryPanel.value;
  const failed = summaryLoadFailed.value;
  const reason = model.reason.value;
  const nothing = reason?.kind === 'none';
  const canStart = model.canStart.value;
  const words = model.words.value;
  const due = Panel !== null && words.kind === 'due' ? words : null;
  // `home` is the primary action only with nothing left for the kana and no words waiting.
  const homeFirst = nothing && due === null;

  useEffect(() => {
    void loadSummaryPanel();
  }, []);

  // A summary left open: what has come due meanwhile shows on the return, as on the home.
  useEffect(() => {
    const onChange = (): void => {
      if (document.visibilityState === 'visible') model.refresh();
    };
    document.addEventListener('visibilitychange', onChange);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
    };
  }, [model]);

  useEnterKey(inputRef, () => {
    // What the screen shows: the words only once their button is there.
    if (summaryPanel.peek() !== null && model.words.peek().kind === 'due') onWords();
    else if (model.reason.peek()?.kind === 'none') onHome();
    else if (model.canStart.peek()) onContinue();
  });

  return (
    <section className="flex w-full max-w-[880px] flex-col items-start gap-8 pb-12">
      {/* The title stands while the summary chunk loads or has failed, as over the summary. */}
      <h1 className="text-ui-heading text-fur">{t('session.summary.title')}</h1>
      {Panel !== null ? (
        <Panel
          summary={summary}
          change={model.change.value}
          track={track}
          onOpen={openKanaDetails}
        />
      ) : (
        <Notice
          reserve
          tone={failed ? 'miss' : undefined}
          loading={!failed}
          action={
            failed ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void loadSummaryPanel();
                }}
              >
                {t('session.summary.retry')}
              </Button>
            ) : undefined
          }
        >
          {failed ? t('session.summary.failed') : t('session.summary.loading')}
        </Notice>
      )}
      {homeFirst && (
        <p className="text-fur-dim text-ui-body" data-testid="summary-nothing">
          {`${t('learn.reason.none')} · ${t('learn.nextReview', { when: whenOf(reason.nextAt, defaultClock.now()) })}`}
        </p>
      )}
      <div className="flex flex-col items-start gap-4">
        {due !== null && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button
              variant="primary"
              size="lg"
              onClick={onWords}
              hint={t('key.enter')}
              hintClassName="pointer-coarse:hidden"
              ariaDescribedBy="summary-learn-numbers"
            >
              {t('home.learn')}
            </Button>
            <p
              id="summary-learn-numbers"
              className="text-ui-label text-fur-dim"
              data-testid="summary-learn-numbers"
            >
              <Parts
                parts={wordsHeld(due.reviews, due.fresh)}
                valueClass="text-mono-romaji text-fur font-mono"
              />
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!nothing && (
            <Button
              variant={due === null ? 'primary' : 'secondary'}
              size="lg"
              disabled={!canStart}
              onClick={onContinue}
              {...(due === null
                ? { hint: t('key.enter'), hintClassName: 'pointer-coarse:hidden' }
                : {})}
            >
              {t('session.summary.continue')}
            </Button>
          )}
          <Button
            variant={homeFirst ? 'primary' : 'secondary'}
            size="lg"
            onClick={onHome}
            {...(homeFirst ? { hint: t('key.enter'), hintClassName: 'pointer-coarse:hidden' } : {})}
          >
            {t('session.summary.home')}
          </Button>
        </div>
        {nothing && due !== null && (
          <p className="text-fur-dim text-ui-label" data-testid="summary-next-review">
            {t('home.learn.kana', { when: whenOf(reason.nextAt, defaultClock.now()) })}
          </p>
        )}
      </div>
    </section>
  );
}
