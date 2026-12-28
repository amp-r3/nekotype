import type { ComponentChildren, JSX } from 'preact';
import type { WordRoundItem } from '@nekotype/model/session';
import { locale, t, tPluralParts } from '@/shared/i18n';
import type { PluralKey, TranslationKey } from '@/shared/i18n';
import { cx } from '@/shared/lib';
import { Button } from '@/shared/ui';
import { Cat } from '@/shared/ui/cat';
import type { KanaTaskProps, TaskLabels } from '@/shared/ui/kana-task';
import { KanaWord } from '@/shared/ui/kana-word';
import { OptionCard } from '@/shared/ui/option-card';
import type { OptionState } from '@/shared/ui/option-card';
import type { SetItem } from '@/entities/prompt';
import type { Choice, Particle, TaskView, WordScreen } from '../model/session';
import { withKana } from '@/shared/ui/with-kana';
import { kanaOfKey, particleLine, particleSentence } from './session-text';

// What the states of a word session give `KanaTask` (P13 plan, D12; design decisions 226–232): a new
// word and a check once read, the question about a meaning, the meaning, the screen of the round.

type WordTask = Extract<TaskView, { kind: 'word' }>;
type MeaningTask = Extract<TaskView, { kind: 'meaning' }>;
type SetScreen = Extract<WordScreen, { kind: 'new' | 'later' | 'meaning' }>;

const meaningOf = (item: SetItem): string => item.meaning[locale.value];

/** The word of the set with its reading, and its meaning or what stands in the place of it. */
function readWord(task: WordTask | MeaningTask, screen: SetScreen): JSX.Element {
  const { tokens, reading, particles } = task;
  if (screen.kind === 'new') return <KanaWord tokens={tokens} done reading={reading} />;
  return (
    <KanaWord
      tokens={tokens}
      done
      reading={reading}
      marks={screen.marks}
      meaning={screen.kind === 'later' ? t('words.later') : meaningOf(screen.word)}
      meaningLang={locale.value}
      meaningDim={screen.kind === 'later'}
      lines={screen.kind === 'later' ? [] : particles.map(particleLine)}
    />
  );
}

/** A word of the set once it is read; `second` is `I already know it`, on the screen `new` (230). */
export function setWordProps(
  task: WordTask,
  screen: SetScreen,
  second: () => void,
): Partial<KanaTaskProps> {
  return {
    stage: readWord(task, screen),
    ...(screen.kind === 'new'
      ? { second: { hint: '1', label: t('words.know'), onClick: second } }
      : {}),
  };
}

/**
 * The question (226, 228), its answer among the four, the pair after a wrong one (229), or the right
 * meaning alone after `I don't know`, as at an introduction (231).
 */
export function meaningProps(
  task: MeaningTask,
  screen: WordScreen | null,
  choice: Choice | null,
): Partial<KanaTaskProps> {
  if (screen?.kind === 'meaning' && screen.chosen === null) {
    return {
      kind: 'word',
      caption: t('session.caption.word'),
      quietCaption: true,
      stage: readWord(task, screen),
    };
  }
  return {
    caption: t('words.caption.ask'),
    quietCaption: true,
    options: { meaning: true },
    stage: (
      <KanaWord
        tokens={task.tokens}
        done
        // Hidden while the word is asked: it is to be recognised in kana.
        {...(choice?.correct === false ? { reading: task.reading } : {})}
      />
    ),
  };
}

/** The four meanings; after a wrong one only the chosen and the right one, each under its name. */
export function MeaningCards({
  task,
  screen,
  answered,
  stateOf,
  labelOf,
  onChoose,
}: {
  readonly task: MeaningTask;
  readonly screen: WordScreen | null;
  readonly answered: boolean;
  readonly stateOf: (index: number) => OptionState;
  readonly labelOf: (index: number, name: string) => { ariaLabel?: string };
  readonly onChoose: (index: number) => void;
}): JSX.Element {
  if (screen?.kind === 'meaning' && screen.chosen !== null) {
    return (
      <>
        <OptionCard key="chosen" meaning state="wrong" disabled caption={t('words.chose')}>
          {meaningOf(screen.chosen)}
        </OptionCard>
        <OptionCard key="right" meaning state="reveal" disabled caption={t('words.right')}>
          {meaningOf(screen.word)}
        </OptionCard>
      </>
    );
  }
  return (
    <>
      {task.options.map((option, index) => (
        <OptionCard
          key={option.key}
          n={index + 1}
          meaning
          state={stateOf(index)}
          {...labelOf(index, meaningOf(option))}
          disabled={answered}
          onClick={() => {
            onChoose(index);
          }}
        >
          {meaningOf(option)}
        </OptionCard>
      ))}
    </>
  );
}

/**
 * The lines under the card of a meaning: the pair for a screen reader (229), the hint that may be
 * shown and, after a wrong meaning, how a particle is read: the card has the pair, not the meaning.
 */
export function meaningLines(
  screen: Extract<WordScreen, { kind: 'meaning' }>,
  particles: readonly Particle[],
): ComponentChildren | null {
  const hint = screen.hint[locale.value];
  if (screen.chosen === null && hint === undefined) return null;
  return (
    <>
      {screen.chosen !== null && (
        <p className="sr-only">
          {t('words.pair', { chosen: meaningOf(screen.chosen), right: meaningOf(screen.word) })}
        </p>
      )}
      {hint !== undefined && <p className="nk-task__fb-line text-ui-body">{withKana(hint)}</p>}
      {screen.chosen !== null &&
        particles.map((particle) => (
          <p key={particle.kana} className="nk-task__fb-line text-ui-body">
            {particleLine(particle)}
          </p>
        ))}
    </>
  );
}

/** The key line of the question and of a new word just read (228, 230). */
export function meaningLabels(task: TaskView, screen: WordScreen | null): Partial<TaskLabels> {
  if (task.kind === 'meaning') return { show: t('session.showTouch') };
  if (screen?.kind === 'new') return { next: t('words.show') };
  return {};
}

/**
 * What a screen reader hears of a word once it is answered; null for the screens whose lines under
 * the card say it: the pair after a wrong meaning, an error in a kana or in a rule.
 */
export function wordSentence(task: TaskView, screen: WordScreen, coarse: boolean): string | null {
  if (task.kind !== 'word' && task.kind !== 'meaning') return null;
  switch (screen.kind) {
    case 'new': {
      const [show, know] = [t('words.show'), t('words.know')];
      return [
        task.reading,
        ...(coarse ? [show, know] : [`${t('key.enter')}: ${show}`, `1: ${know}`]),
      ].join(' · ');
    }
    case 'later':
      return [task.reading, t('words.later')].join(' · ');
    case 'meaning':
      return screen.chosen === null
        ? [task.reading, meaningOf(screen.word), ...task.particles.map(particleSentence)].join(
            ' · ',
          )
        : null;
    case 'kana':
    case 'rule':
    case 'word':
    case 'run':
    case 'recall':
      return null;
  }
}

// ---- The screen before the round (decision 232) -------------------------------------------------

/** What the round holds: the kana, the new words and the words with a wrong meaning. */
function partsOf(items: readonly WordRoundItem[]): Record<WordRoundItem['kind'], number> {
  const parts = { kana: 0, new: 0, missed: 0 };
  for (const { kind } of items) parts[kind] += 1;
  return parts;
}

/** Its title: what comes back. */
export function wordsRoundTitle(items: readonly WordRoundItem[]): string {
  const parts = partsOf(items);
  const title = (): TranslationKey => {
    if (parts.new > 0) {
      if (parts.kana + parts.missed > 0) return 'words.round.mixed';
      return parts.new === 1 ? 'words.round.newWord' : 'words.round.newWords';
    }
    if (parts.missed === 0) return 'session.round.title';
    if (parts.kana > 0) return 'words.round.errors';
    return parts.missed === 1 ? 'words.round.missedWord' : 'words.round.missedWords';
  };
  return t(title());
}

/** What its session line counts: kana, words, or tasks when it has both. */
export function wordsRoundUnit(items: readonly WordRoundItem[]): PluralKey {
  const { kana } = partsOf(items);
  if (kana === 0) return 'words.count';
  return kana === items.length ? 'session.round.kana' : 'words.tasks';
}

/** The width of a list in one line: its characters at `size` and the gaps between its items. */
function widthOf(texts: readonly string[], size: number, gap: number): number {
  return Array.from(texts.join('')).length * size + (texts.length - 1) * gap;
}

// `jp-test-sm` with its tracking, `jp-cell`; the room of the list from 640px and on a phone of 360px.
const LARGE_PX = 32 * 1.04;
const CELL_PX = 22;
const ROOM = 520;
const PHONE_ROOM = 328;

/**
 * The size of the list: the large one while it takes one line, then `jp-cell`, on a phone
 * `jp-cell-sm` from about the fourth line; there the cat gives way to a list of two lines. It is
 * worked out for both widths, so a resize renders nothing.
 */
export function roundListSize(texts: readonly string[]): {
  readonly className: string;
  readonly cat: boolean;
} {
  const wide = widthOf(texts, LARGE_PX, 24) <= ROOM ? 'text-jp-test-sm' : 'text-jp-cell';
  if (widthOf(texts, LARGE_PX, 16) <= PHONE_ROOM) return { className: wide, cat: true };
  const cells = widthOf(texts, CELL_PX, 16);
  const phone =
    cells > PHONE_ROOM * 2.6
      ? 'max-sm:text-jp-cell-sm is-long'
      : 'max-sm:text-jp-cell max-sm:tracking-normal';
  return { className: `${wide} ${phone}`, cat: cells <= PHONE_ROOM };
}

/** The screen before the round: the session line, and one list of what comes back, the kana first. */
export function wordsBreakProps(
  items: readonly WordRoundItem[],
  onStart: () => void,
): Partial<KanaTaskProps> {
  const texts = items.map((item) =>
    item.kind === 'kana' ? kanaOfKey(item.key) : item.word.entry.text,
  );
  const { className, cat } = roundListSize(texts);
  const line = (): TranslationKey => {
    if (items.length === 1) return 'words.round.single';
    return partsOf(items).kana === items.length ? 'read.round.line' : 'words.round.each';
  };
  return {
    progress: roundProgress(t('session.round'), wordsRoundUnit(items), items.length),
    stage: (
      <>
        <Cat mood="neutral" size={72} className={cat ? 'max-sm:size-14' : 'max-sm:hidden'} />
        <h2 className="nk-break__t text-ui-heading">{wordsRoundTitle(items)}</h2>
        <p className={cx('nk-break__list font-jp', className)} lang="ja">
          {texts.map((text, i) => (
            <span key={i}>{text}</span>
          ))}
        </p>
        <p className="nk-break__d text-ui-label">{t(line())}</p>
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
    ),
  };
}

/**
 * The session line of a screen that counts what comes: `round · 3 kana`, in a word session
 * `round · 6 tasks`, before the first sentence `reading · 20 tasks`.
 */
export function roundProgress(name: string, unit: PluralKey, count: number): JSX.Element {
  return (
    <>
      <span className="nk-task__kind">{name} · </span>
      {tPluralParts(unit, count).map((part, i) =>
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
