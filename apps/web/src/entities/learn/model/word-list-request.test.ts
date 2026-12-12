import { describe, expect, it } from 'vitest';
import { requestWordList, takeWordListRequest, wordListRequest } from './word-list-request';

describe('the word list request', () => {
  it('waits for the track asked for until it is taken', () => {
    expect(wordListRequest.value).toBeNull();
    requestWordList('katakana');
    expect(wordListRequest.value).toBe('katakana');
    takeWordListRequest();
    expect(wordListRequest.value).toBeNull();
  });
});
