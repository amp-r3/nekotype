import type { ComponentChildren, JSX } from 'preact';
import type { ReportItem, SentenceForm } from '@/entities/prompt';
import { locale, t, tPluralParts } from '@/shared/i18n';
import type { TranslationPart } from '@/shared/i18n';
import { cx } from '@/shared/lib';
import type { KanaTaskProps, TaskLabels } from '@/shared/ui/kana-task';
import { WordToken } from '@/shared/ui/kana-word';
import { OptionCard } from '@/shared/ui/option-card';
import { withKana } from '@/shared/ui/with-kana';
import type { ReadLine, ReadSentence, TaskView, TokenMarks, WordScreen } from '../model/session';
import { particleLine, particleSentence } from './session-text';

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

const formLine = ({ form, word, kind }: SentenceForm): string =>
  t('sentence.form', { form, word, kind: t(`sentence.form.${kind}`) });

/** What the session screen shows of a sentence. */
export type SentenceView = {
  readonly props: Partial<KanaTaskProps>;
  readonly labels: Partial<TaskLabels>;
  /** What the live region says. */
  readonly speech: string;
  /** What a report names; null before the translation. */
  readonly report: ReportItem | null;
};

/**
 * A step of a sentence (design decisions 247–249, 257): its line to type, `screen` the recall, or its
 * translation. On a touch screen (`coarse`) no key is read out.
 */
export function sentenceView(
  task: SentenceTask,
  screen: WordScreen | null,
  coarse: boolean,
): SentenceView {
  const { sentence, line } = task;
  const { id, text, translation, forms, note } = sentence;
  const language = locale.value;

  const view = (
    marks: TokenMarks | null,
    under: ComponentChildren,
    speech: readonly string[],
    report: ReportItem | null = null,
  ): SentenceView => ({
    props: {
      caption: t('sentence.caption'),
      quietCaption: true,
      step: task.step,
      options: { answers: task.step === 'answer' },
      stage: (
        <span className="nk-word">
          <KanaLine line={line} text={text} marks={marks} />
          {under}
        </span>
      ),
    },
    labels: { next: t('sentence.show') },
    speech: speech.join(' · '),
    report,
  });
  const action = (key: string, name: string): string => (coarse ? name : `${key}: ${name}`);

  if (screen?.kind === 'recall') {
    return view(
      screen.marks,
      <span className="nk-word__meaning is-dim text-ui-body">{t('sentence.recall')}</span>,
      [
        readingsOf(line).join(' '),
        t('sentence.recall'),
        action(t('key.enter'), t('sentence.show')),
      ],
    );
  }
  if (task.step === 'type') return view(null, null, [t('sentence.ask.type', { text })]);

  // At most three, in this order: the forms, the note, the particles.
  const texts = [
    ...forms.map(formLine),
    ...(note === null ? [] : [`${note.term[language]}: ${note.text[language]}`]),
  ];
  const lines = [...texts.map(withKana), ...line.particles.map(particleLine)];
  return view(
    task.marks,
    <>
      <span className="nk-word__meaning text-ui-body" lang={language}>
        {translation[language]}
      </span>
      {lines.map((each, i) => (
        <span key={i} className="nk-word__line text-ui-body">
          {each}
        </span>
      ))}
    </>,
    [
      translation[language],
      ...texts,
      ...line.particles.map(particleSentence),
      ...ANSWERS.map((key, i) => action(String(i + 1), t(key))),
    ],
    { id: `s:${String(id)}`, text, translation },
  );
}

/** The answers in the order of their keys and of `choose`. */
const ANSWERS = ['sentence.unclear', 'sentence.clear'] as const;

/** The two answers under a translation: a choice as of a meaning, which marks no card (257). */
export function SentenceAnswers({
  onChoose,
}: {
  readonly onChoose: (index: number) => void;
}): JSX.Element {
  return (
    <>
      {ANSWERS.map((key, index) => (
        <OptionCard
          key={key}
          n={index + 1}
          meaning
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
