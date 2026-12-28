"""Chooses the best cut of every sound of a voice and finishes it: choose.py <work folder> <voice> ...

Every cut of the passes gets a cost: what the recogniser says, the vowel against the same voice, pitch, length, the
end of the sound, clicks, noise. The cheapest cut of each sound goes to <work>/final/<voice>/ as WAV and MP3, and
<work>/final/<voice>.json says what was chosen and why.
"""

import json
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parent.parent)]
import tables
from kana import ALL, PHONEMES
from sound_lib import cut_whole, envelope, finish, highpass, measure, mono, pitch_track, place_in, segments

FILES = {s["katakana"]: s["file"] for s in tables.rows("sounds.tsv")}


def formants(piece, rate):
    """F1 and F2 (Hz) in the steady middle of the vowel; None where there is no voice."""
    import parselmouth

    x = np.pad(np.asarray(piece, dtype=np.float64), int(0.03 * rate))
    sound = parselmouth.Sound(x, rate)
    pitch = sound.to_pitch_ac(time_step=0.005, pitch_floor=75, pitch_ceiling=600, voicing_threshold=0.4)
    f0 = pitch.selected_array["frequency"]
    xs = pitch.xs()
    voiced = xs[f0 > 0]
    if len(voiced) < 6:
        return None
    ceiling = 5500 if np.median(f0[f0 > 0]) > 170 else 5000
    burg = sound.to_formant_burg(time_step=0.005, max_number_of_formants=5, maximum_formant=ceiling)
    # the later half: the first part still carries the consonant
    lo, hi = np.percentile(voiced, [45, 85])
    points = [(burg.get_value_at_time(1, t), burg.get_value_at_time(2, t)) for t in np.arange(lo, hi, 0.005)]
    points = np.array([p for p in points if not np.isnan(p).any()])
    if len(points) < 3:
        return None
    return [float(v) for v in np.median(points, axis=0)]


def tail(piece, rate):
    """A stray sound after the end: how far the level climbs again once it has fallen by 18 dB, and how loud that is."""
    _, level = envelope(piece, rate, window=0.02, hop=0.005)
    top = int(np.argmax(level))
    low = np.where(level[top:] < level[top] - 18)[0]
    if not len(low):
        return 0.0
    rest = level[top + low[0] :]
    floor = np.minimum.accumulate(rest)
    climb = rest - floor
    i = int(np.argmax(climb))
    return float(climb[i]) if rest[i] > level[top] - 38 else 0.0


def melody(piece, rate):
    """Pitch where the sound is loud: in the quiet decay a tracker follows ringing, not the voice."""
    got = pitch_track(piece, rate)
    t, f = np.asarray(got[0]), np.asarray(got[1])
    when, level = envelope(piece, rate, window=0.02, hop=0.005)
    loud = np.interp(t, np.asarray(when), level) > level.max() - 13
    f = f[loud & (f > 0)]
    if len(f) < 8:
        return {}
    middle = float(np.median(f))
    semi = 12 * np.log2(f / middle)
    return dict(
        f0=middle,
        f0_start=float(np.median(semi[:4])),
        f0_end=float(np.median(semi[-4:])),
        f0_jump=float(np.abs(np.diff(semi)).max()),
    )


def analyse(task):
    """All pieces of one take, cut again with the full decay, with formants and their place in the take."""
    take, wanted = task
    audio, rate = sf.read(take)
    audio = highpass(mono(audio), rate, 55.0)
    found = segments(audio, rate)
    out = {}
    for i in wanted:
        if i >= len(found):
            continue
        start, end, room = place_in(found, i, len(audio) / rate)
        piece = cut_whole(audio, rate, start, end, room)
        out[i] = dict(
            {**measure(piece, rate), **melody(piece, rate)},
            start=float(start),
            end=float(end),
            room=float(room),
            formants=formants(piece, rate),
            rate=rate,
            tail=tail(piece, rate),
        )
    return take, out


# Rare sounds the recogniser hardly knows: what it says instead when the sound is right (soft consonant + u)
KIN = {"デュ": "ギュリュジュビュミュニュ", "テュ": "キュピュチュヒュ"}


def bark(f):
    return 26.81 * f / (1960 + f) - 0.53


def choose(work, voice):
    bank = sorted((work / "bank" / voice).glob("pass_*.json"))
    rows = [r for file in bank for r in json.loads(file.read_text(encoding="utf-8")) if r["ctc"]["top"]]
    # A piece counts for the sound it was read as, or for the one of its row the recogniser is sure of
    for r in rows:
        first, share = r["ctc"]["top"][0]
        if r["want"] is None and first in r["choices"] and share > 0.6:
            r["want"] = first
    rows = [r for r in rows if r["want"]]
    # the row ヴ: readings with a real [v] win over the Japanese habit of [b]
    if any(r.get("v") for r in rows):
        rows = [r for r in rows if r.get("v") or not r["want"].startswith("ヴ")]
    takes = {}
    for r in rows:
        r["path"] = str(work / r["wav"])
        takes.setdefault(r["path"], set()).add(r["index"])
    with ProcessPoolExecutor(8) as pool:
        for take, found in pool.map(analyse, [(t, sorted(i)) for t, i in takes.items()], chunksize=2):
            for r in rows:
                if r["path"] == take and r["index"] in found:
                    r.update(found[r["index"]])
                    r["seen"] = True
    rows = [r for r in rows if r.get("seen")]

    sure = [
        r
        for r in rows
        if not r.get("v") and r["ctc"].get("rank") == 1 and r["ctc"].get("share", 0) > 0.6 and r["f0"] > 0
    ]
    f0 = float(np.median([r["f0"] for r in sure]))
    length = float(np.median([r["length"] for r in sure]))
    clean = float(np.median([r["hnr"] for r in sure]))

    # The vowels of this very voice, from the pieces the recogniser confirms
    centre = {}
    for v in "aiueo":
        points = [
            [bark(x) for x in r["formants"]] for r in sure if PHONEMES[r["want"]][-1] == v and r["formants"]
        ]
        if len(points) >= 3:
            centre[v] = np.median(points, axis=0)

    for r in rows:
        ctc = r["ctc"]
        share = (
            ctc.get("share", 0.0)
            if ctc.get("want") == r["want"]
            else (ctc["top"][0][1] if ctc["top"][0][0] == r["want"] else 0.0)
        )
        inside = r.get("ctx") or {}
        inside = inside.get("share", 0.0) if inside.get("kana") == r["want"] else 0.0
        r["alone"], r["inside"] = share, inside
        # the recogniser is weak on lone sounds, so one firm "yes" is worth more than one "no"
        r["share"] = 1 - (1 - max(share, inside)) * (1 - 0.5 * min(share, inside))
        r["sure"] = max(share, inside) > 0.5
        phonemes = PHONEMES[r["want"]]
        r["vowel_ok"], r["vowel_gap"] = None, 0.0
        if phonemes[-1] in centre and r["formants"] and len(centre) == 5:
            here = np.array([bark(x) for x in r["formants"]])
            gaps = {v: float(np.linalg.norm(here - c)) for v, c in centre.items()}
            nearest = min(gaps, key=gaps.get)
            r["vowel_gap"] = gaps[phonemes[-1]]
            # after a palatal the vowel is still moving when it is measured
            glide = len(phonemes) > 1 and (
                phonemes[0].endswith("y") or phonemes[0] in ("y", "sh", "ch", "j", "w") or "y" in phonemes
            )
            r["vowel_ok"] = glide or nearest == phonemes[-1] or gaps[phonemes[-1]] - gaps[nearest] < 0.5
            if glide:
                r["vowel_gap"] = 0.0
        semis = 12 * np.log2(r["f0"] / f0) if r["f0"] > 0 else 6.0
        goal = length * (
            1.15 if phonemes[0] in ("sh", "s", "ch", "ts") else 0.85 if len(phonemes) == 1 else 1.0
        )
        fall = r["f0_end"]
        cost = {
            "sound": 4.0 * (1 - r["share"]) + 1.5 * (1 - share) + (0.0 if r["sure"] else 2.0),
            "vowel": 0.0 if r["vowel_ok"] in (True, None) else 2.5,
            "vowel_gap": 0.35 * min(r["vowel_gap"], 4.0),
            "pitch": 0.45 * max(0.0, abs(semis) - 0.7),
            # a slight fall is how a single kana is read; a rise at the end sounds like a question
            "end": 0.80 * max(0.0, fall - 0.7) + 0.30 * max(0.0, -fall - 3.5),
            "jump": 0.45 * max(0.0, min(r["f0_jump"], 12.0) - 2.0),
            # a stray note or breath after the sound
            "tail": 0.30 * max(0.0, min(r["tail"], 20.0) - 5.0),
            "length": 2.5 * abs(np.log(max(r["length"], 0.03) / goal)),
            "decay": 0.03 * max(0.0, 45.0 - (r["decay_ms"] if r["decay_ms"] == r["decay_ms"] else 0.0)),
            # creaky or noisy against the usual cleanness of this very voice
            "voice": 0.05 * max(0.0, 20.0 - r["hnr"]) + 0.30 * max(0.0, clean - 3.0 - r["hnr"]),
            "click": 0.25 * max(0.0, r["click"] - 11.0),
            # the start of the take may have swallowed the attack
            "attack": 1.2 if r["start"] < 0.012 else 0.0,
            "noise": 0.05 * max(0.0, r["floor"] + 62.0),
            "clip": 3.0 if r["clip"] > 2 else 0.0,
        }
        if r["want"] in KIN:
            soft = sum(p for k, p in ctc["top"] if len(k) == 2 and k in KIN[r["want"]])
            cost["sound"] -= 4.0 * soft
        if r.get("v"):
            cost["sound"] = 0.0  # the recogniser has no [v]
            # but it knows [b], which is exactly what must not be heard here
            cost["stop"] = 3.0 * sum(p for k, p in ctc["top"] if k in "バビブベボ")
        r["cost"] = cost
        r["total"] = float(sum(cost.values()))

    # two sounds that ran together are not one sound
    vowels = {"a", "i", "u", "e", "o", "I", "U"}
    for r in rows:
        said = r["ctc"].get("free", "").split()
        joined = any(
            p not in vowels and p not in ("N", "cl") and any(q in vowels for q in said[:i])
            for i, p in enumerate(said)
        )
        if r["length"] > 1.75 * length or (joined and r["length"] > 1.3 * length):
            r["total"] += 20
            r["cost"]["joined"] = 20.0
    rows = [r for r in rows if r["total"] < 20]

    chosen = {}
    for kana in ALL:
        mine = sorted((r for r in rows if r["want"] == kana), key=lambda r: r["total"])
        if mine:
            chosen[kana] = mine[0]
            chosen[kana]["rivals"] = len(mine)
            chosen[kana]["confirmed"] = sum(r["sure"] for r in mine)

    folder = work / "final" / voice
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*"):
        old.unlink()

    def write(kana):
        r = chosen[kana]
        audio, rate = sf.read(r["path"])
        audio = highpass(mono(audio), rate, 55.0)
        piece = cut_whole(audio, rate, r["start"], r["end"], r["room"])
        piece, gain = finish(piece, rate)
        name = FILES[kana]
        wav = folder / f"{name}.wav"
        sf.write(str(wav), piece, rate, subtype="PCM_16")
        mp3 = wav.with_suffix(".mp3")
        tables.encode(wav, mp3)
        doubt = []
        if r.get("v") or not r["sure"]:
            doubt.append("sound")
        if r["vowel_ok"] is False:
            doubt.append("vowel")
        return kana, {
            "file": name,
            "bytes": mp3.stat().st_size,
            "seconds": round(len(piece) / rate, 3),
            "gain": round(gain, 1),
            "take": r["take"],
            "index": r["index"],
            "share": round(r["share"], 3),
            "alone": round(r["alone"], 3),
            "inside": round(r["inside"], 3),
            "heard": r["ctc"].get("free", ""),
            "f0": round(r["f0"], 1),
            "f0_end": round(r["f0_end"], 1),
            "length": round(r["length"], 3),
            "hnr": round(r["hnr"], 1),
            "decay": round(r["decay_ms"], 0) if r["decay_ms"] == r["decay_ms"] else None,
            "total": round(r["total"], 2),
            "tail": round(r["tail"], 1),
            "jump": round(r["f0_jump"], 1),
            "rivals": r["rivals"],
            "confirmed": r["confirmed"],
            "doubt": doubt,
            "cost": {k: round(float(v), 2) for k, v in r["cost"].items() if v > 0.3},
        }

    with ThreadPoolExecutor(8) as pool:
        report = dict(pool.map(write, chosen))
    missing = [k for k in ALL if k not in report]
    summary = {
        "voice": voice,
        "f0": round(f0),
        "length": round(length, 3),
        "missing": missing,
        "sounds": report,
    }
    (work / "final" / f"{voice}.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    doubt = {k: s for k, s in report.items() if s["doubt"]}
    largest = max(s["bytes"] for s in report.values()) / 1000
    print(f"{voice}: {len(report)} of 122 sounds from {len(rows)} pieces")
    print(f"   voice {f0:.0f} Hz, typical length {length * 1000:.0f} ms, largest file {largest:.1f} KB")
    if missing:
        print("   missing:", " ".join(missing))
    if doubt:
        print(
            f"   doubtful {len(doubt)}:",
            " ".join(
                f"{k}[{s['heard']}|{'+'.join(s['doubt'])}|{s['confirmed']}/{s['rivals']}]"
                for k, s in doubt.items()
            ),
        )


if __name__ == "__main__":
    for name in sys.argv[2:]:
        choose(Path(sys.argv[1]).expanduser(), name)
