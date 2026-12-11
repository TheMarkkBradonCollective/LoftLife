"""Draw the contents page: what is on each page of the blueprint set.

Page 1 is the cover and page 2 is this page, so the building pages start at 3.
"""

from PIL import Image, ImageDraw, ImageFont

W, H = 1060, 1720
BG = (255, 255, 255)
INK = (38, 40, 46)
GREY = (90, 92, 100)
FAINT = (150, 146, 136)
LINE = (206, 202, 194)

LEFT = 80
RIGHT = 980

SECTIONS = [
    ("THE BUILDING", [
        ("The whole building: every floor, wing and room", 3),
        ("The lift car: 11 x 6, cap 10", 4),
    ]),
    ("FLOORS", [
        ("LL, the Lower Level", 5),
        ("L1, Level 1", 6),
        ("L2, Level 2", 7),
        ("L3 to L9 on one sheet: 20 rooms a floor", 8),
        ("L3", 9),
        ("L4", 10),
        ("L5", 11),
        ("L6", 12),
        ("L7", 13),
        ("L8", 14),
        ("L9", 15),
        ("The roof", 16),
    ]),
    ("WINGS", [
        ("West wing, L1", 17),
        ("East wing, L1", 18),
        ("West wing, L2", 19),
        ("East wing, L2", 20),
        ("North wing, L2", 21),
    ]),
    ("BACK HALLS", [
        ("West back hall, L1", 22),
        ("East back hall, L1", 23),
        ("West back hall, L2", 24),
        ("East back hall, L2", 25),
    ]),
    ("ROOMS", [
        ("The loft room: one form for 20 rooms a floor", 26),
        ("The shop room: one form for 14 shops", 27),
        ("The big shop room: shops 4, 9 and 14", 28),
    ]),
]


def font(size, bold=False):
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default(size)


def draw_page():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    d.text((LEFT, 150), "THE PROMENADE", font=font(15, True), fill=FAINT)
    d.text((LEFT, 180), "CONTENTS", font=font(58, True), fill=INK)
    d.line([LEFT, 268, LEFT + 160, 268], fill=INK, width=5)

    y = 330
    for title, rows in SECTIONS:
        d.text((LEFT, y), title, font=font(15, True), fill=FAINT)
        y += 34
        d.line([LEFT, y, RIGHT, y], fill=LINE, width=1)
        y += 12
        for name, page in rows:
            d.text((LEFT, y), name, font=font(19), fill=GREY)
            d.text((RIGHT, y), str(page), font=font(19, True), fill=INK)
            w = d.textlength(name, font=font(19))
            x = LEFT + w + 10
            while x < RIGHT - 34:
                d.text((x, y + 4), ".", font=font(19), fill=LINE)
                x += 12
            y += 34
        y += 26

    d.text((LEFT, 1560), "Page 1 is this set's cover. Page 2 is this contents page.",
           font=font(17), fill=FAINT)

    path = "files/the-promenade-contents-v1.png"
    img.save(path)
    print("saved", path, img.size)


draw_page()
