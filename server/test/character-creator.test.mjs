/** Free character creator: the look is sanitised (never rejected) and passed through the avatar. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeAvatar } from '../validate.mjs';
import {
  CREATOR_BASES, DEFAULT_CREATOR_LOOK, creatorMorphWeights, creatorHeightScale, creatorWearableFiles, sanitizeCreatorLook,
} from '../../shared/creator-bases.mjs';

test('legacy avatars stay legacy (no creator field)', () => {
  const a = sanitizeAvatar({ name: 'Ana', hairStyle: 'buzz', topStyle: 'tee', accessory: 'none' });
  assert.equal('creator' in a, false);
});

test('a creator look is passed through, clamped', () => {
  const a = sanitizeAvatar({
    name: 'Kai', hairStyle: 'buzz', topStyle: 'tee', accessory: 'none',
    creator: { base: 'masc_broad', skin: '#5A3A2A', sliders: { weight: 3, eyeSize: -0.5, nope: 1 }, hair: 'hair_afro', top: 'top_hoodie', extras: ['acc_sunglasses', 'jewel_chain', 'hair_bob'] },
  });
  assert.equal(a.creator.base, 'masc_broad');
  assert.equal(a.creator.skin, '#5a3a2a');
  assert.deepEqual(a.creator.sliders, { weight: 1, eyeSize: -0.5 });
  assert.equal(a.creator.hair, 'hair_afro');
  assert.deepEqual(a.creator.extras, ['acc_sunglasses', 'jewel_chain']); // hair is not an extra slot
});

test('junk creator input falls back instead of throwing', () => {
  const look = sanitizeCreatorLook({ base: 42, skin: 'blue', hair: 'top_tee', top: 'nope', sliders: 'x' });
  assert.equal(look.base, DEFAULT_CREATOR_LOOK.base);
  assert.equal(look.hair, DEFAULT_CREATOR_LOOK.hair);
  assert.equal(look.top, DEFAULT_CREATOR_LOOK.top);
});

test('morph weights: bases, sliders and correctives', () => {
  for (const b of CREATOR_BASES) if (b.family !== 'lineup') assert.ok(Object.keys(creatorMorphWeights({ base: b.id })).length >= 1);
  const w = creatorMorphWeights({ base: 'fem', sliders: { muscle: 0.5 } });
  assert.equal(w.gender_female, 1);
  assert.equal(w.muscle_max, 0.5);
  assert.equal(w.corr_gender_female__muscle_max, 0.5);
  const slim = creatorMorphWeights({ base: 'masc_slim', sliders: { weight: 1 } }); // -0.6 + 1 = 0.4
  assert.ok(Math.abs(slim.weight_max - 0.4) < 1e-9 && !('weight_min' in slim));
  assert.equal(creatorHeightScale({ sliders: { height: 1 } }), 1.1);
  assert.equal(creatorHeightScale({ sliders: { height: -1 } }), 0.9);
  assert.equal(creatorWearableFiles(DEFAULT_CREATOR_LOOK).length, 4);
});

test('lineup bases only take lineup wearables and load per-body files', () => {
  const fem = sanitizeCreatorLook({ base: 'lineup_fem', hair: 'hair_afro', top: 'top_tee', extras: ['acc_sunglasses'] });
  assert.equal(fem.hair, 'lineup_hair_long_curls');
  assert.equal(fem.top, 'lineup_top_crop_tank');
  assert.deepEqual(fem.extras, []);
  assert.deepEqual(creatorMorphWeights(fem), {});
  const files = creatorWearableFiles(fem);
  assert.equal(files.length, 4);
  for (const f of files) assert.match(f, /^lineup\/female\/ll_.+\.glb$/);
  const masc = sanitizeCreatorLook({ ...fem, base: 'lineup_masc' });
  for (const f of creatorWearableFiles(masc)) assert.match(f, /^lineup\/male\//);
  const back = sanitizeCreatorLook({ ...fem, base: 'fem' });
  assert.equal(back.hair, DEFAULT_CREATOR_LOOK.hair);
});
