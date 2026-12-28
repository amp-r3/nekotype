"""Reads the sounds of a voice in passes and scores every cut into <work>/bank/<voice>/. Needs recogniser.py running.

passes.py <work folder> <voice> <sample> <pass> ...

    0 1      every row once in each pass; the passes start at different places of the row
    weak:5   only the sounds that choose.py still finds missing, doubtful or poor, three times, each time among other
             neighbours; 5 is the number of the pass
    v        the row ヴ, read as Italian and French: in Japanese the model says [b]
"""

import json
import random
import sys
import time
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parent.parent)]
import tables
from engine import run
from kana import ALL, ROWS, order, text
from takes import score

V_ROW = ["ヴァ", "ヴィ", "ヴ", "ヴェ", "ヴォ"]
V_TEXTS = {"it": ("Italian", "Va. Vi. Vu. Ve. Vo."), "fr": ("French", "Va. Vi. Vou. Vé. Vo.")}
V_PASS = 90
POOR = 4.5  # the cost in final/<voice>.json from which a sound is read again


def read(work, name, requests):
    """An answer that does not fit the video memory ends the process. The one that failed gets another seed,
    which stays in its request: requests_<pass>.json tells how each reading was made."""
    found = {}
    for _ in range(5):
        left = [r for r in requests if r["id"] not in found]
        if not left:
            break
        if found:
            left[0]["seed"] += 7919
        found.update(run(work, name, left))
    return found


def weak_rows(work, voice, number, times=3):
    """Groups of four or five weak sounds, so that a chance fault does not repeat."""
    done = json.loads((work / f"final/{voice}.json").read_text(encoding="utf-8"))["sounds"]
    weak = [k for k in ALL if k not in done or done[k]["doubt"] or done[k]["total"] > POOR]
    if (work / f"bank/{voice}/pass_{V_PASS}.json").exists():
        weak = [k for k in weak if k not in V_ROW]
    rng, rows = random.Random(100 * number + len(weak)), []
    for _ in range(times):
        pool = weak[:]
        rng.shuffle(pool)
        while len(pool) % 5 and len(pool) % 5 < 3:
            pool.append(rng.choice([k for k in ALL if k not in pool]))
        rows += [pool[i : i + 5] for i in range(0, len(pool), 5)]
    return rows


def main(work, voice, sample, passes):
    wav, said = tables.samples(work, {sample})[sample]
    same = {"voice_ref": wav, "reference_text": said}
    for what in passes:
        kind, _, number = what.rpartition(":")
        started = time.time()
        if what == "v":
            number, limit = V_PASS, 80
            asked = {f"{n}{s}": (V_ROW, *V_TEXTS[n], 50 + s) for n in V_TEXTS for s in (1, 2, 3)}
        else:
            number, limit = int(number), 78
            rows = weak_rows(work, voice, number) if kind == "weak" else [order(row, number) for row in ROWS]
            asked = {
                f"r{i:02d}": (row, "Japanese", text(row), 1000 * (number + 1) + i)
                for i, row in enumerate(rows)
            }
        name = f"{voice}_p{number}"
        requests = [
            dict(id=f"{name}_{i}", text=words, language=language, seed=seed, max_tokens=limit, **same)
            for i, (_, language, words, seed) in asked.items()
        ]
        wavs = read(work, name, requests)
        readings = [{"wav": wav, "kana": asked[i.rsplit("_", 1)[1]][0]} for i, wav in wavs.items()]
        cuts = score(work, readings, name)
        if what == "v":
            # the recogniser has no [v]: only the readings that split into exactly five sounds count
            cuts = [{**c, "v": 1, "want": V_ROW[c["index"]]} for c in cuts if c["count"] == 5]
        bank = work / "bank" / voice
        bank.mkdir(parents=True, exist_ok=True)
        (bank / f"pass_{number}.json").write_text(json.dumps(cuts, ensure_ascii=False), encoding="utf-8")
        (bank / f"requests_{number}.json").write_text(
            json.dumps(requests, ensure_ascii=False, indent=1, default=str), encoding="utf-8"
        )
        sure = {
            c["want"]
            for c in cuts
            if c["want"] and max(c["ctc"].get("share", 0), (c["ctx"] or {}).get("share", 0)) > 0.5
        }
        print(
            f"{name}: {len(cuts)} cuts, {len(sure)} sounds confirmed, {time.time() - started:.0f} s",
            flush=True,
        )


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser(), sys.argv[2], sys.argv[3], sys.argv[4:])
