"""Draw the room pages for The Promenade.

One page per room: 17 shop pages (all the default room) and the lift car page.
Same design as every other page: title, plan, notes, ALL THE FACTS, legend, scale.
"""

from PIL import Image, ImageDraw, ImageFont

from plan_facts import draw_facts

W = 1060
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
BG = (255, 255, 255)
ACCENT = (176, 92, 58)
F_FLOOR = (250, 247, 240)
F_BENCH = (226, 205, 176)
F_DOOR = (186, 160, 126)
F_LAMP = (250, 238, 196)
MARK = (60, 64, 72)


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


def new_page(title, sub, height):
    img = Image.new("RGB", (W, height), BG)
    d = ImageDraw.Draw(img)
    d.text((130, 46), title, font=font(30, True), fill=INK)
    for i, line in enumerate(sub):
        d.text((130, 92 + i * 26), line, font=font(17), fill=GREY)
    d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")
    return img, d


def marker(d, x, y, n):
    r = 12
    d.ellipse([x - r, y - r, x + r, y + r], fill=BG, outline=MARK, width=2)
    d.text((x, y - 1), str(n), font=font(15), fill=MARK, anchor="mm")


def key_list(d, items, y0, step=34, x=130):
    for i, text in enumerate(items, start=1):
        d.text((x, y0 + (i - 1) * step), "%d  %s" % (i, text), font=font(16), fill=INK)


def legend(d, items, y):
    sw = 22
    x = 130
    for name, col in items:
        d.rectangle([x, y, x + sw, y + sw], fill=col, outline=(120, 120, 126), width=2)
        d.text((x + sw + 9, y + 3), name, font=font(14), fill=INK)
        x += sw + 12 + d.textlength(name, font=font(14)) + 22


def scale_bar(d, x, y, scale, units=5):
    d.line([x, y, x + units * scale, y], fill=INK, width=3)
    d.line([x, y - 6, x, y + 6], fill=INK, width=3)
    d.line([x + units * scale, y - 6, x + units * scale, y + 6], fill=INK, width=3)
    d.text((x + units * scale + 12, y - 10), "%d units" % units, font=font(15), fill=INK)


# ------------------------------------------------------------- shop pages
SHOP_COUNT = 17
S = 46
OX, OY = 254, 250


def sx(u):
    return OX + u * S


def sy(v):
    return OY + v * S


def shop_page(n):
    img, d = new_page(
        "THE PROMENADE  -  SHOP %d" % n,
        ["Default shop room, 12 x 10. The door on the LL puts the player in here.",
         "Shop %d of %d. Still the default room: add the name and the colour later." % (n, SHOP_COUNT)],
        1370,
    )

    def sbox(x0, y0, x1, y1, fill=None, outline=None, width=2):
        d.rectangle([sx(x0), sy(y0), sx(x1), sy(y1)], fill=fill, outline=outline, width=width)

    sbox(0, 0, 12, 10, fill=F_FLOOR, outline=WALL, width=6)

    # shelves on the three back walls
    sbox(0.4, 0.4, 11.6, 1.9, fill=F_BENCH, outline=(186, 162, 132), width=1)
    sbox(0.4, 1.9, 1.9, 7.0, fill=F_BENCH, outline=(186, 162, 132), width=1)
    sbox(10.1, 1.9, 11.6, 7.0, fill=F_BENCH, outline=(186, 162, 132), width=1)

    # counter
    sbox(3, 5.4, 9, 7.4, fill=(214, 196, 170), outline=(160, 136, 108), width=3)

    # sign on the back wall
    sbox(4, 2.6, 8, 3.6, fill=(226, 216, 196), outline=(160, 136, 108), width=2)

    # lamps
    for lxs in (4, 8):
        d.ellipse([sx(lxs) - 9, sy(4.6) - 9, sx(lxs) + 9, sy(4.6) + 9],
                  fill=F_LAMP, outline=(206, 190, 140), width=1)

    # mall door, 4 wide, in the middle of the south wall
    sbox(4, 9.6, 8, 10.4, fill=F_DOOR, outline=(140, 118, 88), width=2)
    # back door, 3 wide, on the east wall
    sbox(11.5, 7.6, 12.5, 9.4, fill=F_DOOR, outline=(140, 118, 88), width=2)

    marker(d, sx(6), sy(11.1), 1)
    marker(d, sx(6), sy(6.4), 2)
    marker(d, sx(6), sy(1.1), 3)
    marker(d, sx(6), sy(3.1), 4)
    marker(d, sx(6), sy(4.6), 5)
    marker(d, sx(13.3), sy(8.5), 6)

    key_list(d, [
        "Mall door, 4 wide. A trigger to the LL",
        "Counter, 6 x 2. The shopkeeper stands here",
        "Shelves, 3 runs on the back walls",
        "Sign, 4 x 1. Same words as the sign outside",
        "Two lamps. The room is never dark",
        "Back door, 3 wide. Staff way out",
    ], 790)

    y = draw_facts(d, 130, 1030, [
        ("Level", "LL"),
        ("Size", "12 x 10 units, 120 square units"),
        ("Capacity", "18 players, 6.6 square units each"),
        ("Door", "4 wide, in the south wall. A trigger to the LL"),
        ("Back door", "3 wide, in the east wall. Staff way out"),
        ("Inside", "Counter, 3 shelf runs, a sign, 2 lamps"),
        ("Cost", "In the LL cost"),
    ])

    legend(d, [("Wall", WALL), ("Door", F_DOOR), ("Counter", (214, 196, 170)),
               ("Shelf", F_BENCH), ("Lamp", F_LAMP)], y + 24)
    scale_bar(d, 130, y + 76, S)

    img.save("files/the-promenade-shop-%02d.png" % n)


for shop_n in range(1, SHOP_COUNT + 1):
    shop_page(shop_n)
print("saved %d shop pages" % SHOP_COUNT)


# ------------------------------------------------------------ lift car room
S = 60
OX, OY = 110, 250
img, d = new_page(
    "THE PROMENADE  -  LIFT CAR ROOM",
    ["A car is a room that moves. It is 11 x 6, and it holds 10 players.",
     "The same car serves every floor. Build it once."],
    950,
)


def lx(u):
    return OX + u * S


def ly(v):
    return OY + v * S


def lbox(x0, y0, x1, y1, fill=None, outline=None, width=2):
    d.rectangle([lx(x0), ly(y0), lx(x1), ly(y1)], fill=fill, outline=outline, width=width)


lbox(0, 0, 11, 6, fill=(246, 248, 251), outline=WALL, width=6)

# door, 3 wide, in the middle of the south wall
d.rectangle([lx(4), ly(5.55), lx(7), ly(6.6)], fill=BG)
lbox(4, 5.5, 7, 6.3, fill=F_DOOR, outline=(140, 118, 88), width=2)

# ceiling light
lbox(4.5, 0.5, 6.5, 1.4, fill=F_LAMP, outline=(206, 190, 140), width=2)

# control panel on the east wall
lbox(10.2, 2.3, 10.8, 3.7, fill=ACCENT, outline=(140, 70, 42), width=2)

# 10 standing spots, 2 rows of 5
for row_y in (2.6, 4.3):
    for i in range(5):
        cxs = 1.5 + i * 1.9
        d.ellipse([lx(cxs) - 15, ly(row_y) - 15, lx(cxs) + 15, ly(row_y) + 15],
                  fill=(198, 210, 226), outline=(120, 136, 158), width=2)

marker(d, lx(5.5), ly(7.0), 1)
marker(d, lx(10.5), ly(1.5), 2)
marker(d, lx(7.4), ly(0.95), 3)
marker(d, lx(1.5), ly(3.45), 4)

key_list(d, [
    "Door, 3 wide. Always the same spot on the wall",
    "Control panel. Players pick a floor here",
    "Ceiling light. The car is never dark",
    "10 standing spots. A full car leaves 10 behind",
], 700)

for i, line in enumerate([
    "4 cars = 40 players per trip. 250 players = 6 and a quarter car loads.",
    "Keep the floor in front of the car doors clear, or the queue blocks the walk.",
]):
    d.text((130, 850 + i * 28), line, font=font(16), fill=GREY)

scale_bar(d, 130, 920, S)
img.save("files/the-promenade-lift-car-room-v4.png")
print("saved lift car room", img.size)
