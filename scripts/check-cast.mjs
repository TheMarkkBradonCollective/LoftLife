#!/usr/bin/env node
/**
 * Guardrails for the Dre/Myah main-cast wearables in public/models/loftlife-cast.
 * Every GLB must exist, be skinned to the 53-bone CharacterCreator rig (bound by
 * bone name at runtime), carry the gender shape keys used by CAST_BODY, and every
 * id referenced in src/game/cast/mainCast.ts must be in the manifest.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public', 'models', 'loftlife-cast');
const RIG = ['Root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
  'index_01_l', 'index_02_l', 'index_03_l', 'middle_01_l', 'middle_02_l', 'middle_03_l', 'pinky_01_l', 'pinky_02_l',
  'pinky_03_l', 'ring_01_l', 'ring_02_l', 'ring_03_l', 'thumb_01_l', 'thumb_02_l', 'thumb_03_l', 'clavicle_r',
  'upperarm_r', 'lowerarm_r', 'hand_r', 'index_01_r', 'index_02_r', 'index_03_r', 'middle_01_r', 'middle_02_r',
  'middle_03_r', 'pinky_01_r', 'pinky_02_r', 'pinky_03_r', 'ring_01_r', 'ring_02_r', 'ring_03_r', 'thumb_01_r',
  'thumb_02_r', 'thumb_03_r', 'neck_01', 'head', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r',
  'foot_r', 'ball_r'];

function glbJson(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.readUInt32LE(0), 0x46546c67, `${file} is not a GLB`);
  const len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
}

const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const ids = new Set();
let tris = 0;
for (const item of manifest.items) {
  const file = path.join(DIR, item.file);
  assert.ok(fs.existsSync(file), `${item.file} is missing`);
  const j = glbJson(file);
  assert.equal(j.skins?.length, 1, `${item.file} must have one skin`);
  const joints = j.skins[0].joints.map((i) => j.nodes[i].name);
  assert.deepEqual(joints, RIG, `${item.file} is not on the CharacterCreator rig`);
  const names = j.meshes[0].extras?.targetNames ?? [];
  for (const key of ['gender_female', 'gender_male']) assert.ok(names.includes(key), `${item.file} lacks ${key}`);
  for (const prim of j.meshes[0].primitives) {
    assert.ok(prim.attributes.JOINTS_0 !== undefined && prim.attributes.WEIGHTS_0 !== undefined, `${item.file} has unskinned geometry`);
    assert.equal(prim.targets?.length, names.length, `${item.file} morph count mismatch`);
    tris += j.accessors[prim.indices].count / 3;
  }
  ids.add(item.id);
}

// Cartoon cast body: must be a drop-in for base_body_anim.glb (rig, clips, shape keys).
{
  const file = path.join(DIR, 'll_cast_body_cartoon.glb');
  assert.ok(fs.existsSync(file), 'll_cast_body_cartoon.glb is missing');
  const j = glbJson(file);
  assert.equal(j.skins?.length, 1, 'cast body must have one skin');
  assert.deepEqual(j.skins[0].joints.map((i) => j.nodes[i].name), RIG, 'cast body is not on the CharacterCreator rig');
  assert.equal(j.animations?.length, 12, 'cast body must keep the 12 CharacterCreator clips');
  for (const mesh of j.meshes) {
    const n = mesh.extras?.targetNames?.length ?? 0;
    assert.equal(n, 92, `cast body mesh ${mesh.name} must keep the 92 shape keys`);
    for (const prim of mesh.primitives) assert.equal(prim.targets?.length, n, `cast body ${mesh.name} morph count mismatch`);
  }
  const skin = j.materials.find((m) => m.name === 'Skin');
  assert.ok(skin, 'cast body needs a Skin material (in-game skin tint)');
}

// Scan models (castScanAvatar): one textured, skinned mesh each, same rig + 12 clips, no shape keys.
for (const name of ['ll_cast_dre_scan.glb', 'll_cast_myah_scan.glb', 'll_cast_dre_scan_cartoon.glb', 'll_cast_myah_scan_cartoon.glb', 'll_cast_dre_lineup.glb', 'll_cast_myah_lineup.glb']) {
  const file = path.join(DIR, name);
  assert.ok(fs.existsSync(file), `${name} is missing`);
  const j = glbJson(file);
  assert.equal(j.skins?.length, 1, `${name} must have one skin`);
  assert.deepEqual(j.skins[0].joints.map((i) => j.nodes[i].name), RIG, `${name} is not on the CharacterCreator rig`);
  assert.equal(j.animations?.length, 12, `${name} must keep the 12 CharacterCreator clips`);
  let t = 0;
  for (const prim of j.meshes[0].primitives) {
    assert.ok(prim.attributes.JOINTS_0 !== undefined && prim.attributes.WEIGHTS_0 !== undefined, `${name} has unskinned geometry`);
    t += j.accessors[prim.indices].count / 3;
  }
  assert.ok(t <= 60000, `${name} has ${t} triangles (budget 60k)`);
  assert.ok(!j.materials.some((m) => m.name === 'Skin' || m.name?.startsWith('Hair')), `${name} must not use tinted material names`);
}

const cast = fs.readFileSync(path.join(ROOT, 'src', 'game', 'cast', 'mainCast.ts'), 'utf8');
for (const [, id] of cast.matchAll(/\bw\('([a-z0-9_]+)'/g)) assert.ok(ids.has(id), `mainCast.ts references unknown wearable ${id}`);
for (const [, list] of cast.matchAll(/:\s*\[((?:'[a-z0-9_]+',?\s*)+)\]/g)) {
  for (const [, id] of list.matchAll(/'([a-z0-9_]+)'/g)) assert.ok(ids.has(id), `an outfit references unknown wearable ${id}`);
}
console.log(`[cast] cartoon body, 6 scan models + ${ids.size} wearables on the CharacterCreator rig, ${Math.round(tris)} wearable triangles total`);
