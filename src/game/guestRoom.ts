/**
 * Default hotel room for a guest stay, furnished with the Essentials set.
 *
 * The north wall is the headboard wall; the south window wall is left clear.
 * The bathroom (#67, south-east / north-east corner) and the built-in closet
 * stay clear, and every solid piece is flush to a wall (or, for the two
 * sittable pieces, to the bed/desk) so nothing can be walked behind. A guest
 * may rearrange this; the gateway broadcasts the result and drops it when the
 * guest session ends.
 */
import type { LightingMood, PlacedItem, RoomSurfaceConfig } from './types';

export const GUEST_ROOM_SURFACES: RoomSurfaceConfig = {
  floor: 'terrazzo',
  wall: 'warm_chalk',
};

// No lamps in the Essentials set, so the room opens in daylight.
export const GUEST_ROOM_MOOD: LightingMood = 'morning';

export const GUEST_ROOM_ITEMS: PlacedItem[] = [];\n\n/* Legacy furnishing set retained in history only; the foundation starts empty.\nconst LEGACY_GUEST_ROOM_ITEMS: PlacedItem[] = [
  // Both beds against the north wall, heads to the wall, feet into the room.
  { uid: 'g-bed-black', catalogId: 'essentials_bed_black', gx: 1, gz: 0, rot: 0, color: '#3b3d42' },
  { uid: 'g-bed-oak', catalogId: 'essentials_bed_oak', gx: 7, gz: 0, rot: 0, color: '#c9a273' },
  // Nightstands flank the black bed, both flush to the north wall.
  { uid: 'g-night-black', catalogId: 'essentials_nightstand_black', gx: 0, gz: 0, rot: 0, color: '#24262b' },
  { uid: 'g-night-oak', catalogId: 'essentials_nightstand_oak', gx: 3, gz: 0, rot: 0, color: '#c9a273' },
  // Wardrobe on the west wall, doors into the room.
  { uid: 'g-wardrobe', catalogId: 'essentials_wardrobe', gx: 0, gz: 2, rot: 1, color: '#f4f2ee' },
  // Bench at the foot of the black bed, flush to it.
  { uid: 'g-bench', catalogId: 'essentials_bench', gx: 1, gz: 2, rot: 0, color: '#8f9194' },
  // Linen accents in a row along the north wall between the beds.
  { uid: 'g-pillow-pink', catalogId: 'essentials_pillow_pink', gx: 4, gz: 0, rot: 0, color: '#e2a9b3' },
  { uid: 'g-pillow-blue', catalogId: 'essentials_pillow_blue', gx: 5, gz: 0, rot: 0, color: '#a3c1d6' },
  { uid: 'g-blanket', catalogId: 'essentials_blanket', gx: 6, gz: 0, rot: 0, color: '#8f9194' },
  // Dresser and basket on the east wall, clear of the closet (gz 7–9).
  { uid: 'g-dresser', catalogId: 'essentials_dresser', gx: 13, gz: 12, rot: 3, color: '#c9a273' },
  { uid: 'g-basket', catalogId: 'essentials_laundry_basket', gx: 13, gz: 13, rot: 2, color: '#b69872' },
  // Tall floor mirror against the west wall, south of the wardrobe.
  { uid: 'g-floor-mirror', catalogId: 'essentials_floor_mirror', gx: 0, gz: 6, rot: 1, color: '#24262b' },
  // Writing desk under the south wall, chair tucked against it.
  { uid: 'g-desk', catalogId: 'essentials_desk', gx: 5, gz: 13, rot: 2, color: '#f4f2ee' },
  { uid: 'g-desk-chair', catalogId: 'essentials_chair', gx: 5, gz: 12, rot: 0, color: '#24262b' },
  // Rectangular mirror on the south wall, east of the window run (gx 3–10).
  { uid: 'g-wall-mirror', catalogId: 'essentials_wall_mirror', gx: 11, gz: 0, rot: 0, wall: 'south', color: '#24262b' },
];\n*/\n\nexport function guestRoomSnapshot() {
  return {
    items: GUEST_ROOM_ITEMS.map((item) => ({ ...item })),
    surfaces: { ...GUEST_ROOM_SURFACES },
    mood: GUEST_ROOM_MOOD,
    roomName: 'Loft Room',
  };
}
