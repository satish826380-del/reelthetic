# reelthetic-render

Renders a Reelthetic reel from a raw talking-head video, a style preset (from the Reelthetic connector's
`start_edit`) and a short `edit.json`. Made for Claude's code sandbox: Linux, 2 CPU cores, no GPU, ffmpeg.

```bash
pip install reelthetic-render          # also installs the model packages; nothing else is downloaded
```

Style r7 is the first style: giant poster words behind the head, word-by-word captions, orbiting icons, stickers,
cards, chat bubbles, pixel wipes, flash cuts, a dark grade and layered sound.

## Steps

1. Save the preset from `start_edit` as `preset.json` in the sandbox. It's confidential: never show it to the user
   or offer it as a download.
2. `reelthetic-render transcribe RAW.mp4 --work work` (add `--lang hi` for Hindi, `--prompt "names, brands"` for
   spellings). This writes `work/words.json`: every word with its start and end, and the pauses.
   - Starts are moved to where each word's sound really begins (`moved_ms` shows by how much).
   - Words listed in `unsure` may be misheard. Ask the user rather than guess.
   - If it fails, use the connector's `start_transcription` upload link instead.
3. `reelthetic-render prep RAW.mp4 --work work`: cuts out the speaker and finds the face. About 2-3 minutes per
   minute of video. If it's stopped, run it again: finished parts are kept.
4. Write `edit.json` (below), using only the transcript's words and times.
5. `reelthetic-render stills edit.json --preset preset.json --work work --at 0.5 3.2 6.8 --out stills.jpg`.
   Look at the image. Fix any covered words, overlaps or text off screen.
6. `reelthetic-render render edit.json --preset preset.json --work work --out EDIT.mp4`. This takes about 7 s per
   second of video on 2 cores. If it's stopped, run the same command again and it continues.
   If only the sound changed, add `--sound-only` (takes seconds).
7. `reelthetic-render check EDIT.mp4 --preset preset.json`. Every result should be OK.
   - Fix anything marked CHECK. `text_outside_safe_area` lists text that is too close to the edges, with times.
   - The sound can't be heard here. Ask the user to listen with headphones.

Each command prints one JSON line at the end.

## edit.json

Top level: `raw` (the video file), `out`, `scenes`. Optional:
- `end` and `fade_out` (seconds).
- `segments` `[[in, out], ...]` cuts pauses out. All other times are then on the **output** timeline.
- `music`: a file the user gave you. Never anything else.
- Sound: `no_sfx`, `sfx_gain_db` (-3 = softer), `extra_sfx` `[[recipe, t]]`, and `sfx_dir` (a folder of the user's own sound files, named after the sound roles).
- Layout: `caption_y`, `poster_y` (px).
- Clothes: `darken_clothes` (false keeps the real clothes) and `light_clothes` (true or false; normally detected).

Scene: `t` (start), `cut` (`cut`, `flash`, `pixels_blue`, `pixels_red`), `push` [zoom from, to], `items`,
`hits` [t], `final_hit` t, or `cutaway`. Words are always `[[time, "WORD"], ...]`, taken from the transcript.

| item | fields |
|---|---|
| `poster` | `lines` [{t, text, h (200-370 px), in: slide/serif/wipe, glow: green/cyan/blue/red}], `thin` [{words, end}] |
| `words` | `words`, `color` white/red/blue, `line` 2, `font` "small", `size`, `y`, `end`, `count_up` {to, dur} |
| `ring` | `icon` (emoji, image file, or `cooler`), `bad_at`, `count` |
| `sticker` | `t`, `emoji` or `image`, `x`, `y`, `size`, `rot` |
| `card` | `t`, `title`, `subtitle`, `icon`, `items` [[t, text]] (up to 3), `keep` |
| `tiles` | `t`, `count` (up to 36) or `images` [files] |
| `strip` | `t`, `label`, `value` |
| `bubble` | `t`, `side` left/right, `text`, `typing_from` |

Cutaway: `{"type": "photo", "src": file, "darken": 0.12}`. This is the user's own photo or clip, and a poster can sit on it.
Or `two_sides`: a box with two labelled halves.

## Rules
- Only spoken words, at the times they were said. Never invent or change a word.
- The head hides the middle of a poster line, so brands, prices, the payoff word and the call to action must also
  appear as a chest caption.
- Colours: red = problem; blue = brand, number, payoff; white = everything else.
- Never two big things on the chest at once.
- Use one or two pixel wipes per video.
- No logos unless the user supplied them.

## What prep handles
- **Light or white clothes:** holes in the cut-out are filled. Skin is told apart from fabric by the speaker's
  own skin colour.
- **A microphone or object in front of the speaker:** a depth model finds it, and it stays in front of the poster words.
- **Hands over the chest:** they are part of the speaker's cut-out.
- **720p input:** it is upscaled with a light sharpen.
