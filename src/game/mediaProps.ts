import * as THREE from 'three';
import type { CityVenue } from './venues';
import { registerMediaRig, tagMedia, tagScreen } from './mediaRigs';
import { FEATURE_SCREEN_YAW, venueScreenYaw } from '../../shared/furniture-facing.mjs';

const bezelMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.45, metalness: 0.4 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0xc6a15b, roughness: 0.35, metalness: 0.55 });
const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x6b4630, roughness: 0.62, metalness: 0.05 });
const grilleMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.85, metalness: 0.1 });
const screenMat = () =>
  new THREE.MeshBasicMaterial({ color: 0x10141c, toneMapped: false });

function add(group: THREE.Object3D, mesh: THREE.Mesh, x = 0, y = 0, z = 0, rotY = 0) {
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** A screen the YouTube iframe can sit on. Origin is on the floor. */
export function createTelevisionProp(width: number, height: number, wall: boolean) {
  const group = new THREE.Group();
  const screenY = wall ? 1.65 : height * 0.5 + 0.72;
  if (!wall) {
    add(group, new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.08, 0.36), trimMat), 0, 0.04, 0);
    add(group, new THREE.Mesh(new THREE.BoxGeometry(0.08, screenY - height * 0.5, 0.08), bezelMat), 0, (screenY - height * 0.5) / 2, 0);
  }
  add(group, new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.08), bezelMat), 0, screenY, 0);
  const screen = add(
    group,
    new THREE.Mesh(new THREE.PlaneGeometry(width, height), screenMat()),
    0,
    screenY,
    0.045
  );
  screen.castShadow = false;
  tagScreen(screen, width, height);
  add(group, new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.02), trimMat), width * 0.28, screenY - height * 0.5 - 0.02, 0.06);
  return group;
}

export function createSpeakerProp(stack: boolean) {
  const group = new THREE.Group();
  const cabinets = stack ? 2 : 1;
  const height = stack ? 0.72 : 0.62;
  const width = stack ? 0.58 : 0.42;
  for (let i = 0; i < cabinets; i += 1) {
    const y = 0.04 + height / 2 + i * (height + 0.04);
    add(group, new THREE.Mesh(new THREE.BoxGeometry(width, height, stack ? 0.48 : 0.36), cabinetMat), 0, y, 0);
    add(group, new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, height - 0.08, 0.04), grilleMat), 0, y, stack ? 0.24 : 0.18);
    const woofer = add(
      group,
      new THREE.Mesh(new THREE.CylinderGeometry(stack ? 0.16 : 0.1, stack ? 0.16 : 0.1, 0.04, 20), bezelMat),
      0,
      y - height * 0.16,
      stack ? 0.27 : 0.21
    );
    woofer.rotation.x = Math.PI / 2;
    const tweet = add(
      group,
      new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), trimMat),
      0,
      y + height * 0.24,
      stack ? 0.27 : 0.21
    );
    tweet.rotation.x = Math.PI / 2;
  }
  return group;
}

export function createDjProp() {
  const group = new THREE.Group();
  add(group, new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.78, 0.62), cabinetMat), 0, 0.39, 0);
  add(group, new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.7), bezelMat), 0, 0.8, 0);
  for (const x of [-0.46, 0.46]) {
    const platter = add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 28), trimMat), x, 0.86, 0);
    platter.castShadow = true;
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), bezelMat), x, 0.89, 0);
  }
  add(group, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.42), grilleMat), 0, 0.88, 0.02);
  add(group, new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.05), trimMat), 0, 0.93, 0.12);
  return group;
}

function anchor(venue: CityVenue, inset: number, along: number) {
  const midU = (venue.iu0 + venue.iu1) / 2;
  const midZ = (venue.iz0 + venue.iz1) / 2;
  const spanU = Math.max(1.2, (venue.iu1 - venue.iu0) / 2 - 1.6);
  const spanZ = Math.max(1.2, (venue.iz1 - venue.iz0) / 2 - 1.6);
  switch (venue.doorSide) {
    case 'south':
      return { u: midU + along * spanU, z: venue.iz0 + inset, yaw: venueScreenYaw('south') };
    case 'west':
      return { u: venue.iu1 - inset, z: midZ + along * spanZ, yaw: venueScreenYaw('west') };
    case 'east':
      return { u: venue.iu0 + inset, z: midZ + along * spanZ, yaw: venueScreenYaw('east') };
    case 'north':
    default:
      return { u: midU + along * spanU, z: venue.iz1 - inset, yaw: venueScreenYaw('north') };
  }
}

const DJ_VENUES = new Set(['nightclub', 'event_hall']);
const SPEAKER_VENUES = new Set(['nightclub', 'bar', 'event_hall', 'toke_lounge', 'cafe', 'restaurant']);

function place(parent: THREE.Object3D, prop: THREE.Group, spot: { u: number; z: number; yaw: number }, meta: Parameters<typeof tagMedia>[3] & { kind: 'tv' | 'speaker' | 'dj'; radius: number }) {
  prop.position.set(spot.u, 0, spot.z);
  prop.rotation.y = spot.yaw;
  tagMedia(prop, meta.kind, meta.radius, meta);
  parent.add(prop);
  registerMediaRig(prop);
}

/** Screens, speakers and decks inside a city venue. Coordinates are pre-shear. */
export function attachVenueMedia(venueGroup: THREE.Group, venue: CityVenue) {
  const spaceId = `venue:${venue.id}`;
  const wide = Math.min(5.4, Math.max(2.2, (venue.iu1 - venue.iu0) * 0.42));
  const tv = createTelevisionProp(venue.id === 'cinema' || venue.id === 'event_hall' ? wide : 1.7, venue.id === 'cinema' ? 2.6 : 0.96, true);
  place(venueGroup, tv, anchor(venue, 1.05, 0), {
    kind: 'tv',
    radius: venue.id === 'cinema' ? 3 : 2.2,
    deviceId: `tv:${spaceId}:screen`,
    spaceId,
    label: `${venue.name} screen`,
  });

  if (DJ_VENUES.has(venue.id)) {
    const deck = createDjProp();
    place(venueGroup, deck, anchor(venue, 2.35, 0), {
      kind: 'dj',
      radius: 2.3,
      deviceId: `audio:${spaceId}`,
      spaceId,
      label: `${venue.name} DJ`,
    });
  }
  if (SPEAKER_VENUES.has(venue.id)) {
    for (const side of [-1, 1]) {
      const speaker = createSpeakerProp(venue.id === 'nightclub' || venue.id === 'event_hall');
      place(venueGroup, speaker, anchor(venue, 2.15, side * 0.55), {
        kind: 'speaker',
        radius: 1.8,
        deviceId: `audio:${spaceId}`,
        spaceId,
        label: `${venue.name} speakers`,
      });
    }
  }
}

export function createLobbyTelevision() {
  const group = createTelevisionProp(2.3, 1.3, true);
  group.position.set(-10.2, 0, -6.2);
  // +Z glass faces east, into the lobby, not back into the reception desk.
  group.rotation.y = FEATURE_SCREEN_YAW;
  tagMedia(group, 'tv', 2.3, {
    deviceId: 'tv:lobby:feature',
    spaceId: 'lobby',
    label: 'Lobby television',
  });
  registerMediaRig(group);
  return group;
}

export function createAirportLoungeTelevision() {
  const group = createTelevisionProp(1.9, 1.08, false);
  group.position.set(-11.2, 0, 14.6);
  // +Z glass faces the departure-lounge seats to the east.
  group.rotation.y = FEATURE_SCREEN_YAW;
  tagMedia(group, 'tv', 2.4, {
    deviceId: 'tv:airport:lounge',
    spaceId: 'airport',
    label: 'Lounge television',
  });
  registerMediaRig(group);
  return group;
}
