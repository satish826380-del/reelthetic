# Publishing reelthetic-render to PyPI

There are three packages, and all are public. Anyone can download them, so they hold no presets, keys or secrets.

| Package | Folder | What |
|---|---|---|
| `reelthetic-render-models` | `render-py-models/` | the three picture model files (about 75 MB) |
| `reelthetic-render-whisper` | `render-py-whisper/` | the Whisper speech model (about 75 MB) |
| `reelthetic-render` | `render-py/` | the renderer and fonts; installs the other two itself |

Publish the two model packages first, because the renderer depends on them.

## Once: accounts and tools

1. Create an account on https://pypi.org and turn on two-factor login. Do the same on https://test.pypi.org,
   which is a practice copy of PyPI.
2. On each site, go to Account settings, then API tokens, and create a token with scope "Entire account". Keep
   both tokens somewhere safe. They are passwords: never put them in the repository.
3. Check that the names are free: https://pypi.org/project/reelthetic-render/,
   https://pypi.org/project/reelthetic-render-models/ and https://pypi.org/project/reelthetic-render-whisper/
   should all say "Not Found".
4. Install the build tools. This needs Python 3.10 or newer:
```powershell
python -m pip install --upgrade build twine
```

## 1. The models package

```powershell
cd render-py-models
```
```powershell
python fetch_models.py
```
This downloads the three model files into `src/reelthetic_render_models/files/` and prints each file's size,
SHA-256 and licence. Open the licence link it prints for each model and check it still says Apache-2.0 or MIT.
```powershell
python -m build
```
```powershell
python -m twine check dist/*
```

## 1b. The Whisper package

The conversion needs large tools (PyTorch). To keep them off your computer, do this step in a free Google Colab
notebook (https://colab.research.google.com): upload the `render-py-whisper` folder there, then run:
```
pip install ctranslate2 "transformers[torch]" build
python convert.py
python -m build
```
Download the `dist/` folder it makes into `render-py-whisper\dist` on your computer. `convert.py` prints the file
sizes: the total should be about 75 MB.

**Better Hindi (optional, later):** Whisper `small` hears Hindi and Hinglish much better than `base`, but it is
about 245 MB, over PyPI's normal 100 MB limit. Ask PyPI for a bigger limit first. Open an issue at
https://github.com/pypi/support, choose "File size limit request", give the project name `reelthetic-render-whisper`,
ask for 300 MB, and say it holds the MIT-licensed Whisper model. When it is granted, run `python convert.py small`,
raise the version and upload again.

## 2. The colour emoji font

Download `NotoColorEmoji.ttf` (SIL OFL 1.1) from https://github.com/googlefonts/noto-emoji/tree/main/fonts and
save it as `render-py/src/reelthetic_render/fonts/NotoColorEmoji.ttf`. Without it, emoji appear as white dots.

## 3. The renderer

```powershell
cd ..\render-py
```
```powershell
python -m build
```
```powershell
python -m twine check dist/*
```

## 4. Practice upload to TestPyPI

Upload the models package first, then the renderer. When asked for a username, type `__token__`; the password
is your TestPyPI token.
```powershell
python -m twine upload --repository testpypi ..\render-py-models\dist\*
```
```powershell
python -m twine upload --repository testpypi ..\render-py-whisper\dist\*
```
```powershell
python -m twine upload --repository testpypi dist\*
```
Then, in a new Claude chat with code execution on, ask Claude to run:
`pip install -i https://test.pypi.org/simple/ --extra-index-url https://pypi.org/simple/ reelthetic-render && reelthetic-render --help`.

## 5. The real upload

```powershell
python -m twine upload ..\render-py-models\dist\*
```
```powershell
python -m twine upload ..\render-py-whisper\dist\*
```
```powershell
python -m twine upload dist\*
```
To check it, ask Claude in a new chat to run `pip install reelthetic-render && reelthetic-render --help`.

## Updating later

1. Raise `version` in `pyproject.toml`. PyPI never accepts the same version twice.
2. If the models change, raise the models package's version too, and update the `reelthetic-render-models==`
   line in `render-py/pyproject.toml`.
3. Delete the old `dist/` folder, then build and upload again.

## Before every upload

- `src/reelthetic_render/` must contain no `preset.json`, no sound files and no `.env`.
- The models package must hold only the three files in `LICENSES.md`, and the Whisper package only its `model/` files.
- Look inside the built file: a `.whl` is a zip, so you can rename a copy to `.zip` and open it.
