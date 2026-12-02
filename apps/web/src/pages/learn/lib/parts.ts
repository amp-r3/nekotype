// The parts a kana is built from, as a build shows them (design decision 170): a (han)dakuten kana
// is its base and the spacing mark, a yōon or an extended kana its characters.

const MARKS: Readonly<Record<string, string>> = {
  // The combining marks of the decomposed form, as the spacing marks that are drawn.
  '゙': '゛',
  '゚': '゜',
};

/** The parts of `kana` in writing order: か and ゛ for が, き and ゃ for きゃ; the kana itself when it has none. */
export function partsOfKana(kana: string): readonly string[] {
  const chars = Array.from(kana);
  if (chars.length > 1) return chars;
  const [base, mark, ...rest] = Array.from(kana.normalize('NFD'));
  const spacing = mark === undefined ? undefined : MARKS[mark];
  return base !== undefined && spacing !== undefined && rest.length === 0
    ? [base, spacing]
    : [kana];
}
