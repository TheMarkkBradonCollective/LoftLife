"""Draw the shop pages for The Promenade.

17 pages, one per shop. Same design as every other page: black and white,
walls and doors only, no furniture.
"""

from PIL import Image, ImageDraw, ImageFont

from plan_facts import draw_facts

W = 1060
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
BG = (255, 255, 255)
F_FLOOR = (253, 251, 246)

SHOP_COUNT = 17
S = 46
OX, OY = 254, 250

WIDTH, DEPTH = 12.0, 10.0
MALL_DOOR = (4.0, 8.0)      # 4 wide, centred in the south wall
BACK_DOOR = (5.5, 8.5)      # 3 wide, in the east wall


def sx(u):
    return OX + u * S


def sy(v):
    return OY + v * S


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


def box(d, x0, y0, x1, y1, fill=None, outline=None, width=2):
    d.rectangle([sx(x0), sy(y0), sx(x1), sy(y1)], fill=fill, outline=outline, width=width)


def door_south(d, a, b, v=10.0):
    """A gap in the south wall, one leaf and a swing arc into the room."""
    w = b - a
    d.rectangle([sx(a), sy(v - 0.35), sx(b), sy(v + 0.35)], fill=BG)
    d.line([sx(a), sy(v), sx(a), sy(v - w)], fill=INK, width=2)
    d.arc([sx(a - w), sy(v - w), sx(a + w), sy(v + w)], 270, 360, fill=INK, width=2)


def door_east(d, a, b, u=12.0):
    """A gap in the east wall, one leaf and a swing arc into the room."""
    w = b - a
    d.rectangle([sx(u - 0.35), sy(a), sx(u + 0.35), sy(b)], fill=BG)
    d.line([sx(u), sy(b), sx(u - w), sy(b)], fill=INK, width=2)
    d.arc([sx(u - w), sy(b - w), sx(u + w), sy(b + w)], 180, 270, fill=INK, width=2)


def shop_page(n):
    img = Image.new("RGB", (W, 1330), BG)
    d = ImageDraw.Draw(img)

    d.text((130, 46), "THE PROMENADE  -  SHOP %d" % n, font=font(30, True), fill=INK)
    d.text((130, 92), "Default shop room, 12 x 10. The door on the LL puts the player in here.",
           font=font(17), fill=GREY)
    d.text((130, 118), "Shop %d of %d. Still the default room: add the name and the colour later."
           % (n, SHOP_COUNT), font=font(17), fill=GREY)
    d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

    box(d, 0, 0, WIDTH, DEPTH, fill=F_FLOOR, outline=WALL, width=6)

    door_south(d, MALL_DOOR[0], MALL_DOOR[1], DEPTH)
    door_east(d, BACK_DOOR[0], BACK_DOOR[1], WIDTH)

    d.text((sx(6), sy(3.4)), "SHOP  12 x 10", font=font(20, True), fill=(150, 146, 136), anchor="mm")
    d.text((sx(6), sy(4.8)), "CAP 18", font=font(15, True), fill=(150, 146, 136), anchor="mm")

    notes = [
        "The room is 12 x 10, 120 square units.",
        "The mall door is 4 wide and centred in the south wall. It is a trigger to the LL.",
        "The back door is 3 wide, in the east wall. It is the staff way out.",
        "No furniture on this page. The counter, the shelves and the sign go on the floor plan.",
        "Cap 18 players, at the same 6.6 square units each as the lift car.",
    ]
    y = 790
    for line in notes:
        d.text((130, y), line, font=font(15), fill=GREY)
        y += 26

    y = draw_facts(d, 130, y + 14, [
        ("Level", "LL"),
        ("Size", "12 x 10 units, 120 square units"),
        ("Capacity", "18 players, 6.6 square units each"),
        ("Mall door", "4 wide, centred in the south wall. A trigger to the LL"),
        ("Back door", "3 wide, in the east wall. Staff way out"),
        ("Furniture", "None on this page. On the floor plan"),
        ("Cost", "In the LL cost"),
    ])

    ly = y + 24
    x = 130
    for name, col in [("Wall", WALL), ("Door", INK)]:
        d.rectangle([x, ly, x + 22, ly + 22], fill=col, outline=(120, 120, 126), width=2)
        d.text((x + 31, ly + 3), name, font=font(14), fill=INK)
        x += 22 + 12 + d.textlength(name, font=font(14)) + 22

    syv = ly + 52
    d.line([130, syv, 130 + 5 * S, syv], fill=INK, width=3)
    d.line([130, syv - 6, 130, syv + 6], fill=INK, width=3)
    d.line([130 + 5 * S, syv - 6, 130 + 5 * S, syv + 6], fill=INK, width=3)
    d.text((130 + 5 * S + 12, syv - 10), "5 units", font=font(15), fill=INK)

    img.save("files/the-promenade-shop-%02d.png" % n)


for shop_n in range(1, SHOP_COUNT + 1):
    shop_page(shop_n)
print("saved %d shop pages" % SHOP_COUNT)
