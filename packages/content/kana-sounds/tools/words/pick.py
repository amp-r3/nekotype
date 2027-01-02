"""Takes the best piece of every item that is not accepted yet: pick.py <work folder>

A piece is right when the recogniser writes down the right phonemes, the pitch of a word falls where the accent says,
and the start is not lost. Of the right ones wins the nearest to the usual pitch of the voice and to its accent, and the
surest to the recogniser. <work folder>/accents.txt is data/source_files/raw/accents.txt of Kanjium at commit 9ebca45:
any accent that it lists for a spelling of the word will do, and a word that it does not have is judged by ear alone.

A piece that the maintainer refused is not taken again. The choices go into word-sounds/, `waiting` in its sounds.tsv.
"""

import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.optimize import nnls

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
import tables
from items import ITEMS, SENTENCES, VOICES, WORDS, mp3_of, file_of, save, seed_of, sounds, spoken
from sound_lib import envelope, pitch_track

SEEDS = 5  # of the first reading of the whole set
FALL = 2.5  # semitones: a smaller step down is not heard as an accent
SINK = 0.6  # semitones that the pitch of any word sinks from one mora to the next
NEAR = 1.0  # semitones: an accent that misses by so little more than the nearest one is as good
LOST = -27  # dB under the peak: a piece as loud as this in its first 10 ms began before the engine did


def accents(work):
    """{word: {the number of the mora after which the pitch falls; 0 when it does not}}"""
    found = {}
    for line in (work / "accents.txt").read_text(encoding="utf-8").splitlines():
        word, reading, numbers = line.split("\t")
        found.setdefault(reading or word, set()).update(int(n) for n in re.findall(r"\d+", numbers))
    return {word: found.get(word, set()) | found.get(also, set()) for word, also in WORDS.items()}


def melody(audio, rate, item, at):
    """The pitch in the middle of the vowel of each mora, in semitones; None where it has no voice."""
    times, f0, _ = pitch_track(audio, rate)
    when, level = envelope(audio, rate, window=0.02, hop=0.005)
    # in the quiet decay a tracker follows ringing, not the voice
    voiced = (f0 > 0) & (np.interp(times, when, level) > level.max() - 15)
    if not voiced.any():
        return 0.0, [None] * len(spoken(item))
    usual = float(np.median(f0[voiced]))
    ends = [*at[1:], max(times[voiced].max(), at[-1] + 0.05)]
    found, last = [], -1
    for mora in spoken(item):
        last += len(mora)
        inside = voiced & (np.abs(times - (at[last] + ends[last]) / 2) <= 0.3 * (ends[last] - at[last]))
        pitch = 12 * np.log2(np.median(f0[inside]) / usual) if inside.sum() > 2 else None
        found.append(None if pitch is None else round(float(pitch), 1))
    return usual, found


def leaning(item):
    """Which morae cannot carry an accent: っ, ん and the second half of a long vowel."""
    said = spoken(item)
    return [m in (["cl"], ["N"]) or (i > 0 and len(m) == 1 and m[0] == said[i - 1][-1]) for i, m in enumerate(said)]


def misses(item, pitch):
    """{accent: by how many semitones this pitch misses its melody}; the accent is 0 or the mora before the fall.

    A melody may rise after the first mora and falls after the accent. The voice needs a part of the next mora to come
    down, more of it inside a long syllable that is not the last. All of it sinks a little on the way.
    """
    leans, voiced = leaning(item), [i for i, p in enumerate(pitch) if p is not None]
    measured = np.array([pitch[i] + SINK * i for i in voiced])
    found = {}
    for fall in [0, *(i + 1 for i in voiced if i + 1 < len(pitch) and not leans[i])]:
        low = [float(i == 0 and fall != 1) for i in range(len(pitch))]
        after = [float(fall > 0 and i >= fall) for i in range(len(pitch))]
        if fall:
            after[fall] = 0.3 if leans[fall] and fall + 1 < len(pitch) else 0.7
        sizes, rest = nnls(np.array([[1, -1, -low[i], -after[i]] for i in voiced]), measured) if voiced else ([0] * 4, 9.0)
        if not fall or sizes[3] >= FALL:
            found[fall] = float(rest)
    return found


def judged(wav, item, piece, listed):
    """The piece with what its pitch and its start say."""
    audio, rate = sf.read(str(wav))
    _, level = envelope(audio, rate, window=0.005, hop=0.001)
    f0, pitch = melody(audio, rate, item, piece["at"])
    piece = dict(piece, f0=f0, pitch=pitch, lost=bool(level[:10].max() > level.max() + LOST), accent=True, misses=0.0)
    if not listed.get(item):  # a sentence, or a word without an accent: judged by ear alone
        return piece
    found = misses(item, pitch)
    mine = min((found[k] for k in listed[item] if k in found), default=9.0)
    return dict(piece, accent=mine <= min(found.values()) + NEAR, misses=round(mine, 1))


def judge_all(work, voice, listed):
    """{item: its pieces, judged}"""
    heard = json.loads((work / f"heard-{voice}.json").read_text(encoding="utf-8"))
    names = [name.rpartition("-") for name in heard]
    wavs = [work / f"cuts/{voice}/{name}.wav" for name in heard]
    items, found = [item for item, _, _ in names], {}
    with ProcessPoolExecutor() as pool:
        pieces = pool.map(judged, wavs, items, heard.values(), [{i: listed.get(i)} for i in items], chunksize=16)
        for (item, _, seed), piece in zip(names, pieces):
            found.setdefault(item, []).append(dict(piece, seed=int(seed)))
    return found


def cost(piece):
    faults = piece["wrong"], not piece["accent"], piece["lost"]
    return *faults, abs(piece["away"]) + piece["misses"] - piece["sure"]


def doubts(piece):
    if piece["wrong"]:
        yield f"heard as {piece['heard']}"
    if not piece["accent"]:
        yield "another accent"
    if piece["lost"]:
        yield "the start is lost"


def main(work):
    listed, rows, requests, doubtful = accents(work), sounds(), {}, 0
    for voice in VOICES:
        if not (work / f"heard-{voice}.json").exists():
            continue
        cut = json.loads((work / f"pieces-{voice}.json").read_text(encoding="utf-8"))
        pieces = judge_all(work, voice, listed)
        # of the first reading alone: the choices must not change with what is read again
        usual = np.median([p["f0"] for mine in pieces.values() for p in mine if p["seed"] <= SEEDS])
        for item in [i for i in ITEMS if i in pieces]:
            row = rows.get((voice, item), {"state": "", "refused": ""})
            refused = [int(seed) for seed in row["refused"].split()]
            mine = [p for p in pieces[item] if p["seed"] not in refused]
            if row["state"] == "accepted" or not mine:
                continue
            for p in mine:
                p["away"] = round(float(12 * np.log2(max(p["f0"], 1) / usual)), 1)
            best = min(mine, key=cost)
            against = list(doubts(best))
            if against:
                doubtful += 1
                print(f"{voice} {SENTENCES.get(item, item)}: seed {best['seed']}", *against, sep="; ")
            name = f"{item}-{best['seed']}"
            if row["state"] == "waiting" and row["reading"] == cut[name]["reading"]:
                continue
            wav, mp3, source = work / f"cuts/{voice}/{name}.wav", mp3_of(voice, item), dict(cut[name])
            mp3.parent.mkdir(parents=True, exist_ok=True)
            tables.encode(wav, mp3)
            rows[voice, item] = dict(
                voice=voice,
                file=file_of(item),
                item=item,
                state="waiting",
                reading=source["reading"],
                place=source.pop("place"),
                refused=row["refused"],
                pcm=tables.digest(wav),
            )
            requests[source["reading"]] = source
    if not rows:
        raise SystemExit(f"nothing was heard: {work} has no heard-<voice>.json")
    save(rows, requests)
    states = [row["state"] for row in rows.values()]
    counts = ", ".join(f"{states.count(s)} {s}" for s in ("waiting", "accepted", "refused"))
    print(f"{counts}, {len(ITEMS) * len(VOICES) - len(rows)} without a file; {doubtful} doubtful")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser())
