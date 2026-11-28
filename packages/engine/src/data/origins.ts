import { basicRows } from './basic';

/** The kanji a pair of kana comes from, and the part of it the katakana kept. */
export type KanaOrigin = {
  readonly kanji: string;
  /**
   * A component that KanjiVG names in the kanji's file (the `kvg:element` of a group; the first
   * such group when the file has several), or the 0-based indexes, in writing order, of the strokes
   * the katakana kept when the file has no group for them.
   */
  readonly part: string | readonly number[];
};

// The kanji: the figures "ひらがなの由来" (File:Hiragana_origin_new.svg) and "カタカナの由来"
// (File:Katakana_origin_new.svg) of the Japanese Wikipedia articles 平仮名 (oldid 111565733) and
// 片仮名 (oldid 111848873), read on 2026-11-28. Only the basic kana whose hiragana and katakana come
// from the same kanji in both figures; a pair from two kanji (あ 安 / ア 阿, つ 川 / ツ 州, に 仁 / ニ
// 二, …) is left out. The parts: the strokes the katakana figure draws in red, matched to the groups
// of the kanji's KanjiVG file (r20260714) and written by name where a group holds exactly them.
// Read by the maintainer (P9 plan, M7) against `packages/content/audit-origins.svg`.
export const kanaOrigins: Readonly<Record<string, KanaOrigin>> = {
  う: { kanji: '宇', part: '宀' },
  お: { kanji: '於', part: '方' },
  か: { kanji: '加', part: '力' },
  // キ: the long 一 and the ㇂ of 戈, the 7th and 10th strokes of 幾.
  き: { kanji: '幾', part: [6, 9] },
  く: { kanji: '久', part: '𠂊' },
  // コ: ㇕ and 一, the first two strokes of 己.
  こ: { kanji: '己', part: [0, 1] },
  し: { kanji: '之', part: '之' },
  せ: { kanji: '世', part: '世' },
  そ: { kanji: '曽', part: '八' },
  // テ: the two 一 and the ノ of 天, its first three strokes (without the last ㇏).
  て: { kanji: '天', part: [0, 1, 2] },
  と: { kanji: '止', part: '卜' },
  // ナ: 一 and ノ of 大, the first two strokes of 奈.
  な: { kanji: '奈', part: [0, 1] },
  ぬ: { kanji: '奴', part: '又' },
  ね: { kanji: '祢', part: '礻' },
  の: { kanji: '乃', part: '丿' },
  ひ: { kanji: '比', part: '匕' },
  // フ: 一 and ノ, the first two strokes of 不.
  ふ: { kanji: '不', part: [0, 1] },
  へ: { kanji: '部', part: '⻏' },
  ほ: { kanji: '保', part: '木' },
  // マ: the two 一, the first two strokes of 末.
  ま: { kanji: '末', part: [0, 1] },
  // メ: ㇛ and ノ, the first two strokes of 女.
  め: { kanji: '女', part: [0, 1] },
  // モ: the two 一 and ㇟ of 毛, all but its first ノ.
  も: { kanji: '毛', part: [1, 2, 3] },
  や: { kanji: '也', part: '也' },
  // ユ: the middle and the bottom 一 of 由, its last two strokes.
  ゆ: { kanji: '由', part: [3, 4] },
  よ: { kanji: '与', part: '与' },
  // ラ: the dot and the ㇕ at the top of 良, its first two strokes.
  ら: { kanji: '良', part: [0, 1] },
  り: { kanji: '利', part: '刂' },
  れ: { kanji: '礼', part: '乙' },
  ろ: { kanji: '呂', part: '口' },
  わ: { kanji: '和', part: '口' },
};

function kanjiOfKana(): ReadonlyMap<string, string> {
  const pairs = new Map<string, string>();
  for (const row of basicRows) {
    for (const entry of row.entries) {
      if (entry.hiragana === undefined) continue;
      const origin = kanaOrigins[entry.hiragana];
      if (origin === undefined) continue;
      pairs.set(entry.hiragana, origin.kanji);
      pairs.set(entry.katakana, origin.kanji);
    }
  }
  return pairs;
}

const kanjiByKana = kanjiOfKana();

/** The kanji a basic kana of either script comes from, when both scripts share it; else null. */
export function originOf(kana: string): string | null {
  return kanjiByKana.get(kana) ?? null;
}
