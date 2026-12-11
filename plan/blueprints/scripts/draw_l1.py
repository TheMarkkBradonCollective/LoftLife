"""Draw Level 1 (L1), Level 2 (L2) and the two wings, page one of each.

L1 and L2 are the same layout: 120 x 80, wider east to west than the LL, the same
80 north to south. The wings are separate rooms, each 140 x 80.
"""

from PIL import Image, ImageDraw, ImageFont

from door_std import SINGLE_W
from plan_facts import draw_facts

INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
BG = (255, 255, 255)
F_OPEN = (253, 251, 246)

WING_DOORS = [20, 40, 60]
NORTH_DOORS = [20, 60, 100]
LIFT_DOORS = [40.5, 53.5, 66.5, 79.5]


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


class Page:
    def __init__(self, title, sub, scale, ox, oy, height):
        self.S = scale
        self.OX = ox
        self.OY = oy
        self.img = Image.new("RGB", (1060, height), BG)
        self.d = ImageDraw.Draw(self.img)
        self.d.text((ox, 50), title, font=font(30, True), fill=INK)
        for i, line in enumerate(sub):
            self.d.text((ox, 96 + i * 26), line, font=font(17), fill=GREY)
        self.d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

    def px(self, u):
        return self.OX + u * self.S

    def py(self, v):
        return self.OY + v * self.S

    def box(self, x0, y0, x1, y1, fill=None, outline=None, width=2):
        self.d.rectangle([self.px(x0), self.py(y0), self.px(x1), self.py(y1)],
                         fill=fill, outline=outline, width=width)

    def label(self, x, y, text, size=14, bold=False, fill=INK):
        self.d.text((self.px(x), self.py(y)), text, font=font(size, bold), fill=fill, anchor="mm")

    def run_v(self, x, y0, y1, gaps, width=4):
        cur = y0
        for c, w in sorted(gaps):
            a, b = c - w / 2.0, c + w / 2.0
            if a > cur:
                self.d.line([self.px(x), self.py(cur), self.px(x), self.py(a)], fill=WALL, width=width)
            cur = b
        if cur < y1:
            self.d.line([self.px(x), self.py(cur), self.px(x), self.py(y1)], fill=WALL, width=width)

    def run_h(self, y, x0, x1, gaps, width=4):
        cur = x0
        for c, w in sorted(gaps):
            a, b = c - w / 2.0, c + w / 2.0
            if a > cur:
                self.d.line([self.px(cur), self.py(y), self.px(a), self.py(y)], fill=WALL, width=width)
            cur = b
        if cur < x1:
            self.d.line([self.px(cur), self.py(y), self.px(x1), self.py(y)], fill=WALL, width=width)

    def double_door_h(self, c, w, y, into):
        half = w / 2.0
        arcs = [(0, 90), (90, 180)] if into > 0 else [(270, 360), (180, 270)]
        for hinge, (a0, a1) in zip((c - half, c + half), arcs):
            self.d.line([self.px(hinge), self.py(y), self.px(hinge), self.py(y + into * half)],
                        fill=INK, width=2)
            self.d.arc([self.px(hinge - half), self.py(y - half),
                        self.px(hinge + half), self.py(y + half)], a0, a1, fill=INK, width=2)

    def double_door_v(self, c, w, x, into):
        half = w / 2.0
        arcs = [(0, 90), (270, 360)] if into > 0 else [(90, 180), (180, 270)]
        for hinge, (a0, a1) in zip((c - half, c + half), arcs):
            self.d.line([self.px(x), self.py(hinge), self.px(x + into * half), self.py(hinge)],
                        fill=INK, width=2)
            self.d.arc([self.px(x - half), self.py(hinge - half),
                        self.px(x + half), self.py(hinge + half)], a0, a1, fill=INK, width=2)

    def single_door_v(self, c, w, x, into):
        hinge = c - w / 2.0
        self.d.line([self.px(x), self.py(hinge), self.px(x + into * w), self.py(hinge)],
                    fill=INK, width=2)
        bb = [self.px(x - w), self.py(hinge - w), self.px(x + w), self.py(hinge + w)]
        if into > 0:
            self.d.arc(bb, 0, 90, fill=INK, width=2)
        else:
            self.d.arc(bb, 90, 180, fill=INK, width=2)

    def notes(self, lines, legend, y, facts=None):
        for line in lines:
            self.d.text((self.OX, y), line, font=font(15), fill=GREY)
            y += 27
        y += 16
        if facts:
            y = draw_facts(self.d, self.OX, y, facts) + 22
        sw = 22
        x = self.OX
        for name, col in legend:
            self.d.rectangle([x, y, x + sw, y + sw], fill=col, outline=(120, 120, 126), width=2)
            self.d.text((x + sw + 9, y + 3), name, font=font(15), fill=INK)
            x += sw + 12 + self.d.textlength(name, font=font(15)) + 24
        sy = y + 52
        self.d.line([self.OX, sy, self.OX + 10 * self.S, sy], fill=INK, width=3)
        self.d.line([self.OX, sy - 6, self.OX, sy + 6], fill=INK, width=3)
        self.d.line([self.OX + 10 * self.S, sy - 6, self.OX + 10 * self.S, sy + 6], fill=INK, width=3)
        self.d.text((self.OX + 10 * self.S + 12, sy - 10), "10 units", font=font(16), fill=INK)

    def save(self, path):
        self.img.save(path)
        print("saved", path, self.img.size)


LEGEND = [("Wall", WALL), ("Door and swing", INK), ("Lift doors", (214, 222, 232))]


def lobby_page(title, sub, notes, path, north_wing=False, cap="1,450", facts=None):
    """The lobby floor. L1 has main doors; L2 has a north wing instead."""
    p = Page("THE PROMENADE  -  " + title, sub, 6.5, 130, 260, 1400)

    p.box(0, 0, 120, 80, fill=F_OPEN)
    p.box(0, 0, 120, 80, outline=WALL, width=5)

    p.run_v(0, 0, 80, [(c, 8) for c in WING_DOORS])
    p.run_v(120, 0, 80, [(c, 8) for c in WING_DOORS])

    if north_wing:
        # no main doors on this floor: three double doors into the north wing
        p.run_h(0, 0, 120, [(c, 8) for c in NORTH_DOORS])
        for c in NORTH_DOORS:
            p.double_door_h(c, 8, 0, -1)
    else:
        # front doors: mat, opening, 4 leaves with swing arcs
        p.box(54, 1.9, 66, 5.2, fill=(233, 227, 215))
        p.box(54, 0, 66, 0.6, fill=F_OPEN)
        for i in range(4):
            hinge = 54 + i * 3
            p.d.line([p.px(hinge), p.py(0.5), p.px(hinge), p.py(3.5)], fill=INK, width=2)
            p.d.arc([p.px(hinge - 3), p.py(0.5 - 3), p.px(hinge + 3), p.py(0.5 + 3)], 0, 90,
                    fill=INK, width=2)

    # wing doors: three double doors each side, swinging into the wings
    for c in WING_DOORS:
        p.double_door_v(c, 8, 0, -1)
        p.double_door_v(c, 8, 120, 1)

    # lift doors: 4 double sliding doors in the bottom wall
    for cxs in LIFT_DOORS:
        p.box(cxs - 1, 79.3, cxs + 1, 80.7, fill=F_OPEN, outline=(70, 84, 104), width=2)
        p.d.line([p.px(cxs - 1), p.py(78.9), p.px(cxs - 0.15), p.py(78.9)], fill=(70, 84, 104), width=3)
        p.d.line([p.px(cxs + 0.15), p.py(78.9), p.px(cxs + 1), p.py(78.9)], fill=(70, 84, 104), width=3)

    p.d.text((p.px(60), p.py(-6.6)), "NORTH", font=font(19, True), fill=INK, anchor="mm")
    p.d.line([p.px(60), p.py(-5.4), p.px(60), p.py(-4.2)], fill=INK, width=3)
    p.d.polygon([(p.px(60), p.py(-3.9)), (p.px(59.1), p.py(-5.1)), (p.px(60.9), p.py(-5.1))], fill=INK)

    if north_wing:
        p.label(60, 5.0, "TO NORTH WING", size=11, bold=True, fill=(120, 116, 104))
    else:
        p.label(60, 6.6, "MAIN FRONT DOORS  12 WIDE", size=11, bold=True, fill=(96, 84, 68))
    p.label(60, 40, "LOBBY  120 x 80", size=15, bold=True, fill=(120, 116, 104))
    p.label(60, 44, "CAP %s" % cap, size=12, bold=True, fill=(120, 116, 104))
    p.label(60, 26, "WALK  -  28 WIDE", size=11, bold=True, fill=(150, 146, 136))
    p.label(60, 54, "WALK  -  28 WIDE", size=11, bold=True, fill=(150, 146, 136))
    p.label(60, 71.5, "4 LIFT DOORS  -  SAME SPOT AS THE LL", size=11, bold=True, fill=(70, 84, 104))
    for i, cxs in enumerate(LIFT_DOORS, start=1):
        p.label(cxs, 76.6, "E%d" % i, size=10, bold=True, fill=(70, 84, 104))
    p.label(14, 40, "TO WEST WING", size=11, bold=True, fill=(120, 116, 104))
    p.label(106, 40, "TO EAST WING", size=11, bold=True, fill=(120, 116, 104))

    p.notes(notes, LEGEND, 820, facts)
    p.save(path)


lobby_page(
    "LEVEL 1 (L1)",
    ["The lobby, page one: the building. 120 x 80: wider east to west than the LL,",
     "the same 80 north to south. The wings are separate rooms with their own pages."],
    [
        "L1 is the lobby: 120 x 80. Wider east to west than the LL, the same 80 north to south.",
        "The wings are separate rooms, each with its own page. L1 does not include them.",
        "Front doors: 12 wide, dead centre at the top. Four leaves and a mat inside.",
        "Three double doors in each side wall, at 20, 40 and 60, into the wings.",
        "4 lift doors in the bottom wall, in the same spot as the LL. Each car holds 10.",
        "No shops on this floor. The desk and the lounges are on page two.",
        "Page one is the shell: walls, openings and the lift doors.",
    ],
    "files/the-promenade-l1-plan-v4.png",
    facts=[
        ("Level", "Level 1 (L1)"),
        ("Size", "120 x 80 units"),
        ("Capacity", "1,450 players"),
        ("Front doors", "12 wide, dead centre on the north wall"),
        ("Wing doors", "3 double doors each side, 8 wide, at 20, 40, 60"),
        ("Lifts", "E1 to E4, south wall. LL to roof. 10 players per car"),
        ("Wings", "West and east, 140 x 80 each, cap 1,690 each"),
        ("Shops", "None on this floor. The shops are on the LL"),
        ("Cost", "55,100 G"),
    ],
)

lobby_page(
    "LEVEL 2 (L2)",
    ["Level 2, page one: the building. The same layout as L1, plus a north wing.",
     "No main doors: L2 is not level 1. The way in is the lifts."],
    [
        "L2 is the same layout as L1, wings included, plus a north wing. 120 x 80.",
        "No main doors on this floor. The way in is the 4 lift doors.",
        "Three double doors in the north wall, at 20, 60 and 100, into the north wing.",
        "Three double doors in each side wall, at 20, 40 and 60, into the west and east wings.",
        "4 lift doors in the bottom wall, in the same spot as the LL and L1.",
        "No shops on this floor. The desk and the lounges are on page two.",
    ],
    "files/the-promenade-l2-plan-v5.png",
    north_wing=True,
    facts=[
        ("Level", "Level 2 (L2)"),
        ("Size", "120 x 80 units"),
        ("Capacity", "1,450 players"),
        ("Front doors", "None. The way in is the lifts"),
        ("Wing doors", "3 north at 20, 60, 100. 3 each side at 20, 40, 60"),
        ("Lifts", "E1 to E4, south wall. LL to roof. 10 players per car"),
        ("Wings", "West and east 140 x 80, cap 1,690. North 120 x 80, cap 1,450"),
        ("Shops", "None on this floor. The shops are on the LL"),
        ("Cost", "55,100 G"),
    ],
)


# --------------------------------------------------------------- wings
def wing(name, doors_x, into, path, cap="1,690", level="L1 and L2", facts=None):
    w = Page(
        "THE PROMENADE  -  %s  -  %s" % (name, level.upper()),
        ["On %s. Its own room, 140 x 80. The same 80 north to south as L1." % level,
         "Page one: the shell. The way in is three double doors from the lobby."],
        6.0, 110, 260, 1460,
    )
    w.box(0, 0, 140, 80, fill=F_OPEN)
    w.box(0, 0, 140, 80, outline=WALL, width=5)
    w.run_v(doors_x, 0, 80, [(c, 8) for c in WING_DOORS])
    for c in WING_DOORS:
        w.double_door_v(c, 8, doors_x, into)

    # Back hall doors: a double door in the centre, a single door each side.
    far = 0 if doors_x > 70 else 140
    far_into = 1 if far == 0 else -1
    w.run_v(far, 0, 80, [(40, 8), (20, SINGLE_W), (60, SINGLE_W)])
    w.double_door_v(40, 8, far, far_into)
    for c in (20, 60):
        w.single_door_v(c, SINGLE_W, far, far_into)

    w.d.text((w.px(70), w.py(-6.6)), "NORTH", font=font(19, True), fill=INK, anchor="mm")
    w.d.line([w.px(70), w.py(-5.4), w.px(70), w.py(-4.2)], fill=INK, width=3)
    w.d.polygon([(w.px(70), w.py(-3.9)), (w.px(69.1), w.py(-5.1)), (w.px(70.9), w.py(-5.1))], fill=INK)

    w.label(70, 40, "%s  140 x 80  -  %s" % (name, level.upper()), size=15, bold=True,
            fill=(120, 116, 104))
    w.label(70, 44, "CAP %s" % cap, size=12, bold=True, fill=(120, 116, 104))
    side = "east" if doors_x > 70 else "west"
    far_side = "west" if side == "east" else "east"
    w.label(70, 30, "3 DOUBLE DOORS IN THE %s WALL" % side.upper(), size=11, bold=True,
            fill=(150, 146, 136))
    w.label(12 if far == 0 else 128, 52, "TO BACK HALL", size=11, bold=True, fill=(120, 116, 104))

    w.notes([
        "This is the %s %s: its own room, 140 x 80." % (level, name.title()),
        "Its own page. Nothing is shared with the wing on another floor.",
        "Same 80 north to south as L1. Wider east to west.",
        "Three double doors in the %s wall, at 20, 40 and 60. They lead to the lobby." % side,
        "Back hall: a double door at 40 and a single door at 20 and 60 in the %s wall." % far_side,
        "Page one is the shell. Furniture, if any, goes on page two.",
    ], [("Wall", WALL), ("Door and swing", INK)], 780, facts)
    w.save(path)


def wing_facts(name, level, side, far, cost):
    return [
        ("Level", level),
        ("Size", "140 x 80 units"),
        ("Capacity", "1,690 players"),
        ("Lobby doors", "3 double doors, 8 wide, in the %s wall at 20, 40, 60" % side),
        ("Hall doors", "Double door at 40, single doors 0.90 m at 20 and 60, in the %s wall" % far),
        ("Leads to", "The %s lobby, and the %s back hall" % (level, far)),
        ("Lifts", "None in the wing. Use the lobby lifts, 10 per car"),
        ("Rooms", "None. The wing is one open room"),
        ("Cost", cost),
    ]


wing("WEST WING", 140, -1, "files/the-promenade-l1-west-wing-v4.png", level="L1",
     facts=wing_facts("WEST WING", "L1", "east", "west", "26,200 G"))
wing("EAST WING", 0, 1, "files/the-promenade-l1-east-wing-v4.png", level="L1",
     facts=wing_facts("EAST WING", "L1", "west", "east", "26,200 G"))
wing("WEST WING", 140, -1, "files/the-promenade-l2-west-wing-v4.png", level="L2",
     facts=wing_facts("WEST WING", "L2", "east", "west", "26,200 G"))
wing("EAST WING", 0, 1, "files/the-promenade-l2-east-wing-v4.png", level="L2",
     facts=wing_facts("EAST WING", "L2", "west", "east", "26,200 G"))


# ----------------------------------------------------------- north wing
def north_wing_page():
    w = Page(
        "THE PROMENADE  -  NORTH WING  -  L2",
        ["On L2. Its own room, 120 x 80. The same width and depth as L2.",
         "Page one: the shell. The way in is three double doors from L2."],
        6.5, 130, 260, 1400,
    )
    w.box(0, 0, 120, 80, fill=F_OPEN)
    w.box(0, 0, 120, 80, outline=WALL, width=5)
    w.run_h(80, 0, 120, [(c, 8) for c in NORTH_DOORS])
    for c in NORTH_DOORS:
        w.double_door_h(c, 8, 80, -1)

    w.d.text((w.px(60), w.py(-6.6)), "NORTH", font=font(19, True), fill=INK, anchor="mm")
    w.d.line([w.px(60), w.py(-5.4), w.px(60), w.py(-4.2)], fill=INK, width=3)
    w.d.polygon([(w.px(60), w.py(-3.9)), (w.px(59.1), w.py(-5.1)), (w.px(60.9), w.py(-5.1))], fill=INK)

    w.label(60, 40, "NORTH WING  120 x 80  -  L2", size=15, bold=True, fill=(120, 116, 104))
    w.label(60, 44, "CAP 1,450", size=12, bold=True, fill=(120, 116, 104))
    w.label(60, 30, "3 DOUBLE DOORS IN THE SOUTH WALL", size=11, bold=True, fill=(150, 146, 136))

    w.notes([
        "North wing is its own room: 120 x 80, the same as L2.",
        "Three double doors in the south wall, at 20, 60 and 100. They lead to L2.",
        "No main doors here. The way in is through L2.",
        "Nothing else is built here yet.",
        "Page one is the shell. Furniture, if any, goes on page two.",
    ], [("Wall", WALL), ("Door and swing", INK)], 820, [
        ("Level", "L2"),
        ("Size", "120 x 80 units"),
        ("Capacity", "1,450 players"),
        ("Doors", "3 double doors, 8 wide, in the south wall at 20, 60, 100"),
        ("Leads to", "L2"),
        ("Lifts", "None in the wing. Use the L2 lifts, 10 per car"),
        ("Rooms", "None. The wing is one open room"),
        ("Cost", "23,200 G"),
    ])
    w.save("files/the-promenade-l2-north-wing-v2.png")


north_wing_page()
