"""Reads the words and sentences of the trial and cuts the words apart.

read.py <work folder> <voice> <seeds> [<item> ...]

    read.py ~/words calm 1-5                every reading once with each seed
    read.py ~/words calm 6-10 ビル 432825    only the readings that hold these

Every piece is finished as a kana of the set is and goes to <work folder>/cuts/<voice>/<item>-<seed>.wav.
"""

import sys
from pathlib import Path

import soundfile as sf

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
import tables
from engine import run
from items import READINGS, text
from sound_lib import cut_whole, finish, highpass, mono, segments

LIMIT = 78  # a reading is at most 6 s long


def pieces(audio, rate, count):
    """Cuts at the longest silences: っ is a silence too, but a shorter one than the pause after a word."""
    found = segments(audio, rate, min_gap=0.03, min_length=0.02)
    gaps = sorted(range(1, len(found)), key=lambda i: found[i][0] - found[i - 1][1])[-(count - 1) :]
    edges = [0, *sorted(gaps if count > 1 else []), len(found)]
    if len(edges) != count + 1:
        return []
    return [(found[a][0], found[b - 1][1]) for a, b in zip(edges, edges[1:])]


def main(work, voice, seeds, *wanted):
    first, _, last = seeds.partition("-")
    seeds = range(int(first), int(last or first) + 1)
    unknown = set(wanted) - {i for items in READINGS.values() for i in items}
    if unknown:
        raise SystemExit(f"not in the trial: {', '.join(sorted(unknown))} (a sentence goes by its number)")
    names = [r for r, items in READINGS.items() if not wanted or set(items) & set(wanted)]
    # the short sample: with calm_q14 and male_q14 the video memory runs out after one to four readings
    wav, said = tables.samples(work, {f"{voice}_q"})[f"{voice}_q"]
    same = dict(language="Japanese", max_tokens=LIMIT, voice_ref=wav, reference_text=said)
    left = [dict(id=f"{voice}_{r}_{s}", text=text(r), seed=s, **same) for r in names for s in seeds]
    folder = work / "cuts" / voice
    folder.mkdir(parents=True, exist_ok=True)
    while left:
        # when the video memory runs out, a new process goes on from the first reading that is missing
        wavs = run(work, left[0]["id"], left)
        if not wavs:
            break
        left = [r for r in left if r["id"] not in wavs]
        for name, path in wavs.items():
            _, reading, seed = name.split("_")
            audio, rate = sf.read(str(path))
            audio = highpass(mono(audio), rate, 55.0)
            found = pieces(audio, rate, len(READINGS[reading]))
            print(name, f"{len(audio) / rate:.1f} s", " ".join(f"{a:.2f}-{b:.2f}" for a, b in found) or "not cut")
            for item, (start, end), after in zip(READINGS[reading], found, [*found[1:], (len(audio) / rate + 0.05,)]):
                if wanted and item not in wanted:
                    continue
                piece = cut_whole(audio, rate, start, end, after[0] - 0.05 - end)
                sf.write(str(folder / f"{item}-{seed}.wav"), finish(piece, rate)[0], rate, subtype="PCM_16")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser(), *sys.argv[2:])
