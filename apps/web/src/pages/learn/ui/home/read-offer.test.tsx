// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { WORDS_START } from '@nekotype/model';
import type { LearnView, LogStats } from '@nekotype/model';
import { loadDictionaryPart } from '@/shared/i18n';
import { loadWordIndex, readableWords } from '@/entities/prompt';
import type { IndexedWord } from '@/entities/prompt';
import { viewOfEvents } from '../../lib/test-util';
import { HomeAction } from './home-action';
import { ReadOffer } from './panels/read-offer';

await loadDictionaryPart('home');
const hiragana = await loadWordIndex('hiragana');
const katakana = await loadWordIndex('katakana');

/** A view in which exactly the kana and rules of `words` are introduced. */
function viewWith(words: readonly IndexedWord[]): LearnView {
  const introOrder = new Map<Parameters<LogStats['introOrder']['get']>[0], number>();
  const introduced = { hiragana: 0, katakana: 0 };
  for (const { entry } of words) {
    for (const k of [...entry.keys, ...entry.rules]) {
      if (introOrder.has(k)) continue;
      introOrder.set(k, introOrder.size + 1);
      if (k.startsWith('hiragana:')) introduced.hiragana += 1;
      if (k.startsWith('katakana:')) introduced.katakana += 1;
    }
  }
  const view = viewOfEvents([]);
  return { ...view, introduced, stats: { ...view.stats, introOrder } };
}

const readable = (view: LearnView): number =>
  readableWords(hiragana, view.stats).length + readableWords(katakana, view.stats).length;

/** The view of the first words of `index` that makes at least `count` words readable. */
function upTo(words: readonly IndexedWord[], count: number): LearnView {
  for (let n = 1; n <= words.length; n++) {
    const view = viewWith(words.slice(0, n));
    if (readable(view) >= count) return view;
  }
  throw new Error('too few words');
}

let container: HTMLDivElement;

async function mount(node: preact.VNode): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(node, container);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

afterEach(() => {
  render(null, container);
  container.remove();
});

const buttons = (): string[] =>
  Array.from(container.querySelectorAll('button')).map((button) => button.textContent);

describe('home: the offer to read words (P12 plan, D10; decision 198)', () => {
  it('shows from WORDS_START readable words and starts the reading', async () => {
    const view = upTo(hiragana.words, WORDS_START);
    const onRead = vi.fn();
    await mount(<ReadOffer view={view} onRead={onRead} />);
    expect(buttons()).toEqual(['read words']);
    await act(() => container.querySelector('button')?.click());
    expect(onRead).toHaveBeenCalledOnce();
  });

  it('does not show below it', async () => {
    const few = [...Array(hiragana.words.length).keys()]
      .map((n) => viewWith(hiragana.words.slice(0, n + 1)))
      .filter((view) => readable(view) < WORDS_START)
      .at(-1);
    if (few === undefined) throw new Error('no view');
    expect(readable(few)).toBeGreaterThan(0);
    await mount(<ReadOffer view={few} onRead={() => undefined} />);
    expect(buttons()).toEqual([]);
  });

  it('counts the words of both tracks together', async () => {
    const half = Math.ceil(WORDS_START / 2);
    const one = upTo(hiragana.words, half);
    const other = upTo(katakana.words, half);
    expect(readable(one)).toBeLessThan(WORDS_START);
    expect(readable(other)).toBeLessThan(WORDS_START);
    const both: LearnView = {
      ...one,
      introduced: {
        hiragana: one.introduced.hiragana,
        katakana: other.introduced.katakana,
      },
      stats: {
        ...one.stats,
        introOrder: new Map([...one.stats.introOrder, ...other.stats.introOrder]),
      },
    };
    await mount(<ReadOffer view={both} onRead={() => undefined} />);
    expect(buttons()).toEqual(['read words']);
  });

  const action = (kind: 'none' | 'review', suggest: boolean): preact.VNode => (
    <HomeAction
      reason={kind === 'none' ? { kind, nextAt: Date.now() + 1e8 } : { kind, due: 2 }}
      outline={null}
      track="hiragana"
      canStart={kind !== 'none'}
      suggest={suggest}
      suggestNote={null}
      readOffer={<button type="button">read words</button>}
      now={Date.now()}
      onStart={() => undefined}
      onSuggest={() => undefined}
      continueRef={{ current: null }}
      suggestRef={{ current: null }}
    />
  );

  it('stands in the place of continue only with nothing to do, after `start katakana`', async () => {
    await mount(action('none', false));
    expect(buttons()).toEqual(['read words']);
    render(action('none', true), container);
    expect(buttons()).toEqual(['start katakana', 'read words']);
    render(action('review', true), container);
    expect(buttons()).toEqual(['start katakana', 'continueenter']);
  });
});
