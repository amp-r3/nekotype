"""What happens before the release of a consonant, which tells r from b and d, and v from d.

touch   the voice at 1.2-4 kHz while the tongue touches, against the vowel, in dB. An r keeps sounding (over -36);
        in b and d only a low hum is left (-44 and less).
jump    how fast the band of 2-7 kHz rises at the release, in dB per 10 ms. A d bursts (34 and more); a v does not
        (21 in the accepted male ve).
"""

import numpy as np
from scipy.signal import butter, resample_poly, sosfiltfilt

RATE, STEP = 24000, 0.002


def power(x, low, high):
    """The power of a band in windows of 8 ms, every 2 ms."""
    y = sosfiltfilt(butter(4, [low, high], "bandpass", fs=RATE, output="sos"), x)
    n, hop = int(0.008 * RATE), int(STEP * RATE)
    total = np.concatenate([[0], np.cumsum(np.pad(y, (n // 2, n)) ** 2)])
    starts = np.arange(len(y) // hop) * hop
    return (total[starts + n] - total[starts]) / n + 1e-12


def level(power_):
    return 10 * np.log10(power_)


def closure(x, rate):
    x = np.asarray(x, dtype=float)
    if rate != RATE:
        g = int(np.gcd(int(rate), RATE))
        x = resample_poly(x, RATE // g, int(rate) // g)
    low, middle, upper = power(x, 80, 700), power(x, 1200, 4000), level(power(x, 2000, 7000))
    both = level(low + middle)
    start = int(np.argmax(both > both.max() - 26))
    # the release: the steepest climb of the middle band within the first 220 ms
    span, step = level(middle)[start : start + 110], 6
    release = start + int(np.argmax(span[step:] - span[:-step])) + step // 2
    touch = middle[start + 4 : max(start + 6, release - 5)].mean()
    vowel = middle[release + 8 : release + 35].mean()
    near = upper[max(0, release - 8) : release + 10]
    jump = float((near[5:] - near[:-5]).max()) if len(near) > 6 else 0.0
    return {"touch": float(level(touch) - level(vowel)), "jump": jump}
