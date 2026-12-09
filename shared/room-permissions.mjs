/**
 * Room customization permissions.
 *
 * One rule set, used by the HTTP API, the realtime gateway and the builder's
 * UI. Customizing a room is not the same as visiting it:
 *
 *   owner   the suite's owner: full customization, template reset, grants
 *   editor  a player the owner authorized: furniture changes only
 *   staff   LoftLife staff: full access for support and shared venues
 *   viewer  everyone else: view only
 *
 * A public venue or shared building space has no resident owner, so only staff
 * may change it. Those spaces are the Meridian shells (`server/meridianDesigns.mjs`);
 * this module only decides the role, and each caller maps it to its own store.
 */

export const ROOM_ROLES = Object.freeze(['owner', 'editor', 'staff', 'viewer']);

const ROOM_PERMISSIONS = Object.freeze({
  owner: {
    role: 'owner',
    label: 'Owner',
    canEdit: true,
    canReset: true,
    canGrant: true,
    canAssignTemplate: true,
  },
  editor: {
    role: 'editor',
    label: 'Editor',
    canEdit: true,
    canReset: false,
    canGrant: false,
    canAssignTemplate: false,
  },
  staff: {
    role: 'staff',
    label: 'Staff',
    canEdit: true,
    canReset: true,
    canGrant: false,
    canAssignTemplate: true,
  },
  viewer: {
    role: 'viewer',
    label: 'Viewer',
    canEdit: false,
    canReset: false,
    canGrant: false,
    canAssignTemplate: false,
  },
});

/**
 * Resolve one actor's role in one room. Staff wins over ownership so a support
 * account keeps access to a suite whose owner is absent; an owner wins over an
 * editor grant. Shared spaces skip the owner/editor checks entirely.
 *
 * @param {{ isOwner?: boolean, isEditor?: boolean, isStaff?: boolean, isSharedSpace?: boolean }} input
 */
export function roomRoleFor(input = {}) {
  if (input.isStaff) return 'staff';
  if (input.isSharedSpace) return 'viewer';
  if (input.isOwner) return 'owner';
  if (input.isEditor) return 'editor';
  return 'viewer';
}

/** The permission record for a role. Always returns a record. */
export function roomPermissionFor(role) {
  return ROOM_PERMISSIONS[ROOM_ROLES.includes(role) ? role : 'viewer'];
}

/** Can this role change furniture? */
export function canEditRoomRole(role) {
  return roomPermissionFor(role).canEdit;
}

/** Can this role reset the room to its template? */
export function canResetRoomRole(role) {
  return roomPermissionFor(role).canReset;
}

/** Can this role grant or revoke editors? */
export function canGrantRoomRole(role) {
  return roomPermissionFor(role).canGrant;
}

/**
 * Message for a refused edit. Identical on the server and in the UI, so the
 * hint a player sees matches the reason the server gives.
 * @param {string} role
 */
export function roomEditRefusal(role) {
  if (role === 'viewer') return 'Only the owner, an authorized editor or staff can change this room.';
  if (role === 'editor') return 'Only the owner can reset this room or change who may edit it.';
  return 'You cannot make that change.';
}
