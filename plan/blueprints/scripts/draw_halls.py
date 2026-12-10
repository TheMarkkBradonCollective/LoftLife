"""Draw the four back halls: west and east, on L1 and L2.

Each hall sits behind a side wing. It is thin east to west: 20 x 80.
The wing doors are on one long wall. The lift is across from the double door.
Elevator 10 serves the west halls. Elevator 11 serves the east halls.
Each hall lift runs between L1 and L2 only.
"""

from PIL import Image, ImageDraw, ImageFont

from door_std import SINGLE_W
from plan_facts import draw_facts

S = 12
OX, OY = 410, 270
W, H = 1060, 1800

BG = (255, 255, 255)
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
F_OPEN = (253, 251, 246)
LIFT = (70, 84, 104)

HALL_W = 20
HALL_H = 80
DOOR_Y = [20, 40, 60]
LIFT_Y = 40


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


def run_v(d, x, y0, y1, gaps, width=4):
    cur = y0
    for c, w in sorted(gaps):
        a, b = c - w / 2.0, c + w / 2.0
        if a > cur:
            d.line([px(x), py(cur), px(x), py(a)], fill=WALL, width=width)
        cur = b
    if cur < y1:
        d.line([px(x), py(cur), px(x), py(y1)], fill=WALL, width=width)


def single_door_v(d, c, w, x, into):
    hinge = c - w / 2.0
    d.line([px(x), py(hinge), px(x + into * w), py(hinge)], fill=INK, width=2)
    bb = [px(x - w), py(hinge - w), px(x + w), py(hinge + w)]
    if into > 0:
        d.arc(bb, 0, 90, fill=INK, width=2)
    else:
        d.arc(bb, 90, 180, fill=INK, width=2)


def double_door_v(d, c, w, x, into):
    half = w / 2.0
    arcs = [(0, 90), (270, 360)] if into > 0 else [(90, 180), (180, 270)]
    for hinge, (a0, a1) in zip((c - half, c + half), arcs):
        d.line([px(x), py(hinge), px(x + into * half), py(hinge)], fill=INK, width=2)
        d.arc([px(x - half), py(hinge - half), px(x + half), py(hinge + half)],
              a0, a1, fill=INK, width=2)


def lift_v(d, c, x, into):
    """Double sliding lift doors in a vertical wall at x."""
    half = 2.0
    rect(d, x - 0.7, c - half, x + 0.7, c + half, fill=F_OPEN, outline=LIFT, width=2)
    lx = x + into * 1.1
    d.line([px(lx), py(c - half), px(lx), py(c - 0.25)], fill=LIFT, width=3)
    d.line([px(lx), py(c + 0.25), px(lx), py(c + half)], fill=LIFT, width=3)


def draw_hall(level, side, lift, path):
    """side is 'west' or 'east'. The wing is on the opposite side of the hall."""
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    title = "THE PROMENADE  -  %s BACK HALL  -  %s" % (side.upper(), level)
    d.text((130, 48), title, font=font(30, True), fill=INK)
    d.text((130, 94), "Behind the %s wing on %s. Thin east to west: 20 x 80." % (side, level),
           font=font(17), fill=GREY)
    d.text((130, 120), "The wing doors are on one long wall. The lift is across from the double door.",
           font=font(17), fill=GREY)
    d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

    rect(d, 0, 0, HALL_W, HALL_H, fill=F_OPEN)
    rect(d, 0, 0, HALL_W, HALL_H, outline=WALL, width=5)

    # The wing wall: the double door at 40, a single door at 20 and at 60.
    wing_x = HALL_W if side == "west" else 0
    into = -1 if side == "west" else 1
    run_v(d, wing_x, 0, HALL_H, [(40, 8), (20, SINGLE_W), (60, SINGLE_W)])
    double_door_v(d, 40, 8, wing_x, into)
    for c in (20, 60):
        single_door_v(d, c, SINGLE_W, wing_x, into)

    # The lift, across from the double door.
    lift_x = 0 if side == "west" else HALL_W
    lift_v(d, LIFT_Y, lift_x, -into)

    d.text((px(HALL_W / 2.0), py(-7.0)), "NORTH", font=font(18, True), fill=INK, anchor="mm")
    d.line([px(HALL_W / 2.0), py(-5.8), px(HALL_W / 2.0), py(-4.8)], fill=INK, width=3)
    d.polygon([(px(HALL_W / 2.0), py(-4.5)), (px(HALL_W / 2.0 - 0.9), py(-5.7)),
               (px(HALL_W / 2.0 + 0.9), py(-5.7))], fill=INK)

    # Callouts, to the right of the thin plan.
    cx = HALL_W + 6
    d.text((px(cx), py(30)), "%s BACK HALL  20 x 80" % side.upper(), font=font(15, True), fill=(120, 116, 104))
    d.text((px(cx), py(36)), "CAP 240", font=font(13, True), fill=(120, 116, 104))
    d.text((px(cx), py(44)), "LIFT %s  -  L1 TO L2 ONLY" % lift, font=font(13, True), fill=LIFT)
    d.text((px(cx), py(50)), "DOUBLE DOOR TO THE %s WING" % side.upper(), font=font(13, True),
           fill=(150, 146, 136))
    d.text((px(cx), py(56)), "SINGLE DOORS AT 20 AND 60", font=font(13, True), fill=(150, 146, 136))

    notes = [
        "The %s back hall on %s: 20 x 80, thin east to west." % (side, level),
        "It sits behind the %s wing. The wing is the room next door." % side,
        "Double door at 40, single doors at 20 and 60, in the %s wall." % ("east" if side == "west" else "west"),
        "Lift %s is across from the double door, at 40 in the %s wall." % (lift, side),
        "Lift %s runs between L1 and L2 only. It does not go to the LL or the roof." % lift,
        "The hall is the same on L1 and L2. Each floor has its own page.",
        "Cap 240. No rooms, no shops, no furniture.",
    ]
    y = 1270
    for line in notes:
        d.text((130, y), line, font=font(16), fill=GREY)
        y += 27

    y = draw_facts(d, 130, y + 10, [
        ("Level", level),
        ("Size", "20 x 80 units"),
        ("Capacity", "240 players"),
        ("Doors", "Double door at 40. Single doors 0.90 m wide at 20 and 60"),
        ("Leads to", "The %s %s wing" % (level, side)),
        ("Lift", "%s, %s wall. L1 to L2 only. 10 players per car" % (lift, side)),
        ("Rooms", "None. The hall is one open room"),
        ("Cost", "11,600 G"),
    ])

    ly = y + 22
    sw = 24
    items = [("Wall", WALL), ("Door and swing", INK), ("Lift doors", (214, 222, 232))]
    x = 130
    for name, col in items:
        d.rectangle([x, ly, x + sw, ly + sw], fill=col, outline=(120, 120, 126), width=2)
        d.text((x + sw + 9, ly + 4), name, font=font(15), fill=INK)
        x += sw + 12 + d.textlength(name, font=font(15)) + 24

    sy = ly + 54
    d.line([130, sy, 130 + 10 * S, sy], fill=INK, width=3)
    d.line([130, sy - 6, 130, sy + 6], fill=INK, width=3)
    d.line([130 + 10 * S, sy - 6, 130 + 10 * S, sy + 6], fill=INK, width=3)
    d.text((130 + 10 * S + 12, sy - 10), "10 units", font=font(16), fill=INK)

    img.save(path)
    print("saved", path, img.size)


draw_hall("L1", "west", "E10", "files/the-promenade-l1-west-hall-v2.png")
draw_hall("L1", "east", "E11", "files/the-promenade-l1-east-hall-v2.png")
draw_hall("L2", "west", "E10", "files/the-promenade-l2-west-hall-v2.png")
draw_hall("L2", "east", "E11", "files/the-promenade-l2-east-hall-v2.png")
