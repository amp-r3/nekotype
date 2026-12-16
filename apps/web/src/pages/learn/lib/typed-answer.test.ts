import { describe, expect, it } from 'vitest';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { recallAnswerTime } from '@/entities/learn';
import {
  compile,
  errorTarget,
  isComplete,
  ruleError,
  start,
  step,
  view,
  type Matcher,
  type MatchState,
  type Strictness,
} from './prompt';
import { answerTokens, eraseRejected, tokenAnswers, type TypedKey } from './typed-answer';

const REVEAL = 'Esc';
const ERASE = 'Backspace';
/** Each key comes this long after the one before it. */
const GAP = 100;

/** Types `strokes` into the stream of `prompts` as the key handler would, one key every 100 ms. */
function typeStream(
  prompts: readonly string[],
  strokes: readonly string[],
  strictness: Strictness = 'learner',
): { matcher: Matcher; state: MatchState; keys: TypedKey[] } {
  const matcher = compile(
    prompts.map((text, i) => ({ key: `p${String(i)}`, text })),
    strictness,
  );
  let state = start(matcher);
  const keys: TypedKey[] = [];
  // The token the caret stands before, as `model/stream.ts` draws it.
  const caret = (): number =>
    Math.min(view(matcher, state).displayedTokens, matcher.tokens.length - 1);
  strokes.forEach((stroke, i) => {
    const t = (i + 1) * GAP;
    if (stroke === ERASE) {
      eraseRejected(keys);
      keys.push({
        t,
        key: '',
        accepted: false,
        token: caret(),
        rule: false,
        reveal: false,
        erase: true,
        erased: false,
      });
      return;
    }
    if (stroke === REVEAL) {
      keys.push({
        t,
        key: '',
        accepted: false,
        token: caret(),
        rule: false,
        reveal: true,
        erase: false,
        erased: false,
      });
      return;
    }
    const next = step(matcher, state, stroke);
    if (next === null) {
      const token = caret();
      const rule = errorTarget(matcher, state) === token && ruleError(matcher, state, stroke);
      keys.push({
        t,
        key: stroke,
        accepted: false,
        token,
        rule,
        reveal: false,
        erase: false,
        erased: false,
      });
      return;
    }
    state = next;
    keys.push({
      t,
      key: stroke,
      accepted: true,
      token: null,
      rule: false,
      reveal: false,
      erase: false,
      erased: false,
    });
  });
  expect(isComplete(matcher, state)).toBe(true);
  return { matcher, state, keys };
}

function answersOf(
  prompts: readonly string[],
  typed: string,
  options: {
    readonly strictness?: Strictness;
    readonly introduced?: (key: LearnKanaKey) => boolean;
  } = {},
) {
  const strictness = options.strictness ?? 'learner';
  // `!` stands for a reveal, `<` for a Backspace that only took the rejected keys away.
  const strokes = Array.from(typed).map((ch) => (ch === '!' ? REVEAL : ch === '<' ? ERASE : ch));
  const { matcher, state, keys } = typeStream(prompts, strokes, strictness);
  return tokenAnswers({
    matcher,
    state,
    keys,
    strictness,
    introduced: options.introduced ?? (() => true),
  });
}

/** The answers without their keystrokes, to compare the verdicts. */
function brief(answers: ReturnType<typeof tokenAnswers>) {
  return answers.map(({ key, ok, hint, wrong, misses }) => ({ key, ok, hint, wrong, misses }));
}

const right = (key: string) => ({ key, ok: true, hint: false, wrong: null, misses: 0 });

describe('tokenAnswers', () => {
  it('gives each kana of a plain word its answer and its keys', () => {
    const answers = answersOf(['ねこ'], 'neko');
    expect(brief(answers)).toEqual([right('hiragana:ね'), right('hiragana:こ')]);
    expect(answers.map((answer) => answer.keystrokes)).toEqual([
      [
        { t: 100, accepted: true },
        { t: 200, accepted: true },
      ],
      // From the end of ね (200 ms), not from the task shown.
      [
        { t: 100, accepted: true },
        { t: 200, accepted: true },
      ],
    ]);
  });

  it('times each token by A37 from the end of the token before it', () => {
    // ね after 2 s of reading, こ typed at once after it.
    const { matcher, state } = typeStream(['ねこ'], ['n', 'e', 'k', 'o']);
    const keys: TypedKey[] = [2000, 2100, 2200, 2300].map((t, i) => ({
      t,
      key: 'neko'[i] ?? '',
      accepted: true,
      token: null,
      rule: false,
      reveal: false,
      erase: false,
      erased: false,
    }));
    const answers = tokenAnswers({
      matcher,
      state,
      keys,
      strictness: 'learner',
      introduced: () => true,
    });
    const times = answers.map((answer) => recallAnswerTime(answer.keystrokes, 100));
    expect(times).toEqual([2000, 100]);
  });

  it('charges `te` for って to the rule: て is right', () => {
    const answers = answersOf(['きって'], 'kitete');
    expect(brief(answers)).toEqual([
      right('hiragana:き'),
      { key: 'rule:sokuon', ok: false, hint: false, wrong: null, misses: 1 },
      right('hiragana:て'),
    ]);
    expect(answers[1]?.keystrokes).toEqual([]);
  });

  it('charges `ta` for って to て, wrong as た', () => {
    const answers = answersOf(['きって'], 'kitate');
    expect(brief(answers)).toEqual([
      right('hiragana:き'),
      right('rule:sokuon'),
      { key: 'hiragana:て', ok: false, hint: false, wrong: 'hiragana:た', misses: 1 },
    ]);
  });

  it('names こ for `kko` on っか: the doubling is dropped when the letters spell no kana', () => {
    const answers = answersOf(['さっか'], 'sakkoa');
    expect(brief(answers)[2]).toEqual({
      key: 'hiragana:か',
      ok: false,
      hint: false,
      wrong: 'hiragana:こ',
      misses: 1,
    });
  });

  it('charges every rejected key on a standalone っ to the rule', () => {
    const answers = answersOf(['あっ'], 'akkxtu');
    expect(brief(answers)).toEqual([
      right('hiragana:あ'),
      { key: 'rule:sokuon', ok: false, hint: false, wrong: null, misses: 2 },
    ]);
  });

  it('charges a rejected key on ー to the rule of the long vowel', () => {
    const answers = answersOf(['ケーキ'], 'keq-ki');
    expect(brief(answers)).toEqual([
      right('katakana:ケ'),
      { key: 'rule:choon', ok: false, hint: false, wrong: null, misses: 1 },
      right('katakana:キ'),
    ]);
  });

  it('counts a reveal on a kana as its hint, and the kana must still be typed', () => {
    const answers = answersOf(['ねこ'], 'ne!ko');
    expect(brief(answers)).toEqual([
      right('hiragana:ね'),
      { key: 'hiragana:こ', ok: false, hint: true, wrong: null, misses: 0 },
    ]);
    expect(answers[1]?.keystrokes).toEqual([
      { t: 100, accepted: false },
      { t: 200, accepted: true },
      { t: 300, accepted: true },
    ]);
  });

  it('counts a reveal on a merged っX as X’s hint and a rule error', () => {
    const answers = answersOf(['きって'], 'ki!tte');
    expect(brief(answers)).toEqual([
      right('hiragana:き'),
      { key: 'rule:sokuon', ok: false, hint: false, wrong: null, misses: 1 },
      { key: 'hiragana:て', ok: false, hint: true, wrong: null, misses: 0 },
    ]);
  });

  it('saturates misses at 9', () => {
    const answers = answersOf(['ねこ'], `${'q'.repeat(12)}neko`);
    expect(brief(answers)[0]).toEqual({
      key: 'hiragana:ね',
      ok: false,
      hint: false,
      wrong: null,
      misses: 9,
    });
  });

  it('names a similar kana that the first key starts, as a recall does (ADR 132)', () => {
    const ne = (typed: string, introduced?: (key: LearnKanaKey) => boolean) =>
      brief(answersOf(['ねこ'], typed, introduced === undefined ? {} : { introduced }))[0];
    expect(ne('rneko')).toEqual({
      key: 'hiragana:ね',
      ok: false,
      hint: false,
      wrong: 'hiragana:れ',
      misses: 1,
    });
    expect(ne('reneko')).toMatchObject({ wrong: 'hiragana:れ', misses: 2 });
    // `h` starts no kana like ね; れ not introduced is not named.
    expect(ne('hneko')).toMatchObject({ wrong: null, misses: 1 });
    expect(ne('rneko', () => false)).toMatchObject({ wrong: null, misses: 1 });
  });

  it('counts no Backspace as an error, and ends the keys rejected in a row at it (decision 205)', () => {
    expect(brief(answersOf(['あっ'], 'ak<kxtu'))[1]).toMatchObject({
      key: 'rule:sokuon',
      misses: 2,
    });
    const ta = (typed: string) => brief(answersOf(['タ'], typed))[0];
    expect(ta('keta')).toMatchObject({ wrong: 'katakana:ケ', misses: 2 });
    expect(ta('k<eta')).toMatchObject({ wrong: null, misses: 2 });
    // The Backspace breaks the intervals as a rejected key does.
    const [own] = answersOf(['タ'], 't<a');
    expect(own?.keystrokes.map((stroke) => stroke.accepted)).toEqual([true, false, true]);
    expect(own).toMatchObject({ ok: true, misses: 0 });
  });

  describe('a typo erased at once (P16 plan, D3)', () => {
    const kana = (
      typed: string,
      prompts: readonly string[],
      introduced?: (k: LearnKanaKey) => boolean,
    ) => brief(answersOf(prompts, typed, introduced === undefined ? {} : { introduced }));
    const slip = (key: string) => ({ key, ok: false, hint: false, wrong: null, misses: 1 });

    it('names no kana in a word or a run, unless it looks like the one asked', () => {
      expect(kana('ne<atsu', ['なつ'])[0]).toEqual(slip('hiragana:な'));
      expect(kana('neatsu', ['なつ'])[0]).toMatchObject({ wrong: 'hiragana:ね', misses: 1 });
      // A run: one prompt a kana. め typed `n` names ぬ while ぬ and not ね is introduced.
      const noNe = (k: LearnKanaKey): boolean => k !== 'hiragana:ね';
      expect(kana('ne<an<me', ['な', 'め'], noNe)).toEqual([
        slip('hiragana:な'),
        { ...slip('hiragana:め'), wrong: 'hiragana:ぬ' },
      ]);
    });

    it('takes back one rejected key a Backspace: two erased one by one are no typo (D8)', () => {
      expect(kana('nex<<atsu', ['なつ'])[0]).toMatchObject({ wrong: 'hiragana:ね', misses: 2 });
      const typed = (key: string, erase = false): TypedKey => ({
        t: 0,
        key,
        accepted: false,
        token: 0,
        rule: false,
        reveal: false,
        erase,
        erased: false,
      });
      const keys = [typed('x'), typed('y')];
      eraseRejected(keys);
      keys.push(typed('', true));
      expect(keys.map((key) => key.erased)).toEqual([false, true, false]);
      eraseRejected(keys);
      expect(keys.map((key) => key.erased)).toEqual([true, true, false]);
    });

    it('is no typo after two rejected keys or a reveal, and is per kana', () => {
      expect(kana('ne<eatsu', ['なつ'])[0]).toMatchObject({ wrong: 'hiragana:ね', misses: 2 });
      expect(kana('ne<!atsu', ['なつ'])[0]).toMatchObject({ wrong: 'hiragana:ね', hint: true });
      expect(kana('ne<atsa<u', ['なつ'])).toEqual([slip('hiragana:な'), slip('hiragana:つ')]);
    });

    it('gives a rule no error: っ, ー and a merged っX', () => {
      expect(kana('ak<xtu', ['あっ'])).toEqual([right('hiragana:あ'), right('rule:sokuon')]);
      expect(kana('keq<-ki', ['ケーキ'])).toEqual([
        right('katakana:ケ'),
        right('rule:choon'),
        right('katakana:キ'),
      ]);
      expect(kana('kite<te', ['きって'])).toEqual([
        right('hiragana:き'),
        right('rule:sokuon'),
        right('hiragana:て'),
      ]);
      // Not erased, it is an error of the rule as before.
      expect(kana('kitete', ['きって'])[1]).toMatchObject({ ok: false, misses: 1 });
    });

    it('names ふ for ひ typed f, u (D6)', () => {
      expect(kana('fuhito', ['ひと'])[0]).toMatchObject({ wrong: 'hiragana:ふ', misses: 2 });
    });
  });

  it('names the kana of the first miss only', () => {
    const answers = answersOf(['しろ'], 'suhiro');
    expect(brief(answers)[0]).toEqual({
      key: 'hiragana:し',
      ok: false,
      hint: false,
      wrong: 'hiragana:す',
      misses: 1,
    });
  });

  it('times every token of a word that ends in ん, typed `n` or `nn`', () => {
    for (const typed of ['hon', 'honn']) {
      const answers = answersOf(['ほん'], typed);
      expect(brief(answers), typed).toEqual([right('hiragana:ほ'), right('hiragana:ん')]);
      for (const answer of answers) {
        expect(
          answer.keystrokes.some((key) => key.accepted),
          typed,
        ).toBe(true);
      }
    }
  });

  it('charges a wrong key after ん to the kana that follows it, which the caret stands before', () => {
    // `sen` leaves ん open (`n` or `nn`); the two wrong keys are た's, and spell か (P16 plan, D6).
    const answers = answersOf(['せんたく'], 'senkataku');
    expect(brief(answers)).toEqual([
      right('hiragana:せ'),
      right('hiragana:ん'),
      { key: 'hiragana:た', ok: false, hint: false, wrong: 'hiragana:か', misses: 2 },
      right('hiragana:く'),
    ]);
  });

  it('names no kana for the n that strict mode misses after a ん closed by nn', () => {
    const na = (typed: string) => brief(answersOf(['こんな'], typed, { strictness: 'ime' }))[2];
    const missed = { key: 'hiragana:な', ok: false, hint: false, misses: 1 };
    expect(na('konnana')).toEqual({ ...missed, wrong: null });
    // Not the rest of な, な already begun, or ん closed by `n'`: the keys name their kana.
    expect(na('konnina')).toEqual({ ...missed, wrong: 'hiragana:い' });
    expect(na('konnnia')).toEqual({ ...missed, wrong: 'hiragana:に' });
    expect(na("kon'ana")).toEqual({ ...missed, wrong: 'hiragana:あ' });
  });

  it('names the token of each answer: a merged っX twice, a ー once', () => {
    const matcher = compile([{ key: 'w', text: 'シャッター' }], 'learner');
    expect(matcher.tokens.map((token) => token.glyph)).toEqual(['シャ', 'ッタ', 'ー']);
    expect(answerTokens(matcher)).toEqual([0, 1, 1, 2]);
  });

  it('answers each kana of a run of 12, in order', () => {
    const run = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ', 'さ', 'し'];
    const answers = answersOf(run, 'aiueokakikukekosashi');
    expect(answers.map((answer) => answer.key)).toEqual(run.map((kana) => `hiragana:${kana}`));
    expect(answers.every((answer) => answer.ok)).toBe(true);
    expect(answers[11]?.keystrokes).toEqual([
      { t: 100, accepted: true },
      { t: 200, accepted: true },
      { t: 300, accepted: true },
    ]);
  });
});
