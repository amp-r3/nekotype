"""Checks the MP3 files as a listener gets them: how loud, how soon the sound starts, how large.

levels.py    every folder of mp3/
"""

import subprocess
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import tables
from sound_lib import db, loudness

RATE = 48000


def check(path):
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(RATE), "-"]
    x = np.frombuffer(
        subprocess.run(command, capture_output=True, check=True).stdout, dtype=np.float32
    ).astype(float)
    peak = np.abs(x).max()
    start = np.argmax(np.abs(x) > peak * 10 ** (-30 / 20)) / RATE * 1000
    return loudness(x, RATE), float(db(peak)), start, len(x) / RATE, path.stat().st_size


for folder in sorted((tables.HERE / "mp3").iterdir()):
    with ThreadPoolExecutor(8) as pool:
        loud, peak, start, seconds, size = np.array(list(pool.map(check, sorted(folder.glob("*.mp3"))))).T
    print(
        f"{folder.name}: {len(loud)} files, loudness {loud.min():.1f} to {loud.max():.1f}, peak up to {peak.max():.1f} dB, "
        f"start within {start.max():.0f} ms, up to {seconds.max():.2f} s and {size.max():.0f} bytes"
    )
