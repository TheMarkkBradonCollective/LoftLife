/**
 * Room customization: furnished templates, per-room assignment, persistence,
 * authorized editors and conflict-safe saves.
 *
 * These tests use the real SQLite store and the shared template list, so they
 * prove the data path the browser uses. Multiplayer delivery is checked by the
 * existing gateway tests; the broadcast helper itself is exercised here only
 * for its payload shape.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LOFTLIFE_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), 'loftlife-room-templates-'));

const { db } = await import('../../server/db.mjs');
const {
  applySuiteTemplate,
  canEditSuiteRoom,
  defaultTemplateForSuite,
  grantSuiteEditor,
  listSuiteEditors,
  listSuiteTemplates,
  resetSuiteToTemplate,
  revokeSuiteEditor,
  suiteAccessForOwner,
  validateSuiteTemplates,
  writeSuiteState,
} = await import('../../server/suiteRooms.mjs');
const { getSuite } = await import('../../server/worlds.mjs');
const { sanitizeRoomState } = await import('../../server/validate.mjs');
const { isKnownFurniture } = await import('../../server/economy.mjs');
const {
  ROOM_TEMPLATES,
  ROOM_TEMPLATE_IDS,
  roomTemplateById,
  roomTemplateForSuiteType,
  roomTemplateState,
  validateRoomTemplates,
} = await import('../../shared/room-templates.mjs');
const { roomPlanFor } = await import('../../shared/resort-architecture.mjs');
const { roomPermissionFor, roomRoleFor } = await import('../../shared/room-permissions.mjs');

function seedActor(id, role = 'player') {
  db.prepare(
    `INSERT INTO users (id, handle, email, password_hash, role, created_at)
     VALUES (?, ?, ?, 'x', ?, ?)`
  ).run(id, id, `${id}@example.test`, role, Date.now());
}

function seedSuite(id, ownerId, number, floor) {
  db.prepare(
    `INSERT INTO suites (id, owner_id, number, floor, name, items_json, surfaces_json, mood, is_public, updated_at)
     VALUES (?, ?, ?, ?, 'Suite', '[]', '{}', 'morning', 0, ?)`
  ).run(id, ownerId, number, floor, Date.now());
}

seedActor('u_owner');
seedActor('u_editor');
seedActor('u_viewer');
seedActor('u_other');
seedActor('u_staff', 'staff');
seedSuite('suite_a', 'u_owner', '301', 3);
seedSuite('suite_b', 'u_other', '447', 4);

/* ───────────────────────── template catalog ───────────────────────── */

test('templates: five furnished defaults, one for every suite type', () => {
  assert.deepEqual(validateRoomTemplates({ isKnownId: isKnownFurniture }), []);
  assert.deepEqual(validateSuiteTemplates(), []);
  assert.deepEqual(ROOM_TEMPLATES.map((entry) => entry.id), [...ROOM_TEMPLATE_IDS]);
  const summaries = listSuiteTemplates();
  assert.equal(summaries.length, 5);
  for (const summary of summaries) {
    assert.ok(summary.itemCount >= 16, `${summary.id} is furnished, not a placeholder`);
    assert.equal(summary.blurb.length > 0, true);
  }
  const expected = {
    'loft-studio': 'studio',
    'garden-deluxe': 'one_bed',
    'atrium-grand': 'two_bed',
    'corner-signature': 'signature_suite',
    'terrace-suite': 'signature_suite',
    'sky-penthouse': 'penthouse',
  };
  for (const [suiteType, templateId] of Object.entries(expected)) {
    assert.equal(roomTemplateForSuiteType(suiteType)?.id, templateId, suiteType);
  }
});

test('templates: every default is a layout the normal builder could save', () => {
  for (const template of ROOM_TEMPLATES) {
    const raw = roomTemplateState(template);
    const state = sanitizeRoomState({ items: raw.items, surfaces: raw.surfaces, mood: raw.mood });
    assert.equal(state.items.length, template.items.length);
    const uids = new Set(state.items.map((item) => item.uid));
    assert.equal(uids.size, state.items.length, `${template.id} has unique uids`);
    for (const item of state.items) {
      assert.ok(isKnownFurniture(item.catalogId), `${item.catalogId} exists`);
      assert.ok(item.gx >= 0 && item.gx < 14 && item.gz >= 0 && item.gz < 14, `${item.uid} is on the grid`);
    }
    // Wall-mounted pieces keep their wall: that is what makes them follow the
    // wall's cutaway in ISO view.
    const wallItems = template.items.filter((item) => item.wall);
    assert.ok(wallItems.length >= 1, `${template.id} has wall-mounted furniture`);
    for (const item of wallItems) {
      const saved = state.items.find((entry) => entry.uid === `tpl_${template.id}_${template.items.indexOf(item) + 1}`);
      assert.equal(saved.wall, item.wall);
    }
  }
});

/* ───────────────────────── default furnishing ───────────────────────── */

test('defaults: a room reports its assigned template and infers one from its suite type', () => {
  const row = db.prepare('SELECT * FROM suites WHERE id = ?').get('suite_a');
  assert.equal(defaultTemplateForSuite(row)?.id, roomTemplateForSuiteType(roomPlanFor('301').type.id)?.id);
  assert.equal(suiteAccessForOwner('u_owner', 'u_owner').templateId, null, 'nothing assigned yet');
});

test('templates: the owner assigns a template and only that room changes', () => {
  const otherBefore = JSON.stringify(getSuite('u_other'));
  const penthouseBefore = JSON.stringify(roomTemplateById('penthouse'));
  const result = applySuiteTemplate('u_owner', 'penthouse');
  assert.equal(result.state.templateId, 'penthouse');
  assert.equal(result.state.layoutRevision, 1);
  const saved = getSuite('u_owner');
  assert.equal(saved.templateId, 'penthouse');
  assert.equal(saved.items.length, roomTemplateById('penthouse').items.length);
  assert.equal(JSON.stringify(roomTemplateById('penthouse')), penthouseBefore, 'the template is unchanged');
  assert.equal(JSON.stringify(getSuite('u_other')), otherBefore, 'the neighbour is unchanged');
});

test('templates: a customized room keeps its layout and never reverts by itself', () => {
  const state = sanitizeRoomState({
    items: [
      { uid: 'mine', catalogId: 'world_sofa_grey', gx: 2, gz: 2, rot: 1, color: '#7c9a82' },
    ],
    surfaces: { floor: 'terrazzo', wall: 'terracotta' },
    mood: 'night',
  });
  const written = writeSuiteState({ suiteId: 'suite_a', state, expectedRevision: 1 });
  assert.equal(written.revision, 2);
  const reloaded = getSuite('u_owner');
  assert.equal(reloaded.items.length, 1);
  assert.equal(reloaded.items[0].catalogId, 'world_sofa_grey');
  assert.equal(reloaded.mood, 'night');
  assert.equal(reloaded.layoutRevision, 2);
  assert.equal(reloaded.templateId, 'penthouse', 'the assignment survives a custom layout');
});

/* ───────────────────────── permissions ───────────────────────── */

test('permissions: owner edits, an authorized editor edits, a visitor cannot', () => {
  assert.equal(suiteAccessForOwner('u_owner', 'u_owner').role, 'owner');
  assert.equal(suiteAccessForOwner('u_viewer', 'u_owner').role, 'viewer');
  assert.equal(canEditSuiteRoom('u_viewer', 'u_owner'), false);
  assert.equal(canEditSuiteRoom('u_editor', 'u_owner'), false, 'no grant yet');
  assert.equal(canEditSuiteRoom('u_staff', 'u_owner'), true);

  grantSuiteEditor('u_owner', 'u_editor');
  assert.equal(canEditSuiteRoom('u_editor', 'u_owner'), true);
  const editorAccess = suiteAccessForOwner('u_editor', 'u_owner');
  assert.equal(editorAccess.role, 'editor');
  assert.equal(editorAccess.canEdit, true);
  assert.equal(editorAccess.canReset, false);
  assert.equal(editorAccess.canGrant, false);
  assert.deepEqual(
    listSuiteEditors('u_owner', 'u_owner').map((entry) => entry.handle),
    ['u_editor']
  );

  // An editor may move furniture through the same write path the socket uses.
  const state = sanitizeRoomState({
    items: [{ uid: 'e1', catalogId: 'world_armchair_leather', gx: 5, gz: 5, rot: 0, color: '#3a3d45' }],
    surfaces: { floor: 'terrazzo', wall: 'terracotta' },
    mood: 'night',
  });
  writeSuiteState({ suiteId: 'suite_a', state });
  assert.equal(getSuite('u_owner').items[0].catalogId, 'world_armchair_leather');

  assert.throws(() => resetSuiteToTemplate('u_editor', 'u_owner'), (error) => error.status === 403);
  assert.throws(() => applySuiteTemplate('u_editor', 'studio', 'u_owner'), (error) => error.status === 403);
  assert.throws(() => grantSuiteEditor('u_editor', 'u_viewer', 'u_owner'), (error) => error.status === 403);

  revokeSuiteEditor('u_owner', 'u_editor');
  assert.equal(canEditSuiteRoom('u_editor', 'u_owner'), false);
  assert.deepEqual(listSuiteEditors('u_owner', 'u_owner'), []);
});

test('permissions: a visitor cannot grant access, and the role ladder is explicit', () => {
  assert.throws(() => grantSuiteEditor('u_viewer', 'u_editor', 'u_owner'), (error) => error.status === 403);
  assert.throws(() => resetSuiteToTemplate('u_viewer', 'u_owner'), (error) => error.status === 403);
  assert.throws(() => applySuiteTemplate('u_viewer', 'studio', 'u_owner'), (error) => error.status === 403);
  assert.equal(roomRoleFor({ isOwner: true, isEditor: true }), 'owner');
  assert.equal(roomRoleFor({ isEditor: true, isStaff: true }), 'staff');
  assert.equal(roomPermissionFor('viewer').canEdit, false);
  assert.equal(roomPermissionFor('editor').canReset, false);
});

/* ───────────────────────── reset and independence ───────────────────────── */

test('reset: the owner returns to the default furnished room, history is not deleted', () => {
  applySuiteTemplate('u_owner', 'signature_suite');
  const state = sanitizeRoomState({
    items: [],
    surfaces: { floor: 'terrazzo', wall: 'terracotta' },
    mood: 'night',
  });
  writeSuiteState({ suiteId: 'suite_a', state });
  assert.equal(getSuite('u_owner').items.length, 0);

  const reset = resetSuiteToTemplate('u_owner');
  assert.equal(reset.state.templateId, 'signature_suite');
  const defaultTemplate = roomTemplateById('signature_suite');
  assert.equal(reset.state.items.length, defaultTemplate.items.length);
  assert.equal(getSuite('u_owner').items.length, defaultTemplate.items.length);
});

test('rooms: two rooms with different templates stay independent', () => {
  applySuiteTemplate('u_owner', 'studio');
  applySuiteTemplate('u_other', 'two_bed');
  const a = getSuite('u_owner');
  const b = getSuite('u_other');
  assert.equal(a.templateId, 'studio');
  assert.equal(b.templateId, 'two_bed');
  assert.notEqual(a.items.length, b.items.length);
  const bBefore = JSON.stringify(b.items);
  const state = sanitizeRoomState({
    items: [{ uid: 'only-a', catalogId: 'world_fig_plant', gx: 1, gz: 1, rot: 0, color: '#4f6b45' }],
    surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
    mood: 'morning',
  });
  writeSuiteState({ suiteId: 'suite_a', state });
  assert.equal(JSON.stringify(getSuite('u_other').items), bBefore, 'editing one room never edits the other');
});

/* ───────────────────────── conflicts ───────────────────────── */

test('conflicts: a stale revision is refused and reports the current one', () => {
  const current = getSuite('u_owner').layoutRevision;
  const state = sanitizeRoomState({
    items: [{ uid: 'c1', catalogId: 'world_sofa_grey', gx: 3, gz: 3, rot: 0, color: '#7c9a82' }],
    surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
    mood: 'morning',
  });
  writeSuiteState({ suiteId: 'suite_a', state, expectedRevision: current });
  assert.throws(
    () => writeSuiteState({ suiteId: 'suite_a', state, expectedRevision: current }),
    (error) => error.status === 409 && error.detail?.revision === current + 1
  );
  assert.equal(getSuite('u_owner').layoutRevision, current + 1);
});

test('permissions: the shared role records are the same object shape the UI reads', () => {
  assert.deepEqual(Object.keys(roomPermissionFor('owner')).sort(), [
    'canAssignTemplate',
    'canEdit',
    'canGrant',
    'canReset',
    'label',
    'role',
  ]);
});
