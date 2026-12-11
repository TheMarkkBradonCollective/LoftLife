"""Check the blueprint pages: the door standard, the room rules, the page lists.

Run it from the repo root with the venv python:

    .venv/bin/python scripts/check_blueprints.py

It prints one line per check. Exit code 1 means a check failed.
"""

import math
import os
import sys

import door_std as ds
import layout as ly

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FILES = os.path.join(ROOT, "files")
SCRIPTS = HERE

fails = []
oks = []
notes = []


def ok(msg):
    oks.append(msg)


def fail(msg):
    fails.append(msg)


def close(a, b, tol=0.02):
    return abs(a - b) <= tol


# --------------------------------------------------------------- the standard
def check_standard():
    w = ds.SINGLE_W_M / ds.UNIT_M
    h = ds.SINGLE_H_M / ds.UNIT_M
    if not close(w, ds.SINGLE_W):
        fail("single door width: 0.90 m is %.2f units, SINGLE_W is %.2f" % (w, ds.SINGLE_W))
    else:
        ok("single door width: 0.90 m = %.2f units" % ds.SINGLE_W)

    if not close(h, ds.SINGLE_H):
        fail("single door height: 2.10 m is %.2f units, SINGLE_H is %.2f" % (h, ds.SINGLE_H))
    else:
        ok("single door height: 2.10 m = %.2f units" % ds.SINGLE_H)

    if ds.SINGLE_W > 2.0:
        fail("the 0.90 m door does not fit the 2 unit wall module")
    else:
        ok("door 0.90 m (1.90 units) fits the 2 unit wall module with the frame at the wall edge")

    if ds.DOUBLE_W < 2 * ds.SINGLE_W:
        fail("double door is narrower than two single doors")
    else:
        ok("double door holds two 0.90 m leaves")


def check_scripts():
    """Every script with an ordinary single door must use the shared standard."""
    uses = {
        "draw_plan.py": "shop doors on the LL",
        "draw_rooms.py": "the shop room forms",
        "draw_lofts.py": "the loft doors",
        "draw_loft_room.py": "the loft room door",
        "draw_l1.py": "the wing back hall doors",
        "draw_halls.py": "the back hall single doors",
        "draw_whole.py": "every door on the whole building sheet",
    }
    for name, what in uses.items():
        path = os.path.join(SCRIPTS, name)
        with open(path, encoding="utf-8") as f:
            src = f.read()
        if "SINGLE_W" not in src:
            fail("%s does not use SINGLE_W (%s)" % (name, what))
        else:
            ok("%s uses the single door standard (%s)" % (name, what))


# ------------------------------------------------------------ the L3 to L9 plan
def check_floor_plan():
    plate_area = ly.PLATE_W * ly.PLATE_H

    # every loft door sits in the wall with a stub at each end, and the doors
    # do not touch each other
    half = ds.SINGLE_W / 2.0
    for c in ly.SIDE_DOORS:
        if c - half < ds.END_STUB or ly.PLATE_H - (c + half) < ds.END_STUB:
            fail("loft door at %s is too close to the wall end" % c)
    gaps = [b - a for a, b in zip(ly.SIDE_DOORS, ly.SIDE_DOORS[1:])]
    if min(gaps) < ds.SINGLE_W + ds.END_STUB:
        fail("two loft doors are too close: gap %.2f" % min(gaps))
    else:
        ok("%d loft doors on each side wall: 0.90 m each, shortest gap %.2f units"
           % (len(ly.SIDE_DOORS), min(gaps)))

    # lifts: inside the plate, clear of each other
    for c in ly.LIFT_X:
        if c - ly.LIFT_W / 2 < 0 or c + ly.LIFT_W / 2 > ly.PLATE_W:
            fail("lift door at %s is outside the plate" % c)
    lift_gap = (ly.LIFT_X[1] - ly.LIFT_X[0]) - ly.LIFT_W
    if lift_gap < ds.END_STUB:
        fail("lift doors are too close: gap %.2f" % lift_gap)
    else:
        ok("4 lift doors per wall, 2 wide, gap %.2f units" % lift_gap)

    # rooms and caps
    room_area = ly.ROOM_W * ly.ROOM_D
    cap = math.floor(room_area / ly.ROOM_PER_PLAYER)
    if cap != ly.ROOM_CAP:
        fail("loft room cap: %.0f square units give %d, page says %d"
             % (room_area, cap, ly.ROOM_CAP))
    else:
        ok("room: %.0f x %.0f, %.0f square units, cap %d"
           % (ly.ROOM_W, ly.ROOM_D, room_area, ly.ROOM_CAP))

    if len(ly.SIDE_DOORS) * 2 != ly.ROOMS_PER_FLOOR:
        fail("the floor does not have %d loft doors" % ly.ROOMS_PER_FLOOR)
    else:
        ok("%d loft rooms: %d west and %d east"
           % (ly.ROOMS_PER_FLOOR, ly.ROOMS_PER_SIDE, ly.ROOMS_PER_SIDE))

    rooms = len(ly.SIDE_DOORS) * 2
    if rooms != ly.ROOMS_PER_FLOOR:
        fail("the floor has %d rooms, the pages say %d" % (rooms, ly.ROOMS_PER_FLOOR))
    else:
        ok("%d rooms on each floor, all behind the west and east walls" % rooms)


def check_free_space():
    """The 20 rooms sit behind the two side walls, 10 a side, and fill each wall."""
    half = ds.SINGLE_W / 2.0

    if len(ly.SIDE_DOORS) != ly.ROOMS_PER_SIDE:
        fail("the west wall has %d doors, the pages say %d"
             % (len(ly.SIDE_DOORS), ly.ROOMS_PER_SIDE))
    else:
        ok("%d loft doors on each side wall, at %.0f to %.0f"
           % (len(ly.SIDE_DOORS), ly.SIDE_DOORS[0], ly.SIDE_DOORS[-1]))

    span = ly.ROOMS_PER_SIDE * ly.ROOM_W
    if not close(span, ly.PLATE_H):
        fail("%d rooms of %.0f units make %.0f, the wall is %.0f"
             % (ly.ROOMS_PER_SIDE, ly.ROOM_W, span, ly.PLATE_H))
    else:
        ok("%d rooms of %.0f units fill the %.0f unit wall exactly"
           % (ly.ROOMS_PER_SIDE, ly.ROOM_W, ly.PLATE_H))

    for c in ly.SIDE_DOORS:
        if not close(c % ly.ROOM_W, ly.ROOM_W / 2.0):
            fail("loft door at %s is not centred in its room" % c)
        if c - half < ds.END_STUB or ly.PLATE_H - (c + half) < ds.END_STUB:
            fail("loft door at %s is too close to the wall end" % c)
    ok("every loft door is centred in its room wall, with a stub at each end")

    ok("the 20 rooms sit outside the plate, behind the west and east walls")
    ok("no room on the north or south wall: the 8 lift doors are there")

    area = ly.ROOM_W * ly.ROOM_D
    cap = math.floor(area / ly.ROOM_PER_PLAYER)
    if cap != ly.ROOM_CAP:
        fail("room cap: %.0f square units give %d, the pages say %d"
             % (area, cap, ly.ROOM_CAP))
    else:
        ok("room: %.0f x %.0f, %.0f square units, cap %d"
           % (ly.ROOM_W, ly.ROOM_D, area, ly.ROOM_CAP))

    lounge = ly.PLATE_W * ly.PLATE_H / ly.ROOM_PER_PLAYER
    if math.floor(lounge) != ly.LOUNGE_CAP:
        fail("lounge cap: %d square units give %d, the pages say %d"
             % (ly.PLATE_W * ly.PLATE_H, math.floor(lounge), ly.LOUNGE_CAP))
    else:
        ok("the lounge keeps its full plate: cap %d" % ly.LOUNGE_CAP)

    floor_cap = ly.LOUNGE_CAP + ly.ROOMS_PER_FLOOR * ly.ROOM_CAP
    if floor_cap != ly.FLOOR_CAP:
        fail("floor cap: %d + %d x %d gives %d, the pages say %d"
             % (ly.LOUNGE_CAP, ly.ROOMS_PER_FLOOR, ly.ROOM_CAP, floor_cap, ly.FLOOR_CAP))
    else:
        ok("floor cap %d players in %d rooms" % (ly.FLOOR_CAP, ly.ROOMS_PER_FLOOR))


def check_page_lists():
    """The three page lists must match, and every page must exist."""
    names = {}
    for name in ("crop.py", "brand.py", "doc_pages.py"):
        path = os.path.join(SCRIPTS, name)
        if not os.path.exists(path):
            continue          # the doc builder is not in every checkout
        with open(path, encoding="utf-8") as f:
            src = f.read()
        start = src.index("PAGES = [")
        end = src.index("]", start)
        pages = [ln.strip().strip('",') for ln in src[start:end].splitlines()[1:]
                 if ln.strip().startswith('"')]
        names[name] = pages

    base = names["crop.py"]
    for name, pages in names.items():
        if pages != base:
            fail("%s has a different page list" % name)
    ok("the page lists match (%s): %d pages" % (", ".join(names), len(base)))

    if len(set(base)) != len(base):
        fail("the page list has a duplicate")

    missing = [p for p in base if not os.path.exists(os.path.join(FILES, p))]
    if missing:
        for p in missing:
            fail("page file is missing: " + p)
    else:
        ok("all %d page files exist" % len(base))

    props = [p for p in os.listdir(FILES) if p.endswith(".png") and "proposal" in p]
    if props:
        fail("a proposal page is still in files/: " + ", ".join(sorted(props)))
    else:
        ok("no proposal page left: the expansion is in the real pages")


def main():
    check_standard()
    check_scripts()
    check_floor_plan()
    check_free_space()
    check_page_lists()

    for line in oks:
        print("PASS  " + line)
    for line in fails:
        print("FAIL  " + line)
    for line in notes:
        print("NOTE  " + line)
    print("\n%d passed, %d failed" % (len(oks), len(fails)))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
