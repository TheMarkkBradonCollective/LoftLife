/**
 * Default hotel room for a guest stay.
 *
 * The south wall is the window wall already built into the suite. The bed
 * faces it from the north wall. The bathroom (#67, south-east / north-east
 * corner) and the built-in closet stay clear, and every solid piece is flush
 * to a wall so nothing can be walked behind. Guests may rearrange this; the
 * gateway broadcasts the result and drops it when the guest session ends.
 */
import type { LightingMood, PlacedItem, RoomSurfaceConfig } from './types';

export const GUEST_ROOM_SURFACES: RoomSurfaceConfig = {
  floor: 'walnut_herringbone',
  wall: 'warm_chalk',
};

export const GUEST_ROOM_MOOD: LightingMood = 'night';

export const GUEST_ROOM_ITEMS: PlacedItem[] = [
  // Bed against the north wall, facing the south window.
  { uid: 'g-bed', catalogId: 'king_bed', gx: 1, gz: 0, rot: 0, color: '#e8e1d4' },
  { uid: 'g-night-l', catalogId: 'nightstand', gx: 0, gz: 0, rot: 0, color: '#684730' },
  { uid: 'g-night-r', catalogId: 'nightstand', gx: 4, gz: 0, rot: 0, color: '#684730' },
  { uid: 'g-lamp-l', catalogId: 'table_lamp', gx: 0, gz: 0, rot: 0, color: '#d8c8b0', active: true, brightness: 1, colorTemp: 'warm' },
  { uid: 'g-lamp-r', catalogId: 'table_lamp', gx: 4, gz: 0, rot: 0, color: '#d8c8b0', active: true, brightness: 0.85, colorTemp: 'warm' },
  // Dresser and armchair flush to the window wall, fronts toward the room.
  // The TV console is the synced-media spot on the east wall; rot 3 turns its
  // screen (local +Z) west, into the room, not into the wall.
  { uid: 'g-dresser', catalogId: 'dresser', gx: 1, gz: 13, rot: 2, color: '#684730' },
  { uid: 'g-chair', catalogId: 'armchair', gx: 11, gz: 13, rot: 2, color: '#3f6b56' },
  { uid: 'g-tv', catalogId: 'tv_console', gx: 13, gz: 10, rot: 3, color: '#2e2d30', active: true },
  // Desk under the west window, chair pulled up to it, luggage rack by the door.
  { uid: 'g-desk', catalogId: 'office_desk', gx: 0, gz: 4, rot: 1, color: '#c89e6d' },
  { uid: 'g-desk-lamp', catalogId: 'desk_lamp', gx: 0, gz: 4, rot: 0, color: '#d4af5a', active: true, colorTemp: 'warm' },
  { uid: 'g-desk-chair', catalogId: 'office_chair', gx: 1, gz: 4, rot: 1, color: '#262930' },
  { uid: 'g-luggage', catalogId: 'luggage_rack', gx: 0, gz: 8, rot: 0, color: '#684730' },
  { uid: 'g-floor-lamp', catalogId: 'floor_lamp', gx: 13, gz: 6, rot: 0, color: '#d4af5a', active: true, colorTemp: 'neutral' },
  { uid: 'g-sconce', catalogId: 'wall_sconce', gx: 0, gz: 7, rot: 0, wall: 'east', color: '#d4af5a', active: true, colorTemp: 'warm' },
  { uid: 'g-mirror', catalogId: 'wall_mirror', gx: 1, gz: 0, rot: 0, wall: 'south', color: '#d4af5a' },
  { uid: 'g-pendant', catalogId: 'pendant_dome', gx: 6, gz: 7, rot: 0, color: '#d4af5a', active: true, colorTemp: 'warm' },
  { uid: 'g-string', catalogId: 'string_lights', gx: 8, gz: 0, rot: 0, wall: 'north', color: '#ffcf8f', active: true, colorTemp: 'warm' },
  { uid: 'g-rug', catalogId: 'woven_rug', gx: 5, gz: 6, rot: 0, color: '#4b5f7e' },
];

export function guestRoomSnapshot() {
  return {
    items: GUEST_ROOM_ITEMS.map((item) => ({ ...item })),
    surfaces: { ...GUEST_ROOM_SURFACES },
    mood: GUEST_ROOM_MOOD,
    roomName: 'Guest Room',
  };
}
