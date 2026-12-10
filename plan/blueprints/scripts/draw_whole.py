"""Draw the whole building on one sheet: the full view.

Every floor is drawn whole: the main room, its wings, its back halls, the
rooms behind the doors, the shops and the lift cars.
The page uses the same design as every other blueprint page.
"""

from PIL import Image, ImageDraw, ImageFont

from door_std import DOUBLE_W, SINGLE_W
from plan_facts import draw_facts

import layout as ly

S = 1.8
OX, OY = 130, 250
W, H = 1060, 3030

BG = (255, 255, 255)
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
F_OPEN = (253, 251, 246)
F_ROOM = (240, 236, 228)
F_CAR = (222, 228, 238)
LIFT = (70, 84, 104)
DIM = (150, 146, 136)
ROOM_LINE = (168, 162, 150)

GAP = 8          # units between floors
MID = 220        # the building centre line, in units

# name, kind, width, y top, y bottom, note
FLOORS = [
    ("ROOF (R)", "roof", 92, -6, 86, "92 x 80   cap 1,110"),
    ("L9", "loft", 80, -6, 86, "80 x 80   cap 969"),
    ("L8", "loft", 80, -6, 86, "80 x 80   cap 969"),
    ("L7", "loft", 80, -6, 86, "80 x 80   cap 969"),
    ("L6", "loft", 80, -6, 86, "80 x 80   cap 969"),
    ("L5", "loft", 80, -6, 86, "80 x 80   cap 969"),
    ("L4", "loft", 80, -6, 86, "80 x 80   cap 969"),
    ("L3", "loft", 80, -6, 86, "80 x 80   cap 969"),
    ("L2", "l2", 440, -80, 86, "440 x 160   cap 1,450"),
    ("L1", "l1", 440, 0, 86, "440 x 80   cap 1,450"),
    ("LL", "ll", 80, -10, 90, "80 x 80   cap 250"),
]


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


class Sheet:
    """Draw one floor. x0, y0 is the top left corner, in units."""

    def __init__(self, d, x0, y0):
        self.d = d
        self.x0 = x0
        self.y0 = y0

    def px(self, u):
        return OX + (self.x0 + u) * S

    def py(self, v):
        return OY + (self.y0 + v) * S

    def box(self, x0, y0, x1, y1, fill=None, outline=None, width=2):
        self.d.rectangle([self.px(x0), self.py(y0), self.px(x1), self.py(y1)],
                         fill=fill, outline=outline, width=width)

    def room(self, x0, y0, x1, y1):
        self.box(x0, y0, x1, y1, fill=F_ROOM, outline=ROOM_LINE, width=1)

    def car(self, x0, y0, x1, y1):
        self.box(x0, y0, x1, y1, fill=F_CAR, outline=LIFT, width=1)

    def wall_v(self, x, y0, y1, gaps):
        cur = y0
        for c, w in sorted(gaps):
            a, b = c - w / 2.0, c + w / 2.0
            if a > cur:
                self.d.line([self.px(x), self.py(cur), self.px(x), self.py(a)], fill=WALL, width=2)
            cur = b
        if cur < y1:
            self.d.line([self.px(x), self.py(cur), self.px(x), self.py(y1)], fill=WALL, width=2)

    def wall_h(self, y, x0, x1, gaps):
        cur = x0
        for c, w in sorted(gaps):
            a, b = c - w / 2.0, c + w / 2.0
            if a > cur:
                self.d.line([self.px(cur), self.py(y), self.px(a), self.py(y)], fill=WALL, width=2)
            cur = b
        if cur < x1:
            self.d.line([self.px(cur), self.py(y), self.px(x1), self.py(y)], fill=WALL, width=2)

    def door_v(self, c, w, x, into):
        hinge = c - w / 2.0
        self.d.line([self.px(x), self.py(hinge), self.px(x + into * w), self.py(hinge)],
                    fill=INK, width=1)
        bb = [self.px(x - w), self.py(hinge - w), self.px(x + w), self.py(hinge + w)]
        if into > 0:
            self.d.arc(bb, 0, 90, fill=INK, width=1)
        else:
            self.d.arc(bb, 90, 180, fill=INK, width=1)

    def door_h(self, c, w, y, into):
        hinge = c - w / 2.0
        self.d.line([self.px(hinge), self.py(y), self.px(hinge), self.py(y + into * w)],
                    fill=INK, width=1)
        bb = [self.px(hinge - w), self.py(y - w), self.px(hinge + w), self.py(y + w)]
        if into > 0:
            self.d.arc(bb, 0, 90, fill=INK, width=1)
        else:
            self.d.arc(bb, 270, 360, fill=INK, width=1)

    def double_v(self, c, w, x, into):
        half = w / 2.0
        arcs = [(0, 90), (270, 360)] if into > 0 else [(90, 180), (180, 270)]
        for hinge, (a0, a1) in zip((c - half, c + half), arcs):
            self.d.line([self.px(x), self.py(hinge), self.px(x + into * half), self.py(hinge)],
                        fill=INK, width=1)
            self.d.arc([self.px(x - half), self.py(hinge - half),
                        self.px(x + half), self.py(hinge + half)], a0, a1, fill=INK, width=1)

    def double_h(self, c, w, y, into):
        half = w / 2.0
        arcs = [(0, 90), (90, 180)] if into > 0 else [(270, 360), (180, 270)]
        for hinge, (a0, a1) in zip((c - half, c + half), arcs):
            self.d.line([self.px(hinge), self.py(y), self.px(hinge), self.py(y + into * half)],
                        fill=INK, width=1)
            self.d.arc([self.px(hinge - half), self.py(y - half),
                        self.px(hinge + half), self.py(y + half)], a0, a1, fill=INK, width=1)

    def lift_v(self, c, x, into):
        half = 2.0
        self.box(x - 0.7, c - half, x + 0.7, c + half, fill=F_OPEN, outline=LIFT, width=1)
        lx = x + into * 1.1
        self.d.line([self.px(lx), self.py(c - half), self.px(lx), self.py(c - 0.25)], fill=LIFT, width=1)
        self.d.line([self.px(lx), self.py(c + 0.25), self.px(lx), self.py(c + half)], fill=LIFT, width=1)

    def lift_h(self, c, y, into):
        half = 2.0
        self.box(c - half, y - 0.7, c + half, y + 0.7, fill=F_OPEN, outline=LIFT, width=1)
        ly = y + into * 1.1
        self.d.line([self.px(c - half), self.py(ly), self.px(c - 0.25), self.py(ly)], fill=LIFT, width=1)
        self.d.line([self.px(c + 0.25), self.py(ly), self.px(c + half), self.py(ly)], fill=LIFT, width=1)

    def label(self, x, y, text, size=10, bold=True, fill=(120, 116, 104)):
        self.d.text((self.px(x), self.py(y)), text, font=font(size, bold), fill=fill, anchor="mm")


LIFTS = (20.5, 33.5, 46.5, 59.5)


def draw_ll(d, x0, y0):
    s = Sheet(d, x0, y0)
    north = [(8, SINGLE_W), (24, SINGLE_W), (40, DOUBLE_W), (56, SINGLE_W), (72, SINGLE_W)]
    west = [(12.8, SINGLE_W), (26.4, SINGLE_W), (40, DOUBLE_W), (53.6, SINGLE_W), (67.2, SINGLE_W)]
    east = [(12.8, SINGLE_W), (26.4, SINGLE_W), (40, DOUBLE_W), (53.6, SINGLE_W), (67.2, SINGLE_W)]
    south = [(10, SINGLE_W), (70, SINGLE_W)]

    # 17 shop rooms behind the 17 doors: 12 x 10, and 16 x 10 for the 3 big shops.
    for c, w in north:
        half = 8 if w > 2.5 else 6
        s.room(c - half, -10, c + half, 0)
    for c, w in west:
        far = -16 if w > 2.5 else -12
        s.room(far, c - 5, 0, c + 5)
    for c, w in east:
        far = 96 if w > 2.5 else 92
        s.room(80, c - 5, far, c + 5)
    s.room(0, 80, 12, 90)
    s.room(68, 80, 80, 90)

    # 4 lift cars behind the south wall.
    for c in LIFTS:
        s.car(c - 5.5, 80, c + 5.5, 86)

    s.box(0, 0, 80, 80, fill=F_OPEN)
    s.wall_h(0, 0, 80, north)
    s.wall_v(0, 0, 80, west)
    s.wall_v(80, 0, 80, east)
    s.wall_h(80, 0, 80, south + [(c, 4) for c in LIFTS])
    for c, w in north:
        (s.double_h if w > 2.5 else s.door_h)(c, w, 0, 1)
    for c, w in west:
        (s.double_v if w > 2.5 else s.door_v)(c, w, 0, 1)
    for c, w in east:
        (s.double_v if w > 2.5 else s.door_v)(c, w, 80, -1)
    for c, w in south:
        s.door_h(c, w, 80, -1)
    for c in LIFTS:
        s.lift_h(c, 80, -1)

    s.label(40, 38, "LL  80 x 80")
    s.label(40, 44, "cap 250", size=9, bold=False, fill=DIM)


def draw_lobby(d, x0, y0, north_wing):
    """L1 and L2: hall, wing, lobby, wing, hall. L2 adds the north wing."""
    s = Sheet(d, x0, y0)

    # 4 lift cars behind the lobby south wall.
    for c in (200.5, 213.5, 226.5, 239.5):
        s.car(c - 5.5, 80, c + 5.5, 86)

    s.box(0, 0, 440, 80, fill=F_OPEN)
    if north_wing:
        # The north wing sits on top of the lobby only: 160 to 280.
        s.box(160, -80, 280, 0, fill=F_OPEN)
        s.wall_h(-80, 160, 280, [])
        s.wall_v(160, -80, 0, [])
        s.wall_v(280, -80, 0, [])

    # The four walls of the whole floor.
    if north_wing:
        s.wall_h(0, 0, 440, [(180, 8), (220, 8), (260, 8)])
    else:
        s.wall_h(0, 0, 440, [(220, 12)])
    s.wall_h(80, 0, 440, [(c, 4) for c in (200.5, 213.5, 226.5, 239.5)])
    s.wall_v(0, 0, 80, [(40, 4)])
    s.wall_v(440, 0, 80, [(40, 4)])

    # Inner walls: hall | wing | lobby | wing | hall.
    s.wall_v(20, 0, 80, [(40, 8), (20, SINGLE_W), (60, SINGLE_W)])
    s.wall_v(160, 0, 80, [(20, 8), (40, 8), (60, 8)])
    s.wall_v(280, 0, 80, [(20, 8), (40, 8), (60, 8)])
    s.wall_v(420, 0, 80, [(40, 8), (20, SINGLE_W), (60, SINGLE_W)])

    # Hall doors into the wings.
    s.double_v(40, 8, 20, -1)
    for c in (20, 60):
        s.door_v(c, SINGLE_W, 20, -1)
    s.double_v(40, 8, 420, 1)
    for c in (20, 60):
        s.door_v(c, SINGLE_W, 420, 1)

    # Wing doors into the lobby.
    for c in (20, 40, 60):
        s.double_v(c, 8, 160, 1)
        s.double_v(c, 8, 280, -1)

    # The lobby north wall: front doors on L1, the north wing doors on L2.
    if north_wing:
        for c in (180, 220, 260):
            s.double_h(c, 8, 0, -1)
    else:
        s.double_h(220, 12, 0, 1)

    # Lifts: E1 to E4 in the lobby, E10 and E11 in the halls.
    for c in (200.5, 213.5, 226.5, 239.5):
        s.lift_h(c, 80, -1)
    s.lift_v(40, 0, 1)
    s.lift_v(40, 440, -1)

    s.label(220, 38, "L1  440 x 80" if not north_wing else "L2  440 x 160")
    s.label(220, 44, "cap 1,450", size=9, bold=False, fill=DIM)


def draw_loft(d, x0, y0, name):
    s = Sheet(d, x0, y0)
    side = [(c, 4) for c in (5, 15, 25, 35, 45, 55, 65, 75)]
    lifts = [(c, 4) for c in LIFTS]

    # 16 loft rooms, 10 x 10, behind the 16 doors.
    for c, w in side:
        s.room(-10, c - 5, 0, c + 5)
        s.room(80, c - 5, 90, c + 5)

    # 8 lift cars: 4 behind the south wall, 4 behind the north wall.
    for c in LIFTS:
        s.car(c - 5.5, 80, c + 5.5, 86)
        s.car(c - 5.5, -6, c + 5.5, 0)

    s.box(0, 0, 80, 80, fill=F_OPEN)

    # the 4 corner rooms, R17 to R20, inside the plate
    for rid, rx0, ry0, rx1, ry1 in ly.NEW_ROOMS:
        s.room(rx0, ry0, rx1, ry1)

    s.wall_h(0, 0, 80, lifts)
    s.wall_h(80, 0, 80, lifts)
    s.wall_v(0, 0, 80, side)
    s.wall_v(80, 0, 80, side)
    for c, w in side:
        s.door_v(c, w, 0, 1)
        s.door_v(c, w, 80, -1)
    for c, w in lifts:
        s.lift_h(c, 0, 1)
        s.lift_h(c, 80, -1)

    # a door gap in each corner room, on the wall that faces the lounge
    for rid, rx0, ry0, rx1, ry1 in ly.NEW_ROOMS:
        cx = (rx0 + rx1) / 2.0
        if ry0 == 0:
            s.box(cx - 0.95, ry1 - 0.3, cx + 0.95, ry1 + 0.3, fill=F_OPEN)
        else:
            s.box(cx - 0.95, ry0 - 0.3, cx + 0.95, ry0 + 0.3, fill=F_OPEN)

    s.label(40, 38, "%s  80 x 80" % name)
    s.label(40, 44, "cap 969   20 rooms", size=9, bold=False, fill=DIM)


def draw_roof(d, x0, y0):
    s = Sheet(d, x0, y0)
    lifts = [(c, 4) for c in (26.5, 39.5, 52.5, 65.5)]

    # 4 lift cars behind the south wall. Lifts 5 to 8 stop at L9.
    for c, w in lifts:
        s.car(c - 5.5, 80, c + 5.5, 86)

    s.box(0, 0, 92, 80, fill=F_OPEN)
    s.wall_h(0, 0, 92, [])
    s.wall_h(80, 0, 92, lifts)
    s.wall_v(0, 0, 80, [])
    s.wall_v(92, 0, 80, [])
    for c, w in lifts:
        s.lift_h(c, 80, -1)

    s.label(46, 38, "ROOF (R)  92 x 80")
    s.label(46, 44, "cap 1,110", size=9, bold=False, fill=DIM)


img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

d.text((OX, 46), "THE PROMENADE  -  THE WHOLE BUILDING", font=font(30, True), fill=INK)
d.text((OX, 92), "The full view. Every floor drawn whole: the rooms, the shops, the wings, the halls",
       font=font(17), fill=GREY)
d.text((OX, 118), "and the cars. The roof is at the top and the LL at the bottom. One scale for all.",
       font=font(17), fill=GREY)
d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

y = 0
for name, kind, w, ymin, ymax, note in FLOORS:
    x0 = MID - w / 2.0
    top = y - ymin
    if kind == "ll":
        draw_ll(d, x0, top)
    elif kind == "l1":
        draw_lobby(d, x0, top, north_wing=False)
    elif kind == "l2":
        draw_lobby(d, x0, top, north_wing=True)
    elif kind == "loft":
        draw_loft(d, x0, top, name)
    else:
        draw_roof(d, x0, top)
    y += (ymax - ymin) + GAP

# --- notes -------------------------------------------------------------
ny = OY + y * S + 26
notes = [
    "The LL has 17 shop rooms behind the 17 shop doors: 14 at 12 x 10, and 3 big shops at 16 x 10.",
    "L3 to L9 have 20 rooms: 16 loft rooms behind the side walls, and 4 corner rooms inside.",
    "The cars are drawn behind the lift doors: 11 x 6, cap 10. 4 in the lobby, 4 on L3 to L9.",
    "L1 and L2 are 440 wide: hall 20, wing 140, lobby 120, wing 140, hall 20.",
    "L2 also has a north wing, 120 x 80, on top of the lobby. That makes it 440 x 160.",
    "Lifts E1 to E4: lobby south wall, LL to roof. E5 to E8: north wall, L3 to L9 only.",
    "Lifts E10 and E11: in the back halls, L1 to L2 only.",
    "The roof is 92 x 80: it covers the loft rooms below, so it is wider than L3 to L9.",
]
for line in notes:
    d.text((OX, ny), line, font=font(15), fill=GREY)
    ny += 26

# --- facts -------------------------------------------------------------
ny = draw_facts(d, OX, ny + 14, [
    ("Sheet", "The whole building, every floor on one page"),
    ("Floors", "11: LL, L1, L2, L3 to L9, Roof (R)"),
    ("Sizes", "L1 440 x 80, L2 440 x 160, L3 to L9 80 x 80, roof 92 x 80"),
    ("Rooms", "17 shops on the LL, 20 rooms on each of L3 to L9"),
    ("Lifts", "E1-E4 LL to roof. E5-E8 L3 to L9. E10, E11 L1 to L2"),
    ("Cars", "11 cars, 11 x 6, cap 10 each"),
    ("Caps", "LL 250, L1 and L2 1,450, wings 1,690, halls 240, L3 to L9 969, roof 1,110"),
    ("Cost", "See each floor page"),
])

# --- legend and scale --------------------------------------------------
ly = ny + 24
sw = 22
items = [
    ("Wall", WALL),
    ("Door and swing", INK),
    ("Lift doors", (214, 222, 232)),
    ("Room", F_ROOM),
    ("Lift car", F_CAR),
]
x = OX
for name, col in items:
    d.rectangle([x, ly, x + sw, ly + sw], fill=col, outline=(120, 120, 126), width=1)
    d.text((x + sw + 9, ly + 3), name, font=font(14), fill=INK)
    x += sw + 12 + d.textlength(name, font=font(14)) + 22

sy = ly + 52
d.line([OX, sy, OX + 10 * S, sy], fill=INK, width=3)
d.line([OX, sy - 6, OX, sy + 6], fill=INK, width=3)
d.line([OX + 10 * S, sy - 6, OX + 10 * S, sy + 6], fill=INK, width=3)
d.text((OX + 10 * S + 12, sy - 10), "10 units", font=font(15), fill=INK)

img.save("files/the-promenade-whole-building-v6.png")
print("saved whole building", img.size)
