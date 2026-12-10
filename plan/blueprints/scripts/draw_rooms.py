"""Draw the shop room forms for The Promenade.

Two pages, not one page per shop. Shops that are the same (twins) share one
form, the same way the lift car page covers every car in the building.

  the-promenade-shop-room-v1.png       default form, 12 x 10, cap 18, 14 shops
  the-promenade-shop-room-big-v1.png   big form, 16 x 10, cap 24, 3 shops

Black and white, walls and doors only, no furniture.
"""

from PIL import Image, ImageDraw, ImageFont

from plan_facts import draw_facts

W = 1060
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
BG = (255, 255, 255)
F_FLOOR = (253, 251, 246)

S = 46
OX, OY = 254, 250
PAGE_MID = 530              # the room is centred on this x
DEPTH = 10.0
BACK_DOOR = (5.5, 8.5)      # 3 wide, in the east wall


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


def shop_form(big):
    width = 16.0 if big else 12.0
    area = int(width * DEPTH)
    cap = int(area / 6.6)               # the same rule as the lift car
    mall_w = 8.0 if big else 4.0
    mall_a = width / 2.0 - mall_w / 2.0
    mall_b = mall_a + mall_w
    ox = PAGE_MID - width * S / 2.0

    shops = "4, 9, 14" if big else "1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 15, 16, 17"
    count = 3 if big else 14

    img = Image.new("RGB", (W, 1330), BG)
    d = ImageDraw.Draw(img)

    d.text((130, 46), "THE PROMENADE  -  " + ("BIG SHOP ROOM" if big else "SHOP ROOM"),
           font=font(30, True), fill=INK)
    d.text((130, 92), "The %s shop form: %d x 10, cap %d. One page for %d shops."
           % ("big" if big else "default", int(width), cap, count), font=font(17), fill=GREY)
    d.text((130, 118), "Mall door %d wide%s, centred in the south wall. Back door 3 wide, in the east wall."
           % (int(mall_w), " double" if big else ""), font=font(17), fill=GREY)
    d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

    box(d, ox, 0, 0, width, DEPTH, fill=F_FLOOR, outline=WALL, width=6)

    if big:
        door_south_double(d, ox, mall_a, mall_b, DEPTH)
    else:
        door_south(d, ox, mall_a, mall_b, DEPTH)
    door_east(d, ox, BACK_DOOR[0], BACK_DOOR[1], width)

    d.text((PAGE_MID, sy(4.4)), "SHOP  %d x 10" % int(width), font=font(20, True),
           fill=(150, 146, 136), anchor="mm")
    d.text((PAGE_MID, sy(5.8)), "CAP %d" % cap, font=font(15, True), fill=(150, 146, 136), anchor="mm")

    notes = [
        "The room is %d x 10, %d square units." % (int(width), area),
        "It is one form, not one page per shop: the %d twins share this page." % count,
        "Mall door %d wide%s, centred in the south wall. It is a trigger to the LL."
        % (int(mall_w), " double" if big else ""),
        "Back door 3 wide, in the east wall. It is the staff way out.",
        "No furniture on this page. The counter, the shelves and the sign go on the floor plan.",
    ]
    y = 780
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
        ("Used by", "Shops %s" % shops),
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

    name = "the-promenade-shop-room-big-v1.png" if big else "the-promenade-shop-room-v1.png"
    img.save("files/" + name)


shop_form(big=False)
shop_form(big=True)
print("saved the two shop room forms")
