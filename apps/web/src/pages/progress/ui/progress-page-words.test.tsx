// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { loadDictionaryPart } from '@/shared/i18n';
import { requestWordList, wordListRequest } from '@/entities/learn';
import { loadWordIndex } from '@/entities/prompt';
import { ProgressPage } from './progress-page';

await loadDictionaryPart('progress');

describe('progress page: asked for the words of a track', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  it('takes the request, shows its track and focuses the heading of the list', async () => {
    await loadWordIndex('katakana');
    requestWordList('katakana');
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(() => {
      render(<ProgressPage />, container);
    });
    await vi.waitFor(() => {
      expect(document.activeElement?.closest('[data-testid="word-list"]')).not.toBeNull();
    });
    expect(document.activeElement?.tagName).toBe('H2');
    expect(wordListRequest.value).toBeNull();
    expect(container.querySelector('[data-row^="katakana:"]')).not.toBeNull();
    expect(container.querySelector('[data-row^="hiragana:"]')).toBeNull();
  });
});
