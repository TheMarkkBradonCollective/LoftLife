#!/usr/bin/env node
/**
 * Import HumanForge's pinned, CC0 wearable and grooming proxy collection.
 *
 * Only clothes, hair, eyebrows and eyelashes are staged. The source proxies
 * are not enabled in the player wardrobe until placement, rig, fit and animation
 * checks pass against LoftLife's CharacterCreator avatar.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'models', 'humanforge-wearables');
const PREVIEWS = path.join(ROOT, 'public', 'catalog-previews');
const VERSION = 'v0.5.0';
const REPOSITORY = 'https://github.com/abdulrehman043/humanforge';
const BASE = `https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@${VERSION}/assets/human`;
const RAW = `https://raw.githubusercontent.com/abdulrehman043/humanforge/${VERSION}`;
const EXTRA = `${RAW}/tools/extra-assets.json`;
const HAIR_PACK = 'https://files2.makehumancommunity.org/asset_packs/hair01/hair01_cc0.zip';
const INCLUDED_KINDS = new Set(['clothes', 'hair', 'eyebrows', 'eyelashes']);
const dryRun = process.argv.includes('--dry-run');

async function fetchBytes(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'LoftLife-Wearable-Importer' } });
  if (!response.ok) throw new Error(`HTTP ${response.status} fetching ${url}`);
  return Buffer.from(await response.arrayBuffer());
}
async function fetchJson(url) {
  return JSON.parse((await fetchBytes(url)).toString('utf8'));
}
async function writeRemote(relative, destination) {
  const bytes = await fetchBytes(`${BASE}/${relative}`);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, bytes);
  return bytes.length;
}

const sourceManifest = await fetchJson(`${BASE}/manifest.json`);
if (!sourceManifest.license?.includes('CC0')) {
  throw new Error(`Unexpected HumanForge asset license: ${sourceManifest.license}`);
}
const items = (sourceManifest.proxies ?? []).filter((item) => INCLUDED_KINDS.has(item.kind));
const counts = Object.fromEntries([...INCLUDED_KINDS].map((kind) => [
  kind, items.filter((item) => item.kind === kind).length,
]));
if (!counts.clothes || !counts.hair) throw new Error('Expected clothing and hair proxies were not found.');

console.log(`${dryRun ? 'Dry run' : 'Import'}: ${items.length} CC0 wearable/grooming models from HumanForge ${VERSION}`);
for (const [kind, count] of Object.entries(counts)) console.log(`  ${kind}: ${count}`);
if (dryRun) {
  for (const item of items) console.log(`  ${item.kind}/${item.id} — ${item.triangles.toLocaleString()} triangles`);
  console.log('  plus the CC0 MakeHuman hair01 community source pack archive');
  process.exit(0);
}

await fs.mkdir(OUT, { recursive: true });
await fs.mkdir(PREVIEWS, { recursive: true });
const imported = [];
for (const item of items) {
  const compressed = await fetchBytes(`${BASE}/${item.file}`);
  let glb;
  try { glb = gunzipSync(compressed); }
  catch (error) { throw new Error(`Could not decompress ${item.id}: ${String(error)}`); }
  if (glb.subarray(0, 4).toString('ascii') !== 'glTF') {
    throw new Error(`Invalid GLB header for ${item.id}`);
  }

  const modelFile = `source/${item.kind}/${item.id}.glb`;
  const modelPath = path.join(OUT, modelFile);
  await fs.mkdir(path.dirname(modelPath), { recursive: true });
  await fs.writeFile(modelPath, glb);

  const textures = {};
  for (const key of ['texture', 'normalTexture']) {
    if (!item[key]) continue;
    const relative = item[key];
    const destination = path.join(OUT, relative);
    textures[key] = { path: relative, bytes: await writeRemote(relative, destination) };
  }

  let preview = null;
  if (item.preview) {
    const filename = `humanforge-${item.kind}-${item.id}.webp`;
    const destination = path.join(PREVIEWS, filename);
    const bytes = await writeRemote(item.preview, destination);
    preview = { path: `/catalog-previews/${filename}`, bytes };
  }

  imported.push({
    id: `humanforge-${item.kind}-${item.id}`,
    sourceId: item.id,
    name: item.id.split(/[_-]/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' '),
    category: item.kind,
    model: `/models/humanforge-wearables/${modelFile}`,
    modelBytes: glb.length,
    triangles: item.triangles,
    tintable: Boolean(item.tintable),
    defaultColor: item.color ?? null,
    roughness: item.roughness ?? null,
    transparent: Boolean(item.transparent),
    doubleSided: Boolean(item.doubleSided),
    textures,
    preview,
    license: 'CC0-1.0',
    source: REPOSITORY,
    sourceVersion: VERSION,
  });
}

const [license, extraAssets, hairPack] = await Promise.all([
  fetchBytes(`${RAW}/LICENSE.ASSETS.md`),
  fetchBytes(EXTRA),
  fetchBytes(HAIR_PACK),
]);
await fs.writeFile(path.join(OUT, 'LICENSE.ASSETS.md'), license);
await fs.writeFile(path.join(OUT, 'extra-assets.json'), extraAssets);
const packPath = path.join(OUT, 'source-packs', 'hair01_cc0.zip');
await fs.mkdir(path.dirname(packPath), { recursive: true });
await fs.writeFile(packPath, hairPack);

const output = {
  version: 2,
  source: REPOSITORY,
  sourceVersion: VERSION,
  sourceManifest: `${BASE}/manifest.json`,
  license: 'CC0-1.0',
  licenseEvidence: 'LICENSE.ASSETS.md',
  importedAt: new Date().toISOString(),
  counts,
  communityHairPack: {
    file: 'source-packs/hair01_cc0.zip',
    url: HAIR_PACK,
    license: 'CC0-1.0',
    cataloguedHairStyles: Object.keys((JSON.parse(extraAssets.toString('utf8'))).hair ?? {}).length,
    status: 'source-pack-staged; individual models not yet converted to LoftLife GLB format',
  },
  scope: '3D clothing, hair, eyebrow and eyelash proxies plus the CC0 hair01 community source archive. No body, face, creator UI, or 2D wardrobe.',
  transformPolicy: {
    default: 'preserve-source',
    preserve: ['node transforms', 'position', 'rotation', 'scale', 'pivot', 'mesh geometry', 'materials', 'textures', 'source bind matrices'],
    allowAutomaticFit: false,
    allowAutomaticRetargeting: false,
    note: 'Do not normalize, resize, rotate, recenter, recolor, or re-pivot imported models during intake. Any optional fitting must be an explicit per-asset override stored separately from the source GLB.',
  },
  compatibility: {
    status: 'staged-source-assets; not enabled as player wearables',
    reason: 'Source proxy placement, skeleton binding, material setup and fit differ from LoftLife CharacterCreator. Validate placement on both supported body types and test animation/clipping before runtime integration.',
    targetRig: 'LoftLife CharacterCreator game_engine rig',
  },
  items: imported,
};
await fs.writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(output, null, 2) + String.fromCharCode(10));
await fs.writeFile(path.join(OUT, 'README.md'), [
  '# HumanForge wearable and grooming source assets',
  '',
  `Imported ${imported.length} CC0 3D clothing, hair, eyebrow and eyelash proxies from HumanForge ${VERSION}.`,
  `Counts: ${Object.entries(counts).map(([kind, count]) => `${kind} ${count}`).join(', ')}.`,
  'Also includes the CC0 MakeHuman hair01 community source archive (nine individually catalogued styles).',
  '',
  'These are staged source assets, not enabled player wardrobe items. Validate placement, skeleton binding, fit, material setup and animations against both LoftLife body types before runtime use.',
  '',
  'See manifest.json, extra-assets.json and LICENSE.ASSETS.md for provenance and license evidence.',
  '',
].join(String.fromCharCode(10)));
console.log(`Imported ${imported.length} CC0 wearable/grooming models, textures, previews, and the hair01 source pack.`);
