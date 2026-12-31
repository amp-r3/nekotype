"""Takes the best piece of every item in both voices: pick.py <work folder>

A piece is right when the recogniser writes down the right phonemes, the pitch of a word falls where the accent says,
and the start is not lost. Of the right ones wins the nearest to the usual pitch of the voice and to its accent, and the
surest to the recogniser. <work folder>/accents.txt is data/source_files/raw/accents.txt of Kanjium at commit 9ebca45:
any accent that it lists for the word will do.

Of an item that was read again only the new seeds count. The pieces go to <work folder>/mp3/<voice>/<item>.mp3, and
<work folder>/chosen.json says which they are and what speaks against them.
"""

import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.optimize import nnls

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
import tables
from items import READINGS, SENTENCES, spoken
from sound_lib import envelope, pitch_track

SEEDS = 5  # of one reading: 1-5, then 6-10 for what was refused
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
    return found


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
    if item in SENTENCES:  # its accents are judged by ear alone
        return piece
    found = misses(item, pitch)
    mine = min((found[k] for k in listed[item] if k in found), default=9.0)
    return dict(piece, accent=mine <= min(found.values()) + NEAR, misses=round(mine, 1))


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
    listed, chosen = accents(work), {}
    for voice in ("calm", "male"):
        pieces = {}
        for name, piece in json.loads((work / f"heard-{voice}.json").read_text(encoding="utf-8")).items():
            item, _, seed = name.rpartition("-")
            mine = judged(work / f"cuts/{voice}/{name}.wav", item, piece, listed)
            pieces.setdefault(item, []).append(dict(mine, seed=int(seed)))
        # without the new seeds: a second reading must not change what was accepted in the first
        usual = np.median([p["f0"] for mine in pieces.values() for p in mine if p["seed"] <= SEEDS])
        for item in [i for items in READINGS.values() for i in items if i in pieces]:
            mine = [p for p in pieces[item] if p["seed"] > SEEDS] or pieces[item]
            for p in mine:
                p["away"] = round(float(12 * np.log2(max(p["f0"], 1) / usual)), 1)
            best = min(mine, key=cost)
            wav, mp3 = work / f"cuts/{voice}/{item}-{best['seed']}.wav", work / f"mp3/{voice}/{item}.mp3"
            mp3.parent.mkdir(parents=True, exist_ok=True)
            tables.encode(wav, mp3)
            right = [sum(not p["wrong"] for p in mine), sum(p["accent"] for p in mine), len(mine)]
            chosen[f"{voice}/{item}"] = dict(best, right=right, bytes=mp3.stat().st_size, pcm=tables.digest(wav))
            said = f"right phonemes in {right[0]} of {right[2]}"
            if item not in SENTENCES:
                said += f", accent in {right[1]}"
            print(f"{voice} {item}: seed {best['seed']}", said, *doubts(best), sep="; ")
    (work / "chosen.json").write_text(json.dumps(chosen, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser())
