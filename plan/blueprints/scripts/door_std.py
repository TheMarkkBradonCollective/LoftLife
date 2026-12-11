"""One door standard for every blueprint page.

Single door: 0.90 m wide, 2.10 m high.
Double door: two 0.90 m leaves. Only the big shops 4, 9 and 14 have one.

Scale: 1 unit = 0.475 m. The lift car holds 10 players in 66 square units, so
one player needs 6.6 square units. 6.6 square units is about 1.5 square
metres, which is the floor each player needs. At that scale a 10 x 10 room is
4.75 x 4.75 m, and a 0.90 m door is 1.90 units wide.

Do not use these numbers for lift doors, wing doors or the front doors. Those
are specialised openings and keep their own width.
"""

UNIT_M = 0.475          # metres in one game unit
SINGLE_W_M = 0.90       # ordinary single door, clear width
SINGLE_H_M = 2.10       # ordinary single door, clear height

SINGLE_W = 1.90         # 0.90 m clear, the gap in the wall
SINGLE_H = 4.42         # 2.10 m, in game units
DOUBLE_W = 4.00         # two 0.90 m leaves, 1.80 m clear
WALL_T = 0.50           # wall thickness, 0.24 m. The frame is the wall edge
SWING = 1.90            # clear floor the leaf needs in front of it
END_STUB = 1.50         # shortest wall stub kept beside a door

LIFT_DOOR_W = 2.00      # specialised: double sliding lift doors
WING_DOOR_W = 8.00      # specialised: double wing doors
FRONT_DOOR_W = 12.00    # specialised: the four front leaves


def single_text():
    """Short label for a single door, for a facts table."""
    return "0.90 x 2.10 m (1.9 units wide, 4.4 units high)"


def double_text():
    """Short label for a double door, for a facts table."""
    return "1.80 m clear (4 units, two 0.90 m leaves)"
