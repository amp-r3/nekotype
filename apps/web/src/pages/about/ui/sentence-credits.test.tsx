// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { loadSentences } from '@/entities/prompt';
import type * as prompt from '@/entities/prompt';
import type { Sentence } from '@/entities/prompt';
import { t, loadDictionaryPart } from '@/shared/i18n';
import { SentenceCredits } from './sentence-credits';

vi.mock('@/entities/prompt', () => ({ loadSentences: vi.fn() }));
const load = vi.mocked(loadSentences);

await loadDictionaryPart('about');

const real = await vi
  .importActual<typeof prompt>('@/entities/prompt')
  .then((module) => module.loadSentences());

describe('credits of the sentences', () => {
  const container = document.createElement('div');

  beforeEach(async () => {
    load.mockReset();
    load.mockResolvedValue(real);
    document.body.append(container);
    await act(() => {
      render(<SentenceCredits />, container);
    });
  });

  afterEach(() => {
    render(null, container);
    container.remove();
  });

  const press = async (label: string): Promise<void> => {
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === label);
    expect(button).toBeDefined();
    await act(async () => {
      button?.click();
      await vi.dynamicImportSettled();
    });
  };
  const rows = (): Element[] => [...container.querySelectorAll('[data-testid="credit-row"]')];
  const number = (row: Element): number => Number(row.querySelector('a')?.textContent.slice(1));
  const disabled = (): boolean[] =>
    [...container.querySelectorAll('button')].map((b) => b.disabled);
  const range = (from: number, to: number): string =>
    t('about.credits.range', { from, to, total: real.length });

  /** What a row must show of its sentence. */
  const expected = ({ id, text, author, translators }: Sentence): string =>
    [
      text,
      `#${String(id)}`,
      `${t('about.credits.author')} ${author}`,
      translators.en === undefined ? '' : `${t('about.credits.english')} ${translators.en}`,
      translators.ru === undefined ? '' : `${t('about.credits.russian')} ${translators.ru}`,
    ].join('');

  it('asks for nothing before the list is opened', async () => {
    expect(load).not.toHaveBeenCalled();
    expect(rows()).toEqual([]);
    await press(t('about.credits.show'));
    expect(load).toHaveBeenCalledOnce();
  });

  it('has every sentence once, by number, with its authors and its link', async () => {
    await press(t('about.credits.show'));
    const byId = new Map(real.map((sentence) => [sentence.id, sentence]));
    const seen: number[] = [];
    for (;;) {
      for (const row of rows()) {
        const sentence = byId.get(number(row));
        expect(sentence).toBeDefined();
        if (sentence === undefined) continue;
        expect(row.textContent).toBe(expected(sentence));
        expect(row.querySelector('a')?.getAttribute('href')).toBe(
          `https://tatoeba.org/sentences/show/${String(sentence.id)}`,
        );
        expect(row.querySelector('a')?.getAttribute('aria-label')).toBe(
          `sentence ${String(sentence.id)} at Tatoeba`,
        );
        seen.push(sentence.id);
      }
      if (disabled()[1] === true) break;
      await press(t('about.credits.next'));
    }
    expect(seen).toEqual([...byId.keys()].sort((a, b) => a - b));
  });

  it('turns the pages and stops at both ends', async () => {
    const last = Math.ceil(real.length / 25) - 1;
    await press(t('about.credits.show'));
    expect(container.textContent).toContain(range(1, 25));
    expect(rows()).toHaveLength(25);
    expect(disabled()).toEqual([true, false]);

    await press(t('about.credits.next'));
    expect(container.textContent).toContain(range(26, 50));
    expect(disabled()).toEqual([false, false]);

    for (let page = 1; page < last; page += 1) await press(t('about.credits.next'));
    expect(container.textContent).toContain(range(last * 25 + 1, real.length));
    expect(rows()).toHaveLength(real.length - last * 25);
    expect(disabled()).toEqual([false, true]);

    await press(t('about.credits.previous'));
    expect(container.textContent).toContain(range((last - 1) * 25 + 1, last * 25));
  });

  it('keeps the focus when the pressed button goes away or turns off', async () => {
    const focused = (): string | null | undefined => document.activeElement?.textContent;
    const blur = (): void => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    load.mockRejectedValueOnce(new Error('offline'));
    await press(t('about.credits.show'));
    expect(focused()).toBe(t('about.credits.title'));
    blur();
    await press(t('route.retry'));
    expect(focused()).toBe(t('about.credits.title'));

    const last = Math.ceil(real.length / 25) - 1;
    for (let page = 0; page < last; page += 1) await press(t('about.credits.next'));
    await vi.waitFor(() => {
      expect(focused()).toBe(range(last * 25 + 1, real.length));
    });
    blur();
    // A page in the middle turns nothing off, so the focus is not moved.
    await press(t('about.credits.previous'));
    expect(document.activeElement).toBe(document.body);
  });

  it('shows a failure in its place and tries again', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    await press(t('about.credits.show'));
    expect(container.textContent).toContain(t('route.loadError'));
    await press(t('route.retry'));
    expect(rows()).toHaveLength(25);
  });
});
