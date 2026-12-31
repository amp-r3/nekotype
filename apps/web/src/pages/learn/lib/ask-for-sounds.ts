import { effect } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { LearnView } from '@nekotype/model';
import type { Track, Voice } from '@nekotype/shared/types';
import { isObject } from '@nekotype/shared/runtime';
import type { Sounds } from '@/entities/prompt';
import { soundGroups } from './sound-groups';

export type SoundsAheadDeps = {
  readonly ready: ReadonlySignal<boolean>;
  readonly view: ReadonlySignal<LearnView | null>;
  readonly track: ReadonlySignal<Track>;
  readonly voice: ReadonlySignal<Voice>;
  readonly soundOn: ReadonlySignal<boolean>;
  readonly now: () => number;
  readonly saveData: () => boolean;
  readonly loadSounds: (voice: Voice) => Promise<Pick<Sounds, 'load'>>;
};

/** The learner has asked the browser to save data. */
export function saveData(): boolean {
  const connection: unknown = Reflect.get(navigator, 'connection');
  return isObject(connection) && connection['saveData'] === true;
}

/** Calls `ask` each time the switch goes on, wherever it is turned: the profile only sets it. */
export function askWhenTurnedOn(soundOn: ReadonlySignal<boolean>, ask: () => void): void {
  let was = soundOn.peek();
  soundOn.subscribe((on) => {
    const turnedOn = on && !was;
    was = on;
    if (turnedOn) ask();
  });
}

async function load(deps: SoundsAheadDeps, view: LearnView): Promise<void> {
  const { next, rest } = soundGroups(view, deps.track.peek(), deps.now());
  const sounds = await deps.loadSounds(deps.voice.peek());
  await sounds.load(next);
  if (deps.soundOn.peek() && !deps.saveData()) await sounds.load(rest);
}

/**
 * Asks for the sounds a session can play, once the learn store is ready; nothing while the switch of
 * the sound is off. Nothing waits for it, and a failure is ignored: a sound that is in is not asked
 * for again, so it may be called at every start.
 */
export function askForSoundsWhenReady(deps: SoundsAheadDeps): void {
  let done = false;
  effect(() => {
    // Only `ready` is watched; once decided, the effect reads no signal and stops being run.
    if (done || !deps.ready.value) return;
    done = true;
    const view = deps.view.peek();
    if (view !== null && deps.soundOn.peek()) load(deps, view).catch(() => undefined);
  });
}
