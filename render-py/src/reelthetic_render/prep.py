"""prep: everything about the raw video that the renderer needs, worked out once.

For every frame: a matte (how much each pixel is the speaker, 0-255), from the MODNet model, then
  - smoothed over time, so edges don't flicker;
  - with holes filled, so light or white clothes never get see-through patches;
  - with its edges snapped to the real outline (a guided filter), so hair and hands look clean.
Every half second: the face (YuNet), for where the chin is and how to frame the shot.
On 8 frames: a depth map (Depth Anything V2 Small), to find things in FRONT of the speaker that the matte leaves
out, such as a microphone. Those stay in front of the giant words too.

Writes into --work:
    matte/00000.npz ...  the mattes, 250 frames per file (resumable: finished files are kept if prep runs again)
    front.png            what sits in front of the speaker (white), or nothing
    info.json            frame count, fps, face position, skin colour, sizes
"""
import json
import os
import sys

import cv2
import numpy as np

from .models import session

CHUNK = 250          # frames per matte file
MATTE_SIDE = 640     # longest side of the stored mattes; plenty for edges after the guided filter
DEPTH_SAMPLES = 8


def _log(msg):
    print(msg, file=sys.stderr, flush=True)


def _input(sess, x):
    """Feeds `x` in the type the model wants (some exports take float16)."""
    i = sess.get_inputs()[0]
    return {i.name: x.astype(np.float16 if "float16" in i.type else np.float32)}


def _size(w, h, side, mult):
    """(w, h) scaled so the longest side is about `side`, each a multiple of `mult`."""
    k = side / max(w, h)
    return max(mult, int(round(w * k / mult)) * mult), max(mult, int(round(h * k / mult)) * mult)


def _box(x, r):
    return cv2.blur(x, (2 * r + 1, 2 * r + 1))


def guided(guide, p, r=4, eps=1e-3):
    """Guided filter (He et al.): smooths matte `p` but keeps the edges of the picture `guide` (gray, 0..1)."""
    mi, mp = _box(guide, r), _box(p, r)
    var = _box(guide * guide, r) - mi * mi
    cov = _box(guide * p, r) - mi * mp
    a = cov / (var + eps)
    b = mp - a * mi
    return np.clip(_box(a, r) * guide + _box(b, r), 0, 1)


def fill_holes(m):
    """Sets to 1 every hole inside the speaker's outline: a white shirt the model half-missed is still the speaker."""
    solid = (m > 0.5).astype(np.uint8)
    h, w = solid.shape
    flood = solid.copy()
    mask = np.zeros((h + 2, w + 2), np.uint8)
    # Everything the background reaches from the image border is outside; the rest of the zeros are holes.
    for x, y in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        if flood[y, x] == 0:
            cv2.floodFill(flood, mask, (x, y), 2)
    holes = flood == 0
    out = m.copy()
    out[holes] = 1.0
    return out


class Matter:
    """MODNet on one frame at a time, smoothed over time."""

    def __init__(self, w, h):
        self.s = session("modnet")
        self.mw, self.mh = _size(w, h, 512, 32)      # model input size (MODNet wants multiples of 32)
        self.ow, self.oh = _size(w, h, MATTE_SIDE, 2)  # stored size
        self.prev = None

    def __call__(self, frame):
        x = cv2.resize(frame, (self.mw, self.mh), interpolation=cv2.INTER_AREA)
        x = cv2.cvtColor(x, cv2.COLOR_BGR2RGB).astype(np.float32) / 127.5 - 1.0
        out = self.s.run(None, _input(self.s, x.transpose(2, 0, 1)[None]))[0]
        m = cv2.resize(out.reshape(out.shape[-2:]).astype(np.float32), (self.ow, self.oh), interpolation=cv2.INTER_LINEAR)
        small = cv2.resize(frame, (self.ow, self.oh), interpolation=cv2.INTER_AREA)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        m = fill_holes(np.clip(m, 0, 1))
        # Time smoothing, weaker where the speaker moves (so fast hands don't leave a trail).
        if self.prev is not None:
            move = np.abs(m - self.prev)
            k = np.clip(0.45 - move * 2.0, 0.0, 0.45)
            m = m * (1 - k) + self.prev * k
        self.prev = m
        m = guided(gray, m)
        return (m * 255).astype(np.uint8), small


class Faces:
    """YuNet face detector. Keeps (centre x, top, chin) of the biggest face, as fractions of the frame."""

    def __init__(self, w, h):
        from .models import model_path

        self.w, self.h = _size(w, h, 640, 1)
        self.d = cv2.FaceDetectorYN.create(model_path("yunet"), "", (self.w, self.h), 0.6, 0.3, 50)
        self.found, self.skin = [], []

    def __call__(self, frame):
        f = cv2.resize(frame, (self.w, self.h), interpolation=cv2.INTER_AREA)
        _, faces = self.d.detect(f)
        if faces is None or not len(faces):
            return
        x, y, w, h = max(faces, key=lambda r: r[3])[:4]
        self.found.append(((x + w / 2) / self.w, y / self.h, (y + h) / self.h))
        # Skin colour from the middle of the face (cheeks, nose), in YCrCb: used to tell skin from clothes.
        x0, x1 = int(x + w * 0.3), int(x + w * 0.7)
        y0, y1 = int(y + h * 0.45), int(y + h * 0.75)
        patch = f[max(0, y0):max(0, y1), max(0, x0):max(0, x1)]
        if patch.size:
            ycc = cv2.cvtColor(patch, cv2.COLOR_BGR2YCrCb).reshape(-1, 3)
            self.skin.append(np.median(ycc[:, 1:], 0))


def front_objects(samples, face):
    """
    What sits in front of the speaker in most sampled frames, from a depth model: pixels nearer to the camera
    than the speaker's chest, not part of the speaker, below the eyes. A microphone or a product held still.
    Returns a uint8 mask (255 = in front) at the matte size, or None.
    """
    try:
        s = session("depth")
    except Exception as e:  # the depth model is optional: without it, nothing is kept in front
        _log(f"no depth model ({e}); objects in front of the speaker won't be kept in front")
        return None
    if not samples:
        return None
    h, w = samples[0][0].shape[:2]
    dw, dh = _size(w, h, 518, 14)  # Depth Anything wants multiples of 14
    mean, std = np.float32([0.485, 0.456, 0.406]), np.float32([0.229, 0.224, 0.225])
    eyes = face["face_top"] + 0.45 * (face["chin"] - face["face_top"])
    rows = np.arange(h, dtype=np.float32)[:, None] / h
    votes = np.zeros((h, w), np.float32)
    for frame, matte in samples:
        x = cv2.cvtColor(cv2.resize(frame, (dw, dh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
        x = ((x - mean) / std).transpose(2, 0, 1)[None]
        d = s.run(None, _input(s, x))[0].astype(np.float32)
        d = cv2.resize(d.reshape(d.shape[-2:]), (w, h), interpolation=cv2.INTER_LINEAR)
        lo, hi = np.percentile(d, 5), np.percentile(d, 95)
        d = (d - lo) / max(hi - lo, 1e-6)  # this model gives larger values for nearer things
        person = matte > 127
        chest = person & (rows > face["chin"]) & (rows < face["chin"] + 0.25)
        ref = np.median(d[chest]) if chest.sum() > 50 else (np.median(d[person]) if person.any() else None)
        if ref is None:
            continue
        votes += ((d > ref + 0.05) & ~person & (rows > eyes)).astype(np.float32)
    front = (votes >= 0.6 * len(samples)).astype(np.uint8)
    front = cv2.morphologyEx(front, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    front = cv2.morphologyEx(front, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(front)
    keep = np.zeros_like(front)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] > 0.0015 * w * h:
            keep[lab == i] = 1
    if not keep.any():
        return None
    return cv2.GaussianBlur(keep.astype(np.float32) * 255, (0, 0), 1.2).astype(np.uint8)


def prep(raw, work):
    os.makedirs(os.path.join(work, "matte"), exist_ok=True)
    cap = cv2.VideoCapture(raw)
    if not cap.isOpened():
        raise SystemExit(f"Can't open {raw}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    ok, first = cap.read()
    if not ok:
        raise SystemExit(f"{raw} has no frames")
    h, w = first.shape[:2]
    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)

    matter, faces = Matter(w, h), Faces(w, h)
    every = max(1, int(round(fps / 2)))
    sample_at = set(np.linspace(0, max(0, n - 1), DEPTH_SAMPLES).astype(int).tolist())
    samples, buf, i = [], [], 0
    chunk_file = lambda k: os.path.join(work, "matte", f"{k:05d}.npz")

    while True:
        k = i // CHUNK
        # A chunk finished by an earlier run: skip its frames quickly (still read faces and depth samples).
        if os.path.exists(chunk_file(k)) and i % CHUNK == 0:
            done = np.load(chunk_file(k))["m"]
            for j in range(len(done)):
                ok, f = cap.read()
                if not ok:
                    break
                if i % every == 0:
                    faces(f)
                if i in sample_at:
                    samples.append((cv2.resize(f, (matter.ow, matter.oh), interpolation=cv2.INTER_AREA), done[j]))
                i += 1
            matter.prev = done[-1].astype(np.float32) / 255 if len(done) else None
            if not ok:
                break
            continue
        ok, f = cap.read()
        if not ok:
            break
        m, small = matter(f)
        buf.append(m)
        if i % every == 0:
            faces(f)
        if i in sample_at:
            samples.append((small, m))
        i += 1
        if len(buf) == CHUNK:
            np.savez_compressed(chunk_file(k) + ".tmp.npz", m=np.array(buf))
            os.replace(chunk_file(k) + ".tmp.npz", chunk_file(k))  # whole files only: safe to stop and resume
            buf = []
            _log(f"prep: {i}/{n} frames")
    if buf:
        k = (i - 1) // CHUNK
        np.savez_compressed(chunk_file(k) + ".tmp.npz", m=np.array(buf))
        os.replace(chunk_file(k) + ".tmp.npz", chunk_file(k))

    b = np.median(np.array(faces.found), 0).tolist() if faces.found else [0.5, 0.25, 0.5]
    face = dict(face_cx=b[0], face_top=b[1], chin=b[2])
    front = front_objects(samples, face)
    if front is not None:
        cv2.imwrite(os.path.join(work, "front.png"), front)
    elif os.path.exists(os.path.join(work, "front.png")):
        os.remove(os.path.join(work, "front.png"))

    info = dict(
        frames=i, fps=fps, width=w, height=h, **face, faces_found=len(faces.found),
        skin_crcb=np.median(np.array(faces.skin), 0).tolist() if faces.skin else None,
        front_found=front is not None, matte_size=[matter.ow, matter.oh], chunk=CHUNK,
    )
    with open(os.path.join(work, "info.json"), "w") as fh:
        json.dump(info, fh)
    if not faces.found:
        _log("WARNING: no face found; framing uses the middle of the picture")
    return info
