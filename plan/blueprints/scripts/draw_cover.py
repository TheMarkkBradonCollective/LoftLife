"""Draw the cover page: the first sheet of the blueprint set.

No plan on this page. The title, the size of the set and the key facts only.
"""

from PIL import Image, ImageDraw, ImageFont

W, H = 1060, 1720
BG = (255, 255, 255)
INK = (38, 40, 46)
GREY = (90, 92, 100)
FAINT = (150, 146, 136)
LINE = (206, 202, 194)


def font(size, bold=False):
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default(size)


def draw_page():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)

    d.text((80, 150), "FRIENDR    BLUEPRINTS", font=font(15, True), fill=FAINT)

    d.text((80, 250), "THE", font=font(34), fill=FAINT)
    d.text((80, 290), "PROMENADE", font=font(78, True), fill=INK)

    d.line([80, 410, 240, 410], fill=INK, width=5)

    d.text((80, 450), "The blueprint set: the Lower Level to the roof.", font=font(24), fill=GREY)
    d.text((80, 486), "One page for each floor and each wing. Each loft floor has its",
           font=font(24), fill=GREY)
    d.text((80, 522), "own page, and one sheet covers all seven together.",
           font=font(24), fill=GREY)

    rows = [
        ("Pages", "28: this cover, the contents, then 26 building pages"),
        ("Floors", "LL, L1, L2, L3 to L9 and the roof"),
        ("Loft floors", "L3 to L9. 20 rooms on each floor, 8 x 10, cap 12"),
        ("Highest floor", "1,209 players: 969 in the lounge, 240 in the rooms"),
        ("Scale", "1 unit = 0.475 m, on every page"),
        ("Door standard", "0.90 x 2.10 m, centred in its opening"),
        ("Lifts", "E1 to E4 from the LL to the roof. E5 to E8 on L3 to L9"),
    ]
    y = 700
    for k, v in rows:
        d.text((80, y), k, font=font(17, True), fill=FAINT)
        d.text((300, y), v, font=font(18), fill=GREY)
        d.line([80, y + 34, 980, y + 34], fill=LINE, width=1)
        y += 56

    d.text((80, 1500), "Page one of each floor is the shell: walls, doors and lift doors.",
           font=font(18), fill=GREY)
    d.text((80, 1530), "The furniture is a separate set, marked FLOOR PLANS.",
           font=font(18), fill=GREY)

    path = "files/the-promenade-cover-v1.png"
    img.save(path)
    print("saved", path, img.size)


draw_page()
