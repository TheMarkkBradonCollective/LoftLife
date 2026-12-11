"""Stamp the friendr brand on every blueprint page.

Two things go on each page:

1. A large watermark of the mark only, turned a little, across the middle of
   the page. It is see-through, so the drawing stays readable.
2. A small lockup in the top right corner: the mark and the friendr wordmark,
   just above the BLUEPRINTS label.

The mark is two overlapping circles: pink, blue, and the lavender blend where
they cross. The wordmark uses the Poppins font, the closest match to the brand.
"""

import os

from PIL import Image, ImageChops, ImageDraw, ImageFont

PINK = (248, 165, 194)
BLUE = (126, 203, 227)
BLEND = (201, 182, 217)
DARK = (45, 45, 45)

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_PATH = os.path.join(HERE, "fonts", "Poppins-Medium.ttf")

PAGES = [
    "the-promenade-cover-v1.png",
    "the-promenade-contents-v1.png",
    "the-promenade-whole-building-v6.png",
    "the-promenade-elevator-v4.png",
    "the-promenade-ll-plan-v24.png",
    "the-promenade-l1-plan-v4.png",
    "the-promenade-l2-plan-v5.png",
    "the-promenade-l3-l9-plan-v1.png",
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

RIGHT = 950      # the right edge of the BLUEPRINTS label, in page pixels
TOP = 14         # the top of the corner lockup
R = 15           # circle radius
OFF = 16         # centre offset between the two circles
GAP = 12         # space between the mark and the wordmark
SIZE = 30        # wordmark size

WATERMARK_W = 0.74      # the watermark width, as a share of the page width
WATERMARK_ANGLE = -18   # degrees
WATERMARK_ALPHA = 0.25  # how strong the watermark is


def font(size):
    try:
        return ImageFont.truetype(FONT_PATH, size)
    except OSError:
        return ImageFont.load_default(size)


def mark(scale=4):
    """The two-circle mark, with the blend drawn where the circles cross."""
    r = R * scale
    off = OFF * scale
    pad = 2 * scale
    w = 2 * r + off + 2 * pad
    h = 2 * r + 2 * pad

    a = Image.new("L", (w, h), 0)
    b = Image.new("L", (w, h), 0)
    ImageDraw.Draw(a).ellipse([pad, pad, pad + 2 * r, pad + 2 * r], fill=255)
    ImageDraw.Draw(b).ellipse([pad + off, pad, pad + off + 2 * r, pad + 2 * r], fill=255)

    both = ImageChops.darker(a, b)
    only_a = ImageChops.subtract(a, both)
    only_b = ImageChops.subtract(b, both)

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(Image.new("RGBA", (w, h), PINK + (255,)), (0, 0), only_a)
    out.paste(Image.new("RGBA", (w, h), BLUE + (255,)), (0, 0), only_b)
    out.paste(Image.new("RGBA", (w, h), BLEND + (255,)), (0, 0), both)
    return out.resize((w // scale, h // scale), Image.LANCZOS)


def watermark(im):
    """A big, see-through mark across the middle of the page."""
    w, h = im.size
    mk = mark(scale=8)
    target = int(w * WATERMARK_W)
    mk = mk.resize((target, int(mk.height * target / mk.width)), Image.LANCZOS)

    # A thin edge on each circle, so the mark reads as a logo and not a smudge.
    s = mk.width / float(2 * R + OFF + 4)
    d = ImageDraw.Draw(mk)
    edge = max(2, int(s * 0.5))
    for x0 in (2, 2 + OFF):
        d.ellipse([x0 * s, 2 * s, (x0 + 2 * R) * s, (2 + 2 * R) * s],
                  outline=(150, 146, 136, 255), width=edge)

    mk = mk.rotate(WATERMARK_ANGLE, expand=True, resample=Image.BICUBIC)

    alpha = mk.split()[3].point(lambda v: int(v * WATERMARK_ALPHA))
    mk.putalpha(alpha)

    im.paste(mk, ((w - mk.width) // 2, (h - mk.height) // 2), mk)


def stamp(path):
    im = Image.open(path).convert("RGB")

    watermark(im)

    d = ImageDraw.Draw(im)
    f = font(SIZE)
    word = "friendr"
    tw = d.textlength(word, font=f)

    mk = mark()
    mx = int(RIGHT - tw - GAP - mk.width)
    my = TOP + (mk.height - 30) // 2
    im.paste(mk, (mx, my), mk)
    d.text((RIGHT - tw, my + 17), word, font=f, fill=DARK, anchor="lm")

    im.save(path)
    return im.size


if __name__ == "__main__":
    for name in PAGES:
        path = "files/" + name
        try:
            size = stamp(path)
        except FileNotFoundError:
            print("missing", name)
            continue
        print("branded", name, size)
