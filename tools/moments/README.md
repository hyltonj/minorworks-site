# Moments capture

Records the looping clips on the homepage "A few moments" grid from the live sites.

    pip install playwright && playwright install chromium   # ffmpeg also required
    python3 tools/moments/capture.py            # all
    python3 tools/moments/capture.py ripple     # one

Steps live in `moments.json`. Output goes to `public/moments/<id>.{mp4,webm}` and `<id>-poster.jpg`.
The tile list (names, captions, links) is `MOMENTS` in `src/components/Moments.tsx`.
Not captured on purpose: YouMeKu gameplay (unpublished), shown as a static tile.
