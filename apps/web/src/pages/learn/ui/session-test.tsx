import type { ComponentChildren, JSX } from 'preact';
import type { RowId } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { headOfRow } from '@/entities/learn';
import { Cat } from '@/shared/ui/cat';
import { KanaWord } from '@/shared/ui/kana-word';
import type { KanaTaskProps } from '@/shared/ui/kana-task';
import type { TaskView } from '../model/session';

// What the placement test gives `KanaTask` (P11 plan, D6; design decisions 181–183).

type PlaceTask = Extract<TaskView, { kind: 'place' }>;

/**
 * The session line of a test: `test · hiragana · row 3 of 26`, `test · hiragana` on its opening
 * screen (`n` 0). Never the row's name, which would give the consonant away; below 640px the track
 * drops out, so the line stays one line beside `leave the test` (decision 182).
 */
export function testLine(track: Track, n: number, total: number): JSX.Element {
  return (
    <>
      <span className="nk-task__kind">
        {t('test.name')}
        <span className={n > 0 ? 'max-sm:hidden' : undefined}>
          {` · ${t(`learn.track.${track}`)}`}
        </span>
        {n > 0 ? ' · ' : ''}
      </span>
      {n > 0 && (
        <>
          {`${t('test.row')} `}
          <span className="nk-task__n">{n}</span>
          {` ${t('learn.session.of')} `}
          <span className="nk-task__n">{total}</span>
        </>
      )}
    </>
  );
}

/** A row of the test: its kana in one line, typed as one stream; nothing shown after it. */
export function placeProps(task: PlaceTask, track: Track, total: number): Partial<KanaTaskProps> {
  return {
    caption: t('test.caption'),
    progress: testLine(track, task.n, total),
    stage: <KanaWord tokens={task.tokens} place />,
  };
}

/**
 * The test's opening screen (decision 181), as the round's: the cat, the title, how the test goes,
 * how to skip a kana and not to guess, and `start` (Enter). Its click gives a phone its keyboard.
 */
export function testOpenStage(
  track: Track,
  from: RowId | null,
  coarse: boolean,
  onStart: () => void,
): ComponentChildren {
  // The vowels have no head: a test from them reads as from the start.
  const head = from === null ? '' : headOfRow(from);
  return (
    <>
      <Cat mood="neutral" size={72} className="max-sm:size-14" />
      <h2 className="nk-break__t text-ui-heading">
        {t('test.open.title', { track: t(`learn.track.${track}`) })}
      </h2>
      <div className="nk-break__lines">
        <p className="nk-break__d text-ui-label">
          {head === '' ? t('test.open.order') : t('test.open.orderFrom', { head })}
        </p>
        <p className="nk-break__d text-ui-label">
          {t(coarse ? 'test.open.skipTouch' : 'test.open.skip')}
        </p>
        <p className="nk-break__d text-ui-label">{t('test.open.stop')}</p>
      </div>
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
