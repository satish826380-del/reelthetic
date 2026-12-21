"""Small drawing toolkit shared by the styles: a float layer with glow, shadow and blur, plus cairo helpers.

Frames are 1080x1920 BGR. A Canvas is a transparent layer drawn on top of a frame with `comp`.
"""
import math

import cairocffi as C
import cv2
import numpy as np

W, H = 1080, 1920

# When a list, every text drawn with a `label` adds (label, x0, y0, x1, y1) to it: `check` uses this to make sure
# text stays inside the safe area. The renderer turns it on for a few frames a second.
RECORD = None


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def expo(x):
    x = clamp(x)
    return 1 if x >= 1 else 1 - 2 ** (-9 * x)


def smooth(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def smoothstep(x, a, b):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


class Canvas:
    """A layer: colour (premultiplied), alpha, and a quarter-size additive glow buffer."""

    def __init__(s):
        s.rgb = np.zeros((H, W, 3), np.float32)
        s.a = np.zeros((H, W), np.float32)
        s.add = np.zeros((H // 4, W // 4, 3), np.float32)

    def put(s, al, col, cx, y, op=1.0, label=None):
        """Draws alpha `al` (h x w, 0..1) in colour `col` (BGR tuple or h x w x 3), centred on x=cx, top at y."""
        h, w = al.shape
        x = int(round(cx - w / 2))
        y = int(round(y))
        if label and RECORD is not None and op > 0.3:
            ys, xs = np.where(al > 0.1)
            if len(xs):
                RECORD.append((label, x + int(xs.min()), y + int(ys.min()), x + int(xs.max()), y + int(ys.max())))
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
        if x1 <= x0 or y1 <= y0:
            return
        A = al[y0 - y:y1 - y, x0 - x:x1 - x] * op
        c = col[y0 - y:y1 - y, x0 - x:x1 - x] if isinstance(col, np.ndarray) else np.float32(col)
        s.rgb[y0:y1, x0:x1] = s.rgb[y0:y1, x0:x1] * (1 - A[..., None]) + c * A[..., None]
        s.a[y0:y1, x0:x1] = s.a[y0:y1, x0:x1] * (1 - A) + A

    def glow(s, al, col, cx, y, sig, k):
        """A soft light of colour `col` around alpha `al`, added (screen) on top of everything."""
        h, w = al.shape
        q = cv2.resize(al, (max(w // 4, 1), max(h // 4, 1)), interpolation=cv2.INTER_AREA)
        p = int(sig / 4 * 3) + 2
        q = cv2.copyMakeBorder(q, p, p, p, p, cv2.BORDER_CONSTANT)
        q = cv2.GaussianBlur(q, (0, 0), sig / 4)
        h, w = q.shape
        x = int(round(cx / 4 - w / 2))
        y = int(round(y / 4 - p))
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W // 4), min(y + h, H // 4)
        if x1 <= x0 or y1 <= y0:
            return
        s.add[y0:y1, x0:x1] += q[y0 - y:y1 - y, x0 - x:x1 - x, None] * np.float32(col) * k

    def shadow(s, al, cx, y, sig, op, dy=6):
        p = int(sig * 3)
        q = cv2.copyMakeBorder(al, p, p, p, p, cv2.BORDER_CONSTANT)
        q = cv2.GaussianBlur(q, (0, 0), sig)
        s.put(q, (0, 0, 0), cx, y - p + dy, op)

    def comp(s, f):
        """This layer over frame `f` (uint8 or float), glow screened on first."""
        o = f.astype(np.float32)
        if s.add.any():
            g = cv2.resize(s.add, (W, H), interpolation=cv2.INTER_LINEAR)
            o = 255 - (255 - o) * (255 - np.minimum(g, 255)) / 255
        o = o * (1 - s.a[..., None]) + s.rgb
        return np.clip(o, 0, 255).astype(np.uint8)


def vblur(al, n):
    """Vertical motion blur of n pixels. Returns the blurred alpha and how far it grew at the top."""
    n = int(n)
    if n < 3:
        return al, 0
    p = n // 2 + 1
    q = cv2.copyMakeBorder(al, p, p, 0, 0, cv2.BORDER_CONSTANT)
    return cv2.blur(q, (1, n)), p


def surf(w, h):
    s = C.ImageSurface(C.FORMAT_ARGB32, w, h)
    return s, C.Context(s)


def arr(s):
    """A cairo surface as a float BGRA array (premultiplied)."""
    return np.frombuffer(s.get_data(), np.uint8).reshape(s.get_height(), s.get_width(), 4).astype(np.float32)


def rrect(c, x, y, w, h, r):
    c.new_sub_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    c.arc(x + r, y + r, r, math.pi, 1.5 * math.pi)
    c.close_path()


def putargb(cv, a, cx, y, op=1.0):
    """Draws a premultiplied BGRA array on canvas `cv`."""
    al = a[..., 3] / 255
    col = a[..., :3] / np.maximum(al, 1e-3)[..., None]
    cv.put(al, np.minimum(col, 255), cx, y, op)
