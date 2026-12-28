import { afterEach, describe, expect, it, vi } from 'vitest';
import * as i18n from '@/shared/i18n';
import type * as I18n from '@/shared/i18n';
import { loadSentencesUi, sentencesUi } from './sentences-loader';

vi.mock('@/shared/i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof I18n>();
  return { ...actual, loadDictionaryPart: vi.fn(actual.loadDictionaryPart) };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the chunk of the sentences and its strings', () => {
  it('is there only with its part of the dictionary, and a failure is tried again', async () => {
    vi.mocked(i18n.loadDictionaryPart).mockRejectedValueOnce(new Error('offline'));
    await expect(loadSentencesUi()).rejects.toThrow('offline');
    expect(sentencesUi()).toBeNull();

    const loaded = await loadSentencesUi();
    expect(i18n.loadDictionaryPart).toHaveBeenLastCalledWith('sentences');
    expect(sentencesUi()).toBe(loaded);
    expect(i18n.t('sentence.recall.title')).toBe('what does it mean?');
  });
});
