"""Draw L3 to L9: one page per level.

80 x 80, the same as the LL.
North wall: elevators 5 to 8. They serve L3 to L9 only.
South wall: elevators 1 to 4, the same spot as the LL. They go LL to roof.
East and west walls: 10 loft room doors each, at 4 to 76.
"""

from PIL import Image, ImageDraw, ImageFont

from door_std import SINGLE_W, single_text
from plan_facts import draw_facts
from layout import LIFT_X, SIDE_DOORS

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
    d.text((OX, 120), "20 rooms: 10 loft rooms behind the west wall, 10 behind the east wall.",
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

    d.text((px(40), py(-7.6)), "NORTH", font=font(19, True), fill=INK, anchor="mm")
    d.line([px(40), py(-6.2), px(40), py(-5.0)], fill=INK, width=3)
    d.polygon([(px(40), py(-4.7)), (px(39.1), py(-5.9)), (px(40.9), py(-5.9))], fill=INK)

    label(d, 40, 40, "OPEN FLOOR  80 x 80", size=15, bold=True, fill=(150, 146, 136))
    label(d, 40, 44, "CAP 969  -  LOUNGE ON PAGE TWO", size=12, bold=True, fill=(150, 146, 136))

    label(d, 40, 8.4, "ELEVATORS 5-8  -  L3 TO L9 ONLY", size=11, bold=True, fill=LIFT)
    for i, c in enumerate(LIFT_X, start=5):
        label(d, c, 4.2, "E%d" % i, size=10, bold=True, fill=LIFT)
    label(d, 40, 71.6, "ELEVATORS 1-4  -  LL TO ROOF", size=11, bold=True, fill=LIFT)
    for i, c in enumerate(LIFT_X, start=1):
        label(d, c, 76.4, "E%d" % i, size=10, bold=True, fill=LIFT)

    label(d, 9.5, 40, "10 LOFT ROOMS", size=10, bold=False, fill=(160, 156, 146))
    label(d, 70.5, 40, "10 LOFT ROOMS", size=10, bold=False, fill=(160, 156, 146))

    notes = [
        "L%d is its own page. L3 to L9 use the same plan, one page each." % level,
        "80 x 80, the same as the LL, so every wall stacks.",
        "20 rooms: 10 loft rooms behind each side wall, at 4, 12 ... 76.",
        "Each room is 8 x 10, 80 square units, cap 12. Ten of them fill the 80 unit wall.",
        "Elevators 5 to 8: north wall. They serve L3 to L9 only.",
        "Elevators 1 to 4: south wall, the same spot as the LL. LL to roof.",
        "Single door standard: 0.90 x 2.10 m, centred in its opening. 1 unit = 0.475 m.",
        "Cap 1,209: 969 in the lounge, 240 in the 20 rooms.",
    ]
    y = 1102
    for line in notes:
        d.text((OX, y), line, font=font(16), fill=GREY)
        y += 29

    y = draw_facts(d, OX, y + 10, [
        ("Level", "Level %d" % level),
        ("Size", "80 x 80 units"),
        ("Capacity", "1,209 players: 969 in the lounge, 240 in the 20 rooms"),
        ("Rooms", "20: R1 to R10 west, R11 to R20 east. 8 x 10, cap 12"),
        ("Room IDs", "L%d-R1 to L%d-R20" % (level, level)),
        ("Room doors", "%s. 10 loft doors on each side wall, at 4 to 76" % single_text()),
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
