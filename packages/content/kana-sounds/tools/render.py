"""Reads the sounds again from the tables and compares them with the lossless files.

render.py <work folder> [batch ...]    every batch without names, which takes about 10 minutes

A reading depends on its seed, its length limit and the sample of the voice, and also on a longer sample
read earlier in the same process, so a batch runs whole and in its order. With the engine and the model of
README.md, on the video card they were made on, the sounds come out bit for bit.
"""

import sys
from pathlib import Path

import numpy as np
import soundfile as sf

import tables
from engine import run
from sound_lib import finished

work, wanted = Path(sys.argv[1]), sys.argv[2:]
readings = tables.rows("readings.tsv")
sounds = {}
for sound in tables.rows("sounds.tsv"):
    sounds.setdefault(sound["reading"], []).append(sound)


def read(batch, requests):
    """When the video memory runs out, a new process goes on from the first reading that is missing."""
    found = {}
    while left := [r for r in requests if r["id"] not in found]:
        more = run(work, batch, left)
        if not more:
            break
        found.update(more)
    return found


same, differ = 0, []
for batch in dict.fromkeys(r["batch"] for r in readings):
    if wanted and batch not in wanted:
        continue
    mine = [r for r in readings if r["batch"] == batch]
    said = tables.samples(work, {r["sample"] for r in mine})
    wavs = read(
        batch,
        [
            dict(
                id=r["reading"],
                text=r["text"],
                language=r["language"],
                seed=int(r["seed"]),
                max_tokens=int(r["limit"]),
                voice_ref=said[r["sample"]][0],
                reference_text=said[r["sample"]][1],
            )
            for r in mine
        ],
    )
    for reading, wav in wavs.items():
        for sound in sounds.get(reading, []):
            place = tables.place_of(sound)
            piece, rate = finished(wav, int(sound["place"]))
            made = work / "again" / f"{place}.wav"
            made.parent.mkdir(parents=True, exist_ok=True)
            sf.write(str(made), piece, rate, subtype="PCM_16")
            stored, _ = sf.read(str(tables.HERE / f"flac/{place}.flac"), dtype="int16")
            if np.array_equal(stored, sf.read(str(made), dtype="int16")[0]):
                same += 1
            else:
                differ.append(place)
    print(f"   {same} sounds are the same so far; differ: {' '.join(differ) or 'none'}", flush=True)
