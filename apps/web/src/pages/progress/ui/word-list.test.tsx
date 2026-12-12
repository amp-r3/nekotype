// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { foldLog } from '@nekotype/model';
import { intro } from '@nekotype/model/testing';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { loadWordIndex } from '@/entities/prompt';
import { closeWordCard, wordCard } from '@/features/word-card';
import { WordList } from './word-list';

await loadDictionaryPart('progress');
beforeAll(async () => {
  await loadWordIndex('hiragana');
});

function statsOf(chars: string) {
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
  });

  async function show(chars: string, focus = false, onFocused = () => undefined) {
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

  it('names a row with its numbers: all words from 20 on, the readable from the first kana', async () => {
    await show('からき');
    const name = (id: string) => toggle(id)?.getAttribute('aria-label') ?? '';
    // Few words of the k row are readable, and that number shows all the same.
    expect(name('k')).toMatch(/^the k row: \d+ you can read$/);
    expect(name('r')).toMatch(/^the r row: 220 words, \d+ you can read$/);
    expect(name('s')).toMatch(/^the s row(: \d+ words)?$/);
    const index = await loadWordIndex('hiragana');
    const few = [...index.byRow].find(([, words]) => words.length < 20);
    if (few === undefined) throw new Error('no short row');
    expect(name(few[0].replace('hiragana:', ''))).not.toContain(':');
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
