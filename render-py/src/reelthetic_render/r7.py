"""Style r7: giant poster words behind the head, word-drop captions, orbiting icons, stickers, cards, pixel wipes,
flash cuts and a dark grade. Draws one frame at a time from an edit.json and the style preset.

Every style number (sizes, colours, timings) comes from the preset passed in at run time (`init`); this file only
holds the drawing code. The preset is never stored in this package.

Layers of one frame, back to front:
    1. the raw frame, graded dark and blurred: the background
    2. "behind" items: poster words, the icon ring, number tiles
    3. the speaker (from prep's matte) and anything in front of them (a microphone)
    4. "front" items: captions, stickers, cards, strips, chat bubbles
"""
import json
import math
import os
import re
from functools import lru_cache
from glob import glob

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from . import base as E
from .base import C, Canvas, W, H, arr, clamp, putargb, rrect, smooth, surf

FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")
FT = lambda n: os.path.join(FONTS, n)
FPS = 25          # animation clock: frame counts were tuned at 25 fps; any output fps works
U = W / 514.0     # layout unit: sizes were tuned on a 514 px wide frame
WH = (255, 255, 255)
RNG = np.random.RandomState(4)
NOISE = cv2.resize(RNG.rand(H // 6, W // 6).astype(np.float32), (W, H), interpolation=cv2.INTER_NEAREST)
NB = cv2.resize(RNG.rand(H // 24, W // 24).astype(np.float32), (W, H), interpolation=cv2.INTER_NEAREST)
bgr = lambda h: (int(h[5:7], 16), int(h[3:5], 16), int(h[1:3], 16))
DEVA = re.compile("[\u0900-\u097F]")  # Hindi (Devanagari) letters switch to the Hindi fonts

# Colour emoji: the package's copy if the build added one, else the system's.
EMO = next((p for p in [FT("NotoColorEmoji.ttf")] + glob("/usr/share/fonts/**/NotoColorEmoji.ttf", recursive=True) if os.path.exists(p)), None)

# Set by init() from the preset.
P = G = COL = None
PW = 0


def init(preset):
    """Loads the style preset (a dict). Must run before drawing."""
    global P, G, PW, COL
    P = preset
    G = {k: bgr(v) for k, v in P["glow_colours"].items()}
    PW = P["poster"]["width_px"]
    COL = {k: ((bgr(v[0]), bgr(v[1])) if k != "white" else WH, bgr(v[2])) for k, v in P["captions"]["colours"].items()}


# ---- text -------------------------------------------------------------------------------------------------------

AXV = dict(ext=[560, 125], extb=[760, 118], lab=[640, 100], labr=[470, 100])   # variable-font weight, width
TR = {"big": -0.012, "ext": -0.045, "extb": -0.03, "ser": -0.01, "lab": -0.015, "labr": -0.01}  # letter spacing


@lru_cache(None)
def font(k, s, hi=False):
    """Font kind k at size s. big = Anton, ser = Instrument Serif Italic, the rest Archivo; Hindi: Teko / Mukta."""
    if hi:
        f = ImageFont.truetype(FT("Teko.ttf" if k in ("big", "ser") else "Mukta.ttf"), s)
        if k in ("big", "ser"):
            f.set_variation_by_axes([700])
        return f
    f = ImageFont.truetype(FT({"big": "Anton.ttf", "ser": "ISI.ttf"}.get(k, "Archivo.ttf")), s)
    if k in AXV:
        f.set_variation_by_axes(AXV[k])
    return f


@lru_cache(None)
def raw(txt, k, s):
    """Alpha of `txt`, the row where capitals start, and the baseline row."""
    hi = bool(DEVA.search(txt))
    f = font(k, s, hi)
    if hi:  # Hindi: shape the whole word; its headline sits where capitals would start
        w = f.getlength(txt)
        im = Image.new("L", (int(w + s), int(s * 2.4)), 0)
        ImageDraw.Draw(im).text((s * 0.3, s * 1.7), txt, font=f, fill=255, anchor="ls")
        a = np.asarray(im)
        top = int(s * 1.7 + f.getbbox("\u0915", anchor="ls")[1])
        b = int(s * 1.7)
    else:
        tr = TR[k] * s
        w = sum(f.getlength(c) + tr for c in txt)
        im = Image.new("L", (int(w + s), int(s * 2)), 0)
        d = ImageDraw.Draw(im)
        x = s * 0.3
        for c in txt:
            d.text((x, s * 1.4), c, font=f, fill=255, anchor="ls")
            x += f.getlength(c) + tr
        a = np.asarray(im)
        top = int(s * 1.4 + f.getbbox("H", anchor="ls")[1])
        b = int(s * 1.4)
    xs = np.where(a.any(0))[0]
    if not len(xs):  # a space or an empty word
        return a[:, :1], top, b
    return a[:, xs[0]:xs[-1] + 1], top, b


@lru_cache(None)
def cap(txt, k, h):
    """Text with capital height h (alpha 0..1), and the row where the capitals start."""
    a, t, b = raw(txt, k, 200)
    s = h / (b - t)
    m = 0.62 if DEVA.search(txt) else 0.35
    y0 = max(0, int(t - h * m / s))
    y1 = min(a.shape[0], int(b + h * m / s))
    z = cv2.resize(a[y0:y1], None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return z.astype(np.float32) / 255, (t - y0) * s


@lru_cache(None)
def fit(txt, w, h, k="big"):
    """Text stretched to exactly w x h (the poster look)."""
    a, t, b = raw(txt, k, 300)
    if DEVA.search(txt):
        ys = np.where(a.any(1))[0]
        t, b = ys[0], ys[-1] + 1
    return cv2.resize(a[t:b], (int(w), int(h)), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def back(x, s=1.5):
    """Ease with a small overshoot."""
    x = clamp(x) - 1
    return 1 + (s + 1) * x ** 3 + s * x * x


def hblur(a, n):
    n = int(n)
    if n < 3:
        return a
    p = n // 2 + 1
    return cv2.blur(cv2.copyMakeBorder(a, 0, 0, p, p, cv2.BORDER_CONSTANT), (n, 1))


# ---- poster words (behind the head) -----------------------------------------------------------------------------

def poster(cv, t, it, y0):
    for th in it.get("thin", []):
        if th["words"][0][0] - 0.02 <= t < th.get("end", 99):
            words_row(cv, t, th["words"], y0 - P["poster"]["thin_line"]["above_poster_px"], P["poster"]["thin_line"]["cap_px"], "ext", WH, maxw=PW * 0.98, label="poster")
    y = y0
    for L in it["lines"]:
        tl, tx, h, mode, col = L["t"], L["text"], L["h"], L.get("in", "slide"), L.get("glow", "cyan")
        u = (t - tl) * FPS
        if u >= -0.01:
            c = np.float32(G[col])
            if mode == "serif" and u < 2.5:  # 2 frames of glowing italic, then it snaps to the block letters
                a = fit(tx, PW * 1.35, h * 0.8, "ser")
                cv.glow(a, c * 0.9, W / 2 - 30 * u, y + h * 0.1, 30, 1.2)
                cv.glow(a, c, W / 2 - 30 * u, y + h * 0.1, 90, 1.1)
                cv.put(a, tuple(c), W / 2 - 30 * u, y + h * 0.1, label="poster")
            elif mode == "wipe":  # revealed top to bottom in orange, cooling to white
                a = fit(tx, PW, h)
                k = smooth(u / 7)
                hh = a.shape[0]
                yy = np.arange(hh, dtype=np.float32)[:, None] / hh
                vis = np.clip((k * 1.35 - yy) / 0.3, 0, 1)
                w = smooth((u - 5) / 9)
                ww = np.clip((w * 1.6 - yy) / 0.5, 0, 1)[..., None]
                colr = np.float32(WH) * ww + np.float32((255, 125, 30)) * (1 - ww)
                cv.glow(a * vis, (255, 110, 20), W / 2, y, 30, 0.8 * (1 - w))
                cv.put(a * vis, np.broadcast_to(colr, a.shape + (3,)), W / 2, y, label="poster")
            else:  # slide in from the side with motion blur and a coloured glow that fades
                v = u - (2.5 if mode == "serif" else 0)
                k = 1 - math.exp(-(v + 1) / 5.0)
                a = fit(tx, PW, h)
                dr = (1 - k) * 95 * (1 if mode != "left" else -1)
                fl = max(0, 1 - v / 5.0)
                cl = np.float32(WH) * (1 - 0.55 * fl) + c * 0.55 * fl
                b = hblur(a, 60 * max(0, 1 - v / 3))
                cv.shadow(b, W / 2 + dr, y, 16, 0.35)
                cv.glow(b, c, W / 2 + dr, y, 26, 1.1 * fl)
                cv.glow(b, c, W / 2 + dr, y, 90, 1.3 * fl)
                cv.put(b, tuple(cl), W / 2 + dr, y, label="poster")
        y += h + P["poster"]["line_gap_px"]


# ---- captions (word by word) ------------------------------------------------------------------------------------

def words_row(cv, t, ws, y, h, k="big", col=WH, maxw=None, dy=1, glow=0.0, cx=W / 2, g=None, label="caption"):
    """ws = [(time, word)]: each word falls in from above on its time, dips under the line and settles."""
    maxw = maxw or 400 * U
    A = [cap(w, k, h) for _, w in ws]
    sp = h * (0.26 if k == "big" else 0.34)
    tot = sum(a.shape[1] for a, _ in A) + sp * (len(A) - 1)
    if tot > maxw:  # too wide: shrink the whole line, keep its middle where it was
        return words_row(cv, t, ws, y + h * (1 - maxw / tot) * 0.5, int(h * maxw / tot * 0.995), k, col, 10 ** 6, dy, glow, cx, g, label)
    x = cx - tot / 2
    for (tw, w), (a, p) in zip(ws, A):
        u = (t - tw) * FPS
        wd = a.shape[1]
        if u >= -0.01:
            v = u + 1
            if v < 2.5:
                off = -h * 0.55 * (1 - v / 2.5)
                op = 0.35 + 0.65 * v / 2.5
                bl = h * 0.35 * (1 - v / 2.5)
            else:
                z = v - 2.5
                off = h * 0.30 * math.exp(-z / 3.2) * math.cos(z * 0.42) * (1 - math.exp(-z / 0.9))
                op = 1
                bl = 0
            b, q = E.vblur(a, bl)
            if isinstance(col, tuple) and isinstance(col[0], tuple):  # two-colour gradient that drifts
                n = b.shape[1]
                X = (x - cx + tot / 2 + np.arange(n)) / tot
                s = 0.5 + 0.5 * np.sin(X * 5.2 - t * 2.4)
                c = (np.float32(col[0]) * (1 - s[:, None]) + np.float32(col[1]) * s[:, None])[None]
                c = np.broadcast_to(c, b.shape + (3,))
            else:
                c = col
            yy = y - p - q + off
            cv.shadow(b, x + wd / 2, yy, 9, 0.55 * op)
            gc = g or WH
            cv.glow(b, gc, x + wd / 2, yy, 16, (0.30 + glow * 0.5 + 0.7 * max(0, 1 - u / 5)) * op)
            if glow:
                cv.glow(b, gc, x + wd / 2, yy, 60, glow * op)
            cv.put(b, c, x + wd / 2, yy, op, label=label)
        x += wd + sp


# ---- pictures: emoji, the user's images, the drawn cooler -------------------------------------------------------

def cooler(c, x, y, s, lw=0, body=(0.16, 0.62, 0.95), body2=(0.07, 0.40, 0.78), lid=(0.95, 0.97, 1), open_=0.0):
    """A drawn cool box (the icon `cooler`)."""
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    c.set_line_cap(C.LINE_CAP_ROUND)
    c.set_source_rgb(*[v * 0.55 for v in body2])
    c.set_line_width(9)
    c.move_to(-66, -30); c.line_to(-84, -30); c.line_to(-84, 10); c.stroke()
    c.move_to(66, -30); c.line_to(84, -30); c.line_to(84, 10); c.stroke()
    g = C.LinearGradient(0, -42, 0, 64)
    g.add_color_stop_rgb(0, *body)
    g.add_color_stop_rgb(1, *body2)
    rrect(c, -70, -42, 140, 106, 14); c.set_source(g); c.fill()
    c.set_source_rgba(1, 1, 1, 0.16); rrect(c, -58, -28, 116, 10, 5); c.fill()
    c.set_source_rgba(0, 0, 0, 0.15); rrect(c, -58, 44, 116, 8, 4); c.fill()
    c.set_source_rgba(1, 1, 1, 0.92); rrect(c, -24, -4, 48, 26, 6); c.fill()
    c.set_source_rgb(*body2); c.set_line_width(5); c.move_to(-12, 9); c.line_to(12, 9); c.stroke()
    g = C.LinearGradient(0, -76, 0, -42)
    g.add_color_stop_rgb(0, *lid)
    g.add_color_stop_rgb(1, *[v * 0.82 for v in lid])
    rrect(c, -76, -74, 152, 34, 11); c.set_source(g); c.fill()
    c.set_source_rgb(0.18, 0.2, 0.24)
    rrect(c, -44, -50, 14, 22, 4); c.fill()
    rrect(c, 30, -50, 14, 22, 4); c.fill()
    c.restore()


def premul(im, size, rot):
    """A PIL RGBA image scaled to `size`, rotated, as a premultiplied BGRA float array."""
    k = size / max(im.size)
    im = im.resize((max(1, int(im.size[0] * k)), max(1, int(im.size[1] * k))), Image.LANCZOS).rotate(rot, expand=True, resample=Image.BICUBIC)
    a = np.asarray(im).astype(np.float32)
    o = a.copy()
    al = a[..., 3:] / 255
    o[..., :3] = a[..., 2::-1] * al
    return o


@lru_cache(None)
def emoji(ch, size, rot):
    im = Image.new("RGBA", (170, 170), (0, 0, 0, 0))
    if EMO:
        ImageDraw.Draw(im).text((85, 85), ch, font=ImageFont.truetype(EMO, 109), embedded_color=True, anchor="mm")
    else:  # no colour emoji font: a plain white dot instead of failing
        ImageDraw.Draw(im).ellipse((35, 35, 135, 135), fill=(255, 255, 255, 255))
    return premul(im, size, rot)


@lru_cache(None)
def picture(name, size, rot=0):
    """'cooler' (drawn), an image file of the user's, or an emoji."""
    if name == "cooler":
        s, c = surf(200, 200)
        cooler(c, 100, 106, 1.05)
        a = arr(s)[..., [2, 1, 0, 3]].copy()
        al = np.maximum(a[..., 3:], 1) / 255
        a[..., :3] = np.minimum(a[..., :3] / al, 255)
        return premul(Image.fromarray(a.astype(np.uint8), "RGBA"), size, rot)
    if os.path.exists(name):
        return premul(Image.open(name).convert("RGBA"), size, rot)
    return emoji(name, size, rot)


def over(a, b, x, y):
    """Premultiplied b centred at x, y on a."""
    h, w = b.shape[:2]
    y0, x0 = int(y - h / 2), int(x - w / 2)
    r = a[y0:y0 + h, x0:x0 + w]
    b = b[:r.shape[0], :r.shape[1]]
    r[:] = b + r * (1 - b[..., 3:] / 255)


# ---- ring of icons orbiting the head ----------------------------------------------------------------------------

@lru_cache(None)
def disc(icon, red):
    """One round icon of the ring; `red` = the crossed-out 'bad' version."""
    n = 196
    s, c = surf(n, n)
    c.translate(n / 2, n / 2)
    c.arc(0, 0, 92, 0, 7)
    c.set_source_rgb(*((1, 1, 1) if not red else (0.93, 0.16, 0.28)))
    c.fill()
    if red:
        c.arc(0, 0, 82, 0, 7); c.set_source_rgb(1, 1, 1); c.fill()
    if icon == "cooler":
        kw = dict(body=(0.80, 0.80, 0.78), body2=(0.68, 0.68, 0.66), lid=(0.72, 0.72, 0.70)) if not red else dict(body=(0.95, 0.25, 0.36), body2=(0.82, 0.10, 0.22), lid=(0.98, 0.45, 0.52))
        cooler(c, 0, 6, 0.72, **kw)
        a = arr(s).copy()
    else:
        a = arr(s).copy()
        q = picture(icon, 118).copy()
        if red:
            L = q[..., :3].mean(2)
            q[..., 0], q[..., 1], q[..., 2] = L * 0.55, L * 0.35, np.minimum(L * 1.25 + 40 * q[..., 3] / 255, q[..., 3])
        over(a, q, n / 2, n / 2)
    if red:
        s, c = surf(n, n)
        c.translate(n / 2, n / 2)
        c.set_line_cap(C.LINE_CAP_ROUND)
        c.set_source_rgb(0.93, 0.16, 0.28); c.set_line_width(15); c.move_to(-50, -50); c.line_to(50, 50); c.stroke()
        c.set_source_rgb(1, 1, 1); c.set_line_width(4); c.move_to(-57, -43); c.line_to(43, 57); c.stroke()
        over(a, arr(s), n / 2, n / 2)
    return cv2.resize(a, (int(74 * U),) * 2, interpolation=cv2.INTER_AREA)


def ring(cv, t, it, cy, t0):
    rt = it.get("bad_at", 99)
    red = t >= rt - 0.02
    a = disc(it.get("icon", "👤"), red)
    al = a[..., 3] / 255
    n = it.get("count", 7)
    k = back(clamp((t - t0 + 0.12) / 0.45), 1.2)
    hl = max(0, 1 - abs(t - rt) * 6)
    for i in range(n):
        th = -math.pi / 2 + i * 2 * math.pi / n + (t - t0) * 0.75 + 0.25
        x = W / 2 + 163 * U * math.cos(th) * k
        y = cy + 172 * U * math.sin(th) * k
        n0 = a.shape[0]
        cv.shadow(al, x, y - n0 / 2, 14, 0.4)
        cv.glow(al, (60, 40, 255) if red else WH, x, y - n0 / 2, 26, 0.35 + 1.1 * hl)
        putargb(cv, a, x, y - n0 / 2)


# ---- stickers, cards, strips, bubbles, tiles --------------------------------------------------------------------

def sticker(cv, t, it):
    u = (t - it["t"]) * FPS
    if u < -0.01:
        return
    k = back((u + 1) / 8, 2.0)
    sz = it.get("size", 170)
    s = max(20, int(sz * (0.5 + 0.5 * k) / 6) * 6)
    a = picture(it.get("image") or it["emoji"], s, it.get("rot", 0) + int(4 * math.sin(t * 2.2)))
    al = a[..., 3] / 255
    x = it["x"]
    yy = it["y"] + 6 * math.sin(t * 2.6 + x) - a.shape[0] / 2
    o = clamp((u + 1) / 3)
    cv.shadow(al, x, yy, 16, 0.55 * o, 12)
    putargb(cv, a, x, yy, o)


def lab(c_, txt, k, h, x, y, col, op=1.0, center=False, sh=0):
    """A label of capital height h at x (left edge, or centre), baseline-ish y. Returns its width."""
    a, p = cap(txt, k, h)
    cx = x if center else x + a.shape[1] / 2
    if sh:
        c_.shadow(a, cx, y - p, sh, 0.5 * op)
    c_.put(a, col, cx, y - p, op, label="label")
    return a.shape[1]


def card(cv, t, it, y):
    """White card with icon, title, subtitle and up to 3 ticked lines, revealed by a dotted wipe."""
    t0 = it["t"]
    ticks = it.get("items", [])
    w, h = 470, it.get("h", 214 + 72 * max(1, len(ticks)))
    u = (t - t0) * FPS
    if u < -0.01:
        return
    L = Canvas()
    s, c = surf(w, h)
    rrect(c, 0, 0, w, h, 34); c.set_source_rgb(0.83, 0.85, 0.86); c.fill()
    rrect(c, 12, 12, w - 24, h - 24, 26)
    g = C.LinearGradient(0, 0, 0, h)
    g.add_color_stop_rgb(0, 1, 1, 1)
    g.add_color_stop_rgb(1, 0.95, 0.97, 0.98)
    c.set_source(g); c.fill()
    c.set_source_rgb(0.87, 0.88, 0.9); c.set_line_width(2.5); c.move_to(38, 162); c.line_to(w - 38, 162); c.stroke()
    on = [smooth((t - q) / 0.14) for q, _ in ticks]
    for i, o in enumerate(on):
        yy = 186 + i * 72
        pop = 1 + 0.25 * math.sin(math.pi * clamp((t - ticks[i][0]) / 0.2))
        c.save(); c.translate(62, yy + 22); c.scale(pop, pop); rrect(c, -21, -21, 42, 42, 10)
        c.set_source_rgb(0.87 - 0.70 * o, 0.88 - 0.05 * o, 0.9 - 0.55 * o); c.fill()
        if o > 0.3:
            c.set_source_rgb(1, 1, 1); c.set_line_width(6)
            c.set_line_cap(C.LINE_CAP_ROUND); c.set_line_join(C.LINE_JOIN_ROUND)
            c.move_to(-9, 1); c.line_to(-2, 8); c.line_to(11, -8); c.stroke()
        c.restore()
    putargb(L, arr(s), W / 2, y)
    x0 = W / 2 - w / 2
    ic = picture(it.get("icon", "✅"), 96)
    putargb(L, ic, x0 + 86, y + 92 - ic.shape[0] / 2)
    lab(L, it["title"], "lab", 27, x0 + 152, y + 62, (40, 34, 30))
    if it.get("subtitle"):
        lab(L, it["subtitle"], "labr", 17, x0 + 152, y + 108, (140, 132, 128))
    for i, (q, tx) in enumerate(ticks):
        lab(L, tx, "lab", 25, x0 + 106, y + 186 + i * 72 + 10, (40, 34, 30) if on[i] > 0.5 else (176, 170, 166))
    # reveal: a dotted, glowing band sweeps down
    e = y - 30 + (h + 130) * smooth(u / 17)
    yy = np.arange(H, dtype=np.float32)[:, None]
    vis = np.clip((e - yy) / 1.0, 0, 1)
    band = np.clip(1 - (e - yy) / 110, 0, 1) * (yy < e)
    al = L.a * vis
    if u < 19:
        dots = (NOISE < (1 - band * 0.75)).astype(np.float32)
        al = np.where(band > 0, al * np.where(band > 0.45, dots, 1), al)
    basec = L.rgb / np.maximum(L.a, 1e-3)[..., None]
    tint = np.clip(band * 1.3, 0, 1)[..., None] * (u < 19)
    col = basec * (1 - tint) + np.float32((225, 235, 40)) * tint
    Y0, Y1 = int(y - 8), int(y + h + 8)
    X0, X1 = int(W / 2 - w / 2 - 8), int(W / 2 + w / 2 + 8)
    m = al[Y0:Y1, X0:X1]
    cv.glow(m, (215, 230, 60) if u < 22 else WH, W / 2, Y0, 50, 0.9 if u < 19 else 0.34)
    cv.shadow(m, W / 2, Y0, 24, 0.5, 14)
    cv.put(m, col[Y0:Y1, X0:X1], W / 2, Y0)


def strip(cv, t, it, y):
    """Green result strip: a label and a big value."""
    t0 = it["t"]
    u = (t - t0) * FPS
    if u < -0.01:
        return
    k = 1 - math.exp(-(u + 1) / 3.0)
    w, h = 640, 188
    X = np.linspace(0, 1, w, dtype=np.float32)[None]
    al = (np.clip(X * 0.35 + 0.80, 0, 1) * np.clip((1 - X) / 0.10, 0, 1) * np.clip(X / 0.04, 0, 1)) * np.ones((h, 1), np.float32) * k
    g = np.float32((24, 30, 12)) * (1 - X[..., None]) + np.float32((40, 150, 20)) * X[..., None]
    g = np.broadcast_to(g, (h, w, 3))
    yy = y + 40 * (1 - k)
    cv.glow(al, (60, 220, 60), W / 2 + 80, yy, 60, 0.45 * k)
    cv.put(al * 0.93, g, W / 2, yy)
    x = W / 2 - w / 2 + 56
    lab(cv, it["label"], "labr", 25, x, yy + 36, WH, k)
    p_ = back((t - t0 - 0.10) / 0.3, 2.2) if t > t0 + 0.1 else 0
    if p_ > 0.1:
        hh = int(62 * p_)
        a, p = cap(str(it["value"]), "extb", hh)
        cv.glow(a, (70, 255, 70), x + a.shape[1] / 2, yy + 125 - hh / 2 - p, 24, 1.1)
        cv.put(a, (120, 255, 120), x + a.shape[1] / 2, yy + 125 - hh / 2 - p, label="label")


def bubble(cv, t, it, y):
    """Chat bubble: left = grey with an avatar, right = purple with a glow."""
    t0, txt = it["t"], it["text"]
    side = it.get("side", "left")[0]
    avatar = side == "l"
    fill = (0.17, 0.17, 0.19, 0.97) if avatar else (0.55, 0.40, 0.98, 1)
    glow = None if avatar else (255, 90, 140)
    u = (t - t0) * FPS
    if u < -0.01:
        return
    k = back((u + 1) / 8, 1.3)
    o = clamp((u + 1) / 4)
    a, p = cap(txt, "labr", 32)
    w = a.shape[1] + 92
    h = 118
    s, c = surf(w, h)
    rrect(c, 0, 0, w, h, 36); c.set_source_rgba(*fill); c.fill()
    x = 212 + w / 2 if side == "l" else W - 96 - w / 2
    x += (-1 if side == "l" else 1) * 60 * (1 - k)
    yy = y + 30 * (1 - k)
    b = arr(s)
    al = b[..., 3] / 255
    cv.shadow(al, x, yy, 16, 0.5 * o)
    if glow:
        cv.glow(al, glow, x, yy, 40, 0.6 * o)
    putargb(cv, b, x, yy, o)
    cv.put(a, WH, x, yy + h / 2 - 15 - p, o, label="label")
    if avatar:
        s, c = surf(112, 112)
        c.arc(56, 56, 54, 0, 7); c.set_source_rgb(0.15, 0.75, 0.45); c.fill()
        c.arc(56, 56, 47, 0, 7); c.set_source_rgb(0.90, 0.92, 0.93); c.fill()
        c.arc(56, 56, 47, 0, 7); c.clip()
        c.set_source_rgb(0.45, 0.5, 0.55); c.arc(56, 44, 17, 0, 7); c.fill(); c.arc(56, 98, 34, 0, 7); c.fill()
        putargb(cv, arr(s), x - w / 2 - 74, yy + 3, o)


@lru_cache(None)
def tile_img(p):
    g = cv2.imread(p)
    h, w = g.shape[:2]
    r = 118 / 150
    cw = min(w, int(h * r))
    ch = min(h, int(w / r))
    return g[(h - ch) // 2:(h + ch) // 2, (w - cw) // 2:(w + cw) // 2].astype(np.float32)


def tiles(cv, t, it):
    """A grid of numbered tiles (or the user's pictures) popping in one after another."""
    t0 = it["t"]
    pics = it.get("images") or []
    N = len(pics) or min(it.get("count", 31), 36)
    cols = [((0.97, 0.96, 0.94), (0.1, 0.1, 0.12)), ((0.10, 0.12, 0.16), (1, 1, 1)), ((0.91, 0.26, 0.17), (1, 1, 1)),
            ((0.98, 0.88, 0.85), (0.7, 0.15, 0.2)), ((0.14, 0.55, 0.93), (1, 1, 1)), ((0.90, 0.93, 0.96), (0.1, 0.35, 0.7))]
    tw, th, gap = 118, 150, 10
    nx = 6
    X0 = W / 2 - (nx * tw + (nx - 1) * gap) / 2
    Y0 = 196
    for i in range(N):
        r, q = divmod(i, nx)
        u = (t - t0) * FPS - i * 0.55
        if u < 0:
            continue
        k = back((u + 1) / 6, 1.4)
        f, tx = cols[(i * 5 + r) % 6]
        s, c = surf(tw, th)
        c.translate(tw / 2, th / 2); c.scale(max(0.05, k), max(0.05, k))
        rrect(c, -tw / 2, -th / 2, tw, th, 12); c.set_source_rgb(*f); c.fill()
        a = arr(s).copy()
        if pics:
            m = cv2.resize(tile_img(pics[i]), (tw, th))
            a[..., :3] = m * (a[..., 3:] / 255)
        x = X0 + tw / 2 + q * (tw + gap)
        y = Y0 + r * (th + gap)
        cv.shadow(a[..., 3] / 255, x, y, 10, 0.4)
        putargb(cv, a, x, y, clamp((u + 1) / 3))
        if not pics:
            b, p = cap(str(i + 1), "big", 58)
            cv.put(b, (tx[2] * 255, tx[1] * 255, tx[0] * 255), x, y + th / 2 - 29 - p, clamp(u / 3))


# ---- cutaways (full screen) -------------------------------------------------------------------------------------

def tag(cv, tx, x, y, col, o):
    a, p = cap(tx, "extb", 30)
    w = a.shape[1] + 56
    s, c = surf(w, 74)
    rrect(c, 0, 0, w, 74, 37); c.set_source_rgb(col[2] / 255, col[1] / 255, col[0] / 255); c.fill()
    b = arr(s)
    cv.shadow(b[..., 3] / 255, x, y, 12, 0.25 * o)
    putargb(cv, b, x, y, o)
    cv.put(a, WH, x, y + 22 - p, o, label="label")


def two_sides(t, t0, it):
    """A box split in two labelled halves (e.g. ice | food), with emoji dropping in and highlighted text below."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    g = np.full((H, W, 3), 250, np.float32) - np.clip(((xx - 540) / 900) ** 2 + ((yy - 860) / 1300) ** 2, 0, 1)[..., None] * np.float32((10, 14, 18))
    g = g.astype(np.uint8)
    cv = Canvas()
    u = t - t0
    k = back(clamp((u + 0.04) / 0.35), 1.1)
    ow, oh = 820, 520
    s, c = surf(ow + 80, oh + 200)
    c.translate((ow + 80) / 2, (oh + 200) / 2)
    z = 0.9 + 0.1 * k
    c.scale(z, z)
    c.translate(-ow / 2, -oh / 2)
    rrect(c, 0, 0, ow, oh, 54)
    G_ = C.LinearGradient(0, 0, 0, oh)
    G_.add_color_stop_rgb(0, 0.16, 0.60, 0.95)
    G_.add_color_stop_rgb(1, 0.06, 0.36, 0.74)
    c.set_source(G_); c.fill()
    rrect(c, -34, -64, ow + 68, 78, 28); c.set_source_rgb(0.90, 0.93, 0.96); c.fill()
    rrect(c, -34, -12, ow + 68, 26, 10); c.set_source_rgb(0.78, 0.83, 0.88); c.fill()
    rrect(c, 38, 44, ow - 76, oh - 82, 30); c.set_source_rgb(0.93, 0.97, 1); c.fill()
    dv = smooth((t - it.get("divider_at", t0 + 0.6)) / 0.28)
    Lf, Rt = it["left"], it["right"]
    X = 300
    rrect(c, 38, 44, X - 38, oh - 82, 30); c.set_source_rgba(0.62, 0.86, 1, 0.55 * dv); c.fill()
    rrect(c, X + 14, 44, ow - 38 - X - 14, oh - 82, 30); c.set_source_rgba(1, 0.93, 0.80, 0.75 * dv); c.fill()
    if dv > 0:
        rrect(c, X - 9, 30 - 260 * (1 - dv), 26, oh - 56, 10); c.set_source_rgb(0.10, 0.30, 0.62); c.fill()
    c.set_source_rgb(0.80, 0.72, 0.58)
    rrect(c, X + 14, 262, ow - 38 - X - 14, 9, 4)
    if dv > 0.5:
        c.fill()
    else:
        c.new_path()
    R = np.random.RandomState(7)
    for i in range(15 if Lf.get("fill") == "ice" else 0):
        v = t - Lf["t"] - i * 0.035
        if v < 0:
            continue
        q = min(1, v / 0.22)
        r, cn = divmod(i, 3)
        ix = 72 + cn * 66 + R.randint(-5, 5)
        iy = oh - 104 - r * 62 + R.randint(-4, 4)
        iy = iy - 330 * (1 - q * q)
        c.save(); c.translate(ix + 29, iy + 29); c.rotate(R.uniform(-0.25, 0.25))
        rrect(c, -27, -27, 54, 54, 11); c.set_source_rgba(0.45, 0.80, 1, 0.88); c.fill_preserve()
        c.set_source_rgba(1, 1, 1, 0.95); c.set_line_width(4); c.stroke()
        c.move_to(-14, -12); c.line_to(-2, -12); c.set_line_width(5); c.stroke()
        c.restore()
    a = arr(s)
    cx, cy = W / 2, 820
    cv.shadow(a[..., 3] / 255, cx, cy - a.shape[0] / 2, 40, 0.28, 30)
    putargb(cv, a, cx, cy - a.shape[0] / 2, clamp((u + 0.04) / 0.12))
    L0 = cx - ow / 2 * z
    POS = [(410, 953, 190), (562, 962, 165), (705, 958, 170), (440, 747, 180), (590, 762, 130), (712, 752, 150)]
    POL = [(165, 953, 190), (165, 747, 180)]
    for E_, PS, t1 in ((Rt.get("emojis", []), POS, t0 + 0.25), (Lf.get("emojis", []), POL, t0 + 0.3)):
        for i, (ch, (x, y, sz)) in enumerate(zip(E_, PS)):
            v = t - t1 - i * 0.07
            if v > 0:
                q = back(clamp(v / 0.3), 1.6)
                e = picture(ch, int(sz * (0.6 + 0.4 * q)), [-8, 6, -5, 4, 9, -4][i])
                putargb(cv, e, L0 + x, y - e.shape[0] / 2, clamp(v / 0.08))
    for S_, x in ((Lf, 165), (Rt, 560)):
        v = t - S_["t"]
        if v > 0:
            o = clamp(v * 7)
            tag(cv, S_["label"], L0 + x, 395 + 20 * (1 - o), bgr(S_["color"]), o)
    hl = it.get("highlight", [])
    for ws, y in zip(it.get("text", []), [1330, 1424]):
        A = [cap(w, "lab", 46) for _, w in ws]
        sp = 22
        tot = sum(x.shape[1] for x, _ in A) + sp * (len(A) - 1)
        x = W / 2 - tot / 2
        for (tw, w), (al, p) in zip(ws, A):
            o = clamp((t - tw + 0.04) / 0.2)
            cv.put(al, (255, 130, 20) if w in hl else (32, 28, 26), x + al.shape[1] / 2, y - p, o, label="caption")
            x += al.shape[1] + sp
    return cv.comp(g)


_CLIP = {}


@lru_cache(None)
def still(p):
    return cv2.imread(p)


def photo(t, t0, it, dur):
    """The user's own picture or clip as a full-screen scene, slowly zooming in."""
    global _CLIP
    p = it["src"]
    if p.lower().endswith((".mp4", ".mov", ".webm", ".m4v")):
        if _CLIP.get("p") != p or _CLIP["t"] > t:
            _CLIP = dict(p=p, c=cv2.VideoCapture(p), i=-1, f=None, t=t)
        n = int((t - t0 + it.get("from", 0)) * (_CLIP["c"].get(cv2.CAP_PROP_FPS) or 25))
        while _CLIP["i"] < n:
            ok, f = _CLIP["c"].read()
            _CLIP["i"] += 1
            if ok:
                _CLIP["f"] = f
        _CLIP["t"] = t
        g = _CLIP["f"]
    else:
        g = still(p)
    if g is None:
        raise SystemExit(f"can't read the cutaway picture {p}")
    h, w = g.shape[:2]
    s = max(W / w, H / h) * (1.02 + 0.07 * (t - t0) / max(0.1, dur))
    M = np.float32([[s, 0, W / 2 - w * s / 2], [0, s, H / 2 - h * s / 2]])
    g = cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
    return cv2.convertScaleAbs(g, alpha=1 - it.get("darken", 0.12))


# ---- grade and transitions --------------------------------------------------------------------------------------

YY = np.arange(H, dtype=np.float32)[:, None] / H
XX = np.arange(W, dtype=np.float32)[None] / W
VIG = 1 - 0.45 * E.smoothstep(np.sqrt(((XX - 0.5) * 1.1) ** 2 + ((YY - 0.40) * 0.95) ** 2), 0.28, 0.85)
LUT = (np.linspace(0, 1, 256) ** 1.18 * 1.02).astype(np.float32)


def dissolve(a, b, p, col):
    """a -> b in square blocks sweeping left to right with a glowing edge (the pixel wipe)."""
    th = XX * 0.62 + NB * 0.38
    on = p * 1.16 - 0.08 > th
    ed = np.abs(p * 1.16 - 0.08 - th) < 0.045
    o = np.where(on[..., None], b, a).astype(np.float32)
    r = (ed & (NB > 0.35)).astype(np.float32)
    gl = cv2.resize(cv2.GaussianBlur(cv2.resize(r, (W // 8, H // 8), interpolation=cv2.INTER_AREA), (0, 0), 9), (W, H))[..., None]
    o = o + gl * np.float32(col) * 1.1
    o = o * (1 - r[..., None]) + np.float32(col) * r[..., None]
    return np.clip(o, 0, 255).astype(np.uint8)


# ---- the film ---------------------------------------------------------------------------------------------------

class Mattes:
    """prep's mattes, read one 250-frame file at a time, plus what sits in front of the speaker (front.png)."""

    def __init__(s, work, info):
        s.dir = os.path.join(work, "matte")
        s.chunk = info.get("chunk", 250)
        s.n = info["frames"]
        s.k, s.data = None, None
        fp = os.path.join(work, "front.png")
        s.front = cv2.imread(fp, cv2.IMREAD_GRAYSCALE) if os.path.exists(fp) else None

    def __getitem__(s, i):
        i = max(0, min(i, s.n - 1))
        k = i // s.chunk
        if k != s.k:
            s.data = np.load(os.path.join(s.dir, f"{k:05d}.npz"))["m"]
            s.k = k
        m = s.data[min(i - k * s.chunk, len(s.data) - 1)]
        if s.front is not None:
            m = np.maximum(m, s.front)  # a microphone in front stays in front of the poster words
        return m


class Film:
    def __init__(s, edit, work, preset):
        init(preset)
        s.e = json.load(open(edit, encoding="utf-8")) if isinstance(edit, str) else edit
        s.info = I = json.load(open(os.path.join(work, "info.json")))
        s.mt = Mattes(work, I)
        s.raw = s.e["raw"]
        c = cv2.VideoCapture(s.raw)
        s.sw, s.sh, s.fps, n = c.get(3), c.get(4), c.get(5) or 25, int(c.get(7))
        # Source frames in output order: `segments` cut pauses out; times in edit.json are then output times.
        seg = s.e.get("segments") or [[0, n / s.fps]]
        s.seg = seg
        s.fm = [i for a, b in seg for i in range(int(round(a * s.fps)), min(n, int(round(b * s.fps))))]
        end = s.e.get("end", len(s.fm) / s.fps)
        N = int(round(end * s.fps))
        s.fm = (s.fm + [s.fm[-1]] * N)[:N]
        s.dur = N / s.fps
        # Framing: fill 1080x1920, zoom in a little if the face is small, keep the face centred.
        k = max(W / s.sw, H / s.sh)
        fh = (I["chin"] - I["face_top"]) * s.sh * k / H
        s.base = min(1.4, max(1.0, P["camera"]["min_face_height_pct"] / max(0.01, fh)))
        s.k = k
        s.ox = min(0, max(W - s.sw * k, W / 2 - I["face_cx"] * s.sw * k))
        s.oy = min(0, (H - s.sh * k) / 2)
        a = P["camera"]["anchor"][1]
        s.chin = ((I["chin"] * s.sh * k + s.oy) / H - a) * s.base * 1.04 + a
        Y = s.e.get("caption_y")
        s.cy = Y or int(H * min(0.69, max(0.56, s.chin + P["captions"]["chin_offset_pct"])))
        s.py = s.e.get("poster_y") or int(H * P["poster"]["top_pct"])
        s.ry = max(int(H * (s.chin - 0.228)), int(172 * U + 37 * U + 50))
        s.Sc = s.e["scenes"]
        s.cut = [x["t"] for x in s.Sc] + [s.dur]
        s.c = c
        s.i = -1
        s.f = None
        s.light = s.e.get("light_clothes", s.chest() > 200)
        s.skin_ref = I.get("skin_crcb")
        s.skin_prev = None
        s.check()

    def chest(s):
        """Brightness of the clothes just under the neck: light or white tops need a stricter skin test."""
        I = s.info
        h = I["chin"] - I["face_top"]
        v = []
        for q in (0.1, 0.3, 0.5, 0.7, 0.9):
            c = cv2.VideoCapture(s.raw)
            c.set(1, int(q * I["frames"]))
            ok, f = c.read()
            if ok:
                g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
                H_, W_ = g.shape
                a = g[int((I["chin"] + 0.35 * h) * H_):int((I["chin"] + 1.2 * h) * H_), int((I["face_cx"] - 0.12) * W_):int((I["face_cx"] + 0.12) * W_)]
                if a.size:
                    v.append(np.percentile(a, 70))
        return float(np.median(v)) if v else 100

    def check(s):
        """Warnings about the edit.json, printed once."""
        for a, b in zip(s.cut, s.cut[1:]):
            if b <= a:
                print("WARNING scenes out of order at", a)
        for n, x in enumerate(s.Sc):
            for it in x.get("items", []):
                if it["type"] == "poster" and sum(L["h"] for L in it["lines"]) > 640:
                    print("WARNING poster too tall in scene", x["t"], "- it will cover the chest captions")
                if it["type"] == "words" and it["words"][-1][0] > s.cut[n + 1]:
                    print("WARNING words run past their scene at", it["words"][-1])

    def scene(s, t):
        return max(i for i in range(len(s.Sc)) if t >= s.cut[i] - 1e-3)

    def src(s, i):
        """Source frame i. Reads forward; jumps (seeks) when far ahead or going back."""
        if i < s.i or i - s.i > 2 * s.fps:
            s.c.set(cv2.CAP_PROP_POS_FRAMES, i)
            s.i = i - 1
        while s.i < i:
            ok, f = s.c.read()
            s.i += 1
            if ok:
                s.f = f
        return s.f

    def grade(s, g, light):
        """The dark moody grade. Returns (background, speaker), both float 0..255.

        Clothes under the chin are darkened (unless edit.json says darken_clothes: false). Skin is kept, found by
        its colour compared with the speaker's own face (from prep), so white or light clothes are never mistaken
        for skin and never get patches. The skin mask is smoothed over time so it doesn't flicker.
        """
        chin = s.chin
        u = g
        g = LUT[g]
        L = g.mean(2, keepdims=True)
        g = g * np.float32((0.97, 0.94, 0.95))
        if s.e.get("darken_clothes", True):
            small = cv2.resize(u, (W // 6, H // 6), interpolation=cv2.INTER_AREA)
            if s.skin_ref:
                ycc = cv2.cvtColor(cv2.GaussianBlur(small, (0, 0), 1.2), cv2.COLOR_BGR2YCrCb).astype(np.float32)
                d = np.hypot(ycc[..., 1] - s.skin_ref[0], ycc[..., 2] - s.skin_ref[1])
                near, far = (6, 13) if light else (8, 18)
                sk = 1 - E.smoothstep(d, near, far)
                sk *= 1 - E.smoothstep(ycc[..., 0], 238, 252)  # near-white is fabric, not skin
            else:  # no face found in prep: the older red-ratio test
                q4 = cv2.GaussianBlur(small.astype(np.float32) / 255, (0, 0), 1.6)
                ra = (q4[..., 2] - q4[..., 1]) / (q4.mean(2) + 0.06)
                sk = E.smoothstep(ra, *((0.10, 0.22) if light else (0.055, 0.125)))
            if s.skin_prev is not None and s.skin_prev.shape == sk.shape:
                sk = sk * 0.6 + s.skin_prev * 0.4
            s.skin_prev = sk
            skin = cv2.resize(sk.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)[..., None]
            shirt = (L * 0.34 + 0.004) * np.float32((1.10, 1.02, 0.94))
            q = E.smoothstep(YY, chin - 0.06, chin)[..., None]
            g = g * (1 - q) + (g * skin + shirt * (1 - skin)) * q
        fg = g * (1 - 0.45 * E.smoothstep(YY, chin + 0.10, 1.0))[..., None] * 1.02
        fg = fg + np.float32((0.10, 0.035, 0.0)) * (E.smoothstep(0.5 - XX, 0.02, 0.34) * (0.25 + L[..., 0]))[..., None]
        bg = (L * 0.23 + 0.012) * np.float32((1.06, 1.04, 0.92)) * VIG[..., None]
        return np.clip(bg * 255, 0, 255), np.clip(fg * 255, 0, 255)

    def layer(s, cv, t, n, front):
        """Draws scene n's items: behind the speaker (front=False) or in front (front=True)."""
        x = s.Sc[n]
        its = list(x.get("items", []))
        if n:
            its = [dict(i) for i in s.Sc[n - 1].get("items", []) if i.get("keep")] + its
        for it in its:
            k = it["type"]
            if t >= it.get("end", 99):
                continue
            if not front:
                if k == "ring":
                    ring(cv, t, it, s.ry, x["t"])
                elif k == "poster":
                    poster(cv, t, it, it.get("y", s.py + (0 if it.get("thin") else -38)))
                elif k == "tiles":
                    tiles(cv, t, it)
            elif k == "words":
                C_ = P["captions"]["cap_px"]
                h = it.get("size", C_["small"] if it.get("font") == "small" else C_["line1"])
                col, g = COL[it.get("color", "white")]
                gap = it.get("gap", int(C_["line1"] * 1.26 if it.get("font") != "small" else 176))
                y = it.get("y", s.cy + (gap if it.get("line") == 2 else (26 if h > 100 else 0)))
                W_ = [tuple(w) for w in it["words"]]
                if it.get("line") == 2 and "y" not in it and DEVA.search("".join(w[1] for w in W_)):
                    y += 34
                cu = it.get("count_up")
                if cu:  # a number counting up in the first word
                    q = smooth((t - W_[0][0]) / cu["dur"])
                    W_[0] = (W_[0][0], str(max(1, int(round(cu["to"] * q)))))
                words_row(cv, t, W_, y, h, "ext" if it.get("font") == "small" else "big", col,
                          glow=0.12 if it.get("color", "white") == "white" else 0.5, g=g)
            elif k == "sticker":
                sticker(cv, t, it)
            elif k == "card":
                card(cv, t, it, it.get("y", int(H * (s.chin + 0.012))))
            elif k == "strip":
                strip(cv, t, it, it.get("y", s.cy - 116))
            elif k == "bubble":
                bubble(cv, t, it, it.get("y", s.cy - 96 + (152 if it.get("side") == "right" else 0)))
            elif k not in ("ring", "poster", "tiles"):
                raise SystemExit("unknown item type " + k)

    def shot(s, i, t):
        """Output frame i at time t, without transitions."""
        n = s.scene(t)
        x = s.Sc[n]
        t0 = s.cut[n]
        cw = x.get("cutaway")
        if cw:
            o = two_sides(t, t0, cw) if cw["type"] == "two_sides" else photo(t, t0, cw, s.cut[n + 1] - t0)
            if x.get("items"):
                cv = Canvas()
                s.layer(cv, t, n, False)
                s.layer(cv, t, n, True)
                o = cv.comp(o)
            return o
        f = s.src(s.fm[i])
        # Camera: a slow push in or out per scene, plus a punch on "bad" moments.
        a, b = x.get("push", [1.03, 1.08] if n % 2 else [1.10, 1.03])
        e = 1 - math.exp(-(t - t0) / 0.18)
        z = a + (b - a) * (0.45 * e + 0.55 * (t - t0) / (s.cut[n + 1] - t0))
        bad = [it["bad_at"] for it in x.get("items", []) if it.get("bad_at")]
        z += sum(max(0, 1 - abs(t - q - 0.02) / 0.14) * P["camera"]["hit_punch"] for q in bad)
        z *= s.base
        k = s.k * z
        ax, ay = P["camera"]["anchor"]
        M = np.float32([[k, 0, s.ox * z + W * ax * (1 - z)], [0, k, s.oy * z + H * ay * (1 - z)]])
        g = cv2.warpAffine(f, M, (W, H), flags=cv2.INTER_CUBIC if k > 1 else cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
        if k > 1.15:  # upscaled (720p input, or a big zoom): sharpen a little
            g = cv2.addWeighted(g, 1.5, cv2.GaussianBlur(g, (0, 0), 2.0), -0.5, 0)
        # The speaker's matte, moved exactly like the frame.
        m0 = s.mt[s.fm[i]]
        Mm = M.copy()
        Mm[0, 0] *= f.shape[1] / m0.shape[1]
        Mm[1, 1] *= f.shape[0] / m0.shape[0]
        m = np.clip((cv2.warpAffine(np.asarray(m0), Mm, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32) / 255 - 0.12) / 0.80, 0, 1)
        bg, fg = s.grade(g, s.light)
        bg = cv2.resize(cv2.GaussianBlur(cv2.resize(bg, (W // 4, H // 4), interpolation=cv2.INTER_AREA), (0, 0), 3.2), (W, H))
        cv = Canvas()
        s.layer(cv, t, n, False)
        bg = cv.comp(bg.clip(0, 255)).astype(np.float32)
        ed = (m * (1 - m) * 4)[..., None]
        fg = fg * (1 - 0.45 * ed)  # darken the edge a touch so the cut-out sits in the dark scene
        o = np.clip(bg * (1 - m[..., None]) + fg * m[..., None], 0, 255).astype(np.uint8)
        cv = Canvas()
        s.layer(cv, t, n, True)
        o = cv.comp(o)
        for q in bad:  # red smear on the "bad" hit
            h = max(0, 1 - abs(t - q - 0.02) / 0.10)
            if h > 0:
                o = cv2.addWeighted(cv2.blur(o, (int(46 * h) + 1, 1)), 1 - 0.22 * h, np.full_like(o, (70, 50, 190)), 0.22 * h, 0)
        return o

    def frame(s, i):
        """Output frame i, with transitions (pixel wipe, flash) and the fade out."""
        t = i / s.fps
        T = P["transitions"]
        d = T["pixels"]["duration_s"]
        for x in s.Sc:
            c = x.get("cut", "cut")
            if c.startswith("pixels"):
                p = clamp((t - x["t"] + d / 2) / d)
                if 0 < p < 1:
                    a = s.shot(i, min(t, x["t"] - 0.002))
                    return dissolve(a, s.shot(i, max(t, x["t"] + 0.001)), p, bgr(T["pixels"]["colours"][c.split("_")[1]]))
        o = s.shot(i, t)
        x = s.Sc[s.scene(t)]
        u = (t - x["t"]) * FPS
        if x.get("cut") == "flash" and 0 <= u < 4:
            q = T["flash"]["peak_opacity"] * (1 - u / 4)
            o = cv2.addWeighted(o, 1 - q, np.full_like(o, 235), q, 0)
        fo = s.e.get("fade_out", 0)
        if fo and t > s.dur - fo - 0.04:
            o = cv2.convertScaleAbs(o, alpha=max(0, 1 - (t - (s.dur - fo - 0.04)) / (fo + 0.04)))
        return o

    def cues(s):
        """Every sound follows something on screen: (recipe, time, pan, length)."""
        q = []
        for n, x in enumerate(s.Sc):
            t0 = x["t"]
            c = x.get("cut", "cut")
            e = s.cut[n + 1]
            if c == "flash":
                q.append(("flash", t0 + 0.02, 0, None))
            elif c.startswith("pixels"):
                q.append(("pixels", t0, 0, None))
            elif n:
                q.append(("cut", t0 + 0.04, 0, None))
            for it in x.get("items", []):
                k = it["type"]
                a = it.get("t", t0)
                if k == "ring":
                    q.append(("ring_in", t0 + 0.10, 0, None))
                    q.append(("ring_turn", t0 + 0.1, 0, e - t0 - 0.15))
                    if it.get("bad_at"):
                        q.append(("bad_hit", it["bad_at"], 0, None))
                if k == "poster":
                    q += [("poster_" + L.get("in", "slide"), L["t"] + 0.04, 0, None) for L in it["lines"]]
                if k == "words":
                    r = "word" if it.get("color", "white") == "white" else "word_colour"
                    q += [(r, w[0] + 0.06, -0.25 + 0.5 * j / max(1, len(it["words"]) - 1), None) for j, w in enumerate(it["words"])]
                if k == "sticker":
                    q.append(("sticker", a + 0.06, (it["x"] - W / 2) / W * 0.9, None))
                if k == "card":
                    q.append(("card_in", a + 0.04, 0, None))
                    q += [("tick", w[0] + 0.04, 0, None) for w in it.get("items", [])]
                if k == "tiles":
                    b = 0.022 * (len(it.get("images") or []) or it.get("count", 31))
                    q += [("tiles", a + 0.04, 0, b), ("tiles_done", a + b + 0.08, 0, None)]
                if k == "strip":
                    q.append(("strip", a + 0.06, 0.1, None))
                if k == "bubble":
                    q.append(("bubble_" + it.get("side", "left"), a + 0.06, 0, None))
                    if it.get("typing_from"):
                        q.append(("typing", it["typing_from"], 0.2, a - it["typing_from"] - 0.05))
            cw = x.get("cutaway")
            if cw and cw["type"] == "two_sides":
                if cw.get("divider_at"):
                    q.append(("divider", cw["divider_at"] + 0.16, 0, None))
                for S_, pn in ((cw["left"], -0.35), (cw["right"], 0.35)):
                    q.append(("sticker", S_["t"] + 0.05, pn, None))
                if cw["left"].get("fill") == "ice":
                    q += [("drops", cw["left"]["t"] + 0.2 + j * 0.075, -0.4 + 0.03 * j, None) for j in range(7)]
                q += [("sticker", t0 + 0.36 + j * 0.07, 0.2 + 0.05 * j, None) for j in range(0, len(cw["right"].get("emojis", [])), 2)]
            if x.get("final_hit"):
                q.append(("final", x["final_hit"], 0, None))
            q += [("bad_hit", h, 0, None) for h in x.get("hits", [])]
        extra = [tuple(c) + (0, None)[len(c) - 2:] for c in s.e.get("extra_sfx", [])]
        return sorted(q + extra, key=lambda c: c[1])
