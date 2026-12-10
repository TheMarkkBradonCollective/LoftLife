# The Promenade — blueprints

Every page of the building, labelled. One page per room, one page per floor.
Page one is the shell: walls, doors and lift doors. Every page one is marked BLUEPRINTS.
Page two is the furniture. Every page two is marked FLOOR PLANS.

Scale: 1 unit = 1 game unit. The lift car holds 10 players, so 6.6 square units
hold one player. Every cap below uses that rule.

## Floors

| # | Page | Level | Size | Cap | File |
|---|---|---|---|---|---|
| 1 | LL, page one | Lower Level | 80 × 80 | 250 | the-promenade-ll-plan-v23.png |
| 2 | LL, page two | Lower Level | 80 × 80 | 250 | the-promenade-ll-furniture-v1.png |
| 3 | L1, page one | Level 1 | 120 × 80 | 1,450 | the-promenade-l1-plan-v4.png |
| 4 | L1, page two | Level 1 | 120 × 80 | 1,450 | the-promenade-l1-furniture-v1.png |
| 5 | L2, page one | Level 2 | 120 × 80 | 1,450 | the-promenade-l2-plan-v5.png |
| 6 | L2, page two | Level 2 | 120 × 80 | 1,450 | the-promenade-l2-furniture-v1.png |
| 7 | L3, page one | Level 3 | 80 × 80 | 970 | the-promenade-l3-plan-v6.png |
| 8 | L4, page one | Level 4 | 80 × 80 | 970 | the-promenade-l4-plan-v6.png |
| 9 | L5, page one | Level 5 | 80 × 80 | 970 | the-promenade-l5-plan-v6.png |
| 10 | L6, page one | Level 6 | 80 × 80 | 970 | the-promenade-l6-plan-v6.png |
| 11 | L7, page one | Level 7 | 80 × 80 | 970 | the-promenade-l7-plan-v6.png |
| 12 | L8, page one | Level 8 | 80 × 80 | 970 | the-promenade-l8-plan-v6.png |
| 13 | L9, page one | Level 9 | 80 × 80 | 970 | the-promenade-l9-plan-v6.png |
| 14 | Roof (R) | Roof | 92 × 80 | 1,110 | the-promenade-roof-plan-v4.png |

## Wings

Each wing has its own page. Nothing is shared between floors.

| # | Page | Level | Size | Cap | File |
|---|---|---|---|---|---|
| 15 | West wing | L1 | 140 × 80 | 1,690 | the-promenade-l1-west-wing-v3.png |
| 16 | East wing | L1 | 140 × 80 | 1,690 | the-promenade-l1-east-wing-v3.png |
| 17 | West wing | L2 | 140 × 80 | 1,690 | the-promenade-l2-west-wing-v3.png |
| 18 | East wing | L2 | 140 × 80 | 1,690 | the-promenade-l2-east-wing-v3.png |
| 19 | North wing | L2 | 120 × 80 | 1,450 | the-promenade-l2-north-wing-v2.png |

## Rooms

| # | Page | Size | Cap | File |
|---|---|---|---|---|
| 20 | Room (loft room) | 10 × 10 | 15 | the-promenade-loft-room-v3.png |
| 21 | Lift car | 11 × 6 | 10 | the-promenade-lift-car-room-v3.png |
| 22 | Shop 1 | 12 × 10 | 18 | the-promenade-shop-01.png |
| 23 | Shop 2 | 12 × 10 | 18 | the-promenade-shop-02.png |
| 24 | Shop 3 | 12 × 10 | 18 | the-promenade-shop-03.png |
| 25 | Shop 4 (big) | 16 × 10 | 24 | the-promenade-shop-04.png |
| 26 | Shop 5 | 12 × 10 | 18 | the-promenade-shop-05.png |
| 27 | Shop 6 | 12 × 10 | 18 | the-promenade-shop-06.png |
| 28 | Shop 7 | 12 × 10 | 18 | the-promenade-shop-07.png |
| 29 | Shop 8 | 12 × 10 | 18 | the-promenade-shop-08.png |
| 30 | Shop 9 (big) | 16 × 10 | 24 | the-promenade-shop-09.png |
| 31 | Shop 10 | 12 × 10 | 18 | the-promenade-shop-10.png |
| 32 | Shop 11 | 12 × 10 | 18 | the-promenade-shop-11.png |
| 33 | Shop 12 | 12 × 10 | 18 | the-promenade-shop-12.png |
| 34 | Shop 13 | 12 × 10 | 18 | the-promenade-shop-13.png |
| 35 | Shop 14 (big) | 16 × 10 | 24 | the-promenade-shop-14.png |
| 36 | Shop 15 | 12 × 10 | 18 | the-promenade-shop-15.png |
| 37 | Shop 16 | 12 × 10 | 18 | the-promenade-shop-16.png |
| 38 | Shop 17 | 12 × 10 | 18 | the-promenade-shop-17.png |

## Lifts

| Bank | Doors | Wall | Stops |
|---|---|---|---|
| E1 to E4 | 4 double doors | South | LL to roof |
| E5 to E8 | 4 double doors | North | L3 to L9, and the roof |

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
| draw_loft_room.py | Room |
| draw_rooms.py | Shops 1 to 17 |
| draw_whole.py | The whole building |
| draw_elevator.py | The lift car page |
