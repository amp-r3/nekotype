import './kana-table.css';
import type { LearnView, RowId } from '@nekotype/model';
import type { JSX } from 'preact';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import { KanaChart } from '@/shared/ui/kana-chart';
import { cellInfos, keyOf } from '@/entities/learn';
import { openKanaDetails } from '@/features/kana-details';
import { chartBlockLabels, chartLegend, chartModel } from '../lib/chart';

export type KanaTableProps = {
  readonly view: LearnView;
  readonly track: Track;
  readonly now: number;
  /** The test's result: the row learning starts from (decision 184). */
  readonly startRow?: RowId | null;
};

/**
 * The kana table of a track with the learner's states, on "Progress" and on the test's result. Its
 * strings are the `progress` part of the dictionary. An introduced kana opens its details.
 */
export function KanaTable({ view, track, now, startRow = null }: KanaTableProps): JSX.Element {
  return (
    <div className="w-full">
      <KanaChart
        rows={chartModel(track, cellInfos(track, view, now))}
        ariaLabel={t('stats.chart.label')}
        blockLabels={chartBlockLabels()}
        legend={chartLegend(track)}
        // The chart names its rows without the track: `hiragana:k` is `k`.
        startRow={startRow === null ? null : startRow.slice(startRow.indexOf(':') + 1)}
        onOpen={(kana) => {
          openKanaDetails(keyOf(track, kana));
        }}
      />
    </div>
  );
}
