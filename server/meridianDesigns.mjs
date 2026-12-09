/**
 * Persistent, versioned Meridian room designs.
 *
 * The database is the existing Node SQLite store (`server/db.mjs`), not a new
 * service: one current row per shell in `meridian_room_designs` and one
 * append-only row per publish in `meridian_room_design_revisions`. A rollback
 * is a new revision that copies an old payload, so history is never destroyed.
 *
 * Validation and merging come from `shared/meridian-room-design.mjs`, the same
 * code the renderer and the tests use. A publish therefore cannot move a wall,
 * use an unknown finish, or touch a neighbour: the only accepted fields are the
 * shell's own design fields, and the stored record is always one shell.
 *
 * Access: staff may redesign any shell. A residential suite may be redesigned
 * by its owner. Venue shells are staff-only. Guests have no write access.
 */

import { db, now, tx } from './db.mjs';
import { ApiError, badRequest, forbidden, notFound } from './errors.mjs';
import { SHELLS, shellById, shellsForLevel } from '../shared/meridian-shells.mjs';
import {
  DESIGN_FIELDS,
  applyShellDesign,
  shellDesign,
  validateShellDesign,
} from '../shared/meridian-room-design.mjs';
import { resolveAssetPlacement } from './meridianAssets.mjs';
import { isStudioStaff } from '../shared/meridian-assets.mjs';
import { furnitureById, normalizeYaw } from '../shared/meridian-furniture-catalogue.mjs';

/** One resolver shared by validation and storage, so dimensions cannot drift. */
function resolvePlacementAsset(assetId, version) {
  return resolveAssetPlacement(assetId, version);
}

/** Only the fields a placement may own. Version and dimensions are server-owned. */
function sanitisePlacements(placements) {
  if (!Array.isArray(placements)) return [];
  return placements.map((entry) => {
    const base = {
      uid: String(entry.uid),
      x: Number(entry.x),
      z: Number(entry.z),
      yaw: normalizeYaw(entry.yaw ?? 0),
      scale: Number.isFinite(entry.scale) ? Math.round(Number(entry.scale) * 100) / 100 : 1,
    };
    if (entry.assetId) {
      const asset = resolvePlacementAsset(String(entry.assetId), Number(entry.assetVersion));
      return {
        ...base,
        assetId: String(entry.assetId),
        assetVersion: asset ? asset.version : Number(entry.assetVersion),
        w: asset ? asset.w : 0,
        d: asset ? asset.d : 0,
        h: asset ? asset.h : 0,
      };
    }
    const catalogue = furnitureById(entry.catalogId);
    return catalogue ? { ...base, catalogId: catalogue.id } : base;
  });
}

function designRow(shellId) {
  return db
    .prepare('SELECT shell_id, design_json, revision, updated_by, updated_at FROM meridian_room_designs WHERE shell_id = ?')
    .get(String(shellId));
}

function parseDesign(row) {
  if (!row) return null;
  try {
    return JSON.parse(row.design_json);
  } catch {
    return null;
  }
}

/** Current design for one shell: the stored revision, or the compiled default. */
export function getShellDesign(shellId) {
  const shell = shellById(shellId);
  if (!shell) return null;
  const row = designRow(shellId);
  const stored = parseDesign(row);
  if (stored) {
    return {
      ...stored,
      revision: Number(row.revision),
      updatedBy: row.updated_by ?? null,
      updatedAt: Number(row.updated_at),
    };
  }
  return shellDesign(shellId);
}

/**
 * Persisted designs only, for one level (the renderer has the defaults).
 * @param {number} level
 */
export function listShellDesigns(level) {
  const shells = shellsForLevel(Number(level));
  const ids = new Set(shells.map((shell) => shell.id));
  const rows = db
    .prepare('SELECT shell_id, design_json, revision, updated_by, updated_at FROM meridian_room_designs')
    .all();
  /** @type {Record<string, object>} */
  const designs = {};
  for (const row of rows) {
    if (!ids.has(row.shell_id)) continue;
    const stored = parseDesign(row);
    if (!stored) continue;
    designs[row.shell_id] = {
      ...stored,
      revision: Number(row.revision),
      updatedBy: row.updated_by ?? null,
      updatedAt: Number(row.updated_at),
    };
  }
  return { level: Number(level), designs };
}

/**
 * Shells this actor may redesign, for the studio's room list.
 *
 * Staff get every shell; a player gets only the suites they own. The list is a
 * convenience, never a permission: every publish still re-checks the actor, so
 * editing one room cannot grant access to another.
 *
 * @param {{ id: string, role?: string } | null | undefined} actor
 */
export function editableShellsFor(actor) {
  if (!actor?.id) return [];
  const rows = db.prepare('SELECT shell_id, revision, updated_at FROM meridian_room_designs').all();
  const revisions = new Map(rows.map((row) => [row.shell_id, Number(row.revision)]));
  const updated = new Map(rows.map((row) => [row.shell_id, Number(row.updated_at)]));
  const isStaff = isStudioStaff(actor.role);
  const owned = new Set(
    isStaff
      ? []
      : db
          .prepare('SELECT number FROM suites WHERE owner_id = ?')
          .all(actor.id)
          .map((row) => String(row.number))
  );
  return SHELLS.filter((shell) => {
    if (isStaff) return true;
    return Boolean(shell.roomNumber && owned.has(String(shell.roomNumber)));
  }).map((shell) => ({
    id: shell.id,
    name: shell.name,
    label: shell.label,
    level: shell.level,
    category: shell.category,
    roomNumber: shell.roomNumber,
    capacity: shell.capacity,
    access: shell.access.mode,
    revision: revisions.get(shell.id) ?? 0,
    updatedAt: updated.get(shell.id) ?? null,
    /**
     * Only plan-built rooms have shell geometry units. Circulation halls and
     * concourses are part of the shared plate, not an independent unit, so the
     * studio would frame empty space for them.
     */
    previewable:
      !shell.roomNumber && [0, 1, 2].includes(shell.level) && shell.category !== 'circulation',
  }));
}

/**
 * The room management dashboard. Floors, room identity, type, published
 * revision, last edit, capacity and live occupancy. Occupancy is passed in by
 * the gateway from the live instance; it is zero when no one is connected.
 *
 * @param {{ id: string, role?: string } | null | undefined} actor
 * @param {Record<string, number>} occupancy
 */
export function meridianRoomDashboard(actor, occupancy = {}) {
  const editable = new Map(editableShellsFor(actor).map((shell) => [shell.id, shell]));
  const floors = [];
  for (let level = 9; level >= 0; level -= 1) {
    const rooms = shellsForLevel(level).map((shell) => {
      const entry = editable.get(shell.id);
      return {
        id: shell.id,
        name: shell.name,
        label: shell.label,
        level,
        roomNumber: shell.roomNumber ?? null,
        roomType: shell.category,
        capacity: shell.capacity,
        access: shell.access.mode,
        revision: entry?.revision ?? 0,
        updatedAt: entry?.updatedAt ?? null,
        previewable: entry?.previewable ?? false,
        occupancy: Number(occupancy[shell.id] ?? 0),
        editable: Boolean(entry),
      };
    });
    floors.push({ level, rooms, editable: rooms.filter((room) => room.editable).length });
  }
  const rooms = floors.flatMap((floor) => floor.rooms);
  return {
    floors,
    totals: {
      rooms: rooms.length,
      editable: rooms.filter((room) => room.editable).length,
      occupied: rooms.filter((room) => room.occupancy > 0).length,
      revisions: rooms.reduce((sum, room) => sum + (room.revision > 0 ? 1 : 0), 0),
    },
  };
}

function suiteOwnerFor(shell) {
  if (!shell?.roomNumber) return null;
  const row = db
    .prepare(
      `SELECT owner_id FROM suites
       WHERE number = ? OR CAST(number AS INTEGER) = CAST(? AS INTEGER)
       LIMIT 1`
    )
    .get(String(shell.roomNumber), String(shell.roomNumber));
  return row?.owner_id ?? null;
}

/** Can this actor redesign this shell? Staff any shell; owner their own suite. */
export function canEditShellDesign(shellId, actor) {
  const shell = shellById(shellId);
  if (!shell || !actor?.id) return false;
  if (isStudioStaff(actor.role)) return true;
  const owner = suiteOwnerFor(shell);
  return Boolean(owner && owner === actor.id);
}

function assertCanEdit(shellId, actor) {
  const shell = shellById(shellId);
  if (!shell) throw notFound('Unknown Meridian shell.');
  if (!canEditShellDesign(shellId, actor)) {
    throw forbidden('Only the suite owner or Meridian staff can redesign this room.');
  }
  return shell;
}

/** Only the design fields, merged onto the current record. No plan fields. */
function mergedCandidate(current, patch) {
  /** @type {Record<string, unknown>} */
  const candidate = {};
  for (const key of DESIGN_FIELDS) {
    if (current[key] !== undefined) candidate[key] = current[key];
  }
  for (const key of DESIGN_FIELDS) {
    const value = patch[key];
    if (value === undefined) continue;
    if (value && typeof value === 'object' && !Array.isArray(value) && candidate[key] && typeof candidate[key] === 'object' && !Array.isArray(candidate[key])) {
      candidate[key] = { ...candidate[key], ...value };
    } else {
      candidate[key] = value;
    }
  }
  return candidate;
}

/**
 * Publish one independent room design.
 *
 * @param {string} shellId
 * @param {Record<string, unknown>} patch
 * @param {{ id: string, role?: string }} actor
 * @param {{ expectedRevision?: number, at?: number }} [options]
 */
export function publishShellDesign(shellId, patch, actor, options = {}) {
  assertCanEdit(shellId, actor);
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw badRequest('Design patch must be an object.');
  }
  const current = getShellDesign(shellId);
  if (
    options.expectedRevision !== undefined &&
    Number(options.expectedRevision) !== Number(current.revision)
  ) {
    throw new ApiError(
      409,
      'revision_conflict',
      'This room changed since you loaded it. Reload the design and try again.',
      { revision: current.revision }
    );
  }
  const candidate = mergedCandidate(current, patch);
  const checked = validateShellDesign(shellId, candidate, { resolveAsset: resolvePlacementAsset });
  if (!checked.ok) {
    throw new ApiError(422, 'invalid_design', 'This design does not fit the room.', {
      errors: checked.errors,
    });
  }
  const revision = Number(current.revision ?? 0) + 1;
  const at = Number.isFinite(options.at) ? Number(options.at) : now();
  const design = {
    ...checked.design,
    placements: sanitisePlacements(checked.design.placements),
    shellId,
    revision,
    updatedBy: actor.id,
    updatedAt: at,
  };
  const payload = JSON.stringify(design);
  tx(() => {
    db
      .prepare(
        `INSERT INTO meridian_room_designs (shell_id, design_json, revision, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(shell_id) DO UPDATE SET
           design_json = excluded.design_json,
           revision = excluded.revision,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .run(shellId, payload, revision, actor.id, at);
    db
      .prepare(
        `INSERT INTO meridian_room_design_revisions (shell_id, revision, design_json, updated_by, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(shellId, revision, payload, actor.id, at);
  });
  return design;
}

/** Every stored revision for a shell, newest first. */
export function shellDesignHistory(shellId, actor) {
  const shell = shellById(shellId);
  if (!shell) throw notFound('Unknown Meridian shell.');
  if (!canEditShellDesign(shellId, actor)) {
    throw forbidden('Only the suite owner or Meridian staff can read this history.');
  }
  const rows = db
    .prepare(
      `SELECT revision, design_json, updated_by, created_at
       FROM meridian_room_design_revisions WHERE shell_id = ? ORDER BY revision DESC`
    )
    .all(shellId);
  return rows.map((row) => ({
    revision: Number(row.revision),
    design: parseDesign(row),
    updatedBy: row.updated_by ?? null,
    createdAt: Number(row.created_at),
  }));
}

/**
 * Roll a shell back to an earlier revision. The old payload is published as a
 * new revision, so the rollback itself is auditable and reversible.
 */
export function revertShellDesign(shellId, revision, actor, options = {}) {
  assertCanEdit(shellId, actor);
  const row = db
    .prepare(
      'SELECT design_json FROM meridian_room_design_revisions WHERE shell_id = ? AND revision = ?'
    )
    .get(shellId, Number(revision));
  if (!row) throw notFound('That room revision does not exist.');
  const stored = parseDesign(row);
  if (!stored) throw new ApiError(422, 'invalid_design', 'Stored revision is not readable.');
  /** @type {Record<string, unknown>} */
  const patch = {};
  for (const key of DESIGN_FIELDS) {
    if (stored[key] !== undefined) patch[key] = stored[key];
  }
  return publishShellDesign(shellId, patch, actor, options);
}

/**
 * Reset a room to its compiled original design.
 *
 * The reset is a normal publish of the default record, so it creates a new
 * revision and the old design stays in the history. Nothing is deleted.
 */
export function resetShellDesign(shellId, actor, options = {}) {
  assertCanEdit(shellId, actor);
  const defaults = shellDesign(shellId);
  if (!defaults) throw notFound('Unknown Meridian shell.');
  /** @type {Record<string, unknown>} */
  const patch = {};
  for (const key of DESIGN_FIELDS) {
    if (defaults[key] !== undefined) patch[key] = defaults[key];
  }
  return publishShellDesign(shellId, patch, actor, options);
}

/** Apply one stored design to a pure default record (used by tests/tools). */
export function designWithRevision(shellId, patch) {
  const applied = applyShellDesign(shellId, patch);
  return applied.design;
}
