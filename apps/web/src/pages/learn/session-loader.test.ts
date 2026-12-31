import { describe, it, expect, vi, beforeEach } from 'vitest';
import type * as Loader from './session-loader';

const {
  askForSounds,
  loadPart,
  loadStyles,
  loadTestResult,
  loadWords,
  prefetchWords,
  requestMnemonics,
} = vi.hoisted(() => ({
  askForSounds: vi.fn<() => void>(),
  requestMnemonics: vi.fn<() => void>(),
  loadPart: vi.fn<(part: string) => Promise<void>>(),
  loadStyles: vi.fn<() => Promise<void>>(),
  loadTestResult: vi.fn<() => Promise<{ TestResultScreen: () => null }>>(),
  loadWords: vi.fn<() => Promise<object>>(),
  prefetchWords: vi.fn<() => void>(),
}));

vi.mock('@/shared/i18n', () => ({ loadDictionaryPart: loadPart }));
vi.mock('@/entities/learn', () => ({ requestMnemonics }));
vi.mock('./ui/session-runtime', () => ({
  askForSounds,
  loadSessionStyles: loadStyles,
  loadTestResult,
  loadWords,
  prefetchWords,
}));

// The loader keeps what it has loaded: each test takes a fresh copy.
async function freshLoader(): Promise<typeof Loader> {
  vi.resetModules();
  return import('./session-loader');
}

beforeEach(() => {
  loadPart.mockReset();
  loadPart.mockResolvedValue(undefined);
  loadStyles.mockReset();
  loadStyles.mockResolvedValue(undefined);
  loadTestResult.mockReset();
  loadTestResult.mockResolvedValue({ TestResultScreen: () => null });
  loadWords.mockReset();
  loadWords.mockResolvedValue({});
  prefetchWords.mockReset();
  askForSounds.mockReset();
  requestMnemonics.mockReset();
});

describe('loadSessionRuntime', () => {
  it('gives the runtime only once the `session` part of the dictionary is in', async () => {
    let arrive = (): void => undefined;
    loadPart.mockReturnValue(
      new Promise((resolve) => {
        arrive = () => {
          resolve();
        };
      }),
    );
    const { loadSessionRuntime } = await freshLoader();
    const settled = vi.fn();
    const request = loadSessionRuntime().then((runtime) => {
      settled();
      return runtime;
    });

    await vi.dynamicImportSettled();
    expect(loadPart).toHaveBeenCalledWith('session');
    expect(settled).not.toHaveBeenCalled();

    arrive();
    expect(await request).not.toBeNull();
  });

  it('is null when the part fails, and a later call loads it again', async () => {
    loadPart.mockRejectedValueOnce(new Error('offline'));
    const { loadSessionRuntime } = await freshLoader();

    expect(await loadSessionRuntime()).toBeNull();
    expect(await loadSessionRuntime()).not.toBeNull();
    expect(loadPart).toHaveBeenCalledTimes(2);
  });

  it('is null when the stylesheet fails, and a later call loads it again', async () => {
    loadStyles.mockRejectedValueOnce(new Error('offline'));
    const { loadSessionRuntime } = await freshLoader();

    expect(await loadSessionRuntime()).toBeNull();
    expect(await loadSessionRuntime()).not.toBeNull();
    expect(loadStyles).toHaveBeenCalledTimes(2);
  });

  it('keeps a loaded runtime, and its prefetch ignores a failure', async () => {
    loadPart.mockRejectedValueOnce(new Error('offline'));
    const { loadSessionRuntime, prefetchSessionRuntime } = await freshLoader();

    await expect(prefetchSessionRuntime()).resolves.toBeUndefined();
    const runtime = await loadSessionRuntime();
    expect(await loadSessionRuntime()).toBe(runtime);
    expect(loadPart).toHaveBeenCalledTimes(2);
  });

  it('asks for the mnemonics on every call, a loaded runtime too, and waits for none', async () => {
    const { loadSessionRuntime } = await freshLoader();
    expect(await loadSessionRuntime()).not.toBeNull();
    expect(await loadSessionRuntime()).not.toBeNull();
    expect(requestMnemonics).toHaveBeenCalledTimes(2);
  });

  it('starts the prefetch of the words and the sounds once the runtime is in; opening a session does not', async () => {
    const { loadSessionRuntime, prefetchSessionRuntime } = await freshLoader();
    await loadSessionRuntime();
    expect(prefetchWords).not.toHaveBeenCalled();
    expect(askForSounds).not.toHaveBeenCalled();
    await prefetchSessionRuntime();
    expect(prefetchWords).toHaveBeenCalledTimes(1);
    expect(askForSounds).toHaveBeenCalledTimes(1);
  });

  it('leaves the code of a word session to the prefetch, which ignores its failure', async () => {
    loadWords.mockRejectedValueOnce(new Error('offline'));
    const { loadSessionRuntime, prefetchSessionRuntime } = await freshLoader();
    await loadSessionRuntime();
    expect(loadWords).not.toHaveBeenCalled();
    await expect(prefetchSessionRuntime()).resolves.toBeUndefined();
    expect(loadWords).toHaveBeenCalledTimes(1);
    expect(loadTestResult).toHaveBeenCalledTimes(1);
  });
});

describe('loadTestRuntime', () => {
  it('gives the runtime with the screen of the result, once the strings of its table are in', async () => {
    const { loadTestRuntime } = await freshLoader();
    const runtime = await loadTestRuntime();
    expect(loadPart).toHaveBeenCalledWith('progress');
    expect(runtime).toHaveProperty('TestResultScreen');
    expect(runtime).toHaveProperty('prefetchWords');
  });

  it('is null when the result fails to load, and a later call loads it again', async () => {
    loadTestResult.mockRejectedValueOnce(new Error('offline'));
    const { loadTestRuntime } = await freshLoader();
    expect(await loadTestRuntime()).toBeNull();
    expect(await loadTestRuntime()).not.toBeNull();
    expect(loadTestResult).toHaveBeenCalledTimes(2);
  });

  it('is not asked for by a session, and the prefetch fetches it and ignores a failure', async () => {
    loadTestResult.mockRejectedValueOnce(new Error('offline'));
    const { loadSessionRuntime, prefetchSessionRuntime } = await freshLoader();
    await loadSessionRuntime();
    expect(loadTestResult).not.toHaveBeenCalled();
    await expect(prefetchSessionRuntime()).resolves.toBeUndefined();
    expect(loadTestResult).toHaveBeenCalledTimes(1);
  });
});
