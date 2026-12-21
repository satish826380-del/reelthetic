"""reelthetic-render: renders a Reelthetic reel from a raw video, a style preset and a short edit.json.

Commands (see README.md, or run `reelthetic-render --help`):
    transcribe  the spoken words with corrected word start times
    prep    cut the speaker out of every frame and find the face (run once per raw video)
    stills  preview images at given times
    render  the final 1080x1920 H.264 + AAC MP4 at -14 LUFS, true peak under -1 dB
    check   measure a finished MP4: size, format, loudness, and text inside the safe area

Nothing private ships here: the style preset is passed in with --preset at run time.
"""
__version__ = "0.1.0"
