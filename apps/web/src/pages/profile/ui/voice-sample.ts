import type { Voice } from '@nekotype/shared/types';
// Not by `import()`: the bundler would then merge the chunks of the home and of the report dialog
// (P10 plan, D9). This module is the chunk that the first press loads.
import { loadSounds } from '@/entities/prompt';

/** The kana a voice is chosen by ear with. */
const SAMPLE = 'hiragana:か';

/** か in this voice, when its file is in and only if `latest` still says so. Rejects on a failure. */
export async function playSample(voice: Voice, latest: () => boolean): Promise<void> {
  const sounds = await loadSounds(voice);
  await sounds.load([SAMPLE]);
  if (latest()) sounds.play(SAMPLE, latest);
}
