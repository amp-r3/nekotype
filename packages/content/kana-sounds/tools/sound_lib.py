"""Cutting, levelling and measuring of single kana sounds.

The measures answer the faults heard in the trial of 2026-12-09:
  - a tail that stops while still loud ("a squeaky toy pressed at the end"),
  - a stray note at the end (a jump of pitch in the tail),
  - noise, silence raised by levelling, clicks and clipping.
"""

import numpy as np
import soundfile as sf
from scipy.signal import butter, lfilter, resample_poly, sosfiltfilt

EPS = 1e-9


def db(value):
    return 20 * np.log10(np.maximum(value, EPS))


def mono(audio):
    audio = np.asarray(audio, dtype=np.float64)
    return audio.mean(axis=1) if audio.ndim == 2 else audio


def resample(audio, rate, target):
    if rate == target:
        return audio
    g = np.gcd(int(rate), int(target))
    return resample_poly(audio, target // g, rate // g)


def highpass(audio, rate, cut=60.0):
    return sosfiltfilt(butter(4, cut, "highpass", fs=rate, output="sos"), audio)


def envelope(audio, rate, window=0.010, hop=0.0025):
    """RMS in dBFS; returns (times of the window centres, levels)."""
    n, h = max(1, int(window * rate)), max(1, int(hop * rate))
    padded = np.pad(audio, (n // 2, n))
    count = len(audio) // h + 1
    power = np.concatenate([[0.0], np.cumsum(padded**2)])
    starts = np.arange(count) * h
    rms = np.sqrt((power[starts + n] - power[starts]) / n)
    return starts / rate, db(rms)


def segments(audio, rate, below_peak=32.0, min_gap=0.09, min_length=0.05):
    """Loud stretches (start, end) in seconds; stretches closer than min_gap are joined.

    A stop consonant has a short silent closure and a devoiced start is weak,
    so the gap must be longer than those and shorter than a pause.
    """
    times, level = envelope(audio, rate)
    loud = level > level.max() - below_peak
    found, start = [], None
    for t, is_loud in zip(times, loud):
        if is_loud and start is None:
            start = t
        elif not is_loud and start is not None:
            found.append([start, t])
            start = None
    if start is not None:
        found.append([start, times[-1]])
    joined = []
    for s in found:
        if joined and s[0] - joined[-1][1] < min_gap:
            joined[-1][1] = s[1]
        else:
            joined.append(s)
    return [tuple(s) for s in joined if s[1] - s[0] >= min_length]


def noise_floor(audio, rate):
    """The quietest 50 ms of the whole take, in dBFS."""
    _, level = envelope(audio, rate, window=0.05, hop=0.01)
    return float(np.percentile(level, 3))


def cut(audio, rate, start, end, before=0.030, after=0.090, fade_in=0.008, fade_out=0.060):
    """Cuts one sound with room for its attack and its natural decay."""
    a = max(0, int((start - before) * rate))
    b = min(len(audio), int((end + after) * rate))
    piece = audio[a:b].copy()
    fi, fo = int(fade_in * rate), int(fade_out * rate)
    if len(piece) > fi + fo:
        piece[:fi] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, fi))
        piece[-fo:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fo))
    return piece


def k_weight(x, rate):
    """The head-and-ear filter of ITU-R BS.1770; its coefficients are for 48 kHz."""
    x = lfilter(
        [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x
    )
    return lfilter([1.0, -2.0, 1.0], [1, -1.99004745483398, 0.99007225036621], x)


def loudness(x, rate):
    """The loudest 170 ms of a sound, K-weighted: a kana is too short for the usual 400 ms window."""
    if rate != 48000:
        g = int(np.gcd(int(rate), 48000))
        x, rate = resample_poly(x, 48000 // g, int(rate) // g), 48000
    _, level = envelope(k_weight(x, rate), rate, window=0.05, hop=0.01)
    top = np.sort(level)[::-1][:12]
    return float(10 * np.log10(np.mean(10 ** (top / 10))))


def finish(audio, rate, target=-19.0, peak=-1.5):
    """Every sound at one loudness; the peak wins over the loudness."""
    gain = min(target - loudness(audio, rate), peak - db(np.abs(audio).max()))
    return audio * 10 ** (gain / 20), float(gain)


def place_in(found, i, seconds):
    """Where sound i of a reading is, and the silence after it that its decay may use."""
    start, end = found[i]
    after = found[i + 1][0] - 0.05 if i + 1 < len(found) else seconds
    return start, end, after - end


def cut_whole(audio, rate, start, end, room):
    """The cut of a finished file: with the full decay, but never into the next sound."""
    return cut(audio, rate, start, end, before=0.025, after=float(np.clip(room, 0.03, 0.22)), fade_out=0.07)


def finished(wav, place):
    """Sound number `place` (from 1) of a reading, cut and levelled: the audio of a finished file and its rate."""
    audio, rate = sf.read(str(wav))
    audio = highpass(mono(audio), rate, 55.0)
    piece = cut_whole(audio, rate, *place_in(segments(audio, rate), place - 1, len(audio) / rate))
    return finish(piece, rate)[0], rate


def level_to(audio, rate, target=-20.0, peak=-1.5):
    """Levels the voiced part; never raises more than the caller allows."""
    _, level = envelope(audio, rate, window=0.03, hop=0.01)
    loud = level[level > level.max() - 12]
    rms = 10 * np.log10(np.mean(10 ** (loud / 10)))
    gain = target - rms
    top = db(np.abs(audio).max())
    gain = min(gain, peak - top)
    return audio * 10 ** (gain / 20), float(gain)


def pitch_track(audio, rate):
    """Pitch by Praat in two passes: times, f0 (0 = unvoiced), median harmonicity in dB.

    The second pass keeps to an octave around the median, which removes octave errors.
    """
    import parselmouth

    padded = np.pad(np.asarray(audio, dtype=np.float64), int(0.06 * rate))
    sound = parselmouth.Sound(padded, rate)

    def run(floor, ceiling):
        pitch = sound.to_pitch_ac(
            time_step=0.005, pitch_floor=floor, pitch_ceiling=ceiling, voicing_threshold=0.4
        )
        return pitch.xs() - 0.06, pitch.selected_array["frequency"], pitch.selected_array["strength"]

    xs, f0, strength = run(75, 600)
    if (f0 > 0).sum() < 4:
        return xs, f0, -20.0
    weights = np.where(f0 > 0, strength, 0)
    order = np.argsort(f0)
    middle = f0[order][np.searchsorted(np.cumsum(weights[order]), weights.sum() / 2)]
    xs, f0, strength = run(max(60, middle / 1.6), min(700, middle * 1.7))
    voiced = f0 > 0
    if voiced.sum() < 4:
        return xs, f0, -20.0
    r = np.clip(strength[voiced], 0.01, 0.9999)
    return xs, f0, float(np.median(10 * np.log10(r / (1 - r))))


def measure(piece, rate):
    """What can be measured of one cut sound."""
    times, level = envelope(piece, rate)
    top = level.max()
    body = level[level > top - 20]
    body_rms = 10 * np.log10(np.mean(10 ** (body / 10)))
    loud = np.where(level > top - 25)[0]
    length = float(times[loud[-1]] - times[loud[0]]) if len(loud) else 0.0

    # The decay: how long the level takes from -6 dB to -30 dB under the top at the end
    after = np.where(level > top - 6)[0][-1]
    tail = level[after:]
    under = np.where(tail < top - 30)[0]
    decay = float(under[0] * (times[1] - times[0])) if len(under) else float("nan")

    xs, f0, hnr = pitch_track(piece, rate)
    voiced = f0[f0 > 0]
    out = {
        "length": length,
        "peak": float(db(np.abs(piece).max())),
        "rms": float(body_rms),
        "decay_ms": decay * 1000,
        "hnr": hnr,
        "clip": int(np.sum(np.abs(piece) > 0.995)),
    }
    if len(voiced) >= 6:
        semis = 12 * np.log2(voiced / np.median(voiced))
        step = np.abs(np.diff(semis))
        fifth = max(2, len(voiced) // 5)
        out.update(
            {
                "f0": float(np.median(voiced)),
                "f0_start": float(np.median(semis[:fifth])),
                "f0_end": float(np.median(semis[-fifth:])),
                "f0_jump": float(step.max()),
                "voiced_ms": float(len(voiced) * 5),
            }
        )
    else:
        out.update(
            {"f0": 0.0, "f0_start": 0.0, "f0_end": 0.0, "f0_jump": 99.0, "voiced_ms": float(len(voiced) * 5)}
        )

    # A click: a sample-to-sample step far above its neighbourhood, above 6 kHz
    high = highpass(piece, rate, 6000.0) if rate > 16000 else piece
    n = int(0.002 * rate)
    blocks = np.abs(high[: len(high) // n * n]).reshape(-1, n).max(axis=1)
    around = np.convolve(blocks, np.ones(9) / 9, mode="same")
    out["click"] = (
        float(db((blocks[2:-2] / np.maximum(around[2:-2], 1e-5)).max())) if len(blocks) > 5 else 0.0
    )
    return out
