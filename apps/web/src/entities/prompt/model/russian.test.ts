import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '@/shared/i18n';
import { loadWordItems } from './content';
import { createRussianMeanings } from './russian';
import { loadWordSet } from './word-set';

const chunk = (meanings: unknown) => () => Promise.resolve({ default: { meanings } });
const none = chunk({});

afterEach(async () => {
  await setLocale('en');
});

describe('the Russian meanings', () => {
  it('load no chunk in the English interface', () => {
    const hiragana = vi.fn(chunk({ うがい: 'полоскание горла' }));
    const russian = createRussianMeanings({ hiragana, katakana: none });
    expect(russian.want('hiragana')).toBeNull();
    expect(hiragana).not.toHaveBeenCalled();
    expect(russian.meanings.value.size).toBe(0);
  });

  it('are there once asked for in the Russian interface, each chunk asked for once', async () => {
    await setLocale('ru');
    const hiragana = vi.fn(chunk({ うがい: 'полоскание горла' }));
    const katakana = vi.fn(chunk({ アイコン: 'значок' }));
    const russian = createRussianMeanings({ hiragana, katakana });
    await russian.want('hiragana');
    expect(katakana).not.toHaveBeenCalled();
    expect(russian.want('hiragana')).toBeNull();
    await russian.want('katakana');
    expect(hiragana).toHaveBeenCalledTimes(1);
    expect(russian.meanings.value.get('うがい')).toBe('полоскание горла');
    expect(russian.meanings.value.get('アイコン')).toBe('значок');
  });

  it('come for the tracks asked for before when the language changes', async () => {
    const katakana = vi.fn(none);
    const russian = createRussianMeanings({ hiragana: chunk({ うがい: 'x' }), katakana });
    expect(russian.want('hiragana')).toBeNull();
    await setLocale('ru');
    await vi.waitFor(() => {
      expect(russian.meanings.value.get('うがい')).toBe('x');
    });
    expect(katakana).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<{ default: unknown }>]>([
    ['a failure', () => Promise.reject(new Error('offline'))],
    ['a chunk of another shape', chunk({ うがい: 1 })],
  ])('do not reject on %s, and the next call tries again', async (_, first) => {
    await setLocale('ru');
    const hiragana = vi
      .fn<() => Promise<{ default: unknown }>>()
      .mockImplementationOnce(first)
      .mockImplementation(chunk({ うがい: 'x' }));
    const russian = createRussianMeanings({ hiragana, katakana: none });
    await expect(russian.want('hiragana')).resolves.toBeUndefined();
    expect(russian.meanings.value.size).toBe(0);
    await russian.want('hiragana');
    expect(russian.meanings.value.get('うがい')).toBe('x');
  });

  it('cover every shipped word outside the set', async () => {
    await setLocale('ru');
    const { russianMeaning } = await import('./russian');
    const { byText } = await loadWordSet();
    for (const track of ['hiragana', 'katakana'] as const) {
      const items = await loadWordItems(track);
      const missing = items.filter(
        ({ text }) => (russianMeaning(text) === null) !== byText.has(text),
      );
      expect(missing, track).toEqual([]);
    }
  });
});
