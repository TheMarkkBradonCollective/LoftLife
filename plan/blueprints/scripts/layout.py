"""The measured layout of L3 to L9, in game units.

The draw scripts and the check script both read these numbers, so the page and
the check can not drift apart.

Each floor has 20 rooms:
  R1  to R16   loft rooms behind the side walls, 10 x 10, cap 15
  R17 to R20   corner rooms inside the plate, 10 x 10, cap 15

The rest of the plate is one open lounge, 80 x 80. The 4 new rooms take
400 square units of it, so the lounge cap is 909 and the floor cap is 969.
"""

PLATE_W = 80.0
PLATE_H = 80.0

LIFT_X = (20.5, 33.5, 46.5, 59.5)      # E5-E8 north wall, E1-E4 south wall
LIFT_W = 2.0                           # doors, centre to centre is 13
SIDE_DOORS = (5, 15, 25, 35, 45, 55, 65, 75)   # 8 loft doors on each side wall

LOFT_ROOM = 10.0                       # square
LOFT_CAP = 15
LOFT_ROOMS = 16                        # R1 to R16
ROOM_PER_PLAYER = 6.6                  # the lift-car rule, used for every room

LOUNGE_CAP = 909                       # the open floor after the 4 new rooms
ROOMS_PER_FLOOR = 20                   # 16 loft + 4 corner
FLOOR_CAP = 969                        # 909 in the lounge + 4 x 15

# Empty floor on L3 to L9, measured against the walls. Only the two end bays
# of the north wall and the two end bays of the south wall are free: the side
# walls carry the loft doors, and the 11-unit bays between the lifts leave
# 0.5 units to the lift door, which is too tight for a door of its own.
# Each bay is (x0, y0, x1, y1).
FREE_BAYS = (
    (0.0, 0.0, 19.5, 10.0),        # north wall, west end
    (60.5, 0.0, 80.0, 10.0),       # north wall, east end
    (0.0, 70.0, 19.5, 80.0),       # south wall, west end
    (60.5, 70.0, 80.0, 80.0),      # south wall, east end
)

# The 4 corner rooms: (room id, x0, y0, x1, y1).
# Each one keeps 1.5 units to the nearest lift door and 8 units to the side
# wall, so the lift doors and the 16 loft doors keep their clear floor.
NEW_ROOMS = (
    ("R17", 8.0, 0.0, 18.0, 10.0),     # north west
    ("R18", 62.0, 0.0, 72.0, 10.0),    # north east
    ("R19", 8.0, 70.0, 18.0, 80.0),    # south west
    ("R20", 62.0, 70.0, 72.0, 80.0),   # south east
)


def room_ids(level):
    """The room ids on one floor, in walk order: R1 to R16 loft, R17 to R20."""
    return ["L%d-R%d" % (level, n) for n in range(1, ROOMS_PER_FLOOR + 1)]
