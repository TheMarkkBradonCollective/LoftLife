/**
 * LoftLife Meridian — original asset library contract.
 *
 * One asset is a piece of original furniture (a sofa, a lamp, a counter) with
 * one or more immutable versions. A room design never embeds the file: it
 * references `{ assetId, assetVersion, w, d, h }`, so many rooms can use one
 * asset, and publishing a new asset version cannot silently change a published
 * room.
 *
 * This module is shared by the Node API (which owns the database and files),
 * the studio (which uploads and previews) and the tests. It contains:
 *
 *   - the base categories and the metadata rules;
 *   - a real GLB reader: header, chunks, JSON, buffer references and POSITION
 *     bounds are checked before an upload is accepted;
 *   - a `.gltf` (embedded resources) to GLB normaliser;
 *   - the runtime optimisation pass: compact JSON, no cameras and no `extras`.
 *
 * It is not a mesh optimiser. It does not decimate geometry or resize
 * textures; those limits are enforced by rejecting oversized models instead.
 */

import { PERMISSIONS, hasPermission } from './staff-permissions.mjs';

export const ASSET_FORMATS = Object.freeze(['glb', 'gltf']);

/**
 * Roles that may open the Meridian Design Studio. The Node account role is
 * `admin`/`player`; the staff console roles are the shared hierarchy. Both the
 * legacy test/staff names and the current hierarchy are accepted, so the studio
 * does not invent a second permission system.
 */
export const STUDIO_STAFF_ROLES = Object.freeze([
  'founder',
  'director',
  'management',
  'administrator',
  'admin',
  'staff',
]);

/** Asset upload, versioning and deletion need the approved-assets capability. */
export const ASSET_MANAGER_ROLES = Object.freeze([
  'founder',
  'director',
  'management',
  'administrator',
  'admin',
  'staff',
]);

/** The legacy Node account names map onto the shared staff hierarchy. */
const LEGACY_ROLE = { admin: 'founder', staff: 'management' };

function canonical(role) {
  const key = String(role ?? '').toLowerCase();
  return LEGACY_ROLE[key] ?? key;
}

/**
 * Studio access uses the existing staff-permission model, not a second role
 * list: a role must be allowed to manage public spaces. The Node account roles
 * `admin` and `staff` predate the hierarchy and map to founder/management.
 */
export function isStudioStaff(role) {
  const key = String(role ?? '').toLowerCase();
  if (STUDIO_STAFF_ROLES.includes(key)) {
    if (key === 'admin' || key === 'staff') return true;
    return hasPermission(canonical(key), PERMISSIONS.MANAGE_PUBLIC_SPACES);
  }
  return false;
}

export function canManageAssetLibrary(role) {
  const key = String(role ?? '').toLowerCase();
  if (ASSET_MANAGER_ROLES.includes(key)) {
    if (key === 'admin' || key === 'staff') return true;
    return hasPermission(canonical(key), PERMISSIONS.MANAGE_APPROVED_ASSETS);
  }
  return false;
}

/** Base categories cover every kind of original asset the studio may manage. */
export const BASE_ASSET_CATEGORIES = Object.freeze([
  { id: 'furniture', name: 'Furniture', group: 'Furniture' },
  { id: 'seating', name: 'Sofas & chairs', group: 'Furniture' },
  { id: 'tables', name: 'Tables & counters', group: 'Furniture' },
  { id: 'bedroom', name: 'Beds & bedroom', group: 'Furniture' },
  { id: 'lighting', name: 'Lighting', group: 'Furniture' },
  { id: 'wall', name: 'Wall decorations', group: 'Décor' },
  { id: 'artwork', name: 'Artwork', group: 'Décor' },
  { id: 'plants', name: 'Plants', group: 'Décor' },
  { id: 'appliances', name: 'Appliances', group: 'Furniture' },
  { id: 'retail', name: 'Retail fixtures', group: 'Furniture' },
  { id: 'decor', name: 'Decorative objects', group: 'Décor' },
  { id: 'architectural', name: 'Architectural details', group: 'Structure' },
  { id: 'flooring', name: 'Flooring materials', group: 'Finishes' },
  { id: 'wall_material', name: 'Wall materials', group: 'Finishes' },
]);

export const ASSET_CATEGORY_IDS = Object.freeze(BASE_ASSET_CATEGORIES.map((entry) => entry.id));
export const ASSET_STATUSES = Object.freeze(['available', 'archived']);

/** Limits. They are enforced on the client and again on the server. */
export const MAX_ASSET_BYTES = 12 * 1024 * 1024;
export const MAX_ASSET_BOX_METRES = 40;
export const MIN_ASSET_BOX_METRES = 0.02;
export const MAX_ASSET_NODES = 4000;
export const MAX_ASSET_PRIMITIVES = 4000;
export const MAX_ASSET_TRIANGLES = 300_000;
export const MAX_TAGS = 8;
export const MAX_TAG_LENGTH = 24;
export const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

/** Extension names the runtime GLTFLoader supports. Required ones are checked. */
const SUPPORTED_REQUIRED_EXTENSIONS = new Set([
  'KHR_materials_unlit',
  'KHR_materials_emissive_strength',
  'KHR_materials_clearcoat',
  'KHR_materials_transmission',
  'KHR_materials_volume',
  'KHR_materials_ior',
  'KHR_materials_sheen',
  'KHR_materials_specular',
  'KHR_materials_iridescence',
  'KHR_materials_anisotropy',
  'KHR_materials_dispersion',
  'KHR_texture_transform',
  'KHR_mesh_quantization',
  'KHR_lights_punctual',
  'EXT_texture_webp',
  'EXT_texture_avif',
  'EXT_mesh_gpu_instancing',
]);

export const ASSET_REJECTION_CODES = Object.freeze({
  empty: 'The file is empty.',
  too_large: `The file is larger than ${Math.round(MAX_ASSET_BYTES / (1024 * 1024))} MB.`,
  bad_format: 'Use a .glb or an embedded .gltf file.',
  bad_glb: 'The GLB file is damaged or incomplete.',
  bad_version: 'Only glTF 2.0 models are supported.',
  bad_json: 'The model has no readable glTF JSON.',
  external_resources: 'The model uses external files. Export one .glb with embedded textures.',
  compressed: 'Compressed meshes (Draco or meshopt) are not supported. Export without compression.',
  unsupported_extension: 'The model needs a feature the runtime does not support.',
  no_mesh: 'The model has no mesh.',
  no_bounds: 'The model has no position bounds, so its size cannot be read.',
  bad_bounds: 'The model has invalid or zero size.',
  too_big: `The model is larger than ${MAX_ASSET_BOX_METRES} m.`,
  too_many: 'The model has too many nodes, primitives or triangles.',
  external_image: 'The model links a texture from outside the file.',
});

function u32(buffer, offset) {
  return buffer.readUInt32LE(offset);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Decode a data URI to bytes; null when it is not a base64 data URI. */
function dataUriBytes(uri) {
  if (typeof uri !== 'string' || !uri.startsWith('data:')) return null;
  const comma = uri.indexOf(',');
  if (comma < 0) return null;
  const meta = uri.slice(5, comma);
  if (!meta.includes(';base64')) return null;
  try {
    return Buffer.from(uri.slice(comma + 1), 'base64');
  } catch {
    return null;
  }
}

const IDENTITY_MAT4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Column-major local matrix for a glTF node. The matrix property wins over TRS. */
function nodeLocalMatrix(node) {
  if (Array.isArray(node?.matrix) && node.matrix.length === 16) return node.matrix.map(Number);
  const [tx, ty, tz] = Array.isArray(node?.translation) ? node.translation : [0, 0, 0];
  const [qx, qy, qz, qw] = Array.isArray(node?.rotation) && node.rotation.length === 4 ? node.rotation : [0, 0, 0, 1];
  const [sx, sy, sz] = Array.isArray(node?.scale) ? node.scale : [1, 1, 1];
  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yy = qy * y2;
  const yz = qy * z2;
  const zz = qz * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function multiplyMat4(a, b) {
  const out = new Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      let value = 0;
      for (let k = 0; k < 4; k += 1) value += a[k * 4 + row] * b[column * 4 + k];
      out[column * 4 + row] = value;
    }
  }
  return out;
}

function transformPoint(matrix, x, y, z) {
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  ];
}

/**
 * World-space bounds of the scene the viewer draws, including node transforms.
 * Reading raw accessor bounds would make a translated or rotated child wrong.
 */
function sceneBounds(json, meshes, accessors) {
  const nodes = Array.isArray(json.nodes) ? json.nodes : [];
  const sceneIndex = Number.isInteger(json.scene) ? json.scene : 0;
  const scene = Array.isArray(json.scenes) ? json.scenes[sceneIndex] : null;
  let roots = Array.isArray(scene?.nodes) ? scene.nodes : [];
  if (!roots.length) {
    const children = new Set();
    for (const node of nodes) for (const child of Array.isArray(node?.children) ? node.children : []) children.add(child);
    roots = nodes.map((_, index) => index).filter((index) => !children.has(index));
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const walk = (index, parent, depth) => {
    if (depth > 64) return;
    const node = nodes[index];
    if (!node) return;
    const world = multiplyMat4(parent, nodeLocalMatrix(node));
    const mesh = Number.isInteger(node.mesh) ? meshes[node.mesh] : null;
    for (const primitive of Array.isArray(mesh?.primitives) ? mesh.primitives : []) {
      const accessor = accessors[primitive?.attributes?.POSITION];
      if (!accessor) continue;
      for (const x of [accessor.min[0], accessor.max[0]]) {
        for (const y of [accessor.min[1], accessor.max[1]]) {
          for (const z of [accessor.min[2], accessor.max[2]]) {
            const point = transformPoint(world, x, y, z);
            for (let axis = 0; axis < 3; axis += 1) {
              min[axis] = Math.min(min[axis], point[axis]);
              max[axis] = Math.max(max[axis], point[axis]);
            }
          }
        }
      }
    }
    for (const child of Array.isArray(node.children) ? node.children : []) walk(child, world, depth + 1);
  };
  for (const root of roots) walk(root, IDENTITY_MAT4, 0);
  return { min, max };
}

/**
 * Read and validate a GLB.
 *
 * @param {Buffer|Uint8Array} input
 * @returns {{ ok: true, glb: Buffer, json: object, bin: Buffer|null, stats: object } | { ok: false, errors: string[], code: string }}
 */
export function parseGlb(input) {
  const buffer = Buffer.from(input);
  const fail = (code, detail) => ({ ok: false, code, errors: [ASSET_REJECTION_CODES[code] ?? code, detail].filter(Boolean) });
  if (!buffer.length) return fail('empty');
  if (buffer.length > MAX_ASSET_BYTES) return fail('too_large');
  if (buffer.length < 20) return fail('bad_glb');
  if (u32(buffer, 0) !== GLB_MAGIC) return fail('bad_glb', 'Missing the glTF magic header.');
  const version = u32(buffer, 4);
  if (version !== 2) return fail('bad_version');
  const declared = u32(buffer, 8);
  if (declared !== buffer.length) return fail('bad_glb', 'The declared length does not match the file.');

  let offset = 12;
  let json = null;
  let bin = null;
  while (offset + 8 <= buffer.length) {
    const length = u32(buffer, offset);
    const type = u32(buffer, offset + 4);
    const start = offset + 8;
    if (length === 0 || start + length > buffer.length) return fail('bad_glb', 'A chunk runs past the file.');
    const data = buffer.subarray(start, start + length);
    if (json === null) {
      if (type !== CHUNK_JSON) return fail('bad_glb', 'The first chunk is not JSON.');
      try {
        json = JSON.parse(data.toString('utf8').replace(/\u0000+$/g, '').trim());
      } catch {
        return fail('bad_json');
      }
    } else if (type === CHUNK_BIN && bin === null) {
      bin = Buffer.from(data);
    }
    offset = start + length;
    if (offset % 4 !== 0) offset += 4 - (offset % 4);
  }
  if (!isPlainObject(json)) return fail('bad_json');

  const assetVersion = String(json.asset?.version ?? '');
  if (!/^2(\.|$)/.test(assetVersion)) return fail('bad_version');

  const required = Array.isArray(json.extensionsRequired) ? json.extensionsRequired.map(String) : [];
  const unsupported = required.filter((name) => !SUPPORTED_REQUIRED_EXTENSIONS.has(name));
  if (unsupported.length) return fail('unsupported_extension', unsupported.join(', '));

  const buffers = Array.isArray(json.buffers) ? json.buffers : [];
  for (const entry of buffers) {
    if (typeof entry?.uri === 'string' && entry.uri.length > 0) {
      return fail('external_resources', entry.uri.slice(0, 80));
    }
  }
  const images = Array.isArray(json.images) ? json.images : [];
  for (const entry of images) {
    if (typeof entry?.uri === 'string' && entry.uri.length > 0 && !entry.uri.startsWith('data:')) {
      return fail('external_image', entry.uri.slice(0, 80));
    }
  }

  const nodes = Array.isArray(json.nodes) ? json.nodes : [];
  const meshes = Array.isArray(json.meshes) ? json.meshes : [];
  const primitives = meshes.flatMap((mesh) => (Array.isArray(mesh?.primitives) ? mesh.primitives : []));
  if (!piecesHaveGeometry(primitives)) return fail('no_mesh');
  if (nodes.length > MAX_ASSET_NODES || primitives.length > MAX_ASSET_PRIMITIVES) return fail('too_many');

  const accessors = Array.isArray(json.accessors) ? json.accessors : [];
  let triangles = 0;
  let positions = 0;
  for (const primitive of primitives) {
    const positionIndex = primitive?.attributes?.POSITION;
    if (!Number.isInteger(positionIndex) || !accessors[positionIndex]) continue;
    const accessor = accessors[positionIndex];
    if (!Array.isArray(accessor.min) || !Array.isArray(accessor.max) || accessor.min.length < 3 || accessor.max.length < 3) {
      return fail('no_bounds');
    }
    for (let axis = 0; axis < 3; axis += 1) {
      const lo = Number(accessor.min[axis]);
      const hi = Number(accessor.max[axis]);
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) return fail('bad_bounds');
    }
    positions += Number(accessor.count ?? 0);
    if (Number.isInteger(primitive?.indices) && accessors[primitive.indices]) {
      triangles += Math.floor(Number(accessors[primitive.indices].count ?? 0) / 3);
    } else {
      triangles += Math.floor(Number(accessor.count ?? 0) / 3);
    }
  }
  const { min, max } = sceneBounds(json, meshes, accessors);
  if (!Number.isFinite(min[0]) || !Number.isFinite(max[0])) return fail('no_bounds');
  if (triangles > MAX_ASSET_TRIANGLES || positions > MAX_ASSET_TRIANGLES * 3) return fail('too_many');

  const size = { w: max[0] - min[0], h: max[1] - min[1], d: max[2] - min[2] };
  if (![size.w, size.h, size.d].every((value) => Number.isFinite(value) && value > 0)) return fail('bad_bounds');
  if (Math.max(size.w, size.h, size.d) > MAX_ASSET_BOX_METRES) return fail('too_big');
  if (Math.max(size.w, size.h, size.d) < MIN_ASSET_BOX_METRES) return fail('bad_bounds');

  return {
    ok: true,
    glb: buffer,
    json,
    bin,
    stats: {
      w: round(size.w),
      h: round(size.h),
      d: round(size.d),
      minX: round(min[0]),
      minY: round(min[1]),
      minZ: round(min[2]),
      maxX: round(max[0]),
      maxY: round(max[1]),
      maxZ: round(max[2]),
      nodes: nodes.length,
      meshes: meshes.length,
      primitives: primitives.length,
      triangles,
      vertices: positions,
      materials: Array.isArray(json.materials) ? json.materials.length : 0,
      images: images.length,
      animations: Array.isArray(json.animations) ? json.animations.length : 0,
    },
  };
}

function piecesHaveGeometry(primitives) {
  if (!Array.isArray(primitives) || primitives.length === 0) return false;
  return primitives.some(
    (primitive) =>
      primitive &&
      typeof primitive === 'object' &&
      isPlainObject(primitive.attributes) &&
      Number.isInteger(primitive.attributes.POSITION)
  );
}

function round(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

/**
 * Turn an embedded `.gltf` (base64 buffer and textures) into one GLB.
 * External `.bin` and texture files are refused: a room asset must be one file.
 *
 * @param {string|Buffer} input
 */
export function gltfToGlb(input) {
  let json;
  try {
    json = JSON.parse(Buffer.isBuffer(input) ? input.toString('utf8') : String(input));
  } catch {
    return { ok: false, code: 'bad_json', errors: [ASSET_REJECTION_CODES.bad_json] };
  }
  if (!isPlainObject(json)) return { ok: false, code: 'bad_json', errors: [ASSET_REJECTION_CODES.bad_json] };
  const buffers = Array.isArray(json.buffers) ? json.buffers : [];
  if (buffers.length !== 1) {
    return { ok: false, code: 'external_resources', errors: [ASSET_REJECTION_CODES.external_resources] };
  }
  const bin = dataUriBytes(buffers[0]?.uri);
  if (!bin) return { ok: false, code: 'external_resources', errors: [ASSET_REJECTION_CODES.external_resources] };
  const images = Array.isArray(json.images) ? json.images : [];
  for (const image of images) {
    if (typeof image?.uri === 'string' && image.uri.length > 0 && !image.uri.startsWith('data:')) {
      return { ok: false, code: 'external_image', errors: [ASSET_REJECTION_CODES.external_image] };
    }
  }
  json.buffers = [{ byteLength: bin.length }];
  if (Array.isArray(json.bufferViews)) {
    for (const view of json.bufferViews) {
      if (view && view.buffer === undefined) view.buffer = 0;
    }
  }
  return { ok: true, glb: encodeGlb(json, bin) };
}

/** Build one GLB from JSON and an optional binary chunk. */
export function encodeGlb(json, bin = null) {
  const jsonBody = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = (4 - (jsonBody.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonBody, Buffer.alloc(jsonPad, 0x20)]);
  const binBody = bin ? Buffer.from(bin) : null;
  const binPad = binBody ? (4 - (binBody.length % 4)) % 4 : 0;
  const chunks = [jsonChunk];
  if (binBody) chunks.push(Buffer.alloc(binPad, 0));
  const total = 12 + 8 + jsonChunk.length + (binBody ? 8 + binBody.length + binPad : 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const out = [header, chunkHeader(jsonChunk.length, CHUNK_JSON), jsonChunk];
  if (binBody) {
    out.push(chunkHeader(binBody.length + binPad, CHUNK_BIN));
    out.push(binBody, Buffer.alloc(binPad, 0));
  }
  return Buffer.concat(out);
}

function chunkHeader(length, type) {
  const header = Buffer.alloc(8);
  header.writeUInt32LE(length, 0);
  header.writeUInt32LE(type, 4);
  return header;
}

/**
 * Runtime optimisation: remove editor-only `extras` and cameras, then write a
 * compact GLB. Geometry and textures are kept byte-for-byte, so the model's
 * appearance cannot change. The source file is stored separately and untouched.
 *
 * @param {{ ok: true, json: object, bin: Buffer|null }} parsed
 */
export function optimiseGlb(parsed) {
  const json = JSON.parse(JSON.stringify(parsed.json));
  delete json.cameras;
  if (Array.isArray(json.nodes)) {
    for (const node of json.nodes) {
      if (node && typeof node === 'object') delete node.camera;
    }
  }
  stripExtras(json);
  return encodeGlb(json, parsed.bin);
}

function stripExtras(value) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const entry of value) stripExtras(entry);
    return;
  }
  delete value.extras;
  for (const entry of Object.values(value)) stripExtras(entry);
}

/** Metadata rules for one asset (name, category, tags, collection). */
export function normaliseAssetMeta(meta, fallbackName = 'Untitled asset') {
  const errors = [];
  const raw = isPlainObject(meta) ? meta : {};
  const name = String(raw.name ?? fallbackName).replace(/\s+/g, ' ').trim().slice(0, 80);
  if (name.length < 2) errors.push('name_too_short');
  const category = String(raw.category ?? 'furniture').trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(category)) errors.push('bad_category');
  const tags = [];
  const rawTags = Array.isArray(raw.tags) ? raw.tags : typeof raw.tags === 'string' ? raw.tags.split(',') : [];
  for (const entry of rawTags) {
    const tag = String(entry).trim().toLowerCase().replace(/\s+/g, '-');
    if (!tag) continue;
    if (tag.length > MAX_TAG_LENGTH || !/^[a-z0-9][a-z0-9-]*$/.test(tag)) {
      errors.push('bad_tag');
      continue;
    }
    if (!tags.includes(tag)) tags.push(tag);
  }
  if (tags.length > MAX_TAGS) errors.push('too_many_tags');
  const collection = String(raw.collection ?? '').trim().slice(0, 40);
  const description = String(raw.description ?? '').trim().slice(0, 280);
  const status = ASSET_STATUSES.includes(String(raw.status)) ? String(raw.status) : 'available';
  return { ok: errors.length === 0, errors, name, category, tags, collection, description, status };
}

export function formatForFile(fileName) {
  const name = String(fileName ?? '').toLowerCase();
  if (name.endsWith('.glb')) return 'glb';
  if (name.endsWith('.gltf')) return 'gltf';
  return null;
}

/** Public URL for one immutable asset version. */
export function assetModelPath(assetId, version) {
  return `/api/meridian/assets/${encodeURIComponent(assetId)}/model?v=${encodeURIComponent(String(version))}`;
}
