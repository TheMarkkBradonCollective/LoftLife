"""Sharpen each page and double its size.

The pages are drawn at 1060 pixels wide. In the Google Doc they are shown at
about 690 points wide, so small text looks soft. This script doubles every
page to 2120 pixels and sharpens the edges, so the text stays crisp when the
reader zooms in.

Writes files/<name>-2x.png. Skips files that are already doubled.
"""

import glob
import os

from PIL import Image, ImageFilter

SCALE = 2
SHARP_RADIUS = 1.2
SHARP_PERCENT = 130
SHARP_THRESHOLD = 2


def main():
    for path in sorted(glob.glob("files/*.png")):
        name = os.path.basename(path)
        if name.endswith("-2x.png"):
            continue
        img = Image.open(path).convert("RGB")
        big = img.resize(
            (img.width * SCALE, img.height * SCALE), Image.LANCZOS
        )
        big = big.filter(
            ImageFilter.UnsharpMask(
                radius=SHARP_RADIUS,
                percent=SHARP_PERCENT,
                threshold=SHARP_THRESHOLD,
            )
        )
        out = "files/" + name[:-4] + "-2x.png"
        big.save(out, optimize=True)
        print(out, big.size)


if __name__ == "__main__":
    main()
