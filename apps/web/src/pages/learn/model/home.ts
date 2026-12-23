import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { LearnView, Reason } from '@nekotype/model';
import type { Clock, Scheduler, TimeoutHandle, Track } from '@nekotype/shared/types';
import { localDay, streakOfDays } from '@/entities/learn';

// The page model of the learning home (P8 plan, D2, D5, D6): what Continue does first, whether it
// may start, and what the screen derives from the learn view. The home owns it only while it is
// mounted, so nothing runs during a session: the effect, the timer and the listener end with it.

/** The home plans its reason again this often while it is mounted (P8 plan, D2): a review that has
 *  come due turns "nothing to review" into `review`. Here, not in `lib/constants.ts`, which only the
 *  session reads, so the session's constants stay out of the first load (P9 plan, D29). */
export const REPLAN_MS = 60_000;

export type HomeDeps = {
  readonly track: ReadonlySignal<Track>;
  readonly view: ReadonlySignal<LearnView | null>;
  /** The store is loaded and no sign-in is being settled. */
  readonly ready: ReadonlySignal<boolean>;
  /** `reasonOf` on the live state; null until the store is ready. */
  readonly reasonAt: (now: number, track: Track) => Reason | null;
  readonly requestInsights: (track: Track) => void;
  /** Plays the outline of the track again; it runs in a scheduler callback (P16 plan, D14). */
  readonly refreshOutline: (track: Track) => void;
  /** Computes the words of the set again: a check comes due with time alone (P13 plan, D14). */
  readonly refreshWords: () => void;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly visibility: {
    /** Calls the listener when the tab becomes visible; returns the way to stop. */
    readonly onVisible: (listener: () => void) => () => void;
  };
};

export type HomeModel = {
  /** Null until the store is ready. The same object while the reason does not change. */
  readonly reason: ReadonlySignal<Reason | null>;
  /** Ready and something to do: neither a click nor Enter starts a session otherwise. */
  readonly canStart: ReadonlySignal<boolean>;
  /** The current streak; null before the first answer (any track). */
  readonly streak: ReadonlySignal<number | null>;
  /** The first visit: no answer yet. */
  readonly first: ReadonlySignal<boolean>;
  /** The first visit of the selected track: the home asks before it starts (P11 plan, D7). */
  readonly asks: ReadonlySignal<boolean>;
  /** The katakana suggestion of D5. */
  readonly suggestKatakana: ReadonlySignal<boolean>;
  readonly dispose: () => void;
};

function sameReason(a: Reason | null, b: Reason | null): boolean {
  if (a === null || b === null) return a === b;
  switch (a.kind) {
    case 'review':
      return b.kind === 'review' && a.due === b.due;
    case 'weak':
      return (
        b.kind === 'weak' &&
        a.keys.length === b.keys.length &&
        a.keys.every((key, at) => key === b.keys[at])
      );
    case 'learning':
      return b.kind === 'learning' && a.learning === b.learning;
    case 'new':
      return b.kind === 'new' && a.key === b.key && a.row === b.row;
    case 'none':
      return b.kind === 'none' && a.nextAt === b.nextAt;
  }
}

export function createHomeModel(deps: HomeDeps): HomeModel {
  const reason = signal<Reason | null>(null);
  const plan = (view: LearnView | null): void => {
    if (!deps.ready.peek() || view === null) {
      if (reason.peek() !== null) reason.value = null;
      return;
    }
    const next = deps.reasonAt(deps.clock.now(), deps.track.peek());
    // A tick that changes nothing sets nothing, so it renders nothing.
    if (!sameReason(reason.peek(), next)) reason.value = next;
  };

  // The view, the track and readiness: plan again and ask for the insights (they run in scheduler
  // callbacks, never here).
  const stopEffect = effect(() => {
    const ready = deps.ready.value;
    const track = deps.track.value;
    // Every publish of the learn view plans again, so a session that has just ended is read.
    plan(deps.view.value);
    if (ready) deps.requestInsights(track);
  });

  // A re-plan of the clock plays the outline again too, so the reason and the outline are of one
  // moment (P16 plan, D14). A new view or track asks for the whole insights instead.
  const replan = (): void => {
    plan(deps.view.peek());
    if (deps.ready.peek()) deps.refreshOutline(deps.track.peek());
    deps.refreshWords();
  };
  let handle: TimeoutHandle | null = null;
  const schedule = (): void => {
    handle = deps.scheduler.setTimeout(() => {
      handle = null;
      replan();
      schedule();
    }, REPLAN_MS);
  };
  schedule();
  const stopVisible = deps.visibility.onVisible(replan);

  const canStart = computed(() => reason.value !== null && reason.value.kind !== 'none');
  const streak = computed(() => {
    const view = deps.view.value;
    if (view === null || view.stats.days.size === 0) return null;
    return streakOfDays(view.stats.days, localDay(deps.clock.now()));
  });
  const first = computed(() => {
    const view = deps.view.value;
    return view !== null && view.stats.days.size === 0;
  });
  // No kana of the track introduced and no test of it, whatever the reason.
  const asks = computed(() => {
    const view = deps.view.value;
    const track = deps.track.value;
    return (
      deps.ready.value &&
      view !== null &&
      view.introduced[track] === 0 &&
      view.stats.tested[track] === 0
    );
  });
  const suggestKatakana = computed(() => {
    const view = deps.view.value;
    return (
      view !== null &&
      deps.track.value === 'hiragana' &&
      view.suggestKatakana &&
      view.introduced.katakana === 0
    );
  });

  return {
    reason,
    canStart,
    streak,
    first,
    asks,
    suggestKatakana,
    dispose() {
      stopEffect();
      stopVisible();
      if (handle !== null) deps.scheduler.clearTimeout(handle);
      handle = null;
    },
  };
}
