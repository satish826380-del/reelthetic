"""Downloads the three model files into src/reelthetic_render_models/files/, before you build this package.

Run it once on your own computer when publishing (see render-py/PUBLISHING.md):
    python fetch_models.py

It prints each file's size and SHA-256 so you can record them. Uses only the Python standard library.
Each source is the model's official release or its published ONNX conversion; check the licence on each page
before publishing (all three were Apache-2.0 or MIT when this was written).
"""
import hashlib
import sys
import urllib.request
from pathlib import Path

OUT = Path(__file__).parent / "src" / "reelthetic_render_models" / "files"

MODELS = [
    # (file name, URL, licence, where the licence is stated)
    (
        "modnet.onnx",
        "https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx",
        "Apache-2.0",
        "https://github.com/ZHKKKe/MODNet (LICENSE) and https://huggingface.co/Xenova/modnet",
    ),
    (
        "face_detection_yunet_2023mar.onnx",
        "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
        "MIT",
        "https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet (LICENSE)",
    ),
    (
        "depth_anything_v2_small_fp16.onnx",
        "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_fp16.onnx",
        "Apache-2.0 (the Small model only; Base and Large are non-commercial, never use them)",
        "https://huggingface.co/depth-anything/Depth-Anything-V2-Small",
    ),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, url, licence, where in MODELS:
        dest = OUT / name
        if not dest.exists():
            print(f"downloading {name} ...")
            tmp = dest.with_suffix(".part")
            urllib.request.urlretrieve(url, tmp)
            tmp.rename(dest)
        data = dest.read_bytes()
        mb = len(data) / 1e6
        print(f"{name}: {mb:.1f} MB  sha256 {hashlib.sha256(data).hexdigest()}  licence {licence}  ({where})")
        if mb > 95:
            sys.exit(f"{name} is over PyPI's 100 MB file limit. Use a smaller variant.")


if __name__ == "__main__":
    main()
