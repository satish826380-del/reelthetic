"""The `reelthetic-render` command. Each subcommand prints a short JSON summary on its last line, for Claude to read.

    reelthetic-render guide
    reelthetic-render transcribe RAW.mp4 --work work [--lang auto|en|hi] [--prompt "names, brands"]
    reelthetic-render prep   RAW.mp4 --work work
    reelthetic-render stills edit.json --preset preset.json --work work --at 1.0 4.2 --out stills.jpg
    reelthetic-render render edit.json --preset preset.json --work work [--out EDIT.mp4] [--sound-only]
    reelthetic-render check  EDIT.mp4 [--preset preset.json] [--max-mb 50]
"""
import argparse
import json
import sys


def main(argv=None):
    ap = argparse.ArgumentParser(prog="reelthetic-render", description="Render a Reelthetic reel edit.")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("guide", help="print how to write edit.json, and the rules")

    p = sub.add_parser("transcribe", help="the spoken words with word start and end times (work/words.json)")
    p.add_argument("raw")
    p.add_argument("--work", default="work")
    p.add_argument("--lang", default="auto", help='language code such as "en" or "hi", or "auto"')
    p.add_argument("--prompt", help="spelling hints: names, brands, Hinglish words (never added to the words)")

    p = sub.add_parser("prep", help="cut out the speaker and find the face (once per raw video)")
    p.add_argument("raw")
    p.add_argument("--work", default="work", help="folder for the cut-out and face data")

    p = sub.add_parser("stills", help="preview images at given times (seconds on the output timeline)")
    p.add_argument("edit")
    p.add_argument("--preset", required=True, help="the style preset from start_edit, saved as JSON")
    p.add_argument("--work", default="work")
    p.add_argument("--at", nargs="+", type=float, required=True)
    p.add_argument("--out", default="stills.jpg")

    p = sub.add_parser("render", help="the final MP4")
    p.add_argument("edit")
    p.add_argument("--preset", required=True)
    p.add_argument("--work", default="work")
    p.add_argument("--out", help="output file (default: edit.json's out)")
    p.add_argument("--jobs", type=int, default=0, help="parallel workers (default: number of CPU cores, at most 4)")
    p.add_argument("--sound-only", action="store_true", help="only remake the sound on the already rendered picture")

    p = sub.add_parser("check", help="measure a finished MP4")
    p.add_argument("video")
    p.add_argument("--preset", help="also judge it against the preset's verify targets and safe zone")
    p.add_argument("--max-mb", type=float, default=50, help="largest file size to accept (default 50 MB)")

    a = ap.parse_args(argv)

    # Imported here so `--help` is instant and each command loads only what it needs.
    if a.cmd == "guide":
        # The README, as stored in the installed package's metadata.
        from importlib.metadata import metadata

        m = metadata("reelthetic-render")
        print(m.get_payload() or m.get("Description", "See https://pypi.org/project/reelthetic-render/"))
        return
    if a.cmd == "transcribe":
        from .transcribe import transcribe
        out = transcribe(a.raw, a.work, a.lang, a.prompt)
    elif a.cmd == "prep":
        from .prep import prep
        out = prep(a.raw, a.work)
    elif a.cmd == "stills":
        from .render import stills
        out = stills(a.edit, a.preset, a.work, a.at, a.out)
    elif a.cmd == "render":
        from .render import render
        out = render(a.edit, a.preset, a.work, a.out, a.jobs, a.sound_only)
    else:
        from .check import check
        out = check(a.video, a.preset, a.max_mb)
        print(json.dumps(out, ensure_ascii=False))
        sys.exit(0 if out.get("ok", True) else 1)
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
