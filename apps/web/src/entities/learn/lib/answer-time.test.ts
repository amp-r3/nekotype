import { describe, it, expect } from 'vitest';
import {
  ANSWER_TIME_CAP_MS,
  DEFAULT_K_MS,
  intervalsOf,
  tokenIntervals,
  median,
  recallAnswerTime,
  answerK,
} from './answer-time';
import type { Keystroke } from './answer-time';

const keys = (...times: number[]): Keystroke[] => times.map((t) => ({ t, accepted: true }));

describe('median', () => {
  it('takes the middle value, or the mean of the two middle ones', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });
});

describe('recallAnswerTime (spec examples, K = 200)', () => {
  it('あ typed at 800 ms is 800', () => {
    expect(recallAnswerTime(keys(800), 200)).toBe(800);
  });
  it('し typed at 800, 1000 and 1200 ms is 800', () => {
    expect(recallAnswerTime(keys(800, 1000, 1200), 200)).toBe(800);
  });
  it('き typed at 300 and 1100 ms is 900', () => {
    expect(recallAnswerTime(keys(300, 1100), 200)).toBe(900);
  });
  it('never drops below the time of the first key', () => {
    expect(recallAnswerTime(keys(500, 600, 700), 200)).toBe(500);
  });
  it('is capped', () => {
    expect(recallAnswerTime(keys(12_000), 200)).toBe(ANSWER_TIME_CAP_MS);
  });
  it('counts accepted keys only', () => {
    const typed: Keystroke[] = [
      { t: 400, accepted: false },
      { t: 900, accepted: true },
      { t: 1000, accepted: false },
      { t: 1500, accepted: true },
    ];
    expect(recallAnswerTime(typed, 200)).toBe(1300);
  });
});

describe('intervalsOf', () => {
  it('measures the time between consecutive accepted keys', () => {
    expect(intervalsOf(keys(800, 1000, 1250))).toEqual([200, 250]);
  });
  it('leaves out an interval across a rejected key or Esc', () => {
    const typed: Keystroke[] = [
      { t: 100, accepted: true },
      { t: 200, accepted: false },
      { t: 400, accepted: true },
      { t: 550, accepted: true },
      { t: 600, accepted: false },
      { t: 900, accepted: true },
    ];
    expect(intervalsOf(typed)).toEqual([150]);
  });
  it('has none for a single key', () => {
    expect(intervalsOf(keys(500))).toEqual([]);
  });
});

describe('answerK', () => {
  it('is 200 ms below 20 intervals', () => {
    expect(answerK(Array.from({ length: 19 }, () => 100))).toBe(DEFAULT_K_MS);
  });
  it('is the median of the intervals from the 20th on', () => {
    expect(answerK(Array.from({ length: 20 }, () => 100))).toBe(100);
  });
  it('uses the last 50 intervals only', () => {
    const intervals = [
      ...Array.from({ length: 30 }, () => 500),
      ...Array.from({ length: 50 }, () => 120),
    ];
    expect(answerK(intervals)).toBe(120);
  });
  it('changes the answer time when the 20th interval is recorded', () => {
    const typed = keys(800, 1000, 1200);
    const before = Array.from({ length: 19 }, () => 100);
    expect(recallAnswerTime(typed, answerK(before))).toBe(800);
    expect(recallAnswerTime(typed, answerK([...before, 100]))).toBe(1000);
  });
});

describe('tokenIntervals', () => {
  it('joins the tokens of a word, each timed from the end of the one before it', () => {
    // あ at 900; い 300 (rejected), 500, 700 from the end of あ; a rule's answer has no keys.
    const word: Keystroke[][] = [
      keys(900),
      [],
      [
        { t: 300, accepted: false },
        { t: 500, accepted: true },
        { t: 700, accepted: true },
      ],
      keys(150, 250),
    ];
    // い starts with a rejected key, so only its own interval; the last token opens with 150.
    expect(tokenIntervals(word)).toEqual([200, 150, 100]);
  });
  it('never takes the first key of the task: it runs from the task shown', () => {
    expect(tokenIntervals([[], keys(900, 1000)])).toEqual([100]);
  });
});
