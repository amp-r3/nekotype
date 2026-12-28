"""Designs a voice from a description and makes a sample of it. Needs Irodori-TTS, and recogniser.py running.

design.py <work folder> caption <voice> "<description in Japanese>"    か行 in five voices that fit the description
design.py <work folder> rows <voice> <seed>                            more rows in the voice of the seed you chose
design.py <work folder> sample <voice> <name> <pitch in Hz> [count]    joins its clearest sounds into a sample

Every seed is another person, so listen to <work>/runs/<voice>_caption/out before the second step.
"""

import json
import sys
from pathlib import Path

import numpy as np

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parent.parent)]
from engine import IRODORI, run
from kana import ALL, text, written
from sample import join, write
from takes import score

ROWS = ["アイウエオ", "サシスセソ", "ナニヌネノ", "マミムメモ", "ラリルレロ", "ガギグゲゴ"]
# sounds with a consonant and one vowel: a lone vowel or a long sound is a poor example of the manner
EXAMPLES = "カキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモラリルレロガギグゲゴザジズゼゾダデドバビブベボパピプペポ"


def read(work, voice, step, requests, kana):
    name = f"{voice}_{step}"
    wavs = run(work, name, requests, model=IRODORI, task="vdes")
    cuts = score(work, [{"wav": wav, "kana": kana[i]} for i, wav in wavs.items()], name)
    save(work, name, cuts)
    for reading in wavs:
        mine = [c for c in cuts if c["take"] == reading]
        right = sum(c["ctc"].get("rank") == 1 for c in mine)
        pitch = np.median([c["f0"] for c in mine if c["f0"] > 0] or [0])
        print(f"{reading}: {right} of {len(kana[reading])} sounds recognised, {pitch:.0f} Hz")


def save(work, name, data):
    (work / "design").mkdir(parents=True, exist_ok=True)
    (work / f"design/{name}.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def load(work, name):
    return json.loads((work / f"design/{name}.json").read_text(encoding="utf-8"))


def caption(work, voice, description):
    save(work, voice, {"caption": description})
    options = {"caption": description, "no_ref": True, "num_inference_steps": 32}
    requests = [
        dict(id=f"{voice}_{s}", text=text("カキクケコ"), seed=s, options=options) for s in range(1, 6)
    ]
    read(work, voice, "caption", requests, {r["id"]: list("カキクケコ") for r in requests})


def rows(work, voice, seed):
    chosen = f"{voice}_{seed}"
    save(work, voice, load(work, voice) | {"reading": chosen})
    options = {"caption": load(work, voice)["caption"], "no_ref": False, "num_inference_steps": 24}
    same = dict(seed=11, voice_ref=work / f"runs/{voice}_caption/out/{chosen}.wav", options=options)
    kana = {f"{voice}_row{i}": list(row) for i, row in enumerate(ROWS)}
    read(work, voice, "rows", [dict(id=i, text=text(row), **same) for i, row in kana.items()], kana)


def cost(cut, share, pitch):
    """Low for a clear sound of the usual pitch, 300 ms long, that ends level."""
    if cut["f0"] <= 0:
        return 99
    return (
        12 * abs(np.log2(cut["f0"] / pitch))
        + 5 * abs(np.log(cut["length"] / 0.30))
        + 0.6 * max(0, abs(cut["f0_end"]) - 1)
        + 0.15 * max(0, 20 - cut["hnr"])
        + 8 * (1 - share)
        + 0.3 * max(0, cut["click"] - 11)
    )


def clearest(cuts, pitch, count):
    """The best cut of each kana the recogniser is sure of, and the best of those: [(kana, cut)]."""
    best = {}
    for cut in cuts:
        kana, share = (cut["ctc"]["top"] or [["", 0]])[0]
        if share > 0.8 and kana in EXAMPLES:
            best.setdefault(kana, []).append((cost(cut, share, pitch), cut["cut"]))
    best = {kana: min(found) for kana, found in best.items()}
    chosen = sorted(best, key=lambda kana: best[kana][0])[:count]
    return [(kana, best[kana][1]) for kana in sorted(chosen, key=ALL.index)]


def sample(work, voice, name, pitch, count="14"):
    chosen = load(work, voice)["reading"]
    cuts = [c for c in load(work, f"{voice}_caption") if c["take"] == chosen] + load(work, f"{voice}_rows")
    found = clearest(cuts, float(pitch), int(count))
    write(work, name, *join([work / file for _, file in found], 0.36), [written(k) + "。" for k, _ in found])


if __name__ == "__main__":
    steps = {"caption": caption, "rows": rows, "sample": sample}
    steps[sys.argv[2]](Path(sys.argv[1]).expanduser(), *sys.argv[3:])
