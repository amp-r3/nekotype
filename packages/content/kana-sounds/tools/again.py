"""Reads a few sounds many times, to choose new variants from.

again.py <work folder> <batch> <sample> <language> <seeds> "<text>" "<the kana of each sound in it>"

    again.py ~/kana t1 calm_c Japanese 301-310 "りゃ。りゅ。りょ。" "リャ リュ リョ"

Katakana names a sound, as in sounds.tsv; "-" is a sound that is there only for its neighbours. Every cut is
finished like the files of the set and goes to <work folder>/new/<batch>/. A reading with another number of sounds
than the text is dropped. judge.py then ranks the cuts.
"""

import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

import tables
from closure import closure
from engine import run
from sound_lib import finished, measure, mono, segments, highpass

LIMIT = 78


def main(work, batch, sample, language, seeds, text, kana):
    first, _, last = seeds.partition("-")
    kana = kana.split()
    wav, said = tables.samples(work, {sample})[sample]
    requests = [
        dict(
            id=f"{batch}_{seed}",
            text=text,
            language=language,
            seed=seed,
            max_tokens=LIMIT,
            voice_ref=wav,
            reference_text=said,
        )
        for seed in range(int(first), int(last or first) + 1)
    ]
    folder = work / "new" / batch
    folder.mkdir(parents=True, exist_ok=True)
    cuts, dropped = [], []
    for reading, path in run(work, batch, requests).items():
        audio, rate = sf.read(str(path))
        if len(segments(highpass(mono(audio), rate, 55.0), rate)) != len(kana):
            dropped.append(reading)
            continue
        for place, name in enumerate(kana, 1):
            if name == "-":
                continue
            piece, rate = finished(path, place)
            file = folder / f"{reading}-{place}.wav"
            sf.write(str(file), piece, rate, subtype="PCM_16")
            heard = sf.read(str(file))[0]
            cuts.append(
                dict(kana=name, reading=reading, place=place, **measure(heard, rate), **closure(heard, rate))
            )
    audio, rate = sf.read(str(wav))
    sounds = [
        measure(audio[int(start * rate) : int(end * rate)], rate) for start, end in segments(audio, rate)
    ]
    voice = {name: float(np.median([s[name] for s in sounds])) for name in ("f0", "length")}
    request = dict(batch=batch, sample=sample, language=language, text=text, limit=LIMIT)
    (work / "new" / f"{batch}.json").write_text(
        json.dumps({"request": request, "voice": voice, "cuts": cuts}, ensure_ascii=False, indent=1),
        encoding="utf-8",
    )
    print(
        f"{len(cuts)} cuts in {folder}; readings with another number of sounds: {' '.join(dropped) or 'none'}"
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser(), *sys.argv[2:])
