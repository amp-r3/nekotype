"""The two tables of the set: sounds.tsv, one row per file, and readings.tsv, one row per request to the engine."""

import csv
import hashlib
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
FFMPEG = ["ffmpeg", "-v", "error", "-y"]
MP3 = ["-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k"]
FLAC = ["-map_metadata", "-1", "-fflags", "+bitexact", "-c:a", "flac", "-compression_level", "12"]
FLAC += ["-metadata_header_padding", "0"]


def rows(name):
    with open(HERE / name, encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file, delimiter="\t"))


def write(path, text):
    """With the line ends of the repository, on Windows too."""
    with open(path, "w", encoding="utf-8", newline="\n") as file:
        file.write(text)


def save(name, table):
    lines = ["\t".join(r) for r in [table[0].keys(), *(r.values() for r in table)]]
    write(HERE / name, "\n".join(lines) + "\n")


def place_of(sound):
    """The folder and the name of a sound: calm/ryu, or calm-variants/ryu-2."""
    if sound["variant"]:
        return f"{sound['voice']}-variants/{sound['file']}-{sound['variant']}"
    return f"{sound['voice']}/{sound['file']}"


def encode(wav, file):
    """A finished sound or a sample as FLAC or MP3, by the name of the file."""
    file.parent.mkdir(exist_ok=True)
    subprocess.run(
        [*FFMPEG, "-i", str(wav), *(FLAC if file.suffix == ".flac" else MP3), str(file)], check=True
    )


def digest(wav):
    """The column `pcm`: SHA-256 of the 16-bit samples of a finished sound before MP3."""
    command = [*FFMPEG, "-i", str(wav), "-f", "s16le", "-c:a", "pcm_s16le", "-"]
    return hashlib.sha256(subprocess.run(command, capture_output=True, check=True).stdout).hexdigest()


def mp3_of(sound):
    return HERE / f"mp3/{place_of(sound)}.mp3"


def samples(work, names):
    """The samples of the voices for the engine; returns {name: (WAV file, what is said in it)}.

    A sample that voices/ does not have is a new one: sample.py puts it into <work>/samples.
    """
    folder = Path(work) / "samples"
    folder.mkdir(parents=True, exist_ok=True)
    found = {}
    for name in sorted(names):
        wav, kept = folder / f"{name}.wav", HERE / f"voices/{name}.flac"
        if kept.exists():
            subprocess.run([*FFMPEG, "-i", str(kept), str(wav)], check=True)
        said = (HERE / "voices" if kept.exists() else folder) / f"{name}.txt"
        found[name] = wav, said.read_text(encoding="utf-8").strip()
    return found
