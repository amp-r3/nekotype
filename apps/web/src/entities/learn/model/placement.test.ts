import { describe, expect, it } from 'vitest';
import { placementRequest, requestPlacement, takePlacementRequest } from './placement';

describe('the placement request', () => {
  it('holds the track and the row until the page takes it', () => {
    expect(placementRequest.value).toBeNull();
    requestPlacement('hiragana');
    expect(placementRequest.value).toEqual({ track: 'hiragana', from: null });
    requestPlacement('katakana', 'katakana:m');
    expect(takePlacementRequest()).toEqual({ track: 'katakana', from: 'katakana:m' });
    expect(placementRequest.value).toBeNull();
    expect(takePlacementRequest()).toBeNull();
  });
});
