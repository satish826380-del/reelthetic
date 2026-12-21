"""The sound: the speaker's voice, a layered sound effect for every visible move, optional music, then loudness.

How the effects stay under the voice (numbers from the preset's `sfx` section):
  - each layer's level is set relative to the voice's own level, measured on this video;
  - all effects dip while the speaker is talking (ducking);
  - their sum is never allowed closer than `ceiling_under_voice_db` to the voice.
The report `loudest_sfx_under_voice_db` should be -5 or lower.

Then the whole mix is set to -14 LUFS with true peak under -1 dBTP, measured on the finished MP4 and corrected
if the AAC encoding moved it (see `finish`).
"""
import json
import os
import re
import subprocess

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

from . import sfx_synth

SR = 48000
TARGET_LUFS = -14.0
MAX_TRUE_PEAK = -1.0     # dBTP, the limit
AIM_TRUE_PEAK = -1.5     # what the limiter aims for, leaving room for the AAC encoder


def pcm(f, sr=SR, ch=2):
    """A file's audio as float32 samples (n x ch)."""
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ac", str(ch), "-ar", str(sr), "-f", "f32le", "-"], capture_output=True).stdout
    return np.frombuffer(out, np.float32).reshape(-1, ch).copy()


def env50(x):
    """RMS level in 50 ms windows, every 5 ms."""
    k = int(0.05 * SR)
    e = np.r_[np.zeros(k // 2), (x ** 2).mean(1), np.zeros(k)]
    s = np.cumsum(np.r_[0, e])
    n = len(x) // 240 + 1
    i = np.minimum(np.arange(n) * 240, len(e) - k)
    return np.sqrt(np.maximum(0, (s[i + k] - s[i]) / k))


dB = lambda x: 20 * np.log10(np.maximum(x, 1e-9))


def voice_level(v):
    r = env50(v)
    r = r[r > r.max() * 0.06]
    return float(np.percentile(r, 75)) if len(r) else 0.1


def pitch(y, p):
    """Resampled by factor p (higher and shorter when p > 1)."""
    n = int(len(y) / p)
    i = np.linspace(0, len(y) - 1.001, n)
    return np.stack([np.interp(i, np.arange(len(y)), y[:, c]) for c in (0, 1)], 1).astype(np.float32)


def _sound(role, F, sfx_dir):
    """(samples, hit_s) for a role: the user's own file if edit.json gives sfx_dir and it has one, else made in code."""
    if sfx_dir:
        for name in (F.get("file_original"), role):
            if not name:
                continue
            for p in [os.path.join(sfx_dir, name)] + [os.path.join(sfx_dir, role + ext) for ext in (".wav", ".mp3", ".MP3")]:
                if os.path.exists(p):
                    return pcm(p), float(F.get("hit_s", 0.0))
    return sfx_synth.make(role)


def design(v, cues, P, sfx_dir=None, gain_db=0.0):
    """The effects bus for voice v and the cue list. Returns (bus, report)."""
    S = P["sfx"]
    N = len(v)
    ref = voice_level(v)
    bus = np.zeros_like(v)
    cnt, last, log = {}, {}, []
    for name, t, pan, length in cues:
        if t >= N / SR - 0.05 or name not in S["recipes"]:
            continue
        for role, db, *o in S["recipes"][name]:
            o = o[0] if o else {}
            F = S["files"].get(role, {})
            tt = t + o.get("at", 0.0)
            if abs(tt - last.get(role, -9)) < S["same_file_min_gap_s"]:
                continue
            last[role] = tt
            y, hit = _sound(role, F, sfx_dir)
            c = cnt.get(role, 0)
            cnt[role] = c + 1
            pitches = F.get("pitch") or [1.0]
            p = o.get("p", 1.0) * pitches[c % len(pitches)]   # each repeat a little different
            s0 = max(0, int((hit - 0.16) * SR))
            y = y[s0:]
            hit -= s0 / SR
            ln = length or o.get("len")
            if o.get("loop") and length:
                y = np.tile(y, (int(length * SR * p / len(y)) + 1, 1))
            y = pitch(y, p)
            hit /= p
            if ln:
                y = y[:int((ln + hit) * SR)]
            if o.get("reverse"):
                y = y[:int(0.42 * SR)][::-1].copy()
                hit = len(y) / SR
            if o.get("low"):
                y = sosfilt(butter(3, o["low"], fs=SR, output="sos"), y, axis=0).astype(np.float32)
            y = y.copy()
            a = min(len(y), int(0.004 * SR))
            b = min(len(y) // 2, int(0.09 * SR))
            y[:a] *= np.linspace(0, 1, a)[:, None]
            y[-b:] *= np.linspace(1, 0, b)[:, None]
            y *= ref * 10 ** ((db + gain_db) / 20) / max(1e-6, env50(y).max())
            q = float(np.clip(pan + o.get("pan", 0.0), -0.8, 0.8))
            m = y.mean(1, keepdims=True)
            y = y * 0.5 + m * 0.5
            y *= np.float32([np.sqrt(1 - q), np.sqrt(1 + q)])
            i = int((tt - hit) * SR)
            if i < 0:
                y = y[-i:]
                i = 0
            y = y[:max(0, N - i)]
            bus[i:i + len(y)] += y
            log.append([round(tt, 2), name, role])
    # A little room reverb so the effects sit in one space.
    R = S["room"]
    n = int(R["decay_s"] * SR * 1.6)
    r = np.random.RandomState(2).randn(n, 2) * np.exp(-np.arange(n) / (R["decay_s"] * SR / 4.6))[:, None]
    r = sosfilt(butter(2, [300, 7000], "band", fs=SR, output="sos"), r, axis=0)
    w = np.stack([fftconvolve(bus[:, c], r[:, c])[:N] for c in (0, 1)], 1)
    w *= 10 ** (R["wet_db"] / 20) * np.sqrt((bus ** 2).mean()) / max(1e-9, np.sqrt((w ** 2).mean()))
    bus = (bus + w).astype(np.float32)
    # Ducking under speech, then the ceiling under the voice.
    e = env50(v)
    on = np.clip((e / ref - 0.12) / 0.35, 0, 1)
    g = np.zeros_like(on)
    a = 1 - np.exp(-5 / S["duck_attack_ms"])
    b = 1 - np.exp(-5 / S["duck_release_ms"])
    s = 0.0
    for i, o in enumerate(on):
        s += (o - s) * (a if o > s else b)
        g[i] = s
    lin = 10 ** (S["duck_while_speaking_db"] * g / 20)
    lv = env50(bus) * lin
    top = ref * 10 ** ((S["ceiling_under_voice_db"] + min(0, gain_db)) / 20)
    cl = np.minimum(1, top / np.maximum(lv, 1e-9))
    k = 9
    cl = np.array([cl[max(0, i - k):i + k + 1].min() for i in range(len(cl))])
    cl = np.convolve(np.pad(cl, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), "valid")
    bus *= np.interp(np.arange(N), np.arange(len(lin)) * 240, lin * cl)[:, None].astype(np.float32)
    be = env50(bus)
    rep = dict(voice_db=round(float(dB(ref)), 1), loudest_sfx_under_voice_db=round(float(dB(be.max() / ref)), 1),
               moments=len({(n, t) for t, n, _ in log}), layers=len(log))
    cues_out = []
    for t in sorted({(t, n) for t, n, _ in log}):
        i = int((t[0] - 0.1) / 0.005)
        m = be[max(0, i):i + 60]
        cues_out.append([t[0], t[1], round(float(dB(m.max() / ref)), 1) if len(m) else None])
    return bus, dict(summary=rep, cues=cues_out)


def mix(film, P, out):
    """The voice (cut like the picture) + effects + music, as a float WAV next to `out`. Returns its path."""
    from scipy.io import wavfile

    a = pcm(film.raw)
    N = int(film.dur * SR)
    pieces = []
    for s, b in film.seg:  # the same cuts as the picture, with 6 ms fades so cuts don't click
        c = a[int(s * SR):int(b * SR)].copy()
        n = min(len(c) // 2, int(0.006 * SR))
        r = np.linspace(0, 1, n)[:, None]
        c[:n] *= r
        c[len(c) - n:] *= r[::-1]
        pieces.append(c)
    v = np.vstack(pieces) if pieces else np.zeros((0, 2), np.float32)
    v = np.vstack([v, np.zeros((max(0, N - len(v)), 2), np.float32)])[:N]
    v = sosfilt(butter(2, P["voice_processing"]["highpass_hz"], "high", fs=SR, output="sos"), v, axis=0).astype(np.float32)
    f = int(0.1 * SR)
    v[-f:] *= np.linspace(1, 0, f)[:, None]
    m = np.zeros_like(v)
    e = film.e
    report = None
    if not e.get("no_sfx"):
        m, report = design(v, film.cues(), P, e.get("sfx_dir"), e.get("sfx_gain_db", 0.0))
        with open(out + ".sound.json", "w") as fh:
            json.dump(report, fh, indent=0)
    if e.get("music"):  # only a track the user supplied
        u = pcm(e["music"])
        u = np.tile(u, (N // max(1, len(u)) + 1, 1))[:N]
        x = env50(v)
        sp = np.interp(np.arange(N), np.arange(len(x)) * 240, np.clip(x / voice_level(v), 0, 1))[:, None]
        u *= voice_level(v) * 10 ** ((P["music"]["duck_under_voice_db"] + 5) / 20) / max(1e-6, np.percentile(env50(u), 75))
        m = m + u * 10 ** (-5 * sp / 20)
    wav = out + ".mix.wav"
    wavfile.write(wav, SR, ((v + m) * 0.5).astype(np.float32))
    return wav, report


def measure(f):
    """(integrated LUFS, true peak dBTP) of a file, from ffmpeg's loudnorm analysis."""
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", f, "-af", "loudnorm=I=-14:TP=-1:LRA=11:print_format=json", "-f", "null", "-"],
                       capture_output=True, text=True)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p.stderr, re.S)
    if not m:
        return None, None
    j = json.loads(m.group(0))
    return float(j["input_i"]), float(j["input_tp"])


def finish(picture, wav, out):
    """
    Puts the mix on the picture as AAC at -14 LUFS, true peak under -1 dBTP.

    The level is set with a plain gain (no squashing), then a limiter at 4x oversampling (so it catches true peaks
    between samples, not only sample peaks) holds the top at -1.5 dB. The finished MP4 is measured again, and the
    gain corrected, up to 3 times. Returns (lufs, true_peak).
    """
    lufs, _ = measure(wav)
    gain = TARGET_LUFS - (lufs if lufs is not None and lufs > -70 else TARGET_LUFS)
    limit = 10 ** (AIM_TRUE_PEAK / 20)
    result = (None, None)
    for _ in range(3):
        af = f"volume={gain:.2f}dB,aresample=192000,alimiter=limit={limit:.4f}:level=false:attack=1:release=60,aresample=48000"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", picture, "-i", wav, "-map", "0:v:0", "-map", "1:a:0", "-af", af,
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", out], check=True)
        result = measure(out)
        i, tp = result
        if i is None:
            break
        ok_level = abs(i - TARGET_LUFS) <= 0.5
        ok_peak = tp < MAX_TRUE_PEAK
        if ok_level and ok_peak:
            break
        if not ok_peak:   # the encoder pushed a peak over: aim the limiter lower
            limit *= 10 ** (-(tp - AIM_TRUE_PEAK + 0.3) / 20)
        if not ok_level:  # the limiter took some loudness: add it back
            gain += TARGET_LUFS - i
    return result
