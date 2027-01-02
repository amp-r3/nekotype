import type { ComponentChildren, JSX } from 'preact';
import type { ReadonlySignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import { useComputed, useSignal, useSignalEffect } from '@preact/signals';
import { locale, pluralForm, t, tPlural } from '@/shared/i18n';
import { shownMeaning } from '@/entities/prompt';
import { soundOn } from '@/entities/settings';
import { cx, setImmersive, useMediaQuery } from '@/shared/lib';
import { Button, Notice } from '@/shared/ui';
import { Cat } from '@/shared/ui/cat';
import { KanaTask } from '@/shared/ui/kana-task';
import { Mnemonic } from '@/shared/ui/mnemonic';
import type { KanaTaskProps, TaskLabels, TaskSession } from '@/shared/ui/kana-task';
import { OptionCard } from '@/shared/ui/option-card';
import type { OptionState } from '@/shared/ui/option-card';
import { displayRomaji, rowLabel } from '@/entities/learn';
import type { Feedback, FeedbackPair, TaskLine } from '../lib/feedback';
import { useSessionInput } from '../lib/use-session-input';
import type { LearnSession, Notice as SessionNotice, TaskView } from '../model/session';
import {
  MeaningCards,
  meaningLabels,
  meaningLines,
  meaningProps,
  roundProgress,
  wordSentence,
  wordsBreakProps,
  wordsRoundTitle,
} from './session-meaning';
import { ReportAction, SessionReport } from './session-report';
import type { ReportRequested } from './session-report';
import { withKana } from '@/shared/ui/with-kana';
import { jp, kanaOfKey, mono, particleSentence, rich } from './session-text';
import { buildStage, introductionStage, listeningStage } from './session-parts';
import { SoundSwitch } from './session-sound';
import { placeProps, testLine, testOpenStage } from './session-test';
import { sentencesUi } from './sentences-loader';
import type { RoundText } from './session-sentences';
import {
  compareProps,
  ruleErrorLines,
  ruleProps,
  ruleSentence,
  runProps,
  wordProps,
} from './session-word';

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
      return t('session.restarted');
    // The revealed answer has its own form (`Notice reveal`).
    case 'revealed':
    case 'none':
      return '';
  }
}

// What a screen reader hears when a new task appears.
function announce(task: TaskView, session: LearnSession, coarse: boolean): string {
  switch (task.kind) {
    case 'introduction':
      return t('session.ask.introduction', { kana: task.kana, romaji: task.romaji });
    case 'recall':
      return t('session.ask.recall', { kana: task.kana });
    case 'recognition':
      return t('session.ask.recognition', { romaji: task.romaji });
    case 'listening':
      return t('session.ask.listening');
    case 'transfer':
      return t('session.ask.transfer', {
        kana: kanaOfKey(task.from),
        count: task.options.length,
      });
    case 'build':
      return t('session.ask.build', { parts: task.parts.join(' ') });
    case 'contrast':
      return t('session.ask.contrast', { romaji: task.romaji, count: task.options.length });
    case 'script':
      return t('session.ask.script', { kana: task.kana });
    case 'mismatch':
      return t('session.ask.mismatch', { word: task.text, count: task.keys.length });
    case 'word':
      return task.use === 'new'
        ? t('words.ask.new', { word: task.text })
        : t('session.ask.recall', { kana: task.text });
    case 'run':
    case 'place':
      return tPlural('session.ask.run', task.tokens.length);
    case 'rule':
      return ruleSentence(task);
    case 'sentence':
      return sentencesUi()?.sentenceView(task, null, coarse).speech ?? '';
    case 'meaning':
      return t('words.ask.meaning', { word: task.text, count: task.options.length });
    case 'break': {
      if (task.of === 'words') return wordsRoundTitle(task.items);
      if (task.of === 'test') {
        return t('test.open.title', { track: t(`learn.track.${session.track}`) });
      }
      if (task.of === 'closing') return t('session.closing.title');
      if (task.of === 'sentences') return sentencesUi()?.introSpeech() ?? '';
      const back = sentencesBack(task);
      return back === null ? t('session.round.title') : `${back.title} · ${back.back}`;
    }
  }
}

// The names of the two cards of hiragana or katakana?, in their order (decision 172).
const SCRIPT_NAMES = ['session.script.hiragana', 'session.script.katakana'] as const;

// A choice with two or three options has its own columns; four is the default (decision 168).
function countOf(count: number): { count?: 2 | 3 } {
  return count === 2 ? { count: 2 } : count === 3 ? { count: 3 } : {};
}

// The kinds of the plan that the card of `KanaTask` draws as a choice.
function taskKind(task: TaskView): KanaTaskProps['kind'] {
  switch (task.kind) {
    case 'rule':
      return 'introduction';
    case 'transfer':
    case 'contrast':
    case 'listening':
    case 'script':
    case 'mismatch':
    case 'meaning':
      return 'recognition';
    // A build is typed like a word: a stage of its own, the caret in it.
    case 'build':
    case 'run':
    case 'place':
    case 'sentence':
      return 'word';
    case 'introduction':
    case 'recall':
    case 'recognition':
    case 'word':
    case 'break':
      return task.kind;
  }
}

// The romaji under a card of find the error; after a wrong pick the odd card's wrong one is struck
// and its own stands beside it (decision 171).
function mismatchSub(
  task: Extract<TaskView, { kind: 'mismatch' }>,
  index: number,
  state: OptionState,
): ComponentChildren {
  const shown = task.romaji[index] ?? '';
  if (index !== task.index || state !== 'reveal') return shown;
  return (
    <>
      <span className="nk-opt__was">{shown}</span> {displayRomaji(task.keys[index] ?? 'hiragana:')}
    </>
  );
}

// A test names its own way to leave (decision 182); Esc says `I don't know this kana` in both
// (decision 206). The line of a reading session says `reading · 12 of 20` (decision 201), of a word
// session `words · 7 of 18`.
function labels(session: LearnSession, test: boolean): TaskLabels {
  const name = session.ofWords ? 'words.name' : session.reading ? 'read.name' : 'session.learning';
  return {
    leave: t(test ? 'test.leave' : 'session.leave'),
    show: t('session.show'),
    showTouch: t('session.showTouch'),
    showAnswer: t('session.showAnswer'),
    type: t('session.type'),
    learning: t(name),
    of: t('session.of'),
    round: t('session.round'),
    newKana: t('session.newKana'),
    which: t('session.caption.which'),
    blur: t('session.blur'),
    focus: t('session.focus'),
    next: t('session.next'),
    typed: t('session.youTyped'),
    esc: t('session.key.esc'),
    enter: t('key.enter'),
    options: t('session.options'),
  };
}

/**
 * What a reveal shows in the notice line of a recall, a build, a word or a run, by token (P16 plan,
 * D9); null for the other kinds. A row of the test shows none.
 */
function mnemonicsOf(task: TaskView): readonly (string | null)[] | null {
  switch (task.kind) {
    case 'recall':
    case 'build':
      return [task.mnemonic];
    case 'word':
    case 'run':
    case 'sentence':
      return task.mnemonics;
    case 'introduction':
    case 'rule':
    case 'recognition':
    case 'contrast':
    case 'transfer':
    case 'listening':
    case 'script':
    case 'mismatch':
    case 'meaning':
    case 'place':
    case 'break':
      return null;
  }
}

/**
 * The mnemonic of one token, in the markup from the start: it shows while a reveal stands on its
 * token and no notice takes the line (decision 210). A signal bound to the DOM, so a reveal and the
 * caret going on render nothing.
 */
function RevealMnemonic({
  text,
  token,
  revealed,
  noticed,
}: {
  readonly text: string;
  readonly token: number;
  readonly revealed: ReadonlySignal<{ readonly token: number } | null>;
  readonly noticed: ReadonlySignal<boolean>;
}): JSX.Element {
  const hidden = useComputed(() => noticed.value || revealed.value?.token !== token);
  return (
    <div hidden={hidden}>
      <Mnemonic text={text} />
    </div>
  );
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
// options show, and the difference of a similar pair. A run's end (decision 173) is a pair
// line that keeps its size below 640px: `done` in `ui-body`; with an error its pair and the
// difference in `ui-label`.
function feedbackLines(feedback: Feedback): JSX.Element | null {
  const { line } = feedback;
  const { mnemonic } = feedback;
  if (
    feedback.pair === null &&
    feedback.difference === null &&
    mnemonic === null &&
    line === undefined
  ) {
    return null;
  }
  const run = line?.kind === 'run';
  const small = run && line.miss !== null;
  return (
    <>
      {line !== undefined && (
        <p
          className={cx(
            run ? 'nk-task__fb-pair' : 'nk-task__fb-line',
            small ? 'text-ui-label' : 'text-ui-body',
          )}
        >
          {taskLine(line)}
        </p>
      )}
      {feedback.pair !== null && (
        <p className="nk-task__fb-pair text-ui-body sr-only">{pairSentence(feedback.pair)}</p>
      )}
      {feedback.difference !== null && (
        <p className={cx('nk-task__fb-line', small ? 'text-ui-label' : 'text-ui-body')}>
          {withKana(t(feedback.difference))}
        </p>
      )}
      {/* In place of a pair's line, which never comes with it (decision 185). */}
      {mnemonic !== null && <Mnemonic text={mnemonic} />}
    </>
  );
}

// A task's own line under the card (decisions 169, 171, 172).
function taskLine(line: TaskLine): ComponentChildren {
  if (line.kind === 'transfer') {
    return rich('session.transfer.line', {
      yours: jp(line.yours.kana, 'yours'),
      yoursRomaji: mono(line.yours.romaji, 'yours'),
      from: jp(line.from.kana),
      fromRomaji: mono(line.from.romaji),
      right: jp(line.right),
    });
  }
  if (line.kind === 'run') {
    const { miss } = line;
    if (miss === null) return t('session.run.done');
    const right = { right: jp(miss.right.kana), rightRomaji: mono(miss.right.romaji) };
    if (miss.yours === null) {
      return rich('session.feedback.revealed', { kana: right.right, romaji: right.rightRomaji });
    }
    return rich('session.run.pair', {
      ...right,
      yours: jp(miss.yours.kana, 'yours'),
      yoursRomaji: mono(miss.yours.romaji, 'yours'),
    });
  }
  if (line.kind === 'mismatch') return withKana(t('session.mismatch.line', line));
  const { kana, twin, script } = line;
  if (twin === null) return withKana(t(`session.script.only.${script}`, { kana }));
  return withKana(t(`session.script.wrong.${script}`, { kana, twin }));
}

// `ぬ, め come back at the end of the session` (of the reading, in a reading session): plural by the
// number of kana (Q5, decision 223).
function promiseLine(kana: readonly string[], reading: boolean): ComponentChildren[] {
  const count = kana.length;
  const form = pluralForm(count);
  return rich(reading ? `read.promise.${form}` : `session.promise.${form}`, {
    kana: kana.flatMap((each, i) => (i === 0 ? [jp(each)] : [', ', jp(each)])),
  });
}

type KanaBreak = Extract<TaskView, { kind: 'break'; keys: unknown }>;

/** What the round's screen says when sentences come back too, the tasks that are no kana; else null. */
function sentencesBack({ of, round, keys }: KanaBreak): RoundText | null {
  const count = of === 'round' && round !== null ? round.size - keys.length : 0;
  return count > 0 ? (sentencesUi()?.roundText(count) ?? null) : null;
}

// The closing word's screen and the round's (decisions 162, 165): the cat, a title, the kana, one
// line and `start`. After the round of a reading session comes its end, not a summary (201). With
// sentences (250) their number stands under the kana, and on a phone the cat gives way to the kana.
function breakStage(
  task: KanaBreak,
  back: RoundText | null,
  reading: boolean,
  onStart: () => void,
): ComponentChildren {
  const round = task.of === 'round';
  return (
    <>
      <Cat
        mood={round ? 'neutral' : 'content'}
        size={72}
        className={back !== null && task.keys.length > 0 ? 'max-sm:hidden' : 'max-sm:size-14'}
      />
      <h2 className="nk-break__t text-ui-heading">
        {back?.title ?? t(round ? 'session.round.title' : 'session.closing.title')}
      </h2>
      {/* A session has met 10 to 30 kana: below 640px they are smaller, so `start` stays in view. */}
      {task.keys.length > 0 && (
        <p
          className={cx(
            'nk-break__k text-jp-test-sm font-jp',
            !round && 'is-seen max-sm:text-jp-cell',
          )}
          lang="ja"
        >
          {task.keys.map(kanaOfKey).join(' ')}
        </p>
      )}
      {back !== null && <p className="nk-break__s text-ui-label">{back.back}</p>}
      <p className="nk-break__d text-ui-label">
        {back?.line ??
          t(round ? (reading ? 'read.round.line' : 'session.round.line') : 'session.closing.line')}
      </p>
      <Button variant="primary" size="lg" hint={t('key.enter')} onClick={onStart}>
        {t('session.start')}
      </Button>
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
  const coarse = useMediaQuery('(pointer: coarse)');
  // A wrong layout or an IME beats the notice of the session.
  const notice = useComputed(() =>
    source.layoutNotice.value
      ? t('session.stage.switchLayout')
      : source.imeNotice.value
        ? t('session.stage.turnImeOff')
        : noticeText(session.notice.value),
  );
  // A notice takes the mnemonic's place (decision 185). A signal bound to the DOM: a wrong layout
  // shows on a keystroke, which renders nothing.
  const noticed = useComputed(() => notice.value !== '');
  // With the switch off no task has `listen again`.
  const silent = useComputed(() => !soundOn.value);
  // The lead and the answer are two signals: the line is text nodes.
  const revealed = useComputed(() => {
    const current = session.notice.value;
    return current.kind === 'revealed' ? current : null;
  });
  const revealLead = useComputed(() =>
    revealed.value !== null ? `${t('session.revealed')} ` : '',
  );
  const revealAnswer = useComputed(() => revealed.value?.answer ?? '');
  // With the mnemonic of its token on screen, `revealed: nu` stays for a screen reader only (D9).
  const revealClass = useComputed(() => {
    const current = revealed.value;
    const view = session.task.value;
    const mnemonics = view === null ? null : mnemonicsOf(view);
    return current !== null && (mnemonics?.[current.token] ?? null) !== null ? 'sr-only' : '';
  });
  const live = useRef<HTMLParagraphElement>(null);
  const reportAsked = useSignal<ReportRequested | null>(null);
  const reportFailed = useSignal(false);

  // The page changes view for the end of the session or the test only, not for each of its phases:
  // the summary, the result, the end of a reading or a word session, or the core going back to idle
  // (Leave, or a test that cannot go on).
  const lastPhase = useRef(session.phase.peek());
  useSignalEffect(() => {
    const phase = session.phase.value;
    const was = lastPhase.current;
    lastPhase.current = phase;
    const ended =
      phase === 'summary' || phase === 'result' || phase === 'read' || phase === 'words';
    if (ended || (phase === 'idle' && was !== 'idle')) onEnd();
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
  const built = session.built.value;
  // The ticks: a tick turns `miss` when its task's answer is recorded with a `wrong` verdict, and
  // the screen renders for that answer (once) or for the next task; never for a keystroke.
  const misses = session.misses.value;
  const roundMisses = session.roundMisses.value;

  useEffect(() => {
    if (live.current !== null && task !== null)
      live.current.textContent = announce(task, session, coarse);
  }, [task, session, coarse]);

  // The last screen of a word: a screen reader hears its reading, its meaning and its
  // particles; in a word session, and of a sentence typed, what it can do next, too.
  useEffect(() => {
    if (live.current !== null && task?.kind === 'word' && word?.kind === 'word') {
      const meaning = word.item === null ? '' : shownMeaning(word.item, locale.peek()).text;
      live.current.textContent = [
        task.reading,
        meaning,
        ...task.particles.map(particleSentence),
      ].join(' · ');
    } else if (live.current !== null && task !== null && word !== null) {
      const said =
        task.kind === 'sentence'
          ? sentencesUi()?.sentenceView(task, word, coarse).speech
          : wordSentence(task, word, coarse);
      if (typeof said === 'string') live.current.textContent = said;
    }
  }, [task, word, coarse]);

  // A report asked for and still loading is dropped when the session goes on, and only then: a mouse
  // that joins a tablet changes `coarse` under an open dialog, which keeps its text.
  useEffect(
    () => () => {
      reportAsked.value = null;
      reportFailed.value = false;
    },
    [task, word, reportAsked, reportFailed],
  );

  if (task === null) return null;
  const test = task.kind === 'place' || (task.kind === 'break' && task.of === 'test');

  const line: TaskSession = {
    kind: session.ofWords ? 'words' : 'learning',
    n: task.n,
    total: session.total,
    misses,
    ...(task.round === null
      ? {}
      : { round: { n: task.round.n, size: task.round.size, misses: roundMisses } }),
  };

  // The state of the card at `index`: the picked one, and the right one after a wrong pick.
  const optionState = (index: number): OptionState => {
    if (choice === null) return 'idle';
    if (index === choice.index) return choice.correct ? 'correct' : 'wrong';
    return index === choice.right && !choice.correct ? 'reveal' : 'idle';
  };

  const byEar = task.kind === 'listening';

  // What a screen reader hears of a card after the answer; `name` is its kana or its word. The two
  // marked ones of a task by ear play their kana.
  const labelProp = (index: number, name: string): { ariaLabel?: string } => {
    switch (optionState(index)) {
      case 'correct':
        return { ariaLabel: t('session.option.correct', { kana: name }) };
      case 'wrong':
        return {
          ariaLabel: t(byEar ? 'session.option.wrongListen' : 'session.option.wrong', {
            kana: name,
          }),
        };
      case 'reveal':
        return {
          ariaLabel: t(byEar ? 'session.option.revealListen' : 'session.option.reveal', {
            kana: name,
          }),
        };
      case 'idle':
        return {};
    }
  };

  // The chunk of the sentences is in before a reading that has one starts.
  const sentences = task.kind === 'sentence' ? sentencesUi() : null;
  const sentence =
    task.kind === 'sentence' ? (sentences?.sentenceView(task, word, coarse) ?? null) : null;
  // The translation of a sentence with its two answers: only they go on (decisions 257, 262).
  const answers = task.kind === 'sentence' && task.step === 'answer';
  // A held answer waits for Enter, Space or a click (decision 160): an error, a wrong choice, a word.
  const held = feedback !== null || choice?.correct === false || word !== null || answers;
  // A run always ends with a line under it: `done` when every kana was right.
  const done = feedback?.line?.kind === 'run' && feedback.line.miss === null;
  // `I don't know` at a question leaves nothing red (decision 231); a line with a marked kana stays
  // red with its translation (248).
  const wrong =
    (feedback !== null && !done && !(task.kind === 'meaning' && choice === null)) ||
    (answers && Object.keys(task.marks).length > 0);
  const right = (task.kind === 'meaning' || byEar) && choice?.correct === true;

  // A click hands over its event, which `advance` would take for `keep`.
  const start = (): void => {
    session.advance();
  };

  const shown = (): Partial<KanaTaskProps> => {
    switch (task.kind) {
      // The plan gives a choice only with three introduced kana to offer; fewer keep their columns.
      // The line under each kana gives the romaji after a wrong choice (decision 211).
      case 'recognition':
        return { romaji: task.romaji, options: { romaji: true, ...countOf(task.options.length) } };
      case 'listening':
        return {
          caption: t('session.caption.listening'),
          stage: listeningStage(task, choice?.correct === false, session.listen),
          // The task that takes its place has the same number.
          step: 'ear',
          options: { romaji: true, ear: true },
        };
      case 'transfer':
        return {
          promptKana: kanaOfKey(task.from),
          caption: t('session.caption.transfer'),
          options: { romaji: true, ...countOf(task.options.length) },
        };
      case 'build':
        return { caption: t('session.caption.build'), stage: buildStage(task, built) };
      case 'contrast':
        return {
          romaji: task.romaji,
          caption: t('session.caption.contrast'),
          options: { large: true, romaji: true, ...countOf(task.options.length) },
        };
      case 'script':
        return {
          promptKana: task.kana,
          caption: t('session.caption.script'),
          options: { count: 2 },
        };
      case 'mismatch':
        return { caption: t('session.caption.mismatch'), options: { find: true } };
      case 'introduction': {
        const listen = {
          hint: t('session.key.space'),
          label: t('session.listenAgain'),
          onClick: session.listen,
          hidden: silent,
        };
        return task.via === null
          ? {
              kana: task.kana,
              romaji: task.romaji,
              // `new kana · the m row`: the caption names the row the introduction shows.
              caption: t('session.caption.newKana', { row: rowLabel(task.row.id) }),
              row: task.row,
              listen,
            }
          : {
              kana: task.kana,
              romaji: task.romaji,
              // A build's keeps `new kana`; a transfer's is a new katakana (decisions 169, 170).
              ...(task.via.kind === 'transfer'
                ? { caption: t('session.caption.transferIntro') }
                : {}),
              stage: introductionStage(task, listen),
            };
      }
      case 'recall': {
        const compare = feedback?.compare ?? null;
        return {
          kana: task.kana,
          ...(compare === null ? {} : { compare: compareProps(compare) }),
        };
      }
      case 'word':
        return wordProps(task, word, feedback, session.second);
      case 'rule':
        return ruleProps(task);
      case 'sentence':
        return sentence?.props ?? {};
      case 'run':
        return runProps(task, word);
      case 'place':
        return placeProps(task, session.track, session.total);
      case 'meaning':
        return meaningProps(task, word, choice);
      case 'break': {
        if (task.of === 'words') return wordsBreakProps(task.items, start);
        if (task.of === 'test') {
          return {
            progress: testLine(session.track, 0, session.total),
            stage: testOpenStage(session.track, task.from, coarse, start),
          };
        }
        if (task.of === 'sentences') {
          const ui = sentencesUi();
          return {
            progress: roundProgress(t('read.name'), 'words.tasks', session.total),
            stage: ui === null ? null : <ui.SentencesIntro onStart={start} />,
          };
        }
        const back = sentencesBack(task);
        // `round · 3 kana`, with sentences `round · 5 tasks`.
        const progress =
          back === null
            ? roundProgress(t('session.round'), 'session.round.kana', task.keys.length)
            : roundProgress(t('session.round'), 'words.tasks', task.round?.size ?? 0);
        return {
          // Before the closing word the line is the session's own.
          ...(task.of === 'round' ? { progress } : {}),
          stage: breakStage(task, back, session.reading, start),
        };
      }
    }
  };

  const lines =
    word?.kind === 'meaning'
      ? meaningLines(word, task.kind === 'word' || task.kind === 'meaning' ? task.particles : [])
      : feedback === null
        ? null
        : word?.kind === 'rule' && task.kind === 'word'
          ? ruleErrorLines(task, word.rules)
          : feedbackLines(feedback);
  const reported =
    word?.kind === 'word' || word?.kind === 'meaning' ? word.item : (sentence?.report ?? null);
  const report =
    reported === null ? null : (
      <ReportAction
        failed={reportFailed}
        onOpen={() => {
          reportAsked.value = { item: reported };
        }}
      />
    );
  const recalled = task.kind === 'sentence' && word?.kind === 'recall';
  const Cards = recalled || answers ? sentences?.SentenceCards : undefined;
  // A kana's introduction keeps two lines for its mnemonic, shown or not, and reveals nothing.
  const intro = task.kind === 'introduction' ? task : null;
  const mnemonic = intro?.mnemonic ?? null;
  // A recall, a build, a word and a run keep two lines too, for the mnemonic a reveal shows (D9).
  const revealMnemonics = mnemonicsOf(task);

  // The line under the kana of a choice (D10): after a wrong one, the romaji of the option picked
  // and of the right one; a no-break space keeps its place otherwise.
  const romajiSub = (index: number, option: Parameters<typeof displayRomaji>[0]): string =>
    choice !== null && !choice.correct && (index === choice.index || index === choice.right)
      ? displayRomaji(option)
      : '\u00a0';

  // After a wrong choice by ear the two marked cards play their kana, to be compared.
  const plays = (index: number): boolean =>
    byEar && ['wrong', 'reveal'].includes(optionState(index));

  const noticeLine = (): JSX.Element => {
    if (intro !== null) {
      return (
        <div className="min-w-0">
          {mnemonic !== null && (
            <div hidden={noticed}>
              <Mnemonic text={mnemonic} />
            </div>
          )}
          <Notice>{notice}</Notice>
        </div>
      );
    }
    const reveal = (
      <div className={revealClass}>
        <Notice lead={revealLead}>{revealAnswer}</Notice>
      </div>
    );
    if (revealMnemonics === null) {
      return (
        <div className="flex items-baseline gap-3">
          <Notice reserve>{notice}</Notice>
          {reveal}
        </div>
      );
    }
    return (
      <div className="min-w-0">
        {revealMnemonics.map(
          (text, token) =>
            text !== null && (
              <RevealMnemonic
                key={token}
                text={text}
                token={token}
                revealed={revealed}
                noticed={noticed}
              />
            ),
        )}
        <div className="flex items-baseline justify-center gap-3">
          <Notice>{notice}</Notice>
          {reveal}
        </div>
      </div>
    );
  };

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
        // The path as it was at the press: a button may have drawn its content anew by now, as the
        // switch of the sound does with its sign, and the target is then in the page no more.
        const path = event.composedPath();
        const within = (selector: string): boolean =>
          path.some((node) => node instanceof Element && node.matches(selector));
        if (within('.nk-task__leave')) return;
        // The buttons of the task act for themselves; the field keeps the focus.
        if (within('button')) {
          inputRef.current?.focus({ preventScroll: true });
          return;
        }
        // A held answer lets its text be selected and copied (D11): a click that ends a selection,
        // or one on the feedback, neither goes on nor moves the focus.
        if (
          (session.phase.value === 'waiting' || answers) &&
          (within('.nk-task__feedback') || document.getSelection()?.isCollapsed === false)
        ) {
          return;
        }
        // A tap gives a phone its keyboard, on a screen that waits too: the test's opening screen
        // comes without a gesture (decision 181).
        inputRef.current?.focus();
        if (session.phase.value === 'waiting') session.advance();
      }}
    >
      <p ref={live} className="sr-only" aria-live="polite" />
      <KanaTask
        kind={taskKind(task)}
        {...shown()}
        session={line}
        // A placement test has no sound.
        {...(test ? {} : { barEnd: <SoundSwitch onToggle={session.toggleSound} /> })}
        labels={{
          ...labels(session, test),
          ...meaningLabels(task, word),
          ...(byEar ? { show: t('session.cantListen'), showTouch: t('session.cantListen') } : {}),
        }}
        answered={wrong ? 'wrong' : right ? 'right' : null}
        held={held}
        {...(lines === null ? {} : { feedback: lines })}
        {...(feedback === null || feedback.promise.length === 0
          ? {}
          : { promise: promiseLine(feedback.promise, session.reading) })}
        {...(report === null ? {} : answers ? { foot: report } : { footEnd: report })}
        noticeLines={intro === null && revealMnemonics === null ? 1 : 2}
        notice={noticeLine()}
        onLeave={onLeave}
        onShow={session.reveal}
        revealed={revealAnswer}
        rejected={session.rejected}
        onNext={() => {
          session.advance(true);
        }}
        onReady={onReady}
      >
        {(task.kind === 'recognition' ||
          task.kind === 'contrast' ||
          task.kind === 'transfer' ||
          byEar) &&
          task.options.map((option, index) => (
            <OptionCard
              key={option}
              n={index + 1}
              kana
              state={optionState(index)}
              {...labelProp(index, kanaOfKey(option))}
              disabled={choice !== null && !plays(index)}
              plays={plays(index)}
              sub={romajiSub(index, option)}
              onClick={() => {
                session.choose(index);
              }}
            >
              {kanaOfKey(option)}
            </OptionCard>
          ))}
        {task.kind === 'meaning' && (
          <MeaningCards
            task={task}
            screen={word}
            answered={choice !== null}
            stateOf={optionState}
            labelOf={labelProp}
            onChoose={session.choose}
          />
        )}
        {Cards !== undefined && (
          <Cards
            step={answers ? 'answer' : 'recall'}
            round={task.round !== null}
            onShow={() => {
              session.advance(true);
            }}
            onChoose={session.choose}
          />
        )}
        {task.kind === 'script' &&
          SCRIPT_NAMES.map((name, index) => (
            <OptionCard
              key={name}
              n={index + 1}
              text
              state={optionState(index)}
              {...labelProp(index, t(name))}
              disabled={choice !== null}
              onClick={() => {
                session.choose(index);
              }}
            >
              {t(name)}
            </OptionCard>
          ))}
        {task.kind === 'mismatch' &&
          task.keys.map((each, index) => (
            <OptionCard
              // A word may hold a kana twice: the position is the card's identity.
              key={index}
              n={index + 1}
              kana
              state={optionState(index)}
              {...labelProp(index, kanaOfKey(each))}
              disabled={choice !== null}
              sub={mismatchSub(task, index, optionState(index))}
              onClick={() => {
                session.choose(index);
              }}
            >
              {kanaOfKey(each)}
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
