"""Draw the Lower Level (LL) floor plan for The Promenade.

Scale: 1 game unit = 10 pixels. Room is 80 x 80 units.
North is the top. Only what the player sees: shop fronts round the edge,
4 lift car rooms on the south wall, a lounge island in the middle.
"""

import sys

from PIL import Image, ImageDraw, ImageFont

from door_std import SINGLE_W, single_text
from plan_facts import draw_facts

# This page draws the LL only. Level 1 has its own script: draw_l1.py.
FLOOR = "LL"
G = False

S = 10
OX, OY = 130, 240
W, H = 1060, 1720

BG = (255, 255, 255)
INK = (38, 40, 46)
WALL = (44, 47, 55)

F_FRONT = (224, 216, 202)
F_OPEN = (253, 251, 246)
F_BANK = (201, 213, 228)
F_CAR = (150, 171, 198)
F_BENCH = (226, 205, 176)
F_LOUNGE = (236, 226, 208)
F_GLASS = (203, 219, 232)
F_WATER = (182, 212, 230)
F_DOOR = (186, 160, 126)
ACCENT = (176, 92, 58)
GREY = (90, 92, 100)

FONT_REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def px(u):
    return OX + u * S


def py(v):
    return OY + v * S


def font(size, bold=False):
    path = FONT_BOLD if bold else FONT_REG
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default(size)


def box(d, x0, y0, x1, y1, fill=None, outline=None, width=2):
    d.rectangle([px(x0), py(y0), px(x1), py(y1)], fill=fill, outline=outline, width=width)


def label(d, x, y, text, size=14, bold=False, fill=INK):
    d.text((px(x), py(y)), text, font=font(size, bold), fill=fill, anchor="mm")


def run_h(d, y, x0, x1, doors):
    cur = x0
    for c, w in sorted(doors):
        a, b = c - w / 2.0, c + w / 2.0
        if a > cur:
            d.line([px(cur), py(y), px(a), py(y)], fill=WALL, width=4)
        cur = b
    if cur < x1:
        d.line([px(cur), py(y), px(x1), py(y)], fill=WALL, width=4)


def run_v(d, x, y0, y1, doors):
    cur = y0
    for c, w in sorted(doors):
        a, b = c - w / 2.0, c + w / 2.0
        if a > cur:
            d.line([px(x), py(cur), px(x), py(a)], fill=WALL, width=4)
        cur = b
    if cur < y1:
        d.line([px(x), py(cur), px(x), py(y1)], fill=WALL, width=4)


def door_h(d, c, w, y, into):
    """Door in a horizontal wall at y. into=+1 swings into the room (+y)."""
    hinge = c - w / 2.0
    d.line([px(hinge), py(y), px(hinge), py(y + into * w)], fill=INK, width=2)
    bb = [px(hinge - w), py(y - w), px(hinge + w), py(y + w)]
    if into > 0:
        d.arc(bb, 0, 90, fill=INK, width=2)
    else:
        d.arc(bb, 270, 360, fill=INK, width=2)


def door_v(d, c, w, x, into):
    """Door in a vertical wall at x. into=+1 swings into the room (+x)."""
    hinge = c - w / 2.0
    d.line([px(x), py(hinge), px(x + into * w), py(hinge)], fill=INK, width=2)
    bb = [px(x - w), py(hinge - w), px(x + w), py(hinge + w)]
    if into > 0:
        d.arc(bb, 0, 90, fill=INK, width=2)
    else:
        d.arc(bb, 90, 180, fill=INK, width=2)


def double_door_h(d, c, w, y, into):
    """Two leaves in a horizontal wall at y, opening centred c."""
    half = w / 2.0
    arcs = [(0, 90), (90, 180)] if into > 0 else [(270, 360), (180, 270)]
    for hinge, (a0, a1) in zip((c - half, c + half), arcs):
        d.line([px(hinge), py(y), px(hinge), py(y + into * half)], fill=INK, width=2)
        d.arc([px(hinge - half), py(y - half), px(hinge + half), py(y + half)],
              a0, a1, fill=INK, width=2)


def double_door_v(d, c, w, x, into):
    """Two leaves in a vertical wall at x, opening centred c."""
    half = w / 2.0
    arcs = [(0, 90), (270, 360)] if into > 0 else [(90, 180), (180, 270)]
    for hinge, (a0, a1) in zip((c - half, c + half), arcs):
        d.line([px(x), py(hinge), px(x + into * half), py(hinge)], fill=INK, width=2)
        d.arc([px(x - half), py(hinge - half), px(x + half), py(hinge + half)],
              a0, a1, fill=INK, width=2)


img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

# --- title -------------------------------------------------------------
TITLE = "THE PROMENADE  -  GROUND FLOOR (L1)" if G else "THE PROMENADE  -  LOWER LEVEL (LL)"
SUB2 = ("a lounge island in the middle, and the main entrance at the top. Cap 250 players."
        if G else
        "open floor in the middle. Cap 250 players. No stairs, no back rooms.")
d.text((OX, 46), TITLE, font=font(30, True), fill=INK)
d.text((OX, 92), "One room, 80 x 80. Shops on the four walls, 4 lift doors on the south wall,",
       font=font(17), fill=GREY)
d.text((OX, 118), SUB2, font=font(17), fill=GREY)
d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

# --- room and shop bands ----------------------------------------------
box(d, 0, 0, 80, 80, fill=F_OPEN)
# One wall line only: the outer wall. Every door sits in it.
box(d, 0, 0, 80, 80, outline=WALL, width=5)

# --- shop fronts ------------------------------------------------------
# Numbers follow the sketch: 1 at the bottom, 2-6 up the left side,
# 7-11 up the right side, 12-16 across the top, right to left.
# (slot, number). L1 drops 14: the main entrance takes that front.
TOP_SLOTS = [(0, 16), (1, 15), (2, 14), (3, 13), (4, 12)]
if G:
    TOP_SLOTS = [(0, 16), (1, 15), (3, 13), (4, 12)]
WEST_NUMS = [6, 5, 4, 3, 2]
EAST_NUMS = [11, 10, 9, 8, 7]
SIDE_Y = [6, 19.6, 33.2, 46.8, 60.4, 74]
DOOR_W = SINGLE_W      # the single door standard: 0.90 m

shops = []  # (number, x0, y0, x1, y1)
for i, n in TOP_SLOTS:
    shops.append((n, i * 16.0, 0, (i + 1) * 16.0, 6))
for i, n in enumerate(WEST_NUMS):
    shops.append((n, 0, SIDE_Y[i], 6, SIDE_Y[i + 1]))
for i, n in enumerate(EAST_NUMS):
    shops.append((n, 74, SIDE_Y[i], 80, SIDE_Y[i + 1]))
shops.append((1, 0, 74, 14, 80))
shops.append((17, 66, 74, 80, 80))

# Corner shops: the door sits off-centre, away from the corner, so the whole
# door opens onto clear floor and not onto the side band.
DOOR_AT = {16: 11.0, 12: 69.0, 1: 10.0, 17: 70.0}

# The centre shop on the north, west and east walls is a bigger shop, so it
# gets a double door, 4 wide.
DOUBLE_SHOPS = {4, 9, 14}
DOUBLE_W = 4.0

doors = {"n": [], "s": [], "e": [], "w": []}
for n, x0, y0, x1, y1 in shops:
    cxs = DOOR_AT.get(n, (x0 + x1) / 2.0)
    cys = (y0 + y1) / 2.0
    w = DOUBLE_W if n in DOUBLE_SHOPS else DOOR_W
    if y1 == 6:
        doors["n"].append((cxs, w))
    elif y0 == 74:
        doors["s"].append((cxs, w))
    elif x1 == 6:
        doors["w"].append((cys, w))
    else:
        doors["e"].append((cys, w))

# shop numbers, on the outer edge of each band
for n, x0, y0, x1, y1 in shops:
    cxs, cys = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    if y1 == 6:
        label(d, cxs, 5.4, str(n), size=11, bold=True, fill=(96, 84, 68))
    elif y0 == 74:
        label(d, cxs, 74.6, str(n), size=11, bold=True, fill=(96, 84, 68))
    elif x1 == 6:
        label(d, 5.4, cys, str(n), size=11, bold=True, fill=(96, 84, 68))
    else:
        label(d, 74.6, cys, str(n), size=11, bold=True, fill=(96, 84, 68))

# --- 4 lift doors in the south wall line ------------------------------
# No car boxes and no bay. A lift door is a door in the wall, like a shop door.
LIFT_DOORS = [20.5, 33.5, 46.5, 59.5]

# --- main entrance on the north wall (L1 only) -------------------------
if G:
    box(d, 32, 0, 48, 6, fill=F_FRONT)
    box(d, 33.4, 1.2, 46.6, 3.4, fill=(52, 56, 64))
    d.text((px(40), py(2.3)), "THE PROMENADE", font=font(15, True), fill=(250, 250, 252), anchor="mm")
    box(d, 34, 6.2, 46, 10.4, fill=(233, 227, 215))          # mat, inside the doors
    for i in range(4):
        x0 = 34.2 + i * 2.9
        box(d, x0, 4.9, x0 + 2.6, 6.3, fill=F_GLASS, outline=(120, 140, 160), width=2)

# --- shop front walls, with doorways ----------------------------------
north_doorways = [(c, DOOR_W) for c in doors["n"]]
if G:
    north_doorways.append((40.0, 12.0))
# No inner wall line. The doors sit in the outer wall, so there is no back
# line behind them to build by mistake.

# the 4 lift doors, drawn like the shop doors
# lift doors are double sliding doors: two leaves with a gap in the middle
for cxs in LIFT_DOORS:
    box(d, cxs - 1, 79.3, cxs + 1, 80.7, fill=F_OPEN, outline=(70, 84, 104), width=2)
    d.line([px(cxs - 1), py(78.9), px(cxs - 0.15), py(78.9)], fill=(70, 84, 104), width=3)
    d.line([px(cxs + 0.15), py(78.9), px(cxs + 1), py(78.9)], fill=(70, 84, 104), width=3)
for i, cxs in enumerate(LIFT_DOORS, start=1):
    label(d, cxs, 77.1, "E%d" % i, size=10, bold=True, fill=(70, 84, 104))


# --- shop doors: an opening, a leaf and a swing arc -------------------
for c, w in doors["n"]:
    box(d, c - w / 2, 0, c + w / 2, 0.6, fill=F_OPEN)
    (double_door_h if w > DOOR_W else door_h)(d, c, w, 0.5, 1)
for c, w in doors["s"]:
    box(d, c - w / 2, 79.4, c + w / 2, 80, fill=F_OPEN)
    (double_door_h if w > DOOR_W else door_h)(d, c, w, 79.5, -1)
for c, w in doors["w"]:
    box(d, 0, c - w / 2, 0.6, c + w / 2, fill=F_OPEN)
    (double_door_v if w > DOOR_W else door_v)(d, c, w, 0.5, 1)
for c, w in doors["e"]:
    box(d, 79.4, c - w / 2, 80, c + w / 2, fill=F_OPEN)
    (double_door_v if w > DOOR_W else door_v)(d, c, w, 79.5, -1)

# --- furniture -------------------------------------------------------
# Page one is the building only. The lounge, the fountain and the seats are
# on page two: see draw_furniture.py.


# --- labels -----------------------------------------------------------
label(d, 40, 13.0, "OPEN FLOOR - 14 WIDE", size=15, bold=True, fill=(120, 116, 104))
label(d, 40, 40.0, "LOWER LEVEL (LL)  80 x 80", size=15, bold=True, fill=(120, 116, 104))
label(d, 40, 44.0, "CAP 250  -  FURNITURE ON PAGE TWO", size=12, bold=True, fill=(120, 116, 104))
label(d, 40, 67.0, "open floor", size=14, fill=(150, 146, 136))

# --- north marker -----------------------------------------------------
d.text((px(40), py(-8)), "NORTH", font=font(20, True), fill=INK, anchor="mm")
d.line([px(40), py(-6.6), px(40), py(-5.3)], fill=INK, width=3)
d.polygon([(px(40), py(-5.0)), (px(39.1), py(-6.2)), (px(40.9), py(-6.2))], fill=INK)

# --- notes ------------------------------------------------------------
note1 = ("16 shops: 4 north, 5 left, 5 right, 2 on the bottom. The main entrance fills the top middle."
         if G else
         "17 shops: 5 north, 5 left, 5 right, 2 on the bottom, one each side of the lifts.")
d.text((px(0), py(85)), note1, font=font(16), fill=GREY)
d.text((px(0), py(88.5)), "Each door is a trigger: the shop is a separate room, not a walk-in.",
       font=font(16), fill=GREY)
d.text((px(0), py(92)), "4 lift doors in the south wall line, in a row. Each car holds 10.",
       font=font(16), fill=GREY)
d.text((px(0), py(95.5)), "No stairs. The cars are the only way between floors.",
       font=font(16), fill=GREY)
d.text((px(0), py(99)), "Cap 250: at full load each player gets about 12 square units of clear floor.",
       font=font(16), fill=GREY)
d.text((px(0), py(102.5)), "Page one is the shell: walls, the 17 shop door openings and the 4 lift doors.",
       font=font(16), fill=GREY)
d.text((px(0), py(106)), "The shop fronts, the lounge and the fountain are on page two and the shop pages.",
       font=font(16), fill=GREY)

# --- facts ------------------------------------------------------------
LL_FACTS = [
    ("Level", "Lower Level (LL)"),
    ("Size", "80 x 80 units"),
    ("Capacity", "250 players"),
    ("Shops", "17: 5 north, 5 west, 5 east, 2 south"),
    ("Shop doors", "%s. Shops 4, 9 and 14 have 1.80 m double doors" % single_text()),
    ("Lifts", "E1 to E4, south wall. LL to roof. 10 players per car"),
    ("Rooms", "None on this floor. Each shop is its own room"),
    ("Cost", "46,300 G"),
]
draw_facts(d, OX, 1330, LL_FACTS)

# --- legend -----------------------------------------------------------
ly = 1590
sw = 24
items = [
    ("Wall", WALL),
    ("Door and swing", INK),
    ("Lift doors", (214, 222, 232)),
]
x = OX
for name, col in items:
    d.rectangle([x, ly, x + sw, ly + sw], fill=col, outline=(120, 120, 126), width=2)
    d.text((x + sw + 9, ly + 4), name, font=font(15), fill=INK)
    x += sw + 12 + d.textlength(name, font=font(15)) + 26

sy = ly + 58
d.line([OX, sy, OX + 10 * S, sy], fill=INK, width=3)
d.line([OX, sy - 6, OX, sy + 6], fill=INK, width=3)
d.line([OX + 10 * S, sy - 6, OX + 10 * S, sy + 6], fill=INK, width=3)
d.text((OX + 10 * S + 12, sy - 10), "10 units", font=font(16), fill=INK)

img.save("files/the-promenade-ll-plan-v24.png")
print("saved", FLOOR, img.size)
