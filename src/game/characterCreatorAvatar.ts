import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createAvatarRig as createFallbackRig, type AvatarRig } from './avatar';
import type { AvatarConfig, CastAvatarConfig, CreatorLook, EmoteType } from './types';
import {
  creatorBodyFile,
  creatorHeightScale,
  creatorMorphWeights,
  creatorWearableFiles,
  sanitizeCreatorLook,
} from '../../shared/creator-bases.mjs';
import { materialSupportsSkinning, restMorphInfluences } from '../../shared/character-morphs.mjs';
import { assetUrl } from './assets/assetUrl';

const REV = '852e48f316b90a0937234886630e4fb4cdfd1f78';
const RAW = `https://raw.githubusercontent.com/kblood/CharacterCreator/${REV}/output`;
const loader = new GLTFLoader();
const gltfCache = new Map<string, Promise<any>>();

/** Files prefixed with `cast:` are LoftLife's own main-cast wearables (no upstream fallback). */
const CAST_PREFIX = 'cast:';
/** Files prefixed with `creator:` are LoftLife's free creator body + wearables (no upstream fallback). */
const CREATOR_PREFIX = 'creator:';

function loadGltf(file: string): Promise<any> {
  const isCast = file.startsWith(CAST_PREFIX);
  const isCreator = file.startsWith(CREATOR_PREFIX);
  const name = isCast
    ? file.slice(CAST_PREFIX.length)
    : isCreator
      ? file.slice(CREATOR_PREFIX.length)
      : file;
  const local = assetUrl(
    isCast
      ? `models/loftlife-cast/${name}`
      : isCreator
        ? `models/loftlife-creator/${name}`
        : `models/charactercreator/${name}`
  );
  const urls = isCast || isCreator ? [local] : [local, `${RAW}/${name}`];
  const key = urls.join('|');
  let pending = gltfCache.get(key);
  if (!pending) {
    pending = (async () => {
      let lastError: unknown;
      for (const url of urls) {
        try {
          return await new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
        } catch (error) { lastError = error; }
      }
      throw lastError ?? new Error(`Unable to load CharacterCreator asset: ${file}`);
    })();
    gltfCache.set(key, pending);
  }
  return pending;
}

/** The validated creator look of a config, or null for legacy characters. */
function creatorLookOf(config: AvatarConfig): CreatorLook | null {
  return config.creator ? (sanitizeCreatorLook(config.creator) as CreatorLook | null) : null;
}

function bodyFileFor(config: AvatarConfig): string {
  const look = creatorLookOf(config);
  if (look) return `${CREATOR_PREFIX}${creatorBodyFile(look)}`;
  const castBody = (config as CastAvatarConfig).cast?.body;
  return castBody ? `${CAST_PREFIX}${castBody}` : 'base_body_anim.glb';
}

function tintMaterial(material: THREE.Material, hex: string) {
  const m = material as THREE.MeshStandardMaterial;
  if (!m.color) return;
  m.color.set(hex);
  const gain = Number(m.userData?.tint?.gain);
  if (gain > 0 && gain !== 1) m.color.multiplyScalar(gain);
}

function makeMaterialsUnique(root: THREE.Object3D) {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((material) => material.clone())
      : mesh.material.clone();
  });
}

function tintTree(root: THREE.Object3D, config: AvatarConfig) {
  const look = creatorLookOf(config);
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      // Creator wearables mark their recolourable materials (extras.tint.slot).
      const slot = (material.userData?.tint as { slot?: string } | undefined)?.slot;
      if (look && slot && slot !== 'hair') {
        const hex = look.colors?.[slot as keyof CreatorLook['colors']];
        if (hex) tintMaterial(material, hex);
        continue;
      }
      if (material.name === 'Skin') tintMaterial(material, look ? look.skin : config.skinTone);
      else if (look && (material.name === 'Eyebrow' || material.name === 'Eyelash')) tintMaterial(material, config.hairColor);
      else if (material.name.startsWith('Hair')) tintMaterial(material, config.hairColor);
      else if (material.name === 'Iris') {
        const eyes: Record<string, string> = {
          warm_brown: '#6b4b2f', deep_brown: '#3b2418', hazel: '#7a6a35',
          green: '#3f6b4a', blue: '#3b6f9e', gray: '#6b7a86',
        };
        tintMaterial(material, eyes[config.eyeStyle ?? 'warm_brown'] ?? '#6b4b2f');
      }
    }
  });
}

/**
 * Body hide regions (lineup creator bodies): each body primitive lists its triangle ranges per region in
 * extras.loftlife.regions ({ name: [firstTri, count] }); each wearable lists the regions it fully covers in
 * extras.loftlife.hides. Covered triangles are dropped so the body never pokes through clothing.
 * Geometry is cloned before editing because SkeletonUtils.clone shares it between avatars.
 */
function applyBodyHides(bodyMeshes: THREE.Mesh[], wearableScenes: THREE.Object3D[]) {
  const hides = new Set<string>();
  for (const scene of wearableScenes) {
    scene.traverse((object) => {
      const list = (object as THREE.Mesh).geometry?.userData?.loftlife?.hides;
      if (Array.isArray(list)) for (const name of list) hides.add(String(name));
    });
  }
  for (const mesh of bodyMeshes) {
    const regions = mesh.geometry?.userData?.loftlife?.regions as Record<string, [number, number]> | undefined;
    if (!regions || !mesh.geometry.index) continue;
    if (!mesh.userData.llFullIndex) {
      mesh.geometry = mesh.geometry.clone();
      mesh.userData.llFullIndex = Array.from(mesh.geometry.index!.array as ArrayLike<number>);
    }
    const full = mesh.userData.llFullIndex as number[];
    const keep = new Uint8Array(full.length / 3).fill(1);
    for (const [name, [first, count]] of Object.entries(regions)) {
      if (hides.has(name)) keep.fill(0, first, first + count);
    }
    const next: number[] = [];
    for (let t = 0; t < keep.length; t++) if (keep[t]) next.push(full[3 * t], full[3 * t + 1], full[3 * t + 2]);
    mesh.geometry.setIndex(next);
  }
}

function warnIfUnskinned(root: THREE.Object3D) {
  root.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!materialSupportsSkinning(material?.type)) {
        console.warn(`[LoftLife] Skinned mesh ${mesh.name} uses ${material?.type}, which cannot skin.`);
      }
    }
  });
}

// The GLB writes 1 into every morph weight. Rest them so opposing shape keys
// do not stack. Joint offsets stay off; those were distorting limbs.
function applyBodyConfig(root: THREE.Object3D, config: AvatarConfig, _sidecar: null = null) {
  // Creator looks: base + slider shape keys. Cast looks: a fixed body shape.
  // Wearables share the body's shape-key names, so the same weights keep garments fitted.
  const look = creatorLookOf(config);
  const weights = look
    ? (creatorMorphWeights(look) as Record<string, number>)
    : (config as CastAvatarConfig).cast?.bodyMorphs;
  root.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    restMorphInfluences(mesh.morphTargetInfluences);
    if (weights && mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
      for (const [key, value] of Object.entries(weights)) {
        const index = mesh.morphTargetDictionary[key];
        if (index !== undefined) mesh.morphTargetInfluences[index] = value;
      }
    }
  });
  warnIfUnskinned(root);
}

function clothingFor(config: AvatarConfig): string[] {
  const top: Record<string, string> = {
    tee: 'tshirt', button_shirt: 'shirt', hoodie: 'hoodie', crop_hoodie: 'hoodie',
    blazer: 'jacket', suit: 'jacket', jacket: 'jacket', varsity: 'jacket',
    raincoat: 'trenchcoat', dress: 'dress', cardigan: 'shirt', sweater: 'shirt',
    turtleneck: 'shirt', tank: 'tshirt', polo: 'shirt', denim_jacket: 'jacket', flannel: 'shirt',
    linen_shirt: 'shirt', vest: 'jacket', windbreaker: 'jacket',
  };
  const bottom: Record<string, string> = {
    jeans: 'jeans', chinos: 'jeans', shorts: 'shorts', skirt: 'skirt',
    joggers: 'jeans', dress_pants: 'jeans', cargo: 'jeans',
  };
  const shoe = 'shoes';
  const items = [top[config.topStyle] ?? 'tshirt'];
  if (config.topStyle !== 'dress') items.push(bottom[config.bottomStyle ?? 'jeans'] ?? 'jeans');
  items.push(shoe);
  return [...new Set(items)];
}

function hairFor(style: AvatarConfig['hairStyle']): string {
  const map: Record<string, string> = {
    bob: 'hair_bob02.glb', afro: 'hair_afro01.glb', ponytail: 'hair_ponytail01.glb',
    buns: 'hair_bob01.glb', spiky: 'hair_short04.glb', long_waves: 'hair_long01.glb',
    buzz: 'hair_short02.glb', fade: 'hair_short02.glb', curls: 'hair_afro01.glb',
    locs: 'hair_braid01.glb', pixie: 'hair_short04.glb', middle_part: 'hair_long01.glb',
    top_knot: 'hair_ponytail01.glb', shoulder_waves: 'hair_long01.glb',
    braids: 'hair_braid01.glb', undercut: 'hair_short04.glb',
    curtain: 'hair_bob01.glb', sidepart: 'hair_short02.glb',
  };
  return map[style] ?? 'hair_short02.glb';
}

function sanitizeBoneName(name: string): string {
  return String(name).replace(/\s/g, '_').replace(/[\[\]\.:/]/g, '');
}

/**
 * CharacterCreator garments are exported as independent glTF scenes. Match the
 * source viewer's binding contract: copy the body mesh transform, remap joint
 * indices by sanitized bone name, and bind with the body's bind matrix.
 *
 * Geometry must be cloned before remapping: GLTFLoader caches the source GLB,
 * and mutating its shared skinIndex buffer would corrupt every later outfit.
 */
/**
 * Move a source wearable under the avatar without changing its authored world
 * transform. GLB node transforms are part of the asset's setup: do not replace
 * them with the body's position, rotation or scale.
 */
function attachPreservingWorldTransform(object: THREE.Object3D, parent: THREE.Object3D) {
  object.updateWorldMatrix(true, false);
  parent.updateWorldMatrix(true, false);
  const localMatrix = parent.matrixWorld.clone().invert().multiply(object.matrixWorld);
  parent.add(object);
  localMatrix.decompose(object.position, object.quaternion, object.scale);
  object.updateMatrix();
}

/**
 * Rebind skin indices to the compatible avatar skeleton while preserving the
 * source mesh's authored transform and bind matrix. This changes only the
 * skeleton index mapping required by the shared rig; it does not resize,
 * reposition, rotate, or re-pivot the wearable.
 */
function rebindToBody(mesh: THREE.SkinnedMesh, bodyMesh: THREE.SkinnedMesh) {
  const sourceBindMatrix = mesh.bindMatrix.clone();
  const sourceBones = mesh.skeleton?.bones ?? [];
  const bodySkeleton = bodyMesh.skeleton;
  const byName = new Map<string, number>();
  bodySkeleton.bones.forEach((bone, index) => {
    byName.set(bone.name, index);
    byName.set(sanitizeBoneName(bone.name), index);
  });
  const remap = sourceBones.map((bone) =>
    byName.get(bone.name) ?? byName.get(sanitizeBoneName(bone.name))
  );
  if (remap.some((index) => index === undefined)) {
    const missing = sourceBones.filter((_bone, index) => remap[index] === undefined).map((bone) => bone.name);
    throw new Error(`CharacterCreator garment ${mesh.name} has bones missing from the body rig: ${missing.join(', ')}`);
  }

  mesh.geometry = mesh.geometry.clone();
  const skinIndex = mesh.geometry.getAttribute('skinIndex') as THREE.BufferAttribute;
  if (!skinIndex) throw new Error(`CharacterCreator garment ${mesh.name} has no skinIndex attribute`);
  for (let i = 0; i < skinIndex.count; i++) {
    for (let c = 0; c < skinIndex.itemSize; c++) {
      const sourceIndex = skinIndex.getComponent(i, c);
      skinIndex.setComponent(i, c, remap[sourceIndex]!);
    }
  }
  skinIndex.needsUpdate = true;

  const attachmentParent = bodyMesh.parent;
  if (!attachmentParent) throw new Error(`CharacterCreator body mesh ${bodyMesh.name} has no attachment parent`);
  attachPreservingWorldTransform(mesh, attachmentParent);
  mesh.bind(bodySkeleton, sourceBindMatrix);
}

export function createCharacterCreatorAvatar(config: AvatarConfig): AvatarRig {
  const fallback = createFallbackRig(config);
  const { root } = fallback;
  let disposed = false;
  let mixer: THREE.AnimationMixer | null = null;
  let currentAction: THREE.AnimationAction | null = null;
  let clips: THREE.AnimationClip[] = [];
  let modelRoot: THREE.Group | null = null;
  let sitPoseBones: { bone: THREE.Bone; rest: THREE.Euler; role: 'thigh' | 'shin' | 'spine' | 'arm' }[] = [];
  let hasAuthoredSit = false;
  let currentConfig = config;
  let wardrobeRevision = 0;
  const shadow = fallback.shadowPlane;

  const playFor = (emote: EmoteType, moving: boolean, speed = 0) => {
    if (!mixer || !clips.length) return;
    const wanted = moving ? (emote === 'run' || speed >= 2.7 ? 'run' : 'walk') : emote;
    const aliases: Record<string, string[]> = {
      idle: ['idle'], stand: ['idle'], walk: ['walk'], run: ['run'],
      sit: ['sit', 'sitting', 'idle'], lie: ['lie', 'lying', 'sleep', 'idle'], wave: ['idle'], dance: ['idle'], cheer: ['jump', 'idle'],
      talk: ['idle'], gesture: ['idle'], jump: ['jump'],
      enter_vehicle: ['idle'], exit_vehicle: ['idle'],
    };
    const terms = aliases[wanted] ?? [wanted];
    const clip = clips.find((item) => terms.some((term) => item.name.toLowerCase() === term))
      ?? clips.find((item) => terms.some((term) => item.name.toLowerCase().includes(term)))
      ?? clips.find((item) => item.name.toLowerCase().includes('idle'));
    if (!clip) return;

    const action = mixer.clipAction(clip);
    const referenceSpeed = wanted === 'run' ? 2.91 : wanted === 'walk' ? 1.3 : 1;
    action.timeScale = moving
      ? THREE.MathUtils.clamp((speed || referenceSpeed) / referenceSpeed, 0.7, 2.2)
      : 1;
    if (action === currentAction) return;
    action.reset().fadeIn(0.18).play();
    currentAction?.fadeOut(0.18);
    currentAction = action;
  };

  const rebuildAppearance = (next: AvatarConfig) => {
    currentConfig = next;
    fallback.rebuildAppearance(next);
    // Switching between a legacy character and a creator look swaps the body.
    if (bodyFileFor(next) !== currentBodyFile) { loadBody(bodyFileFor(next)); return; }
    if (!modelRoot) return;
    applyHeight(modelRoot, next);
    tintTree(modelRoot, next);
    applyBodyConfig(modelRoot, next);
    void loadWearables(modelRoot, next).catch((error) => console.warn('[LoftLife] CharacterCreator wardrobe load failed:', error));
  };

  async function loadWearables(target: THREE.Group, next: AvatarConfig) {
    const revision = ++wardrobeRevision;
    const bodyMeshes: THREE.SkinnedMesh[] = [];
    target.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh) bodyMeshes.push(mesh);
    });
    const bodyMesh = bodyMeshes[0];
    if (!bodyMesh) return;

    const look = creatorLookOf(next);
    const castLook = (next as CastAvatarConfig).cast;
    const files: string[] = look
      ? (creatorWearableFiles(look) as string[]).map((file) => `${CREATOR_PREFIX}${file}`)
      : castLook?.complete
        ? []
        : castLook?.wearables?.length
          ? castLook.wearables.map((f) => `${CAST_PREFIX}${f}`)
          : [...clothingFor(next), hairFor(next.hairStyle)];
    const loaded = await Promise.all(files.map(async (id) => {
      const file = id.endsWith('.glb') ? id : `clothing_${id}.glb`;
      return { file, gltf: await loadGltf(file) };
    }));
    if (disposed || modelRoot !== target || revision !== wardrobeRevision) return;
    applyBodyHides(bodyMeshes.filter((mesh) => !mesh.userData.characterCreatorWearable), loaded.map(({ gltf }) => gltf.scene));

    const previous: THREE.Object3D[] = [];
    target.traverse((object) => {
      if (object.userData.characterCreatorWearable) previous.push(object);
    });
    for (const object of previous) {
      object.traverse((part) => {
        const mesh = part as THREE.Mesh & { isSkinnedMesh?: boolean };
        if (!mesh.isMesh) return;
        // Only skinned geometry was cloned for safe bone-index remapping.
        if (mesh.isSkinnedMesh) mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) material.dispose();
      });
      object.parent?.remove(object);
    }

    for (const { file, gltf } of loaded) {
      const wearable = cloneSkeleton(gltf.scene) as THREE.Group;
      makeMaterialsUnique(wearable);
      wearable.name = `LoftLife_${file.replace(CAST_PREFIX, '').replace(CREATOR_PREFIX, '').replace('.glb', '')}`;

      const skinned: THREE.SkinnedMesh[] = [];
      wearable.traverse((object) => {
        const mesh = object as THREE.SkinnedMesh;
        if (mesh.isSkinnedMesh) skinned.push(mesh);
      });

      // Skinned parts are siblings of the body mesh, matching CharacterCreator's
      // own runtime. Static accessory meshes stay in their original scene group.
      for (const mesh of skinned) {
        mesh.removeFromParent();
        mesh.userData.characterCreatorWearable = true;
        rebindToBody(mesh, bodyMesh);
        bodyMesh.parent?.add(mesh);
      }

      let hasStaticMesh = false;
      wearable.traverse((object) => {
        const mesh = object as THREE.Mesh & { isSkinnedMesh?: boolean };
        if (mesh.isMesh && !mesh.isSkinnedMesh) hasStaticMesh = true;
      });
      if (hasStaticMesh) {
        wearable.userData.characterCreatorWearable = true;
        target.add(wearable);
      }

      tintTree(wearable, next);
      for (const mesh of skinned) tintTree(mesh, next);
    }
    applyBodyConfig(target, next);
  }

  // Normalised (1.72 m) scale of the loaded body, before the creator height slider.
  // bodyFileFor also swaps in a named-cast body (Dre/Myah) when present.
  let baseScale = 1;
  let baseOffsetY = 0;
  const applyHeight = (character: THREE.Object3D, next: AvatarConfig) => {
    const look = creatorLookOf(next);
    const k = look ? (creatorHeightScale(look) as number) : 1;
    character.scale.setScalar(baseScale * k);
    character.position.y = baseOffsetY * k;
  };

  let currentBodyFile = bodyFileFor(config);
  let bodyRequest = 0;
  const loadBody = (file: string) => {
    currentBodyFile = file;
    const request = ++bodyRequest;
    void loadGltf(file).then((gltf) => {
    if (disposed || request !== bodyRequest) return;
    if (modelRoot) {
      mixer?.stopAllAction();
      modelRoot.traverse((part) => {
        const mesh = part as THREE.Mesh & { isSkinnedMesh?: boolean };
        if (!mesh.isMesh) return;
        if (mesh.isSkinnedMesh && mesh.userData.characterCreatorWearable) mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) material.dispose();
      });
      modelRoot.removeFromParent();
      modelRoot = null;
      mixer = null;
      currentAction = null;
    }
    const character = cloneSkeleton(gltf.scene) as THREE.Group;
    makeMaterialsUnique(character);
    character.name = 'LoftLife_CharacterCreator_Body';
    const bounds = new THREE.Box3().setFromObject(character);
    const size = bounds.getSize(new THREE.Vector3());
    baseScale = size.y > 0 ? 1.72 / size.y : 1;
    baseOffsetY = -bounds.min.y * baseScale;
    applyHeight(character, currentConfig);
    character.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) { mesh.castShadow = false; mesh.receiveShadow = false; }
    });
    root.remove(fallback.bodyPivot);
    root.add(character);
    modelRoot = character;
    clips = gltf.animations ?? [];
    hasAuthoredSit = clips.some((clip) => /sit|sitting/i.test(clip.name));
    sitPoseBones = [];
    character.traverse((object) => {
      const bone = object as THREE.Bone;
      if (!bone.isBone) return;
      const name = bone.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      let role: 'thigh' | 'shin' | 'spine' | 'arm' | null = null;
      if (/leftupleg|rightupleg|leftthigh|rightthigh|upperleg[lr]$/.test(name)) role = 'thigh';
      else if (/leftleg|rightleg|leftcalf|rightcalf|lowerleg[lr]$/.test(name)) role = 'shin';
      else if (/spine|chest|torso/.test(name)) role = 'spine';
      else if (/leftarm|rightarm|leftupperarm|rightupperarm|upperarm[lr]$/.test(name)) role = 'arm';
      if (role) sitPoseBones.push({ bone, rest: bone.rotation.clone(), role });
    });
    mixer = new THREE.AnimationMixer(character);
    tintTree(character, currentConfig);
    applyBodyConfig(character, currentConfig);
    playFor('idle', false);
    void loadWearables(character, currentConfig).catch((error) => console.warn('[LoftLife] CharacterCreator wearables unavailable:', error));
  }).catch((error) => {
    console.warn('[LoftLife] CharacterCreator body unavailable; using compatible fallback avatar:', error);
  });
  };
  loadBody(currentBodyFile);

  return {
    ...fallback,
    rebuildAppearance,
    updateAnimation(emote, moving, elapsed, delta, jumpOffset, motion) {
      if (mixer) {
        playFor(emote, moving, motion?.speed ?? 0);
        // The source GLB may not contain a dedicated prone clip. Rotate the
        // complete authored character model as a fallback so bed use is still
        // visibly horizontal; the original mesh/bind transforms remain intact.
        if (modelRoot) {
          const targetRoll = emote === 'lie' && !moving ? -Math.PI / 2 : 0;
          modelRoot.rotation.z = THREE.MathUtils.damp(modelRoot.rotation.z, targetRoll, 9, Math.max(0, delta));
        }
        mixer.update(Math.max(0, Math.min(0.05, delta)));
        // If the source avatar has no authored sitting clip, bend the leg
        // skeleton using its captured rest pose instead of leaving it standing.
        if (emote === 'sit' && !moving && !hasAuthoredSit) {
          for (const entry of sitPoseBones) {
            entry.bone.rotation.copy(entry.rest);
            if (entry.role === 'thigh') entry.bone.rotation.x -= 1.12;
            else if (entry.role === 'shin') entry.bone.rotation.x += 1.28;
            else if (entry.role === 'spine') entry.bone.rotation.x -= 0.08;
            else if (entry.role === 'arm') entry.bone.rotation.x -= 0.16;
          }
        }
      } else {
        fallback.updateAnimation(emote, moving, elapsed, delta, jumpOffset, motion);
      }
    },
  };
}
