// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { resetLearning } from '@/entities/learn';
import { STORAGE_KEYS } from '@/shared/lib';
import { initApp } from './init';

// The channel of the tabs is a no-op in tests: the mode is changed before the store opens it.
vi.hoisted(() => {
  vi.stubEnv('MODE', 'development');
});

const KEY = STORAGE_KEYS.READ_SENTENCES;

describe('the sentences read and the log', () => {
  it('go together, with "Reset progress" of this tab and with a reset of another', async () => {
    await initApp();

    localStorage.setItem(KEY, '[1]');
    await resetLearning();
    expect(localStorage.getItem(KEY)).toBeNull();

    localStorage.setItem(KEY, '[1]');
    const other = new BroadcastChannel('nekotype:learn');
    other.postMessage({ kind: 'reset' });
    await vi.waitFor(() => {
      expect(localStorage.getItem(KEY)).toBeNull();
    });
    other.close();
  });
});
