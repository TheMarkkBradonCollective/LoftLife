/**
 * Furnished suites: default templates, room access and authorized editors.
 *
 * This extends the existing suite store (`suites.items_json` in
 * `server/db.mjs`) — it does not add a second furniture store. The shared
 * template list is applied through `sanitizeRoomState`, so a template can only
 * produce a layout the normal builder could save.
 *
 * Access rules come from `shared/room-permissions.mjs`:
 *   owner  → full customization, reset, grants
 *   editor → furniture changes only
 *   staff  → full access for support
 *   viewer → read only
 *
 * Shared venues and building spaces are not suites; they stay under the
 * existing Meridian design system, which is staff-only.
 */

import { db, now } from './db.mjs';
import { ApiError, badRequest, forbidden, notFound } from './errors.mjs';
import { sanitizeRoomState } from './validate.mjs';
import { isKnownFurniture } from './economy.mjs';
import { WORLD_STAFF_ROLES } from '../shared/world-access.mjs';
import { roomPlanFor } from '../shared/resort-architecture.mjs';
import {
  ROOM_TEMPLATE_IDS,
  ROOM_TEMPLATES,
  roomTemplateById,
  roomTemplateForSuiteType,
  roomTemplateState,
  roomTemplateSummary,
  validateRoomTemplates,
} from '../shared/room-templates.mjs';
import {
  ROOM_ROLES,
  canEditRoomRole,
  canGrantRoomRole,
  canResetRoomRole,
  roomEditRefusal,
  roomPermissionFor,
  roomRoleFor,
} from '../shared/room-permissions.mjs';

/** @param {unknown} role */
export function isRoomStaff(role) {
  return WORLD_STAFF_ROLES.includes(
    String(role ?? '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_')
  );
}

function suiteRowForOwner(ownerId) {
  return db.prepare('SELECT * FROM suites WHERE owner_id = ?').get(String(ownerId));
}

function suiteRowForNumber(number) {
  return db.prepare('SELECT * FROM suites WHERE number = ?').get(String(number));
}

function accountRole(userId) {
  if (!userId) return null;
  const row = db.prepare('SELECT role FROM users WHERE id = ?').get(String(userId));
  return row?.role ?? null;
}

/** The template a suite starts from: its assigned one, else its suite type's. */
export function defaultTemplateForSuite(row) {
  if (!row) return null;
  const assigned = roomTemplateById(row.suite_template_id);
  if (assigned) return assigned;
  const plan = roomPlanFor(row.number);
  return roomTemplateForSuiteType(plan?.type?.id ?? '');
}

/** Template id assigned to a row. Unassigned rooms report null. */
export function templateIdForSuiteRow(row) {
  return roomTemplateById(row?.suite_template_id)?.id ?? null;
}

/**
 * One actor's permission record for one suite, with its room row.
 * @param {string | null | undefined} actorId
 * @param {object} row
 */
export function suiteAccessForRow(actorId, row) {
  const isOwner = Boolean(actorId && row.owner_id === actorId);
  const isStaff = isRoomStaff(accountRole(actorId));
  const isEditor = Boolean(
    actorId &&
      !isOwner &&
      db
        .prepare('SELECT 1 AS hit FROM suite_editor_grants WHERE suite_id = ? AND user_id = ?')
        .get(row.id, String(actorId))
  );
  const role = roomRoleFor({ isOwner, isEditor, isStaff });
  const permission = roomPermissionFor(role);
  return {
    role,
    label: permission.label,
    canEdit: permission.canEdit,
    canReset: permission.canReset,
    canGrant: permission.canGrant,
    canAssignTemplate: permission.canAssignTemplate,
    isOwner,
    isStaff,
    isEditor,
    ownerId: row.owner_id,
    roomNumber: row.number,
    templateId: templateIdForSuiteRow(row),
    revision: Number(row.layout_revision ?? 0),
  };
}

/** Access to a suite by owner id. */
export function suiteAccessForOwner(actorId, ownerId) {
  const row = suiteRowForOwner(ownerId);
  if (!row) return null;
  return suiteAccessForRow(actorId, row);
}

/** Can this actor change furniture in this owner's suite? */
export function canEditSuiteRoom(actorId, ownerId) {
  const access = suiteAccessForOwner(actorId, ownerId);
  return Boolean(access?.canEdit);
}

/** Raise the shared refusal for a suite row, when the actor may not edit. */
export function assertCanEditSuite(actorId, row) {
  const access = suiteAccessForRow(actorId, row);
  if (!access.canEdit) throw forbidden(roomEditRefusal(access.role));
  return access;
}

function assertCanGrant(actorId, row) {
  const access = suiteAccessForRow(actorId, row);
  if (!access.canGrant) {
    throw forbidden(
      access.role === 'editor' || access.role === 'viewer'
        ? 'Only the suite owner can change who may edit this room.'
        : 'This account cannot change room permissions.'
    );
  }
  return access;
}

/**
 * Validate template content once at startup of this module's user. Cheap: it
 * runs against the shipped catalog, so a typo in a template fails tests rather
 * than a player's room reset.
 * @returns {string[]}
 */
export function validateSuiteTemplates() {
  return validateRoomTemplates({ isKnownId: isKnownFurniture });
}

/** Every template, summarised for the builder. */
export function listSuiteTemplates() {
  return ROOM_TEMPLATES.map((template) => roomTemplateSummary(template));
}

/** Normalised template state: the exact record the suite store accepts. */
export function templateSuiteState(template) {
  if (!template) throw notFound('That room template does not exist.');
  const raw = roomTemplateState(template);
  const state = sanitizeRoomState({ items: raw.items, surfaces: raw.surfaces, mood: raw.mood });
  return { ...state, templateId: template.id };
}

function writeTemplate(row, template) {
  const state = templateSuiteState(template);
  const revision = Number(row.layout_revision ?? 0) + 1;
  db.prepare(
    `UPDATE suites
       SET items_json = ?, surfaces_json = ?, mood = ?, suite_template_id = ?,
           layout_revision = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    JSON.stringify(state.items),
    JSON.stringify(state.surfaces),
    state.mood,
    template.id,
    revision,
    now(),
    row.id
  );
  return {
    id: row.id,
    number: row.number,
    templateId: template.id,
    items: state.items,
    surfaces: state.surfaces,
    mood: state.mood,
    layoutRevision: revision,
  };
}

/**
 * Assign a template to one room and furnish it from that template.
 *
 * The owner or staff may do this. It copies the template into the room's own
 * layout, so the next furniture change is the player's alone: the template and
 * every other room stay untouched.
 *
 * @param {string} actorId
 * @param {string} templateId
 */
export function applySuiteTemplate(actorId, templateId, ownerId = actorId) {
  const row = suiteRowForOwner(ownerId);
  if (!row) throw notFound('Suite not found');
  const access = suiteAccessForRow(actorId, row);
  if (!access.canAssignTemplate) throw forbidden(roomEditRefusal(access.role));
  const template = roomTemplateById(templateId);
  if (!template || !ROOM_TEMPLATE_IDS.includes(template.id)) {
    throw badRequest('That room template does not exist.');
  }
  return { state: writeTemplate(row, template), access: suiteAccessForRow(actorId, suiteRowForOwner(ownerId)) };
}

/**
 * Reset an owned room to its default (assigned or suite-type) template.
 * Authorized only: owner, or staff for support. A visitor and an editor are
 * refused, so a guest can never erase the owner's layout.
 */
export function resetSuiteToTemplate(actorId, ownerId = actorId) {
  const row = suiteRowForOwner(ownerId);
  if (!row) throw notFound('Suite not found');
  const access = suiteAccessForRow(actorId, row);
  if (!access.canReset) throw forbidden(roomEditRefusal(access.role));
  const template = defaultTemplateForSuite(row) ?? ROOM_TEMPLATES[0];
  return { state: writeTemplate(row, template), access: suiteAccessForRow(actorId, suiteRowForOwner(ownerId)) };
}

/** Owners (and staff) who may change a room, for the permissions panel. */
export function listSuiteEditors(actorId, ownerId) {
  const row = suiteRowForOwner(ownerId);
  if (!row) throw notFound('Suite not found');
  const access = suiteAccessForRow(actorId, row);
  if (!access.canEdit) throw forbidden(roomEditRefusal(access.role));
  const rows = db
    .prepare(
      `SELECT g.user_id, g.created_at, u.handle, p.display_name
         FROM suite_editor_grants g
         JOIN users u ON u.id = g.user_id
         LEFT JOIN profiles p ON p.user_id = g.user_id
        WHERE g.suite_id = ?
        ORDER BY g.created_at ASC`
    )
    .all(row.id);
  return rows.map((entry) => ({
    userId: entry.user_id,
    handle: entry.handle,
    name: entry.display_name ?? entry.handle,
    grantedAt: Number(entry.created_at),
  }));
}

/**
 * Give one player furniture rights in your suite. The owner keeps control:
 * only they may grant, and an editor can never grant further access.
 */
export function grantSuiteEditor(actorId, handle, ownerId = actorId) {
  const row = suiteRowForOwner(ownerId);
  if (!row) throw notFound('Suite not found');
  assertCanGrant(actorId, row);
  const target = String(handle ?? '')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  if (!target) throw badRequest('Enter the handle of the player you want to authorize.');
  const user = db.prepare('SELECT id FROM users WHERE handle = ?').get(target);
  if (!user) throw notFound('No player with that handle.');
  if (user.id === row.owner_id) throw badRequest('The owner already has full access.');
  db.prepare(
    `INSERT INTO suite_editor_grants (suite_id, user_id, granted_by, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(suite_id, user_id) DO NOTHING`
  ).run(row.id, user.id, actorId, now());
  return listSuiteEditors(actorId, row.owner_id);
}

/** Remove an editor's furniture rights. Their next edit is refused. */
export function revokeSuiteEditor(actorId, userId) {
  const row = suiteRowForOwner(actorId);
  if (!row) throw notFound('Suite not found');
  assertCanGrant(actorId, row);
  db.prepare('DELETE FROM suite_editor_grants WHERE suite_id = ? AND user_id = ?').run(
    row.id,
    String(userId)
  );
  return listSuiteEditors(actorId, row.owner_id);
}

/**
 * Save one suite's layout with optimistic concurrency.
 *
 * Used by the HTTP save and the realtime channel so both paths persist the
 * same record. `expectedRevision` is optional; when a client sends it and the
 * room has moved on, the write is refused with the current revision instead of
 * silently overwriting another occupant's work.
 *
 * @param {{ suiteId: string, state: object, expectedRevision?: number, templateId?: string|null }} input
 * @returns {{ revision: number, state: object }}
 */
export function writeSuiteState(input) {
  const row = db.prepare('SELECT * FROM suites WHERE id = ?').get(String(input.suiteId));
  if (!row) throw notFound('Suite not found');
  const current = Number(row.layout_revision ?? 0);
  if (input.expectedRevision !== undefined && input.expectedRevision !== null) {
    if (!Number.isInteger(Number(input.expectedRevision)) || Number(input.expectedRevision) < 0) {
      throw badRequest('expectedRevision must be a non-negative integer.');
    }
    if (Number(input.expectedRevision) !== current) {
      throw new ApiError(
        409,
        'room_revision_conflict',
        'This room changed since you loaded it. Reload the room and try again.',
        { revision: current }
      );
    }
  }
  const revision = current + 1;
  db.prepare(
    `UPDATE suites
       SET items_json = ?, surfaces_json = ?, mood = ?, layout_revision = ?,
           suite_template_id = COALESCE(?, suite_template_id), updated_at = ?
     WHERE id = ?`
  ).run(
    JSON.stringify(input.state.items),
    JSON.stringify(input.state.surfaces),
    input.state.mood,
    revision,
    input.templateId ?? null,
    now(),
    row.id
  );
  return { revision, state: input.state };
}

/** For the API: the role list is exported so tests and UI read one source. */
export { ROOM_ROLES, canEditRoomRole, canResetRoomRole, canGrantRoomRole };
