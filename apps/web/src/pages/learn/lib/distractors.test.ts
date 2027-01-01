import { heardAs } from '@nekotype/engine';
import { describe, expect, it } from 'vitest';
import type { LearnKanaKey, Track } from '@nekotype/shared/types';
import { keyOf, keysOfTrack } from '@/entities/learn';
import { spellingsFor } from './prompt';
import type { Strictness } from './prompt';
import { distractorsFor, listeningOptions, recognitionOptions } from './distractors';
import { key, seededRng } from './test-util';

const STRICTNESS: Strictness[] = ['learner', 'ime'];

function options(
  track: Track,
  answer: LearnKanaKey,
  strictness: Strictness,
  introduced: readonly LearnKanaKey[] = keysOfTrack(track).slice(0, 5),
  confusions: readonly { key: LearnKanaKey; count: number }[] = [],
  seed = 1,
) {
  return recognitionOptions({
    track,
    answer,
    introduced,
    confusions,
    strictness,
    rng: seededRng(seed),
  });
}

describe('recognition options', () => {
  it('has 4 distinct introduced options in every state of both tracks with 4 kana introduced', () => {
    // An exhaustive walk, some 27,000 states: an `expect` in each would take most of the time.
    const wrong: string[] = [];
    for (const track of ['hiragana', 'katakana'] as const) {
      const keys = keysOfTrack(track);
      for (let count = 4; count <= keys.length; count++) {
        const introduced = new Set(keys.slice(0, count));
        for (const answer of introduced) {
          for (const strictness of STRICTNESS) {
            const list = options(track, answer, strictness, [...introduced]);
            const right =
              list.length === 4 &&
              new Set(list).size === 4 &&
              list.includes(answer) &&
              list.every((option) => introduced.has(option));
            if (!right)
              wrong.push(`${answer} of ${String(count)}, ${strictness}: ${list.join(' ')}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
  }, 30_000);

  it('keeps the same script', () => {
    const list = options('katakana', keyOf('katakana', 'シ'), 'learner');
    expect(list.every((k) => k.startsWith('katakana:'))).toBe(true);
  });

  it('shares no spelling with the answer in either strictness (じ/ぢ, ず/づ, お/を)', () => {
    for (const track of ['hiragana', 'katakana'] as const) {
      const keys = keysOfTrack(track);
      for (const answer of keys) {
        for (const strictness of STRICTNESS) {
          for (const seed of [1, 2, 3]) {
            const list = distractorsFor({
              track,
              answer,
              introduced: keys,
              confusions: [],
              strictness,
              rng: seededRng(seed),
            });
            const own = new Set(spellingsFor(answer, strictness));
            for (const other of list) {
              expect(spellingsFor(other, strictness).some((s) => own.has(s))).toBe(false);
            }
          }
        }
      }
    }
  });

  it('never offers お beside を or じ beside ぢ in relaxed mode', () => {
    const keys = keysOfTrack('hiragana');
    for (const seed of [1, 2, 3, 4, 5]) {
      const forWo = options('hiragana', key('を'), 'learner', keys, [], seed);
      expect(forWo).not.toContain(key('お'));
      const forJi = options('hiragana', key('じ'), 'learner', keys, [], seed);
      expect(forJi).not.toContain(key('ぢ'));
    }
  });

  it('puts the top mixup first, then a similar kana, then the same row', () => {
    const keys = keysOfTrack('hiragana');
    const list = distractorsFor({
      track: 'hiragana',
      answer: key('さ'),
      introduced: keys,
      confusions: [
        { key: key('へ'), count: 3 },
        { key: key('ふ'), count: 1 },
      ],
      strictness: 'learner',
      rng: seededRng(1),
    });
    expect(list[0]).toBe(key('へ'));
    expect(list[1]).toBe(key('ち'));
    expect(list).toHaveLength(3);
    expect(['し', 'す', 'せ', 'そ'].map(key)).toContain(list[2]);
  });

  it('takes at most one mixup and one similar kana', () => {
    const keys = keysOfTrack('hiragana');
    const list = distractorsFor({
      track: 'hiragana',
      answer: key('ぬ'),
      introduced: keys,
      confusions: [
        { key: key('ふ'), count: 3 },
        { key: key('へ'), count: 2 },
        { key: key('ほ'), count: 1 },
      ],
      strictness: 'learner',
      rng: seededRng(1),
    });
    const mixupHits = list.filter((k) => ['ふ', 'へ', 'ほ'].map(key).includes(k));
    // ふ as the mixup; へ and ほ are not of ぬ's row, so they cannot return as row-mates.
    expect(mixupHits).toEqual([key('ふ')]);
  });

  it('ignores a mixup that is not in the track', () => {
    const list = distractorsFor({
      track: 'hiragana',
      answer: key('あ'),
      introduced: keysOfTrack('hiragana').slice(0, 5),
      confusions: [{ key: 'katakana:ア', count: 5 }],
      strictness: 'learner',
      rng: seededRng(1),
    });
    expect(list.every((k) => k.startsWith('hiragana:'))).toBe(true);
  });

  it('takes the row-mates first, then other introduced kana', () => {
    // ん has no similar kana; its row (w_n) gives わ and を, the vowels give the third.
    const vowels = keysOfTrack('hiragana').slice(0, 5);
    const list = distractorsFor({
      track: 'hiragana',
      answer: key('ん'),
      introduced: [...vowels, key('わ'), key('を'), key('ん')],
      confusions: [],
      strictness: 'learner',
      rng: seededRng(1),
    });
    expect(list.slice(0, 2).sort()).toEqual([key('わ'), key('を')].sort());
    expect(vowels).toContain(list[2]);
  });

  it('never offers a kana that is not introduced, as a mixup, a similar kana or a row-mate', () => {
    // い looks like り and was mixed up with か; neither is introduced, nor are the rest of its row.
    const vowels = keysOfTrack('hiragana').slice(0, 5);
    for (const seed of [1, 2, 3, 4, 5]) {
      const list = distractorsFor({
        track: 'hiragana',
        answer: key('い'),
        introduced: vowels,
        confusions: [{ key: key('か'), count: 3 }],
        strictness: 'learner',
        rng: seededRng(seed),
      });
      expect(list).toHaveLength(3);
      expect(list.every((option) => vowels.includes(option))).toBe(true);
    }
  });

  it('draws the rest from every introduced kana, not the first of the track', () => {
    // や has no similar kana and two row-mates, so one option is drawn from the rest.
    const keys = keysOfTrack('hiragana');
    const drawn = new Set<LearnKanaKey>();
    for (let seed = 1; seed <= 40; seed++) {
      const list = distractorsFor({
        track: 'hiragana',
        answer: key('や'),
        introduced: keys,
        confusions: [],
        strictness: 'learner',
        rng: seededRng(seed),
      });
      for (const option of list)
        if (option !== key('ゆ') && option !== key('よ')) drawn.add(option);
    }
    expect(drawn.size).toBeGreaterThan(10);
  });

  it('gives fewer options when fewer kana are introduced, which the plan never asks for', () => {
    const list = options('hiragana', key('あ'), 'learner', [key('あ'), key('い')]);
    expect(list.sort()).toEqual([key('あ'), key('い')].sort());
  });

  it('is reproducible with the same seed', () => {
    const keys = keysOfTrack('hiragana');
    expect(options('hiragana', key('か'), 'learner', keys, [], 7)).toEqual(
      options('hiragana', key('か'), 'learner', keys, [], 7),
    );
  });

  it('shuffles the position of the right option', () => {
    const keys = keysOfTrack('hiragana');
    const positions = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      positions.add(options('hiragana', key('か'), 'learner', keys, [], seed).indexOf(key('か')));
    }
    expect(positions.size).toBe(4);
  });
});

describe('the options of a listening task (P10, acceptance 4)', () => {
  const listening = (
    answer: string,
    introduced: readonly LearnKanaKey[],
    confusions: readonly { key: LearnKanaKey; count: number }[] = [],
    seed = 1,
  ): readonly LearnKanaKey[] =>
    listeningOptions({
      track: answer >= 'ァ' ? 'katakana' : 'hiragana',
      answer: key(answer),
      introduced,
      confusions,
      rng: seededRng(seed),
    });
  const SEEDS = Array.from({ length: 30 }, (_, at) => at + 1);
  const ALL = keysOfTrack('hiragana');

  it('are introduced kana of the track, four that sound apart, in every state of it', () => {
    for (const track of ['hiragana', 'katakana'] as const) {
      const keys = keysOfTrack(track);
      for (let count = 4; count <= keys.length; count += 7) {
        const introduced = keys.slice(0, count);
        for (const answer of introduced) {
          const list = listening(answer.slice(answer.indexOf(':') + 1), introduced);
          expect(list).toHaveLength(4);
          expect(list).toContain(answer);
          expect(list.every((option) => introduced.includes(option))).toBe(true);
          const sounds = list.map((option) => heardAs(option.slice(option.indexOf(':') + 1)));
          expect(new Set(sounds).size, list.join(' ')).toBe(4);
        }
      }
    }
  });

  it('never hold two that sound the same beside another kana: お and を, ず and づ, ヴ and ブ', () => {
    const few = ['あ', 'い', 'お', 'を', 'ず', 'づ'].map(key);
    for (const seed of SEEDS) {
      const list = listening('あ', few, [], seed);
      expect(list).toHaveLength(4);
      expect(list.filter((each) => each === key('お') || each === key('を'))).toHaveLength(1);
      expect(list.filter((each) => each === key('ず') || each === key('づ'))).toHaveLength(1);
      expect(listening('ヴ', keysOfTrack('katakana'), [], seed)).not.toContain(key('ブ'));
    }
  });

  it('have か among those of が, and one of ば and ぱ among those of は', () => {
    const both = new Set<LearnKanaKey>();
    for (const seed of SEEDS) {
      expect(listening('が', ALL, [], seed)).toContain(key('か'));
      expect(listening('か', ALL, [], seed)).toContain(key('が'));
      expect(listening('ぎゃ', ALL, [], seed)).toContain(key('きゃ'));
      const ofHa = listening('は', ALL, [], seed).filter(
        (each) => each === key('ば') || each === key('ぱ'),
      );
      expect(ofHa).toHaveLength(1);
      for (const each of ofHa) both.add(each);
    }
    expect(both.size).toBe(2);
  });

  it('take a confusion, a ゛, a look-alike, then the row', () => {
    for (const seed of SEEDS) {
      // さ: confused with へ most, ざ by its mark, ち the first that looks like it.
      const mixups = [
        { key: key('へ'), count: 3 },
        { key: key('ふ'), count: 1 },
      ];
      expect([...listening('さ', ALL, mixups, seed)].sort()).toEqual(
        ['さ', 'へ', 'ざ', 'ち'].map(key).sort(),
      );
      // Without the confusion the third is of its row.
      const [third, ...more] = listening('さ', ALL, [], seed).filter(
        (each) => !['さ', 'ざ', 'ち'].map(key).includes(each),
      );
      expect(more).toEqual([]);
      expect(['し', 'す', 'せ', 'そ'].map(key)).toContain(third);
    }
  });

  it('are fewer when fewer sounds are introduced', () => {
    expect([...listening('お', ['お', 'を', 'あ'].map(key))].sort()).toEqual(
      ['お', 'あ'].map(key).sort(),
    );
  });
});
