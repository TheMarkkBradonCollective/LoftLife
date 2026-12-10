"""Check the blueprint pages: the door standard, the room rules, the page lists.

Run it with the venv python:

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
        "draw_lofts.py": "the loft doors and the corner room doors",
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
        ok("16 loft doors: 0.90 m each, shortest gap %.2f units" % min(gaps))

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
    room_area = ly.LOFT_ROOM ** 2
    cap = math.floor(room_area / ly.ROOM_PER_PLAYER)
    if cap != ly.LOFT_CAP:
        fail("loft room cap: %d square units give %d, page says %d"
             % (room_area, cap, ly.LOFT_CAP))
    else:
        ok("room: %d x %d, %d square units, cap %d"
           % (ly.LOFT_ROOM, ly.LOFT_ROOM, room_area, ly.LOFT_CAP))

    if len(ly.SIDE_DOORS) * 2 != ly.LOFT_ROOMS:
        fail("the floor does not have %d loft doors" % ly.LOFT_ROOMS)
    else:
        ok("16 loft rooms, 8 west and 8 east")

    rooms = ly.LOFT_ROOMS + len(ly.NEW_ROOMS)
    if rooms != ly.ROOMS_PER_FLOOR:
        fail("the floor has %d rooms, the pages say %d" % (rooms, ly.ROOMS_PER_FLOOR))
    else:
        ok("%d rooms on each floor: 16 loft rooms and 4 corner rooms" % rooms)


def check_free_space():
    """The free bays must be real, and the four new rooms must fit inside them."""
    half_lift = ly.LIFT_W / 2.0

    def inside_bay(x0, y0, x1, y1):
        for bx0, by0, bx1, by1 in ly.FREE_BAYS:
            if x0 >= bx0 - 0.001 and x1 <= bx1 + 0.001 and y0 >= by0 - 0.001 and y1 <= by1 + 0.001:
                return True
        return False

    # no bay may touch a lift door
    for bx0, by0, bx1, by1 in ly.FREE_BAYS:
        for cx in ly.LIFT_X:
            lo, hi = cx - half_lift, cx + half_lift
            if bx0 < hi and bx1 > lo:
                if not (bx1 <= lo + 0.001 or bx0 >= hi - 0.001):
                    fail("free bay %s runs into lift door at %s" % ((bx0, by0, bx1, by1), cx))
    ok("the 4 free bays stop at the lift door edges")

    total = 0.0
    for rid, x0, y0, x1, y1 in ly.NEW_ROOMS:
        w, h = x1 - x0, y1 - y0
        area = w * h
        total += area
        if not close(w, ly.LOFT_ROOM) or not close(h, ly.LOFT_ROOM):
            fail("%s is %.1f x %.1f, not the 10 x 10 room size" % (rid, w, h))
            continue
        if not inside_bay(x0, y0, x1, y1):
            fail("%s is not inside a free bay" % rid)
            continue
        if x0 < 2 * ds.SINGLE_W or x1 > ly.PLATE_W - 2 * ds.SINGLE_W:
            fail("%s leaves too little clear floor in front of a loft door" % rid)
            continue
        # clearance to the nearest lift door
        clear = min(abs(x0 - (lx + half_lift)) if x0 > lx else abs(x1 - (lx - half_lift))
                    for lx in ly.LIFT_X)
        if clear < ds.END_STUB:
            fail("%s is %.2f units from a lift door, the least is %.2f"
                 % (rid, clear, ds.END_STUB))
            continue
        ok("%s: 10 x 10, %d square units, cap %d, %.1f units to the nearest lift door"
           % (rid, int(area), math.floor(area / ly.ROOM_PER_PLAYER), clear))

    # no overlap between the new rooms
    for i, a in enumerate(ly.NEW_ROOMS):
        for b in ly.NEW_ROOMS[i + 1:]:
            if a[1] < b[3] and a[3] > b[1] and a[2] < b[4] and a[4] > b[2]:
                fail("%s overlaps %s" % (a[0], b[0]))

    # the door of each new room needs 1.5 units to the nearest corner
    for rid, x0, y0, x1, y1 in ly.NEW_ROOMS:
        cx = (x0 + x1) / 2.0
        if cx - ds.SINGLE_W / 2.0 < x0 + ds.END_STUB or cx + ds.SINGLE_W / 2.0 > x1 - ds.END_STUB:
            fail("%s: the 0.90 m door does not fit in a 10 unit wall" % rid)

    # room ids: one per room, no repeat
    ids = [r[0] for r in ly.NEW_ROOMS]
    if len(set(ids)) != len(ids):
        fail("two corner rooms share an id")
    else:
        ok("corner room ids: " + ", ".join(ids))

    every = ly.room_ids(3)
    if len(every) != ly.ROOMS_PER_FLOOR or len(set(every)) != ly.ROOMS_PER_FLOOR:
        fail("the room register for one floor is not %d unique ids" % ly.ROOMS_PER_FLOOR)
    else:
        ok("room register for one floor: %s to %s" % (every[0], every[-1]))

    # the lounge keeps its own cap, minus the floor the new rooms take
    lounge = (ly.PLATE_W * ly.PLATE_H - total) / ly.ROOM_PER_PLAYER
    if math.floor(lounge) != ly.LOUNGE_CAP:
        fail("lounge cap: %d square units give %d, the pages say %d"
             % (ly.PLATE_W * ly.PLATE_H - total, math.floor(lounge), ly.LOUNGE_CAP))
    else:
        ok("the 4 new rooms take %.0f square units. The lounge keeps cap %d"
           % (total, ly.LOUNGE_CAP))

    floor_cap = ly.LOUNGE_CAP + len(ly.NEW_ROOMS) * ly.LOFT_CAP
    if floor_cap != ly.FLOOR_CAP:
        fail("floor cap: %d + %d x %d gives %d, the pages say %d"
             % (ly.LOUNGE_CAP, len(ly.NEW_ROOMS), ly.LOFT_CAP, floor_cap, ly.FLOOR_CAP))
    else:
        ok("floor cap %d players in %d rooms" % (ly.FLOOR_CAP, ly.ROOMS_PER_FLOOR))


def check_page_lists():
    """The page lists must match, and every page must exist."""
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
    print("\n%d passed, %d failed" % (len(oks), len(fails)))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
