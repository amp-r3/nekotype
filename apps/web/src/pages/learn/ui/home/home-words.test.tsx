// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readableFrom } from '@nekotype/model';
import type { LearnView, LogStats, RowId } from '@nekotype/model';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { wordListRequest, takeWordListRequest } from '@/entities/learn';
import type { StrongerState } from '@/entities/learn';
import { loadWordIndex, loadWordSet, readableWords, WORDS_COUNT_FROM } from '@/entities/prompt';
import type { IndexedWord, WordIndex } from '@/entities/prompt';
import { wordCard, closeWordCard } from '@/features/word-card';
import { viewOfEvents } from '../../lib/test-util';
import { HomeForecast } from './panels/home-forecast';
import { HomePath } from './panels/home-path';
import { HomeSuggestWords } from './panels/home-suggest-words';
import { HomeWords } from './panels/home-words';

await loadDictionaryPart('home');
const hiragana = await loadWordIndex('hiragana');
const katakana = await loadWordIndex('katakana');

const NONE_HELD: ReadonlySet<string> = new Set();
const READY: StrongerState = { kind: 'ready', kana: [] };

/** A view whose statistics hold the kana and rules of `words`, each word later than the one before. */
function viewWith(words: readonly IndexedWord[]): LearnView {
  const introOrder = new Map<Parameters<LogStats['introOrder']['get']>[0], number>();
  words.forEach((word, at) => {
    for (const k of [...word.entry.keys, ...word.entry.rules]) {
      if (!introOrder.has(k)) introOrder.set(k, at + 1);
    }
  });
  const view = viewOfEvents([]);
  return { ...view, stats: { ...view.stats, introOrder } };
}

let container: HTMLDivElement;

async function mount(node: preact.VNode): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(() => {
    render(node, container);
  });
}

afterEach(async () => {
  render(null, container);
  container.remove();
  takeWordListRequest();
  closeWordCard();
  await setLocale('en');
});

const block = (): Element | null => container.querySelector('[data-testid="home-words"]');
const tiles = (): string[] =>
  Array.from(
    container.querySelectorAll('[data-testid="word-tile"]'),
    (tile) => tile.getAttribute('data-word') ?? '',
  );
const moreButton = (): HTMLButtonElement | undefined =>
  Array.from(container.querySelectorAll('button')).find(
    (button) => button.getAttribute('data-testid') !== 'word-tile',
  );

describe('home: the words the learner can read', () => {
  // Enough kana and rules for more words than a list shows, in two waves.
  const some = viewWith(hiragana.words.slice(0, 30));

  it.each<[string, LearnView, StrongerState]>([
    ['while "since the last session" is pending', some, { kind: 'pending' }],
    ['with no readable word', viewWith([]), READY],
  ])('is not there %s', async (_name, view, since) => {
    await mount(<HomeWords view={view} track="hiragana" since={since} held={NONE_HELD} />);
    expect(block()).toBeNull();
  });

  it('lists the 12 latest words, and `and N more` asks "Progress" for the track', async () => {
    const readable = readableWords(hiragana, some.stats);
    expect(readable.length).toBeGreaterThan(12);
    await mount(<HomeWords view={some} track="hiragana" since={READY} held={NONE_HELD} />);
    await vi.waitFor(() => {
      expect(block()).not.toBeNull();
    });
    expect(tiles()).toEqual(readable.slice(0, 12).map((word) => word.text));
    expect(container.querySelector('h2')?.textContent).toBe(
      `words you can read now ${String(readable.length)}`,
    );
    const more = moreButton();
    expect(more?.textContent).toBe(`and ${String(readable.length - 12)} more`);
    await act(() => more?.click());
    expect(wordListRequest.value).toBe('hiragana');
    expect(window.location.pathname).toBe('/progress');
  });

  it('shows with no session yet, as after a placement test', async () => {
    await mount(
      <HomeWords view={some} track="hiragana" since={{ kind: 'first' }} held={NONE_HELD} />,
    );
    await vi.waitFor(() => {
      expect(tiles()).toHaveLength(12);
    });
  });

  it('opens the card of a word', async () => {
    await mount(<HomeWords view={some} track="hiragana" since={READY} held={NONE_HELD} />);
    await vi.waitFor(() => {
      expect(block()).not.toBeNull();
    });
    await act(() => container.querySelector<HTMLElement>('[data-testid="word-tile"]')?.click());
    expect(wordCard.value).toEqual({
      track: 'hiragana',
      id: readableWords(hiragana, some.stats)[0]?.id,
    });
  });

  it('stays while "since the last session" computes again, but not on another track', async () => {
    await mount(<HomeWords view={some} track="hiragana" since={READY} held={NONE_HELD} />);
    await vi.waitFor(() => {
      expect(block()).not.toBeNull();
    });
    const first = container.querySelector('[data-testid="word-tile"]');
    await act(() => {
      render(
        <HomeWords view={some} track="hiragana" since={{ kind: 'pending' }} held={NONE_HELD} />,
        container,
      );
    });
    expect(container.querySelector('[data-testid="word-tile"]')).toBe(first);
    await act(() => {
      render(
        <HomeWords view={some} track="katakana" since={{ kind: 'pending' }} held={NONE_HELD} />,
        container,
      );
    });
    expect(block()).toBeNull();
  });

  it('has no `and N more` under 12 words or fewer', async () => {
    const few = viewWith(
      hiragana.words.filter((word) => word.entry.rules.length === 0).slice(0, 1),
    );
    const count = readableWords(hiragana, few.stats).length;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(12);
    await mount(<HomeWords view={few} track="hiragana" since={READY} held={NONE_HELD} />);
    await vi.waitFor(() => {
      expect(tiles()).toHaveLength(count);
    });
    expect(moreButton()).toBeUndefined();
  });

  it('leaves the words being learned or due out of the tiles, and counts them (decision 237)', async () => {
    const readable = readableWords(hiragana, some.stats);
    const held = new Set(readable.slice(0, 3).map((word) => word.text));
    await mount(<HomeWords view={some} track="hiragana" since={READY} held={held} />);
    await vi.waitFor(() => {
      expect(block()).not.toBeNull();
    });
    expect(tiles()).toEqual(readable.slice(3, 15).map((word) => word.text));
    expect(container.querySelector('h2 span')?.textContent).toBe(String(readable.length));
    expect(moreButton()?.textContent).toBe(`and ${String(readable.length - 12)} more`);
    // Until it is known which they are, and with no tile left, there is no block.
    for (const each of [null, new Set(readable.map((word) => word.text))]) {
      await act(() => {
        render(<HomeWords view={some} track="hiragana" since={READY} held={each} />, container);
      });
      expect(block()).toBeNull();
    }
  });

  it('says so when every word of the track can be read, with the number grouped', async () => {
    const all = viewWith(hiragana.words);
    await mount(<HomeWords view={all} track="hiragana" since={READY} held={NONE_HELD} />);
    await vi.waitFor(() => {
      expect(block()).not.toBeNull();
    });
    expect(moreButton()).toBeUndefined();
    expect(block()?.textContent).toContain('you can read every hiragana word');
    expect(container.querySelector('h2 span')?.textContent).toBe(
      new Intl.NumberFormat('en').format(hiragana.words.length),
    );
  });
});

/** The rows of an index that open at least, or fewer than, the number of words shown. */
function rowOf(index: WordIndex, shown: boolean): RowId {
  for (const [row, words] of index.byRow) {
    if (!row.endsWith(':vowels') && words.length >= WORDS_COUNT_FROM === shown) return row;
  }
  throw new Error('no such row');
}

describe('home: what a row or katakana opens', () => {
  const ready = (row: RowId, stats: LogStats = viewOfEvents([]).stats): preact.VNode => (
    <HomeForecast
      stats={stats}
      track="hiragana"
      state={{
        kind: 'ready',
        forecast: { row, low: 2, median: 3, high: 4, raw: 3, basis: 'corrected' },
      }}
    />
  );
  const line = (): string =>
    container.querySelector('[data-testid="home-forecast"] p')?.textContent ?? '';

  it('the forecast names the unread words of its row from 20 on', async () => {
    const row = rowOf(hiragana, true);
    await mount(ready(row));
    const count = hiragana.byRow.get(row)?.length ?? 0;
    await vi.waitFor(() => {
      expect(line()).toMatch(new RegExp(`2–4 sessions, and with it ${String(count)} new words?$`));
    });
  });

  it('counts only the words the learner cannot read yet', async () => {
    const row = rowOf(hiragana, true);
    const words = hiragana.byRow.get(row) ?? [];
    const some = viewWith(words.slice(0, 1)).stats;
    const unread = words.filter((word) => readableFrom(some, word.entry) === null).length;
    expect(unread).toBeLessThan(words.length);
    expect(unread).toBeGreaterThanOrEqual(WORDS_COUNT_FROM);
    await mount(ready(row, some));
    await vi.waitFor(() => {
      expect(line()).toContain(`, and with it ${String(unread)} new word`);
    });

    // Enough of them read, and fewer than 20 are left: no number.
    const most = viewWith(words.slice(0, words.length - 1)).stats;
    await act(() => {
      render(ready(row, most), container);
    });
    expect(line()).toMatch(/2–4 sessions$/);
  });

  it('names none below 20', async () => {
    await mount(ready(rowOf(hiragana, false)));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(line()).toMatch(/2–4 sessions$/);
  });

  it('a row without a forecast names its words too', async () => {
    const row = rowOf(hiragana, true);
    await mount(
      <HomeForecast
        track="hiragana"
        stats={viewOfEvents([]).stats}
        state={{ kind: 'beyond', row }}
      />,
    );
    await vi.waitFor(() => {
      expect(line()).toMatch(/row yet · it opens \d+ new words?$/);
    });
  });

  it('reads in Russian with the right plural', async () => {
    await setLocale('ru');
    await mount(ready(rowOf(hiragana, true)));
    await vi.waitFor(() => {
      expect(line()).toMatch(/, а с ним \d+ (новое слово|новых слова|новых слов)$/);
    });
  });

  // `opensText` has no wording for the vowels: their rows never reach the number that shows.
  it('the vowels open fewer words than a shown number', () => {
    for (const index of [hiragana, katakana]) {
      expect(index.byRow.get(`${index.track}:vowels`)?.length ?? 0).toBeLessThan(WORDS_COUNT_FROM);
    }
  });

  it('the katakana suggestion ends with the words katakana opens', async () => {
    const { set } = await loadWordSet();
    const learn = set.words.filter((word) => word.entry.track === 'katakana').length;
    await mount(<HomeSuggestWords />);
    await vi.waitFor(() => {
      expect(container.textContent).toBe(
        ` Katakana opens ${String(katakana.words.length)} words, ${String(learn)} of them to learn.`,
      );
    });
  });

  it('the path shows no number of words', async () => {
    await mount(<HomePath view={viewOfEvents([])} track="hiragana" />);
    expect(container.textContent).not.toMatch(/words?/);
  });
});
