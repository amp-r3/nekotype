// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeAudio } from './test-util';
import type { FakeAudio } from './test-util';
import type * as Context from './context';

let audio: FakeAudio;
let page: typeof Context;

beforeEach(async () => {
  audio = installFakeAudio();
  vi.resetModules();
  page = await import('./context');
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'audioSession');
});

describe('openAudio', () => {
  it('makes one context at the first press and resumes it at every call', () => {
    expect(page.audioContext()).toBeNull();
    page.openAudio();
    page.openAudio();
    expect(audio.contexts).toHaveLength(1);
    expect(page.audioContext()).toBe(audio.contexts[0]);
    expect(audio.contexts[0]?.resume).toHaveBeenCalledTimes(2);
  });

  it.each(['touchend', 'click', 'keydown'])(
    'lets a later %s resume a context that the phone has stopped, and no running one',
    (press) => {
      page.openAudio();
      const context = audio.contexts[0];
      context?.turn('running');
      document.body.dispatchEvent(new Event(press, { bubbles: true }));
      expect(context?.resume).toHaveBeenCalledTimes(1);
      context?.turn('interrupted');
      document.body.dispatchEvent(new Event(press, { bubbles: true }));
      expect(context?.resume).toHaveBeenCalledTimes(2);
    },
  );

  it('asks for the ambient sound where the browser knows it', () => {
    const session = { type: 'auto' };
    Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
    page.openAudio();
    expect(session.type).toBe('ambient');
  });

  it('does nothing in a browser without AudioContext', () => {
    vi.stubGlobal('AudioContext', undefined);
    page.openAudio();
    expect(page.audioContext()).toBeNull();
  });
});
