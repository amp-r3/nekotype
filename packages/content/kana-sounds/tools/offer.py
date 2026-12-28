"""Offers cuts of again.py as variants on the page: offer.py <work folder> <batch> <voice> <file>=<cut>,<cut> ...

    offer.py ~/kana t1 calm rya=t1_303-1,t1_301-1 ryu=t1_307-2

The cuts get the next free numbers of variants. Their files, their rows and the readings they come from go into the set,
and so does the sample if it is new. Nothing in the set changes until accept.py takes a variant.
"""

import json
import sys
from pathlib import Path

import tables
from accept import update_page


def main(work, batch, voice, choices):
    new = json.loads((work / "new" / f"{batch}.json").read_text(encoding="utf-8"))
    request, cuts = new["request"], {f"{c['reading']}-{c['place']}": c for c in new["cuts"]}
    sounds, readings = tables.rows("sounds.tsv"), tables.rows("readings.tsv")
    if any(r["batch"] == batch for r in readings):
        raise SystemExit(f"readings.tsv has a batch {batch} already: read again under another name")
    offered = []
    for choice in choices:
        file, _, names = choice.partition("=")
        mine = [s for s in sounds if (s["voice"], s["file"]) == (voice, file)]
        for number, name in enumerate(names.split(","), max(int(s["variant"] or 0) for s in mine) + 1):
            if name not in cuts or cuts[name]["kana"] != mine[0]["katakana"]:
                raise SystemExit(f"{name}: no such cut of {file} in the batch {batch}")
            place = dict(reading=cuts[name]["reading"], place=str(cuts[name]["place"]))
            place["pcm"] = tables.digest(work / "new" / batch / f"{name}.wav")
            offered.append((name, {**mine[0], "variant": str(number), "state": "variant", **place}))
    for name, sound in offered:
        tables.encode(work / "new" / batch / f"{name}.wav", tables.mp3_of(sound))
        print(f"{tables.place_of(sound)}: {name}")
    sample = tables.HERE / f"voices/{request['sample']}"
    if not sample.with_suffix(".flac").exists():
        mine = work / "samples" / request["sample"]
        tables.encode(mine.with_suffix(".wav"), sample.with_suffix(".flac"))
        tables.write(sample.with_suffix(".txt"), mine.with_suffix(".txt").read_text(encoding="utf-8") + "\n")
    for reading in sorted({s["reading"] for _, s in offered}, key=lambda r: int(r.rsplit("_", 1)[1])):
        row = dict(batch=batch, reading=reading, sample=request["sample"], language=request["language"])
        readings.append(
            {
                **row,
                "text": request["text"],
                "seed": reading.rsplit("_", 1)[1],
                "limit": str(request["limit"]),
            }
        )
    sounds += [s for _, s in offered]
    tables.save("readings.tsv", readings)
    tables.save("sounds.tsv", sounds)
    update_page(sounds)


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser(), sys.argv[2], sys.argv[3], sys.argv[4:])
