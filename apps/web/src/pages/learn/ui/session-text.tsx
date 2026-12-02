import type { ComponentChildren, JSX } from 'preact';
import type { LearnKanaKey } from '@nekotype/shared/types';
import { t } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';
import { cx } from '@/shared/lib';

// Lines of text that hold a kana or a romaji: each in its own face, without its size (design
// `jp-inline`, `mono-inline`). The learner's answer is `yours`, in `miss`; a rule's mark is `mark`,
// in `eye` (design `nk-fb-yours`, `nk-fb-mark`).

type Tone = 'yours' | 'mark' | null;

const TONE: Readonly<Record<'yours' | 'mark', string>> = {
  yours: 'nk-fb-yours',
  mark: 'nk-fb-mark',
};

export const jp = (kana: string, tone: Tone = null): JSX.Element => (
  <span lang="ja" className={cx('jp-inline', tone !== null && TONE[tone])}>
    {kana}
  </span>
);

export const mono = (romaji: string, tone: Tone = null): JSX.Element => (
  <span className={cx('mono-inline', tone !== null && TONE[tone])}>{romaji}</span>
);

/** The string of `key` with each `{name}` replaced by the element of that name. */
export function rich(
  key: TranslationKey,
  values: Readonly<Record<string, ComponentChildren>>,
): ComponentChildren[] {
  // Without parameters `t` keeps the placeholders, which are split out here.
  return t(key)
    .split(/(\{\w+\})/)
    .filter((piece) => piece !== '')
    .map((piece) => {
      const name = /^\{(\w+)\}$/.exec(piece)?.[1];
      return name !== undefined && name in values ? values[name] : piece;
    });
}

/** The kana of a line written in the Japanese face: the difference of a similar pair. */
export function withKana(text: string): ComponentChildren[] {
  return text
    .split(/([ぁ-ヿ]+)/)
    .filter((piece) => piece !== '')
    .map((piece) => (/^[ぁ-ヿ]+$/.test(piece) ? jp(piece) : piece));
}

export function kanaOfKey(key: LearnKanaKey): string {
  return key.slice(key.indexOf(':') + 1);
}
