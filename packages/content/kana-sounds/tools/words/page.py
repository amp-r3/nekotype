"""Makes the page to listen to: page.py <work folder>  ->  <work folder>/listen.html

One file that holds the sounds too, opened from the disk. After a second reading it has only what was read again.
"""

import base64
import json
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
import tables
from pick import SEEDS, accents
from items import READINGS, SENTENCES

EMPTY = "{ reading: 1, items: [] }"  # in page.html


def main(work):
    chosen = json.loads((work / "chosen.json").read_text(encoding="utf-8"))
    again = any(c["seed"] > SEEDS for c in chosen.values())
    listed, items = accents(work), []
    for item in [i for read in READINGS.values() for i in read]:
        sounds = {}
        for voice in ("calm", "male"):
            one = chosen.get(f"{voice}/{item}")
            if one and (one["seed"] > SEEDS) == again:
                mp3 = (work / f"mp3/{voice}/{item}.mp3").read_bytes()
                sounds[voice] = "data:audio/mpeg;base64," + base64.b64encode(mp3).decode()
        if sounds:
            items.append([item, SENTENCES.get(item, item), sorted(listed.get(item, [])), sounds])
    html = Path(__file__).with_name("page.html").read_text(encoding="utf-8")
    if html.count(EMPTY) != 1:
        raise SystemExit("page.html has no place for the items")
    trial = json.dumps({"reading": 2 if again else 1, "items": items}, ensure_ascii=False)
    tables.write(work / "listen.html", html.replace(EMPTY, trial))
    print(f"{work / 'listen.html'}: {sum(len(i[3]) for i in items)} sounds")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser())
