"""Draw L3 to L9: one page per level, 20 rooms on each floor.

80 x 80, the same as the LL.
North wall: elevators 5 to 8. They serve L3 to L9 only.
South wall: elevators 1 to 4, the same spot as the LL. They go LL to roof.
East and west walls: 8 loft room doors each, R1 to R16.
Four corner rooms, R17 to R20, sit inside the plate with one door to the lounge.
"""

from PIL import Image, ImageDraw, ImageFont

from door_std import SINGLE_W, single_text
from layout import LIFT_X, NEW_ROOMS, SIDE_DOORS
from plan_facts import draw_facts

S = 10
OX, OY = 130, 260
W, H = 1060, 1720

BG = (255, 255, 255)
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
F_OPEN = (253, 251, 246)
LIFT = (70, 84, 104)

DOOR_W = SINGLE_W      # the single door standard: 0.90 m
LIFT_W = 2.0           # lift doors, double sliding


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


def door_side(d, c, x, into):
    """Loft door in a vertical wall. into=1 west wall, -1 east wall."""
    half = DOOR_W / 2.0
    hinge = c - half
    rect(d, x - 0.8, c - half, x + 0.8, c + half, fill=F_OPEN)
    cx = x + into * 0.8
    d.line([px(cx), py(hinge), px(cx + into * DOOR_W), py(hinge)], fill=INK, width=2)
    bb = [px(cx - DOOR_W), py(hinge - DOOR_W), px(cx + DOOR_W), py(hinge + DOOR_W)]
    if into > 0:
        d.arc(bb, 0, 90, fill=INK, width=2)
    else:
        d.arc(bb, 90, 180, fill=INK, width=2)


def room_door(d, c, y, into_room):
    """A single 0.90 m door in a room wall that faces the lounge."""
    half = DOOR_W / 2.0
    rect(d, c - half, y - 0.5, c + half, y + 0.5, fill=F_OPEN)
    hinge = c - half
    d.line([px(hinge), py(y), px(hinge), py(y + into_room * DOOR_W)], fill=INK, width=2)
    bb = [px(hinge - DOOR_W), py(y - DOOR_W), px(hinge + DOOR_W), py(y + DOOR_W)]
    if into_room > 0:
        d.arc(bb, 0, 90, fill=INK, width=2)
    else:
        d.arc(bb, 270, 360, fill=INK, width=2)


def lift_north(d, c):
    """Double sliding lift door in the north wall."""
    half = LIFT_W / 2.0
    rect(d, c - half, -0.7, c + half, 0.7, fill=F_OPEN, outline=LIFT, width=2)
    ly = 1.1
    d.line([px(c - half), py(ly), px(c - 0.25), py(ly)], fill=LIFT, width=3)
    d.line([px(c + 0.25), py(ly), px(c + half), py(ly)], fill=LIFT, width=3)


def lift_south(d, c):
    """Double sliding lift door in the south wall."""
    half = LIFT_W / 2.0
    rect(d, c - half, 79.3, c + half, 80.7, fill=F_OPEN, outline=LIFT, width=2)
    ly = 78.9
    d.line([px(c - half), py(ly), px(c - 0.25), py(ly)], fill=LIFT, width=3)
    d.line([px(c + 0.25), py(ly), px(c + half), py(ly)], fill=LIFT, width=3)


def draw_level(level):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    d.text((OX, 48), "THE PROMENADE  -  L%d" % level, font=font(30, True), fill=INK)
    d.text((OX, 94), "Level %d, page one: the building. 80 x 80, the same as the LL." % level,
           font=font(17), fill=GREY)
    d.text((OX, 120), "20 rooms: 16 loft rooms on the side walls, 4 corner rooms. Lifts north and south.",
           font=font(17), fill=GREY)
    d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

    rect(d, 0, 0, 80, 80, fill=F_OPEN)
    rect(d, 0, 0, 80, 80, outline=WALL, width=5)

    for c in SIDE_DOORS:
        door_side(d, c, 0, 1)
        door_side(d, c, 80, -1)

    for c in LIFT_X:
        lift_north(d, c)
        lift_south(d, c)

    # the 4 rooms added to every floor, in the free corner bays
    for rid, x0, y0, x1, y1 in NEW_ROOMS:
        rect(d, x0, y0, x1, y1, fill=F_OPEN, outline=WALL, width=4)
        c = (x0 + x1) / 2.0
        if y0 == 0:
            room_door(d, c, y1, -1)
        else:
            room_door(d, c, y0, 1)
        label(d, c, (y0 + y1) / 2.0 - 1.6, rid, size=12, bold=True, fill=(140, 136, 126))
        label(d, c, (y0 + y1) / 2.0 + 1.4, "10 x 10  cap 15", size=9, fill=(150, 146, 136))

    d.text((px(40), py(-7.6)), "NORTH", font=font(19, True), fill=INK, anchor="mm")
    d.line([px(40), py(-6.2), px(40), py(-5.0)], fill=INK, width=3)
    d.polygon([(px(40), py(-4.7)), (px(39.1), py(-5.9)), (px(40.9), py(-5.9))], fill=INK)

    label(d, 40, 40, "OPEN FLOOR  80 x 80", size=15, bold=True, fill=(150, 146, 136))
    label(d, 40, 44, "CAP 909  -  LOUNGE ON PAGE TWO", size=12, bold=True, fill=(150, 146, 136))

    label(d, 40, 8.4, "ELEVATORS 5-8  -  L3 TO L9 ONLY", size=11, bold=True, fill=LIFT)
    for i, c in enumerate(LIFT_X, start=5):
        label(d, c, 4.2, "E%d" % i, size=10, bold=True, fill=LIFT)
    label(d, 40, 71.6, "ELEVATORS 1-4  -  LL TO ROOF", size=11, bold=True, fill=LIFT)
    for i, c in enumerate(LIFT_X, start=1):
        label(d, c, 76.4, "E%d" % i, size=10, bold=True, fill=LIFT)

    label(d, 9.5, 40, "8 LOFT ROOMS", size=10, bold=False, fill=(160, 156, 146))
    label(d, 70.5, 40, "8 LOFT ROOMS", size=10, bold=False, fill=(160, 156, 146))

    notes = [
        "L%d is its own page. L3 to L9 use the same plan, one page each." % level,
        "80 x 80, the same as the LL, so every wall stacks.",
        "20 rooms: 16 loft rooms behind the side walls, at 5 to 75 on each side.",
        "4 more rooms, R17 to R20, in the free corner bays: 10 x 10, cap 15.",
        "Elevators 5 to 8: north wall. They serve L3 to L9 only.",
        "Elevators 1 to 4: south wall, the same spot as the LL. LL to roof.",
        "Single door standard: 0.90 x 2.10 m, centred in its opening. 1 unit = 0.475 m.",
        "Cap 969: 909 in the lounge, 60 in the 4 corner rooms.",
    ]
    y = 1102
    for line in notes:
        d.text((OX, y), line, font=font(16), fill=GREY)
        y += 29

    y = draw_facts(d, OX, y + 10, [
        ("Level", "Level %d" % level),
        ("Size", "80 x 80 units"),
        ("Capacity", "969 players: 909 in the lounge, 60 in the 4 corner rooms"),
        ("Rooms", "20: R1 to R16 loft rooms, R17 to R20 corner rooms. 10 x 10, cap 15"),
        ("Room IDs", "L%d-R1 to L%d-R20" % (level, level)),
        ("Room doors", "%s. 16 loft doors at 5 to 75, 4 corner doors" % single_text()),
        ("Lifts", "E1 to E4 south, LL to roof. E5 to E8 north, L3 to L9"),
        ("Lift car", "10 players per car"),
        ("Cost", "46,300 G"),
    ])

    ly = y + 22
    sw = 24
    items = [("Wall", WALL), ("Loft door", INK), ("Lift doors", (214, 222, 232))]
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

    path = "files/the-promenade-l%d-plan-v8.png" % level
    img.save(path)
    print("saved", path, img.size)


for lv in range(3, 10):
    draw_level(lv)
