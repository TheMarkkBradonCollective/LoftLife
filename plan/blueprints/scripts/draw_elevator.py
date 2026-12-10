"""Draw the elevator blueprint.

One page: the car plan, and a chart that shows which lift stops at which floor.
The car is 11 x 6 and holds 10 players. The door is 4 wide, the same as the
lift doors on the floor pages.
"""

from PIL import Image, ImageDraw, ImageFont

from plan_facts import draw_facts

S = 26
OX, OY = 130, 250
W, H = 1060, 1160

BG = (255, 255, 255)
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
F_OPEN = (246, 248, 251)
F_DOOR = (186, 160, 126)
F_LAMP = (250, 240, 208)
ACCENT = (176, 92, 58)
LIFT = (70, 84, 104)
BAND = (246, 244, 239)
LINE = (206, 202, 194)

FLOORS = ["ROOF (R)", "L9", "L8", "L7", "L6", "L5", "L4", "L3", "L2", "L1", "LL"]
UPPER = {"ROOF (R)", "L9", "L8", "L7", "L6", "L5", "L4", "L3"}
LOW = {"L1", "L2"}

BANKS = [
    ("E1-E4", lambda f: True),
    ("E5-E8", lambda f: f in UPPER),
    ("E10", lambda f: f in LOW),
    ("E11", lambda f: f in LOW),
]


def px(u):
    return OX + u * S


def py(v):
    return OY + v * S


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


def box(d, x0, y0, x1, y1, fill=None, outline=None, width=2):
    d.rectangle([px(x0), py(y0), px(x1), py(y1)], fill=fill, outline=outline, width=width)


img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

d.text((OX, 46), "THE PROMENADE  -  ELEVATOR", font=font(30, True), fill=INK)
d.text((OX, 92), "One car, 11 x 6, cap 10. The door is 4 wide, the same as the lift doors on the floors.",
       font=font(17), fill=GREY)
d.text((OX, 118), "Eleven lifts in four banks. The chart shows which bank stops at which floor.",
       font=font(17), fill=GREY)
d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

# --- the car -----------------------------------------------------------
box(d, 0, 0, 11, 6, fill=F_OPEN, outline=WALL, width=5)

# door, 4 wide, centred on the south wall
box(d, 3.5, 5.5, 7.5, 6.3, fill=F_DOOR, outline=(140, 118, 88), width=2)
d.line([px(5.5), py(5.6), px(5.5), py(6.2)], fill=(120, 100, 74), width=2)

# ceiling light
box(d, 4.5, 0.5, 6.5, 1.3, fill=F_LAMP, outline=(206, 190, 140), width=2)

# control panel on the east wall
box(d, 10.2, 2.3, 10.8, 3.7, fill=ACCENT, outline=(140, 70, 42), width=2)

# 10 standing spots, 2 rows of 5
for row_y in (2.7, 4.4):
    for i in range(5):
        cxs = 1.5 + i * 1.9
        d.ellipse([px(cxs) - 13, py(row_y) - 13, px(cxs) + 13, py(row_y) + 13],
                  fill=(198, 210, 226), outline=(120, 136, 158), width=2)

d.text((px(5.5), py(7.4)), "CAR  11 x 6  -  CAP 10", font=font(14, True), fill=(120, 116, 104), anchor="mm")
d.text((px(5.5), py(8.3)), "DOOR 4 WIDE, CENTRED", font=font(12, True), fill=(150, 146, 136), anchor="mm")

# --- the chart ---------------------------------------------------------
CX, CY = 560, 250
ROW = 26
COLS = [700, 770, 840, 910]

d.text((CX, CY - 24), "WHICH LIFT STOPS WHERE", font=font(13, True), fill=(150, 146, 136))
for (name, _), x in zip(BANKS, COLS):
    d.text((x, CY), name, font=font(13, True), fill=LIFT, anchor="ma")

y = CY + 26
for i, floor in enumerate(FLOORS):
    if i % 2 == 0:
        d.rectangle([CX, y - 2, 950, y + ROW - 4], fill=BAND)
    d.text((CX, y + 4), floor, font=font(13, True), fill=INK)
    for (name, stops), x in zip(BANKS, COLS):
        if stops(floor):
            d.ellipse([x - 6, y + 6, x + 6, y + 18], fill=LIFT)
        else:
            d.line([x - 6, y + 12, x + 6, y + 12], fill=(206, 202, 194), width=2)
    y += ROW

d.rectangle([CX, CY + 22, 950, y - 2], outline=LINE, width=1)

d.text((CX, y + 12), "A dot is a stop. A line is no stop.", font=font(13), fill=GREY)
d.text((CX, y + 34), "E1-E4 run the full height. E5-E8 start at L3.", font=font(13), fill=GREY)
d.text((CX, y + 56), "E10 and E11 only run between L1 and L2.", font=font(13), fill=GREY)

# --- notes -------------------------------------------------------------
notes = [
    "The car is a room that moves: 11 x 6, 66 square units, 10 players.",
    "The door is 4 wide and sits in the middle of one long wall. Every floor page uses the same 4.",
    "The panel is on the east wall, by the door. Players pick a floor there.",
    "The light is in the ceiling. The car is never dark.",
    "10 standing spots: 2 rows of 5. A full car leaves 10 players behind.",
    "4 cars in the lobby move 40 players a trip. A full L1 is 1,450 players.",
]
ny = 640
for line in notes:
    d.text((OX, ny), line, font=font(15), fill=GREY)
    ny += 26

# --- facts -------------------------------------------------------------
ny = draw_facts(d, OX, ny + 14, [
    ("Car", "11 x 6 units, 66 square units"),
    ("Capacity", "10 players, 6.6 square units each"),
    ("Door", "4 wide, double sliding, centred on one long wall"),
    ("Banks", "E1-E4, E5-E8, E10, E11"),
    ("Stops", "E1-E4: LL to roof. E5-E8: L3 to L9 and the roof. E10, E11: L1 and L2"),
    ("Cars", "11 in all: 4 + 4 + 1 + 1"),
    ("Cost", "In the floor cost"),
])

# --- legend and scale --------------------------------------------------
ly = ny + 24
sw = 22
items = [("Wall", WALL), ("Door", F_DOOR), ("Panel", ACCENT), ("Light", F_LAMP)]
x = OX
for name, col in items:
    d.rectangle([x, ly, x + sw, ly + sw], fill=col, outline=(120, 120, 126), width=2)
    d.text((x + sw + 9, ly + 3), name, font=font(14), fill=INK)
    x += sw + 12 + d.textlength(name, font=font(14)) + 22

sy = ly + 52
d.line([OX, sy, OX + 5 * S, sy], fill=INK, width=3)
d.line([OX, sy - 6, OX, sy + 6], fill=INK, width=3)
d.line([OX + 5 * S, sy - 6, OX + 5 * S, sy + 6], fill=INK, width=3)
d.text((OX + 5 * S + 12, sy - 10), "5 units", font=font(15), fill=INK)

img.save("files/the-promenade-elevator-v1.png")
print("saved elevator", img.size)
