import type { ComponentChildren, JSX } from 'preact';
import type { RuleKey } from '@nekotype/shared/types';
import { locale, t } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import type { KanaTaskProps } from '@/shared/ui/kana-task';
import { KanaWord } from '@/shared/ui/kana-word';
import { shownMeaning } from '@/entities/prompt';
import type { Feedback } from '../lib/feedback';
import type { TaskView, WordScreen } from '../model/session';
import { setWordProps } from './session-meaning';
import { jp, kanaOfKey, mono, particleLine, rich } from './session-text';

// What a word and a rule introduction give `KanaTask` (design decisions 163–166).

type WordTask = Extract<TaskView, { kind: 'word' }>;
type RuleTask = Extract<TaskView, { kind: 'rule' }>;
type RunTask = Extract<TaskView, { kind: 'run' }>;

/** A rule's mark as the word writes it: っ in hiragana, ッ in katakana, ー. */
function markOf(rule: RuleKey, text: string): string {
  if (rule === 'rule:choon') return 'ー';
  return text.includes('ッ') ? 'ッ' : 'っ';
}

const RULE_LINE: Readonly<Record<RuleKey, TranslationKey>> = {
  'rule:sokuon': 'session.rule.sokuon',
  'rule:choon': 'session.rule.choon',
};

const RULE_ERROR: Readonly<Record<RuleKey, TranslationKey>> = {
  'rule:sokuon': 'session.rule.sokuon.error',
  'rule:choon': 'session.rule.choon.error',
};

/** A rule introduction: the example word, the romaji to type and the rule in one line. */
export function ruleProps(task: RuleTask): Partial<KanaTaskProps> {
  return {
    kana: task.text,
    romaji: task.romaji,
    caption: t(task.again ? 'session.caption.ruleAgain' : 'session.caption.rule'),
    stage: (
      <KanaWord
        tokens={task.tokens}
        marks={task.marks}
        ghost={{ text: task.romaji, marks: task.letters }}
        note={rich(RULE_LINE[task.key], {
          mark: jp(markOf(task.key, task.text), 'mark'),
          key: mono('-', 'mark'),
        })}
      />
    ),
  };
}

/** What a screen reader hears of a rule introduction: the rule and what its example is typed as. */
export function ruleSentence(task: RuleTask): string {
  return t(RULE_ERROR[task.key], {
    mark: markOf(task.key, task.text),
    word: task.text,
    romaji: task.romaji,
  });
}

/** The lines of the rules a word broke: `っ doubles the next consonant: もっと is motto`. */
export function ruleErrorLines(task: WordTask, rules: readonly RuleKey[]): JSX.Element[] {
  return rules.map((rule) => (
    <p key={rule} className="nk-task__fb-line text-ui-body">
      {rich(RULE_ERROR[rule], {
        mark: jp(markOf(rule, task.text)),
        word: jp(task.text),
        romaji: mono(task.reading),
      })}
    </p>
  ));
}

/** What a word is here: practice of its kana, the closing word, a new word of the set or a check. */
function captionOf(task: WordTask): string {
  if (task.closing) return t('session.caption.closing');
  return t(task.use === 'new' ? 'words.caption.new' : 'session.caption.word');
}

/**
 * A word, typed or answered. Its first wrong kana is drawn as a recall's error (`kind: 'recall'`);
 * the meaning comes with the last screen only, never before the answer. `second` is what
 * `I already know it` does. The caption of a check is quiet (decision 227): the word stands still
 * from the typing to the answer.
 */
export function wordProps(
  task: WordTask,
  screen: WordScreen | null,
  feedback: Feedback | null,
  second: () => void,
): Partial<KanaTaskProps> {
  const word = (props: Omit<Parameters<typeof KanaWord>[0], 'tokens'>): ComponentChildren => (
    <KanaWord tokens={task.tokens} {...props} />
  );
  const quiet = task.use === 'check' ? { quietCaption: true } : {};
  const caption = captionOf(task);
  // The screens of an error name the word, the closing one too.
  const name = t(task.use === 'new' ? 'words.caption.new' : 'session.caption.word');
  switch (screen?.kind) {
    case undefined:
      return { caption, ...quiet, stage: word({}) };
    case 'new':
    case 'later':
    case 'meaning':
      return { caption, ...quiet, ...setWordProps(task, screen, second) };
    case 'kana': {
      const compare = feedback?.compare ?? null;
      return {
        kind: 'recall',
        kana: kanaOfKey(screen.key),
        caption: [`${name} · `, jp(task.text)],
        ...(compare === null ? {} : { compare: compareProps(compare) }),
      };
    }
    case 'rule':
      return {
        caption: `${name} · ${t('session.caption.rule')}`,
        ...quiet,
        stage: word({ done: true, marks: screen.marks, reading: task.reading }),
      };
    case 'word': {
      const shown = screen.item === null ? null : shownMeaning(screen.item, locale.value);
      return {
        caption,
        stage: word({
          done: true,
          marks: screen.marks,
          reading: task.reading,
          meaning: shown?.text ?? null,
          ...(shown === null ? {} : { meaningLang: shown.lang }),
          meaningMark: shown?.foreign === true ? t('meaning.mark') : null,
          lines: task.particles.map(particleLine),
        }),
      };
    }
    // The end of a run and the recall of a sentence belong to their own tasks.
    case 'run':
    case 'recall':
      return { caption, stage: word({ done: true, marks: screen.marks, reading: task.reading }) };
  }
}

/** The comparison of a kana typed wrong, as `KanaTask` takes it. */
export function compareProps(
  compare: NonNullable<Feedback['compare']>,
): NonNullable<KanaTaskProps['compare']> {
  return {
    yours: compare.yours?.kana ?? null,
    yoursRomaji: compare.yours?.romaji ?? null,
    romaji: compare.right.romaji,
  };
}

/** A fluency run, typed or finished: its kana in one line, `done` and the pair in the lines under. */
export function runProps(task: RunTask, screen: WordScreen | null): Partial<KanaTaskProps> {
  const marks = screen?.kind === 'run' ? screen.marks : undefined;
  return {
    caption: t('session.caption.run'),
    stage: (
      <KanaWord
        tokens={task.tokens}
        run
        done={marks !== undefined}
        {...(marks === undefined ? {} : { marks })}
      />
    ),
  };
}
