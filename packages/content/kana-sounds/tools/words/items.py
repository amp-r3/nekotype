"""The 30 words and 5 sentences of the trial, as they are read and as they sound."""

import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent.parent / "voice"))
from kana import PHONEMES

# Five words make one reading. None begins with パン: the voice male loses the start of a [p] that comes first.
WORDS = """
ちょっと もっと やっぱり ゆっくり がっかり
サッカー ベッド コップ キッチン マッチ
コーヒー ビール ビル ゲーム ケーキ
タクシー ありがとう おいしい おはよう どうぞ
ごめん パン たくさん すみません もちろん
パソコン シャツ シャワー ニュース チョコレート
"""
# by the number on Tatoeba
SENTENCES = {
    "7930640": "この コーヒーは おいしい。",
    "432825": "これは いくらですか。",
    "9475685": "わかった！ ありがとう。",
    "202178": "テニスを しませんか。",
    "3491573": "ここは どこ？",
}
# what is not said as it is written: the particles, and おう, one long vowel
SAID = {"ありがとう": "ありがとお", "おはよう": "おはよお", "どうぞ": "どおぞ"}
SAID |= {"コーヒーは": "コーヒーわ", "これは": "これわ", "ここは": "ここわ", "テニスを": "テニスお"}

READINGS = {f"w{i}": line.split() for i, line in enumerate(WORDS.split("\n")[1:-1], 1)}
READINGS |= {number: [number] for number in SENTENCES}
KATAKANA = str.maketrans({chr(c): chr(c + 0x60) for c in range(0x3041, 0x3097)})


def text(reading):
    """What the engine is given."""
    return SENTENCES.get(reading) or "".join(f"{word}。" for word in READINGS[reading])


def morae(word):
    """ちょっと -> ち+ょ, っ, と"""
    found = []
    for kana in word:
        if kana in "ゃゅょャュョァィゥェォ" and found:
            found[-1] += kana
        else:
            found.append(kana)
    return found


def spoken(item):
    """The phonemes of each mora of a word or a sentence, in the symbols of the recogniser."""
    found = []
    for word in SENTENCES.get(item, item).replace("！", " ").strip("。？").split():
        for mora in morae(SAID.get(word.strip("。"), word.strip("。")).translate(KATAKANA)):
            found.append({"ッ": ["cl"], "ー": found[-1][-1:] if found else []}.get(mora) or PHONEMES[mora])
    return found
