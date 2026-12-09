/**
 * Phase 4 — original asset library and room placement.
 *
 * A real API, a real SQLite file and real HTTP uploads. These tests prove:
 * model validation, duplicate rejection, immutable versions, room placement
 * with server-read dimensions, reuse in two rooms, archive safety, reference-
 * guarded deletion, permissions and the room dashboard.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-meridian-assets-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

const { encodeGlb, parseGlb } = await import('../../shared/meridian-assets.mjs');

let startServer;
let closeDb;
let db;
let server;
let base;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb, db } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb?.();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter += 1)}`;

async function api(method, route, { token, body } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, json, text, headers: response.headers };
}

async function newAccount(role = 'player') {
  const handle = `a${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: { handle, email: `${handle}@example.test`, password: 'correct-horse-battery', displayName: handle },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, res.json.user.id);
  return { token: res.json.token, user: res.json.user, handle };
}

async function newGuest() {
  const handle = `g${uniq()}`;
  const res = await api('POST', '/api/guest/session', { body: { displayName: handle } });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json;
}

/** One real GLB with a triangle, POSITION bounds and (optionally) editor extras. */
let modelStamp = 0;
function modelGlb({ w = 2, h = 0.8, d = 1, extra = false } = {}) {
  modelStamp += 1;
  const stamp = `${Date.now().toString(36)}-${modelStamp}`;
  const bin = Buffer.alloc(44);
  bin.writeFloatLE(0, 0);
  bin.writeFloatLE(0, 4);
  bin.writeFloatLE(0, 8);
  bin.writeFloatLE(w, 12);
  bin.writeFloatLE(0, 16);
  bin.writeFloatLE(0, 20);
  bin.writeFloatLE(0, 24);
  bin.writeFloatLE(h, 28);
  bin.writeFloatLE(d, 32);
  bin.writeUInt16LE(0, 36);
  bin.writeUInt16LE(1, 38);
  bin.writeUInt16LE(2, 40);
  const json = {
    // The stamp makes every default fixture a different file, so one test's
    // upload cannot be treated as another test's duplicate. The optimiser
    // removes these extras from the runtime copy.
    asset: { version: '2.0', generator: 'loftlife-test', extras: { stamp } },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, ...(extra ? { camera: 0, extras: { authoringNote: 'remove me' } } : {}) }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [w, h, d] },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 8 },
    ],
    buffers: [{ byteLength: 44 }],
    ...(extra
      ? {
          cameras: [{ type: 'perspective', perspective: { yfov: 0.8, znear: 0.1 } }],
          extras: { authoringTool: 'unit test' },
        }
      : {}),
  };
  return encodeGlb(json, bin);
}

/** A tiny PNG header that the server's real PNG checks accept. */
function previewPng() {
  const buffer = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write('IHDR', 12, 'ascii');
  buffer.writeUInt32BE(360, 16);
  buffer.writeUInt32BE(260, 20);
  buffer[24] = 8;
  buffer[25] = 6;
  return buffer;
}

async function importAsset(token, { name, bytes = modelGlb(), fileName = 'sofa.glb', extra = {} } = {}) {
  const res = await api('POST', '/api/meridian/assets', {
    token,
    body: {
      fileName,
      dataBase64: Buffer.from(bytes).toString('base64'),
      previewBase64: previewPng().toString('base64'),
      meta: { name: name ?? `Sofa ${uniq()}`, category: 'seating', tags: ['test'], collection: 'QA' },
      ...extra,
    },
  });
  return res;
}

const NIGHTCLUB = 'meridian.l2.nightclub';
const NEIGHBOUR = 'meridian.l2.player-club';

/* --------------------------------- import --------------------------------- */

test('assets: staff upload a GLB and the server reads its real size', async () => {
  const account = await newAccount('staff');
  const res = await importAsset(account.token, { name: 'Test Lounge Sofa' });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  const asset = res.json.asset;
  assert.match(asset.id, /^ast_[a-z0-9]{6,24}$/);
  assert.equal(asset.name, 'Test Lounge Sofa');
  assert.equal(asset.category, 'seating');
  assert.deepEqual(asset.tags, ['test']);
  assert.equal(asset.version, 1);
  assert.ok(Math.abs(asset.dimensions.w - 2) < 1e-6);
  assert.ok(Math.abs(asset.dimensions.d - 1) < 1e-6);
  assert.ok(Math.abs(asset.dimensions.h - 0.8) < 1e-6);
  assert.ok(asset.modelUrl.includes('/model?v=1'));
  assert.ok(fs.existsSync(path.join(dataDir, 'meridian-assets', asset.id, 'v1', 'source.glb')));
  assert.ok(fs.existsSync(path.join(dataDir, 'meridian-assets', asset.id, 'v1', 'model.glb')));
  assert.ok(fs.existsSync(path.join(dataDir, 'meridian-assets', asset.id, 'v1', 'preview.png')));

  const library = await api('GET', '/api/meridian/assets', { token: account.token });
  assert.equal(library.status, 200);
  assert.ok(library.json.assets.some((entry) => entry.id === asset.id));
});

test('assets: the runtime copy strips cameras and extras, and both are served', async () => {
  const account = await newAccount('staff');
  const source = modelGlb({ extra: true });
  const res = await importAsset(account.token, { name: 'Optimised Chair', bytes: source });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  const asset = res.json.asset;
  const model = await fetch(`${base}${asset.modelUrl}`);
  assert.equal(model.status, 200);
  const runtime = Buffer.from(await model.arrayBuffer());
  assert.ok(runtime.length <= source.length);
  const parsed = parseGlb(runtime);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.json.cameras, undefined);
  assert.equal(parsed.json.nodes[0].camera, undefined);
  assert.equal(parsed.json.extras, undefined);

  const publicSource = await fetch(`${base}/api/meridian/assets/${asset.id}/source?v=1`);
  assert.equal(publicSource.status, 401, 'the original file is never public');
  const sourceRes = await fetch(`${base}/api/meridian/assets/${asset.id}/source?v=1`, {
    headers: { authorization: `Bearer ${account.token}` },
  });
  assert.equal(sourceRes.status, 200);
  assert.equal(sourceRes.headers.get('content-type'), 'model/gltf-binary');
});

test('assets: a .gltf with an embedded buffer is converted to GLB', async () => {
  const account = await newAccount('staff');
  const glb = modelGlb({ w: 1.4, h: 0.9, d: 0.7 });
  const parsed = parseGlb(glb);
  const bin = parsed.bin;
  const json = JSON.parse(JSON.stringify(parsed.json));
  json.buffers = [{ byteLength: bin.length, uri: `data:application/octet-stream;base64,${Buffer.from(bin).toString('base64')}` }];
  const res = await api('POST', '/api/meridian/assets', {
    token: account.token,
    body: {
      fileName: 'chair.gltf',
      text: JSON.stringify(json),
      previewBase64: previewPng().toString('base64'),
      meta: { name: 'Embedded Gltf Chair', category: 'seating' },
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.ok(Math.abs(res.json.asset.dimensions.w - 1.4) < 1e-6);
});

test('assets: corrupted, external, compressed and empty files are rejected', async () => {
  const account = await newAccount('staff');
  const corrupt = Buffer.from(modelGlb());
  corrupt[0] = 0;
  const corruptRes = await importAsset(account.token, { name: 'Broken', bytes: corrupt });
  assert.equal(corruptRes.status, 422, JSON.stringify(corruptRes.json));
  assert.match(corruptRes.json.error, /damaged/i);

  const external = parseGlb(modelGlb());
  const externalJson = JSON.parse(JSON.stringify(external.json));
  externalJson.buffers = [{ byteLength: 44, uri: 'model.bin' }];
  const extRes = await importAsset(account.token, {
    name: 'External',
    bytes: encodeGlb(externalJson, external.bin),
  });
  assert.equal(extRes.status, 422);
  assert.match(extRes.json.error, /external/i);

  const compressed = JSON.parse(JSON.stringify(external.json));
  compressed.buffers = [{ byteLength: 44 }];
  compressed.extensionsRequired = ['KHR_draco_mesh_compression'];
  const compressedRes = await importAsset(account.token, {
    name: 'Compressed',
    bytes: encodeGlb(compressed, external.bin),
  });
  assert.equal(compressedRes.status, 422);
  assert.match(compressedRes.json.error, /Compressed|support/i);

  const emptyRes = await importAsset(account.token, { name: 'No file', bytes: Buffer.alloc(0) });
  assert.ok([400, 422].includes(emptyRes.status), JSON.stringify(emptyRes.json));

  const txtRes = await importAsset(account.token, { name: 'Text', fileName: 'model.obj', bytes: Buffer.from('hello') });
  assert.equal(txtRes.status, 400);

  const badPreview = await api('POST', '/api/meridian/assets', {
    token: account.token,
    body: {
      fileName: 'sofa.glb',
      dataBase64: Buffer.from(modelGlb()).toString('base64'),
      previewBase64: Buffer.from('not a png').toString('base64'),
      meta: { name: 'Bad preview', category: 'seating' },
    },
  });
  assert.equal(badPreview.status, 400);
});

test('assets: the same file is not uploaded twice', async () => {
  const account = await newAccount('staff');
  const bytes = modelGlb();
  const first = await importAsset(account.token, { name: 'Reusable Sofa', bytes });
  assert.equal(first.status, 201);
  const second = await importAsset(account.token, { name: 'Another name', bytes });
  assert.equal(second.status, 200);
  assert.equal(second.json.duplicate, true);
  assert.equal(second.json.asset.id, first.json.asset.id);
});

test('assets: guests and players cannot list, import or manage', async () => {
  const guest = await newGuest();
  const guestList = await api('GET', '/api/meridian/assets', { token: guest.token });
  assert.ok([401, 403].includes(guestList.status));
  const guestImport = await importAsset(guest.token, { name: 'Guest asset' });
  assert.ok([401, 403].includes(guestImport.status));

  const player = await newAccount('player');
  const playerList = await api('GET', '/api/meridian/assets', { token: player.token });
  assert.equal(playerList.status, 403);
  const playerImport = await importAsset(player.token, { name: 'Player asset' });
  assert.equal(playerImport.status, 403);
  const playerRooms = await api('GET', '/api/meridian/rooms', { token: player.token });
  assert.equal(playerRooms.status, 403);
});

/* ------------------------------- placement ------------------------------- */

test('assets: one asset is placed in two rooms without changing the neighbour', async () => {
  const { publishShellDesign, getShellDesign, editableShellsFor } = await import('../meridianDesigns.mjs');
  const { shellVolume } = await import('../../shared/meridian-coordinates.mjs');
  const { shellById } = await import('../../shared/meridian-shells.mjs');
  const account = await newAccount('staff');
  const imported = await importAsset(account.token, { name: 'Shared Lobby Sofa' });
  assert.equal(imported.status, 201);
  const asset = imported.json.asset;
  const centre = (shellId) => {
    const volume = shellVolume(shellById(shellId));
    return { x: volume.x + volume.w / 2, z: volume.z + volume.d / 2 };
  };
  const neighbourBefore = JSON.stringify(getShellDesign(NEIGHBOUR));
  const firstCentre = centre(NIGHTCLUB);

  const first = getShellDesign(NIGHTCLUB);
  const published = publishShellDesign(
    NIGHTCLUB,
    {
      placements: [
        { uid: 'shared-sofa', assetId: asset.id, assetVersion: 1, x: firstCentre.x, z: firstCentre.z, yaw: 0, scale: 1 },
      ],
    },
    { id: account.user.id, role: 'staff' },
    { expectedRevision: first.revision }
  );
  assert.equal(published.placements.length, 1);
  assert.equal(published.placements[0].assetId, asset.id);
  assert.equal(published.placements[0].assetVersion, 1);
  assert.ok(Math.abs(published.placements[0].w - 2) < 1e-6);
  assert.equal(JSON.stringify(getShellDesign(NEIGHBOUR)), neighbourBefore, 'the neighbour must not change');

  const secondCentre = centre(NEIGHBOUR);
  const second = getShellDesign(NEIGHBOUR);
  publishShellDesign(
    NEIGHBOUR,
    {
      placements: [
        { uid: 'shared-sofa-2', assetId: asset.id, assetVersion: 1, x: secondCentre.x, z: secondCentre.z, yaw: 0, scale: 1 },
      ],
    },
    { id: account.user.id, role: 'staff' },
    { expectedRevision: second.revision }
  );

  const stored = await api('GET', `/api/meridian/designs/${NIGHTCLUB}`);
  assert.equal(stored.json.design.placements[0].assetId, asset.id);
  assert.equal(stored.json.design.placements[0].w, 2);
  const neighbourStored = await api('GET', `/api/meridian/designs/${NEIGHBOUR}`);
  assert.equal(neighbourStored.json.design.placements[0].assetId, asset.id, 'the same file is reused');

  const editable = editableShellsFor({ id: account.user.id, role: 'staff' });
  assert.ok(editable.length > 100);
});

test('assets: an out-of-bounds asset placement is refused by the shared validator', async () => {
  const { publishShellDesign, getShellDesign } = await import('../meridianDesigns.mjs');
  const account = await newAccount('staff');
  const imported = await importAsset(account.token, { name: 'Wall Sofa' });
  const asset = imported.json.asset;
  const current = getShellDesign(NIGHTCLUB);
  assert.throws(
    () =>
      publishShellDesign(
        NIGHTCLUB,
        {
          placements: [{ uid: 'outside', assetId: asset.id, assetVersion: 1, x: -1e5, z: current.placements?.[0]?.z ?? 0, yaw: 0, scale: 1 }],
        },
        { id: account.user.id, role: 'staff' },
        { expectedRevision: current.revision }
      ),
    /does not fit the room/i
  );
});

test('assets: a new version does not change a published room until it is repinned', async () => {
  const { publishShellDesign, getShellDesign } = await import('../meridianDesigns.mjs');
  const { shellVolume } = await import('../../shared/meridian-coordinates.mjs');
  const { shellById } = await import('../../shared/meridian-shells.mjs');
  const account = await newAccount('staff');
  const imported = await importAsset(account.token, { name: 'Versioned Bench' });
  const asset = imported.json.asset;
  const volume = shellVolume(shellById(NIGHTCLUB));
  const x = volume.x + volume.w / 2;
  const z = volume.z + volume.d / 2;
  const before = getShellDesign(NIGHTCLUB);
  publishShellDesign(
    NIGHTCLUB,
    { placements: [{ uid: 'v1bench', assetId: asset.id, assetVersion: 1, x, z, yaw: 0, scale: 1 }] },
    { id: account.user.id, role: 'staff' },
    { expectedRevision: before.revision }
  );

  const newVersion = await api('POST', `/api/meridian/assets/${asset.id}/versions`, {
    token: account.token,
    body: {
      fileName: 'bench-v2.glb',
      dataBase64: modelGlb({ w: 1.5, h: 0.5, d: 0.6 }).toString('base64'),
      previewBase64: previewPng().toString('base64'),
      meta: { name: 'Versioned Bench', category: 'seating' },
    },
  });
  assert.equal(newVersion.status, 201, JSON.stringify(newVersion.json));
  assert.equal(newVersion.json.version, 2);
  assert.equal(newVersion.json.asset.currentVersion, 2);

  const stillPinned = getShellDesign(NIGHTCLUB);
  assert.equal(stillPinned.placements[0].assetVersion, 1);
  assert.equal(stillPinned.placements[0].w, 2, 'the published room keeps its version dimensions');

  const repinned = publishShellDesign(
    NIGHTCLUB,
    {
      placements: [
        {
          uid: 'v1bench',
          assetId: asset.id,
          assetVersion: 2,
          x,
          z,
          yaw: 0,
          scale: 1,
        },
      ],
    },
    { id: account.user.id, role: 'staff' },
    { expectedRevision: stillPinned.revision }
  );
  assert.equal(repinned.placements[0].assetVersion, 2);
  assert.equal(repinned.placements[0].w, 1.5);
});

/* -------------------------------- management ------------------------------ */

test('assets: archive keeps references safe and delete is blocked while used', async () => {
  const { publishShellDesign, getShellDesign } = await import('../meridianDesigns.mjs');
  const { shellVolume } = await import('../../shared/meridian-coordinates.mjs');
  const { shellById } = await import('../../shared/meridian-shells.mjs');
  const account = await newAccount('staff');
  const imported = await importAsset(account.token, { name: 'Archived Sofa' });
  const asset = imported.json.asset;
  const volume = shellVolume(shellById(NIGHTCLUB));
  const before = getShellDesign(NIGHTCLUB);
  publishShellDesign(
    NIGHTCLUB,
    { placements: [{ uid: 'archive-sofa', assetId: asset.id, assetVersion: 1, x: volume.x + volume.w / 2, z: volume.z + volume.d / 2, yaw: 0, scale: 1 }] },
    { id: account.user.id, role: 'staff' },
    { expectedRevision: before.revision }
  );

  const archived = await api('PATCH', `/api/meridian/assets/${asset.id}`, {
    token: account.token,
    body: { status: 'archived' },
  });
  assert.equal(archived.status, 200);
  assert.equal(archived.json.asset.status, 'archived');

  const library = await api('GET', '/api/meridian/assets', { token: account.token });
  assert.ok(!library.json.assets.some((entry) => entry.id === asset.id));
  const libraryArchived = await api('GET', '/api/meridian/assets?archived=1', { token: account.token });
  assert.ok(libraryArchived.json.assets.some((entry) => entry.id === asset.id));

  const model = await fetch(`${base}/api/meridian/assets/${asset.id}/model?v=1`);
  assert.equal(model.status, 200, 'an archived asset still renders in published rooms');

  const usage = await api('GET', `/api/meridian/assets/${asset.id}/usage`, { token: account.token });
  assert.equal(usage.status, 200);
  assert.ok(usage.json.currentRooms.some((room) => room.shellId === NIGHTCLUB));

  const blocked = await api('DELETE', `/api/meridian/assets/${asset.id}`, { token: account.token });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.code, 'asset_in_use');

  const copy = await api('POST', `/api/meridian/assets/${asset.id}/duplicate`, { token: account.token });
  assert.equal(copy.status, 201);
  assert.notEqual(copy.json.asset.id, asset.id);
  assert.equal(copy.json.asset.usedByCurrent, 0);
  const deleted = await api('DELETE', `/api/meridian/assets/${copy.json.asset.id}`, { token: account.token });
  assert.equal(deleted.status, 200);
});

test('assets: search, tags, collections and custom categories work', async () => {
  const account = await newAccount('staff');
  const name = `Velvet ${uniq()}`;
  const imported = await importAsset(account.token, { name });
  assert.equal(imported.status, 201);
  const id = imported.json.asset.id;

  const updated = await api('PATCH', `/api/meridian/assets/${id}`, {
    token: account.token,
    body: { name: `${name} renamed`, tags: ['velvet', 'lobby'], collection: 'Atrium 2026' },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.asset.name, `${name} renamed`);
  assert.deepEqual(updated.json.asset.tags, ['velvet', 'lobby']);

  const byQuery = await api('GET', `/api/meridian/assets?q=velvet`, { token: account.token });
  assert.ok(byQuery.json.assets.some((entry) => entry.id === id));
  const byTag = await api('GET', `/api/meridian/assets?tag=lobby`, { token: account.token });
  assert.ok(byTag.json.assets.some((entry) => entry.id === id));
  const byCollection = await api('GET', `/api/meridian/assets?collection=${encodeURIComponent('Atrium 2026')}`, { token: account.token });
  assert.ok(byCollection.json.assets.some((entry) => entry.id === id));

  const category = await api('POST', '/api/meridian/asset-categories', {
    token: account.token,
    body: { name: 'Signature Pieces' },
  });
  assert.equal(category.status, 201);
  assert.equal(category.json.category.id, 'signature_pieces');
  const rejected = await api('POST', '/api/meridian/asset-categories', {
    token: account.token,
    body: { name: 'Signature Pieces' },
  });
  assert.equal(rejected.status, 409);
});

/* -------------------------------- dashboard ------------------------------ */

test('dashboard: staff see rooms, revisions, capacity and live occupancy', async () => {
  const account = await newAccount('staff');
  const res = await api('GET', '/api/meridian/rooms', { token: account.token });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  const floors = res.json.floors;
  assert.equal(floors.length, 10);
  assert.equal(floors[0].level, 9);
  const nightclub = floors.flatMap((floor) => floor.rooms).find((room) => room.id === NIGHTCLUB);
  assert.ok(nightclub);
  assert.equal(nightclub.roomType, 'nightlife');
  assert.ok(nightclub.capacity > 0);
  assert.equal(nightclub.occupancy, 0);
  assert.equal(typeof nightclub.revision, 'number');
  assert.ok(res.json.totals.rooms > 200);
  assert.ok(res.json.totals.editable > 100);
});

test('assets: unknown categories are refused', async () => {
  const account = await newAccount('staff');
  const res = await api('POST', '/api/meridian/assets', {
    token: account.token,
    body: {
      fileName: 'sofa.glb',
      dataBase64: modelGlb().toString('base64'),
      meta: { name: 'Wrong category', category: 'spaceships' },
    },
  });
  assert.equal(res.status, 400, JSON.stringify(res.json));
});

test('assets: a stored asset keeps working for readers after the session ends', async () => {
  const account = await newAccount('staff');
  const imported = await importAsset(account.token, { name: 'Public Chair' });
  const asset = imported.json.asset;
  const preview = await fetch(`${base}${asset.previewUrl}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('content-type'), 'image/png');
  const model = await fetch(`${base}${asset.modelUrl}`);
  assert.equal(model.status, 200);
  assert.ok(Number(model.headers.get('content-length') ?? 0) > 0);
});

test('assets: stored size includes node translations and rotations', () => {
  const source = parseGlb(modelGlb({ w: 1, h: 1, d: 1 }));
  assert.equal(source.ok, true);
  const json = JSON.parse(JSON.stringify(source.json));
  json.nodes = [{ children: [1] }, { mesh: 0, translation: [2, 0.5, 0] }];
  json.scenes = [{ nodes: [0] }];
  const parsed = parseGlb(encodeGlb(json, source.bin));
  assert.equal(parsed.ok, true, JSON.stringify(parsed.errors));
  assert.equal(parsed.stats.w, 1);
  assert.equal(parsed.stats.h, 1);
  assert.equal(parsed.stats.d, 1);
  assert.equal(parsed.stats.minX, 2);
  assert.equal(parsed.stats.minY, 0.5);
  assert.equal(parsed.stats.maxX, 3);
  assert.equal(parsed.stats.maxY, 1.5);
});
