/**
 * Meridian original asset library (server authority).
 *
 * Storage decisions, after inspecting the existing infrastructure:
 *
 *   - metadata and version pins live in the existing SQLite database
 *     (`server/db.mjs`), not a second database;
 *   - uploaded files live under `LOFTLIFE_DATA_DIR/meridian-assets`, the same
 *     server-owned data directory as the world media; no new service is needed;
 *   - the shipped catalog keeps using its existing Cloudflare R2 path. This
 *     module never moves or rewrites those files.
 *
 * Things that must stay true:
 *   - a version is immutable; a room design pins `assetVersion`;
 *   - `w`, `d` and `h` are read from the GLB, never trusted from the client;
 *   - an archived asset still resolves for published rooms, but is hidden from
 *     the "place new" library;
 *   - an asset referenced by a current design or a stored revision cannot be
 *     deleted. Archive is the safe action.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, db, now } from './db.mjs';
import { ApiError, badRequest, conflict, notFound } from './errors.mjs';
import {
  MAX_PREVIEW_BYTES,
  assetModelPath,
  formatForFile,
  gltfToGlb,
  normaliseAssetMeta,
  optimiseGlb,
  parseGlb,
} from '../shared/meridian-assets.mjs';

const ASSET_ROOT = path.join(DATA_DIR, 'meridian-assets');
const ASSET_ID = /^ast_[a-z0-9]{6,24}$/;

function assetRow(id) {
  return db.prepare('SELECT * FROM meridian_assets WHERE id = ?').get(String(id ?? ''));
}

function versionRow(assetId, version) {
  return db
    .prepare('SELECT * FROM meridian_asset_versions WHERE asset_id = ? AND version = ?')
    .get(String(assetId), Number(version));
}

function latestVersionRow(assetId) {
  return db
    .prepare(
      'SELECT * FROM meridian_asset_versions WHERE asset_id = ? ORDER BY version DESC LIMIT 1'
    )
    .get(String(assetId));
}

const BASE_CATEGORIES = [
  { id: 'furniture', name: 'Furniture' },
  { id: 'seating', name: 'Sofas & chairs' },
  { id: 'tables', name: 'Tables & counters' },
  { id: 'bedroom', name: 'Beds & bedroom' },
  { id: 'lighting', name: 'Lighting' },
  { id: 'wall', name: 'Wall decorations' },
  { id: 'artwork', name: 'Artwork' },
  { id: 'plants', name: 'Plants' },
  { id: 'appliances', name: 'Appliances' },
  { id: 'retail', name: 'Retail fixtures' },
  { id: 'decor', name: 'Decorative objects' },
  { id: 'architectural', name: 'Architectural details' },
  { id: 'flooring', name: 'Flooring materials' },
  { id: 'wall_material', name: 'Wall materials' },
];

function seedCategories() {
  const insert = db.prepare(
    'INSERT OR IGNORE INTO meridian_asset_categories (id, name, custom, created_at) VALUES (?, ?, 0, ?)'
  );
  for (const category of BASE_CATEGORIES) insert.run(category.id, category.name, now());
}

seedCategories();

export function listCategories() {
  return db
    .prepare('SELECT id, name, custom FROM meridian_asset_categories ORDER BY custom, name')
    .all()
    .map((row) => ({ id: row.id, name: row.name, custom: row.custom === 1 }));
}

function categoryExists(id) {
  return Boolean(db.prepare('SELECT 1 AS hit FROM meridian_asset_categories WHERE id = ?').get(String(id)));
}

export function createCategory(name, actorId) {
  const label = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (label.length < 2) throw badRequest('A category name needs at least 2 characters.');
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(id)) throw badRequest('Use letters, numbers and single spaces.');
  const existing = db.prepare('SELECT id FROM meridian_asset_categories WHERE id = ?').get(id);
  if (existing) throw conflict('That category already exists.');
  db.prepare(
    'INSERT INTO meridian_asset_categories (id, name, custom, created_at) VALUES (?, ?, 1, ?)'
  ).run(id, label, now());
  return { id, name: label, custom: true, createdBy: actorId ?? null };
}

function safePreview(base64) {
  if (base64 === undefined || base64 === null || base64 === '') return null;
  const raw = String(base64).replace(/^data:image\/png;base64,/, '');
  let bytes;
  try {
    bytes = Buffer.from(raw, 'base64');
  } catch {
    throw badRequest('The preview image is not valid base64.');
  }
  if (!bytes.length) return null;
  if (bytes.length > MAX_PREVIEW_BYTES) throw badRequest('The preview image is too large.');
  if (
    bytes.length < 24 ||
    bytes[0] !== 0x89 ||
    bytes.toString('ascii', 1, 4) !== 'PNG' ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw badRequest('The preview image must be a PNG.');
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width < 8 || height < 8 || width > 2048 || height > 2048) {
    throw badRequest('The preview image must be between 8 and 2048 pixels.');
  }
  return bytes;
}

/** Resolve the upload to one canonical GLB plus its original bytes. */
function prepareUpload({ fileName, dataBase64, text }) {
  const format = formatForFile(fileName);
  if (!format) throw badRequest('Use a .glb or .gltf file.');
  let glb;
  let sourceBytes;
  if (format === 'gltf') {
    const raw = text ?? (dataBase64 ? Buffer.from(String(dataBase64), 'base64').toString('utf8') : '');
    if (!raw) throw badRequest('The .gltf file is empty.');
    sourceBytes = Buffer.from(String(raw), 'utf8');
    const converted = gltfToGlb(sourceBytes);
    if (!converted.ok) {
      throw new ApiError(422, 'invalid_asset', converted.errors.join(' '), { errors: converted.errors });
    }
    glb = converted.glb;
  } else {
    if (!dataBase64) throw badRequest('The .glb file is empty.');
    sourceBytes = Buffer.from(String(dataBase64), 'base64');
    glb = sourceBytes;
  }
  const parsed = parseGlb(glb);
  if (!parsed.ok) {
    throw new ApiError(422, 'invalid_asset', parsed.errors.join(' '), { errors: parsed.errors });
  }
  const runtime = optimiseGlb(parsed);
  const sha256 = crypto.createHash('sha256').update(parsed.glb).digest('hex');
  return { format, glb: parsed.glb, runtime, sourceBytes, stats: parsed.stats, sha256 };
}

function writeVersionFiles(assetId, version, prepared, previewBytes) {
  const dir = path.join(ASSET_ROOT, assetId, `v${version}`);
  fs.mkdirSync(dir, { recursive: true });
  const sourceName = prepared.format === 'gltf' ? 'source.gltf' : 'source.glb';
  const sourcePath = path.join(dir, sourceName);
  const modelPath = path.join(dir, 'model.glb');
  fs.writeFileSync(sourcePath, prepared.sourceBytes);
  fs.writeFileSync(modelPath, prepared.runtime);
  let previewPath = null;
  if (previewBytes) {
    previewPath = path.join(dir, 'preview.png');
    fs.writeFileSync(previewPath, previewBytes);
  }
  const rel = (absolute) => path.relative(DATA_DIR, absolute).split(path.sep).join('/');
  return { sourcePath: rel(sourcePath), modelPath: rel(modelPath), previewPath: previewPath ? rel(previewPath) : null };
}

function duplicateOf(sha256, excludeAssetId = null) {
  const row = db
    .prepare(
      `SELECT v.asset_id AS assetId, v.version, a.name, a.status
       FROM meridian_asset_versions v JOIN meridian_assets a ON a.id = v.asset_id
       WHERE v.sha256 = ? AND (? IS NULL OR v.asset_id <> ?)
       LIMIT 1`
    )
    .get(sha256, excludeAssetId, excludeAssetId);
  return row ?? null;
}

/* ------------------------------- usage ------------------------------- */

function parsePlacements(raw) {
  try {
    const design = JSON.parse(raw);
    return Array.isArray(design?.placements) ? design.placements : [];
  } catch {
    return [];
  }
}

/**
 * Which rooms use an asset, and which version each room pins.
 * Both current designs and every stored revision are inspected, because a
 * rollback must still find the asset it references.
 */
export function assetUsage(assetId) {
  const id = String(assetId ?? '');
  const rooms = new Map();
  const add = (shellId, revision, current, placement) => {
    const key = `${shellId}:${revision}`;
    const entry = rooms.get(key) ?? {
      shellId,
      revision: Number(revision),
      current: Boolean(current),
      version: Number(placement.assetVersion ?? 0),
    };
    rooms.set(key, entry);
  };
  const currentRows = db
    .prepare('SELECT shell_id, revision, design_json FROM meridian_room_designs')
    .all();
  for (const row of currentRows) {
    for (const placement of parsePlacements(row.design_json)) {
      if (String(placement?.assetId ?? '') === id) add(row.shell_id, row.revision, true, placement);
    }
  }
  const revisionRows = db
    .prepare('SELECT shell_id, revision, design_json FROM meridian_room_design_revisions')
    .all();
  for (const row of revisionRows) {
    for (const placement of parsePlacements(row.design_json)) {
      if (String(placement?.assetId ?? '') === id) add(row.shell_id, row.revision, false, placement);
    }
  }
  const list = [...rooms.values()].sort((a, b) => b.revision - a.revision);
  return {
    assetId: id,
    currentRooms: list.filter((entry) => entry.current),
    revisions: list,
    usedByCurrent: list.filter((entry) => entry.current).length,
    totalReferences: list.length,
  };
}

function usageCounts() {
  const counts = new Map();
  const rows = db.prepare('SELECT design_json FROM meridian_room_designs').all();
  const seen = new Map();
  for (const row of rows) {
    const assetIds = new Set();
    for (const placement of parsePlacements(row.design_json)) {
      const id = String(placement?.assetId ?? '');
      if (!id) continue;
      if (assetIds.has(id)) continue;
      assetIds.add(id);
      counts.set(id, (counts.get(id) ?? 0) + 1);
      seen.set(id, true);
    }
  }
  void seen;
  return counts;
}

/* ------------------------------ payloads ------------------------------ */

function versionStats(row) {
  try {
    return JSON.parse(row?.stats_json ?? '{}');
  } catch {
    return {};
  }
}

export function assetPayload(row, { version = null, includeUrl = true, usage = null } = {}) {
  if (!row) return null;
  const versionRecord = version ? versionRow(row.id, version) : latestVersionRow(row.id);
  if (!versionRecord) return null;
  const stats = versionStats(versionRecord);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    tags: (() => {
      try {
        return JSON.parse(row.tags_json);
      } catch {
        return [];
      }
    })(),
    collection: row.collection,
    description: row.description,
    status: row.status,
    currentVersion: Number(row.current_version),
    version: Number(versionRecord.version),
    dimensions: { w: Number(stats.w ?? 0), h: Number(stats.h ?? 0), d: Number(stats.d ?? 0) },
    stats,
    bytes: Number(versionRecord.bytes),
    sha256: versionRecord.sha256,
    createdBy: row.created_by ?? null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    usedByCurrent: usage?.usedByCurrent ?? 0,
    ...(includeUrl
      ? {
          modelUrl: assetModelPath(row.id, versionRecord.version),
          previewUrl: `/api/meridian/assets/${encodeURIComponent(row.id)}/preview?v=${versionRecord.version}`,
        }
      : {}),
  };
}

export function getAsset(assetId, { includeVersions = true } = {}) {
  const row = assetRow(assetId);
  if (!row) throw notFound('Unknown Meridian asset.');
  const payload = assetPayload(row, { usage: assetUsage(row.id) });
  if (includeVersions) {
    const rows = db
      .prepare('SELECT version, bytes, sha256, stats_json, created_at, created_by FROM meridian_asset_versions WHERE asset_id = ? ORDER BY version DESC')
      .all(row.id);
    payload.versions = rows.map((entry) => ({
      version: Number(entry.version),
      bytes: Number(entry.bytes),
      sha256: entry.sha256,
      dimensions: (() => {
        const stats = versionStats(entry);
        return { w: Number(stats.w ?? 0), h: Number(stats.h ?? 0), d: Number(stats.d ?? 0) };
      })(),
      createdAt: Number(entry.created_at),
      createdBy: entry.created_by ?? null,
      previewUrl: `/api/meridian/assets/${encodeURIComponent(row.id)}/preview?v=${entry.version}`,
      modelUrl: assetModelPath(row.id, entry.version),
    }));
  }
  return payload;
}

export function listAssetLibrary({ q = '', category = '', tag = '', collection = '', status = '', includeArchived = false } = {}) {
  const usage = usageCounts();
  const rows = db.prepare('SELECT * FROM meridian_assets ORDER BY updated_at DESC').all();
  const query = String(q ?? '').trim().toLowerCase();
  const assets = [];
  for (const row of rows) {
    if (!includeArchived && row.status !== 'available' && status !== 'archived') continue;
    if (status && row.status !== status) continue;
    if (category && row.category !== category) continue;
    if (collection && row.collection !== collection) continue;
    if (query) {
      const haystack = `${row.name} ${row.category} ${row.collection} ${row.tags_json}`.toLowerCase();
      if (!haystack.includes(query)) continue;
    }
    const payload = assetPayload(row, { usage: { usedByCurrent: usage.get(row.id) ?? 0 } });
    if (!payload) continue;
    if (tag && !payload.tags.includes(String(tag).toLowerCase())) continue;
    assets.push(payload);
  }
  return {
    assets,
    categories: listCategories(),
    collections: [...new Set(rows.map((row) => row.collection).filter(Boolean))].sort(),
    tags: [...new Set(rows.flatMap((row) => assetPayload(row)?.tags ?? []))].sort(),
  };
}

/* ------------------------------ mutation ------------------------------ */

function requireCategory(category) {
  if (!categoryExists(category)) throw badRequest(`Unknown asset category "${category}".`);
}

export function importAsset({ fileName, dataBase64, text, meta, previewBase64, actorId, assetId = null }) {
  const prepared = prepareUpload({ fileName, dataBase64, text });
  const fallback = String(fileName ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ');
  const metadata = normaliseAssetMeta(meta, fallback || 'Untitled asset');
  if (!metadata.ok) throw badRequest('The asset details are not valid.', { errors: metadata.errors });
  requireCategory(metadata.category);
  const previewBytes = safePreview(previewBase64);

  const existing = duplicateOf(prepared.sha256, assetId);
  if (!assetId && existing) {
    return { duplicate: true, asset: getAsset(existing.assetId), version: existing.version };
  }

  const at = now();
  let targetId = assetId;
  let version = 1;
  if (targetId) {
    const row = assetRow(targetId);
    if (!row) throw notFound('Unknown Meridian asset.');
    if (!ASSET_ID.test(String(targetId))) throw badRequest('Invalid asset id.');
    const same = db
      .prepare('SELECT version FROM meridian_asset_versions WHERE asset_id = ? AND sha256 = ?')
      .get(targetId, prepared.sha256);
    if (same) return { duplicate: true, asset: getAsset(targetId), version: Number(same.version) };
    const max = db
      .prepare('SELECT MAX(version) AS maxVersion FROM meridian_asset_versions WHERE asset_id = ?')
      .get(targetId);
    version = Number(max?.maxVersion ?? 0) + 1;
  } else {
    targetId = `ast_${crypto.randomBytes(6).toString('hex')}`;
  }

  const files = writeVersionFiles(targetId, version, prepared, previewBytes);
  try {
    db.exec('BEGIN IMMEDIATE');
    if (!assetId) {
      db.prepare(
        `INSERT INTO meridian_assets
           (id, name, category, tags_json, collection, description, status, current_version, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        targetId,
        metadata.name,
        metadata.category,
        JSON.stringify(metadata.tags),
        metadata.collection,
        metadata.description,
        'available',
        version,
        actorId ?? null,
        at,
        at
      );
    }
    db.prepare(
      `INSERT INTO meridian_asset_versions
         (asset_id, version, source_path, model_path, preview_path, bytes, sha256, stats_json, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      targetId,
      version,
      files.sourcePath,
      files.modelPath,
      files.previewPath,
      prepared.sourceBytes.length,
      prepared.sha256,
      JSON.stringify(prepared.stats),
      actorId ?? null,
      at
    );
    if (assetId) {
      db.prepare(
        `UPDATE meridian_assets
         SET current_version = ?, updated_at = ?
         WHERE id = ?`
      ).run(version, at, targetId);
    }
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* no transaction left to roll back */
    }
    fs.rmSync(path.join(ASSET_ROOT, targetId, `v${version}`), { recursive: true, force: true });
    throw error;
  }
  return { duplicate: false, asset: getAsset(targetId), version };
}

export function updateAsset(assetId, patch, actorId) {
  const row = assetRow(assetId);
  if (!row) throw notFound('Unknown Meridian asset.');
  const meta = normaliseAssetMeta(
    {
      name: patch?.name ?? row.name,
      category: patch?.category ?? row.category,
      tags: patch?.tags ?? (() => {
        try {
          return JSON.parse(row.tags_json);
        } catch {
          return [];
        }
      })(),
      collection: patch?.collection ?? row.collection,
      description: patch?.description ?? row.description,
      status: patch?.status ?? row.status,
    },
    row.name
  );
  if (!meta.ok) throw badRequest('The asset details are not valid.', { errors: meta.errors });
  requireCategory(meta.category);
  db.prepare(
    `UPDATE meridian_assets
     SET name = ?, category = ?, tags_json = ?, collection = ?, description = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    meta.name,
    meta.category,
    JSON.stringify(meta.tags),
    meta.collection,
    meta.description,
    meta.status,
    now(),
    row.id
  );
  void actorId;
  return getAsset(row.id);
}

export function duplicateAsset(assetId, actorId) {
  const source = assetRow(assetId);
  if (!source) throw notFound('Unknown Meridian asset.');
  const version = latestVersionRow(source.id);
  if (!version) throw notFound('That asset has no version.');
  const at = now();
  const newId = `ast_${crypto.randomBytes(6).toString('hex')}`;
  const sourceFile = path.join(DATA_DIR, version.source_path);
  const modelFile = path.join(DATA_DIR, version.model_path);
  if (!fs.existsSync(sourceFile) || !fs.existsSync(modelFile)) {
    throw new ApiError(409, 'asset_file_missing', 'The stored asset file is missing.');
  }
  const dir = path.join(ASSET_ROOT, newId, 'v1');
  fs.mkdirSync(dir, { recursive: true });
  const sourceName = path.basename(version.source_path);
  fs.copyFileSync(sourceFile, path.join(dir, sourceName));
  fs.copyFileSync(modelFile, path.join(dir, 'model.glb'));
  let previewName = null;
  if (version.preview_path) {
    const previewFile = path.join(DATA_DIR, version.preview_path);
    if (fs.existsSync(previewFile)) {
      previewName = 'preview.png';
      fs.copyFileSync(previewFile, path.join(dir, previewName));
    }
  }
  const rel = (absolute) => path.relative(DATA_DIR, absolute).split(path.sep).join('/');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO meridian_assets
         (id, name, category, tags_json, collection, description, status, current_version, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'available', 1, ?, ?, ?)`
    ).run(
      newId,
      `${source.name} copy`.slice(0, 80),
      source.category,
      source.tags_json,
      source.collection,
      source.description,
      actorId ?? null,
      at,
      at
    );
    db.prepare(
      `INSERT INTO meridian_asset_versions
         (asset_id, version, source_path, model_path, preview_path, bytes, sha256, stats_json, created_by, created_at)
       VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId,
      rel(path.join(dir, sourceName)),
      rel(path.join(dir, 'model.glb')),
      previewName ? rel(path.join(dir, previewName)) : null,
      version.bytes,
      version.sha256,
      version.stats_json,
      actorId ?? null,
      at
    );
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* no transaction */
    }
    fs.rmSync(path.join(ASSET_ROOT, newId), { recursive: true, force: true });
    throw error;
  }
  return getAsset(newId);
}

export function deleteAsset(assetId) {
  const row = assetRow(assetId);
  if (!row) throw notFound('Unknown Meridian asset.');
  const usage = assetUsage(row.id);
  if (usage.totalReferences > 0) {
    throw new ApiError(
      409,
      'asset_in_use',
      'This asset is still used by a published room or a stored revision. Archive it instead.',
      { rooms: usage.currentRooms, references: usage.totalReferences }
    );
  }
  db.prepare('DELETE FROM meridian_asset_versions WHERE asset_id = ?').run(row.id);
  db.prepare('DELETE FROM meridian_assets WHERE id = ?').run(row.id);
  fs.rmSync(path.join(ASSET_ROOT, row.id), { recursive: true, force: true });
  return { ok: true, id: row.id };
}

/* ---------------------------- serving files ---------------------------- */

export function assetFile(assetId, version, kind) {
  const row = assetRow(assetId);
  if (!row) throw notFound('Unknown Meridian asset.');
  const record = version ? versionRow(row.id, version) : latestVersionRow(row.id);
  if (!record) throw notFound('Unknown asset version.');
  const field = kind === 'model' ? 'model_path' : kind === 'source' ? 'source_path' : 'preview_path';
  const relative = record[field];
  if (!relative) return null;
  const absolute = path.resolve(DATA_DIR, relative);
  if (!absolute.startsWith(path.resolve(DATA_DIR) + path.sep)) throw notFound('Asset file is outside the data directory.');
  if (!fs.existsSync(absolute)) return null;
  return {
    absolute,
    version: Number(record.version),
    type:
      kind === 'preview'
        ? 'image/png'
        : kind === 'source' && relative.endsWith('.gltf')
          ? 'model/gltf+json'
          : 'model/gltf-binary',
  };
}

/** Dimensions and version for a placement. Archived versions still resolve. */
export function resolveAssetPlacement(assetId, version) {
  const row = assetRow(assetId);
  if (!row) return null;
  const record = version ? versionRow(row.id, version) : latestVersionRow(row.id);
  if (!record) return null;
  const stats = versionStats(record);
  if (!(Number(stats.w) > 0 && Number(stats.d) > 0 && Number(stats.h) > 0)) return null;
  return {
    id: row.id,
    name: row.name,
    version: Number(record.version),
    status: row.status,
    w: Number(stats.w),
    h: Number(stats.h),
    d: Number(stats.d),
  };
}

/** Every asset version, for the renderer's loader and the studio's picker. */
export function assetVersionIndex() {
  return db
    .prepare(
      `SELECT asset_id AS assetId, version, stats_json FROM meridian_asset_versions ORDER BY asset_id, version`
    )
    .all()
    .map((row) => {
      const stats = versionStats(row);
      return {
        assetId: row.assetId,
        version: Number(row.version),
        w: Number(stats.w ?? 0),
        h: Number(stats.h ?? 0),
        d: Number(stats.d ?? 0),
      };
    });
}

export { ASSET_ID, ASSET_ROOT, BASE_CATEGORIES };
