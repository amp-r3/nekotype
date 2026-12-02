import { describe, expect, it } from 'vitest';
import { partsOfKana } from './parts';

describe('partsOfKana', () => {
  it('splits a dakuten and a handakuten kana into its base and the spacing mark', () => {
    expect(partsOfKana('が')).toEqual(['か', '゛']);
    expect(partsOfKana('ぱ')).toEqual(['は', '゜']);
    expect(partsOfKana('ガ')).toEqual(['カ', '゛']);
  });

  it('splits a yōon and an extended kana into its characters', () => {
    expect(partsOfKana('きゃ')).toEqual(['き', 'ゃ']);
    expect(partsOfKana('ファ')).toEqual(['フ', 'ァ']);
  });

  it('leaves a kana with no parts whole', () => {
    expect(partsOfKana('か')).toEqual(['か']);
  });
});
