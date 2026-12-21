// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readableFrom } from '@nekotype/model';
import type { LogStats, RowId } from '@nekotype/model';
import { loadDictionaryPart, setLocale } from '@/shared/i18n';
import { takeWordListRequest, wordListRequest } from '@/entities/learn';
import type { ForecastState, ShownForecast } from '@/entities/learn';
import { loadWordIndex, readableWords, WORDS_COUNT_FROM } from '@/entities/prompt';
import type * as prompt from '@/entities/prompt';
import type { IndexedWord, WordIndex } from '@/entities/prompt';
import { closeWordCard, wordCard } from '@/features/word-card';
import { viewOfEvents } from '../lib/test-util';
import type { ForecastChange, SessionSummary } from '../lib/summary';
import { SummaryPanel } from './summary-panel';

// The loads of the panel, to see which track it asks for.
const loads = vi.hoisted((): string[] => []);
vi.mock('@/entities/prompt', async (importOriginal) => {
  const real = await importOriginal<typeof prompt>();
  return {
    ...real,
    loadWordIndex: (track: Parameters<typeof real.loadWordIndex>[0]) => {
      loads.push(track);
      return real.loadWordIndex(track);
    },
  };
});

await loadDictionaryPart('home');
await loadDictionaryPart('session');
const hiragana = await loadWordIndex('hiragana');
const katakana = await loadWordIndex('katakana');

/** Statistics that hold the kana and rules of `words`, each word later than the one before. */
function statsWith(words: readonly IndexedWord[]): LogStats {
  const introOrder = new Map<Parameters<LogStats['introOrder']['get']>[0], number>();
  words.forEach((word, at) => {
    for (const k of [...word.entry.keys, ...word.entry.rules]) {
      if (!introOrder.has(k)) introOrder.set(k, at + 1);
    }
  });
  return { ...viewOfEvents([]).stats, introOrder };
}

const summaryOf = (before: LogStats, after: LogStats): SessionSummary => ({
  introduced: [],
  learned: [],
  faster: [],
  slower: [],
  mixups: [],
  errors: [],
  states: new Map(),
  stats: { before, after },
});

const statsOf = (summary: SessionSummary): readonly [LogStats, LogStats] => {
  if (summary.stats === null) throw new Error('no statistics');
  return [summary.stats.before, summary.stats.after];
};

const newWords = (index: WordIndex, before: LogStats, after: LogStats): readonly string[] => {
  const had = new Set(readableWords(index, before).map((word) => word.id));
  return readableWords(index, after)
    .filter((word) => !had.has(word.id))
    .map((word) => word.text);
};

const NO_CHANGE: ForecastChange = { before: null, after: { kind: 'complete' } };

let container: HTMLDivElement;

async function mount(
  summary: SessionSummary,
  change: ForecastChange = NO_CHANGE,
  track: 'hiragana' | 'katakana' = 'hiragana',
): Promise<void> {
  loads.length = 0;
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(() => {
    render(
      <SummaryPanel summary={summary} change={change} track={track} onOpen={vi.fn()} />,
      container,
    );
  });
}

afterEach(async () => {
  render(null, container);
  container.remove();
  takeWordListRequest();
  closeWordCard();
  await setLocale('en');
});

const section = (): Element | null => container.querySelector('[data-testid="summary-words"]');
const group = (track: string): Element | null => container.querySelector(`[data-track="${track}"]`);
const tilesOf = (within: Element | null): string[] =>
  Array.from(
    within?.querySelectorAll('[data-testid="word-tile"]') ?? [],
    (tile) => tile.getAttribute('data-word') ?? '',
  );
const moreOf = (within: Element | null): HTMLButtonElement | undefined =>
  Array.from(within?.querySelectorAll('button') ?? []).find(
    (button) => button.getAttribute('data-testid') !== 'word-tile',
  );

describe('summary: the words the session made readable (decision 199)', () => {
  const before = statsWith(hiragana.words.slice(0, 10));
  const both = statsWith([...hiragana.words.slice(0, 30), ...katakana.words.slice(0, 30)]);

  it('lists those readable after and not before, by track, the session’s first', async () => {
    await mount(summaryOf(before, both), NO_CHANGE, 'katakana');
    const expected = {
      katakana: newWords(katakana, before, both),
      hiragana: newWords(hiragana, before, both),
    };
    await vi.waitFor(() => {
      expect(tilesOf(group('hiragana'))).toEqual(expected.hiragana.slice(0, 12));
      expect(tilesOf(group('katakana'))).toEqual(expected.katakana.slice(0, 12));
    });
    expect(expected.hiragana.length).toBeGreaterThan(12);
    expect(Array.from(container.querySelectorAll('h3'), (h) => h.textContent)).toEqual([
      'katakana',
      'hiragana',
    ]);
    // Each track's `and N more` asks "Progress" for that track.
    for (const track of ['hiragana', 'katakana'] as const) {
      const more = moreOf(group(track));
      expect(more?.textContent).toBe(`and ${String(expected[track].length - 12)} more`);
      await act(() => more?.click());
      expect(wordListRequest.value).toBe(track);
    }
    expect(window.location.pathname).toBe('/progress');
  });

  it('opens the card of a word', async () => {
    await mount(summaryOf(before, both));
    await vi.waitFor(() => {
      expect(section()).not.toBeNull();
    });
    await act(() => container.querySelector<HTMLElement>('[data-testid="word-tile"]')?.click());
    expect(wordCard.value?.track).toBe('hiragana');
  });

  it('loads the other track only when one of its kana or a rule entered', async () => {
    const own = statsWith(hiragana.words.filter((w) => w.entry.rules.length === 0).slice(0, 30));
    await mount(summaryOf(statsWith([]), own));
    await vi.waitFor(() => {
      expect(section()).not.toBeNull();
    });
    expect(loads).toEqual(['hiragana']);
    // One track: no caption.
    expect(container.querySelector('h3')).toBeNull();
    render(null, container);
    container.remove();

    const rule = {
      ...own,
      introOrder: new Map([...own.introOrder, ['rule:sokuon', 99] as const]),
    };
    await mount(summaryOf(own, rule));
    await vi.waitFor(() => {
      expect(loads).toEqual(['hiragana', 'katakana']);
    });
  });

  it('has no section when no word became readable', async () => {
    await mount(summaryOf(both, both));
    await act(async () => {
      await loadWordIndex('hiragana');
    });
    expect(section()).toBeNull();
    expect(container.textContent).toContain('no changes in this session');
  });
});

describe('summary: the words a row opens', () => {
  const shown = (row: RowId): ShownForecast => ({
    row,
    low: 1,
    median: 1,
    high: 2,
    raw: 1,
    basis: 'corrected',
  });
  const after: ForecastState = { kind: 'beyond', row: 'hiragana:y' };
  const opened = (): string =>
    container.querySelector('[data-testid="summary-forecast-opened"]')?.textContent ?? '';
  const rowWords = (row: RowId): readonly IndexedWord[] => hiragana.byRow.get(row) ?? [];
  const count = (row: RowId): number => rowWords(row).length;
  /** A session that made the words of `row` readable, `known` of them readable before it. */
  const opening = (row: RowId, known = 0): SessionSummary =>
    summaryOf(statsWith(rowWords(row).slice(0, known)), statsWith(rowWords(row)));

  it('names them on the line of the opened row', async () => {
    expect(count('hiragana:r')).toBeGreaterThanOrEqual(WORDS_COUNT_FROM);
    await mount(opening('hiragana:r'), { before: shown('hiragana:r'), after });
    await vi.waitFor(() => {
      expect(opened()).toBe(
        `the r row is fully open, and with it ${String(count('hiragana:r'))} new words`,
      );
    });
  });

  it('counts only the words the session made readable', async () => {
    const summary = opening('hiragana:r', 1);
    const made = newWords(hiragana, ...statsOf(summary)).length;
    const inRow = rowWords('hiragana:r').filter(
      (word) => readableFrom(statsOf(summary)[0], word.entry) === null,
    ).length;
    expect(inRow).toBeLessThan(count('hiragana:r'));
    expect(inRow).toBeGreaterThanOrEqual(WORDS_COUNT_FROM);
    expect(made).toBeGreaterThanOrEqual(inRow);
    await mount(summary, { before: shown('hiragana:r'), after });
    await vi.waitFor(() => {
      expect(opened()).toContain(`, and with it ${String(inRow)} new word`);
    });
  });

  it('names none below 20', async () => {
    expect(count('hiragana:vowels')).toBeLessThan(WORDS_COUNT_FROM);
    await mount(opening('hiragana:vowels'), { before: shown('hiragana:vowels'), after });
    await act(async () => {
      await loadWordIndex('hiragana');
    });
    expect(opened()).toBe('all the vowels are open');
  });
});
