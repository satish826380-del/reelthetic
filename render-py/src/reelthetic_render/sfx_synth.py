"""Sound effects made in code, so the package ships no sound files at all (and so has no sound licences to worry
about). Each function returns (stereo float32 samples at 48 kHz, hit time in seconds: where the sound is loudest).

The preset's sound recipes name roles (whoosh, impact, pop, ...). `make(role)` gives the sound for a role; a role
this file doesn't know gets a soft click. Every sound is the same each time (fixed random seeds), and the mixer
varies them by pitch, so repeats still sound different.
"""
from functools import lru_cache

import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000


def _t(dur):
    return np.arange(int(dur * SR), dtype=np.float32) / SR


def _noise(dur, seed):
    return np.random.RandomState(seed).randn(int(dur * SR)).astype(np.float32)


def _band(x, lo=None, hi=None, order=2):
    if lo and hi:
        sos = butter(order, [lo, hi], "band", fs=SR, output="sos")
    elif lo:
        sos = butter(order, lo, "high", fs=SR, output="sos")
    else:
        sos = butter(order, hi, "low", fs=SR, output="sos")
    return sosfilt(sos, x).astype(np.float32)


def _env(t, attack, decay):
    """Fast rise over `attack` s, exponential fall with time constant `decay` s."""
    return (np.minimum(1, t / max(attack, 1e-4)) * np.exp(-np.maximum(0, t - attack) / decay)).astype(np.float32)


def _sweep(f0, f1, t, curve=1.0):
    """Phase of a sine gliding from f0 to f1 Hz over the length of t."""
    k = (t / max(t[-1], 1e-6)) ** curve
    f = f0 + (f1 - f0) * k
    return 2 * np.pi * np.cumsum(f) / SR


def _norm(x):
    return (x / max(np.abs(x).max(), 1e-6) * 0.9).astype(np.float32)


def _stereo(x, width=0.0, seed=0):
    """Mono to stereo; `width` > 0 adds a tiny delay on one side for some space."""
    if width <= 0:
        return np.stack([x, x], 1)
    d = int(SR * 0.0004 * width)
    r = np.r_[np.zeros(d, np.float32), x[:-d] if d else x]
    return np.stack([x, r], 1)


def _clicks(times, dur, seed, lo=1500, hi=6000, length=0.006):
    """Short filtered-noise clicks at `times` (s), like keys or a ratchet."""
    out = np.zeros(int(dur * SR), np.float32)
    rng = np.random.RandomState(seed)
    n = int(length * SR)
    for i, tm in enumerate(times):
        c = _band(rng.randn(n).astype(np.float32), lo, hi) * np.exp(-np.arange(n) / (n / 4)).astype(np.float32)
        c *= 0.6 + 0.4 * rng.rand()
        a = int(tm * SR)
        out[a:a + n] += c[:len(out) - a]
    return out


def whoosh():
    t = _t(0.7)
    x = _noise(0.7, 1)
    lo = _band(x, 200, 1200)
    hi = _band(x, 1500, 7000)
    k = np.clip(t / 0.35, 0, 1)                    # brighter as it passes
    y = lo * (1 - k) + hi * k
    env = np.exp(-((t - 0.35) / 0.14) ** 2)        # swells to the middle and away
    return _stereo(_norm(y * env), 1.0), 0.35


def impact():
    t = _t(1.2)
    body = np.sin(_sweep(70, 34, t, 0.4)) * _env(t, 0.004, 0.35)
    sub = np.sin(_sweep(42, 30, t)) * _env(t, 0.01, 0.6) * 0.6
    knock = _band(_noise(1.2, 2), 80, 900) * _env(t, 0.001, 0.02) * 0.8
    y = np.tanh((body + sub + knock) * 1.6)        # a little saturation for weight
    return _stereo(_norm(y)), 0.02


def pop():
    t = _t(0.12)
    y = np.sin(_sweep(720, 240, t, 0.5)) * _env(t, 0.002, 0.025)
    return _stereo(_norm(y)), 0.01


def click():
    t = _t(0.05)
    y = np.sin(2 * np.pi * 1900 * t) * _env(t, 0.0005, 0.006) + _band(_noise(0.05, 3), 2000, 9000) * _env(t, 0.0003, 0.002)
    return _stereo(_norm(y)), 0.0


def flash():
    t = _t(0.6)
    burst = _band(_noise(0.6, 4), 2500, 12000) * _env(t, 0.001, 0.06)
    whine = np.sin(_sweep(3200, 6400, t)) * _env(t, 0.02, 0.2) * 0.12
    return _stereo(_norm(burst + whine), 0.8), 0.02


def shutter():
    y = _clicks([0.0, 0.045], 0.15, 5, 1800, 5500, 0.012)
    return _stereo(_norm(y)), 0.0


def digital():
    t = _t(0.28)
    rng = np.random.RandomState(6)
    y = np.zeros_like(t)
    for i in range(7):
        a, n = int(i * 0.04 * SR), int(0.03 * SR)
        tt = t[:n]
        y[a:a + n] += np.sign(np.sin(2 * np.pi * rng.uniform(800, 2400) * tt)) * 0.3 * _env(tt, 0.001, 0.012)
    return _stereo(_norm(_band(y, hi=8000))), 0.0


def data():
    t = _t(0.3)
    y = np.zeros_like(t)
    for i, f in enumerate([880, 988, 1175, 1319, 1568, 1760, 2093, 2349]):
        a, n = int(i * 0.028 * SR), int(0.05 * SR)
        tt = t[:n]
        y[a:a + n] += np.sin(2 * np.pi * f * tt) * _env(tt, 0.002, 0.015)
    return _stereo(_norm(y), 0.6), 0.0


def burst():
    y = _clicks([i * 0.07 for i in range(6)], 0.5, 7, 1800, 5500, 0.012)
    return _stereo(_norm(y)), 0.0


def textflash():
    t = _t(0.25)
    y = _band(_noise(0.25, 8), 3000, 11000) * _env(t, 0.001, 0.03) + np.sin(2 * np.pi * 2500 * t) * _env(t, 0.001, 0.05) * 0.4
    return _stereo(_norm(y)), 0.0


def ding():
    t = _t(1.4)
    mod = np.sin(2 * np.pi * 1320 * 1.4 * t) * 2.2 * _env(t, 0.001, 0.25)   # FM bell
    y = np.sin(2 * np.pi * 1320 * t + mod) * _env(t, 0.002, 0.45)
    return _stereo(_norm(y), 0.8), 0.005


def typing():
    rng = np.random.RandomState(9)
    times = np.cumsum(rng.uniform(0.06, 0.13, 20))
    times = times[times < 1.9]
    y = _clicks(list(times), 2.0, 10, 1200, 6000, 0.008)
    return _stereo(_norm(y)), 0.0


def crank():
    y = _clicks([i * 0.04 for i in range(22)], 1.0, 11, 2500, 4500, 0.01)
    t = _t(1.0)
    y += np.sin(2 * np.pi * 3100 * t) * 0.05 * np.r_[np.ones(int(0.88 * SR)), np.zeros(len(t) - int(0.88 * SR))]
    return _stereo(_norm(y)), 0.0


def menu():
    t = _t(0.6)
    a = np.sin(2 * np.pi * 1319 * t) * _env(t, 0.002, 0.12)
    b = np.zeros_like(t)
    s = int(0.09 * SR)
    b[s:] = np.sin(2 * np.pi * 1976 * t[:-s]) * _env(t[:-s], 0.002, 0.18)
    return _stereo(_norm(a * 0.7 + b), 0.5), 0.0


ROLES = dict(whoosh=whoosh, impact=impact, pop=pop, click=click, flash=flash, shutter=shutter, digital=digital, data=data,
             burst=burst, textflash=textflash, ding=ding, typing=typing, crank=crank, menu=menu)


@lru_cache(None)
def make(role):
    """(samples, hit_s) for a sound role. Unknown roles get a click."""
    y, hit = ROLES.get(role, click)()
    return y, hit
