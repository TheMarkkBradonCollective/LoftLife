"""Cut the drawing out of each blueprint page.

The pages carry a title, notes, a facts table, a legend and a scale bar. This
script keeps only the plan itself, so the drawing can sit in a document next to
normal text.

The plan is found by its walls: the wall colour is one solid tone, and the outer
wall is the biggest block of it on the page.
"""

import os
from collections import deque

from PIL import Image, ImageChops

WALL = (44, 47, 55)
MIN_BLOCK = 200       # pixels. Smaller blocks are dots, not walls
MIN_SPAN = 60         # pixels. A wall is long; the legend swatch is 24 x 24
MARGIN = 14           # pixels of white kept round the plan

PAGES = [
    "the-promenade-whole-building-v6.png",
    "the-promenade-elevator-v4.png",
    "the-promenade-ll-plan-v24.png",
    "the-promenade-l1-plan-v4.png",
    "the-promenade-l2-plan-v5.png",
    "the-promenade-l3-plan-v8.png",
    "the-promenade-l4-plan-v8.png",
    "the-promenade-l5-plan-v8.png",
    "the-promenade-l6-plan-v8.png",
    "the-promenade-l7-plan-v8.png",
    "the-promenade-l8-plan-v8.png",
    "the-promenade-l9-plan-v8.png",
    "the-promenade-roof-plan-v5.png",
    "the-promenade-l1-west-wing-v4.png",
    "the-promenade-l1-east-wing-v4.png",
    "the-promenade-l2-west-wing-v4.png",
    "the-promenade-l2-east-wing-v4.png",
    "the-promenade-l2-north-wing-v2.png",
    "the-promenade-l1-west-hall-v2.png",
    "the-promenade-l1-east-hall-v2.png",
    "the-promenade-l2-west-hall-v2.png",
    "the-promenade-l2-east-hall-v2.png",
    "the-promenade-loft-room-v6.png",
    "the-promenade-shop-room-v3.png",
    "the-promenade-shop-room-big-v2.png",
]


def wall_mask(im):
    """White where the pixel is the wall colour, black everywhere else."""
    diff = ImageChops.difference(im, Image.new("RGB", im.size, WALL))
    # Exact match only: the dark text colour is close to the wall colour.
    return diff.convert("L").point(lambda v: 255 if v == 0 else 0)


def blocks(mask):
    """Every group of touching wall pixels, as (size, x0, y0, x1, y1)."""
    w, h = mask.size
    px = mask.load()
    seen = bytearray(w * h)
    out = []

    for y in range(h):
        for x in range(w):
            i = y * w + x
            if seen[i] or not px[x, y]:
                continue
            seen[i] = 1
            q = deque([(x, y)])
            n = 0
            x0 = x1 = x
            y0 = y1 = y
            while q:
                cx, cy = q.popleft()
                n += 1
                if cx < x0:
                    x0 = cx
                if cx > x1:
                    x1 = cx
                if cy < y0:
                    y0 = cy
                if cy > y1:
                    y1 = cy
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        j = ny * w + nx
                        if not seen[j] and px[nx, ny]:
                            seen[j] = 1
                            q.append((nx, ny))
            out.append((n, x0, y0, x1, y1))
    return out


def crop(path, out_path):
    im = Image.open(path).convert("RGB")
    found = [b for b in blocks(wall_mask(im))
             if b[0] >= MIN_BLOCK and max(b[3] - b[1], b[4] - b[2]) >= MIN_SPAN]
    if not found:
        raise SystemExit("no walls found in " + path)

    x0 = min(b[1] for b in found) - MARGIN
    y0 = min(b[2] for b in found) - MARGIN
    x1 = max(b[3] for b in found) + MARGIN
    y1 = max(b[4] for b in found) + MARGIN

    x0 = max(0, x0)
    y0 = max(0, y0)
    x1 = min(im.width, x1)
    y1 = min(im.height, y1)

    out = im.crop((x0, y0, x1, y1))
    out.save(out_path)
    return out.size


if __name__ == "__main__":
    os.makedirs("files/crops", exist_ok=True)
    for name in PAGES:
        size = crop("files/" + name, "files/crops/" + name)
        print("cropped", name, size)
