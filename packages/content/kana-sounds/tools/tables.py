"""The two tables of the set: sounds.tsv, one row per file, and readings.tsv, one row per request to the engine."""

import csv
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
FFMPEG = ["ffmpeg", "-v", "error", "-y"]
MP3 = ["-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k"]
FLAC = [
    "-map_metadata",
    "-1",
    "-fflags",
    "+bitexact",
    "-c:a",
    "flac",
    "-compression_level",
    "12",
    "-metadata_header_padding",
    "0",
]


def rows(name):
    with open(HERE / name, encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file, delimiter="\t"))


def save(name, table):
    lines = ["\t".join(r) for r in [table[0].keys(), *(r.values() for r in table)]]
    (HERE / name).write_text("\n".join(lines) + "\n", encoding="utf-8")


def place_of(sound):
    """The folder and the name of a sound: calm/ryu, or calm-variants/ryu-2."""
    return (
        f"{sound['voice']}-variants/{sound['file']}-{sound['variant']}"
        if sound["variant"]
        else f"{sound['voice']}/{sound['file']}"
    )


def samples(work, names):
    """Unpacks samples of the voices for the engine; returns {name: (WAV file, what is said in it)}."""
    folder = Path(work) / "refs"
    folder.mkdir(parents=True, exist_ok=True)
    found = {}
    for name in sorted(names):
        wav = folder / f"{name}.wav"
        if not wav.exists():
            subprocess.run([*FFMPEG, "-i", str(HERE / f"voices/{name}.flac"), str(wav)], check=True)
        found[name] = wav, (HERE / f"voices/{name}.txt").read_text(encoding="utf-8").strip()
    return found
