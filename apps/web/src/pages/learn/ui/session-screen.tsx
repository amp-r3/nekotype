import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { pluralForm, t, tPluralParts } from '@/shared/i18n';
import { cx, setImmersive } from '@/shared/lib';
import { Button, Notice } from '@/shared/ui';
import { Cat } from '@/shared/ui/cat';
import { KanaTask } from '@/shared/ui/kana-task';
import type { KanaTaskProps, TaskLabels, TaskSession } from '@/shared/ui/kana-task';
import { OptionCard } from '@/shared/ui/option-card';
import type { OptionState } from '@/shared/ui/option-card';
import type { LearnKanaKey } from '@nekotype/shared/types';
import type { Feedback, FeedbackPair } from '../lib/feedback';
import { rowLabel } from '../lib/home-copy';
import { useSessionInput } from '../lib/use-session-input';
import type { LearnSession, Notice as SessionNotice, TaskView } from '../model/session';
import { ReportAction, SessionReport } from './session-report';
import type { ReportRequested } from './session-report';
import { jp, kanaOfKey, mono, rich, withKana } from './session-text';
import { compareProps, ruleErrorLines, ruleProps, ruleSentence, wordProps } from './session-word';

export type SessionScreenProps = {
  readonly session: LearnSession;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly onLeave: () => void;
  /** The last task is answered: the summary is ready. */
  readonly onEnd: () => void;
};

function noticeText(notice: SessionNotice): string {
  switch (notice.kind) {
    case 'restarted':
      return t('learn.session.restarted');
    // The revealed answer has its own form (`Notice reveal`).
    case 'revealed':
    case 'none':
      return '';
  }
}

// What a screen reader hears when a new task appears.
function announce(task: TaskView): string {
  switch (task.kind) {
    case 'introduction':
      return t('learn.session.ask.introduction', { kana: task.kana, romaji: task.romaji });
    case 'recall':
      return t('learn.session.ask.recall', { kana: task.kana });
    case 'recognition':
      return t('learn.session.ask.recognition', { romaji: task.romaji });
    case 'word':
      return t('learn.session.ask.recall', { kana: task.text });
    case 'rule':
      return ruleSentence(task);
    case 'break':
      return t(task.of === 'round' ? 'session.round.title' : 'session.closing.title');
  }
}

function labels(): TaskLabels {
  return {
    learning: t('learn.session.learning'),
    of: t('learn.session.of'),
    round: t('session.round'),
    newKana: t('learn.session.newKana'),
    which: t('session.caption.which'),
    show: t('learn.session.show'),
    blur: t('learn.session.blur'),
    focus: t('learn.session.focus'),
    leave: t('learn.session.leave'),
    next: t('learn.session.next'),
    typed: t('session.youTyped'),
    esc: t('key.esc'),
    enter: t('key.enter'),
    options: t('learn.session.options'),
  };
}

// The learner's answer next to the right one, as one sentence for a screen reader (D23).
function pairSentence(pair: FeedbackPair): ComponentChildren[] {
  const right = { kana: jp(pair.right.kana), romaji: mono(pair.right.romaji) };
  switch (pair.kind) {
    case 'typed':
      return rich('session.feedback.typed', {
        ...right,
        yours: jp(pair.yours.kana, 'yours'),
        yoursRomaji: mono(pair.yours.romaji, 'yours'),
      });
    case 'chosen':
      return rich('session.feedback.chosen', {
        ...right,
        yours: jp(pair.yours.kana, 'yours'),
        yoursRomaji: mono(pair.yours.romaji, 'yours'),
      });
    case 'revealed':
      return rich('session.feedback.revealed', right);
  }
}

// The lines under the card (decision 160): the pair as a sentence, which the stage or the marked
// options show, and the difference of a similar pair.
function feedbackLines(feedback: Feedback): JSX.Element | null {
  if (feedback.pair === null && feedback.difference === null) return null;
  return (
    <>
      {feedback.pair !== null && (
        <p className="nk-task__fb-pair text-ui-body sr-only">{pairSentence(feedback.pair)}</p>
      )}
      {feedback.difference !== null && (
        <p className="nk-task__fb-line text-ui-body">{withKana(t(feedback.difference))}</p>
      )}
    </>
  );
}

// `ぬ, め come back at the end of the session`: plural by the number of kana (Q5).
function promiseLine(kana: readonly string[]): ComponentChildren[] {
  const count = kana.length;
  return rich(`session.promise.${pluralForm(count)}`, {
    kana: kana.flatMap((each, i) => (i === 0 ? [jp(each)] : [', ', jp(each)])),
  });
}

// The closing word's screen and the round's (decisions 162, 165): the cat, a title, the kana, one
// line and `start`.
function breakStage(
  task: Extract<TaskView, { kind: 'break' }>,
  onStart: () => void,
): ComponentChildren {
  const round = task.of === 'round';
  return (
    <>
      <Cat mood={round ? 'neutral' : 'content'} size={72} className="max-sm:size-14" />
      <h2 className="nk-break__t text-ui-heading">
        {t(round ? 'session.round.title' : 'session.closing.title')}
      </h2>
      {/* A session has met 10 to 30 kana: below 640px they are smaller, so `start` stays in view. */}
      <p
        className={cx(
          'nk-break__k text-jp-test-sm font-jp',
          !round && 'is-seen max-sm:text-jp-cell',
        )}
        lang="ja"
      >
        {task.keys.map(kanaOfKey).join(' ')}
      </p>
      <p className="nk-break__d text-ui-label">
        {t(round ? 'session.round.line' : 'session.closing.line')}
      </p>
      <Button
        variant="primary"
        size="lg"
        hint={t('key.enter')}
        hintClassName="max-sm:hidden"
        onClick={onStart}
      >
        {t('session.start')}
      </Button>
    </>
  );
}

// The session line on the round's screen: `round · 3 kana`.
function roundProgress(count: number): JSX.Element {
  return (
    <>
      <span className="nk-task__kind">{t('session.round')} · </span>
      {tPluralParts('session.round.kana', count).map((part, i) =>
        part.param ? (
          <span key={i} className="nk-task__n">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

/**
 * One learning session on screen. It renders once per task and once per answer it shows; a
 * keystroke goes through the controller of the task and the notice is a text node bound to a
 * signal, so neither renders the screen (docs/spec/frontend.md, "Hot path").
 */
export function SessionScreen({
  session,
  inputRef,
  onLeave,
  onEnd,
}: SessionScreenProps): JSX.Element | null {
  const { source, onReady } = useSessionInput(session, inputRef);
  // A wrong layout or an IME beats the notice of the session.
  const notice = useComputed(() =>
    source.layoutNotice.value
      ? t('stage.switchLayout')
      : source.imeNotice.value
        ? t('stage.turnImeOff')
        : noticeText(session.notice.value),
  );
  // The lead and the answer are two signals: the line is text nodes.
  const revealed = useComputed(() => {
    const current = session.notice.value;
    return current.kind === 'revealed' ? current : null;
  });
  const revealLead = useComputed(() =>
    revealed.value !== null ? `${t('learn.session.revealed')} ` : '',
  );
  const revealAnswer = useComputed(() => revealed.value?.answer ?? '');
  const live = useRef<HTMLParagraphElement>(null);
  const reportAsked = useSignal<ReportRequested | null>(null);
  const reportFailed = useSignal(false);

  // The page changes view for the end of the session only, not for each of its phases.
  useSignalEffect(() => {
    if (session.phase.value === 'summary') onEnd();
  });

  useEffect(() => {
    setImmersive(true);
    return () => {
      setImmersive(false);
    };
  }, []);

  const task = session.task.value;
  const choice = session.choice.value;
  const feedback = session.feedback.value;
  // The screen of an answered word (decisions 163, 164).
  const word = session.word.value;
  // The ticks: a tick turns `miss` when its task's answer is recorded with a `wrong` verdict, and
  // the screen renders for that answer (once) or for the next task; never for a keystroke.
  const misses = session.misses.value;
  const roundMisses = session.roundMisses.value;

  useEffect(() => {
    if (live.current !== null && task !== null) live.current.textContent = announce(task);
  }, [task]);

  // The last screen of a word: a screen reader hears its reading and its meaning. A report asked for
  // before it and still loading is dropped when the session goes on.
  useEffect(() => {
    if (live.current !== null && task?.kind === 'word' && word?.kind === 'word') {
      live.current.textContent = [task.reading, word.item?.meaning ?? ''].join(' · ');
    }
    return () => {
      reportAsked.value = null;
      reportFailed.value = false;
    };
  }, [task, word, reportAsked, reportFailed]);

  if (task === null) return null;

  const line: TaskSession = {
    kind: 'learning',
    n: task.n,
    total: session.total,
    misses,
    ...(task.round === null
      ? {}
      : { round: { n: task.round.n, size: task.round.size, misses: roundMisses } }),
  };

  const optionState = (key: LearnKanaKey): OptionState => {
    if (choice === null || task.kind !== 'recognition') return 'idle';
    if (key === choice.chosen) return choice.correct ? 'correct' : 'wrong';
    return key === task.key && !choice.correct ? 'reveal' : 'idle';
  };

  const labelProp = (key: LearnKanaKey): { ariaLabel?: string } => {
    const state = optionState(key);
    const kana = kanaOfKey(key);
    switch (state) {
      case 'correct':
        return { ariaLabel: t('learn.option.correct', { kana }) };
      case 'wrong':
        return { ariaLabel: t('learn.option.wrong', { kana }) };
      case 'reveal':
        return { ariaLabel: t('learn.option.reveal', { kana }) };
      case 'idle':
        return {};
    }
  };

  // A held answer waits for Enter, Space or a click (decision 160): an error, a wrong choice, a word.
  const held = feedback !== null || choice?.correct === false || word !== null;
  const wrong = feedback !== null;

  const shown = (): Partial<KanaTaskProps> => {
    switch (task.kind) {
      case 'recognition':
        return { romaji: task.romaji };
      case 'introduction':
        return {
          kana: task.kana,
          romaji: task.romaji,
          // `new kana · the m row`: the caption names the row the introduction shows.
          caption: t('session.caption.newKana', { row: rowLabel(task.row.id) }),
          row: task.row,
        };
      case 'recall': {
        const compare = feedback?.compare ?? null;
        return {
          kana: task.kana,
          ...(compare === null ? {} : { compare: compareProps(compare) }),
        };
      }
      case 'word':
        return wordProps(task, word, feedback);
      case 'rule':
        return ruleProps(task);
      case 'break':
        return {
          // `round · 3 kana`; before the closing word the line is the session's own.
          ...(task.of === 'round' ? { progress: roundProgress(task.keys.length) } : {}),
          stage: breakStage(task, session.advance),
        };
    }
  };

  const lines =
    feedback === null
      ? null
      : word?.kind === 'rule' && task.kind === 'word'
        ? ruleErrorLines(task, word.rules)
        : feedbackLines(feedback);
  const reported = word?.kind === 'word' ? word.item : null;

  const screen = (
    <div
      className="flex flex-1 flex-col"
      onMouseDown={(event) => {
        // The buttons of the task must not take the focus from the field: a phone keeps its keyboard.
        const target = event.target;
        if (
          target instanceof Element &&
          target.closest('button') !== null &&
          target.closest('.nk-task__leave') === null
        ) {
          event.preventDefault();
        }
      }}
      onClick={(event) => {
        // The buttons of the task act for themselves; the field keeps the focus.
        const target = event.target;
        if (target instanceof Element && target.closest('.nk-task__leave') !== null) return;
        if (target instanceof Element && target.closest('button') !== null) {
          inputRef.current?.focus({ preventScroll: true });
          return;
        }
        if (session.phase.value === 'waiting') session.advance();
        else inputRef.current?.focus();
      }}
    >
      <p ref={live} className="sr-only" aria-live="polite" />
      <KanaTask
        kind={task.kind === 'rule' ? 'introduction' : task.kind}
        {...shown()}
        session={line}
        labels={labels()}
        answered={wrong ? 'wrong' : null}
        held={held}
        {...(feedback === null
          ? {}
          : {
              feedback: lines,
              ...(feedback.promise.length > 0 ? { promise: promiseLine(feedback.promise) } : {}),
            })}
        {...(reported === null
          ? {}
          : {
              footEnd: (
                <ReportAction
                  failed={reportFailed}
                  onOpen={() => {
                    reportAsked.value = { item: reported };
                  }}
                />
              ),
            })}
        notice={
          <div className="flex items-baseline gap-3">
            <Notice reserve>{notice}</Notice>
            <Notice lead={revealLead}>{revealAnswer}</Notice>
          </div>
        }
        onLeave={onLeave}
        onShow={session.reveal}
        onNext={session.advance}
        onReady={onReady}
      >
        {task.kind === 'recognition' &&
          task.options.map((option, index) => (
            <OptionCard
              key={option}
              n={index + 1}
              kana
              state={optionState(option)}
              {...labelProp(option)}
              disabled={choice !== null}
              onClick={() => {
                session.choose(index);
              }}
            >
              {kanaOfKey(option)}
            </OptionCard>
          ))}
      </KanaTask>
    </div>
  );
  return (
    <>
      {screen}
      <SessionReport asked={reportAsked} failed={reportFailed} inputRef={inputRef} />
    </>
  );
}
