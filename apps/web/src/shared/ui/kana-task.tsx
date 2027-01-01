import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useComputed } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { cx, useMediaQuery } from '../lib';
import { Button } from './button';
import { Kbd } from './kbd';
import { ListenAgain } from './listen-again';
import type { ListenAgainProps } from './listen-again';
import { createTaskController } from './task-controller';
import type { TaskController, TaskKind } from './task-controller';

export type TaskSession = {
  // `words`: a word session, whose heights below 640px are its own (decisions 226, 227).
  readonly kind: 'learning' | 'words';
  // The task on display, from 1; it grows after every task, introductions included.
  readonly n: number;
  readonly total: number;
  // The 0-based numbers of the finished tasks answered with an error: their ticks are `miss`.
  readonly misses?: readonly number[];
  // The round after the session: its ticks follow the session's after a gap, and the session line
  // reads `round · 1 of 3`. `n` is from 1; `misses` are 0-based numbers within the round.
  readonly round?: {
    readonly n: number;
    readonly size: number;
    readonly misses?: readonly number[];
  };
};

// A recall answered wrong: the right kana's romaji, and the learner's kana when the typed romaji
// named one. `label` replaces `you typed`.
export type TaskCompare = {
  readonly yours?: string | null;
  readonly yoursRomaji?: string | null;
  readonly romaji: string;
  readonly label?: string;
};

// The row of a new kana: its kana, and the ones the learner already knows.
export type TaskRow = {
  readonly kana: readonly string[];
  readonly known?: readonly string[];
};

// Every string the task shows, from the caller's dictionary.
export type TaskLabels = {
  readonly learning: string;
  readonly of: string;
  readonly round: string;
  // The default captions of an introduction and of a recognition.
  readonly newKana: string;
  readonly which: string;
  // Esc: `I don't know this kana` (design decision 206).
  readonly show: string;
  // The button of `show` on a touch screen, which has no Esc: `I don't know`.
  readonly showTouch: string;
  // Enter while a rejected key stands after the buffer: `show the answer` (decision 209).
  readonly showAnswer: string;
  // The key line once Esc showed the romaji: `type nu`.
  readonly type: string;
  readonly blur: string;
  readonly focus: string;
  readonly leave: string;
  // The key line of a held answer: `enter next`, or the button on a touch screen.
  readonly next: string;
  // Over the learner's kana in a comparison.
  readonly typed: string;
  // The names of the keys in the hints.
  readonly esc: string;
  readonly enter: string;
  // The name of the group of options.
  readonly options: string;
};

export type KanaTaskProps = {
  readonly kind: TaskKind;
  // Introduction, recall.
  readonly kana?: string;
  // Introduction: the hint under the kana. Recognition: the prompt.
  readonly romaji?: string;
  // Recognition: a kana as the prompt (hiragana or katakana?).
  readonly promptKana?: string;
  // The line over the prompt that names the kind; its place is held when it is empty. By default
  // `labels.newKana` for an introduction, `labels.which` for a recognition, none for the rest.
  readonly caption?: ComponentChildren;
  // The check of a word: below 640px the caption takes no line, a screen reader still hears it (227).
  readonly quietCaption?: boolean;
  // Introduction: the kana's row under the hint.
  readonly row?: TaskRow;
  // A stage the caller draws in place of the built one: a word's, a break's.
  readonly stage?: ComponentChildren;
  readonly session: TaskSession;
  // The session line's text in place of `7 of 30` (the screen before the round).
  readonly progress?: ComponentChildren;
  // What stands in the session line before `leave`: the switch of the sound.
  readonly barEnd?: ComponentChildren;
  // The introduction of a kana that can be heard: the speaker beside its romaji. A stage of its own
  // draws the speaker itself.
  readonly listen?: ListenAgainProps | undefined;
  // The verdict, once answered: `wrong` turns the card's border to `miss-dim`.
  readonly answered?: 'right' | 'slip' | 'wrong' | null;
  // Recall answered wrong: the learner's kana left of the right one, in the stage.
  readonly compare?: TaskCompare;
  // The lines under the card, read out as a status.
  readonly feedback?: ComponentChildren;
  // That a kana comes back: under the card of a held answer, in the key line below 640px.
  readonly promise?: ComponentChildren;
  // The answer waits for Enter, Space or a click: `next` takes the key line, the notice is hidden.
  readonly held?: boolean;
  // Held: a second action beside `next`, a key and its name; a text button on a touch screen, on the
  // left (decision 230).
  readonly second?: {
    readonly hint: string;
    readonly label: string;
    readonly onClick: () => void;
  };
  // What stands at the end of the key line in place of `click to focus`.
  readonly footEnd?: ComponentChildren;
  // The whole key line, in place of the hints, the promise and `footEnd`: under the two answers of a
  // sentence `report a problem` alone (decision 257). With `options.answers` and without it, at the
  // recall, the key line has the promise alone, below 640px.
  readonly foot?: ComponentChildren;
  // The step of a task that takes keys more than once under one number: a new one makes a new
  // controller.
  readonly step?: string;
  // The content of the reserved notice line.
  readonly notice?: ComponentChildren;
  // 2: the introduction of a kana with a mnemonic (decision 185), and a recall, a build, a word and
  // a run, whose reveal shows one (decision 210). The notice line is two lines high, and below 640px
  // an introduction's row stands in the caption line.
  readonly noticeLines?: 1 | 2;
  // Recognition: the options, as many columns as `count` (2 or 3; four by default), `large` kana
  // (contrast), `find` the error (a card per kana of a word), `romaji` the line under each kana
  // that gives the romaji after a wrong choice (decision 211), `meaning` the four meanings of a word
  // two by two, with `labels.show` in the key line until the answer (decisions 226, 228). `answers`,
  // with the kind `word`: under a sentence the one card of its recall, then its two answers
  // (decisions 257, 259). `ear`: a task by ear, which keeps `labels.show` as `meaning` does, and below
  // 640px has no notice line.
  readonly options?: {
    readonly count?: 2 | 3;
    readonly large?: boolean;
    readonly find?: boolean;
    readonly romaji?: boolean;
    readonly meaning?: boolean;
    readonly answers?: boolean;
    readonly ear?: boolean;
  };
  // With `options.answers`: the question over the two answers, and the name of their group (decision
  // 262). Without it, at the recall, its line stands empty, so the cards of both steps share one place.
  readonly question?: string;
  // Recognition, and a sentence with `options.answers`: the OptionCards.
  readonly children?: ComponentChildren;
  readonly labels: TaskLabels;
  readonly onLeave?: () => void;
  // Under a touch screen, which has no Esc: the "I don't know" button.
  readonly onShow?: () => void;
  // The romaji Esc showed, '' before: the key line then reads `type nu` in place of the Esc hint
  // (decision 206). A signal bound to the DOM, so a reveal renders nothing.
  readonly revealed?: ReadonlySignal<string>;
  // Rejected keys stand after the buffer: the key line reads `enter show the answer` in place of
  // the Esc hint, except on a touch screen (decision 209). Bound to the DOM, as `revealed`.
  readonly rejected?: ReadonlySignal<boolean>;
  // The `next` button of a held answer on a touch screen, which has no Enter.
  readonly onNext?: () => void;
  // Called with the controller when the task is on screen, once per task.
  readonly onReady?: (controller: TaskController) => void;
  // Forces the touch layout; the default follows `(pointer: coarse)`.
  readonly coarse?: boolean;
};

// One tick per task: the ones before `current` (from 1) are done, `misses` count from 0.
function ticks(current: number, total: number, misses?: readonly number[]): JSX.Element[] {
  return Array.from({ length: total }, (_, i) => (
    <span
      key={i}
      className={cx(
        'nk-task__tick',
        i < current - 1 && 'is-done',
        i === current - 1 && 'is-current',
        misses?.includes(i) === true && 'is-miss',
      )}
    />
  ));
}

/**
 * One task of a learning session (design decisions 159–162): the session line and its ticks, the
 * task on a card (the caption, the prompt, the options), the feedback lines, the notice line and the
 * key line. It renders once per task and once per answer; keystrokes go to the controller
 * (`onReady`), which writes classes, text and transforms. Everything shown comes through props.
 */
export function KanaTask({
  kind,
  kana,
  romaji,
  promptKana,
  caption,
  quietCaption = false,
  row,
  stage,
  session,
  progress,
  barEnd,
  listen,
  answered,
  compare,
  feedback,
  promise,
  held = false,
  second,
  footEnd,
  foot,
  step,
  notice,
  noticeLines = 1,
  options,
  question,
  children,
  labels,
  onLeave,
  onShow,
  onNext,
  onReady,
  coarse,
  revealed,
  rejected,
}: KanaTaskProps): JSX.Element {
  const touch = useMediaQuery('(pointer: coarse)');
  const isRevealed = useComputed(() => (revealed?.value ?? '') !== '');
  const notRevealed = useComputed(() => !isRevealed.value);
  // One of three hints shows: `type nu` after a reveal, else `enter show the answer` with a
  // rejected key, else `esc I don't know this kana` (decisions 206, 209).
  const askHidden = useComputed(() => isRevealed.value || (rejected?.value ?? false));
  const answerHidden = useComputed(() => isRevealed.value || !(rejected?.value ?? false));
  const isCoarse = coarse ?? touch;
  const root = useRef<HTMLElement>(null);
  const ready = useRef(onReady);
  ready.current = onReady;

  useLayoutEffect(() => {
    if (root.current === null) return undefined;
    const controller = createTaskController(root.current);
    ready.current?.(controller);
    return () => {
      controller.destroy();
    };
  }, [kind, kana, romaji, step, session.n, session.round?.n]);

  // The size follows the width through CSS: a resize never rebuilds the controller.
  const solo = 'text-jp-solo max-sm:text-jp-solo-sm';
  const caret = (
    <span data-task-caret className="nk-caret" aria-hidden="true">
      <span data-task-flash className="nk-caret__reject" />
    </span>
  );
  const { round } = session;
  const isBreak = kind === 'break';
  const isWrong = answered === 'wrong';
  const heading =
    caption !== undefined
      ? caption
      : kind === 'introduction'
        ? labels.newKana
        : kind === 'recognition'
          ? labels.which
          : null;
  const captioned = heading !== null && heading !== false && heading !== '';
  const ofWords = session.kind === 'words';
  const meanings = options?.meaning === true;
  const answers = options?.answers === true;
  const byEar = options?.ear === true;
  const hasPromise = promise !== undefined && promise !== null && promise !== false;
  const rowUp =
    noticeLines === 2 && kind === 'introduction' && stage === undefined && row !== undefined;

  const rowKana = (shownRow: TaskRow): JSX.Element[] =>
    shownRow.kana.map((each) => (
      <span
        key={each}
        className={cx(
          'nk-task__row-k',
          each === kana && 'is-new',
          shownRow.known?.includes(each) === true && 'is-known',
        )}
        lang="ja"
      >
        {each}
      </span>
    ));

  const built = (): ComponentChildren => {
    if (kind === 'introduction') {
      return (
        <>
          <span data-task-kana className={cx('nk-task__kana font-jp', solo)} lang="ja">
            {kana}
          </span>
          <span className="nk-task__ghost text-mono-counter font-mono" aria-label={romaji}>
            {Array.from(romaji ?? '').map((letter, i) => (
              <span key={i} data-task-letter className="nk-task__letter" aria-hidden="true">
                {letter}
              </span>
            ))}
            {caret}
            {listen !== undefined && <ListenAgain {...listen} />}
          </span>
          {row !== undefined && (
            <span
              className={cx('nk-task__row text-jp-cell font-jp', rowUp && 'is-up')}
              aria-hidden="true"
            >
              {rowKana(row)}
            </span>
          )}
        </>
      );
    }
    if (kind === 'recall') {
      // The line carries the kana's size too: the caret's height (--caret-h, 1.1em) is
      // measured from it, so the caret stands as tall as the kana.
      const line = (
        <span key="line" className={cx('nk-task__line font-jp', solo)}>
          <span data-task-kana className={cx('nk-task__kana font-jp', solo)} lang="ja">
            {kana}
          </span>
          {caret}
          <span
            data-task-buffer
            className="nk-task__buffer text-mono-romaji max-sm:text-mono-small font-mono"
            aria-hidden="true"
          >
            <span data-task-typed />
            <span data-task-missed className="nk-task__miss" />
          </span>
        </span>
      );
      if (!isWrong || compare === undefined) return line;
      // The right kana keeps its place; the learner's stands left of it, smaller (decision 160).
      return (
        <span key="compare" className="nk-task__compare">
          {typeof compare.yours === 'string' && (
            <span className="nk-task__yours" aria-hidden="true">
              <span className="nk-task__yours-t text-ui-caption">
                {compare.label ?? labels.typed}
              </span>
              <span className="text-jp-solo-sm max-sm:text-jp-test-sm font-jp" lang="ja">
                {compare.yours}
              </span>
              <span className="text-mono-romaji font-mono">{compare.yoursRomaji}</span>
            </span>
          )}
          <span className="nk-task__right">
            {line}
            <span className="nk-task__right-r text-mono-romaji font-mono">{compare.romaji}</span>
          </span>
        </span>
      );
    }
    if (kind === 'recognition') {
      if (promptKana !== undefined) {
        return (
          <span
            data-testid="task-prompt"
            className={cx('nk-task__prompt-kana font-jp', solo)}
            lang="ja"
          >
            {promptKana}
          </span>
        );
      }
      // Find the error has no prompt, and the design keeps the empty line the prompt would stand on.
      return (
        <span
          data-testid="task-prompt"
          className="nk-task__romaji text-mono-hero max-sm:text-mono-hero-sm font-mono"
        >
          {romaji}
        </span>
      );
    }
    return null;
  };

  const sessionLine = (): ComponentChildren => (
    <>
      <span className="nk-task__kind">
        {round === undefined ? labels.learning : labels.round} ·{' '}
      </span>
      <span className="nk-task__n">{round === undefined ? session.n : round.n}</span>
      {` ${labels.of} `}
      <span className="nk-task__n">{round === undefined ? session.total : round.size}</span>
    </>
  );

  const keyHint = (): ComponentChildren => {
    if (held) {
      return isCoarse ? (
        <Button
          variant="text"
          size="sm"
          className="nk-task__next"
          onClick={() => {
            onNext?.();
          }}
        >
          {labels.next}
        </Button>
      ) : (
        <span className="nk-task__hint">
          <Kbd>{labels.enter}</Kbd> {labels.next}
        </span>
      );
    }
    // The question about a meaning and a task by ear ask until they are answered.
    const asks = (meanings || byEar) && (answered ?? null) === null;
    if (kind !== 'recall' && kind !== 'word' && !asks) return null;
    const ask = isCoarse ? (
      <Button
        variant="text"
        size="sm"
        className="nk-task__show"
        onClick={() => {
          onShow?.();
        }}
      >
        {labels.showTouch}
      </Button>
    ) : (
      <span className="nk-task__hint">
        <Kbd>{labels.esc}</Kbd> {labels.show}
      </span>
    );
    if (revealed === undefined || asks) return ask;
    // Every hint is in the markup and a signal picks one, so a key or a reveal renders nothing. A
    // touch screen keeps its button with a rejected key.
    const withAnswer = rejected !== undefined && !isCoarse;
    return (
      <>
        <span className="nk-task__ask" hidden={withAnswer ? askHidden : isRevealed}>
          {ask}
        </span>
        {withAnswer && (
          <span className="nk-task__hint" data-testid="task-show-answer" hidden={answerHidden}>
            <Kbd>{labels.enter}</Kbd> {labels.showAnswer}
          </span>
        )}
        <span className="nk-task__hint" data-testid="task-type" hidden={notRevealed}>
          {labels.type} <span className="mono-inline">{revealed}</span>
        </span>
      </>
    );
  };

  const secondHint = (): ComponentChildren => {
    if (!held || second === undefined) return null;
    return isCoarse ? (
      <Button variant="text" size="sm" className="nk-task__second" onClick={second.onClick}>
        {second.label}
      </Button>
    ) : (
      <span className="nk-task__hint">
        <Kbd>{second.hint}</Kbd> {second.label}
      </span>
    );
  };

  return (
    <section
      ref={root}
      data-testid="kana-task"
      data-kind={kind}
      className={cx(
        'nk-task',
        `nk-task--${kind}`,
        ofWords && 'nk-task--words',
        meanings && 'nk-task--meaning',
        answers && 'nk-task--answers',
        byEar && 'nk-task--ear',
        noticeLines === 2 && 'is-notice-2',
        isCoarse && 'is-coarse',
        isWrong && 'is-wrong',
        held && 'is-held',
      )}
    >
      <div className="nk-task__bar text-mono-small font-mono">
        <span className="nk-task__progress" data-testid="task-session">
          {progress ?? sessionLine()}
        </span>
        <span className="nk-task__end">
          {barEnd}
          {onLeave !== undefined && (
            <Button variant="text" size="sm" className="nk-task__leave" onClick={onLeave}>
              {labels.leave}
            </Button>
          )}
        </span>
      </div>
      {session.total > 0 && (
        // Decorative: the session line says `7 of 30`. One tick per task; the answered ones keep
        // their colour, so the ticks render with the task and a keystroke renders nothing.
        <div className="nk-task__ticks" aria-hidden="true" data-testid="task-ticks">
          <span className="nk-task__ticks-main">
            {/* In the round every task of the session is done. */}
            {ticks(
              round === undefined ? session.n : session.total + 1,
              session.total,
              session.misses,
            )}
          </span>
          {round !== undefined && (
            <span className="nk-task__ticks-round" style={{ flexGrow: round.size }}>
              {ticks(round.n, round.size, round.misses)}
            </span>
          )}
        </div>
      )}
      {/* A new element for each task, so it slides in; an answer keeps it, also when its screens are
          of other kinds (an error in a word). A break stands before a task of the same number. */}
      <div
        key={`${isBreak ? 'break' : 'task'}:${session.n}:${round?.n ?? 0}`}
        className="nk-task__card"
      >
        <div data-task-stage className="nk-task__stage">
          {!isBreak && (
            <span
              className={cx(
                'nk-task__caption text-ui-caption',
                !captioned && 'is-empty',
                quietCaption && 'is-quiet',
              )}
              aria-hidden={captioned ? undefined : 'true'}
            >
              {rowUp ? (
                // Both captions are in the markup: the width picks one through CSS, so a resize
                // never rebuilds the task.
                <>
                  <span className="nk-task__cap-wide">{heading}</span>
                  <span className="nk-task__cap-narrow">
                    {`${labels.newKana} · `}
                    <span className="nk-task__caprow font-jp" aria-hidden="true">
                      {rowKana(row)}
                    </span>
                  </span>
                </>
              ) : captioned ? (
                heading
              ) : (
                '\u00a0'
              )}
            </span>
          )}
          {stage ?? built()}
        </div>
        {(kind === 'recognition' || answers) && (
          <div
            className={cx(
              'nk-task__options',
              options?.count !== undefined && `nk-task__options--${options.count}`,
              options?.large === true && 'is-large',
              options?.find === true && 'nk-task__options--find',
              options?.romaji === true && 'nk-task__options--romaji',
              (meanings || answers) && 'nk-task__options--meaning',
            )}
            role="group"
            aria-label={question ?? labels.options}
          >
            {answers && (
              <span
                className={cx(
                  'nk-task__question text-ui-label',
                  question === undefined && 'is-empty',
                )}
                aria-hidden={question === undefined ? 'true' : undefined}
              >
                {question ?? '\u00a0'}
              </span>
            )}
            {children}
          </div>
        )}
      </div>
      {!isBreak && (
        <div className="nk-task__blur text-ui-label" aria-hidden="true">
          {labels.blur}
        </div>
      )}
      {(Boolean(feedback) || (held && hasPromise)) && (
        <div className={cx('nk-task__feedback', !Boolean(feedback) && 'is-promise')} role="status">
          {feedback}
          {hasPromise && <p className="nk-task__promise text-ui-label">{promise}</p>}
        </div>
      )}
      {!isBreak && <div className="nk-task__notice">{notice}</div>}
      {!isBreak && (
        <div className="nk-task__foot text-ui-caption">
          {foot ?? (
            <>
              {held && hasPromise && !(ofWords && footEnd !== undefined) && (
                // Below 640px the promise stands here, left of `next`; the status above reads it out. In a
                // word session it gives way to `report a problem` (decision 231).
                <span className="nk-task__foot-promise" aria-hidden="true">
                  {promise}
                </span>
              )}
              {!answers && (
                <>
                  {keyHint()}
                  {secondHint()}
                  {footEnd ?? (
                    <span className="nk-task__focus" aria-live="polite">
                      {labels.focus}
                    </span>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
