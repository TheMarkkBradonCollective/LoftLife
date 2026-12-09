/**
 * The furnished starter suite every new account receives.
 *
 * Mirrors the `cozy_studio` preset in src/game/catalog.ts so a brand-new
 * player opens the door to the same room the prototype shipped with, instead
 * of an empty box. Every catalog id here must exist in economy.FURNITURE_PRICES
 * — `npm test` asserts that.
 */
export const STARTER_SUITE = {
  name: 'Grand Suite 402',
  surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
  mood: 'morning',
  items: [
    { uid: 'p1', catalogId: 'world_rug_lattice', gx: 4, gz: 5, rot: 0, color: '#e7dfd1' },
    { uid: 'p2', catalogId: 'world_sofa_charcoal', gx: 5, gz: 3, rot: 0, color: '#7c9a82' },
    { uid: 'p3', catalogId: 'world_coffee_table_oak', gx: 5, gz: 5, rot: 0, color: '#c89e6d' },
    { uid: 'p4', catalogId: 'world_armchair_lavender', gx: 3, gz: 5, rot: 1, color: '#d49a45' },
    { uid: 'p5', catalogId: 'world_light_arc', gx: 7, gz: 3, rot: 0, color: '#d4af5a', active: true },
    { uid: 'p6', catalogId: 'world_tv_console_black', gx: 5, gz: 0, rot: 0, color: '#9e6238', active: true },
    { uid: 'p7', catalogId: 'world_monstera', gx: 1, gz: 1, rot: 0, color: '#c46c4e' },
    { uid: 'p8', catalogId: 'world_bookcase_oak', gx: 12, gz: 0, rot: 0, color: '#c2925e' },
    { uid: 'p9', catalogId: 'essentials_bed_black', gx: 10, gz: 10, rot: 3, color: '#8aa8c7' },
    { uid: 'p10', catalogId: 'world_tv_flat', gx: 9, gz: 0, rot: 0, color: '#353942', active: true },
    { uid: 'p11', catalogId: 'essentials_desk', gx: 10, gz: 5, rot: 3, color: '#d8be98' },
    { uid: 'p12', catalogId: 'world_bar_stool_black', gx: 9, gz: 5, rot: 1, color: '#a66238' },
    { uid: 'p13', catalogId: 'world_print_pink', gx: 5, gz: 0, rot: 0, wall: 'north', color: '#d87a56' },
    { uid: 'p14', catalogId: 'world_print_landscape', gx: 2, gz: 0, rot: 0, wall: 'north', color: '#c59867' },
    { uid: 'p15', catalogId: 'world_light_table_ceramic', gx: 5, gz: 5, rot: 0, color: '#d8c8b0', active: true, colorTemp: 'warm' },
    { uid: 'p16', catalogId: 'world_light_desk_black', gx: 10, gz: 5, rot: 0, color: '#d4af5a', active: true, colorTemp: 'warm' },
    { uid: 'p17', catalogId: 'world_light_floor_shade', gx: 0, gz: 0, rot: 0, color: '#d4af5a', active: true, colorTemp: 'neutral' },
    { uid: 'p18', catalogId: 'wall_sconce', gx: 0, gz: 9, rot: 0, wall: 'east', color: '#d4af5a', active: true, colorTemp: 'warm' },
    { uid: 'p19', catalogId: 'pendant_dome', gx: 4, gz: 8, rot: 0, color: '#d4af5a', active: true, colorTemp: 'warm' },
    { uid: 'p20', catalogId: 'string_lights', gx: 8, gz: 0, rot: 0, wall: 'north', color: '#ffcf8f', active: true, colorTemp: 'warm' },
  ],
};
