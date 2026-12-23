import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { locale, t } from '@/shared/i18n';
import { defaultClock, useOnline } from '@/shared/lib';
import { Button, Dialog, Notice } from '@/shared/ui';
import { KanaCellButton } from '@/shared/ui/kana-cell-button';
import { CheckTicks } from '@/shared/ui/check-ticks';
import { focusThen } from '@/shared/ui/opener';
import { withKana } from '@/shared/ui/with-kana';
import { dayOf, displayRomaji, learnView, liveModelState, wordClock } from '@/entities/learn';
import { shownMeaning, wordReading } from '@/entities/prompt';
import type { IndexedWord } from '@/entities/prompt';
import { learnStrictness } from '@/entities/settings';
import { wordStateLines } from '../lib/word-state-lines';
import type { WordStateLines } from '../lib/word-state-lines';
import { useReport } from './use-report';

export type WordCardDialogProps = {
  readonly open: boolean;
  readonly word: IndexedWord;
  readonly onClose: () => void;
  readonly onOpenKana: (key: LearnKanaKey) => void;
};

/**
 * The size of the word, so it stays on one line of the dialog beside `✕` (decision 193). By its
 * characters: a small kana is as wide as a full one.
 */
function sizeOf(text: string): string {
  const length = Array.from(text).length;
  if (length <= 5) return 'text-jp-solo-sm';
  if (length === 6) return 'text-jp-solo-sm max-sm:text-jp-test-sm';
  if (length === 7) return 'text-jp-test-sm';
  return 'text-jp-test-sm max-sm:text-jp-cell max-sm:tracking-normal';
}

/** The word's kana, each once and in reading order, as cells that open their details (decision 194). */
function WordKana({
  word,
  shown,
  onOpen,
}: {
  readonly word: IndexedWord;
  /** The reading is shown: the romaji joins the names of the cells, which would give it away before. */
  readonly shown: boolean;
  readonly onOpen: (key: LearnKanaKey) => void;
}): JSX.Element {
  return (
    <ul className="flex flex-wrap gap-x-2 gap-y-3 pb-1">
      {[...new Set(word.entry.keys)].map((key) => {
        const kana = key.slice(key.indexOf(':') + 1);
        const state = learnView.value?.kana.get(key)?.state ?? 'locked';
        const said = { kana, state: t(`learn.chart.state.${state}`) };
        return (
          <li key={key}>
            <KanaCellButton
              kana={kana}
              state={state}
              label={
                shown
                  ? t('word.cellShown', { ...said, romaji: displayRomaji(key) })
                  : t('word.cell', said)
              }
              testId="word-card-kana"
              onOpen={() => {
                onOpen(key);
              }}
            />
          </li>
        );
      })}
    </ul>
  );
}

function WordRules({ word }: { readonly word: IndexedWord }): JSX.Element {
  return (
    <ul className="text-fur-dim flex flex-col gap-1">
      {word.entry.rules.map((rule) => {
        const sokuon = rule === 'rule:sokuon';
        const mark = !sokuon ? 'ー' : word.track === 'katakana' ? 'ッ' : 'っ';
        return (
          <li key={rule} className="flex items-baseline gap-2">
            <span lang="ja" className="font-jp text-jp-body text-eye">
              {mark}
            </span>
            <span>{t(sokuon ? 'word.rule.sokuon' : 'word.rule.choon')}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The hint of a word of the set, and its other spelling (design decision 241). */
function WordNotes({ word }: { readonly word: IndexedWord }): JSX.Element | null {
  const { set } = word;
  if (set === null || set.text === null) return null;
  const hint = set.hint[locale.value];
  const other =
    word.text !== set.text
      ? t('word.same', { word: set.text })
      : set.also === null
        ? null
        : t('word.also', { word: set.also });
  return (
    <>
      {[hint, other].map(
        (line) =>
          line !== undefined &&
          line !== null && (
            <p key={line} className="text-fur-dim">
              {withKana(line)}
            </p>
          ),
      )}
    </>
  );
}

/** The state of a word of the set and, under it, when it is checked next. */
function WordStateLine({
  lines,
  now,
}: {
  readonly lines: WordStateLines;
  readonly now: number;
}): JSX.Element {
  const { name, checks, check } = lines;
  return (
    <>
      <span className="block">
        {t(`word.state.${name}`)}
        {checks !== null && (
          <>
            {' · '}
            <CheckTicks done={checks} label={t('word.checks', { count: checks })} />
          </>
        )}
      </span>
      {check !== null && (
        <span className="text-fur-dim block">
          {check.kind === 'due'
            ? t('word.due')
            : t(check.kind === 'next' ? 'word.next' : 'word.nextKnown', {
                when: dayOf(check.day, now),
              })}
        </span>
      )}
    </>
  );
}

/**
 * The card of a word (design decisions 193, 194, 215): the word; its reading, hidden until the
 * learner shows it, and its meaning; for a word of the set its hint, other spelling and state (241);
 * its kana and rules; `report a problem`. It writes nothing and grades
 * nothing. The host gives it a new `key` for every opening, so each one starts hidden.
 */
export function WordCardDialog({
  open,
  word,
  onClose,
  onOpenKana,
}: WordCardDialogProps): JSX.Element {
  const [shown, setShown] = useState(false);
  const showRef = useRef<HTMLButtonElement | null>(null);
  const readingRef = useRef<HTMLParagraphElement | null>(null);
  const online = useOnline();
  const meaning = shownMeaning(word, locale.value);
  const report = useReport(open);
  // Read for the subscription: the fold's state is changed in place.
  const state = learnView.value === null ? null : liveModelState();
  const now = defaultClock.now();
  const lines = state === null ? null : wordStateLines(word, state, wordClock(now));

  // The button that had the focus is gone: what it showed takes it, and a screen reader reads it.
  useLayoutEffect(() => {
    if (shown) readingRef.current?.focus();
  }, [shown]);

  const show = (): void => {
    setShown(true);
  };
  // Space shows the reading wherever the focus is in the card (decision 193). On the document: a click
  // beside the controls leaves the focus on the page. In the report over the card it is the report's.
  const spaceShows = open && !shown && !report.open;
  useEffect(() => {
    if (!spaceShows) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== ' ' || event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      setShown(true);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [spaceShows]);

  return (
    <>
      {report.loaded !== null && (
        // Before the card: when both close at once the report closes first, and the focus ends at the
        // card's opener.
        <report.loaded.Dialog
          key={report.loaded.n}
          open={report.open}
          item={word}
          contentVersion={report.loaded.contentVersion}
          onClose={report.close}
        />
      )}
      <Dialog
        open={open}
        onClose={onClose}
        closeLabel={t('details.close')}
        initialFocusRef={showRef}
        title={
          <span lang="ja" className={`font-jp block wrap-anywhere ${sizeOf(word.text)}`}>
            {word.text}
          </span>
        }
      >
        <div className="text-ui-body text-fur flex flex-col gap-6 py-1" data-testid="word-card">
          <div className="flex flex-col gap-2">
            {/* The place keeps the button's height, so the meaning never moves. */}
            <div className="min-h-control pointer-coarse:min-h-touch-min flex items-center">
              {shown ? (
                <p
                  ref={readingRef}
                  tabIndex={-1}
                  className="text-mono-romaji text-fur-dim font-mono"
                  data-testid="word-card-answer"
                >
                  {wordReading(word.text, learnStrictness.value)}
                </p>
              ) : (
                <Button
                  buttonRef={showRef}
                  hint={t('word.space')}
                  hintClassName="pointer-coarse:hidden"
                  onClick={show}
                >
                  {t('word.show')}
                </Button>
              )}
            </div>
            <p>
              <span lang={meaning.lang}>{meaning.text}</span>
              {meaning.foreign && (
                <>
                  {' '}
                  <span className="text-ui-caption text-fur-dim ml-1">{t('meaning.mark')}</span>
                </>
              )}
            </p>
            <WordNotes word={word} />
          </div>
          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-6 gap-y-4">
            {lines !== null && (
              <>
                <dt className="text-ui-caption text-fur-dim">{t('word.state')}</dt>
                <dd data-testid="word-card-state">
                  <WordStateLine lines={lines} now={now} />
                </dd>
              </>
            )}
            <dt className="text-ui-caption text-fur-dim">{t('word.kana')}</dt>
            <dd>
              <WordKana word={word} shown={shown} onOpen={onOpenKana} />
            </dd>
            {word.entry.rules.length > 0 && (
              <>
                <dt className="text-ui-caption text-fur-dim">{t('word.rules')}</dt>
                <dd>
                  <WordRules word={word} />
                </dd>
              </>
            )}
          </dl>
          <div className="-mt-2 -ml-2 flex flex-wrap items-center gap-x-2">
            <Button variant="text" size="sm" disabled={!online} onClick={focusThen(report.request)}>
              {t('word.report')}
            </Button>
            {report.failed && <Notice tone="miss">{t('word.reportNotLoaded')}</Notice>}
          </div>
        </div>
      </Dialog>
    </>
  );
}
