/**
 * Hotel doorbell authorisation rules.
 *
 * Shared by the Node gateway and the Cloudflare Durable Object so both
 * runtimes refuse the same requests for the same reasons. The owner is
 * identified from the suite row, never from the request body, and the owner's
 * live location comes from the presence attachment rather than the visitor.
 */

import { DOOR_STAFF_ROLES } from './doors.mjs';

export const DOORBELL_TIMEOUT_MS = 45_000;

/**
 * @param {{
 *   suite: { owner_id?: string } | null | undefined,
 *   requesterId?: string | null,
 *   requesterIsGuest?: boolean,
 *   ownerOnline?: boolean,
 *   ownerLocation?: string | null,
 * }} input
 * @returns {{ ok: boolean, reason: string }}
 */
export function doorbellAvailability({
  suite,
  requesterId,
  requesterIsGuest,
  ownerOnline,
  ownerLocation,
}) {
  if (!requesterId) return { ok: false, reason: 'sign_in' };
  if (requesterIsGuest) return { ok: false, reason: 'guest' };
  if (!suite || !suite.owner_id) return { ok: false, reason: 'not_found' };
  if (suite.owner_id === requesterId) return { ok: false, reason: 'own_room' };
  if (!ownerOnline) return { ok: false, reason: 'offline' };
  if (ownerLocation !== 'room') return { ok: false, reason: 'not_in_room' };
  return { ok: true, reason: 'ok' };
}

/**
 * Whether the door menu may offer "Ring the doorbell" at all.
 *
 * This is the client-side half of `doorbellAvailability`: it hides the option
 * whenever the answer is knowable without asking the gateway. A guest can
 * never ring a resident suite, a vacant suite has nobody to ring, staff and
 * the owner have their own access, and only a locked suite entry has a bell.
 * The gateway still decides offline / not-in-room at ring time.
 *
 * @param {{
 *   door: { id?: string, locked?: boolean, ownerId?: string | null } | null | undefined,
 *   userId?: string | null,
 *   role?: string | null,
 * }} input
 * @returns {{ ok: boolean, reason: string, roomNumber?: string }}
 */
export function doorbellOffer({ door, userId, role }) {
  const id = String(door?.id ?? '');
  if (!id.startsWith('suite-entry:')) return { ok: false, reason: 'not_suite' };
  const roomNumber = id.slice('suite-entry:'.length);
  if (!isDoorbellRoomNumber(roomNumber)) return { ok: false, reason: 'not_found' };
  if (!door?.locked) return { ok: false, reason: 'unlocked' };
  if (!userId) return { ok: false, reason: 'sign_in' };
  if (role === 'guest') return { ok: false, reason: 'guest' };
  if (DOOR_STAFF_ROLES.includes(String(role ?? ''))) return { ok: false, reason: 'staff' };
  if (!door.ownerId) return { ok: false, reason: 'not_found' };
  if (door.ownerId === userId) return { ok: false, reason: 'own_room' };
  return { ok: true, reason: 'ok', roomNumber };
}

/** Human-readable reasons shown to the visitor. */
export const DOORBELL_REASON_TEXT = {
  not_suite: 'Only a suite entry door has a doorbell.',
  unlocked: 'This door is already unlocked — just open it.',
  staff: 'Hotel staff can open this door directly.',
  sign_in: 'Sign in to ring a suite doorbell.',
  guest: 'Guest visits cannot ring resident suites. Create an account to visit.',
  not_found: 'That suite does not belong to a registered resident.',
  own_room: 'That is your own suite — use your keycard.',
  offline: 'Nobody answered: the owner is offline.',
  not_in_room: 'Nobody answered: the owner is not in their suite right now.',
  expired: 'The doorbell timed out. Try again when the owner is home.',
  declined: 'The owner declined the visit.',
  ok: '',
};

/** @param {string} roomNumber */
export function isDoorbellRoomNumber(roomNumber) {
  const value = String(roomNumber ?? '');
  return /^[3-8](0[1-9]|[1-4][0-9])$/.test(value);
}
