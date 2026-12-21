"""stills and render.

render draws the picture in 5-second pieces on several CPU cores at once and joins them. A finished piece is
kept, so if the sandbox stops a long render, running the same command again carries on where it stopped.
While drawing, it notes where every text sits a few times a second (OUT.layout.json), which `check` reads.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np

PIECE_S = 5.0


def _style(style_id):
    """The drawing module for a style. r7 is the only style so far."""
    from . import r7

    if not style_id.startswith("r7"):
        raise SystemExit(f"reelthetic-render draws style r7 only so far, not {style_id!r}. Offer the user r7 instead.")
    return r7


def _load(edit, preset_path, work):
    with open(preset_path, encoding="utf-8") as fh:
        doc = json.load(fh)
    # Accept the whole start_edit / get_style_preset reply too: the preset is then under "preset".
    preset = doc["preset"] if isinstance(doc.get("preset"), dict) else doc
    style = _style(str(doc.get("style_id") or preset.get("preset_id") or "r7"))
    return style, style.Film(edit, work, preset), preset


def stills(edit, preset_path, work, times, out):
    _, F, _ = _load(edit, preset_path, work)
    n = len(F.fm)
    L = [cv2.resize(F.frame(min(n - 1, int(round(t * F.fps)))), (432, 768), interpolation=cv2.INTER_AREA) for t in times]
    cols = min(6, len(L))
    while len(L) % cols:
        L.append(np.zeros_like(L[0]))
    cv2.imwrite(out, np.vstack([np.hstack(L[i:i + cols]) for i in range(0, len(L), cols)]))
    return dict(saved=out, times=times, caption_y=F.cy, base_zoom=round(F.base, 2), light_clothes=bool(F.light))


# Each worker process opens the film once and keeps it for all the pieces it draws.
_W = {}


def _init_worker(edit, preset_path, work):
    cv2.setNumThreads(1)
    _W["style"], _W["film"], _ = _load(edit, preset_path, work)


def _piece(job):
    i0, i1, path = job
    style, F = _W["style"], _W["film"]
    from . import base

    every = max(1, int(round(F.fps / 3)))   # text positions three times a second
    layout = []
    tmp = path + ".tmp.mp4"
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", "1080x1920", "-r", str(F.fps), "-i", "-",
                          "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-profile:v", "high", tmp], stdin=subprocess.PIPE)
    for i in range(i0, i1):
        if i % every == 0:
            base.RECORD = []
        p.stdin.write(F.frame(i).tobytes())
        if base.RECORD is not None:
            layout.append([round(i / F.fps, 2), base.RECORD])
            base.RECORD = None
    p.stdin.close()
    if p.wait():
        raise RuntimeError(f"ffmpeg failed on frames {i0}-{i1}")
    with open(path + ".layout.json", "w") as fh:
        json.dump(layout, fh)
    os.replace(tmp, path)  # only whole pieces count as done
    return path


def render(edit, preset_path, work, out=None, jobs=0, sound_only=False):
    from .sound import finish, mix

    style, F, preset = _load(edit, preset_path, work)
    out = out or F.e.get("out") or "EDIT.mp4"
    pdir = os.path.join(work, "pieces_" + os.path.splitext(os.path.basename(out))[0])
    picture = os.path.join(work, os.path.basename(out) + ".picture.mp4")
    # Pieces from an earlier run are reused only if nothing they depend on changed.
    stamp = hashlib.sha256()
    for f in (edit, preset_path, os.path.join(work, "info.json"), os.path.join(work, "front.png")):
        if isinstance(f, str) and os.path.exists(f):
            stamp.update(open(f, "rb").read())
    stamp = stamp.hexdigest()
    sfile = os.path.join(pdir, "stamp.txt")
    if os.path.isdir(pdir) and (not os.path.exists(sfile) or open(sfile).read() != stamp):
        shutil.rmtree(pdir)
        if os.path.exists(picture) and not sound_only:
            os.remove(picture)
    os.makedirs(pdir, exist_ok=True)
    with open(sfile, "w") as fh:
        fh.write(stamp)

    if not (sound_only and os.path.exists(picture)):
        N = len(F.fm)
        step = max(1, int(round(PIECE_S * F.fps)))
        pieces = [(a, min(N, a + step), os.path.join(pdir, f"{a // step:04d}.mp4")) for a in range(0, N, step)]
        todo = [j for j in pieces if not os.path.exists(j[2])]
        jobs = jobs or max(1, min(os.cpu_count() or 2, 4))
        print(f"render: {len(pieces) - len(todo)}/{len(pieces)} pieces already done, drawing {len(todo)} on {jobs} cores", file=sys.stderr, flush=True)
        if todo:
            with ProcessPoolExecutor(jobs, initializer=_init_worker, initargs=(edit, preset_path, work)) as ex:
                for k, done in enumerate(ex.map(_piece, todo), 1):
                    print(f"render: piece {k}/{len(todo)} done", file=sys.stderr, flush=True)
        lst = os.path.join(pdir, "list.txt")
        with open(lst, "w") as fh:
            fh.write("".join(f"file '{os.path.abspath(p)}'\n" for _, _, p in pieces))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", picture], check=True)
        layout = []
        for _, _, p in pieces:
            with open(p + ".layout.json") as fh:
                layout += json.load(fh)
        with open(out + ".layout.json", "w") as fh:
            json.dump(dict(safe_zone=preset.get("safe_zone"), frames=layout), fh)

    wav, report = mix(F, preset, out)
    lufs, tp = finish(picture, wav, out)
    os.remove(wav)
    return dict(done=out, duration_s=round(F.dur, 2), lufs=lufs, true_peak_db=tp, sound=report["summary"] if report else None,
                next=f"reelthetic-render check {out} --preset <preset.json>")
