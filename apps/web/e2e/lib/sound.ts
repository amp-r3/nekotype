import type { BrowserContextOptions, Page } from '@playwright/test';

// The tests by ear (P10 plan, D18). The browser of a test hears nothing, so the audio is replaced:
// every sound file is answered with its own name, and the fake writes down each name that starts.
// The bundle knows nothing of it.

const SWITCH = 'nekotype:sound';

/**
 * The storage of a page whose switch of the sound is off, for the `use` of a configuration: its
 * tests then play sessions without a sound. `fakeSound` turns the switch in a test of its own.
 */
export function soundOff(origin: string): Exclude<BrowserContextOptions['storageState'], string> {
  return { cookies: [], origins: [{ origin, localStorage: [{ name: SWITCH, value: 'off' }] }] };
}

/** Turns the switch on for every load of the page, which keeps its own audio. */
export async function soundOn(page: Page): Promise<void> {
  await page.addInitScript(`localStorage.setItem('${SWITCH}', 'on');`);
}

// Given to the page as text: a function would carry helpers of the compiler into it.
const FAKE_AUDIO = `
  window.__played = [];
  window.AudioContext = class extends EventTarget {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    resume() {
      if (this.state !== 'running') {
        this.state = 'running';
        this.dispatchEvent(new Event('statechange'));
      }
      return Promise.resolve();
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start() { window.__played.push(this.buffer.name); },
        stop() {},
      };
    }
    createGain() {
      return { connect() {}, gain: { setTargetAtTime() {} } };
    }
  };
  window.OfflineAudioContext = class {
    decodeAudioData(data) {
      return Promise.resolve({
        name: new TextDecoder().decode(data),
        sampleRate: 24000,
        getChannelData: () => new Float32Array([1]),
      });
    }
  };
`;

/**
 * Called before the first `goto`, with the switch of the sound as every load of the page finds it.
 * Returns what has been played since the page loaded: the names of
 * the sounds, such as `ku`, in their order.
 */
export async function fakeSound(
  page: Page,
  sound: 'on' | 'off' = 'on',
): Promise<() => Promise<readonly string[]>> {
  await page.addInitScript(`localStorage.setItem('${SWITCH}', '${sound}');${FAKE_AUDIO}`);
  await page.route('**/*.mp3', (route) => {
    // The build names a file `<sound>-<hash of 8>.mp3`.
    const file = new URL(route.request().url()).pathname.split('/').at(-1) ?? '';
    return route.fulfill({ contentType: 'audio/mpeg', body: file.slice(0, -13) });
  });
  return () => page.evaluate<readonly string[]>('window.__played');
}
