"""Stamp the friendr brand on every blueprint page.

The mark is two overlapping circles: pink, blue, and the lavender blend where
they cross. The wordmark sits to the right of the mark.

The lockup goes in the top right corner, just above the BLUEPRINTS label, so it
never covers the drawing, the notes or the facts table.
"""

from PIL import Image, ImageChops, ImageDraw, ImageFont

PINK = (248, 165, 194)
BLUE = (126, 203, 227)
BLEND = (201, 182, 217)
DARK = (45, 45, 45)

PAGES = [
    "the-promenade-whole-building-v4.png",
    "the-promenade-elevator-v4.png",
    "the-promenade-ll-plan-v23.png",
    "the-promenade-l1-plan-v4.png",
    "the-promenade-l2-plan-v5.png",
    "the-promenade-l3-plan-v6.png",
    "the-promenade-l4-plan-v6.png",
    "the-promenade-l5-plan-v6.png",
    "the-promenade-l6-plan-v6.png",
    "the-promenade-l7-plan-v6.png",
    "the-promenade-l8-plan-v6.png",
    "the-promenade-l9-plan-v6.png",
    "the-promenade-roof-plan-v5.png",
    "the-promenade-l1-west-wing-v3.png",
    "the-promenade-l1-east-wing-v3.png",
    "the-promenade-l2-west-wing-v3.png",
    "the-promenade-l2-east-wing-v3.png",
    "the-promenade-l2-north-wing-v2.png",
    "the-promenade-l1-west-hall-v1.png",
    "the-promenade-l1-east-hall-v1.png",
    "the-promenade-l2-west-hall-v1.png",
    "the-promenade-l2-east-hall-v1.png",
    "the-promenade-loft-room-v3.png",
    "the-promenade-shop-room-v2.png",
    "the-promenade-shop-room-big-v2.png",
]

RIGHT = 950      # the right edge of the BLUEPRINTS label, in page pixels
TOP = 14         # the top of the lockup
R = 15           # circle radius
OFF = 16         # centre offset between the two circles
GAP = 12         # space between the mark and the wordmark
SIZE = 30        # wordmark size


def font(size):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            pass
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


def stamp(path):
    im = Image.open(path).convert("RGB")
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
