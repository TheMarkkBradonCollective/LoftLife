"""Draw L3 to L9 as one page.

The seven loft floors use the same plan, so one sheet shows it once.
80 x 80, the same as the LL.
North wall: elevators 5 to 8. They serve L3 to L9 only.
South wall: elevators 1 to 4, the same spot as the LL. They go LL to roof.
East and west walls: 10 loft room doors each, at 4 to 76.
"""

from PIL import Image, ImageDraw, ImageFont

from door_std import SINGLE_W, single_text
from plan_facts import draw_facts
from layout import LIFT_X, SIDE_DOORS, ROOMS_PER_FLOOR, ROOM_CAP, FLOOR_CAP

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

LEVELS = [3, 4, 5, 6, 7, 8, 9]
COST = "46,300 G"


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


def draw_page():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    d.text((OX, 48), "THE PROMENADE  -  L3 TO L9", font=font(30, True), fill=INK)
    d.text((OX, 94), "One page for all seven loft floors. L3 to L9 use the same plan, "
                     "so the drawing shows it once.",
           font=font(17), fill=GREY)
    d.text((OX, 120), "%d rooms on each floor: %d loft rooms behind the west wall, "
                      "%d behind the east wall."
           % (ROOMS_PER_FLOOR, len(SIDE_DOORS), len(SIDE_DOORS)),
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

    label(d, 40, 38, "OPEN FLOOR  80 x 80", size=15, bold=True, fill=(150, 146, 136))
    label(d, 40, 42, "CAP 969  -  LOUNGE ON PAGE TWO", size=12, bold=True, fill=(150, 146, 136))
    label(d, 40, 46, "L3  L4  L5  L6  L7  L8  L9  -  THE SAME PLAN", size=10, bold=True,
          fill=(160, 156, 146))

    label(d, 40, 8.4, "ELEVATORS 5-8  -  L3 TO L9 ONLY", size=11, bold=True, fill=LIFT)
    for i, c in enumerate(LIFT_X, start=5):
        label(d, c, 4.2, "E%d" % i, size=10, bold=True, fill=LIFT)
    label(d, 40, 71.6, "ELEVATORS 1-4  -  LL TO ROOF", size=11, bold=True, fill=LIFT)
    for i, c in enumerate(LIFT_X, start=1):
        label(d, c, 76.4, "E%d" % i, size=10, bold=True, fill=LIFT)

    label(d, 9.5, 40, "10 LOFT ROOMS", size=10, bold=False, fill=(160, 156, 146))
    label(d, 70.5, 40, "10 LOFT ROOMS", size=10, bold=False, fill=(160, 156, 146))

    notes = [
        "This sheet covers L3, L4, L5, L6, L7, L8 and L9. Each level has its own page too.",
        "80 x 80, the same as the LL, so every wall stacks from L3 to L9.",
        "%d rooms: %d loft rooms behind each side wall, at 4, 12 ... 76."
        % (ROOMS_PER_FLOOR, len(SIDE_DOORS)),
        "Each room is 8 x 10, 80 square units, cap %d. Ten of them fill the 80 unit wall." % ROOM_CAP,
        "Elevators 5 to 8: north wall. They serve L3 to L9 only.",
        "Elevators 1 to 4: south wall, the same spot as the LL. LL to roof.",
        "Single door standard: 0.90 x 2.10 m, centred in its opening. 1 unit = 0.475 m.",
        "Cap %s on each floor: 969 in the lounge, %d in the %d rooms."
        % (format(FLOOR_CAP, ","), ROOMS_PER_FLOOR * ROOM_CAP, ROOMS_PER_FLOOR),
    ]
    y = 1102
    for line in notes:
        d.text((OX, y), line, font=font(16), fill=GREY)
        y += 29

    y = draw_facts(d, OX, y + 10, [
        ("Levels", "L3, L4, L5, L6, L7, L8, L9  (7 floors, one plan)"),
        ("Size", "80 x 80 units on every floor"),
        ("Capacity", "%s players on each floor: 969 in the lounge, %d in the rooms"
         % (format(FLOOR_CAP, ","), ROOMS_PER_FLOOR * ROOM_CAP)),
        ("Rooms", "%d per floor: R1 to R10 west, R11 to R20 east. 8 x 10, cap %d"
         % (ROOMS_PER_FLOOR, ROOM_CAP)),
        ("Room IDs", "L3-R1 to L3-R20 ... L9-R1 to L9-R20"),
        ("Room doors", "%s. 10 loft doors on each side wall, at 4 to 76" % single_text()),
        ("Lifts", "E1 to E4 south, LL to roof. E5 to E8 north, L3 to L9"),
        ("Lift car", "10 players per car"),
        ("Cost", "%s per floor. %s for all 7 floors" % (COST, "324,100 G")),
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

    path = "files/the-promenade-l3-l9-plan-v1.png"
    img.save(path)
    print("saved", path, img.size)


draw_page()
