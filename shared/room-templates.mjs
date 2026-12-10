/**
 * LoftLife furnished room templates.
 *
 * Five default arrangements — studio, one-bedroom, two-bedroom, larger suite
 * and penthouse — built from the existing furniture catalog and the existing
 * 14 × 14 room grid (`gx`, `gz`, `rot`, `wall`). Nothing here is a new room
 * registry or a new furniture catalogue: a template is a list of ordinary
 * `PlacedItem` records plus the surfaces and mood the builder already stores.
 *
 * A template is a *starting point*. Applying it copies its items into the
 * room's own saved layout, so moving a sofa changes that room only and never
 * the template or another player's room. Every function returns fresh objects.
 *
 * Suite types come from `shared/resort-architecture.mjs` (`SUITE_TYPES`). One
 * template serves each home type, so a new resident arrives to a furnished
 * room that matches the suite they were given.
 */

export const ROOM_TEMPLATE_VERSION = 1;

/** The five home types, in the order the builder lists them. */
export const ROOM_TEMPLATE_IDS = Object.freeze([
  'studio',
  'one_bed',
  'two_bed',
  'signature_suite',
  'penthouse',
]);

/** Wall-mounted catalog ids used by the templates. */
export const TEMPLATE_WALL_ITEMS = Object.freeze([
  'world_print_pink',
  'world_print_mono',
  'world_print_landscape',
  'world_light_wall_sconce',
  'string_lights',
  'wall_mounted_tv',
  'mirror_rect',
]);

const GRID = 14;

/**
 * A template item is the same shape the builder saves. `wall` items use `gx`
 * as their position along that wall, exactly like `shared/room-walls.mjs`.
 */
function item(uid, catalogId, gx, gz, rot, color, extra = {}) {
  return { uid, catalogId, gx, gz, rot, color, level: 0, ...extra };
}

function wallItem(uid, catalogId, wall, along, color, extra = {}) {
  return item(uid, catalogId, along, 0, 0, color, { wall, ...extra });
}

/**
 * Studio — one open room: bed and wardrobe along the north side, a lounge in
 * the centre and a work bench by the east wall.
 */
const STUDIO = {
  id: 'studio',
  name: 'Studio',
  blurb: 'One open room with a sleeping corner, a lounge and a work bench.',
  suiteTypes: ['loft-studio'],
  surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
  mood: 'morning',
  items: [
    item('s1', 'essentials_bed_oak', 1, 0, 0, '#c2925e'),
    item('s2', 'essentials_bench', 1, 2, 0, '#c2925e'),
    item('s3', 'essentials_wardrobe', 4, 0, 0, '#8a6c42'),
    item('s4', 'essentials_desk', 8, 0, 0, '#d8be98'),
    item('s5', 'essentials_chair', 8, 1, 0, '#3a3d45'),
    item('s6', 'world_bookcase_oak', 0, 3, 0, '#c2925e'),
    item('s7', 'rug_woven', 1, 10, 0, '#d8ccb4'),
    item('s8', 'world_sofa_charcoal', 5, 13, 0, '#7c9a82'),
    item('s9', 'world_coffee_table_oak', 0, 10, 0, '#c89e6d'),
    item('s10', 'world_armchair_leather', 1, 10, 1, '#3a3d45'),
    item('s11', 'world_light_floor_reading', 0, 5, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    item('s12', 'world_fig_plant', 13, 12, 0, '#4f6b45'),
    item('s13', 'world_monstera', 9, 13, 0, '#c46c4e'),
    item('s14', 'world_light_pendant_dome', 6, 6, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    wallItem('s15', 'world_print_pink', 'north', 3, '#d87a56'),
    wallItem('s16', 'world_print_mono', 'north', 6, '#8d9a83'),
    wallItem('s17', 'world_light_wall_sconce', 'east', 4, '#d4af5a', { active: true, colorTemp: 'warm' }),
  ],
};

/**
 * One-bedroom — a sleeping zone behind the entry, a separate dining pair and a
 * lounge by the west window.
 */
const ONE_BED = {
  id: 'one_bed',
  name: 'One-bedroom',
  blurb: 'A sleeping zone, a two-seat dining pair and a lounge by the west window.',
  suiteTypes: ['garden-deluxe'],
  surfaces: { floor: 'walnut_herringbone', wall: 'sage_plaster' },
  mood: 'morning',
  items: [
    item('o1', 'essentials_bed_oak', 1, 0, 0, '#c2925e'),
    item('o2', 'world_side_table_round', 0, 0, 0, '#c89e6d'),
    item('o3', 'world_side_table_round', 3, 0, 0, '#c89e6d'),
    item('o4', 'essentials_wardrobe', 4, 0, 0, '#8a6c42'),
    item('o5', 'world_bookcase_oak', 5, 0, 0, '#c2925e'),
    item('o6', 'essentials_desk', 7, 0, 0, '#d8be98'),
    item('o7', 'essentials_chair', 7, 1, 0, '#3a3d45'),
    item('o8', 'world_sofa_charcoal', 1, 13, 0, '#7c9a82'),
    item('o9', 'world_coffee_table_oak', 4, 13, 0, '#c89e6d'),
    item('o10', 'world_armchair_lavender', 5, 13, 1, '#d49a45'),
    item('o11', 'rug_woven', 4, 12, 0, '#d8ccb4'),
    item('o12', 'restaurant_table', 6, 13, 0, '#8a6c42'),
    item('o13', 'essentials_chair', 6, 12, 0, '#3a3d45'),
    item('o14', 'essentials_chair', 7, 12, 2, '#3a3d45'),
    item('o15', 'world_light_floor_shade', 13, 5, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    item('o16', 'world_fig_plant', 13, 12, 0, '#4f6b45'),
    wallItem('o17', 'world_print_landscape', 'north', 6, '#c59867'),
    wallItem('o18', 'world_print_mono', 'north', 9, '#8d9a83'),
    wallItem('o19', 'world_light_wall_sconce', 'east', 4, '#d4af5a', { active: true, colorTemp: 'warm' }),
  ],
};

/**
 * Two-bedroom — two beds along the north wall, shared dining and a central
 * lounge that keeps both sleeping zones private.
 */
const TWO_BED = {
  id: 'two_bed',
  name: 'Two-bedroom',
  blurb: 'Two sleeping zones, a central lounge and a shared dining table.',
  suiteTypes: ['atrium-grand'],
  surfaces: { floor: 'walnut_herringbone', wall: 'sage_plaster' },
  mood: 'golden',
  items: [
    item('t1', 'essentials_bed_oak', 1, 0, 0, '#c2925e'),
    item('t2', 'essentials_bed_black', 6, 0, 0, '#8aa8c7'),
    item('t3', 'world_side_table_round', 0, 0, 0, '#c89e6d'),
    item('t4', 'world_side_table_round', 5, 0, 0, '#c89e6d'),
    item('t5', 'essentials_wardrobe', 3, 0, 0, '#8a6c42'),
    item('t6', 'essentials_wardrobe', 9, 0, 0, '#8a6c42'),
    item('t7', 'restaurant_table', 2, 13, 0, '#8a6c42'),
    item('t8', 'essentials_chair', 2, 12, 0, '#3a3d45'),
    item('t9', 'essentials_chair', 3, 12, 2, '#3a3d45'),
    item('t10', 'rug_round', 5, 12, 0, '#6f8570'),
    item('t11', 'world_coffee_table_oak', 8, 13, 0, '#c89e6d'),
    item('t12', 'world_sofa_charcoal', 5, 13, 0, '#7c9a82'),
    item('t13', 'world_armchair_leather', 4, 13, 1, '#3a3d45'),
    item('t14', 'world_armchair_lavender', 9, 13, 3, '#d49a45'),
    item('t15', 'high_top_table', 11, 13, 0, '#2f3233'),
    item('t16', 'world_bar_stool_black', 12, 13, 0, '#a66238'),
    item('t17', 'world_bookcase_oak', 0, 5, 0, '#c2925e'),
    item('t18', 'world_light_floor_shade', 13, 5, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    item('t19', 'world_fern_plant', 13, 12, 0, '#4f6b45'),
    item('t20', 'world_light_pendant_dome', 6, 6, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    wallItem('t21', 'world_print_pink', 'north', 7, '#d87a56'),
    wallItem('t22', 'wall_mounted_tv', 'east', 10, '#353942', { active: true }),
    wallItem('t23', 'string_lights', 'south', 0, '#ffcf8f', { active: true, colorTemp: 'warm' }),
  ],
};

/**
 * Larger suite — a full lounge, a banquet dining group, a bar and a reading
 * corner. Used by the Corner Signature and Terrace Suite characters.
 */
const SIGNATURE_SUITE = {
  id: 'signature_suite',
  name: 'Larger suite',
  blurb: 'A full lounge, banquet dining, a bar and a reading corner.',
  suiteTypes: ['corner-signature', 'terrace-suite'],
  surfaces: { floor: 'terrazzo', wall: 'warm_chalk' },
  mood: 'golden',
  items: [
    item('g1', 'essentials_bed_oak', 1, 0, 0, '#c2925e'),
    item('g2', 'world_side_table_round', 0, 0, 0, '#c89e6d'),
    item('g3', 'world_side_table_round', 3, 0, 0, '#c89e6d'),
    item('g4', 'essentials_wardrobe', 4, 0, 0, '#8a6c42'),
    item('g5', 'essentials_bench', 1, 2, 0, '#c2925e'),
    item('g6', 'banquet_table', 12, 10, 0, '#8a6c42'),
    item('g7', 'essentials_chair', 11, 10, 1, '#3a3d45'),
    item('g8', 'essentials_chair', 12, 9, 0, '#3a3d45'),
    item('g9', 'essentials_chair', 11, 11, 1, '#3a3d45'),
    item('g10', 'essentials_chair', 12, 12, 2, '#3a3d45'),
    item('g11', 'rug_woven', 2, 12, 0, '#d8ccb4'),
    item('g12', 'world_sofa_grey', 2, 13, 0, '#7c9a82'),
    item('g13', 'world_armchair_leather', 1, 13, 1, '#3a3d45'),
    item('g14', 'world_armchair_lavender', 6, 13, 3, '#d49a45'),
    item('g15', 'world_coffee_table_glass', 5, 13, 0, '#c89e6d'),
    item('g16', 'world_bookcase_oak', 0, 6, 0, '#c2925e'),
    item('g17', 'essentials_desk', 12, 13, 0, '#d8be98'),
    item('g18', 'essentials_chair', 11, 12, 2, '#3a3d45'),
    item('g19', 'bar_counter', 8, 13, 0, '#2f3233'),
    item('g20', 'world_bar_stool_black', 7, 13, 0, '#a66238'),
    item('g21', 'world_bar_stool_black', 11, 13, 0, '#a66238'),
    item('g22', 'world_light_floor_reading', 13, 6, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    item('g23', 'world_light_pendant_dome', 3, 8, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    item('g24', 'world_potted_plant', 13, 4, 0, '#4f6b45'),
    item('g25', 'world_fig_plant', 13, 12, 0, '#4f6b45'),
    wallItem('g26', 'world_print_pink', 'north', 6, '#d87a56'),
    wallItem('g27', 'mirror_rect', 'east', 4, '#c9d3bf'),
    wallItem('g28', 'world_light_wall_sconce', 'west', 2, '#d4af5a', { active: true, colorTemp: 'warm' }),
  ],
};

/**
 * Penthouse — the widest glazing: a full lounge, dining for four, a penthouse
 * bar and a work corner.
 */
const PENTHOUSE = {
  id: 'penthouse',
  name: 'Penthouse',
  blurb: 'Full lounge, dining for four, a private bar and a work corner.',
  suiteTypes: ['sky-penthouse'],
  surfaces: { floor: 'concrete', wall: 'charcoal_loft' },
  mood: 'night',
  items: [
    item('p1', 'essentials_bed_black', 1, 0, 0, '#8aa8c7'),
    item('p2', 'world_side_table_round', 0, 0, 0, '#c89e6d'),
    item('p3', 'world_side_table_round', 3, 0, 0, '#c89e6d'),
    item('p4', 'essentials_wardrobe', 4, 0, 0, '#8a6c42'),
    item('p5', 'essentials_bench', 1, 2, 0, '#c2925e'),
    item('p6', 'restaurant_table', 6, 13, 0, '#8a6c42'),
    item('p7', 'essentials_chair', 6, 12, 0, '#3a3d45'),
    item('p8', 'essentials_chair', 7, 12, 2, '#3a3d45'),
    item('p9', 'essentials_chair', 5, 13, 1, '#3a3d45'),
    item('p10', 'essentials_chair', 8, 13, 3, '#3a3d45'),
    item('p11', 'rug_round', 1, 9, 0, '#3a3e44'),
    item('p12', 'world_sofa_charcoal', 7, 0, 0, '#2e3136'),
    item('p13', 'world_armchair_leather', 1, 8, 1, '#3a3d45'),
    item('p14', 'world_armchair_lavender', 0, 7, 3, '#d49a45'),
    item('p15', 'world_coffee_table_glass', 0, 8, 0, '#c89e6d'),
    item('p16', 'bar_counter', 10, 13, 0, '#2f3233'),
    item('p17', 'world_bar_stool_black', 9, 13, 0, '#a66238'),
    item('p18', 'world_bar_stool_black', 13, 13, 0, '#a66238'),
    item('p19', 'world_bookcase_oak', 0, 5, 0, '#c2925e'),
    item('p20', 'essentials_desk', 13, 4, 1, '#d8be98'),
    item('p21', 'essentials_chair', 12, 6, 0, '#3a3d45'),
    item('p22', 'world_light_arc', 0, 13, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    item('p23', 'world_light_pendant_dome', 3, 9, 0, '#d4af5a', { active: true, colorTemp: 'warm' }),
    item('p24', 'world_fig_plant', 13, 12, 0, '#4f6b45'),
    item('p25', 'world_potted_plant', 13, 11, 0, '#4f6b45'),
    item('p26', 'world_fern_plant', 2, 13, 0, '#4f6b45'),
    wallItem('p27', 'wall_mounted_tv', 'east', 10, '#353942', { active: true }),
    wallItem('p28', 'world_print_mono', 'north', 8, '#8d9a83'),
    wallItem('p29', 'world_light_wall_sconce', 'west', 2, '#d4af5a', { active: true, colorTemp: 'warm' }),
    wallItem('p30', 'string_lights', 'north', 5, '#ffcf8f', { active: true, colorTemp: 'warm' }),
  ],
};

/** Every default furnished template. */
export const ROOM_TEMPLATES = Object.freeze([STUDIO, ONE_BED, TWO_BED, SIGNATURE_SUITE, PENTHOUSE]);

const BY_ID = new Map(ROOM_TEMPLATES.map((template) => [template.id, template]));

/** @param {unknown} id */
export function roomTemplateById(id) {
  return BY_ID.get(String(id ?? '')) ?? null;
}

/**
 * The template a suite type starts from (the Meridian six-type catalogue).
 * @param {unknown} suiteTypeId
 */
export function roomTemplateForSuiteType(suiteTypeId) {
  const type = String(suiteTypeId ?? '');
  if (!type) return null;
  return ROOM_TEMPLATES.find((template) => template.suiteTypes.includes(type)) ?? null;
}

/** Fresh copies of a template's items with the template's own uid prefix. */
export function roomTemplateItems(template) {
  if (!template) return [];
  return template.items.map((entry, index) => ({
    ...entry,
    uid: `tpl_${template.id}_${index + 1}`,
  }));
}

/** The room state a template produces: items, surfaces and mood, all copied. */
export function roomTemplateState(template) {
  if (!template) return null;
  return {
    templateId: template.id,
    items: roomTemplateItems(template),
    surfaces: { ...template.surfaces },
    mood: template.mood,
  };
}

/** Summary for the builder's template list. */
export function roomTemplateSummary(template) {
  return {
    id: template.id,
    name: template.name,
    blurb: template.blurb,
    suiteTypes: [...template.suiteTypes],
    surfaces: { ...template.surfaces },
    mood: template.mood,
    itemCount: template.items.length,
  };
}

/**
 * Is a template valid on the existing 14 × 14 grid?
 *
 * `options.isKnownId(catalogId)` lets the server and the tests supply the real
 * catalog. Without it only the shape is checked, which is still enough to catch
 * duplicate uids, off-grid items and wall items on a missing wall.
 *
 * @param {{ isKnownId?: (id: string) => boolean }} [options]
 * @returns {string[]}
 */
export function validateRoomTemplates(options = {}) {
  const problems = [];
  const isKnownId = options.isKnownId;
  if (ROOM_TEMPLATES.length !== ROOM_TEMPLATE_IDS.length) {
    problems.push(`expected ${ROOM_TEMPLATE_IDS.length} templates, found ${ROOM_TEMPLATES.length}`);
  }
  for (const id of ROOM_TEMPLATE_IDS) {
    if (!BY_ID.has(id)) problems.push(`missing template ${id}`);
  }
  const mappedTypes = new Set();
  for (const template of ROOM_TEMPLATES) {
    if (!template.name || !template.blurb) problems.push(`${template.id}: missing name or blurb`);
    if (!template.items.length) problems.push(`${template.id}: has no furniture`);
    const uids = new Set();
    for (const entry of template.items) {
      if (uids.has(entry.uid)) problems.push(`${template.id}: duplicate uid ${entry.uid}`);
      uids.add(entry.uid);
      if (!Number.isInteger(entry.gx) || entry.gx < 0 || entry.gx >= GRID) {
        problems.push(`${template.id}/${entry.uid}: gx is off the grid`);
      }
      if (!Number.isInteger(entry.gz) || entry.gz < 0 || entry.gz >= GRID) {
        problems.push(`${template.id}/${entry.uid}: gz is off the grid`);
      }
      if (![0, 1, 2, 3].includes(entry.rot)) problems.push(`${template.id}/${entry.uid}: bad rotation`);
      if (entry.wall && !['north', 'south', 'east', 'west'].includes(entry.wall)) {
        problems.push(`${template.id}/${entry.uid}: bad wall`);
      }
      if (entry.wall && !TEMPLATE_WALL_ITEMS.includes(entry.catalogId)) {
        problems.push(`${template.id}/${entry.uid}: ${entry.catalogId} is not a wall item`);
      }
      if (!entry.wall && TEMPLATE_WALL_ITEMS.includes(entry.catalogId)) {
        problems.push(`${template.id}/${entry.uid}: ${entry.catalogId} must be mounted on a wall`);
      }
      if (!/^#[0-9a-fA-F]{6}$/.test(String(entry.color))) {
        problems.push(`${template.id}/${entry.uid}: colour must be a hex triplet`);
      }
      if (isKnownId && !isKnownId(entry.catalogId)) {
        problems.push(`${template.id}/${entry.uid}: unknown catalog id ${entry.catalogId}`);
      }
    }
    for (const type of template.suiteTypes) mappedTypes.add(type);
  }
  for (const type of ['loft-studio', 'garden-deluxe', 'atrium-grand', 'corner-signature', 'terrace-suite', 'sky-penthouse']) {
    if (!mappedTypes.has(type)) problems.push(`suite type ${type} has no default template`);
  }
  return problems;
}
