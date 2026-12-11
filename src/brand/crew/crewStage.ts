import * as THREE from 'three';
import { createCharacterCreatorAvatar } from '../../game/characterCreatorAvatar';
import type { AvatarRig } from '../../game/avatar';
import type { CrewMember, CrewPose, CrewSlotSpec } from './crewData';

/**
 * One shared WebGL renderer for every character on the landing page.
 *
 * A single fixed, transparent canvas sits over the page. Each slot is a DOM
 * element; every frame we render that slot's little scene into the slot's
 * rectangle with a scissor. Only slots near the viewport are built or drawn.
 *
 * The CharacterCreator rig has no wave or thumbs-up clip and no expression
 * shape keys, so poses are aimed procedurally on top of the idle/walk clips,
 * and the smile is a light mix of mouth-width, cheek and lid shapes.
 */

const FACE_CAM = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('crewcam') === 'face';
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _id = new THREE.Quaternion();

function worldPos(o: THREE.Object3D, out: THREE.Vector3) {
  return o.getWorldPosition(out);
}

/** Rotate a bone in world space by q (blended by weight), keeping children attached. */
function rotateWorld(bone: THREE.Object3D, q: THREE.Quaternion, weight = 1) {
  if (!bone.parent) return;
  const blended = weight >= 1 ? q : _id.clone().slerp(q, weight);
  bone.getWorldQuaternion(_wq);
  _wq.premultiply(blended);
  bone.parent.getWorldQuaternion(_pq).invert();
  bone.quaternion.copy(_pq.multiply(_wq));
  bone.updateMatrixWorld(true);
}

/** Point the bone (towards its child) along a world direction. */
function aim(bone: THREE.Object3D | undefined, child: THREE.Object3D | undefined, dir: THREE.Vector3, weight: number) {
  if (!bone || !child) return;
  worldPos(bone, _a);
  worldPos(child, _b);
  const current = _b.sub(_a);
  if (current.lengthSq() < 1e-10) return;
  current.normalize();
  _q.setFromUnitVectors(current, _c.copy(dir).normalize());
  rotateWorld(bone, _q.clone(), weight);
}

/** Spin a bone about axis so that `from` lines up with `to` in the plane normal to axis. */
function roll(bone: THREE.Object3D | undefined, axis: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3, weight: number) {
  if (!bone) return;
  const f = from.clone().projectOnPlane(axis);
  const t = to.clone().projectOnPlane(axis);
  if (f.lengthSq() < 1e-8 || t.lengthSq() < 1e-8) return;
  f.normalize();
  t.normalize();
  let angle = Math.acos(THREE.MathUtils.clamp(f.dot(t), -1, 1));
  if (_d.crossVectors(f, t).dot(axis) < 0) angle = -angle;
  rotateWorld(bone, new THREE.Quaternion().setFromAxisAngle(axis, angle), weight);
}

interface ArmBones {
  upper?: THREE.Bone;
  lower?: THREE.Bone;
  hand?: THREE.Bone;
  thumb: (THREE.Bone | undefined)[];
  fingers: (THREE.Bone | undefined)[][];
}

interface Actor {
  member: CrewMember;
  rig: AvatarRig;
  ready: boolean;
  bones: { l: ArmBones; r: ArmBones; head?: THREE.Bone; neck?: THREE.Bone; spine?: THREE.Bone } | null;
  morphMeshes: THREE.Mesh[];
  tinted: WeakSet<THREE.Material>;
  scanTimer: number;
  blinkAt: number;
  startX: number;
  enterTime: number;
  arrived: boolean;
  poseWeight: number;
}

interface Slot {
  el: HTMLElement;
  spec: CrewSlotSpec;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  actors: Actor[];
  built: boolean;
  near: boolean;
  clock: number | null;
  onReady?: () => void;
  readyFired: boolean;
}

/**
 * CharacterCreator ships no expression keys, so the landing crew gets one
 * extra relative shape: mouth corners lift and widen, cheeks rise a touch.
 * Built once and shared by every landing actor; the game's bodies are untouched.
 */
const SMILE = 'loft_smile';
const smileGeometry = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
function withSmile(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const cached = smileGeometry.get(source);
  if (cached) return cached;
  const pos = source.getAttribute('position') as THREE.BufferAttribute;
  const delta = new Float32Array(pos.count * 3);
  const corners = [new THREE.Vector3(0.0245, 1.4795, 0.136), new THREE.Vector3(-0.0245, 1.4795, 0.136)];
  const cheeks = [new THREE.Vector3(0.036, 1.503, 0.124), new THREE.Vector3(-0.036, 1.503, 0.124)];
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y < 1.43 || v.y > 1.55 || v.z < 0.085) continue;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (const c of corners) {
      const w = Math.exp(-v.distanceToSquared(c) / (2 * 0.0115 * 0.0115));
      dy += 0.0088 * w;
      dx += Math.sign(c.x) * 0.0036 * w;
      dz -= 0.0022 * w;
    }
    for (const c of cheeks) {
      const w = Math.exp(-v.distanceToSquared(c) / (2 * 0.014 * 0.014));
      dy += 0.0036 * w;
      dz += 0.0014 * w;
    }
    delta[i * 3] = dx;
    delta[i * 3 + 1] = dy;
    delta[i * 3 + 2] = dz;
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(source.index);
  for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.morphTargetsRelative = source.morphTargetsRelative;
  const smile = new THREE.BufferAttribute(delta, 3);
  smile.name = SMILE;
  geometry.morphAttributes.position = [...(source.morphAttributes.position ?? []), smile];
  if (source.morphAttributes.normal) {
    geometry.morphAttributes.normal = [...source.morphAttributes.normal, new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)];
  }
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  smileGeometry.set(source, geometry);
  return geometry;
}

function addSmile(mesh: THREE.SkinnedMesh) {
  if (mesh.userData.loftSmile || !mesh.morphTargetDictionary) return;
  const dict = { ...mesh.morphTargetDictionary };
  const count = mesh.geometry.morphAttributes.position?.length ?? 0;
  mesh.geometry = withSmile(mesh.geometry);
  mesh.updateMorphTargets();
  mesh.morphTargetDictionary = { ...dict, [SMILE]: count };
  mesh.userData.loftSmile = true;
}

const MORPHS = {
  femme: 'gender_female',
  masc: 'gender_male',
  mouthWide: 'face_mouth_width_incr',
  cheeks: 'face_cheekbones_incr',
  lips: 'face_lips_incr',
  blinkL: 'blink_left',
  blinkR: 'blink_right',
};

function findBones(root: THREE.Object3D) {
  const byName = new Map<string, THREE.Bone>();
  root.traverse((o) => {
    const bone = o as THREE.Bone;
    if (bone.isBone && !byName.has(bone.name)) byName.set(bone.name, bone);
  });
  if (!byName.has('upperarm_l')) return null;
  const arm = (s: 'l' | 'r'): ArmBones => ({
    upper: byName.get(`upperarm_${s}`),
    lower: byName.get(`lowerarm_${s}`),
    hand: byName.get(`hand_${s}`),
    thumb: ['01', '02', '03'].map((n) => byName.get(`thumb_${n}_${s}`)),
    fingers: ['index', 'middle', 'ring', 'pinky'].map((f) => ['01', '02', '03'].map((n) => byName.get(`${f}_${n}_${s}`))),
  });
  return { l: arm('l'), r: arm('r'), head: byName.get('head'), neck: byName.get('neck_01'), spine: byName.get('spine_03') };
}

export interface CrewStageOptions {
  reducedMotion: boolean;
  pixelRatioCap: number;
  /** Viewport y (CSS px) above which nothing is drawn, e.g. under a sticky bar. */
  clipTop?: () => number;
}

export class CrewStage {
  readonly renderer: THREE.WebGLRenderer;
  private slots: Slot[] = [];
  private frame = 0;
  private last = 0;
  private observer: IntersectionObserver;
  private disposed = false;
  private opts: CrewStageOptions;

  constructor(canvas: HTMLCanvasElement, opts: CrewStageOptions) {
    this.opts = opts;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(opts.pixelRatioCap, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    this.resize();
    window.addEventListener('resize', this.resize);
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const slot = this.slots.find((s) => s.el === entry.target);
          if (!slot) continue;
          slot.near = entry.isIntersecting;
          if (slot.near && !slot.built) this.build(slot);
        }
      },
      { rootMargin: '320px 0px' }
    );
    document.addEventListener('visibilitychange', this.onVisibility);
    this.frame = requestAnimationFrame(this.tick);
  }

  private onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    } else if (!this.frame && !this.disposed) {
      this.last = performance.now();
      this.frame = requestAnimationFrame(this.tick);
    }
  };

  private resize = () => {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  };

  register(el: HTMLElement, spec: CrewSlotSpec, onReady?: () => void): () => void {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ccff, 1.35));
    const key = new THREE.DirectionalLight(0xfff4ec, 2.0);
    key.position.set(1.6, 3.0, 3.2);
    scene.add(key);
    const pink = new THREE.DirectionalLight(0xf8a5c2, 1.1);
    pink.position.set(-2.6, 1.8, -1.6);
    scene.add(pink);
    const blue = new THREE.DirectionalLight(0x7ecbe3, 0.9);
    blue.position.set(2.8, 1.4, -1.8);
    scene.add(blue);
    const camera = new THREE.PerspectiveCamera(spec.camera.fov, 1, 0.05, 40);
    const slot: Slot = { el, spec, scene, camera, actors: [], built: false, near: false, clock: null, onReady, readyFired: false };
    this.slots.push(slot);
    this.observer.observe(el);
    return () => {
      this.observer.unobserve(el);
      this.slots = this.slots.filter((s) => s !== slot);
      slot.scene.clear();
    };
  }

  private halfWidth(slot: Slot, aspect: number) {
    const { fov, distance } = slot.spec.camera;
    return Math.tan(THREE.MathUtils.degToRad(fov / 2)) * distance * aspect;
  }

  private build(slot: Slot) {
    slot.built = true;
    for (const member of slot.spec.members) {
      const rig = createCharacterCreatorAvatar(member.config);
      rig.root.visible = false;
      rig.root.position.set(member.x, 0, member.z ?? 0);
      slot.scene.add(rig.root);
      slot.actors.push({
        member,
        rig,
        ready: false,
        bones: null,
        morphMeshes: [],
        tinted: new WeakSet(),
        scanTimer: 0,
        blinkAt: 1 + Math.random() * 3,
        startX: member.x,
        enterTime: 0,
        arrived: member.enter === 'none' || this.opts.reducedMotion,
        poseWeight: member.enter === 'none' || this.opts.reducedMotion ? 1 : 0,
      });
    }
  }

  /** Re-scan the rig for the CharacterCreator body, garments and morphs. */
  private scan(actor: Actor) {
    const root = actor.rig.root;
    let body = false;
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if (o.name === 'LoftLife_CharacterCreator_Body') body = true;
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.name === 'Body' && (mesh as THREE.SkinnedMesh).isSkinnedMesh) addSmile(mesh as THREE.SkinnedMesh);
      if (mesh.isMesh && mesh.morphTargetDictionary && mesh.morphTargetInfluences) meshes.push(mesh);
      if (mesh.isMesh) {
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) {
          if (actor.tinted.has(material)) continue;
          const name = material.name || '';
          const color = (material as THREE.MeshStandardMaterial).color;
          if (!color) continue;
          let hex: string | null = null;
          if (/^Cloth_(tshirt|shirt|hoodie|jacket|trenchcoat|dress)/i.test(name)) hex = actor.member.outfit.top;
          else if (/^Cloth_(jeans|shorts|skirt)/i.test(name)) hex = actor.member.outfit.bottom;
          else if (/^Cloth_shoes/i.test(name)) hex = actor.member.outfit.shoes;
          if (hex) {
            color.set(hex);
            const gain = Number(material.userData?.tint?.gain);
            if (gain > 0 && gain !== 1) color.multiplyScalar(gain);
          }
          actor.tinted.add(material);
        }
      }
    });
    actor.morphMeshes = meshes;
    if (body && !actor.bones) actor.bones = findBones(root);
    if (body && actor.bones && !actor.ready) {
      actor.ready = true;
      root.visible = true;
    }
  }

  private applyFace(actor: Actor, time: number) {
    // Blink every few seconds; otherwise a soft, happy squint.
    let blink = 0.12;
    const since = time - actor.blinkAt;
    if (since > 0 && since < 0.16) blink = 0.12 + Math.sin((since / 0.16) * Math.PI) * 0.88;
    else if (since >= 0.16) actor.blinkAt = time + 2.4 + Math.random() * 3.2;
    const f = actor.member.femme;
    for (const mesh of actor.morphMeshes) {
      const dict = mesh.morphTargetDictionary!;
      const inf = mesh.morphTargetInfluences!;
      const set = (name: string, value: number) => {
        const index = dict[name];
        if (index !== undefined) inf[index] = value;
      };
      set(MORPHS.femme, Math.max(0, f - 0.5) * 1.2);
      set(MORPHS.masc, Math.max(0, 0.5 - f) * 1.2);
      set(MORPHS.mouthWide, 0.55);
      set(MORPHS.cheeks, 0.4);
      set(MORPHS.lips, 0.18);
      set(SMILE, 1);
      set(MORPHS.blinkL, blink);
      set(MORPHS.blinkR, blink);
    }
  }

  private side(actor: Actor, bones: ArmBones): number {
    // +1 when this arm's shoulder is on the character's local +X side.
    const root = actor.rig.root;
    if (!bones.upper || !actor.bones?.spine) return 1;
    worldPos(bones.upper, _a);
    worldPos(actor.bones.spine, _b);
    root.worldToLocal(_a);
    root.worldToLocal(_b);
    return _a.x >= _b.x ? 1 : -1;
  }

  private dirLocal(actor: Actor, x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).normalize();
    return v.applyQuaternion(actor.rig.root.getWorldQuaternion(new THREE.Quaternion()));
  }

  private curlFingers(arm: ArmBones, amount: number, weight: number) {
    if (!arm.hand) return;
    const index = arm.fingers[0][0];
    const pinky = arm.fingers[3][0];
    const middle = arm.fingers[1][0];
    if (!index || !pinky || !middle) return;
    const hand = worldPos(arm.hand, new THREE.Vector3());
    const lateral = worldPos(pinky, new THREE.Vector3()).sub(worldPos(index, new THREE.Vector3())).normalize();
    const forward = worldPos(middle, new THREE.Vector3()).sub(hand).normalize();
    const normal = new THREE.Vector3().crossVectors(forward, lateral).normalize();
    const thumb = arm.thumb[0] ? worldPos(arm.thumb[0], new THREE.Vector3()).sub(hand) : normal.clone();
    const palmSign = thumb.dot(normal) >= 0 ? 1 : -1;
    const sign = palmSign;
    const angles = [1.25, 1.45, 0.9].map((a) => a * amount * sign);
    for (const finger of arm.fingers) {
      finger.forEach((bone, i) => {
        if (bone) rotateWorld(bone, new THREE.Quaternion().setFromAxisAngle(lateral, angles[i]), weight);
      });
    }
  }

  private palmNormal(arm: ArmBones) {
    const hand = worldPos(arm.hand!, new THREE.Vector3());
    const index = worldPos(arm.fingers[0][0]!, new THREE.Vector3());
    const pinky = worldPos(arm.fingers[3][0]!, new THREE.Vector3());
    const middle = worldPos(arm.fingers[1][0]!, new THREE.Vector3());
    const lateral = pinky.clone().sub(index).normalize();
    const forward = middle.clone().sub(hand).normalize();
    const normal = new THREE.Vector3().crossVectors(forward, lateral).normalize();
    const thumb = arm.thumb[0] ? worldPos(arm.thumb[0], new THREE.Vector3()).sub(hand) : normal.clone();
    if (thumb.dot(normal) < 0) normal.negate();
    return { forward, lateral, palm: normal };
  }

  private applyPose(actor: Actor, pose: CrewPose, time: number, weight: number) {
    const b = actor.bones;
    if (!b || weight <= 0.001 || pose === 'idle') return;
    actor.rig.root.updateMatrixWorld(true);
    const motion = this.opts.reducedMotion ? 0 : 1;
    const right = b.r;
    const left = b.l;
    const sR = this.side(actor, right);
    const sL = this.side(actor, left);
    const d = (x: number, y: number, z: number) => this.dirLocal(actor, x, y, z);

    if (pose === 'wave') {
      // Wave with the arm nearer the middle of the slot so the hand stays in frame.
      const rootX = actor.rig.root.position.x;
      const rx = right.upper ? worldPos(right.upper, new THREE.Vector3()).x : 0;
      const lx = left.upper ? worldPos(left.upper, new THREE.Vector3()).x : 0;
      const useLeft = rootX < -0.05 ? lx > rx : rootX > 0.05 ? lx < rx : false;
      return this.wave(actor, useLeft ? left : right, useLeft ? sL : sR, time, weight, motion);
    }
    if ((pose as string) === 'wave-legacy') {
      const swing = Math.sin(time * 7.5) * 0.42 * motion;
      aim(right.upper, right.lower, d(sR * 0.8, 0.5, 0.18), weight);
      aim(right.lower, right.hand, d(sR * (0.18 + swing), 1, 0.16), weight);
      const fingertip = right.fingers[1][0];
      aim(right.hand, fingertip, d(sR * (0.12 + swing * 1.2), 1, 0.08), weight);
      if (right.hand && right.fingers[0][0] && right.fingers[3][0] && right.fingers[1][0]) {
        const frame = this.palmNormal(right);
        roll(right.hand, frame.forward, frame.palm, d(0, 0, 1), weight);
      }
      if (b.head) rotateWorld(b.head, new THREE.Quaternion().setFromAxisAngle(d(0, 0, 1), -sR * 0.09 * (1 + Math.sin(time * 2) * 0.3 * motion)), weight);
    } else if (pose === 'thumbs') {
      const bob = Math.sin(time * 3) * 0.05 * motion;
      aim(right.upper, right.lower, d(sR * 0.28, -0.5, 0.82), weight);
      aim(right.lower, right.hand, d(-sR * 0.08, 0.95 + bob, 0.62), weight);
      aim(right.hand, right.fingers[1][0], d(-sR * 0.15, 0.35, 1), weight);
      if (right.hand && right.fingers[0][0] && right.fingers[3][0] && right.fingers[1][0]) {
        const frame = this.palmNormal(right);
        roll(right.hand, frame.forward, frame.lateral, d(0, -1, 0), weight);
      }
      this.curlFingers(right, 1, weight);
      aim(right.thumb[0], right.thumb[1], d(0, 1, 0.25), weight);
      aim(right.thumb[1], right.thumb[2], d(0, 1, 0.1), weight);
      if (b.head) rotateWorld(b.head, new THREE.Quaternion().setFromAxisAngle(d(0, 0, 1), sR * 0.08), weight);
    } else if (pose === 'cheer') {
      const pump = Math.sin(time * 5) * 0.18 * motion;
      for (const [arm, s] of [[right, sR], [left, sL]] as const) {
        aim(arm.upper, arm.lower, d(s * 0.42, 0.9 + pump, 0.12), weight);
        aim(arm.lower, arm.hand, d(s * 0.12, 1, 0.1), weight);
        this.curlFingers(arm, 0.9, weight);
      }
      if (b.spine) rotateWorld(b.spine, new THREE.Quaternion().setFromAxisAngle(d(1, 0, 0), -0.06 - pump * 0.2), weight);
    } else if (pose === 'hips') {
      const sway = Math.sin(time * 1.6) * 0.05 * motion;
      for (const [arm, s] of [[right, sR], [left, sL]] as const) {
        aim(arm.upper, arm.lower, d(s * 0.78, -0.55, -0.12), weight);
        aim(arm.lower, arm.hand, d(-s * 0.85, -0.42, 0.3), weight);
        this.curlFingers(arm, 0.35, weight);
      }
      if (b.spine) rotateWorld(b.spine, new THREE.Quaternion().setFromAxisAngle(d(0, 0, 1), sway), weight);
      if (b.head) rotateWorld(b.head, new THREE.Quaternion().setFromAxisAngle(d(0, 0, 1), 0.12), weight);
    }
  }

  private wave(actor: Actor, arm: ArmBones, s: number, time: number, weight: number, motion: number) {
    const d = (x: number, y: number, z: number) => this.dirLocal(actor, x, y, z);
    const swing = Math.sin(time * 7.5) * 0.42 * motion;
    aim(arm.upper, arm.lower, d(s * 0.8, 0.5, 0.18), weight);
    aim(arm.lower, arm.hand, d(s * (0.18 + swing), 1, 0.16), weight);
    aim(arm.hand, arm.fingers[1][0], d(s * (0.12 + swing * 1.2), 1, 0.08), weight);
    if (arm.hand && arm.fingers[0][0] && arm.fingers[3][0] && arm.fingers[1][0]) {
      const frame = this.palmNormal(arm);
      roll(arm.hand, frame.forward, frame.palm, d(0, 0, 1), weight);
    }
    const head = actor.bones?.head;
    if (head) rotateWorld(head, new THREE.Quaternion().setFromAxisAngle(d(0, 0, 1), -s * 0.09 * (1 + Math.sin(time * 2) * 0.3 * motion)), weight);
  }

  private updateActor(slot: Slot, actor: Actor, aspect: number, t: number, dt: number) {
    actor.scanTimer -= dt;
    if (actor.scanTimer <= 0) {
      this.scan(actor);
      // Garments keep arriving for a few seconds after the body.
      actor.scanTimer = actor.ready ? 0.6 : 0.2;
    }
    const m = actor.member;
    const root = actor.rig.root;
    const local = t - m.delay;
    const spread = THREE.MathUtils.clamp(this.halfWidth(slot, aspect) / 1.7, 0.55, 1);
    const targetX = m.x * spread;
    let moving = false;
    if (!actor.arrived) {
      if (!actor.ready || local < 0) {
        // Parked off-screen until the body has loaded and its cue comes up.
        const edge = this.halfWidth(slot, aspect) + 0.9;
        root.position.x = m.enter === 'left' ? -edge : edge;
        root.rotation.y = m.enter === 'left' ? Math.PI / 2 : -Math.PI / 2;
        if (actor.ready && local >= 0 && actor.enterTime === 0) actor.enterTime = t;
        actor.startX = root.position.x;
        actor.rig.updateAnimation('idle', false, t, dt, 0);
      } else {
        if (actor.enterTime === 0) actor.enterTime = t;
        const speed = 1.75;
        const dir = Math.sign(targetX - root.position.x) || 1;
        root.position.x += dir * speed * dt;
        root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        moving = true;
        if ((dir > 0 && root.position.x >= targetX) || (dir < 0 && root.position.x <= targetX)) {
          root.position.x = targetX;
          actor.arrived = true;
          moving = false;
        }
        actor.rig.updateAnimation('walk', true, t, dt, 0, { speed });
      }
    } else {
      root.position.x = targetX;
      const targetYaw = m.yaw ?? 0;
      root.rotation.y = this.opts.reducedMotion ? targetYaw : THREE.MathUtils.damp(root.rotation.y, targetYaw, 7, dt);
      actor.poseWeight = Math.min(1, actor.poseWeight + dt * 2.6);
      actor.rig.updateAnimation('idle', false, t, this.opts.reducedMotion ? 0 : dt, 0);
    }
    if (!actor.ready) return;
    this.applyFace(actor, t);
    if (!moving) {
      const w = actor.poseWeight;
      const eased = w * w * (3 - 2 * w);
      this.applyPose(actor, m.pose, t, eased);
    }
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.last = now;
    const renderer = this.renderer;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    for (const slot of this.slots) {
      if (!slot.built || !slot.near) continue;
      const rect = slot.el.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw || rect.width < 2 || rect.height < 2) continue;
      if (slot.clock === null) slot.clock = now / 1000;
      const t = now / 1000 - slot.clock;
      const aspect = rect.width / rect.height;
      for (const actor of slot.actors) this.updateActor(slot, actor, aspect, t, dt);
      if (!slot.readyFired && slot.actors.length && slot.actors.every((a) => a.ready)) {
        slot.readyFired = true;
        slot.onReady?.();
      }
      const cam = slot.camera;
      const c = slot.spec.camera;
      cam.aspect = aspect;
      cam.fov = c.fov;
      if (FACE_CAM) {
        const first = slot.actors[0]?.rig.root.position;
        cam.position.set(first?.x ?? 0, 1.5, 0.75);
        cam.lookAt(first?.x ?? 0, 1.47, 0);
      } else {
        cam.position.set(0, c.height, c.distance);
        cam.lookAt(0, c.lookY, 0);
      }
      cam.updateProjectionMatrix();
      const x = rect.left;
      const y = vh - rect.bottom;
      const clipTop = Math.max(0, this.opts.clipTop?.() ?? 0);
      const visibleTop = Math.max(rect.top, clipTop);
      const visibleBottom = Math.min(rect.bottom, vh);
      if (visibleBottom - visibleTop < 1) continue;
      renderer.setViewport(x, y, rect.width, rect.height);
      renderer.setScissor(x, vh - visibleBottom, rect.width, visibleBottom - visibleTop);
      renderer.render(slot.scene, cam);
    }
  };

  /** Dev hook: render one slot alone into a WebP data URL (used for poster stills). */
  snapshot(slotId: string, width: number, height: number): string | null {
    const slot = this.slots.find((s) => s.spec.id === slotId);
    if (!slot) return null;
    const target = new THREE.WebGLRenderTarget(width, height, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
    const cam = slot.camera.clone();
    cam.aspect = width / height;
    cam.updateProjectionMatrix();
    const renderer = this.renderer;
    renderer.setRenderTarget(target);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    renderer.clear();
    renderer.render(slot.scene, cam);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    renderer.setRenderTarget(null);
    target.dispose();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(width, height);
    for (let row = 0; row < height; row++) {
      const src = (height - 1 - row) * width * 4;
      image.data.set(pixels.subarray(src, src + width * 4), row * width * 4);
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.86);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.observer.disconnect();
    for (const slot of this.slots) slot.scene.clear();
    this.slots = [];
    this.renderer.dispose();
  }
}
