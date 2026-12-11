"""The measured layout of L3 to L9, in game units.

Each floor has 20 rooms, and every room is behind the east or west wall:
  R1  to R10   behind the west wall, north to south
  R11 to R20   behind the east wall, north to south

Each room is 8 wide and 10 deep, 80 square units, cap 12. Ten rooms of 8 units
fill the 80-unit wall exactly, so the doors sit at 4, 12, 20 ... 76.

The plate is one open lounge, 80 x 80, cap 969. The rooms are outside the
plate, so the lounge keeps its full floor and the floor cap is 1,209
(969 in the lounge + 20 x 12).
"""

PLATE_W = 80.0
PLATE_H = 80.0

LIFT_X = (20.5, 33.5, 46.5, 59.5)      # E5-E8 north wall, E1-E4 south wall
LIFT_W = 2.0                           # doors, centre to centre is 13

ROOM_W = 8.0                           # along the wall
ROOM_D = 10.0                          # into the room, behind the wall
ROOM_AREA = ROOM_W * ROOM_D
ROOM_CAP = 12
ROOMS_PER_SIDE = 10
ROOMS_PER_FLOOR = 20
SIDE_DOORS = tuple(4.0 + ROOM_W * i for i in range(ROOMS_PER_SIDE))   # 4 to 76

ROOM_PER_PLAYER = 6.6                  # the lift-car rule, used for every room

LOUNGE_CAP = 969                       # the open floor, unchanged
FLOOR_CAP = 1209                       # 969 in the lounge + 20 x 12

ROOF_W = 92.0
ROOF_H = 80.0


def room_ids(level):
    """The room ids on one floor, in walk order: R1 to R10 west, R11 to R20 east."""
    return ["L%d-R%d" % (level, n) for n in range(1, ROOMS_PER_FLOOR + 1)]
