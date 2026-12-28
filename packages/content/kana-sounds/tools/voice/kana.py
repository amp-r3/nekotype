"""The 122 sounds as the rows a teacher reads aloud: their order, how they are written, and their phonemes."""

ROWS = [
    "ア イ ウ エ オ", "カ キ ク ケ コ", "サ シ ス セ ソ", "タ チ ツ テ ト", "ナ ニ ヌ ネ ノ",
    "ハ ヒ フ ヘ ホ", "マ ミ ム メ モ", "ヤ ユ ヨ", "ラ リ ル レ ロ", "ワ ン",
    "ガ ギ グ ゲ ゴ", "ザ ジ ズ ゼ ゾ", "ダ デ ド", "バ ビ ブ ベ ボ", "パ ピ プ ペ ポ",
    "キャ キュ キョ", "シャ シュ ショ", "チャ チュ チョ", "ニャ ニュ ニョ", "ヒャ ヒュ ヒョ",
    "ミャ ミュ ミョ", "リャ リュ リョ", "ギャ ギュ ギョ", "ジャ ジュ ジョ", "ビャ ビュ ビョ", "ピャ ピュ ピョ",
    "ファ フィ フェ フォ", "ヴァ ヴィ ヴ ヴェ ヴォ", "ウィ ウェ ウォ", "ティ ディ", "トゥ ドゥ", "テュ デュ",
    "シェ ジェ チェ",
]  # fmt: skip
ROWS = [row.split() for row in ROWS]
ALL = [kana for row in ROWS for kana in row]
EXTENDED = {kana for row in ROWS[26:] for kana in row}
TO_HIRAGANA = str.maketrans({chr(c): chr(c - 0x60) for c in range(0x30A1, 0x30F7)})


def written(kana):
    """Hiragana where a learner meets it, katakana for the extended sounds."""
    return kana if kana in EXTENDED else kana.translate(TO_HIRAGANA)


def text(row):
    return "".join(written(kana) + "。" for kana in row)


def order(row, number):
    """The passes start at different places of the row, so a sound is not always the first or the last."""
    if len(row) == 2:
        row = row * 2  # two sounds alone make a word (わん, "bow-wow"): each is read twice
    turn = [0, 2, 0, 3, 0, 1][number % 6] % len(row)
    return row[turn:] + row[:turn]


def phonemes():
    """In the symbols of the recogniser."""
    found = {}
    rows = {"": "アイウエオ", "k": "カキクケコ", "s": "サ スセソ", "t": "タ  テト", "n": "ナニヌネノ"}
    rows |= {"h": "ハヒ ヘホ", "m": "マミムメモ", "y": "ヤ ユ ヨ", "r": "ラリルレロ", "g": "ガギグゲゴ"}
    rows |= {"z": "ザ ズゼゾ", "d": "ダ  デド", "b": "バビブベボ", "p": "パピプペポ"}
    for consonant, row in rows.items():
        for kana, vowel in zip(row, "aiueo"):
            if kana != " ":
                found[kana] = [consonant, vowel] if consonant else [vowel]
    found |= {"シ": ["sh", "i"], "チ": ["ch", "i"], "ツ": ["ts", "u"], "フ": ["f", "u"], "ジ": ["j", "i"]}
    found |= {"ワ": ["w", "a"], "ン": ["N"]}
    soft = dict(zip("キシチニヒミリギジビピ", "ky sh ch ny hy my ry gy j by py".split()))
    for first, consonant in soft.items():
        for small, vowel in zip("ャュョ", "auo"):
            found[first + small] = [consonant, vowel]
    extended = "ファ f a|フィ f i|フェ f e|フォ f o|ヴァ v a|ヴィ v i|ヴ v u|ヴェ v e|ヴォ v o|ウィ w i|ウェ w e|ウォ w o"
    extended += "|ティ t i|トゥ t u|ディ d i|ドゥ d u|テュ ty u|デュ dy u|シェ sh e|ジェ j e|チェ ch e"
    for item in extended.split("|"):
        kana, *sounds = item.split()
        found[kana] = sounds
    return found


PHONEMES = phonemes()
