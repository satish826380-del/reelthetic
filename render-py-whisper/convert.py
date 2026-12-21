"""Makes the model files for this package: OpenAI Whisper converted to faster-whisper's format with int8 weights.

Run it once when publishing, on any computer with Python 3.10+ (a free Google Colab notebook works well, and
keeps the large conversion tools off your own computer):

    pip install ctranslate2 "transformers[torch]"
    python convert.py            # Whisper base, about 75 MB: fits PyPI's normal 100 MB file limit
    python convert.py small      # Whisper small, about 245 MB: better for Hindi, needs a PyPI size increase

It writes src/reelthetic_render_whisper/model/ and prints each file's size.
"""
import shutil
import subprocess
import sys
from pathlib import Path

size = sys.argv[1] if len(sys.argv) > 1 else "base"
if size not in ("base", "small"):
    sys.exit("size must be base or small")
out = Path(__file__).parent / "src" / "reelthetic_render_whisper" / "model"
if out.exists():
    shutil.rmtree(out)
subprocess.run([
    "ct2-transformers-converter",
    "--model", f"openai/whisper-{size}",          # multilingual (not ".en"): Hindi and Hinglish need it
    "--output_dir", str(out),
    "--quantization", "int8",                      # a quarter of the size, little loss on CPU
    "--copy_files", "tokenizer.json", "preprocessor_config.json",  # so it never needs to download anything
], check=True)
total = 0
for f in sorted(out.iterdir()):
    mb = f.stat().st_size / 1e6
    total += mb
    print(f"{f.name}: {mb:.1f} MB")
print(f"total {total:.1f} MB")
if size != "base":
    print("Set SIZE in src/reelthetic_render_whisper/__init__.py and the version/description in pyproject.toml to match.")
if total > 95:
    print("Over PyPI's normal 100 MB limit: ask for a bigger limit first (see PUBLISHING.md).")
