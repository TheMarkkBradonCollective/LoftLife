# The Promenade — blueprints

Every page of the building, labelled. One page per floor and per wing.
Rooms that are twins share one form, the same way the lift car page covers
every car. Page one is the shell: walls, doors and lift doors. Every page one
is marked BLUEPRINTS. Page two is the furniture. Every page two is marked
FLOOR PLANS.

Scale: 1 unit = 0.475 m. The lift car holds 10 players, so 6.6 square units
hold one player. Every cap below uses that rule.

One door standard: a single door is 0.90 m wide and 2.10 m high, that is
1.90 x 4.42 units. It is centred in its opening. Double doors, lift doors,
wing doors and the front doors keep their own width.

## Floors

| # | Page | Level | Size | Cap | File |
|---|---|---|---|---|---|
| 1 | LL, page one | Lower Level | 80 × 80 | 250 | the-promenade-ll-plan-v24.png |
| 2 | LL, page two | Lower Level | 80 × 80 | 250 | the-promenade-ll-furniture-v1.png |
| 3 | L1, page one | Level 1 | 120 × 80 | 1,450 | the-promenade-l1-plan-v4.png |
| 4 | L1, page two | Level 1 | 120 × 80 | 1,450 | the-promenade-l1-furniture-v1.png |
| 5 | L2, page one | Level 2 | 120 × 80 | 1,450 | the-promenade-l2-plan-v5.png |
| 6 | L2, page two | Level 2 | 120 × 80 | 1,450 | the-promenade-l2-furniture-v1.png |
| 7 | L3, page one | Level 3 | 80 × 80 | 969 | the-promenade-l3-plan-v8.png |
| 8 | L4, page one | Level 4 | 80 × 80 | 969 | the-promenade-l4-plan-v8.png |
| 9 | L5, page one | Level 5 | 80 × 80 | 969 | the-promenade-l5-plan-v8.png |
| 10 | L6, page one | Level 6 | 80 × 80 | 969 | the-promenade-l6-plan-v8.png |
| 11 | L7, page one | Level 7 | 80 × 80 | 969 | the-promenade-l7-plan-v8.png |
| 12 | L8, page one | Level 8 | 80 × 80 | 969 | the-promenade-l8-plan-v8.png |
| 13 | L9, page one | Level 9 | 80 × 80 | 969 | the-promenade-l9-plan-v8.png |
| 14 | Roof (R) | Roof | 92 × 80 | 1,110 | the-promenade-roof-plan-v5.png |

## Wings

Each wing has its own page. Nothing is shared between floors.

| # | Page | Level | Size | Cap | File |
|---|---|---|---|---|---|
| 15 | West wing | L1 | 140 × 80 | 1,690 | the-promenade-l1-west-wing-v4.png |
| 16 | East wing | L1 | 140 × 80 | 1,690 | the-promenade-l1-east-wing-v4.png |
| 17 | West wing | L2 | 140 × 80 | 1,690 | the-promenade-l2-west-wing-v4.png |
| 18 | East wing | L2 | 140 × 80 | 1,690 | the-promenade-l2-east-wing-v4.png |
| 19 | North wing | L2 | 120 × 80 | 1,450 | the-promenade-l2-north-wing-v2.png |

## Rooms

Twins share one form. Two pages cover the 17 shops.

| # | Page | Size | Cap | Used by | File |
|---|---|---|---|---|---|
| 20 | Loft room | 10 × 10 | 15 | All 20 rooms on each of L3 to L9 | the-promenade-loft-room-v6.png |
| 21 | Lift car | 11 × 6 | 10 | All 11 cars | the-promenade-elevator-v4.png |
| 22 | Shop room, default | 12 × 10 | 18 | Shops 1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 15, 16, 17 | the-promenade-shop-room-v3.png |
| 23 | Shop room, big | 16 × 10 | 24 | Shops 4, 9, 14 | the-promenade-shop-room-big-v2.png |

## Rooms on each floor of L3 to L9

Each floor has 20 rooms, all 10 × 10, cap 15, one 0.90 × 2.10 m door each.
The room id is the floor plus the number: L3-R1 to L3-R20, and so on.

| Room ids | Where | Door |
|---|---|---|
| L3-R1 to R8 | Loft rooms behind the west wall, north to south, at 5, 15, 25, 35, 45, 55, 65 and 75 | In the west wall, 0.90 m |
| L3-R9 to R16 | Loft rooms behind the east wall, same order | In the east wall, 0.90 m |
| L3-R17 | North west corner, inside the plate, 8 to 18 by 0 to 10 | In its south wall, 0.90 m, into the lounge |
| L3-R18 | North east corner, 62 to 72 by 0 to 10 | In its south wall, 0.90 m |
| L3-R19 | South west corner, 8 to 18 by 70 to 80 | In its north wall, 0.90 m |
| L3-R20 | South east corner, 62 to 72 by 70 to 80 | In its north wall, 0.90 m |

The open lounge keeps 6,000 square units, cap 909. The floor cap is 969.

## Lifts

| Bank | Doors | Wall | Stops |
|---|---|---|---|
| E1 to E4 | 4 double doors | South | LL to roof |
| E5 to E8 | 4 double doors | North | L3 to L9 only |

The bank is centred on each floor: 20.5, 33.5, 46.5 and 59.5 on the 80-wide
floors; 40.5, 53.5, 66.5 and 79.5 on the 120-wide floors.

## How the pages are made

The pages are drawn by Python scripts with Pillow. Each script writes its pages
into this folder:

| Script | Pages |
|---|---|
| draw_plan.py | LL, page one |
| draw_furniture.py | LL, L1 and L2, page two |
| draw_l1.py | L1, L2 and the five wings |
| draw_halls.py | The four back halls |
| draw_lofts.py | L3 to L9 |
| draw_roof.py | Roof (R) |
| draw_loft_room.py | All 20 room forms on L3 to L9 |
| draw_rooms.py | The two shop room forms |
| draw_whole.py | The whole building |
| draw_elevator.py | The lift car page |
| door_std.py | The one door standard, shared by every page |
| layout.py | The measured layout of L3 to L9 |

## Checks

`.venv/bin/python scripts/check_blueprints.py` checks the door standard, the
L3 to L9 layout, the 4 free bays, the room caps and the page lists. It prints
PASS or FAIL for each item and exits 1 on a failure.
