"""The words of the set and the sentences: as they are read, as they sound, and the table of their files."""

import csv
import random
import re
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent.parent / "voice")]
import tables
from kana import PHONEMES

PACKAGE = tables.HERE.parent
SET = PACKAGE / "word-sounds"
VOICES = ("calm", "male")


def table(path):
    with open(path, encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file, delimiter="\t", quoting=csv.QUOTE_NONE))


WORDS = {row["word"]: row["also"] for row in table(PACKAGE / "kana-words.tsv")}  # {main spelling: the other one}
SENTENCES = {row["id"]: row["text"] for row in table(PACKAGE / "kana-sentences.tsv")}
ITEMS = [*WORDS, *SENTENCES]

KATAKANA = str.maketrans({chr(c): chr(c + 0x60) for c in range(0x3041, 0x3097)})
SIGNS = {"ッ": "q", "ー": "-"}
NAMES = {row["katakana"]: row["file"] for row in tables.rows("sounds.tsv")}


def morae(word):
    """ちょっと -> ち+ょ, っ, と"""
    found = []
    for kana in word:
        if kana in "ゃゅょャュョァィゥェォ" and found:
            found[-1] += kana
        else:
            found.append(kana)
    return found


def file_of(item):
    """The name of the file, as soundName of the engine gives it: ちょっと -> choqto, a sentence -> s432825."""
    if item in SENTENCES:
        return f"s{item}"
    return "".join(SIGNS.get(mora) or NAMES[mora] for mora in morae(item.translate(KATAKANA)))


# Rows. A reading is several words, each with its 。: the model garbles what stands alone.

ROW, ROOM = 5, 20  # the words and the morae of a reading, which is at most 6 s long
LOST_FIRST = "パピプペポぱぴぷぺぽ"  # the voice male loses the start of a [p] that comes first


def pack(words, carriers):
    """[(a row, its words that are kept)]. A short row, or one that [p] would open, gets carriers, which are not."""
    left, rows = list(words), []
    carriers = [c for c in carriers if c[0] not in LOST_FIRST and len(morae(c)) < 5]
    while left:
        first = next((w for w in left if w[0] not in LOST_FIRST), None)
        row = [first or next(c for c in carriers if c not in left)]
        for word in left:
            if word not in row and len(row) < ROW and sum(len(morae(w)) for w in [*row, word]) <= ROOM:
                row.append(word)
        own = [w for w in row if w in left]
        left = [w for w in left if w not in own]
        row += [c for c in carriers if c not in row][: max(0, 3 - len(row))]
        rows.append((row, own))
    return rows


def readings(voice, first, wanted=None):
    """{name of a reading: (its items, those of them that are kept)}. Without `wanted` the whole set.

    With it other rows for every first seed: a word that got a wrong accent in one row may get the right one in another.
    """
    words, carriers = [w for w in WORDS if wanted is None or w in wanted], list(WORDS)
    if wanted is not None:
        turn = random.Random(f"{voice} {first}")
        turn.shuffle(words)
        turn.shuffle(carriers)
    found = {f"{voice}_b{first}r{n:03}": row for n, row in enumerate(pack(words, carriers), 1)}
    return found | {f"{voice}_s{i}": ([i], [i]) for i in SENTENCES if wanted is None or i in wanted}


def text(items):
    """What the engine is given."""
    return SENTENCES.get(items[0]) or "".join(f"{word}。" for word in items)


# Sounds


def said(item):
    """The item in katakana as it is said, in parts: the particles は, へ and を are ワ, エ and オ."""
    if item not in SENTENCES:
        return [{"こんにちは": "コンニチワ"}.get(item, item.translate(KATAKANA))]
    parts = re.sub("[、。？！ ]+", " ", SENTENCES[item]).split()
    # は and へ begin a part only as a letter of a word: はい
    spoken = [p[0] + p[1:].replace("は", "ワ").replace("へ", "エ") for p in parts]
    return [p.replace("を", "オ").translate(KATAKANA) for p in spoken]


def spoken(item, ei="e"):
    """The phonemes of each mora, in the symbols of the recogniser. おう is one long vowel, and えい one or two."""
    found = []
    for part in said(item):
        begin = len(found)
        for mora in morae(part):
            last = found[-1][-1] if len(found) > begin else None
            if mora == "ッ":
                found.append(["cl"])
            elif mora == "ー":
                found.append([last])
            elif mora == "ウ" and last == "o":
                found.append(["o"])
            elif mora == "イ" and last == "e":
                found.append([ei])
            else:
                found.append(PHONEMES[mora])
    return found


def sayings(item):
    """The right ways to say it, each as long as the other: たいてい is "taitee" or "taitei"."""
    first, second = spoken(item), spoken(item, "i")
    return [first] if first == second else [first, second]


# The tables of word-sounds/. A row of sounds.tsv is `waiting` until the maintainer has heard it, then `accepted`, or
# `refused`, without a file, until another reading takes its place.

SOUNDS, READINGS = SET / "sounds.tsv", SET / "readings.tsv"


def sounds():
    """{(voice, item): its row}"""
    return {(row["voice"], row["item"]): row for row in tables.rows(SOUNDS)} if SOUNDS.exists() else {}


def save(rows, requests):
    """Writes both tables in the order of the set, and of the readings only those that a sound comes from."""
    place = {item: n for n, item in enumerate(ITEMS)}
    ordered = [rows[key] for key in sorted(rows, key=lambda k: (VOICES.index(k[0]), place[k[1]]))]
    known = {row["reading"]: row for row in tables.rows(READINGS)} if READINGS.exists() else {}
    known |= requests
    used = dict.fromkeys(row["reading"] for row in ordered)
    SET.mkdir(exist_ok=True)
    tables.save(SOUNDS, ordered)
    tables.save(READINGS, [known[name] for name in used])


def mp3_of(voice, item):
    return SET / f"mp3/{voice}/{file_of(item)}.mp3"


def seed_of(row):
    return int(row["reading"].rpartition("_")[2])
