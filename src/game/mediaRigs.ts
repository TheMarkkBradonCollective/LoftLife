import * as THREE from 'three';
import { deviceIdForPlacement, mediaKindForCatalog } from '../../shared/media.mjs';

export interface MediaRigMeta {
  kind: 'tv' | 'speaker' | 'dj';
  prompt: string;
  radius: number;
  /** Set for built-in screens. Placeable furniture fills this in from the room. */
  deviceId?: string;
  spaceId?: string;
  label?: string;
}

export interface MediaTarget {
  deviceId: string;
  spaceId: string;
  kind: 'tv' | 'speaker' | 'dj';
  prompt: string;
  label: string;
}

export interface MediaRigSnapshot {
  group: THREE.Object3D;
  screen: THREE.Object3D | null;
  screenWidth: number;
  screenHeight: number;
  deviceId: string;
  spaceId: string;
  kind: 'tv' | 'speaker' | 'dj';
  x: number;
  z: number;
}

const rigs = new Set<THREE.Object3D>();
const _pos = new THREE.Vector3();

export function tagMedia(
  group: THREE.Object3D,
  kind: MediaRigMeta['kind'],
  radius = 1.8,
  extra: Partial<MediaRigMeta> = {}
) {
  const prompt = kind === 'tv' ? 'Watch TV' : kind === 'dj' ? 'DJ' : 'Play music';
  group.userData.loftMedia = {
    kind,
    prompt,
    radius,
    ...extra,
  } satisfies MediaRigMeta;
}

export function tagScreen(mesh: THREE.Object3D, width: number, height: number) {
  mesh.name = 'loft-screen';
  mesh.userData.loftScreen = { width, height };
}

export function registerMediaRig(group: THREE.Object3D) {
  if (group.userData.loftMedia) rigs.add(group);
}

export function unregisterMediaRig(group: THREE.Object3D) {
  rigs.delete(group);
}

export function clearMediaRigs() {
  rigs.clear();
}

function displayed(object: THREE.Object3D) {
  let node: THREE.Object3D | null = object;
  let sawScene = false;
  while (node) {
    if (!node.visible) return false;
    if (node.type === 'Scene') sawScene = true;
    node = node.parent;
  }
  return sawScene;
}

function findScreen(group: THREE.Object3D): THREE.Object3D | null {
  const matches: THREE.Object3D[] = [];
  group.traverse((child) => {
    if (child.userData?.loftScreen) matches.push(child);
  });
  return matches.at(-1) ?? null;
}

function roomSpace(spaceId: string) {
  return spaceId.startsWith('suite:') || spaceId.startsWith('world:');
}

function catalogDevice(group: THREE.Object3D, spaceId: string) {
  const catalogId = group.userData.catalogId as string | undefined;
  const uid = group.userData.uid as string | undefined;
  if (!catalogId || !uid || !mediaKindForCatalog(catalogId)) return null;
  return deviceIdForPlacement(spaceId, catalogId, uid);
}

function resolveDevice(group: THREE.Object3D, spaceId: string): MediaTarget | null {
  const meta = group.userData.loftMedia as MediaRigMeta | undefined;
  if (!meta) return null;
  const rigSpace = meta.spaceId || (roomSpace(spaceId) ? spaceId : null);
  if (!rigSpace || rigSpace !== spaceId) return null;
  const deviceId = meta.deviceId || catalogDevice(group, spaceId);
  if (!deviceId) return null;
  return {
    deviceId,
    spaceId,
    kind: meta.kind,
    prompt: meta.prompt,
    label: meta.label || meta.prompt,
  };
}

export function findMediaPrompt(x: number, z: number, spaceId: string): MediaTarget | null {
  let best: { dist: number; target: MediaTarget } | null = null;
  for (const group of rigs) {
    if (!displayed(group)) continue;
    const target = resolveDevice(group, spaceId);
    if (!target) continue;
    group.updateWorldMatrix(true, false);
    group.getWorldPosition(_pos);
    const radius = (group.userData.loftMedia as MediaRigMeta).radius ?? 1.8;
    const dist = Math.hypot(x - _pos.x, z - _pos.z);
    if (dist > radius) continue;
    if (best && dist >= best.dist) continue;
    best = { dist, target };
  }
  return best?.target ?? null;
}

export function listMediaRigs(spaceId: string): MediaRigSnapshot[] {
  const list: MediaRigSnapshot[] = [];
  for (const group of rigs) {
    if (!displayed(group)) continue;
    const target = resolveDevice(group, spaceId);
    if (!target) continue;
    group.updateWorldMatrix(true, false);
    group.getWorldPosition(_pos);
    const screen = findScreen(group);
    const size = screen?.userData.loftScreen as { width: number; height: number } | undefined;
    list.push({
      group,
      screen,
      screenWidth: size?.width ?? 1.4,
      screenHeight: size?.height ?? 0.8,
      deviceId: target.deviceId,
      spaceId,
      kind: target.kind,
      x: _pos.x,
      z: _pos.z,
    });
  }
  return list;
}
