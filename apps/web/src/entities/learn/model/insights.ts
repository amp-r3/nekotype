import type * as ModelModule from '@nekotype/model';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import type { Db } from '@/shared/lib';
import { localDay } from '../lib/day';
import { createForecastHistory } from './forecasts';
import type { ForecastRecord, ForecastState, ShownForecast, StrongerState } from './insights-types';

// The computation of the insights (P8 plan, D8): lazy, reached by a dynamic import that the store
// starts with the model chunk. It runs only in the callbacks of the injected `Scheduler`, never in
// a render or a key handler.

type Model = typeof ModelModule;
type LearnView = ModelModule.LearnView;
type ModelState = ModelModule.ModelState;
type RowId = ModelModule.RowId;

/**
 * The seed of the forecast's plays (D8): the same state gives the same numbers until the moment the
 * plays begin moves (P16 plan, D13), an hour after the last task and then once a day at most.
 */
export const FORECAST_SEED = 1;
/** The seed of the outline's play. */
export const OUTLINE_SEED = 2;

export type StepOneInput = {
  readonly view: LearnView;
  readonly state: ModelState;
  /** The state just before the last `start`; null without one. */
  readonly startSnapshot: ReturnType<ModelModule.Fold['snapshot']> | null;
  readonly now: number;
  readonly track: Track;
};

/** The outline (D7): what a session started at `now` would hold. */
export function computeOutline(
  model: Model,
  input: { readonly state: ModelState; readonly now: number; readonly track: Track },
): ModelModule.Outline {
  return model.outlineSession(input.state, {
    now: input.now,
    track: input.track,
    rng: model.seededRng(OUTLINE_SEED),
  });
}

/** Step 1: what got stronger (D3) and the outline (D7). */
export function computeStepOne(
  model: Model,
  input: StepOneInput,
): { readonly outline: ModelModule.Outline; readonly stronger: StrongerState } {
  const { startSnapshot } = input;
  const outline = computeOutline(model, input);
  if (startSnapshot === null || startSnapshot.stats === null) {
    return { outline, stronger: { kind: 'first' } };
  }
  const before = model.describe(startSnapshot.state, startSnapshot.stats);
  return {
    outline,
    stronger: { kind: 'ready', kana: model.strongerSince(before, input.view) },
  };
}

export type StepTwoInput = {
  readonly view: () => LearnView | null;
  readonly state: () => ModelState | null;
  readonly now: number;
  readonly track: Track;
};

export type StepTwoResult = {
  readonly forecast: ForecastState;
  /** The record to keep once the forecast is published; null for `beyond` and `complete`. */
  readonly record: ForecastRecord | null;
};

export type InsightsEngine = {
  /**
   * Step 2: settles the history, then forecasts the track's next row. Null when `current()` turned
   * false at an await: the request is stale and nothing is published.
   */
  forecast: (input: StepTwoInput, current: () => boolean) => Promise<StepTwoResult | null>;
  /** Keeps a shown forecast (D10). */
  record: (record: ForecastRecord) => Promise<void>;
  /** The store `forecasts` was cleared underneath. */
  drop: () => void;
};

export function createInsightsEngine(deps: {
  readonly model: Model;
  readonly db: () => Promise<Db>;
}): InsightsEngine {
  const { model } = deps;
  const history = createForecastHistory(deps.db);
  const rowKeys = new Map<RowId, readonly LearnKanaKey[]>();
  for (const track of ['hiragana', 'katakana'] as const) {
    for (const row of model.trackRows(track)) rowKeys.set(row.id, row.keys);
  }

  /**
   * The sessions the record's row took: `introducedIn` of its last kana minus `started`; null while
   * one is locked. 0, so the record is dropped, once a placement test taken after the forecast (one
   * of a higher number than its `tested`) placed a kana of the row, whatever the sessions between
   * and though a kana is still locked (P11 plan, D2): the sessions did not learn that row. Counts,
   * not times: the test may come from a device of another clock.
   */
  const actualOf = (view: LearnView, record: ForecastRecord): number | null => {
    let last = 0;
    let locked = false;
    for (const key of rowKeys.get(record.row) ?? []) {
      const kana = view.kana.get(key);
      const placedIn = kana?.placedIn ?? null;
      if (placedIn !== null && placedIn > record.tested) return 0;
      const introducedIn = kana?.introducedIn ?? null;
      if (introducedIn === null) locked = true;
      else last = Math.max(last, introducedIn);
    }
    return locked ? null : last - record.started;
  };

  return {
    async forecast(input, current) {
      await history.load();
      if (!current()) return null;
      const settleView = input.view();
      if (settleView === null) return null;
      await history.settle((record) => actualOf(settleView, record));
      if (!current()) return null;
      const view = input.view();
      const state = input.state();
      if (view === null || state === null) return null;

      const row = model.nextRow(state, input.track);
      if (row === null) return { forecast: { kind: 'complete' }, record: null };

      const habits = model.habitsOf(state);
      const settled = history.settled();
      const forecast = model.forecastRow(state, row, {
        now: input.now,
        track: input.track,
        rng: model.seededRng(FORECAST_SEED),
        habits,
        history: settled.flatMap((r) =>
          r.actual === null ? [] : [{ forecast: r.raw, actual: r.actual }],
        ),
      });
      // By the median a screen would show, so after the correction.
      if (forecast.median > model.FORECAST_MAX_SESSIONS) {
        return { forecast: { kind: 'beyond', row }, record: null };
      }
      const shown: ShownForecast = {
        row,
        low: forecast.low,
        median: forecast.median,
        // Over the limit it says only "not within 60 sessions": the range ends at 60 (spec, Forecast).
        high: Math.min(forecast.high, model.FORECAST_MAX_SESSIONS),
        raw: forecast.raw,
        basis:
          habits.shares === null
            ? 'model'
            : settled.length < model.FORECAST_HISTORY_MIN
              ? 'habits'
              : 'corrected',
      };
      return {
        forecast: { kind: 'ready', forecast: shown },
        record: {
          row,
          day: localDay(input.now),
          at: input.now,
          raw: forecast.raw,
          started: view.stats.started,
          tested: view.stats.tested[input.track],
          actual: null,
        },
      };
    },

    record: (record) => history.add(record),
    drop: () => {
      history.drop();
    },
  };
}
