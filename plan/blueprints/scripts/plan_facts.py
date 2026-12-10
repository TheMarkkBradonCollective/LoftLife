"""One shared facts table for every blueprint page.

Every page carries the same fields: level, size, capacity, doors, lifts,
rooms and cost. That way no page is missing information.
"""

from PIL import ImageFont

INK = (38, 40, 46)
GREY = (90, 92, 100)
LINE = (206, 202, 194)
BAND = (246, 244, 239)
HEAD = (150, 146, 136)

ROW_H = 26
LABEL_W = 168


def _font(size, bold=False):
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default(size)


def draw_facts(d, ox, y, rows, width=800, title="ALL THE FACTS"):
    """Draw a two column table. rows is a list of (label, value)."""
    d.text((ox, y), title, font=_font(13, True), fill=HEAD)
    y += 24
    top = y
    for i, (k, v) in enumerate(rows):
        if i % 2 == 0:
            d.rectangle([ox, y, ox + width, y + ROW_H], fill=BAND)
        d.text((ox + 10, y + 6), k, font=_font(14, True), fill=INK)
        d.text((ox + LABEL_W, y + 6), v, font=_font(14), fill=GREY)
        y += ROW_H
    d.rectangle([ox, top, ox + width, y], outline=LINE, width=1)
    d.line([ox + LABEL_W - 10, top, ox + LABEL_W - 10, y], fill=LINE, width=1)
    return y
