#!/usr/bin/env node
/**
 * Import HumanForge's CC0 3D clothing proxies only.
 *
 * This intentionally excludes the HumanForge body, face, hair, creator UI and
 * 2D Forge2D wardrobe. Garments are staged as source assets because HumanForge
 * uses a Mixamo rig while LoftLife's live avatar uses CharacterCreator's
 * game_engine rig. Do not expose these as player wearables until retargeting,
 * fit and animation checks pass.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'models', 'humanforge-clothing');
const PREVIEWS = path.join(ROOT, 'public', 'catalog-previews');
const VERSION = 'v0.5.0';
const REPOSITORY = 'https://github.com/abdulrehman043/humanforge';
const BASE = `https://cdn.jsdelivr.net/gh/abdulrehman043/humanforge@${VERSION}/assets/human`;
const RAW = `https://raw.githubusercontent.com/abdulrehman043/humanforge/${VERSION}`;
const dryRun = process.argv.includes('--dry-run');

async function fetchBytes(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'LoftLife-Clothing-Importer' } });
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
if (sourceManifest.license?.includes('CC0') !== true) {
  throw new Error(`Unexpected HumanForge asset license: ${sourceManifest.license}`);
}
const clothes = (sourceManifest.proxies ?? []).filter((item) => item.kind === 'clothes');
if (!clothes.length) throw new Error('No 3D clothing proxies were found in the pinned HumanForge manifest.');

console.log(`${dryRun ? 'Dry run' : 'Import'}: ${clothes.length} 3D clothing items from HumanForge ${VERSION}`);
for (const item of clothes) console.log(`  ${item.id} — ${item.triangles.toLocaleString()} triangles`);
if (dryRun) process.exit(0);

await fs.mkdir(OUT, { recursive: true });
await fs.mkdir(PREVIEWS, { recursive: true });

const imported = [];
for (const item of clothes) {
  const compressed = await fetchBytes(`${BASE}/${item.file}`);
  let glb;
  try {
    glb = gunzipSync(compressed);
  } catch (error) {
    throw new Error(`Could not decompress ${item.id}: ${String(error)}`);
  }
  if (glb.subarray(0, 4).toString('ascii') !== 'glTF') {
    throw new Error(`Invalid GLB header for ${item.id}`);
  }
  const modelFile = `source/${item.id}.glb`;
  const modelPath = path.join(OUT, modelFile);
  await fs.mkdir(path.dirname(modelPath), { recursive: true });
  await fs.writeFile(modelPath, glb);

  const textures = {};
  for (const key of ['texture', 'normalTexture']) {
    if (!item[key]) continue;
    const relative = item[key];
    const destination = path.join(OUT, relative);
    const bytes = await writeRemote(relative, destination);
    textures[key] = { path: relative, bytes };
  }

  let preview = null;
  if (item.preview) {
    const filename = `humanforge-clothing-${item.id}.webp`;
    const destination = path.join(PREVIEWS, filename);
    const bytes = await writeRemote(item.preview, destination);
    preview = { path: `/catalog-previews/${filename}`, bytes };
  }

  imported.push({
    id: `humanforge-${item.id}`,
    sourceId: item.id,
    name: item.id.split(/[_-]/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' '),
    category: 'clothing',
    model: `/models/humanforge-clothing/${modelFile}`,
    modelBytes: glb.length,
    triangles: item.triangles,
    tintable: Boolean(item.tintable),
    defaultColor: item.color ?? null,
    roughness: item.roughness ?? null,
    textures,
    preview,
    license: 'CC0-1.0',
    source: REPOSITORY,
    sourceVersion: VERSION,
  });
}

const license = await fetchBytes(`${RAW}/LICENSE.ASSETS.md`);
await fs.writeFile(path.join(OUT, 'LICENSE.ASSETS.md'), license);
const output = {
  version: 1,
  source: REPOSITORY,
  sourceVersion: VERSION,
  sourceManifest: `${BASE}/manifest.json`,
  license: 'CC0-1.0',
  licenseEvidence: 'LICENSE.ASSETS.md',
  importedAt: new Date().toISOString(),
  scope: '3D clothing proxies only; no body, face, hair, avatar creator, or 2D wardrobe.',
  compatibility: {
    sourceRig: 'Mixamo (mixamorig: bone names)',
    targetRig: 'LoftLife CharacterCreator game_engine rig',
    status: 'staged-source-assets; not enabled as player wearables',
    reason: 'The source and target skeletons use different bone naming and rest-pose conventions. Retarget and validate fit, skinning, body coverage, and locomotion before runtime use.',
  },
  items: imported,
};
await fs.writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(output, null, 2) + String.fromCharCode(10));
await fs.writeFile(path.join(OUT, 'README.md'), [
  '# HumanForge clothing source assets',
  '',
  `Imported ${imported.length} CC0 3D clothing proxies from HumanForge ${VERSION}.`,
  '',
  'These are staged source garments, not yet enabled in the LoftLife player wardrobe. Their source skeleton is Mixamo; LoftLife uses the CharacterCreator game_engine rig. Retargeting and fit/animation validation are required before runtime integration.',
  '',
  'Only clothing meshes, their PBR textures, and clothing preview thumbnails are included. No avatar bodies, faces, hair, creator UI, or 2D wardrobe assets are imported.',
  '',
  'See manifest.json and LICENSE.ASSETS.md for per-item provenance and licensing evidence.',
  '',
].join(String.fromCharCode(10)));
console.log(`Imported ${imported.length} HumanForge clothing models with textures, previews and license evidence.`);
