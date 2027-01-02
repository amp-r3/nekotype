"""Takes what the maintainer heard: mark.py <file with the result of a page>, or the result on the standard input

Each line of it is a voice, a mark and the items with their seeds: "calm bad キッチン=4 432825=1". A good sound becomes
`accepted`; a bad one loses its file and is `refused` until another reading takes its place. Nothing changes when a
line names a sound that is not there, such as one that was read again since.
"""

import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
from items import ITEMS, VOICES, mp3_of, save, seed_of, sounds


def main(result):
    rows, plan, faults = sounds(), {}, []
    for line in result.splitlines():
        voice, mark, *names = [*line.split(), "", ""]
        if voice not in VOICES or mark not in ("good", "bad"):
            continue
        for name in filter(None, names):
            item, _, seed = name.partition("=")
            row = rows.get((voice, item))
            if row is None or row["state"] == "refused" or str(seed_of(row)) != seed:
                faults.append(f"{voice} {name} is not in the set")
            elif plan.setdefault((voice, item), mark) != mark:
                faults.append(f"{voice} {name} is both good and bad")
    if faults or not plan:
        raise SystemExit("\n".join(faults) or "the result names no sound")
    for key, mark in plan.items():
        row = rows[key]
        row["state"] = "accepted" if mark == "good" else "refused"
        if mark == "bad":
            row["refused"] = f"{row['refused']} {seed_of(row)}".strip()
            mp3_of(*key).unlink()
    save(rows, {})
    for voice in VOICES:
        mine = [row["state"] for (v, _), row in rows.items() if v == voice]
        refused = [item for (v, item), row in rows.items() if v == voice and row["state"] == "refused"]
        print(f"{voice}: {mine.count('accepted')} of {len(ITEMS)} accepted, {mine.count('waiting')} waiting")
        if refused:
            print(f"{voice}, refused: {' '.join(refused)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]).read_text(encoding="utf-8") if len(sys.argv) > 1 else sys.stdin.read())
