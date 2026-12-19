import type { JSX } from 'preact';
import { readableFrom } from '@nekotype/model';
import type { LogStats } from '@nekotype/model';
import type { Track } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import type { ForecastState } from '@/entities/learn';
import { shownCount } from '@/entities/prompt';
import { forecastLine, opensText } from './forecast-copy';
import { useWordIndex } from '../../use-word-index';

// The forecast under the path's title (design decision 142): one line, a rough-estimate caption
// for the model's and the habits' basis, and the line's height held while it computes. The line
// ends with the words of its row the learner cannot read yet, once the index is in (decisions 197,
// 213).
export function HomeForecast({
  state,
  track,
  stats,
}: {
  readonly state: ForecastState;
  readonly track: Track;
  readonly stats: LogStats;
}): JSX.Element {
  const index = useWordIndex(track);
  const line = forecastLine(state, track);
  const row =
    state.kind === 'ready' ? state.forecast.row : state.kind === 'beyond' ? state.row : null;
  const unread =
    row === null || index === null
      ? []
      : (index.byRow.get(row) ?? []).filter((word) => readableFrom(stats, word.entry) === null);
  const opens = shownCount(unread.length);
  if (line === null) {
    // No test id: the latency probe waits for the forecast itself, not for its place.
    return <p className="text-ui-label min-h-5" aria-busy="true" data-state="pending" />;
  }
  const rough =
    state.kind === 'ready' &&
    (state.forecast.basis === 'model' || state.forecast.basis === 'habits');
  return (
    <div className="flex flex-col gap-1" data-testid="home-forecast" data-state={state.kind}>
      <p className="text-ui-label text-fur">
        {line}
        {opensText(state, opens)}
      </p>
      {rough && <p className="text-ui-caption text-fur-dim">{t('home.forecast.rough')}</p>}
    </div>
  );
}
