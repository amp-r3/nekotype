"""Judges sounds with a recogniser of Japanese phonemes: recogniser.py <work folder> <folder of the recogniser>

Runs beside the other scripts, on a Python with torch and transformers, and answers the questions that takes.py puts
into <work>/questions. It stops after an hour without one, or when <work>/questions/stop appears.

Alone:       {"wav", "want"}             which of the 122 sounds fits the clip best, and what it writes down freely
In the row:  {"wav", "kana": [...]}      the same for each sound of a whole reading, the others staying in place.
             A sound in its row is closer to the speech the model learned from.
"""

import json
import os
import sys
import time
import traceback
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"

import numpy as np
import soundfile as sf
import torch
from scipy.signal import resample_poly
from transformers import HubertForCTC

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kana import PHONEMES

WORK, FOLDER = Path(sys.argv[1]), sys.argv[2]
QUESTIONS = WORK / "questions"
QUESTIONS.mkdir(parents=True, exist_ok=True)

torch.set_num_threads(8)
model = HubertForCTC.from_pretrained(FOLDER).eval()
vocab = json.loads(Path(FOLDER, "vocab.json").read_text(encoding="utf-8"))
symbol = {i: p for p, i in vocab.items()}
BLANK, SILENCE = vocab["PAD"], [vocab["pau"], vocab["sil"]]
KANA = list(PHONEMES)
SPELLED = [[vocab[p] for p in PHONEMES[kana]] for kana in KANA]


def spellings(kana, ids):
    """A devoiced vowel (I, U) is still that vowel, and a held one may be written twice."""
    last, found = PHONEMES[kana][-1], [ids]
    if last in ("i", "u") and len(ids) > 1:
        found.append(ids[:-1] + [vocab[last.upper()]])
    if last in "aiueo":
        found.append(ids + [ids[-1]])
    return found


ALONE = [(k, ids) for k, kana in enumerate(KANA) for ids in spellings(kana, SPELLED[k])]


def load(path, pad):
    audio, rate = sf.read(str(path), dtype="float32", always_2d=True)
    audio = audio.mean(axis=1)
    if rate != 16000:
        g = np.gcd(rate, 16000)
        audio = resample_poly(audio, 16000 // g, rate // g).astype(np.float32)
    audio = audio * (0.5 / (np.abs(audio).max() + 1e-9))
    # the faintest noise instead of silence, which the model never heard
    whole = np.random.default_rng(0).normal(0, 1e-4, len(audio) + 2 * pad).astype(np.float32)
    whole[pad : pad + len(audio)] += audio
    return whole[: 16000 * 25]


def read(audio):
    """The log probabilities of every frame; the symbols of silence count as blank."""
    with torch.inference_mode():
        logits = (
            model(torch.from_numpy((audio - audio.mean()) / (audio.std() + 1e-7))[None]).logits[0].float()
        )
    plain = torch.log_softmax(logits, dim=-1)
    merged = plain.clone()
    merged[:, BLANK] = torch.logsumexp(plain[:, [BLANK, *SILENCE]], dim=-1)
    merged[:, SILENCE] = -1e4
    return plain, merged


def likelihood(frames, spelled):
    """How well each spelling explains the whole clip."""
    targets = torch.tensor([i for ids in spelled for i in ids])
    lengths = torch.tensor([len(ids) for ids in spelled])
    return -torch.nn.functional.ctc_loss(
        frames[:, None, :].expand(-1, len(spelled), -1),
        targets,
        torch.full((len(spelled),), frames.shape[0]),
        lengths,
        blank=BLANK,
        reduction="none",
    ).numpy()


def verdict(scores, want):
    share = np.exp(scores - np.logaddexp.reduce(scores))
    best, own = np.argsort(-scores), KANA.index(want)
    return {
        "share": round(float(share[own]), 4),
        "rank": int(np.where(best == own)[0][0]) + 1,
        "top": [[KANA[i], round(float(share[i]), 4)] for i in best[:4]],
    }


def alone(question):
    plain, merged = read(load(WORK / question["wav"], 4000))
    scores = np.full(len(KANA), -1e9)
    for (k, _), value in zip(ALONE, likelihood(merged, [ids for _, ids in ALONE])):
        scores[k] = np.logaddexp(scores[k], value)
    free, last = [], None
    for i in plain.argmax(dim=-1).tolist():
        if i != last and i not in (BLANK, *SILENCE):
            free.append(symbol[i])
        last = i
    return {"want": question["want"], "free": " ".join(free), **verdict(scores, question["want"])}


def in_the_row(question):
    _, merged = read(load(WORK / question["wav"], 4000))
    for devoiced, voiced in (("I", "i"), ("U", "u")):
        merged[:, vocab[voiced]] = torch.logaddexp(merged[:, vocab[voiced]], merged[:, vocab[devoiced]])
    row = [SPELLED[KANA.index(kana)] for kana in question["kana"]]
    options = [sum(row[:i], []) + ids + sum(row[i + 1 :], []) for i in range(len(row)) for ids in SPELLED]
    table = likelihood(merged, options).reshape(len(row), len(KANA))
    return [{"kana": kana, **verdict(scores, kana)} for kana, scores in zip(question["kana"], table)]


def answer(question):
    try:
        return in_the_row(question) if "kana" in question else alone(question)
    except Exception:
        print(question["wav"], traceback.format_exc()[-500:], flush=True)
        return None


print("ready", flush=True)
busy = time.time()
while time.time() - busy < 3600 and not (QUESTIONS / "stop").exists():
    for file in sorted(QUESTIONS.glob("*.ask")):
        started = time.time()
        answers = [answer(q) for q in json.loads(file.read_text(encoding="utf-8"))]
        file.with_suffix(".part").write_text(json.dumps(answers, ensure_ascii=False), encoding="utf-8")
        file.unlink()
        file.with_suffix(".part").replace(file.with_suffix(".answer"))
        busy = time.time()
        print(f"{file.stem}: {len(answers)} answers in {busy - started:.0f} s", flush=True)
    time.sleep(0.2)
