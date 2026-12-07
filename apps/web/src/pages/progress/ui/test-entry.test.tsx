// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render } from 'preact';
import { describe as describeState, foldLog } from '@nekotype/model';
import type { LearnView, RowId } from '@nekotype/model';
import { keysOfTrack, takePlacementRequest } from '@/entities/learn';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { currentPath, navigate } from '@/shared/lib';
import { TestEntry } from './test-entry';

await loadDictionaryPart('progress');

/** An empty log's view with the katakana of the test's fields. */
function viewOf(over: { testedTo?: RowId; continueFrom?: RowId; introduced?: number }): LearnView {
  const snapshot = foldLog([], { stats: true }).snapshot();
  if (snapshot.stats === null) throw new Error('the fold has no statistics');
  const view = describeState(snapshot.state, snapshot.stats);
  return {
    ...view,
    introduced: { hiragana: 0, katakana: over.introduced ?? 0 },
    continueFrom: { hiragana: null, katakana: over.continueFrom ?? null },
    stats: { ...view.stats, testedTo: { hiragana: null, katakana: over.testedTo ?? null } },
  };
}

describe('the test on "Progress" (decision 180)', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
    takePlacementRequest();
    navigate('/progress');
  });

  function mount(view: LearnView): void {
    container = document.createElement('div');
    document.body.appendChild(container);
    render(<TestEntry view={view} track="katakana" />, container);
  }

  const buttons = (): HTMLButtonElement[] => [...container.querySelectorAll('button')];

  it('offers the test while a kana is not introduced', () => {
    mount(viewOf({}));
    expect(container.querySelector('p')?.textContent).toBe(t('stats.test.about'));
    expect(buttons().map((b) => b.textContent)).toEqual([t('stats.test.take')]);
    buttons()[0]?.click();
    expect(takePlacementRequest()).toEqual({ track: 'katakana', from: null });
    expect(currentPath.value).toBe('/');
  });

  it('offers to continue after a test that stopped early', () => {
    mount(viewOf({ testedTo: 'katakana:h', continueFrom: 'katakana:m' }));
    expect(container.querySelector('p')?.textContent).toBe(
      'The last test stopped at the h row. The rows from m on were not checked.',
    );
    expect(buttons().map((b) => b.textContent)).toEqual([
      t('stats.test.continue', { head: 'm' }),
      t('stats.test.take'),
    ]);
    buttons()[0]?.click();
    expect(takePlacementRequest()).toEqual({ track: 'katakana', from: 'katakana:m' });
    expect(currentPath.value).toBe('/');
  });

  it('names the vowels when the test stopped there', () => {
    mount(viewOf({ testedTo: 'katakana:vowels', continueFrom: 'katakana:k' }));
    expect(container.querySelector('p')?.textContent).toContain('stopped at the vowels.');
  });

  it('shows nothing once every kana of the track is introduced', () => {
    mount(viewOf({ introduced: keysOfTrack('katakana').length }));
    expect(container.textContent).toBe('');
  });
});
