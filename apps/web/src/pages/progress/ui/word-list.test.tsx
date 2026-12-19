// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { foldLog } from '@nekotype/model';
import { intro } from '@nekotype/model/testing';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { chartRows } from '@/entities/learn';
import { loadWordIndex } from '@/entities/prompt';
import { closeWordCard, wordCard } from '@/features/word-card';
import { WordList } from './word-list';
import { forgetProgress } from '../model/memory';

await loadDictionaryPart('progress');
beforeAll(async () => {
  await loadWordIndex('hiragana');
});

/** The statistics of a log that introduces the hiragana one after another. */
function statsOf(chars: string | readonly string[]) {
  const { stats } = foldLog(
    Array.from(chars, (char, n) => intro(`hiragana:${char}`, { at: n * 1000, n: n + 1 })),
    { stats: true },
  );
  if (stats === null) throw new Error('no statistics');
  return stats;
}

describe('the word list', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
    closeWordCard();
    forgetProgress();
  });

  async function unfoldAll() {
    await act(() => {
      container
        .querySelectorAll<HTMLButtonElement>('button[aria-expanded="false"]')
        .forEach((button) => {
          button.click();
        });
    });
  }

  async function show(
    chars: string | readonly string[],
    focus = false,
    onFocused = () => undefined,
  ) {
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      render(
        <WordList stats={statsOf(chars)} track="hiragana" focus={focus} onFocused={onFocused} />,
        container,
      );
      await loadWordIndex('hiragana');
    });
  }

  const row = (id: string) => container.querySelector(`[data-row="hiragana:${id}"]`);
  const toggle = (id: string) => row(id)?.querySelector('button[aria-expanded]');

  it('unfolds the last rows with a kana introduced; a folded row renders no word', async () => {
    await show('あいかさ');
    expect(toggle('vowels')?.getAttribute('aria-expanded')).toBe('false');
    expect(toggle('k')?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('s')?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('t')?.getAttribute('aria-expanded')).toBe('false');
    expect(row('vowels')?.querySelector('[data-testid="word-tile"]')).toBeNull();
    expect(row('vowels')?.textContent).not.toContain(t('stats.words.need'));
  });

  it('folds and unfolds any row', async () => {
    await show('あい');
    const button = toggle('t');
    if (!(button instanceof HTMLButtonElement)) throw new Error('no row button');
    await act(() => {
      button.click();
    });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(row('t')?.textContent).toContain(t('stats.words.need'));
    await act(() => {
      button.click();
    });
    expect(row('t')?.textContent).not.toContain(t('stats.words.need'));
  });

  it('gives readable words a button to their card and the others none', async () => {
    await show('いえ');
    const vowels = row('vowels');
    const tiles = Array.from(vowels?.querySelectorAll('[data-testid="word-tile"]') ?? []);
    expect(tiles.map((tile) => tile.getAttribute('data-word'))).toContain('いいえ');
    expect(tiles.every((tile) => /^[いえ]+$/.test(tile.getAttribute('data-word') ?? ''))).toBe(
      true,
    );
    // おい needs お: a dim word, not a button.
    expect(tiles.map((tile) => tile.getAttribute('data-word'))).not.toContain('おい');
    expect(vowels?.textContent).toContain(' おい ');
    const first = tiles[0];
    if (!(first instanceof HTMLButtonElement)) throw new Error('no tile');
    await act(() => {
      first.click();
    });
    expect(wordCard.value?.id).toBe(`w:hiragana:${first.dataset['word'] ?? ''}`);
  });

  it('shows both numbers of every row and names the row with them', async () => {
    await show('からき');
    const name = (id: string) => toggle(id)?.getAttribute('aria-label') ?? '';
    const numbers = (id: string) => row(id)?.querySelector('.nk-wl__nums')?.textContent;
    expect(name('k')).toMatch(/^the k row: \d+ words, \d+ you can read$/);
    expect(name('vowels')).toMatch(/^the vowels: \d+ words, 0 you can read$/);
    // A row not started reads 0 of its words.
    const index = await loadWordIndex('hiragana');
    const words = index.byRow.get('hiragana:m')?.length ?? 0;
    expect(numbers('m')).toBe(`0/${words}`);
    expect(name('m')).toBe(`the m row: ${words} words, 0 you can read`);
    for (const element of container.querySelectorAll('[data-testid="word-row"]')) {
      expect(element.querySelector('.nk-wl__nums')?.textContent).toMatch(/^\d+\/\d+$/);
    }
  });

  it('puts the words that wait for a rule under their own caption, before the rest', async () => {
    const all = chartRows('hiragana').flatMap((entry) =>
      entry.kana.filter((char) => char !== null),
    );
    await show(all);
    await unfoldAll();
    const waiting = () =>
      Array.from(container.querySelectorAll('[data-testid="word-row"] p')).find((p) =>
        p.textContent.startsWith('need the rule of'),
      );
    expect(waiting()?.textContent).toBe('need the rule of っ or ー');
    expect(
      Array.from(waiting()?.querySelectorAll('[lang="ja"]') ?? [], (m) => m.textContent),
    ).toEqual(['っ', 'ー']);
    expect(container.textContent).not.toContain(t('stats.words.need'));
  });

  it('names the small tsu of katakana in the caption', async () => {
    const all = chartRows('katakana').flatMap((entry) =>
      entry.kana.filter((char) => char !== null),
    );
    const { stats } = foldLog(
      all.map((char, n) => intro(`katakana:${char}`, { at: n * 1000, n: n + 1 })),
      { stats: true },
    );
    if (stats === null) throw new Error('no statistics');
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      render(
        <WordList stats={stats} track="katakana" focus={false} onFocused={() => undefined} />,
        container,
      );
      await loadWordIndex('katakana');
    });
    await unfoldAll();
    expect(container.textContent).toContain('need the rule of ッ or ー');
  });

  it('keeps the rows the learner folded and unfolded while the tab lives', async () => {
    await show('あいか');
    for (const id of ['k', 't']) {
      const button = toggle(id);
      if (!(button instanceof HTMLButtonElement)) throw new Error('no row button');
      await act(() => {
        button.click();
      });
    }
    render(null, container);
    container.remove();
    await show('あいか');
    expect(toggle('k')?.getAttribute('aria-expanded')).toBe('false');
    expect(toggle('t')?.getAttribute('aria-expanded')).toBe('true');
    // A row without a choice follows the rule of the last 2 started rows.
    expect(toggle('vowels')?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('s')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves the focus where the learner has moved it while the words loaded', async () => {
    const elsewhere = document.createElement('button');
    document.body.appendChild(elsewhere);
    elsewhere.focus();
    const onFocused = vi.fn<() => undefined>();
    await show('あ', true, onFocused);
    await vi.waitFor(() => {
      expect(onFocused).toHaveBeenCalledOnce();
    });
    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it('keeps the rows unfolded that started so when a later kana arrives', async () => {
    await show('あいか');
    await act(() => {
      render(
        <WordList
          stats={statsOf('あいかさた')}
          track="hiragana"
          focus={false}
          onFocused={() => undefined}
        />,
        container,
      );
    });
    expect(toggle('vowels')?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('k')?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('t')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('gives its heading the focus when the list was asked for', async () => {
    const onFocused = vi.fn<() => undefined>();
    await show('あ', true, onFocused);
    const heading = container.querySelector('h2');
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
    expect(heading?.textContent).toBe(t('stats.words.title'));
    expect(container.querySelector('section')?.getAttribute('aria-labelledby')).toBe(heading?.id);
    expect(onFocused).toHaveBeenCalledOnce();
  });
});
