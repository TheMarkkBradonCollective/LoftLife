"""Draw the shop pages for The Promenade.

17 pages, one per shop. Same design as every other page: black and white,
walls and doors only, no furniture.

Shops 4, 9 and 14 are the big shops on the centre of the north, west and east
walls. They get a bigger room: 16 x 10, cap 24, and an 8-wide double door.
The other 14 shops are the default room: 12 x 10, cap 18, 4-wide door.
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
BIG_SHOPS = (4, 9, 14)

S = 46
OX, OY = 254, 250
PAGE_MID = 530              # the room is centred on this x
DEPTH = 10.0

DEFAULT_SIZE = (12.0, 10.0)  # default shop
BIG_SIZE = (16.0, 10.0)      # shops 4, 9 and 14
BACK_DOOR = (5.5, 8.5)       # 3 wide, in the east wall


def sx(u, ox):
    return ox + u * S


def sy(v):
    return OY + v * S


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


def box(d, ox, x0, y0, x1, y1, fill=None, outline=None, width=2):
    d.rectangle([sx(x0, ox), sy(y0), sx(x1, ox), sy(y1)], fill=fill, outline=outline, width=width)


def door_south(d, ox, a, b, v):
    """A gap in the south wall, one leaf and a swing arc into the room."""
    w = b - a
    d.rectangle([sx(a, ox), sy(v - 0.35), sx(b, ox), sy(v + 0.35)], fill=BG)
    d.line([sx(a, ox), sy(v), sx(a, ox), sy(v - w)], fill=INK, width=2)
    d.arc([sx(a - w, ox), sy(v - w), sx(a + w, ox), sy(v + w)], 270, 360, fill=INK, width=2)


def door_south_double(d, ox, a, b, v):
    """A gap in the south wall, two leaves and two swing arcs into the room."""
    leaf = (b - a) / 2.0
    d.rectangle([sx(a, ox), sy(v - 0.35), sx(b, ox), sy(v + 0.35)], fill=BG)
    # left leaf: hinge at a, swings right into the room
    d.line([sx(a, ox), sy(v), sx(a, ox), sy(v - leaf)], fill=INK, width=2)
    d.arc([sx(a - leaf, ox), sy(v - leaf), sx(a + leaf, ox), sy(v + leaf)],
          270, 360, fill=INK, width=2)
    # right leaf: hinge at b, swings left into the room
    d.line([sx(b, ox), sy(v), sx(b, ox), sy(v - leaf)], fill=INK, width=2)
    d.arc([sx(b - leaf, ox), sy(v - leaf), sx(b + leaf, ox), sy(v + leaf)],
          180, 270, fill=INK, width=2)


def door_east(d, ox, a, b, u):
    """A gap in the east wall, one leaf and a swing arc into the room."""
    w = b - a
    d.rectangle([sx(u - 0.35, ox), sy(a), sx(u + 0.35, ox), sy(b)], fill=BG)
    d.line([sx(u, ox), sy(b), sx(u - w, ox), sy(b)], fill=INK, width=2)
    d.arc([sx(u - w, ox), sy(b - w), sx(u + w, ox), sy(b + w)], 180, 270, fill=INK, width=2)


def shop_page(n):
    big = n in BIG_SHOPS
    width, depth = BIG_SIZE if big else DEFAULT_SIZE
    ox = PAGE_MID - width * S / 2.0
    area = int(width * depth)
    cap = int(area / 6.6)               # same rule as the lift car
    mall_w = 8.0 if big else 4.0
    mall_a = width / 2.0 - mall_w / 2.0
    mall_b = mall_a + mall_w

    img = Image.new("RGB", (W, 1330), BG)
    d = ImageDraw.Draw(img)

    d.text((130, 46), "THE PROMENADE  -  SHOP %d" % n, font=font(30, True), fill=INK)
    if big:
        d.text((130, 92), "Big shop room, 16 x 10. Double door on the LL. The door puts the player in here.",
               font=font(17), fill=GREY)
    else:
        d.text((130, 92), "Default shop room, 12 x 10. The door on the LL puts the player in here.",
               font=font(17), fill=GREY)
    d.text((130, 118), "Shop %d of %d. Still a default room: add the name and the colour later."
           % (n, SHOP_COUNT), font=font(17), fill=GREY)
    d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

    box(d, ox, 0, 0, width, depth, fill=F_FLOOR, outline=WALL, width=6)

    if big:
        door_south_double(d, ox, mall_a, mall_b, depth)
    else:
        door_south(d, ox, mall_a, mall_b, depth)
    door_east(d, ox, BACK_DOOR[0], BACK_DOOR[1], width)

    d.text((PAGE_MID, sy(4.4)), "SHOP  %d x 10" % int(width), font=font(20, True),
           fill=(150, 146, 136), anchor="mm")
    d.text((PAGE_MID, sy(5.8)), "CAP %d" % cap, font=font(15, True), fill=(150, 146, 136), anchor="mm")

    notes = [
        "The room is %d x 10, %d square units." % (int(width), area),
        "The mall door is %d wide%s, centred in the south wall. It is a trigger to the LL."
        % (int(mall_w), " double" if big else ""),
        "The back door is 3 wide, in the east wall. It is the staff way out.",
        "No furniture on this page. The counter, the shelves and the sign go on the floor plan.",
        "Cap %d players, at the same 6.6 square units each as the lift car." % cap,
    ]
    y = 790
    for line in notes:
        d.text((130, y), line, font=font(15), fill=GREY)
        y += 26

    y = draw_facts(d, 130, y + 14, [
        ("Level", "LL"),
        ("Size", "%d x 10 units, %d square units" % (int(width), area)),
        ("Capacity", "%d players, 6.6 square units each" % cap),
        ("Mall door", "%d wide%s, centred in the south wall. A trigger to the LL"
         % (int(mall_w), " double" if big else "")),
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
