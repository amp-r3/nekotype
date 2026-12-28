"""Puts chosen variants into the set: accept.py calm ve=1 rya=3 ri=0

The number is that of the variant on listen.html; 0 keeps the sound the set has. The sound becomes
accepted, and its variants are deleted with their rows: git keeps them. Needs Python 3.9 and nothing else.
"""

import re
import shutil
import sys

import tables


def accept(voice, choices):
    sounds = tables.rows("sounds.tsv")
    plan = []
    for choice in choices:
        file, _, number = choice.partition("=")
        mine = [s for s in sounds if (s["voice"], s["file"]) == (voice, file)]
        now = next((s for s in mine if not s["variant"]), None)
        taken = next((s for s in mine if s["variant"] == number), now if number == "0" else None)
        if now is None or taken is None:
            have = ", ".join(s["variant"] for s in mine if s["variant"]) or "none"
            raise SystemExit(
                f"{choice}: no such sound or variant of the voice {voice}; variants of {file}: {have}"
            )
        plan.append((now, taken, [s for s in mine if s["variant"]]))
    for now, taken, variants in plan:
        for kind in ("flac", "mp3"):
            if taken is not now:
                shutil.copyfile(path(kind, taken), path(kind, now))
            for variant in variants:
                path(kind, variant).unlink()
        now.update(state="accepted", reading=taken["reading"], place=taken["place"])
        sounds = [s for s in sounds if s not in variants]
        print(f"{voice} {now['file']}: {'variant ' + taken['variant'] if taken is not now else 'kept'}")
    for kind in ("flac", "mp3"):
        folder = tables.HERE / kind / f"{voice}-variants"
        if folder.exists() and not any(folder.iterdir()):
            folder.rmdir()
    tables.save("sounds.tsv", sounds)
    update_page(sounds)


def path(kind, sound):
    return tables.HERE / kind / f"{tables.place_of(sound)}.{kind}"


def update_page(sounds):
    """The page names the sounds that still have variants."""
    left = {}
    for s in sounds:
        if s["variant"]:
            mine = left.setdefault(s["voice"], {})
            mine[s["file"]] = mine.get(s["file"], 0) + 1
    text = ", ".join(
        f"{v}: {{ {', '.join(f'{f}: {n}' for f, n in mine.items())} }}" for v, mine in left.items()
    )
    page = tables.HERE / "listen.html"
    line = f"const VARIANTS = {{ {text} }};" if text else "const VARIANTS = {};"
    html, found = re.subn(
        r"const VARIANTS = \{.*?\};", line, page.read_text(encoding="utf-8"), flags=re.DOTALL
    )
    if found != 1:
        raise SystemExit("listen.html has no list of variants to update")
    tables.write(page, html)


if __name__ == "__main__":
    accept(sys.argv[1], sys.argv[2:])
