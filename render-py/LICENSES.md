# Licences: everything reelthetic-render ships or installs

Everything in the published packages is allowed in a paid product. Files that are not allowed were left out, and
replacements are listed at the end.

## Files inside the package

| File | What | Licence | OK in a paid product |
|---|---|---|---|
| `fonts/Anton.ttf` | Anton (poster words, captions) | SIL OFL 1.1, `fonts/OFL-anton.txt` | Yes: may be bundled with software that is sold; not sold on its own |
| `fonts/Archivo.ttf` | Archivo (labels, small captions) | SIL OFL 1.1, `fonts/OFL-archivo.txt` | Yes |
| `fonts/ISI.ttf` | Instrument Serif Italic (serif poster entrance) | SIL OFL 1.1, `fonts/OFL-instrumentserif.txt` | Yes |
| `fonts/Teko.ttf` | Teko (Hindi poster words) | SIL OFL 1.1, `fonts/OFL-teko.txt` | Yes |
| `fonts/Mukta.ttf` | Mukta (Hindi captions) | SIL OFL 1.1, `fonts/OFL-mukta.txt` | Yes |
| `fonts/NotoColorEmoji.ttf` (added when publishing) | Noto Color Emoji | SIL OFL 1.1 | Yes |
| Sounds | Made in code (`sfx_synth.py`), no sound files | Ours | Yes |
| Code | `src/reelthetic_render/*.py` | Ours (see `LICENSE`) | Yes |

## Models (package `reelthetic-render-models`)

| File | Model | Licence | OK |
|---|---|---|---|
| `modnet.onnx` | MODNet portrait matting | Apache-2.0 | Yes |
| `face_detection_yunet_2023mar.onnx` | YuNet face detector (OpenCV Zoo) | MIT | Yes |
| `depth_anything_v2_small_fp16.onnx` | Depth Anything V2 **Small** | Apache-2.0 | Yes. Base and Large are non-commercial: never use them |

## Speech model (package `reelthetic-render-whisper`)

| File | Model | Licence | OK |
|---|---|---|---|
| `model/model.bin`, `config.json`, `tokenizer.json`, `preprocessor_config.json`, `vocabulary.*` | OpenAI Whisper base (multilingual), converted to int8 for faster-whisper | MIT | Yes |

## Libraries installed with pip

| Library | Licence | OK |
|---|---|---|
| numpy | BSD-3-Clause | Yes |
| scipy | BSD-3-Clause | Yes |
| opencv-python-headless | Apache-2.0. Its wheel includes FFmpeg as LGPL shared libraries | Yes (dynamically linked, unchanged) |
| pillow | MIT-CMU (HPND) | Yes |
| cairocffi | BSD-3-Clause. Uses the system's libcairo (LGPL-2.1 / MPL-1.1), not shipped by us | Yes |
| onnxruntime | MIT | Yes |
| faster-whisper | MIT. Includes the Silero VAD model (MIT) | Yes |
| ctranslate2 | MIT | Yes |
| tokenizers, huggingface_hub | Apache-2.0. Nothing is downloaded: the model is loaded from the installed package | Yes |
| av (PyAV) | BSD-3-Clause. Its wheel includes FFmpeg as LGPL shared libraries | Yes |
| tqdm | MIT / MPL-2.0 | Yes |
| ffmpeg (the sandbox's own) | LGPL/GPL depending on the build; called as a program, not shipped | Yes |

## Flagged and left out (from the r7 skill)

| Was | Problem | Replacement |
|---|---|---|
| `rvm_mobilenetv3_fp32.onnx` (RobustVideoMatting) | **GPL-3.0**, downloaded from GitHub (unreachable from the sandbox) | MODNet (Apache-2.0) + guided filter + hole filling |
| `mediapipe` face detection | Apache-2.0, fine, but only on Python 3.9-3.12 | YuNet (MIT), works on any Python |
| `sfx/ES_Crank__Fastening__Metal__Continuous__Small_02_-_Epidemic_Sound.mp3` | **Epidemic Sound**: their licence forbids redistributing the file | `crank` made in code |
| `sfx/minimal-pop-click-ui-9-198309.mp3` | Pixabay Content License: may not be redistributed as a stand-alone file | `click` made in code |
| `sfx/Bass_Impact.MP3`, `Bell_Ding.MP3`, `Camera_Burst_Mode_Use_w__Font_Cycle.MP3`, `Camera_Flash.MP3`, `Camera_Mobile_Phone_Use_w__Text_Flash.MP3`, `Data_Analysis.MP3`, `Digital_Text_03.mp3`, `Menu_Complete.mp3`, `Pop.MP3`, `Single_Lens_Reflex_Shutter.MP3`, `Swish_Whoosh.MP3`, `Typing_Sound_Use_w__Typing_Cursor.MP3` | **Unknown licence** (no source recorded) | Each made in code. For real recordings: CC0 packs such as Kenney's "Interface Sounds" and "Impact Sounds" (kenney.nl), or Freesound files marked CC0 |
| sherpa-onnx Whisper and Zipformer models | Downloaded from GitHub (unreachable from the sandbox) | faster-whisper with Whisper (MIT) shipped through PyPI, plus our own start-time correction |
