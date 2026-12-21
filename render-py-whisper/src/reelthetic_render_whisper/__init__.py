"""The Whisper model for reelthetic-render, in faster-whisper (CTranslate2) format, int8.

`path()` gives the model folder inside this installed package, or None if the build has no model in it.
"""
from pathlib import Path

SIZE = "base"
_DIR = Path(__file__).parent / "model"


def path() -> str | None:
    return str(_DIR) if (_DIR / "model.bin").exists() else None
