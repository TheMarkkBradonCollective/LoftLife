import test from 'node:test';
import assert from 'node:assert/strict';
import { placeFollowsDayNight } from '../../shared/interior-lighting.mjs';
import { materialSupportsSkinning, restMorphInfluences } from '../../shared/character-morphs.mjs';

test('day and night stay outdoors', () => {
  assert.equal(placeFollowsDayNight('world', false), true);
  assert.equal(placeFollowsDayNight('world', true), false);
  for (const location of ['room', 'resident_room', 'lobby', 'hallway', 'airport', 'clothing_store']) {
    assert.equal(placeFollowsDayNight(location, false), false, location);
  }
});

test('CharacterCreator morph weights rest to zero instead of stacking every shape key', () => {
  const exported = Array.from({ length: 92 }, () => 1);
  restMorphInfluences(exported);
  assert.equal(exported.reduce((sum, value) => sum + value, 0), 0);
  assert.equal(restMorphInfluences(undefined), undefined);
});

test('skinned avatar materials stay on skinning-capable types', () => {
  for (const type of ['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshBasicMaterial']) {
    assert.equal(materialSupportsSkinning(type), true);
  }
  assert.equal(materialSupportsSkinning('ShaderMaterial'), false);
  assert.equal(materialSupportsSkinning('RawShaderMaterial'), false);
});
