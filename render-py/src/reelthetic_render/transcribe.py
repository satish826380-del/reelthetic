"""transcribe: the words of a video with the time each one starts and ends, all inside the sandbox.

1. Whisper (faster-whisper, the model from the reelthetic-render-whisper package) writes the words and gives
   each a rough time. Whisper's word times are often 0.1-0.3 s off, mostly early after a pause.
2. `refine` moves each word's START to where its sound really begins, looking at the audio itself:
     - after a silence: the first moment the voice rises clearly above the background noise;
     - inside running speech: the strongest change in the sound's spectrum (a new syllable starting) near
       Whisper's time.
   Each start moves at most 0.25 s, words stay in order, and every move is recorded (moved_ms).
3. Pauses (gaps of 0.35 s or more between words) are listed as good places to cut, as in the connector's
   get_transcript.

Writes work/words.json in the same shape as get_transcript: language, duration_s, text, words [{word, start,
end, prob, moved_ms}], segments, pauses. Whisper never invents words here on purpose: no prompt text is ever
added to the output, and words Whisper is unsure of are marked (prob below 0.4) for Claude to check.
"""
import json
import os
import sys

import numpy as np

from .sound import pcm

SR = 16000
HOP = 80          # 5 ms analysis steps
WIN = 320         # 20 ms analysis window
MAX_MOVE = 0.25   # never move a word's start further than this (s)
PAUSE_S = 0.35    # a gap this long between words is a pause


def _log(msg):
    print(msg, file=sys.stderr, flush=True)


def model_dir():
    """The biggest Whisper model installed: small if its package was added, else base."""
    for mod in ("reelthetic_render_whisper_small", "reelthetic_render_whisper"):
        try:
            m = __import__(mod)
        except ImportError:
            continue
        if m.path():
            return m.path(), getattr(m, "SIZE", "?")
    raise SystemExit("No Whisper model installed: pip install reelthetic-render (it brings reelthetic-render-whisper). "
                     "If that's not possible, use the connector's start_transcription upload link instead.")


def features(a):
    """Per 5 ms step: voice-band loudness in dB, and spectral flux (how much new sound starts), from 16 kHz audio."""
    n = 1 + max(0, (len(a) - WIN) // HOP)
    idx = np.arange(WIN)[None, :] + HOP * np.arange(n)[:, None]
    frames = a[np.minimum(idx, len(a) - 1)] * np.hanning(WIN).astype(np.float32)
    mag = np.abs(np.fft.rfft(frames, axis=1))
    f = np.fft.rfftfreq(WIN, 1 / SR)
    band = (f >= 100) & (f <= 4000)      # where speech is; leaves out hum and hiss
    m = mag[:, band]
    energy = 10 * np.log10(np.maximum((m ** 2).sum(1), 1e-10))
    flux = np.r_[0, np.maximum(0, np.diff(np.log1p(m * 10), axis=0)).sum(1)]
    return energy.astype(np.float32), flux.astype(np.float32)


def refine(words, a):
    """Moves each word's start to where its sound begins (see the top of this file). Changes `words` in place."""
    if not words:
        return words
    energy, flux = features(a)
    n = len(energy)
    floor = float(np.percentile(energy, 10))             # the background noise level
    step = lambda t: int(np.clip(round(t * SR / HOP), 0, n - 1))
    sec = lambda i: i * HOP / SR
    flux_typ = float(np.median(flux[energy > floor + 10])) if (energy > floor + 10).any() else float(np.median(flux))
    prev_start, prev_end = -1.0, 0.0
    for k, w in enumerate(words):
        s, e = w["start"], max(w["end"], w["start"] + 0.02)
        lo = max(prev_start + 0.04, s - MAX_MOVE)
        hi = min(s + MAX_MOVE, max(s, e - 0.03))
        if hi <= lo:
            w["moved_ms"] = 0
            prev_start, prev_end = s, e
            continue
        i0, i1 = step(lo), step(hi)
        peak = float(energy[step(s):max(step(e), step(s) + 1)].max())    # how loud this word gets
        silent_before = energy[max(0, step(s - 0.04)):step(s) + 1].mean() < floor + 0.3 * max(peak - floor, 1)
        new = s
        if silent_before or k == 0 or s - prev_end > 0.08:
            # After a silence: the first step where the voice is clearly up (a third of the way to the word's peak,
            # and at least 10 dB over the noise), one step earlier so the very start isn't clipped.
            thr = floor + max(10.0, 0.35 * (peak - floor))
            up = np.where(energy[i0:i1 + 1] > thr)[0]
            if len(up):
                new = sec(max(i0, i0 + up[0] - 1))
        else:
            # Running speech: the strongest burst of new sound within 0.12 s of Whisper's time, if clear enough.
            j0, j1 = step(max(lo, s - 0.12)), step(min(hi, s + 0.12))
            if j1 > j0:
                j = j0 + int(np.argmax(flux[j0:j1 + 1]))
                if flux[j] > 1.8 * flux_typ:
                    new = sec(j)
        new = float(np.clip(new, lo, hi))
        w["moved_ms"] = int(round((new - s) * 1000))
        w["start"] = round(new, 3)
        if w["end"] < w["start"] + 0.05:
            w["end"] = round(w["start"] + 0.05, 3)
        if k and words[k - 1]["end"] > w["start"]:       # the previous word ends where this one starts
            words[k - 1]["end"] = w["start"]
        prev_start, prev_end = w["start"], w["end"]
    return words


def pauses_of(words, duration):
    out = []

    def add(a, b):
        if b - a >= PAUSE_S:
            out.append(dict(start=round(a, 3), end=round(b, 3), dur=round(b - a, 3)))

    if words:
        add(0, words[0]["start"])
        for a, b in zip(words, words[1:]):
            add(a["end"], b["start"])
        add(words[-1]["end"], duration)
    return out


def transcribe(raw, work, lang="auto", prompt=None):
    from faster_whisper import WhisperModel

    os.makedirs(work, exist_ok=True)
    a = pcm(raw, SR, 1)[:, 0]
    duration = len(a) / SR
    path, size = model_dir()
    _log(f"transcribe: Whisper {size}, {duration:.0f} s of audio")
    model = WhisperModel(path, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 2, local_files_only=True)
    segs, info = model.transcribe(
        a,
        language=None if lang in (None, "", "auto") else lang,
        initial_prompt=prompt or None,       # spelling hints only (names, brands); never copied into the output
        word_timestamps=True,
        vad_filter=True,                     # skips silence, which stops Whisper making up words in it
        condition_on_previous_text=False,    # stops a mistake repeating through the rest of the video
        beam_size=5,
    )
    words, segments = [], []
    for sg in segs:
        segments.append(dict(start=round(sg.start, 3), end=round(sg.end, 3), text=sg.text.strip()))
        for w in sg.words or []:
            t = w.word.strip()
            if t:
                words.append(dict(word=t, start=float(w.start), end=float(w.end), prob=round(float(w.probability), 2)))
    refine(words, a)
    for w in words:
        w["start"], w["end"] = round(w["start"], 3), round(w["end"], 3)
    out = dict(
        language=info.language, duration_s=round(duration, 3), model=f"whisper-{size}",
        text=" ".join(w["word"] for w in words), words=words, segments=segments, pauses=pauses_of(words, duration),
        unsure=[dict(word=w["word"], start=w["start"]) for w in words if w["prob"] < 0.4],
    )
    with open(os.path.join(work, "words.json"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False)
    moved = [abs(w["moved_ms"]) for w in words]
    return dict(
        saved=os.path.join(work, "words.json"), language=info.language, words=len(words), duration_s=round(duration, 1),
        starts_moved=sum(1 for m in moved if m >= 20), median_move_ms=int(np.median(moved)) if moved else 0,
        unsure_words=len(out["unsure"]), text=out["text"][:400] + ("..." if len(out["text"]) > 400 else ""),
    )
