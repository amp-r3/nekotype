"""Makes the pages to listen to what waits for it: page.py <folder> [accents.txt]  ->  <folder>/listen-1.html, ...

Each page holds its sounds too and is opened from the disk. Only this step and mark.py are needed on the computer of
the one who listens: the sounds come from word-sounds/. With accents.txt (see pick.py) a word shows its accent.
"""

import base64
import json
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
import tables
from items import ITEMS, SENTENCES, VOICES, mp3_of, seed_of, sounds

PART = 50  # items of a page, in both voices: about 8 minutes
EMPTY = "{ part: 1, parts: 1, items: [] }"  # in page.html


def main(folder, listed):
    rows, items = sounds(), []
    for item in ITEMS:
        heard = {}
        for voice in VOICES:
            row = rows.get((voice, item))
            if row and row["state"] == "waiting":
                mp3 = base64.b64encode(mp3_of(voice, item).read_bytes()).decode()
                heard[voice] = [seed_of(row), f"data:audio/mpeg;base64,{mp3}"]
        if heard:
            items.append([item, SENTENCES.get(item, item), sorted(listed.get(item, [])), heard])
    for old in folder.glob("listen-*.html"):
        old.unlink()
    if not items:
        raise SystemExit("nothing waits to be heard")
    html = Path(__file__).with_name("page.html").read_text(encoding="utf-8")
    if html.count(EMPTY) != 1:
        raise SystemExit("page.html has no place for the items")
    parts = [items[i : i + PART] for i in range(0, len(items), PART)]
    for n, part in enumerate(parts, 1):
        data = json.dumps({"part": n, "parts": len(parts), "items": part}, ensure_ascii=False)
        tables.write(folder / f"listen-{n}.html", html.replace(EMPTY, data))
        print(f"{folder / f'listen-{n}.html'}: {sum(len(i[3]) for i in part)} sounds")


if __name__ == "__main__":
    listed = {}
    if len(sys.argv) > 2:
        from pick import accents

        listed = accents(Path(sys.argv[2]).expanduser().resolve().parent)
    main(Path(sys.argv[1]).expanduser(), listed)
