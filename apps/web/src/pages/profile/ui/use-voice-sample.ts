import { useEffect, useRef } from 'preact/hooks';
import type { Voice } from '@nekotype/shared/types';
import { openAudio } from '@/shared/lib/audio';

/**
 * A press on a voice: か is heard in it, also with the switch off, because the learner asks for it.
 * Of several presses the last one is heard; a failure is silent (P10 plan, D15).
 */
export function useVoiceSample(): (voice: Voice) => void {
  /** The number of the last press; leaving the page counts as one more. */
  const last = useRef(0);
  useEffect(
    () => () => {
      last.current += 1;
    },
    [],
  );
  return (voice) => {
    const press = ++last.current;
    const latest = (): boolean => last.current === press;
    // Inside the press, or an iPhone plays nothing.
    openAudio();
    // The sounds are a chunk of their own: the profile does not load them until a voice is pressed.
    import('./voice-sample')
      .then(({ playSample }) => playSample(voice, latest))
      .catch(() => undefined);
  };
}
