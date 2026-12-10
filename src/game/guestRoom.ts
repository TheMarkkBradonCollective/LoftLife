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

export const GUEST_ROOM_ITEMS: PlacedItem[] = [];\n\nexport function guestRoomSnapshot() {
  return {
    items: GUEST_ROOM_ITEMS.map((item) => ({ ...item })),
    surfaces: { ...GUEST_ROOM_SURFACES },
    mood: GUEST_ROOM_MOOD,
    roomName: 'Loft Room',
  };
}
