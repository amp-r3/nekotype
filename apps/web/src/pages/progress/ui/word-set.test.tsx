// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { foldLog } from '@nekotype/model';
import { intro, meaning, wordsEvent } from '@nekotype/model/testing';
import type { Track } from '@nekotype/shared/types';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { closeWordCard, wordCard } from '@/features/word-card';
import { loadWordSetData, WordSetSection } from './word-set';
import type { WordSetData } from './word-set';
import { forgetProgress } from '../model/memory';

await loadDictionaryPart('progress');

const DAY = 86_400_000;

describe('the words in kana', () => {
  let data: WordSetData;
  let container: HTMLDivElement;

  beforeAll(async () => {
    data = await loadWordSetData();
  });

  afterEach(() => {
    render(null, container);
    container.remove();
    closeWordCard();
    forgetProgress();
  });

  /** The first three hiragana words of the set: being learned, said to be known, learned. */
  function fold() {
    const [a, b, c] = data.words.hiragana.map((word) => word.of.key);
    if (a === undefined || b === undefined || c === undefined) throw new Error('no words');
    const { state, stats } = foldLog(
      [
        wordsEvent(0, { at: 1, n: 1 }),
        intro(a, { at: 2, n: 2 }),
        meaning(a, { at: DAY, n: 3 }),
        meaning(b, { q: 'known', at: DAY + 1, n: 4 }),
        intro(c, { at: DAY + 2, n: 5 }),
        ...[2, 3, 4, 5].map((day) => meaning(c, { at: day * DAY + 3, n: 4 + day })),
      ],
      { stats: true },
    );
    if (stats === null) throw new Error('no statistics');
    return { state, stats };
  }

  async function show(track: Track = 'hiragana', now = 6 * DAY) {
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(() => {
      render(
        <WordSetSection data={data} {...fold()} clock={{ now, tz: 0 }} track={track} />,
        container,
      );
    });
  }

  const row = (name: string) => container.querySelector(`[data-row="${name}"]`);
  const toggle = (name: string) => row(name)?.querySelector<HTMLButtonElement>('button');
  const tiles = (name: string) => [
    ...(row(name)?.querySelectorAll<HTMLButtonElement>('[data-testid="word-tile"]') ?? []),
  ];
  const count = () => container.querySelector('[data-testid="stats-words-learned"]')?.textContent;

  it('counts the learned of the shown track and of both', async () => {
    await show();
    const all = data.set.words.length;
    expect(count()).toBe(`1${t('stats.set.of', { total: data.words.hiragana.length })}`);
    expect(container.textContent).toContain(t('stats.set.all', { learned: 1, total: all }));
    render(null, container);
    container.remove();
    await show('katakana');
    expect(count()).toBe(`0${t('stats.set.of', { total: data.words.katakana.length })}`);
    expect(container.textContent).toContain(t('stats.set.all', { learned: 1, total: all }));
    // Nothing of katakana is learned or being learned: those rows are left out.
    expect(row('learning')).toBeNull();
    expect(row('learned')).toBeNull();
    expect(row('todo')).not.toBeNull();
  });

  it('unfolds the words being learned, with what is known of each', async () => {
    await show();
    expect(toggle('learning')?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('learned')?.getAttribute('aria-expanded')).toBe('false');
    expect(tiles('learned')).toEqual([]);
    const [known, learning] = tiles('learning');
    expect(known?.textContent).toContain(t('stats.set.known'));
    expect(
      learning?.querySelector(`[role="img"][aria-label="${t('stats.set.checks', { count: 1 })}"]`),
    ).not.toBeNull();
    expect(learning?.querySelectorAll('[data-done="true"]')).toHaveLength(1);
    expect(learning?.querySelectorAll('[data-done="false"]')).toHaveLength(3);
  });

  it('marks a learned word that is due and remembers the folds', async () => {
    await show('hiragana', 400 * DAY);
    await act(() => {
      toggle('learned')?.click();
    });
    expect(tiles('learned')[0]?.textContent).toContain(t('stats.set.due'));
    render(null, container);
    container.remove();
    await show();
    expect(toggle('learned')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('opens the card of a word', async () => {
    await show();
    await act(() => {
      tiles('learning')[0]?.click();
    });
    expect(wordCard.value?.id).toBe(data.words.hiragana[1]?.id);
  });
});
