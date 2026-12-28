"""Ranks the cuts of again.py: judge.py <work folder> <batch> <folder of the recogniser>

Needs torch and transformers. The judge learns how each kind of consonant starts from the sounds of the set that the
maintainer accepted, and says how much the start of a cut is like the right one (0 to 1). It is rough: with one
sound left out it names the kind of 113 of 121 male and 87 of 116 calm sounds. Among all readings of the same
sound it puts the four that were heard as wrong at 42 of 63 (rya), 50 of 64 (ryu), 40 of 64 (ryo) and 112 of 120
(ve). So it only says which readings to listen to first: the last word is with the ear. The figures come from the
lossless files of the set, which are no longer kept: it now learns from the MP3.
"""

import json
import os
import sys
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"

import numpy as np
import soundfile as sf
import torch
from scipy.signal import resample_poly
from transformers import HubertForCTC

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tables

KINDS = {
    "vowel": "a i u e o",
    "k": "ka ki ku ke ko kya kyu kyo",
    "s": "sa su se so",
    "sh": "shi sha shu sho she",
    "t": "ta te to thi twu thu",
    "ch": "chi cha chu cho che",
    "ts": "tsu",
    "n": "na ni nu ne no nya nyu nyo",
    "h": "ha he ho",
    "hy": "hi hya hyu hyo",
    "f": "fu fa fi fe fo",
    "m": "ma mi mu me mo mya myu myo",
    "y": "ya yu yo",
    "r": "ra ri ru re ro rya ryu ryo",
    "w": "wa wi we who",
    "g": "ga gi gu ge go gya gyu gyo",
    "z": "za zu ze zo",
    "j": "ji ja ju jo je",
    "d": "da de do dhi dwu dhu",
    "b": "ba bi bu be bo bya byu byo",
    "p": "pa pi pu pe po pya pyu pyo",
    "v": "va vi vu ve vo",
}
KIND = {file: kind for kind, files in KINDS.items() for file in files.split()}
NAMES = list(KINDS)


class Recogniser:
    def __init__(self, folder):
        torch.set_num_threads(8)
        self.model = HubertForCTC.from_pretrained(folder).eval()
        self.vocab = json.loads(Path(folder, "vocab.json").read_text(encoding="utf-8"))
        self.random = np.random.default_rng(0)

    def load(self, path):
        audio, rate = sf.read(str(path), dtype="float32", always_2d=True)
        g = int(np.gcd(rate, 16000))
        return resample_poly(audio.mean(axis=1), 16000 // g, rate // g).astype(np.float32)

    def padded(self, audio, before, length):
        """The faintest noise around the sound instead of silence, which the model never heard."""
        whole = self.random.normal(0, 1e-4, length).astype(np.float32)
        whole[before : before + len(audio)] += audio
        return (whole - whole.mean()) / (whole.std() + 1e-7)

    def starts(self, paths):
        """What the model makes of the first 250 ms of each sound."""
        found = []
        for i in range(0, len(paths), 32):
            batch = np.stack([self.start(p) for p in paths[i : i + 32]])
            with torch.inference_mode():
                layers = self.model.hubert(torch.from_numpy(batch), output_hidden_states=True).hidden_states
            last = len(layers) - 1
            mean = torch.stack([layers[round(last * part)] for part in (0.45, 0.65, 0.85)]).mean(0)
            found.append(mean[:, 9:24].flatten(1).numpy())
        return np.concatenate(found)

    def start(self, path):
        audio = self.load(path)
        loud = np.sqrt(np.convolve(audio**2, np.ones(160) / 160, "same"))
        begin = int(np.argmax(loud > loud.max() * 10 ** (-26 / 20)))
        piece = audio[max(0, begin - 640) : begin + 4000]
        piece = piece / (np.abs(piece).max() + 1e-9) * 0.5 * np.minimum(1, np.arange(len(piece), 0, -1) / 400)
        return self.padded(piece, 3200, 11200)

    def heard(self, path):
        """The phonemes it writes down."""
        audio = self.load(path)
        audio = audio * 0.5 / (np.abs(audio).max() + 1e-9)
        with torch.inference_mode():
            best = (
                self.model(torch.from_numpy(self.padded(audio, 4000, len(audio) + 8000))[None])
                .logits[0]
                .argmax(-1)
            )
        names, silent = {i: p for p, i in self.vocab.items()}, {"PAD", "pau", "sil"}
        found = [names[int(i)] for n, i in enumerate(best) if n == 0 or i != best[n - 1]]
        return " ".join(p for p in found if p not in silent)


def likeness(examples, kinds, new):
    """Ridge regression on the kinds; the sums of a row are 1."""
    mean, spread = examples.mean(0), examples.std(0) + 0.3
    x, z = (examples - mean) / spread, (new - mean) / spread
    y = np.array([NAMES.index(k) for k in kinds])
    weight = 1 / np.bincount(y, minlength=len(NAMES))[y]
    target = np.where(np.eye(len(NAMES))[y] > 0, 1.0, -1 / (len(NAMES) - 1))
    size = x.shape[1]
    solved = np.linalg.solve(x @ x.T / size * 100 + 3 * np.diag(weight.mean() / weight), target)
    score = z @ x.T / size * 100 @ solved
    power = np.exp(6 * (score - score.max(axis=1, keepdims=True)))
    return power / power.sum(axis=1, keepdims=True)


def cost(cut, middle, kind):
    """Low for a start like the right one, the pitch and the length of the voice, and no rise at the end.

    For r and v the tongue counts too (closure.py). The sounds heard as b or d had a touch of -44 dB and less or a
    jump of 34; the accepted ones have a touch over -35 and a jump of 21.
    """
    semitones = 12 * np.log2(cut["f0"] / middle["f0"]) if cut["f0"] > 0 else 9
    tongue = {"r": -34 - cut["touch"], "v": cut["jump"] - 21}
    return (
        4 * (1 - cut["like"])
        + 0.3 * max(0, tongue.get(kind, 0))
        + 0.45 * max(0, abs(semitones) - 1)
        + 0.8 * max(0, cut["f0_end"] - 0.7)
        + 0.3 * max(0, -cut["f0_end"] - 3.5)
        + 2.5 * abs(np.log(max(cut["length"], 0.03) / middle["length"]))
    )


def main(work, batch, model):
    file = work / "new" / f"{batch}.json"
    new = json.loads(file.read_text(encoding="utf-8"))
    names = {s["katakana"]: s["file"] for s in tables.rows("sounds.tsv")}
    known = [s for s in tables.rows("sounds.tsv") if s["state"] == "accepted" and s["file"] in KIND]
    recogniser = Recogniser(model)
    paths = [work / "new" / batch / f"{c['reading']}-{c['place']}.wav" for c in new["cuts"]]
    like = likeness(
        recogniser.starts([tables.mp3_of(s) for s in known]),
        [KIND[s["file"]] for s in known],
        recogniser.starts(paths),
    )
    for cut, path, row in zip(new["cuts"], paths, like):
        kind = KIND[names[cut["kana"]]]
        cut["like"] = round(float(row[NAMES.index(kind)]), 3)
        cut["heard"] = recogniser.heard(path)
        cut["cost"] = round(float(cost(cut, new["voice"], kind)), 2)
    new["cuts"].sort(key=lambda c: c["cost"])
    file.write_text(json.dumps(new, ensure_ascii=False, indent=1), encoding="utf-8")
    for kana in dict.fromkeys(c["kana"] for c in new["cuts"]):
        print(kana)
        for c in [c for c in new["cuts"] if c["kana"] == kana][:12]:
            sound = (
                f"touch {c['touch']:.0f}, jump {c['jump']:.0f}, {c['f0']:.0f} Hz, {c['length'] * 1000:.0f} ms"
            )
            verdict = f"cost {c['cost']:.2f}, like the right start {c['like']:.2f}, heard [{c['heard']}]"
            print(f"  {c['reading']}-{c['place']}  {verdict}, {sound}, end {c['f0_end']:+.1f}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # a console of Windows may not know kana
    main(Path(sys.argv[1]).expanduser(), sys.argv[2], sys.argv[3])
