import { afterEach, describe, expect, it } from 'vitest';
import { forgetProgress, rememberedTrack, rememberTrack } from './memory';

describe('the memory of "Progress"', () => {
  afterEach(forgetProgress);

  it('gives the chosen track while the learning track is the one it was chosen beside', () => {
    expect(rememberedTrack('hiragana')).toBeNull();
    rememberTrack('hiragana', 'katakana');
    expect(rememberedTrack('hiragana')).toBe('katakana');
    expect(rememberedTrack('katakana')).toBeNull();
  });
});
