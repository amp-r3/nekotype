import type { JSX, Ref } from 'preact';
import type { Reason } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t, tParts, tPlural } from '@/shared/i18n';
import { Button, Link } from '@/shared/ui';
import { Cat } from '@/shared/ui/cat';
import { navigate } from '@/shared/lib';

export type FirstVisitProps = {
  readonly track: Track;
  /** With reviews due the caption gives their number in place of the line on the test. */
  readonly reason: Reason;
  readonly canStart: boolean;
  /** The cat's size on the very first visit (no answer on any track); null on a later one. */
  readonly cat: number | null;
  /** The line that offers to sign in. */
  readonly signIn: boolean;
  /** The words of the set, on the first visit of a second track (design decision 237). */
  readonly words: JSX.Element | null;
  readonly onStart: () => void;
  readonly onTest: () => void;
  /** `start from zero` takes the focus as `continue` does. */
  readonly startRef: Ref<HTMLButtonElement>;
};

// The first visit of a track (P11 plan, D7; design decision 179): the question in the place of the
// action. `start from zero` starts a session as `continue` does; `take the test` asks for the test.
export function FirstVisit({
  track,
  reason,
  canStart,
  cat,
  signIn,
  words,
  onStart,
  onTest,
  startRef,
}: FirstVisitProps): JSX.Element {
  const reviews = reason.kind === 'review' ? tPlural('learn.first.reviews', reason.due) : null;
  return (
    <section
      className="flex flex-col items-start gap-4"
      aria-labelledby="home-first-question"
      data-testid="home-first"
    >
      {cat !== null && <Cat mood="neutral" size={cat} />}
      <p id="home-first-question" className="text-ui-title text-fur">
        {t(`learn.first.question.${track}`)}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button
          variant="primary"
          size="lg"
          disabled={!canStart}
          onClick={onStart}
          hint={t('key.enter')}
          hintClassName="pointer-coarse:hidden"
          buttonRef={startRef}
          {...(reviews === null ? {} : { ariaDescribedBy: 'home-first-caption' })}
        >
          {t('learn.first.zero')}
        </Button>
        <Button
          variant="secondary"
          size="lg"
          onClick={onTest}
          {...(reviews === null ? { ariaDescribedBy: 'home-first-caption' } : {})}
        >
          {t('learn.first.test')}
        </Button>
      </div>
      <p id="home-first-caption" className="text-ui-body text-fur-dim max-w-[60ch]">
        {reviews ?? t('learn.first.about')}
      </p>
      {words}
      {signIn && (
        <p className="text-ui-body text-fur-dim max-w-[60ch]" data-testid="home-first-signin">
          {tParts('learn.first.signIn', { link: t('learn.first.signInLink') }).map((part, at) =>
            part.param ? (
              <Link
                key={at}
                href="/profile"
                onNavigate={navigate}
                className="decoration-line-strong hover:text-fur hover:decoration-fur-dim pointer-coarse:min-h-touch-min rounded-xs underline underline-offset-[3px] transition-colors pointer-coarse:inline-flex pointer-coarse:items-center"
              >
                {part.text}
              </Link>
            ) : (
              part.text
            ),
          )}
        </p>
      )}
    </section>
  );
}
