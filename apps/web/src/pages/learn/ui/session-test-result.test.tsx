// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, createRef } from 'preact';
import { act } from 'preact/test-utils';
import type { LearnView } from '@nekotype/model';
import { loadDictionaryPart, t } from '@/shared/i18n';
import { loadWordIndex, readableWords } from '@/entities/prompt';
import { key, learnedEvents, viewOfEvents } from '../lib/test-util';
import type { TestResult } from '../lib/test-result';
import { TestResultScreen } from './session-test-result';

// The result's strings are the session's; its table's are the `progress` part (`loadTestRuntime`).
await loadDictionaryPart('session');
await loadDictionaryPart('progress');

const VOWELS = ['あ', 'い', 'う', 'え', 'お'];
/** A test that checked every row it had to: nothing to continue. */
const ENDED = { continueFrom: null, left: false, missed: [] } as const;
const START = new Date(2026, 4, 1, 12).getTime();

const vowelsLearned = (): LearnView =>
  viewOfEvents(VOWELS.flatMap((kana, i) => learnedEvents(kana, START + i * 3_600_000)));

describe('the test result screen (decision 184)', () => {
  let container: HTMLDivElement;

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  async function mount(result: TestResult, view: LearnView | null, onHome = vi.fn()) {
    const onContinue = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    const ref = createRef<HTMLInputElement>();
    await act(() => {
      render(
        <>
          <input ref={ref} />
          <TestResultScreen
            result={result}
            view={view}
            onHome={onHome}
            onContinue={onContinue}
            inputRef={ref}
          />
        </>,
        container,
      );
    });
    return { onHome, onContinue, input: ref.current };
  }

  it('gives the placed kana, the row learning starts from, the reviews and the table', async () => {
    await mount(
      { track: 'hiragana', placed: VOWELS.map(key), total: 5, next: 'hiragana:k', ...ENDED },
      vowelsLearned(),
    );
    expect(container.querySelector('h1')?.textContent).toBe(
      t('test.result.title', { track: t('learn.track.hiragana') }),
    );
    expect(container.querySelector('[data-testid="test-result-count"]')?.textContent).toBe(
      '5 kana',
    );
    expect(container.querySelector('[data-testid="test-result-start"]')?.textContent).toBe(
      t('test.result.fromRow', { head: 'k' }),
    );
    expect(container.textContent).toContain(t('test.result.reviews'));
    // The table: the placed kana learned and the k row's head marked, with no caret (decision 214).
    const cells = [...container.querySelectorAll('[data-testid="kana-cell"]')];
    const learned = cells.filter((cell) => cell.getAttribute('data-state') === 'learned');
    expect(learned.map((cell) => cell.getAttribute('data-kana'))).toEqual(VOWELS);
    expect(cells.find((cell) => cell.getAttribute('data-kana') === 'か')?.children).toHaveLength(0);
    expect(container.querySelectorAll('.nk-chart__head.is-start')).toHaveLength(1);
  });

  it('shows one number after a first test, and no kana left out (decision 220)', async () => {
    await mount(
      { track: 'hiragana', placed: VOWELS.map(key), total: 5, next: 'hiragana:k', ...ENDED },
      vowelsLearned(),
    );
    expect(container.querySelector('[data-testid="test-result-in-test"]')).toBeNull();
    expect(container.querySelector('[data-testid="test-result-missed"]')).toBeNull();
  });

  it.each([2, 0])(
    'gives the total of the track and the %i kana of a continued test (decision 220)',
    async (count) => {
      await mount(
        {
          track: 'hiragana',
          placed: VOWELS.slice(0, count).map(key),
          total: 5,
          next: 'hiragana:k',
          ...ENDED,
          missed: [key('し'), key('つ')],
        },
        vowelsLearned(),
      );
      expect(container.querySelector('[data-testid="test-result-count"]')?.textContent).toBe(
        '5 kana',
      );
      expect(container.querySelector('[data-testid="test-result-in-test"]')?.textContent).toBe(
        `${String(count)} in this test`,
      );
      expect(container.querySelector('[data-testid="test-result-missed"]')?.textContent).toBe(
        'Not counted: し つ',
      );
      expect(container.querySelector('[data-testid="kana-chart"]')).not.toBeNull();
    },
  );

  it('names the words of its track that can be read (decision 200)', async () => {
    const view = vowelsLearned();
    const count = readableWords(await loadWordIndex('hiragana'), view.stats).length;
    expect(count).toBeGreaterThan(0);
    await mount(
      { track: 'hiragana', placed: VOWELS.map(key), total: 5, next: 'hiragana:k', ...ENDED },
      view,
    );
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="test-result-words"]')?.textContent).toBe(
        `${String(count)} words`,
      );
    });
  });

  it('has no figure of words with none to read', async () => {
    await mount(
      { track: 'hiragana', placed: [key('あ')], total: 1, next: 'hiragana:k', ...ENDED },
      viewOfEvents([]),
    );
    await act(async () => {
      await loadWordIndex('hiragana');
    });
    expect(container.querySelector('[data-testid="test-result-words"]')).toBeNull();
  });

  it('says so when nothing was placed, with no table and no line on reviews', async () => {
    await mount(
      { track: 'hiragana', placed: [], total: 0, next: 'hiragana:vowels', ...ENDED },
      null,
    );
    expect(container.querySelector('[data-testid="test-result-none"]')?.textContent).toBe(
      `${t('test.result.none')} ${t('test.result.startsFrom', { from: t('test.result.fromVowels') })}`,
    );
    expect(container.querySelector('[data-testid="kana-chart"]')).toBeNull();
    expect(container.textContent).not.toContain(t('test.result.reviews'));
  });

  it('says every kana is learned when the track has none left', async () => {
    await mount({ track: 'katakana', placed: [key('あ')], total: 1, next: null, ...ENDED }, null);
    expect(container.querySelector('[data-testid="test-result-start"]')?.textContent).toBe(
      t('test.result.all.katakana'),
    );
  });

  it.each([
    [false, 'test.result.stopped'],
    [true, 'test.result.left'],
  ] as const)('names the rows not checked and offers them (left: %s)', async (left, line) => {
    const { onContinue } = await mount(
      {
        track: 'hiragana',
        placed: [],
        total: 0,
        missed: [],
        next: 'hiragana:s',
        continueFrom: 'hiragana:m',
        left,
      },
      null,
    );
    expect(container.querySelector('[data-testid="test-result-unchecked"]')?.textContent).toBe(
      t(line, { head: 'm' }),
    );
    const more = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === t('test.result.continue', { head: 'm' }),
    );
    more?.click();
    expect(onContinue).toHaveBeenCalledWith('hiragana:m');
  });

  it('offers nothing to continue once the rows are checked', async () => {
    await mount(
      { track: 'hiragana', placed: [], total: 0, next: 'hiragana:vowels', ...ENDED },
      null,
    );
    expect(container.querySelector('[data-testid="test-result-unchecked"]')).toBeNull();
    expect(container.querySelectorAll('button')).toHaveLength(1);
  });

  it('goes home on Enter and on its button', async () => {
    const { onHome, input } = await mount(
      { track: 'hiragana', placed: [], total: 0, next: 'hiragana:vowels', ...ENDED },
      null,
    );
    input?.focus();
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onHome).toHaveBeenCalledTimes(1);
    const home = [...container.querySelectorAll('button')].find((button) =>
      button.textContent.includes(t('test.result.home')),
    );
    home?.click();
    expect(onHome).toHaveBeenCalledTimes(2);
  });
});
