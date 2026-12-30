import { audioContext } from './context';

export type Player = {
  /** One request for a url. A failure rejects and is not kept: the next call asks again. */
  readonly load: (url: string) => Promise<void>;
  /** The sound is in. */
  readonly has: (url: string) => boolean;
  /** The sound is in and the page may play: `play` starts it at once. */
  readonly ready: (url: string) => boolean;
  /**
   * Stops the sound before and starts this one. One that cannot start now is skipped, or with
   * `late` starts as soon as it can, if `late()` is still true then. `openAudio()` comes first: a
   * sound that waits is not told of a context made after it.
   */
  readonly play: (url: string, late?: () => boolean) => void;
  /** The ms until the last sound is no longer heard. */
  readonly left: () => number;
  readonly stop: () => void;
};

type Sound = {
  readonly buffer: AudioBuffer;
  /** The second of the buffer after which nothing is heard. */
  readonly end: number;
};

type Playing = {
  readonly context: AudioContext;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  /** The time of the context at which nothing is heard any more. */
  readonly until: number;
};

/** The rate of the files (packages/content/kana-sounds). */
const SAMPLE_RATE = 24_000;
/** The part of its peak under which a sound is not heard: −40 dB. */
const HEARD_FROM = 0.01;
/** A sound that is cut without a fade clicks. */
const FADE_S = 0.01;

/** The files end with silence, so a sound is over before its file (P10 plan, D7). */
function heardUntil(buffer: AudioBuffer): number {
  // The files are mono.
  const samples = buffer.getChannelData(0);
  const peak = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  let end = samples.length;
  while (end > 0 && Math.abs(samples[end - 1] ?? 0) <= peak * HEARD_FROM) end -= 1;
  return end / buffer.sampleRate;
}

/** Plays one sound at a time, in the context that `openAudio()` made. */
export function createPlayer(): Player {
  const sounds = new Map<string, Sound>();
  const requests = new Map<string, Promise<void>>();
  let decoder: OfflineAudioContext | null = null;
  let playing: Playing | null = null;
  let waiting: { readonly url: string; readonly late: () => boolean } | null = null;
  let watched: AudioContext | null = null;

  const has = (url: string): boolean => sounds.has(url);
  const ready = (url: string): boolean => has(url) && audioContext()?.state === 'running';

  const start = (url: string): void => {
    const context = audioContext();
    const sound = sounds.get(url);
    if (context === null || sound === undefined) return;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sound.buffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.start();
    playing = { context, source, gain, until: context.currentTime + sound.end };
  };

  const stop = (): void => {
    waiting = null;
    if (playing === null) return;
    const { context, source, gain } = playing;
    playing = null;
    const now = context.currentTime;
    // Five time constants: under 1% of the sound is left when it is cut.
    gain.gain.setTargetAtTime(0, now, FADE_S / 5);
    source.stop(now + FADE_S);
  };

  /** Starts what waits, when a file is in or the page may play. */
  const retry = (): void => {
    if (waiting === null || !ready(waiting.url)) return;
    const { url, late } = waiting;
    waiting = null;
    if (late()) start(url);
  };

  const watch = (): void => {
    const context = audioContext();
    if (context === null || context === watched) return;
    watched = context;
    context.addEventListener('statechange', retry);
  };

  const request = async (url: string): Promise<void> => {
    // Decoding in an offline context needs no press, so the first sound is ready before it. Without
    // one the page cannot play either, and nothing is fetched.
    decoder ??= new OfflineAudioContext(1, 1, SAMPLE_RATE);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`The sound ${url} is not there: ${response.status}`);
    const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
    sounds.set(url, { buffer, end: heardUntil(buffer) });
    retry();
  };

  return {
    load: (url) => {
      const known = requests.get(url);
      if (known !== undefined) return known;
      const asked = request(url).catch((error: unknown) => {
        requests.delete(url);
        throw error;
      });
      requests.set(url, asked);
      return asked;
    },
    has,
    ready,
    play: (url, late) => {
      stop();
      if (ready(url)) {
        start(url);
      } else if (late !== undefined) {
        waiting = { url, late };
        watch();
      }
    },
    left: () =>
      playing === null ? 0 : Math.max(0, (playing.until - playing.context.currentTime) * 1000),
    stop,
  };
}
