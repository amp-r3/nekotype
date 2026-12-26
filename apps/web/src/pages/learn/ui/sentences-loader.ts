import type * as Sentences from './session-sentences';

let sentences: typeof Sentences | null = null;

/** The chunk `session-sentences`; it rejects when the chunk does not load, and a later call retries. */
export async function loadSentencesUi(): Promise<typeof Sentences> {
  sentences = await import('./session-sentences');
  return sentences;
}

/** The same chunk once it is in, else null: a sentence is on screen only after the load. */
export function sentencesUi(): typeof Sentences | null {
  return sentences;
}
