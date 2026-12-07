/**
 * Canonical amenity-wing geometry.
 *
 * These are the same room rectangles the 3D builders draw, expressed in the
 * level plan's metres. The resort and entertainment wings keep their local
 * builder coordinates and are translated onto the level plate here; the food
 * court, boutique and back-of-house offices are described from their builder
 * dimensions in this file.
 *
 * The 3D game enters each wing through a portal door. The plan therefore draws
 * the wing as a complete annex with its entrance on the correct wall and an
 * explicit `access` door record, rather than inventing internal corridors
 * between rooms that only connect through the lobby in the game.
 */

function translate(spaces, dx, dz) {
  return spaces.map((space) => ({
    ...space,
    rect: { x: space.x + dx, z: space.z + dz, w: space.w, d: space.d },
    x: undefined,
    z: undefined,
  })).map(({ x, z, ...space }) => space);
}

/** Compact plan labels for narrow rooms; the directory still shows full names. */
const SHORT_NAMES = {
  'wing-fitness': 'Fitness',
  'wing-spa': 'Spa',
  'wing-salon': 'Salon',
  'wing-community': 'Community',
  'wing-locker-men': 'M. Locker',
  'wing-locker-women': 'W. Locker',
  'wing-laundry': 'Laundry',
  'wing-restrooms': 'Restrooms',
  'wing-housekeeping': 'H/K',
  'wing-staff-offices': 'Staff',
  'wing-management': 'Mgmt',
  'wing-maintenance': 'Maint.',
  'wing-storage': 'Storage',
  'wing-break': 'Break',
  'wing-av': 'AV Store',
  'arcade': 'Arcade',
  'theatre': 'Theatre',
  'sports-bar': 'Sports Bar',
  'coat-check': 'Coat Check',
  'sky-lounge': 'Sky Lounge',
  'dance-floor': 'Dance Floor',
  'vip-1': 'VIP 1',
  'vip-2': 'VIP 2',
  'vip-3': 'VIP 3',
  'karaoke-1': 'Karaoke 1',
  'karaoke-2': 'Karaoke 2',
  'restrooms': 'Restrooms',
  'food-pizza': 'Pizza',
  'food-burgers': 'Burgers',
  'food-wok': 'Wok',
  'food-deli': 'Deli',
  'food-sweets': 'Sweets',
  'food-drinks': 'Drinks',
  'food-tray-return': 'Trays',
  'food-entry': 'Entry',
  'boutique-gifts': 'Gifts',
  'boutique-floor': 'Clothing',
  'boutique-fitting': 'Fitting',
  'boutique-mirror': 'Mirror',
  'boutique-stock': 'Stock',
  'boutique-checkout': 'Checkout',
  'boutique-entry': 'Entry',
  'office-reception': 'Reception',
  'office-security': 'Security',
  'office-cubicles': 'Cubicles',
  'office-manager': 'Manager',
  'office-meeting': 'Meeting',
  'office-break': 'Break',
  'office-filing': 'Filing',
};

function withShortNames(spaces) {
  return spaces.map((space) => ({ ...space, short: SHORT_NAMES[space.id] ?? space.name }));
}

/** Local 44 x 34 m resort wing, from src/game/resortWingBuilder.ts. */
const RESORT_LOCAL = [
  // Room bounds are taken from the wing's real partition walls: north-row
  // dividers at x=-8.5/-0.5/7.5, middle-row dividers at -8.5/-2.5/3.5/8.5/
  // 12.5/16.5 and south-row dividers at -7.5/2.5/11.5.
  { id: 'wing-fitness', name: 'Fitness Centre', kind: 'amenity', x: -22, z: -17, w: 13.5, d: 15 },
  { id: 'wing-spa', name: 'Spa', kind: 'amenity', x: -8.5, z: -17, w: 8, d: 15 },
  { id: 'wing-salon', name: 'Beauty Salon', kind: 'amenity', x: -0.5, z: -17, w: 8, d: 15 },
  { id: 'wing-community', name: 'Community & Event Room', kind: 'amenity', x: 7.5, z: -17, w: 14.5, d: 15 },
  { id: 'wing-locker-men', name: "Men's Locker Room", kind: 'service', x: -14, z: 1, w: 5.5, d: 8 },
  { id: 'wing-locker-women', name: "Women's Locker Room", kind: 'service', x: -8.5, z: 1, w: 6, d: 8 },
  { id: 'wing-laundry', name: 'Laundry', kind: 'service', x: -2.5, z: 1, w: 6, d: 8 },
  { id: 'wing-restrooms', name: 'Wing Restrooms', kind: 'service', x: 3.5, z: 1, w: 5, d: 8 },
  { id: 'wing-housekeeping', name: 'Housekeeping', kind: 'service', x: 8.5, z: 1, w: 4, d: 8 },
  { id: 'wing-staff-offices', name: 'Staff Offices', kind: 'service', x: 12.5, z: 1, w: 4, d: 8 },
  { id: 'wing-management', name: 'Management Offices', kind: 'service', x: 16.5, z: 1, w: 4.5, d: 8 },
  { id: 'wing-maintenance', name: 'Maintenance', kind: 'service', x: -21, z: 12, w: 13.5, d: 5 },
  { id: 'wing-storage', name: 'Storage', kind: 'service', x: -7.5, z: 12, w: 10, d: 5 },
  { id: 'wing-break', name: 'Staff Break Room', kind: 'service', x: 2.5, z: 12, w: 9, d: 5 },
  { id: 'wing-av', name: 'Event & AV Store', kind: 'service', x: 11.5, z: 12, w: 9.5, d: 5 },
  { id: 'wing-corridor-north', name: 'North Corridor', kind: 'circulation', x: -14, z: -2, w: 35, d: 3 },
  { id: 'wing-corridor-south', name: 'South Corridor', kind: 'circulation', x: -14, z: 9, w: 35, d: 3 },
  { id: 'wing-connector', name: 'West Connector', kind: 'circulation', x: -19, z: 2, w: 5, d: 6 },
  { id: 'wing-entry', name: 'Amenity Wing Entrance', kind: 'circulation', x: -22, z: 2, w: 3, d: 6 },
];

/** Local 44 x 30 m entertainment wing, from src/game/entertainmentWingBuilder.ts. */
const ENTERTAINMENT_LOCAL = [
  // East rooms run x 2..22, west rooms x -22..-2, with the 4 m promenade
  // between them and 2 m cross/service corridors at z 2.5..4.5 and 9.5..11.5.
  { id: 'arcade', name: 'Arcade', kind: 'amenity', x: 2, z: -5.5, w: 20, d: 8 },
  { id: 'theatre', name: 'Grand Theatre', kind: 'amenity', x: 2, z: -15, w: 20, d: 9.5 },
  { id: 'sports-bar', name: 'Sports Bar & Grill', kind: 'amenity', x: 2, z: 4.5, w: 20, d: 7.5 },
  { id: 'coat-check', name: 'Coat Check', kind: 'service', x: 2, z: 12, w: 4.5, d: 3 },
  { id: 'sky-lounge', name: 'Sky Lounge', kind: 'amenity', x: -22, z: -5, w: 20, d: 7.5 },
  { id: 'dance-floor', name: 'Afterglow Dance Floor', kind: 'amenity', x: -22, z: -15, w: 20, d: 10 },
  { id: 'vip-1', name: 'VIP Room One', kind: 'amenity', x: -22, z: 4.5, w: 7, d: 5 },
  { id: 'vip-2', name: 'VIP Room Two', kind: 'amenity', x: -15, z: 4.5, w: 7, d: 5 },
  { id: 'vip-3', name: 'VIP Room Three', kind: 'amenity', x: -8, z: 4.5, w: 6, d: 5 },
  { id: 'karaoke-1', name: 'Karaoke Room One', kind: 'amenity', x: -22, z: 11.5, w: 7, d: 3.5 },
  { id: 'karaoke-2', name: 'Karaoke Room Two', kind: 'amenity', x: -15, z: 11.5, w: 7, d: 3.5 },
  { id: 'restrooms', name: 'Restrooms', kind: 'service', x: -8, z: 11.5, w: 6, d: 3.5 },
  { id: 'promenade', name: 'Entertainment Promenade', kind: 'circulation', x: -2, z: -15, w: 4, d: 30 },
  { id: 'cross-corridor', name: 'Cross Corridor', kind: 'circulation', x: -22, z: 2.5, w: 44, d: 2 },
  { id: 'side-corridor', name: 'West Service Corridor', kind: 'circulation', x: -22, z: 9.5, w: 20, d: 2 },
];

/**
 * Level 1 annexes. The resort wing's west wall (x = 22.4) overlaps the lobby's
 * east wall so its entrance lands exactly on the `lobby:resort-wing` door.
 * The other blocks are portal-linked annexes and carry their lobby door in
 * `access`, which the drawing labels.
 */
export const LEVEL_ONE_WINGS = Object.freeze([
  {
    id: 'resort-wing',
    name: 'Resort Amenity Wing',
    short: 'RESORT WING',
    plate: { x: 22.4, z: -20.2, w: 44, d: 34 },
    entry: { x: 24, z: 1.8, wall: 'west' },
    access: { doorId: 'lobby:resort-wing', at: { x: 24, z: 1.8 }, label: 'Lobby east door' },
    note: 'Fitness, spa, salon, community, lockers, laundry, housekeeping, offices, maintenance and storage.',
    spaces: withShortNames(translate(RESORT_LOCAL, 44.4, -3.2)),
  },
  {
    id: 'food-court',
    name: 'The Falls Food Court',
    short: 'FOOD COURT',
    plate: { x: -24, z: 22, w: 28, d: 22 },
    entry: { x: -10, z: 44, wall: 'south' },
    access: { doorId: 'lobby:food-court', at: { x: 24, z: -2 }, label: 'Lobby east door' },
    note: 'Cafeteria and five food counters with shared seating.',
    spaces: withShortNames([
      { id: 'food-dining', name: 'Cafeteria & Shared Dining', kind: 'amenity', rect: { x: -19, z: 27, w: 18, d: 9 } },
      { id: 'food-pizza', name: 'Niagara Slice · Pizza', kind: 'amenity', rect: { x: -23.5, z: 23, w: 10.5, d: 4 } },
      { id: 'food-burgers', name: 'Falls Burger Co.', kind: 'amenity', rect: { x: -7, z: 23, w: 10.5, d: 4 } },
      { id: 'food-wok', name: 'Wok & Roll', kind: 'amenity', rect: { x: -24, z: 27, w: 5, d: 9 } },
      { id: 'food-deli', name: 'Deli on Third', kind: 'amenity', rect: { x: -1, z: 27, w: 5, d: 9 } },
      { id: 'food-sweets', name: 'Sweet Niagara', kind: 'amenity', rect: { x: -4, z: 36, w: 8, d: 6 } },
      { id: 'food-drinks', name: 'Drink Station', kind: 'service', rect: { x: -13, z: 22.5, w: 6, d: 2.5 } },
      { id: 'food-tray-return', name: 'Tray Return', kind: 'service', rect: { x: -10, z: 42, w: 4, d: 2 } },
      { id: 'food-entry', name: 'Food Court Entrance', kind: 'circulation', rect: { x: -22, z: 42, w: 4, d: 2 } },
    ]),
  },
  {
    id: 'boutique',
    name: 'The Loft Boutique · Gifts & Clothing',
    short: 'BOUTIQUE',
    plate: { x: 8, z: 24, w: 21, d: 15 },
    entry: { x: 18.5, z: 39, wall: 'south' },
    access: { doorId: 'lobby:boutique', at: { x: 24, z: 6 }, label: 'Lobby east door' },
    note: 'Gift merchandise and the full LoftLife Threads clothing floor.',
    spaces: withShortNames([
      { id: 'boutique-gifts', name: 'Gift Merchandise', kind: 'amenity', rect: { x: 9, z: 26, w: 6, d: 8 } },
      { id: 'boutique-floor', name: 'Clothing Floor', kind: 'amenity', rect: { x: 15, z: 26, w: 7, d: 9 } },
      { id: 'boutique-fitting', name: 'Fitting Rooms', kind: 'service', rect: { x: 22, z: 25, w: 6, d: 3 } },
      { id: 'boutique-mirror', name: 'Mirror & Styling', kind: 'amenity', rect: { x: 22, z: 29, w: 5, d: 3 } },
      { id: 'boutique-stock', name: 'Stock & Service', kind: 'service', rect: { x: 22, z: 33, w: 6, d: 3 } },
      { id: 'boutique-checkout', name: 'Checkout', kind: 'service', rect: { x: 15, z: 35, w: 7, d: 2 } },
      { id: 'boutique-entry', name: 'Boutique Entrance', kind: 'circulation', rect: { x: 17, z: 37.5, w: 3, d: 1.5 } },
    ]),
  },
  {
    id: 'offices',
    name: 'Management & Staff Offices',
    short: 'OFFICES',
    plate: { x: 33, z: 24, w: 22, d: 16 },
    entry: { x: 44, z: 40, wall: 'south' },
    access: { doorId: 'lobby:offices', at: { x: 24, z: 11.6 }, label: 'Lobby east door' },
    note: 'Casino back-of-house administration.',
    spaces: withShortNames([
      { id: 'office-reception', name: 'Reception & Badge Check', kind: 'circulation', rect: { x: 41, z: 37, w: 6, d: 3 } },
      { id: 'office-security', name: 'Security Control Room', kind: 'service', rect: { x: 34, z: 25, w: 7, d: 6 } },
      { id: 'office-cubicles', name: 'Open-Plan Cubicles', kind: 'service', rect: { x: 41, z: 25, w: 8, d: 9 } },
      { id: 'office-manager', name: "Manager's Office", kind: 'service', rect: { x: 49, z: 25, w: 5, d: 5 } },
      { id: 'office-meeting', name: 'Meeting Room', kind: 'service', rect: { x: 49, z: 30, w: 5, d: 4 } },
      { id: 'office-break', name: 'Break Room', kind: 'service', rect: { x: 36, z: 31, w: 5, d: 5 } },
      { id: 'office-filing', name: 'Filing & Time Clock', kind: 'service', rect: { x: 33, z: 31, w: 3, d: 5 } },
    ]),
  },
]);

/**
 * Level 2 entertainment annex. Its south wall sits 0.9 m north of the casino
 * plate, and the entry point is the casino's north doorway at x = 0.
 */
export const LEVEL_TWO_WINGS = Object.freeze([
  {
    id: 'entertainment-wing',
    name: 'Entertainment Wing',
    short: 'ENTERTAINMENT WING',
    plate: { x: -22, z: -44.1, w: 44, d: 30 },
    entry: { x: 0, z: -15, wall: 'south' },
    access: { doorId: 'casino:entertainment-wing', at: { x: 0, z: -15 }, label: 'Casino north doorway' },
    note: 'Arcade, theatre, sports bar, sky lounge, dance floor, VIP and karaoke rooms.',
    spaces: withShortNames(translate(ENTERTAINMENT_LOCAL, 0, -29.1)),
  },
]);

export function wingsForLevel(level) {
  if (Number(level) === 1) return LEVEL_ONE_WINGS;
  if (Number(level) === 2) return LEVEL_TWO_WINGS;
  return [];
}
