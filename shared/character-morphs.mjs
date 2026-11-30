/**
 * CharacterCreator GLBs store every morph target weight as 1. That is not the
 * rest pose: it adds every shape key at once (both sexes, child and elder,
 * thin and heavy, every face pair). The mesh then reads as a pale mask, a
 * floating wig, and a bloated shirt on thin arms. The authored rest pose is
 * every influence at 0. Joint offsets stay off; those were distorting limbs.
 *
 * @param {ArrayLike<number> | null | undefined} influences
 */
export function restMorphInfluences(influences) {
  if (!influences) return influences;
  for (let i = 0; i < influences.length; i += 1) influences[i] = 0;
  return influences;
}

/** Materials Three.js will skin when the object is a SkinnedMesh. */
const SKINNING_MATERIALS = new Set([
  'MeshStandardMaterial',
  'MeshPhysicalMaterial',
  'MeshPhongMaterial',
  'MeshLambertMaterial',
  'MeshToonMaterial',
  'MeshBasicMaterial',
  'MeshMatcapMaterial',
]);

/**
 * @param {string | null | undefined} type
 * @returns {boolean}
 */
export function materialSupportsSkinning(type) {
  return SKINNING_MATERIALS.has(String(type));
}
