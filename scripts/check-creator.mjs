#!/usr/bin/env node
/**
 * Check the LoftLife Character Creator starter pack (public/models/loftlife-creator/):
 *  - creator body: 53-joint CharacterCreator rig, 12 clips, 92 shape keys
 *  - every base / slider / corrective shape key exists on the body
 *  - every wearable in shared/creator-wearables.mjs exists, matches the manifest (file + sha),
 *    is skinned to the same joint names and carries the shape keys the creator drives
 *  - DEFAULT_CREATOR_LOOK and sanitizeCreatorLook behave
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CREATOR_BASES, CREATOR_SLIDERS, CREATOR_WEARABLES, CORRECTIVES, CREATOR_BODY_FILE,
  CREATOR_SKIN_TONES, DEFAULT_CREATOR_LOOK, sanitizeCreatorLook, creatorMorphWeights, creatorWearableFiles,
} from '../shared/creator-bases.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'public', 'models', 'loftlife-creator');
const CLIPS = ['fall', 'idle', 'idle_breathe', 'idle_fidget', 'idle_look', 'jump', 'land', 'run', 'strafe_left', 'strafe_right', 'walk', 'walk_back'];
const failures = [];
const fail = (msg) => failures.push(msg);

function readGlb(file) {
  const buf = readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
}
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);
const jointNames = (g) => g.skins?.[0]?.joints.map((j) => g.nodes[j].name) ?? [];
const keysOf = (g) => new Set(g.meshes.flatMap((m) => m.extras?.targetNames ?? []));

const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const body = readGlb(join(DIR, CREATOR_BODY_FILE));
const bodyJoints = jointNames(body);
const bodyKeys = keysOf(body);
if (bodyJoints.length !== 53) fail(`body has ${bodyJoints.length} joints, expected 53`);
const clips = (body.animations ?? []).map((a) => a.name).sort();
if (JSON.stringify(clips) !== JSON.stringify(CLIPS)) fail(`body clips ${clips.join(',')} != ${CLIPS.join(',')}`);
if (body.meshes[0].extras?.targetNames?.length !== 92) fail(`body mesh has ${body.meshes[0].extras?.targetNames?.length} shape keys, expected 92`);
if (manifest.body.sha !== sha(join(DIR, CREATOR_BODY_FILE))) fail('manifest body sha is stale (run gen_manifest.py)');

const driven = new Set(CORRECTIVES);
for (const b of CREATOR_BASES) for (const k of Object.keys(b.morphs)) driven.add(k);
for (const s of CREATOR_SLIDERS) for (const k of s.keys ?? []) driven.add(k);
for (const k of driven) if (!bodyKeys.has(k)) fail(`shape key ${k} missing on body`);

const mById = new Map(manifest.wearables.map((w) => [w.id, w]));
if (mById.size !== CREATOR_WEARABLES.length) fail(`manifest has ${mById.size} wearables, shared list has ${CREATOR_WEARABLES.length}`);
const bodyJointSet = new Set(bodyJoints);
// keys a wearable must carry so it follows the body: base morphs + body sliders + correctives
const wearKeys = [...driven].filter((k) => !k.startsWith('face_'));
for (const w of CREATOR_WEARABLES) {
  const m = mById.get(w.id);
  const file = join(DIR, w.file);
  if (!m) { fail(`${w.id} not in manifest`); continue; }
  if (m.file !== w.file || m.slot !== w.slot) fail(`${w.id}: manifest/shared mismatch`);
  if (!existsSync(file)) { fail(`${w.id}: ${w.file} missing`); continue; }
  if (m.sha !== sha(file)) fail(`${w.id}: manifest sha stale`);
  const g = readGlb(file);
  const joints = jointNames(g);
  if (!joints.length) fail(`${w.id}: not skinned`);
  for (const j of joints) if (!bodyJointSet.has(j)) fail(`${w.id}: joint ${j} not on body rig`);
  const keys = keysOf(g);
  const missing = wearKeys.filter((k) => !keys.has(k));
  if (missing.length) fail(`${w.id}: missing shape keys ${missing.slice(0, 4).join(',')}${missing.length > 4 ? '…' : ''}`);
  if (g.animations?.length) fail(`${w.id}: wearable should not carry clips`);
}
for (const slot of ['hair', 'top', 'bottom', 'shoes']) {
  if (!CREATOR_WEARABLES.some((w) => w.slot === slot)) fail(`no ${slot} wearables`);
}
if (CREATOR_SKIN_TONES.length < 20) fail('skin palette too small');

const def = sanitizeCreatorLook(DEFAULT_CREATOR_LOOK);
if (creatorWearableFiles(def).length < 4) fail('default look should load hair/top/bottom/shoes');
const junk = sanitizeCreatorLook({ base: 'nope', skin: 'red', sliders: { weight: 9, bogus: 1 }, hair: 'x', extras: ['acc_sunglasses', 'acc_sunglasses', 'zzz'] });
if (junk.base !== DEFAULT_CREATOR_LOOK.base || junk.extras.length !== 1 || junk.sliders.weight !== 1 || 'bogus' in junk.sliders) fail('sanitizeCreatorLook does not clamp junk');
for (const b of CREATOR_BASES) {
  const w = creatorMorphWeights({ base: b.id, sliders: {} });
  for (const k of Object.keys(w)) if (!bodyKeys.has(k)) fail(`base ${b.id} drives unknown key ${k}`);
}

if (failures.length) {
  console.error(`check:creator FAILED (${failures.length})`);
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
console.log(`check:creator OK - body 53 joints / ${clips.length} clips / ${bodyKeys.size} keys, ${CREATOR_BASES.length} bases, ${CREATOR_SLIDERS.length} sliders, ${CREATOR_WEARABLES.length} wearables, ${CREATOR_SKIN_TONES.length} skin tones`);
