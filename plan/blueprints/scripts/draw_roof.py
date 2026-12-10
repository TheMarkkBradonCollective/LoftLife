"""Draw the roof: the top floor of The Promenade.

The roof covers the loft rooms below, so the space up there is wider than the
floors under it: 92 x 80 open floor. No rooms on the roof.
Lifts 5 to 8 are on the north wall. Lifts 1 to 4 are on the south wall.
"""

from PIL import Image, ImageDraw, ImageFont

from plan_facts import draw_facts

S = 9.5
OX, OY = 110, 260
W, H = 1000, 1620

BG = (255, 255, 255)
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
F_OPEN = (253, 251, 246)
LIFT = (70, 84, 104)

LIFT_X = [26.5, 39.5, 52.5, 65.5]   # core positions 20.5 to 59.5, +6 for the roof overhang


def px(u):
    return OX + u * S


def py(v):
    return OY + v * S


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


def rect(d, x0, y0, x1, y1, fill=None, outline=None, width=2):
    d.rectangle([px(x0), py(y0), px(x1), py(y1)], fill=fill, outline=outline, width=width)


def label(d, x, y, text, size=14, bold=False, fill=INK):
    d.text((px(x), py(y)), text, font=font(size, bold), fill=fill, anchor="mm")


def lift_north(d, c):
    half = 2.0
    rect(d, c - half, -0.7, c + half, 0.7, fill=F_OPEN, outline=LIFT, width=2)
    d.line([px(c - half), py(1.1), px(c - 0.25), py(1.1)], fill=LIFT, width=3)
    d.line([px(c + 0.25), py(1.1), px(c + half), py(1.1)], fill=LIFT, width=3)


def lift_south(d, c):
    half = 2.0
    rect(d, c - half, 79.3, c + half, 80.7, fill=F_OPEN, outline=LIFT, width=2)
    d.line([px(c - half), py(78.9), px(c - 0.25), py(78.9)], fill=LIFT, width=3)
    d.line([px(c + 0.25), py(78.9), px(c + half), py(78.9)], fill=LIFT, width=3)


img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

d.text((OX, 48), "THE PROMENADE  -  ROOF (R)", font=font(30, True), fill=INK)
d.text((OX, 94), "The top floor. The roof covers the loft rooms below, so the space up there is",
       font=font(17), fill=GREY)
d.text((OX, 120), "wider than the floors under it: 92 x 80, open. No rooms on the roof.",
       font=font(17), fill=GREY)
d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

rect(d, 0, 0, 92, 80, fill=F_OPEN)
rect(d, 0, 0, 92, 80, outline=WALL, width=5)

for c in LIFT_X:
    lift_north(d, c)
    lift_south(d, c)

d.text((px(46), py(-7.6)), "NORTH", font=font(19, True), fill=INK, anchor="mm")
d.line([px(46), py(-6.2), px(46), py(-5.0)], fill=INK, width=3)
d.polygon([(px(46), py(-4.7)), (px(45.1), py(-5.9)), (px(46.9), py(-5.9))], fill=INK)

label(d, 46, 40, "OPEN ROOF (R)  92 x 80", size=15, bold=True, fill=(150, 146, 136))
label(d, 46, 44, "CAP 1,110  -  NO ROOMS UP HERE", size=12, bold=True, fill=(150, 146, 136))

label(d, 46, 8.4, "ELEVATORS 5-8  -  L3 TO L9 ONLY, AND THE ROOF", size=11, bold=True, fill=LIFT)
for i, c in enumerate(LIFT_X, start=5):
    label(d, c, 4.2, "E%d" % i, size=10, bold=True, fill=LIFT)
label(d, 46, 71.6, "ELEVATORS 1-4  -  LL TO ROOF", size=11, bold=True, fill=LIFT)
for i, c in enumerate(LIFT_X, start=1):
    label(d, c, 76.4, "E%d" % i, size=10, bold=True, fill=LIFT)

notes = [
    "The roof (R) is the top floor: 92 x 80 of open floor.",
    "It covers the loft rooms below, which is why it is wider than L3 to L9.",
    "There are no rooms and no shop doors on the roof.",
    "The lifts sit over the same shafts: 20.5 to 59.5 in the core, 26.5 to 65.5 here.",
    "Elevators 5 to 8: north wall. L3 to L9 only, and the roof.",
    "Elevators 1 to 4: south wall. They come up from the LL to the roof.",
    "Cap 1,110. No lounge island.",
]
y = 1050
for line in notes:
    d.text((OX, y), line, font=font(16), fill=GREY)
    y += 29

y = draw_facts(d, OX, y + 10, [
    ("Level", "Roof (R)"),
    ("Size", "92 x 80 units"),
    ("Capacity", "1,110 players"),
    ("Rooms", "None. No shop doors on the roof"),
    ("Lifts", "E1 to E4 south, LL to roof. E5 to E8 north, L3 to L9"),
    ("Lift car", "10 players per car"),
    ("Cost", "38,000 G"),
], width=740)

ly = y + 22
sw = 24
items = [("Wall", WALL), ("Lift doors", (214, 222, 232))]
x = OX
for name, col in items:
    d.rectangle([x, ly, x + sw, ly + sw], fill=col, outline=(120, 120, 126), width=2)
    d.text((x + sw + 9, ly + 4), name, font=font(15), fill=INK)
    x += sw + 12 + d.textlength(name, font=font(15)) + 24

sy = ly + 54
d.line([OX, sy, OX + 10 * S, sy], fill=INK, width=3)
d.line([OX, sy - 6, OX, sy + 6], fill=INK, width=3)
d.line([OX + 10 * S, sy - 6, OX + 10 * S, sy + 6], fill=INK, width=3)
d.text((OX + 10 * S + 12, sy - 10), "10 units", font=font(16), fill=INK)

img.save("files/the-promenade-roof-plan-v4.png")
print("saved roof", img.size)
