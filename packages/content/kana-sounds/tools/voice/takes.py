"""Cuts readings into single sounds, measures them and asks the recogniser about each."""

import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from sound_lib import cut, highpass, measure, mono, noise_floor, place_in, segments


def ask(work, name, questions, timeout=300):
    """Puts questions to recogniser.py and waits for the answers."""
    if not questions:
        return []
    folder = work / "questions"
    folder.mkdir(parents=True, exist_ok=True)
    asked, answered = folder / f"{name}.ask", folder / f"{name}.answer"
    answered.unlink(missing_ok=True)
    part = folder / f"{name}.new"
    part.write_text(json.dumps(questions, ensure_ascii=False), encoding="utf-8")
    os.replace(part, asked)
    end = time.time() + timeout
    while not answered.exists():
        if time.time() > end:
            raise SystemExit("no answer: is recogniser.py running with the same work folder?")
        time.sleep(0.2)
    return json.loads(answered.read_text(encoding="utf-8"))


def split(reading, folder):
    """The sounds of one reading, each in its own file, with their measures."""
    audio, rate = sf.read(str(reading["wav"]))
    audio = mono(audio)
    if np.abs(audio).max() < 0.02:
        return []  # silence, which must never be raised to a sound
    audio = highpass(audio, rate, 55.0)
    found, wanted, rows = segments(audio, rate), reading["kana"], []
    for i in range(len(found)):
        start, end, room = place_in(found, i, len(audio) / rate)
        piece = cut(audio, rate, start, end, after=float(np.clip(room, 0.02, 0.16)))
        file = folder / f"{reading['wav'].stem}__{i}.wav"
        sf.write(str(file), piece, rate, subtype="FLOAT")
        rows.append(
            {
                "take": reading["wav"].stem, "wav": reading["wav"], "cut": file, "index": i, "rate": rate,
                "count": len(found), "expected": len(wanted), "choices": wanted, "floor": noise_floor(audio, rate),
                "want": wanted[i] if len(found) == len(wanted) else None, **measure(piece, rate),
            }
        )  # fmt: skip
    return rows


def score(work, readings, name):
    """readings: [{"wav": Path, "kana": [...]}]. Every sound gets "ctc", its verdict alone, and "ctx", in its row."""
    folder = work / "cuts" / name
    folder.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        rows = [row for part in pool.map(lambda r: split(r, folder), readings) for row in part]
    inside = lambda path: str(path.relative_to(work))
    guess = lambda r: r["want"] or r["choices"][min(r["index"], len(r["choices"]) - 1)]
    verdicts = ask(work, f"{name}_alone", [{"wav": inside(r["cut"]), "want": guess(r)} for r in rows])
    for row, verdict in zip(rows, verdicts):
        row["ctc"] = verdict or {"top": []}
        if row["want"] is None and verdict:
            # the count is off: accept a sound only where the recogniser is sure of one of the row
            first, share = verdict["top"][0]
            if first in row["choices"] and share > 0.6:
                row["want"] = first
                row["ctc"] |= {"want": first, "share": share, "rank": 1}
    whole = {
        r["take"]: {"wav": inside(r["wav"]), "kana": r["choices"]}
        for r in rows
        if r["count"] == r["expected"]
    }
    found = dict(zip(whole, ask(work, f"{name}_row", list(whole.values()))))
    for row in rows:
        row["ctx"] = (found.get(row["take"]) or {row["index"]: None})[row["index"]]
        row["wav"], row["cut"] = inside(row["wav"]), inside(row["cut"])
    return rows
