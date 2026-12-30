import { vi } from 'vitest';

/** What the fake contexts of a test have done. */
export type FakeAudio = {
  /** The names of the sounds started, in their order. */
  readonly started: string[];
  /** The names of the sounds stopped before their end, in their order. */
  readonly stopped: string[];
  /** The addresses fetched, in their order. */
  readonly fetched: string[];
  /** The contexts made, the offline one that decodes left out. */
  readonly contexts: readonly FakeContext[];
  /** The answer to the next requests: a file, a status, or a promise the test settles. */
  answer: (url: string) => Promise<Response>;
};

export type FakeContext = EventTarget & {
  state: AudioContextState;
  currentTime: number;
  readonly resume: () => Promise<void>;
  /** Changes the state and tells the page, as a browser does. */
  readonly turn: (state: AudioContextState) => void;
};

export const RATE = 1000;

/** A file whose samples are heard for `heard` ms and end with `silent` ms of near silence. */
export function fakeFile(url: string, heard = 400, silent = 200): Response {
  return new Response(JSON.stringify({ url, heard, silent }));
}

/** Puts fakes in the place of `AudioContext`, `OfflineAudioContext` and `fetch`. */
export function installFakeAudio(first: AudioContextState = 'suspended'): FakeAudio {
  const contexts: FakeContext[] = [];
  const audio: FakeAudio = {
    started: [],
    stopped: [],
    fetched: [],
    contexts,
    answer: (url) => Promise.resolve(fakeFile(url)),
  };

  class Context extends EventTarget {
    state = first;
    currentTime = 0;
    destination = {};
    constructor() {
      super();
      contexts.push(this);
    }
    resume = vi.fn(() => Promise.resolve());
    turn(state: AudioContextState): void {
      this.state = state;
      this.dispatchEvent(new Event('statechange'));
    }
    createGain() {
      return { connect: vi.fn(), gain: { setTargetAtTime: vi.fn() } };
    }
    createBufferSource() {
      const source = {
        buffer: { url: '' },
        connect: vi.fn(),
        start: () => audio.started.push(source.buffer.url),
        stop: () => audio.stopped.push(source.buffer.url),
      };
      return source;
    }
  }

  class Offline {
    async decodeAudioData(bytes: ArrayBuffer) {
      const file: unknown = JSON.parse(new TextDecoder().decode(bytes));
      const { url, heard, silent } = Object.assign({ url: '', heard: 0, silent: 0 }, file);
      const samples = new Float32Array(heard + silent).fill(0.004);
      samples.fill(-0.5, 0, heard);
      return Promise.resolve({ url, sampleRate: RATE, getChannelData: () => samples });
    }
  }

  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('OfflineAudioContext', Offline);
  vi.stubGlobal('fetch', (url: string) => {
    audio.fetched.push(url);
    return audio.answer(url);
  });
  return audio;
}
