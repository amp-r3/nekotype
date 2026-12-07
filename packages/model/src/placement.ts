import type { LearnKanaKey, Rng, Track } from '@nekotype/shared/types';
import { PLACE_STOP_ROWS } from './constants';
import { trackRows } from './items';
import type { RowId } from './items';
import type { PlanInput, SessionPlan, SessionTask } from './session';

export type PlacementPlanDeps = {
  readonly track: Track;
  readonly rng: Rng;
  /** The row the test starts from: `LearnView.continueFrom` (P11 plan, D6). The first row without. */
  readonly from?: RowId;
};

type PlaceTask = Extract<SessionTask, { kind: 'place' }>;

/**
 * The placement test (P11 plan, D3): the rows of the track in order, each a `place` task of its
 * kana not introduced, shuffled. A row is known when more than half of it was right; the test ends
 * after `PLACE_STOP_ROWS` rows in a row not known, or after the last row.
 */
class PlacementPlan implements SessionPlan {
  private readonly rows: readonly { readonly id: RowId; readonly keys: readonly LearnKanaKey[] }[];
  private readonly rng: Rng;
  /** The index in `rows` of the next row to look at. */
  private cursor: number;
  private given = 0;
  /** The kana of the last row given, until it is recorded. */
  private last: readonly LearnKanaKey[] | null = null;
  /** Rows not known in a row. */
  private unknown = 0;
  private over = false;

  constructor(deps: PlacementPlanDeps) {
    this.rows = trackRows(deps.track);
    this.rng = deps.rng;
    // A `from` the track does not hold starts at the first row.
    this.cursor = Math.max(
      0,
      this.rows.findIndex((row) => row.id === deps.from),
    );
  }

  get count(): number {
    return this.given;
  }

  readonly roundSize = null;
  readonly roundKana = null;
  readonly roundCount = 0;
  readonly seen: readonly LearnKanaKey[] = [];

  next({ state }: PlanInput): PlaceTask | null {
    while (!this.over) {
      const row = this.rows[this.cursor];
      if (row === undefined) {
        this.over = true;
        break;
      }
      this.cursor += 1;
      // A kana is asked whether or not its parts are learned (D3), unlike the planner.
      const keys = row.keys.filter((key) => !state.items.has(key));
      if (keys.length === 0) continue;
      shuffle(keys, this.rng);
      this.last = keys;
      this.given += 1;
      return { kind: 'place', row: row.id, keys };
    }
    return null;
  }

  record(wrong: readonly LearnKanaKey[]): void {
    const keys = this.last;
    if (keys === null) return;
    this.last = null;
    const missed = new Set(wrong.filter((key) => keys.includes(key))).size;
    if ((keys.length - missed) * 2 > keys.length) {
      this.unknown = 0;
      return;
    }
    this.unknown += 1;
    if (this.unknown >= PLACE_STOP_ROWS) this.over = true;
  }
}

/** Fisher–Yates on `rng`. */
function shuffle(list: LearnKanaKey[], rng: Rng): void {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng.next() * (i + 1)));
    const a = list[i];
    const b = list[j];
    if (a === undefined || b === undefined) continue;
    list[i] = b;
    list[j] = a;
  }
}

/** The plan of a placement test (P11 plan, D3), run by the session core and the simulator. */
export function createPlacementPlan(deps: PlacementPlanDeps): SessionPlan {
  return new PlacementPlan(deps);
}
