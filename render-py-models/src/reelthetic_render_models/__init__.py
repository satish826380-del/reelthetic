"""Model files for reelthetic-render. `path("modnet")` gives the file's location inside this installed package.

    modnet  MODNet portrait matting (cuts the speaker out of each frame)     Apache-2.0
    yunet   YuNet face detector (where the face and chin are)                MIT
    depth   Depth Anything V2 Small (what is in front of the speaker)        Apache-2.0

The files are put into files/ by fetch_models.py before the package is built (see render-py/PUBLISHING.md).
"""
from pathlib import Path

FILES = {
    "modnet": "modnet.onnx",
    "yunet": "face_detection_yunet_2023mar.onnx",
    "depth": "depth_anything_v2_small_fp16.onnx",
}

_DIR = Path(__file__).parent / "files"


def path(name: str) -> str | None:
    """The model file for `name`, or None when this build doesn't include it."""
    p = _DIR / FILES[name]
    return str(p) if p.exists() else None
