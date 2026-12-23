// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { loadDictionaryPart } from '@/shared/i18n';
import { initLearn, localDay } from '@/entities/learn';
import { seedStatsLog } from '../lib/test-util';
import { ProgressPage } from './progress-page';

// The set is held back, then fails.
const set = vi.hoisted(() => {
  let fail: (error: Error) => void = () => undefined;
  const loading = new Promise<never>((_, reject) => {
    fail = reject;
  });
  return {
    loading,
    fail: () => {
      fail(new Error('offline'));
    },
  };
});
vi.mock('./word-set', () => ({
  WordSetSection: () => null,
  loadWordSetData: () => set.loading,
}));

await loadDictionaryPart('progress');

describe('progress page: the words in kana that do not load', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  it('holds what follows the table until the set has settled, then does without it', async () => {
    await seedStatsLog([{ day: localDay(Date.now()), hiragana: [1000] }], {
      started: 1,
      finished: 1,
    });
    await initLearn();
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(() => {
      render(<ProgressPage />, container);
    });
    const streak = () => container.querySelector('[data-testid="stats-streak"]');
    expect(container.querySelector('[data-testid="kana-chart"]')).not.toBeNull();
    expect(streak()).toBeNull();
    expect(container.querySelector('[data-testid="word-list"]')).toBeNull();

    set.fail();
    await vi.waitFor(() => {
      expect(streak()).not.toBeNull();
      expect(container.querySelector('[data-testid="word-list"]')).not.toBeNull();
    });
    expect(container.querySelector('[data-testid="word-set"]')).toBeNull();
  });
});
