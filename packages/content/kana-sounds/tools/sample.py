"""Joins finished sounds into a new sample of a voice.

sample.py <work folder> <name> <file>=<what is said in it> ...

    sample.py ~/kana calm_new flac/calm/ki.flac=き。 ~/kana/new/t1/t1_302-1.wav=りゃ。 flac/calm/na.flac=な。

The model copies the manner of the sample, so take sounds that are said as the new ones have to be. Ten sounds
make about 8 seconds; over 11 seconds the video memory runs out.
"""

import sys
from pathlib import Path

import numpy as np
import soundfile as sf

from sound_lib import level_to, mono


def join(files, pause, longest=None):
    """Sounds at one level with silence between them; returns the audio and its rate."""
    parts, rate = [], None
    for file in files:
        audio, rate = sf.read(str(file))
        audio = mono(audio)[: int(longest * rate) if longest else None]
        parts += [level_to(audio, rate, -20)[0], np.zeros(int(pause * rate))]
    whole = np.concatenate([np.zeros(4800), *parts])
    return whole * min(1, 0.7 / np.abs(whole).max()), rate


def write(work, name, audio, rate, words):
    folder = Path(work) / "samples"
    folder.mkdir(parents=True, exist_ok=True)
    sf.write(str(folder / f"{name}.wav"), audio, rate, subtype="PCM_16")
    # sentences of a language with spaces between words are separated by them
    (folder / f"{name}.txt").write_text((" " if words[0].endswith(".") else "").join(words), encoding="utf-8")
    print(f"{name}: {len(audio) / rate:.1f} s, {len(words)} sounds")


if __name__ == "__main__":
    pairs = [item.rsplit("=", 1) for item in sys.argv[3:]]
    write(sys.argv[1], sys.argv[2], *join([f for f, _ in pairs], 0.30, 0.42), [w for _, w in pairs])
