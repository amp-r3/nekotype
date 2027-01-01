import { MASTERED_STABILITY_DAYS } from '@nekotype/model';
import type { KanaView } from '@nekotype/model';
import { locale, t, tPlural } from '@/shared/i18n';

/** A run of a value: a kana is drawn in `jp-body`, the rest as text. */
export type DetailsRun = { readonly text: string; readonly kana?: true };

export type DetailsRow = {
  readonly id: 'state' | 'memory' | 'recall' | 'mixups' | 'recognition' | 'listening';
  readonly caption: string;
  readonly value: readonly DetailsRun[];
  /** The memory row only: the stability against the 21 days of mastery, 0 to 1. */
  readonly fill?: number;
};

const SEPARATOR = ' · ';

const percent = (value: number): number => Math.round(value * 100);

function dateOf(timestamp: number): string {
  return new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'short' }).format(
    timestamp,
  );
}

const text = (value: string): readonly DetailsRun[] => [{ text: value }];

function stateRow(view: KanaView, now: number): DetailsRow {
  const parts = [t(`learn.chart.state.${view.state}`)];
  if (view.state === 'learned' || view.state === 'mastered') {
    if (view.dueFrom !== null && view.dueFrom <= now) parts.push(t('details.due'));
    else if (view.nextReviewAt !== null) {
      parts.push(t('details.nextReview', { date: dateOf(view.nextReviewAt) }));
    }
  }
  return { id: 'state', caption: t('details.row.state'), value: text(parts.join(SEPARATOR)) };
}

function memoryRow(view: KanaView): DetailsRow {
  const stability = view.stability ?? 0;
  const parts =
    stability < 1 ? [t('details.holdsLess')] : [tPlural('details.holds', Math.round(stability))];
  if (view.state !== 'mastered') {
    parts.push(t('details.masteredFrom', { days: MASTERED_STABILITY_DAYS }));
  }
  return {
    id: 'memory',
    caption: t('details.row.memory'),
    value: text(parts.join(SEPARATOR)),
    fill: Math.min(1, stability / MASTERED_STABILITY_DAYS),
  };
}

function recallRow(view: KanaView): DetailsRow {
  const caption = t('details.row.recall');
  if (view.recall.length === 0)
    return { id: 'recall', caption, value: text(t('details.noRecall')) };
  const stats = t('details.stats', {
    ms: Math.round(view.medianMs),
    accuracy: percent(view.accuracy),
  });
  const window = tPlural('details.answers', view.recall.length);
  return { id: 'recall', caption, value: text(`${stats} ${window}`) };
}

function mixupsRow(view: KanaView): DetailsRow {
  const caption = t('details.row.mixups');
  if (view.confusions.length === 0)
    return { id: 'mixups', caption, value: text(t('details.none')) };
  const value = view.confusions.flatMap((mixup, at): DetailsRun[] => [
    ...(at > 0 ? [{ text: ', ' }] : []),
    { text: mixup.key.slice(mixup.key.indexOf(':') + 1), kana: true },
    { text: ` ×${mixup.count}` },
  ]);
  return { id: 'mixups', caption, value };
}

/** The share of right answers among all the choices of a kind: of a kana read, or heard. */
function choicesRow(id: 'recognition' | 'listening', total: number, errors: number): DetailsRow {
  const caption = t(`details.row.${id}`);
  if (total === 0) return { id, caption, value: text(t('details.noRecognition')) };
  const ok = total - errors;
  return {
    id,
    caption,
    value: text(t('details.recognition', { accuracy: percent(ok / total), ok, total })),
  };
}

/** The rows of the details of an introduced kana (design decision 147); `now` decides "due". */
export function detailsRows(view: KanaView, now: number): readonly DetailsRow[] {
  return [
    stateRow(view, now),
    memoryRow(view),
    recallRow(view),
    mixupsRow(view),
    choicesRow('recognition', view.recognitions, view.recognitionErrors),
    choicesRow('listening', view.listenings, view.listeningErrors),
  ];
}
