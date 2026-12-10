"""Draw the loft room page: a square room with the door centred.

One page for every room on L3 to L9: the 16 loft rooms and the 4 corner rooms.
Same design as every other page.
"""

from PIL import Image, ImageDraw, ImageFont

from door_std import SINGLE_W, single_text
from plan_facts import draw_facts

W, H = 1060, 1450
S = 60
OX, OY = 230, 250

BG = (255, 255, 255)
INK = (38, 40, 46)
WALL = (44, 47, 55)
GREY = (90, 92, 100)
F_FLOOR = (250, 247, 240)

SIZE = 10.0      # the room is square: 10 x 10
DOOR_W = SINGLE_W     # the single door standard: 0.90 m wide, 2.10 m high


def px(u):
    return OX + u * S


def py(v):
    return OY + v * S


def font(size, bold=False):
    try:
        return ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)

d.text((130, 46), "THE PROMENADE  -  LOFT ROOM  -  L3 TO L9", font=font(30, True), fill=INK)
d.text((130, 92), "One page for every room on L3 to L9: 16 loft rooms and 4 corner rooms.",
       font=font(17), fill=GREY)
d.text((130, 118), "The door is centred in the south wall: 0.90 m wide, 2.10 m high. It is a trigger.",
       font=font(17), fill=GREY)
d.text((950, 58), "BLUEPRINTS", font=font(15, True), fill=(150, 146, 136), anchor="ra")

# the room
d.rectangle([px(0), py(0), px(SIZE), py(SIZE)], fill=F_FLOOR, outline=WALL, width=6)

# the door: a gap in the south wall, one leaf and a swing arc
half = DOOR_W / 2.0
c = SIZE / 2.0
d.rectangle([px(c - half), py(SIZE - 0.35), px(c + half), py(SIZE + 0.35)], fill=BG)
d.line([px(c - half), py(SIZE), px(c - half), py(SIZE - DOOR_W)], fill=INK, width=3)
d.arc([px(c - half - DOOR_W), py(SIZE - DOOR_W),
        px(c - half + DOOR_W), py(SIZE + DOOR_W)], 270, 360, fill=INK, width=3)

# labels
d.text((px(c), py(2.6)), "LOFT ROOM  10 x 10", font=font(20, True), fill=(150, 146, 136), anchor="mm")
d.text((px(c), py(4.2)), "CAP 15", font=font(15, True), fill=(150, 146, 136), anchor="mm")

# notes
notes = [
    "The room is square: 10 x 10, 100 square units.",
    "The door is centred in the south wall, 0.90 m wide and 2.10 m high. One leaf, swinging in.",
    "The opening is 0.90 m clear in a 0.24 m wall. The leaf needs 0.90 m of clear floor in front of it.",
    "The door is a trigger: the room is separate from the floor, not a walk-in.",
    "Cap 15 players, at the same 6.6 square units each as the lift car.",
    "Nothing else is built here yet. Furniture, if any, goes on page two.",
]
y = 900
for line in notes:
    d.text((130, y), line, font=font(15), fill=GREY)
    y += 26

# facts
y = draw_facts(d, 130, y + 14, [
    ("Level", "L3 to L9. 20 rooms on each floor"),
    ("Size", "10 x 10 units, 100 square units"),
    ("Capacity", "15 players, 6.6 square units each"),
    ("Door", "%s, centred in the south wall" % single_text()),
    ("Leads to", "The floor, at 5, 15, 25, 35, 45, 55, 65 and 75"),
    ("Rooms", "One room. Nothing else inside"),
    ("Cost", "In the floor cost"),
])

# legend and scale
ly = y + 24
sw = 22
items = [("Wall", WALL), ("Door", INK)]
x = 130
for name, col in items:
    d.rectangle([x, ly, x + sw, ly + sw], fill=col, outline=(120, 120, 126), width=2)
    d.text((x + sw + 9, ly + 3), name, font=font(14), fill=INK)
    x += sw + 12 + d.textlength(name, font=font(14)) + 22

sy = ly + 52
d.line([130, sy, 130 + 5 * S, sy], fill=INK, width=3)
d.line([130, sy - 6, 130, sy + 6], fill=INK, width=3)
d.line([130 + 5 * S, sy - 6, 130 + 5 * S, sy + 6], fill=INK, width=3)
d.text((130 + 5 * S + 12, sy - 10), "5 units", font=font(15), fill=INK)

img.save("files/the-promenade-loft-room-v6.png")
print("saved loft room", img.size)
