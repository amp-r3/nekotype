// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { requestWordList } from '@/entities/learn';
import { learnTrack, setTrack } from '@/entities/settings';
import { ProgressPage } from './progress-page';
import { forgetProgress } from '../model/memory';

await loadDictionaryPart('progress');

describe('progress page: its order and its memory', () => {
  let container: HTMLDivElement | null = null;

  async function open(): Promise<HTMLDivElement> {
    const element = document.createElement('div');
    document.body.appendChild(element);
    container = element;
    await act(() => {
      render(<ProgressPage />, element);
    });
    await vi.waitFor(() => {
      expect(element.querySelector('[data-testid="word-list"]')).not.toBeNull();
    });
    return element;
  }

  function leave(): void {
    if (container === null) return;
    render(null, container);
    container.remove();
    container = null;
  }

  const shown = (element: HTMLElement) =>
    element.querySelector('[role="radio"][aria-checked="true"]')?.textContent;

  async function choose(element: HTMLElement, name: string): Promise<void> {
    const radio = Array.from(element.querySelectorAll<HTMLElement>('[role="radio"]')).find(
      (button) => button.textContent === name,
    );
    if (radio === undefined) throw new Error(`no radio ${name}`);
    await act(() => {
      radio.click();
    });
  }

  afterEach(() => {
    leave();
    forgetProgress();
    setTrack('hiragana');
  });

  it('stands the statistics over the words by row', async () => {
    const element = await open();
    const words = element.querySelector('[data-testid="word-list"]');
    const above = [
      element.querySelector('[data-testid="kana-chart"]'),
      // Nothing is learned yet, so the empty state holds the place of the statistics.
      Array.from(element.querySelectorAll('p')).find(
        (p) => p.textContent === t('stats.empty.text'),
      ),
    ];
    for (const block of above) {
      if (block === null || block === undefined || words === null) throw new Error('no block');
      expect(block.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    }
  });

  it('keeps the track shown until the learning track of `/` changes', async () => {
    let element = await open();
    await choose(element, t('learn.track.katakana'));
    leave();
    element = await open();
    expect(shown(element)).toBe(t('learn.track.katakana'));
    expect(learnTrack.value).toBe('hiragana');

    leave();
    await choose(await open(), t('learn.track.hiragana'));
    leave();
    setTrack('katakana');
    element = await open();
    expect(shown(element)).toBe(t('learn.track.katakana'));
  });

  it('remembers the track of a request for words', async () => {
    requestWordList('katakana');
    await open();
    leave();
    expect(shown(await open())).toBe(t('learn.track.katakana'));
  });
});
