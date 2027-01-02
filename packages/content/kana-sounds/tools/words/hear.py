"""Writes down the phonemes of every piece of read.py: hear.py <work folder> <voice> <folder of the recogniser>

Needs torch and transformers, like judge.py. For each piece <work folder>/heard-<voice>.json gets
  heard   the phonemes the recogniser writes down
  wrong   how many of them are not what the item sounds like: put in, left out or another one
  sure    how well the right phonemes explain the sound: 0 is the best, a right piece is seldom under -5
  at      the time of each right phoneme, by which pick.py finds the pitch of a mora
"""

import json
import sys
from pathlib import Path

import numpy as np
import torch

sys.path[:0] = [str(Path(__file__).resolve().parent.parent), str(Path(__file__).resolve().parent)]
from items import sayings
from judge import Recogniser

PAD, STEP = 4000, 320 / 16000  # samples before the sound, seconds of a frame
SAME = {"I": "i", "U": "u"}  # a vowel said without voice is still that vowel


def frames(recogniser, path):
    """The log probability of every phoneme in every frame; silence counts as a blank."""
    audio = recogniser.load(path)
    audio = audio * 0.5 / (np.abs(audio).max() + 1e-9)
    with torch.inference_mode():
        whole = torch.from_numpy(recogniser.padded(audio, PAD, len(audio) + 2 * PAD))
        found = torch.log_softmax(recogniser.model(whole[None]).logits[0].float(), -1).numpy().astype(float)
    vocab = recogniser.vocab
    quiet = [vocab[s] for s in ("PAD", "pau", "sil")]
    found[:, 0] = np.logaddexp.reduce(found[:, quiet], axis=1)
    found[:, quiet[1:]] = -1e9
    return found


def written(found, names):
    best = found.argmax(-1)
    return [names[i] for n, i in enumerate(best) if i and (n == 0 or i != best[n - 1])]


def fit(found, ids):
    """The best path of these phonemes through the frames (CTC): its log probability and the frame of each."""
    states = [0]
    for i in ids:
        states += [i, 0]
    score = np.full(len(states), -1e9)
    score[:2] = found[0, states[0]], found[0, states[1]]
    back = np.zeros((len(found), len(states)), int)
    for t in range(1, len(found)):
        ways = np.full((3, len(states)), -1e9)
        ways[0], ways[1, 1:] = score, score[:-1]
        for s in range(3, len(states), 2):  # two different phonemes need no blank between them
            if states[s] != states[s - 2]:
                ways[2, s] = score[s - 2]
        back[t] = ways.argmax(0)
        score = ways.max(0) + found[t, states]
    s = len(states) - 1 if score[-1] > score[-2] else len(states) - 2
    total, path = score[s], []
    for t in range(len(found) - 1, -1, -1):
        path.append(s)
        s -= back[t][s]
    path = np.array(path[::-1])
    at = [int(np.where(path == 2 * n + 1)[0].mean()) for n in range(len(ids))]
    return float(total), at


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def main(work, voice, folder):
    file = work / f"heard-{voice}.json"
    known = json.loads(file.read_text(encoding="utf-8")) if file.exists() else {}
    done = file.stat().st_mtime if known else 0
    pieces = sorted((work / "cuts" / voice).glob("*.wav"))
    if not pieces:
        raise SystemExit(f"no pieces in {work / 'cuts' / voice}")
    recogniser = Recogniser(folder)
    names = {i: p for p, i in recogniser.vocab.items()}
    for path in pieces:
        if path.stem in known and path.stat().st_mtime < done:
            continue
        found = frames(recogniser, path)
        heard = written(found, names)
        # the vowels between voiceless consonants may have no voice
        for silent, voiced in SAME.items():
            a, b = recogniser.vocab[silent], recogniser.vocab[voiced]
            found[:, b] = np.logaddexp(found[:, a], found[:, b])
        said, fits = [SAME.get(p, p) for p in heard], []
        for saying in sayings(path.stem.rsplit("-", 1)[0]):
            right = [p for mora in saying for p in mora]
            fits.append((distance(said, right), *fit(found, [recogniser.vocab[p] for p in right])))
        wrong, total, at = min(fits, key=lambda f: (f[0], -f[1]))
        known[path.stem] = dict(
            heard=" ".join(heard),
            wrong=wrong,
            sure=round(total, 1),
            at=[round(t * STEP - PAD / 16000, 3) for t in at],
        )
    file.write_text(json.dumps(known, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{voice}: {len(known)} pieces, {sum(not k['wrong'] for k in known.values())} with the right phonemes")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # a console of Windows may not know kana
    main(Path(sys.argv[1]), *sys.argv[2:])
