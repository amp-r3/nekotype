import { Fragment } from 'preact';
import type { ComponentChildren, JSX } from 'preact';
import type { ReportItem, Sentence, SentenceForm } from '@/entities/prompt';
import { locale, t, tPluralParts } from '@/shared/i18n';
import type { TranslationPart } from '@/shared/i18n';
import { cx } from '@/shared/lib';
import { Cat } from '@/shared/ui/cat';
import type { KanaTaskProps } from '@/shared/ui/kana-task';
import { WordToken } from '@/shared/ui/kana-word';
import { OptionCard } from '@/shared/ui/option-card';
import { withKana } from '@/shared/ui/with-kana';
import type {
  Particle,
  ReadLine,
  ReadSentence,
  TaskView,
  TokenMarks,
  WordScreen,
} from '../model/session';
import { mono, rich } from './session-text';

// What only the sentences of a reading need (P15 plan, D11, D12), a chunk of its own: the session
// runtime imports it when a reading opens and ahead of time, once `/` offers one.
export { openSentenceKit } from '../model/sentences';

type SentenceTask = Extract<TaskView, { kind: 'sentence' }>;

/** The tokens of a line by word; a group ends with its space, so the numbers stay the engine's. */
function groupsOf(tokens: readonly string[]): readonly (readonly number[])[] {
  const groups: number[][] = [];
  let group: number[] = [];
  tokens.forEach((token, index) => {
    if (group.length === 0) groups.push(group);
    group.push(index);
    if (token === ' ') group = [];
  });
  return groups;
}

/** The reading of each word of a line. */
const readingsOf = ({ tokens, readings }: ReadLine): readonly string[] =>
  groupsOf(tokens).map((group) => group.map((index) => readings[index] ?? '').join(''));

/**
 * The line (design decision 247): its kana by word, each group over its reading, whose place is kept
 * from the start; it breaks between the groups only. `marks` is null while the line is typed.
 */
function KanaLine({
  line,
  text,
  marks,
}: {
  readonly line: ReadLine;
  readonly text: string;
  readonly marks: TokenMarks | null;
}): JSX.Element {
  const done = marks !== null;
  const readings = readingsOf(line);
  return (
    // New elements once typed: the classes the controller wrote do not carry over.
    <span
      key={done ? 'done' : 'open'}
      className={cx(
        'nk-line text-jp-test-sm max-sm:text-jp-cell font-jp max-sm:tracking-normal',
        done && Object.keys(marks).length > 0 && 'is-marked',
      )}
      lang="ja"
      role="group"
      aria-label={text}
    >
      {groupsOf(line.tokens).map((group, i) => (
        <span key={i} className="nk-line__group">
          <span className="nk-word__kana">
            {group.map((index) => {
              const token = line.tokens[index] ?? '';
              return (
                <WordToken
                  key={index}
                  text={token === ' ' ? '' : token}
                  mark={marks?.[index]}
                  typing={!done && index === 0}
                />
              );
            })}
          </span>
          <span
            className="nk-word__reading text-mono-romaji max-sm:text-mono-small font-mono"
            aria-hidden={done ? undefined : 'true'}
          >
            {done ? readings[i] : '\u00a0'}
          </span>
        </span>
      ))}
    </span>
  );
}

/** A note under a translation: the kana, and what it is; `said` is the text as plain words. */
type NoteRow = {
  readonly term: string;
  readonly text: ComponentChildren;
  readonly said: string;
};

const formNote = ({ form, word, kind }: SentenceForm): NoteRow => {
  const said = t('sentence.form', { word, kind: t(`sentence.form.${kind}`) });
  return { term: form, text: withKana(said), said };
};

const particleNote = ({ kana, said, typed }: Particle): NoteRow => {
  const key = typed === null ? 'sentence.particle.here' : 'sentence.particle.typed';
  return {
    term: kana,
    text: rich(key, { said: mono(said), typed: mono(typed ?? '') }),
    said: t(key, { said, typed: typed ?? '' }),
  };
};

/** At most three, in this order: the forms, the note, the particles (261). */
function notesOf({ forms, note }: Sentence, particles: readonly Particle[]): readonly NoteRow[] {
  const language = locale.value;
  return [
    ...forms.map(formNote),
    ...(note === null
      ? []
      : [
          {
            term: note.term[language],
            text: withKana(note.text[language]),
            said: note.text[language],
          },
        ]),
    ...particles.map(particleNote),
  ];
}

/** The recall: the cat asks, so that one tries before looking (259). */
function Ask(): JSX.Element {
  return (
    <span className="nk-line__ask">
      <Cat mood="neutral" size={72} className="max-sm:size-10" />
      <span>
        <span className="nk-line__q text-ui-heading">{t('sentence.recall.title')}</span>{' '}
        <span className="nk-line__d text-ui-body">{t('sentence.recall.text')}</span>
      </span>
    </span>
  );
}

/** The translation, and its notes as a small dictionary in two columns (261). */
function Translation({
  text,
  notes,
}: {
  readonly text: string;
  readonly notes: readonly NoteRow[];
}): JSX.Element {
  return (
    <>
      <span className="nk-line__meaning text-ui-heading" lang={locale.value}>
        {text}
      </span>
      {notes.length > 0 && (
        <span className="nk-line__notes text-ui-body">
          {notes.map((note, i) => (
            <Fragment key={i}>
              <span className="nk-line__term">{withKana(note.term)}</span>
              <span>{note.text}</span>
            </Fragment>
          ))}
        </span>
      )}
    </>
  );
}

type AnswerKey = 'sentence.again' | 'sentence.unclear' | 'sentence.clear';

/**
 * The answers in the order of their keys and of `choose`. A sentence comes back once, so in the round
 * the first is no promise of another time (263).
 */
const answersOf = (round: boolean): readonly AnswerKey[] => [
  round ? 'sentence.unclear' : 'sentence.again',
  'sentence.clear',
];

/** What the session screen shows of a sentence. */
export type SentenceView = {
  readonly props: Partial<KanaTaskProps>;
  /** What the live region says. */
  readonly speech: string;
  /** What a report names; null before the translation. */
  readonly report: ReportItem | null;
};

/**
 * A step of a sentence (design decisions 247, 259, 261, 262): its line to type, `screen` the recall,
 * or its translation. On a touch screen (`coarse`) no key is read out.
 */
export function sentenceView(
  task: SentenceTask,
  screen: WordScreen | null,
  coarse: boolean,
): SentenceView {
  const { sentence, line } = task;
  const { id, text, translation } = sentence;

  const view = (
    marks: TokenMarks | null,
    under: ComponentChildren,
    speech: readonly string[],
    more: { props?: Partial<KanaTaskProps>; full?: boolean; report?: ReportItem } = {},
  ): SentenceView => ({
    props: {
      caption: t('sentence.caption'),
      quietCaption: true,
      step: task.step,
      stage: (
        // With three notes a phone hides the reading, which the recall has just shown (264).
        <span className={cx('nk-word', more.full === true && 'is-full')}>
          <KanaLine line={line} text={text} marks={marks} />
          {under}
        </span>
      ),
      ...more.props,
    },
    speech: speech.join(' · '),
    report: more.report ?? null,
  });
  const action = (key: string, name: string): string => (coarse ? name : `${key}: ${name}`);

  if (screen?.kind === 'recall') {
    return view(
      screen.marks,
      <Ask />,
      [
        readingsOf(line).join(' '),
        t('sentence.recall.title'),
        t('sentence.recall.text'),
        action(t('key.enter'), t('sentence.show')),
      ],
      { props: { options: { answers: true } } },
    );
  }
  if (task.step === 'type') return view(null, null, [t('sentence.ask.type', { text })]);

  const meaning = translation[locale.value];
  const notes = notesOf(sentence, line.particles);
  const question = t('sentence.question');
  return view(
    task.marks,
    <Translation text={meaning} notes={notes} />,
    [
      meaning,
      ...notes.map(({ term, said }) => `${term}: ${said}`),
      question,
      ...answersOf(task.round !== null).map((key, i) =>
        action(String(i + 1), `${t(key)}, ${t(`${key}.then`)}`),
      ),
    ],
    {
      props: { options: { answers: true }, question },
      full: notes.length > 2,
      report: { id: `s:${String(id)}`, text, translation },
    },
  );
}

/**
 * The cards under a sentence (257, 259, 262): at the recall the one that shows the translation, then
 * the two answers in its place, each with what follows. A choice marks no card: neither is right.
 */
export function SentenceCards({
  step,
  round,
  onShow,
  onChoose,
}: {
  readonly step: 'recall' | 'answer';
  readonly round: boolean;
  readonly onShow: () => void;
  readonly onChoose: (index: number) => void;
}): JSX.Element {
  if (step === 'recall') {
    return (
      <OptionCard key="show" n={t('key.enter')} meaning onClick={onShow}>
        {t('sentence.show')}
      </OptionCard>
    );
  }
  return (
    <>
      {answersOf(round).map((key, index) => (
        <OptionCard
          key={key}
          n={index + 1}
          meaning
          detail={t(`${key}.then`)}
          onClick={() => {
            onChoose(index);
          }}
        >
          {t(key)}
        </OptionCard>
      ))}
    </>
  );
}

/** What the screen before the round says when `count` sentences come back (250). */
export type RoundText = { readonly title: string; readonly back: string; readonly line: string };

export const roundText = (count: number): RoundText => ({
  title: t('sentence.round.title'),
  back: t('sentence.round.back', { count }),
  line: t('sentence.round.line'),
});

/** Their number at the end, `5 sentences`. */
export const sentenceCount = (count: number): readonly TranslationPart[] =>
  tPluralParts('sentence.count', count);

/**
 * The sentences read, in their order, each with its translation (251). They are no buttons, so one
 * whose last answer was `not yet` says so beside its bar: a tooltip would not open from the keyboard.
 */
export function SentenceList({
  sentences,
}: {
  readonly sentences: readonly ReadSentence[];
}): JSX.Element {
  const language = locale.value;
  return (
    <ul className="nk-read__list" aria-label={t('sentence.list')} data-testid="reading-sentences">
      {sentences.map(({ sentence: { id, text, translation }, unclear }) => (
        <li key={id} className={cx(unclear && 'nk-read__key')}>
          <span lang="ja" className="font-jp text-jp-body text-fur">
            {text}
          </span>{' '}
          <span className="text-ui-body text-fur-dim">
            <span lang={language}>{translation[language]}</span>
            {unclear && (
              <>
                {' '}
                <span className="text-ui-caption ml-3 whitespace-nowrap">
                  {t('sentence.missed')}
                </span>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
