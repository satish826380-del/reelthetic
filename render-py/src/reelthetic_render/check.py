"""check: measures a finished MP4 and says OK or CHECK for each thing that matters.

    format     1080x1920, H.264 video, AAC audio
    size       file size under --max-mb (so it can be sent in the chat)
    loudness   -14 LUFS (+-1), true peak under -1 dBTP
    safe area  every text inside the safe zone (from OUT.layout.json, written by render) and inside the frame
    look       with --preset: luma, contrast, saturation and warmth against the preset's verify targets

Returns a dict; `ok` is false if anything is CHECK. Colour numbers also depend on the raw video: judge by eye too.
"""
import json
import os
import subprocess

import cv2
import numpy as np

from .sound import measure

W, H = 1080, 1920


def _probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate:format=duration",
                          "-of", "json", path], capture_output=True, text=True, check=True).stdout
    j = json.loads(out)
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), {})
    a = next((s for s in j["streams"] if s["codec_type"] == "audio"), {})
    num, den = (v.get("r_frame_rate") or "0/1").split("/")
    return dict(width=v.get("width"), height=v.get("height"), video_codec=v.get("codec_name"), audio_codec=a.get("codec_name"),
                fps=round(float(num) / max(float(den), 1), 2), duration_s=round(float(j["format"]["duration"]), 2))


def _look(path):
    """Median luma, contrast, saturation and warmth (R - B), sampled twice a second."""
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    step = max(1, int(round(fps / 2)))
    rows, i = [], 0
    while True:
        ok = cap.grab()
        if not ok:
            break
        if i % step == 0:
            _, f = cap.retrieve()
            s = cv2.resize(f, (180, 320), interpolation=cv2.INTER_AREA)
            g = cv2.cvtColor(s, cv2.COLOR_BGR2GRAY)
            hsv = cv2.cvtColor(s, cv2.COLOR_BGR2HSV)
            b, _, r = [float(np.mean(c)) for c in cv2.split(s)]
            rows.append((float(g.mean()), float(g.std()), float(hsv[..., 1].mean()) / 255, r - b))
        i += 1
    c = np.array(rows) if rows else np.zeros((1, 4))
    return dict(luma=float(np.median(c[:, 0])), contrast=float(np.median(c[:, 1])), saturation=float(np.median(c[:, 2])), r_minus_b=float(np.median(c[:, 3])))


def _judge(val, rule):
    """rule: [lo, hi], {"target": x, "tol": t}, {"max": x} or {"min": x}."""
    if val is None:
        return "n/a"
    if isinstance(rule, list):
        return "OK" if rule[0] <= val <= rule[1] else "CHECK"
    if "target" in rule:
        return "OK" if abs(val - rule["target"]) <= rule.get("tol", 0) else "CHECK"
    if "max" in rule and val > rule["max"]:
        return "CHECK"
    if "min" in rule and val < rule["min"]:
        return "CHECK"
    return "OK"


def _safe_area(path, safe_zone):
    """Text boxes outside the safe zone, from the layout render wrote. None if there is no layout file."""
    lf = path + ".layout.json"
    if not os.path.exists(lf):
        return None
    with open(lf) as fh:
        doc = json.load(fh)
    z = safe_zone or doc.get("safe_zone") or {"top_pct": 0.08, "bottom_pct": 0.8}
    top, bottom = z["top_pct"] * H, z["bottom_pct"] * H
    bad = []
    for t, boxes in doc["frames"]:
        for label, x0, y0, x1, y1 in boxes:
            why = []
            if y0 < top - 2:
                why.append("above the safe area")
            if y1 > bottom + 2:
                why.append("below the safe area")
            if x0 < 8 or x1 > W - 8:
                why.append("off the side")
            if why:
                bad.append(dict(t=t, kind=label, box=[x0, y0, x1, y1], problem=", ".join(why)))
    # One line per second and problem is enough to find it.
    seen, out = set(), []
    for b in bad:
        key = (int(b["t"]), b["kind"], b["problem"])
        if key not in seen:
            seen.add(key)
            out.append(b)
    return out


def check(path, preset_path=None, max_mb=50):
    preset = {}
    if preset_path:
        with open(preset_path, encoding="utf-8") as fh:
            doc = json.load(fh)
        preset = doc["preset"] if isinstance(doc.get("preset"), dict) else doc
    m = _probe(path)
    m["size_mb"] = round(os.path.getsize(path) / 1e6, 1)
    m["lufs"], m["true_peak_db"] = measure(path)
    res = {}
    res["format"] = "OK" if (m["width"], m["height"], m["video_codec"], m["audio_codec"]) == (W, H, "h264", "aac") else "CHECK"
    res["size"] = "OK" if m["size_mb"] <= max_mb else "CHECK"
    res["lufs"] = _judge(m["lufs"], {"target": -14, "tol": 1})
    res["true_peak"] = _judge(m["true_peak_db"], {"max": -1.0})
    outside = _safe_area(path, preset.get("safe_zone"))
    res["safe_area"] = "n/a" if outside is None else ("OK" if not outside else "CHECK")
    if preset.get("verify"):
        m.update(_look(path))
        for k in ("luma", "contrast", "saturation", "r_minus_b"):
            if k in preset["verify"]:
                res[k] = _judge(m[k], preset["verify"][k])
    for k in ("luma", "contrast", "saturation", "r_minus_b"):
        if k in m:
            m[k] = round(m[k], 3)
    out = dict(ok=all(v != "CHECK" for v in res.values()), results=res, measured=m)
    if outside:
        out["text_outside_safe_area"] = outside[:20]
    if res["size"] == "CHECK":
        out["hint"] = "Too big to send: render again with a shorter `end`, or re-encode with a higher CRF."
    return out
