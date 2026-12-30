import { isObject } from '@nekotype/shared/runtime';

// The one audio context of the page. This file is in the first load: WebKit stays silent unless the
// audio is opened by code that is there when the press comes, and a lazy chunk comes too late (P10
// plan, D7). The player, which needs no press, is lazy.

let context: AudioContext | null = null;

function resume(): void {
  if (context === null || context.state === 'running') return;
  // A browser that refuses is asked again at the next press.
  context.resume().catch(() => undefined);
}

/** The silent mode of a phone is respected, and the music of another app goes on. */
function askForAmbientSound(): void {
  const session: unknown = Reflect.get(navigator, 'audioSession');
  if (isObject(session)) Reflect.set(session, 'type', 'ambient');
}

/**
 * Lets the page play; called inside a press, before anything is played. Without `AudioContext` it
 * does nothing, and the page stays silent.
 */
export function openAudio(): void {
  if (context === null) {
    if (typeof AudioContext === 'undefined') return;
    askForAmbientSound();
    context = new AudioContext();
    // A phone stops the audio after a call or in the background: any later press resumes it.
    for (const press of ['touchend', 'click', 'keydown']) {
      document.addEventListener(press, resume, { capture: true, passive: true });
    }
  }
  resume();
}

/** The context of the page; null until `openAudio()` has made it. */
export function audioContext(): AudioContext | null {
  return context;
}
