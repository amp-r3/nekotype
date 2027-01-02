"""Reads the words of the set and the sentences, and cuts the words apart.

read.py <work folder> <voice> <seeds> [refused | <item> ...]

    read.py ~/words calm 1-5                everything once with each seed; run again, it goes on where it stopped
    read.py ~/words calm 6-10 refused       what the maintainer refused, in other rows
    read.py ~/words calm 11-15 ビル 432825   only these: a word by its main spelling, a sentence by its number

Every piece is finished as a kana of the set is and goes to <work folder>/cuts/<voice>/<item>-<seed>.wav;
<work folder>/pieces-<voice>.json says which reading it was cut from.
"""

import json
import sys
from pathlib import Path

import soundfile as sf

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
import tables
from engine import run
from items import ITEMS, readings, sounds, text
from sound_lib import cut_whole, finish, highpass, mono, segments

LIMIT = 78  # a reading is at most 6 s long
AT_ONCE = 100  # the readings of one process, which take under 4 minutes of its 7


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
    if wanted == ("refused",):
        wanted = [item for (v, item), row in sounds().items() if v == voice and row["state"] == "refused"]
        if not wanted:
            raise SystemExit(f"nothing of {voice} is refused")
    unknown = set(wanted) - set(ITEMS)
    if unknown:
        raise SystemExit(f"not in the set: {', '.join(sorted(unknown))} (a sentence goes by its number)")
    rows = readings(voice, seeds[0], set(wanted) or None)
    # the short sample: with calm_q14 and male_q14 the video memory runs out after one to four readings
    sample = f"{voice}_q"
    wav, said = tables.samples(work, {sample})[sample]
    same = dict(language="Japanese", max_tokens=LIMIT, voice_ref=wav, reference_text=said)
    folder, file = work / "cuts" / voice, work / f"pieces-{voice}.json"
    folder.mkdir(parents=True, exist_ok=True)
    known = json.loads(file.read_text(encoding="utf-8")) if file.exists() else {}
    left = [
        dict(id=f"{name}_{s}", text=text(row), seed=s, **same)
        for name, (row, own) in rows.items()
        for s in seeds
        if any(known.get(f"{i}-{s}", {}).get("reading") != f"{name}_{s}" for i in own)
    ]
    total, uncut = len(left), []
    while left:
        # when the video memory runs out, a new process goes on from the first reading that is missing
        wavs = run(work, left[0]["id"], left[:AT_ONCE])
        if not wavs:
            break
        done = {r["id"]: r for r in left if r["id"] in wavs}
        left = [r for r in left if r["id"] not in wavs]
        for name, path in wavs.items():
            request = done[name]
            row, own = rows[name.rpartition("_")[0]]
            audio, rate = sf.read(str(path))
            audio = highpass(mono(audio), rate, 55.0)
            found = pieces(audio, rate, len(row))
            if not found:
                uncut.append(name)
            ends = [*found[1:], (len(audio) / rate + 0.05,)]
            for place, (item, (start, end), after) in enumerate(zip(row, found, ends), 1):
                if item not in own:
                    continue
                piece = cut_whole(audio, rate, start, end, after[0] - 0.05 - end)
                seed = request["seed"]
                sf.write(str(folder / f"{item}-{seed}.wav"), finish(piece, rate)[0], rate, subtype="PCM_16")
                record = dict(reading=name, sample=sample, language="Japanese", text=request["text"])
                known[f"{item}-{seed}"] = {k: str(v) for k, v in dict(record, seed=seed, limit=LIMIT, place=place).items()}
        file.write_text(json.dumps(known, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{voice}: {total - len(left)} of {total} readings", flush=True)
    if uncut:
        print(f"not cut: {', '.join(uncut)}")
    if left:
        raise SystemExit(f"{len(left)} readings are missing, from {left[0]['id']} on: see runs/{left[0]['id']}/log.txt")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser(), *sys.argv[2:])
