import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCharacterCreatorAvatar as createAvatarRig } from '../game/characterCreatorAvatar';
import { createAvatarRig as createLightweightAvatarRig, type AvatarRig } from '../game/avatar';
import { sfx } from '../game/audio';
import {
  applyGraphicsRuntimeLimits,
  resolveGraphicsProfile,
  type GraphicsProfile,
} from '../../shared/graphics-profile.mjs';
import { playerVitals } from '../game/vitals';
import {
  DEFAULT_AVATAR,
  getCatalogItem,
  GRID_SIZE,
  HOTEL_RESIDENTS,
} from '../game/catalog';
import { buildFurnitureGroup, updateFurnitureAnimations } from '../game/furniture';
import { deviceIdForPlacement, mediaKindForCatalog, mediaPromptForKind } from '../../shared/media.mjs';
import { findMediaPrompt, registerMediaRig, unregisterMediaRig, type MediaTarget } from '../game/mediaRigs';
import { MediaStage, type MediaDeviceView } from '../game/mediaStage';
import {
  findPath,
  getEffectiveSize,
  getItemWorldTransform,
  getSeatWorldInfos,
  isValidPlacement,
  isWorldPosWalkable,
  orientAgainstWall,
  snapGrid,
} from '../game/gridMath';
import { PRECISION_STEP, snapPosition } from '../../shared/creator/library.mjs';
import { itemsOnLevel, levelElevation } from '../../shared/building.mjs';
import { buildFloorShell, shellSurfaceFor, type FloorShell } from '../game/floorShells';
import {
  CITY_LAYOUT,
  getCityLocationLabel,
  uzToWorldX,
  worldToU,
} from '../game/cityLayout';
import { CITY_VENUES } from '../game/venues';
import { AIRPORT_BOUNDS } from '../../shared/airport-layout.mjs';
import {
  buildMeridianAmenity,
  buildMeridianGallery,
  buildMeridianLobby,
  buildMeridianRooftop,
} from '../game/resort/resortBuilding';
import { applySceneLighting } from '../game/sceneLighting';
import { createInteriorLighting, seedEmissiveFixtures } from '../game/interiorLighting';
import { createWindowPortals } from '../game/windowPortal';
import { createMirrorBudget } from '../game/mirrors';
import { lightZoneId } from '../../shared/light-fixtures.mjs';
import { isSameScene } from '../../shared/presence.mjs';
import { findCityVenueAt } from '../game/venueInterior';
import type { VenueId } from '../game/venues';
import { buildAirportTerminal } from '../game/airportBuilder';
import { buildClothingStore } from '../game/clothingStoreBuilder';

import { stairPointsAt } from '../../shared/stairs.mjs';
import { buildHotelBoutique } from '../game/boutiqueBuilder';
import type { AmenityInterior } from '../game/amenityInterior';
import { buildRoomArchitecture, SUITE_DOOR_Z } from '../game/roomBuilder';

/**
 * One selectable object, resolved from the shared interaction registry.
 *
 * Every door, seat, lift, counter, mirror and future object becomes one of
 * these. `beginInteraction` is the only function that moves the body towards an
 * object and runs it, so no location branch can invent its own controls.
 */
type InteractionKind = 'door' | 'seat' | 'bed' | 'elevator' | 'portal' | 'npc' | 'anchor' | 'media' | 'transit';
interface InteractionTarget {
  id: string;
  kind: InteractionKind;
  label: string;
  /** Object centre (door leaf, seat, counter). */
  x: number;
  z: number;
  /** Preferred standing point; resolved against live collision on use. */
  approach?: { x: number; z: number } | null;
  range?: number;
  /** Pose held while using the object. Beds and loungers lie down. */
  animation?: 'sit' | 'lie';
  /** Per-object re-use guard, on top of the shared debounce. */
  cooldownMs?: number;
  seat?: {
    seatPos: { x: number; y: number; z: number };
    approachPos: { x: number; z: number };
    facingYaw: number;
  };
  run: () => void;
}

/** Meridian arrival hall footprint (see shared/resort-architecture.mjs). */
const HALF_LOBBY_X = 6;
const HALF_LOBBY_Z = 18;

/**
 * Walkable casino-resort interiors that open off the lobby's east wall. All of
 * them satisfy AmenityInterior, so one branch drives visibility, collision,
 * interactions, cutaway, camera framing and the exit threshold.
 */
const AMENITY_IDS = [
  'casino',
  'marketplace',
  'food_court',
  'restrooms',
  'offices',
  'resort-wing',
  'entertainment-wing',
] as const;
type AmenityId = (typeof AMENITY_IDS)[number];
const AMENITY_FRAME: Record<AmenityId, { half: number; hx: number; hz: number }> = {
  casino: { half: 44, hx: 36, hz: 28 },
  marketplace: { half: 78, hx: 106, hz: 72 },
  food_court: { half: 30, hx: 28, hz: 32 },
  restrooms: { half: 6, hx: 3, hz: 3 },
  offices: { half: 18, hx: 24, hz: 15 },
  'resort-wing': { half: 18, hx: 15, hz: 14 },
  'entertainment-wing': { half: 30, hx: 28, hz: 32 },
};
function amenityIdFor(location: WorldLocation): AmenityId | null {
  return (AMENITY_IDS as readonly string[]).includes(location)
    ? (location as AmenityId)
    : null;
}

/**
 * The lobby's east-wall thresholds. Walking through any of them enters the
 * interior that leaf leads to, using the same transition table as tapping it.
 */
function lobbyAmenityPortal(x: number, z: number): WorldLocation | null {
  for (const [id, door] of Object.entries(LOBBY_DOOR_GEOMETRY)) {
    const target = doorTransitionTarget(id, 'lobby');
    if (!target) continue;
    if (Math.hypot(x - door.x, z - door.z) < 1.15) return target.location as WorldLocation;
  }
  return null;
}
import { SUITE_BATHROOM } from '../game/bathroomLayout';
import { spiralClear } from '../game/safeSpawn';
import {
  buildMainWorld,
  getCityGroundY,
  isMainWorldPosWalkable,
  resolveCityCameraScale,
} from '../game/worldBuilder';
import { CITY_CAPTURE_SHOTS, parseCaptureShotId } from '../game/cityCaptureSpawns';
import { createCityPostFX, type CityPostFX } from '../game/cityPostProcessing';
import { applyCityEnvironment, type CityEnvironment } from '../game/cityEnvironment';
import { onCityAssetsIdle } from '../game/cityPbr';
import { CITY_ENVIRONMENT } from '../game/cityArtDirection';
import {
  createIntercityStation,
  createRailCarMesh,
  createRailStationMarker,
  createTaxiMesh,
  createTransitBusMesh,
  createTransitStopMarker,
} from '../game/transitBuilder';
import { touchInput } from '../game/touchInput';
import { createShellGeometryManager, type ShellGeometryManager } from '../game/resort/shellGeometry';
import type { DesignStudioBridge } from '../game/resort/types';
import type { ShellDesignInput } from '../game/resort/resortBuilding';
import { shellById, geometryIdForShell } from '../../shared/meridian-shells.mjs';
import { shellVolume } from '../../shared/meridian-coordinates.mjs';
import {
  clampPlacementToVolume,
  furnitureById,
} from '../../shared/meridian-furniture-catalogue.mjs';
import { api } from '../net/api';
import { dampValue } from '../../shared/camera-zoom.mjs';
import {
  closeDistanceFor,
  cutawayAroundSubject,
  followCamera,
  interiorFov,
  interiorFraming,
  playViewDistance,
  suiteCameraFrame,
} from '../../shared/camera-modes.mjs';
import {
  bathroomDoorId,
  doorStateOrDefault,
  nearestDoor,
  suiteDoorId,
} from '../../shared/doors.mjs';
import { doorTransitionTarget, transitionAllowed } from '../../shared/door-interaction.mjs';
import {
  ARRIVAL_RADIUS,
  INTERACTION_DEBOUNCE_MS,
  createInteractionRegistry,
  furnitureItemUid,
  furnitureSeatId,
  interactionAllowed,
  interactionRange,
  interactionReasonText,
  occupiedSeatKeys,
  planSeatInteraction,
  resolveApproach,
  seatKey,
  targetOccluded,
} from '../../shared/interactions.mjs';
import { assetInteractionFor } from '../../shared/interaction-config.mjs';
import { createInteriorOcclusion } from '../game/interiorOcclusion';
import {
  interiorCameraFor,
  resolveInteriorZone,
  zoneForLocation,
} from '../../shared/interior-zones.mjs';
import { applyBathroomCutaway } from '../game/bathroomMeshes';
import type { DoorRig } from '../game/doorRig';

/**
 * The ISO orbit aimed at a point inside any interior.
 *
 * `aspect` is the live viewport ratio: portrait phones get a longer spring arm,
 * a slightly higher eye and a wider vertical FOV so the same room stays framed.
 * Landscape, tablet and desktop keep the suite framing.
 */
function frameInteriorCamera(
  controls: {
    minAzimuthAngle: number;
    maxAzimuthAngle: number;
    minPolarAngle: number;
    maxPolarAngle: number;
    maxDistance: number;
    minDistance: number;
  },
  anim: { pos: THREE.Vector3; target: THREE.Vector3; active: boolean },
  focusX: number,
  focusZ: number,
  half: number,
  isometric: boolean,
  aspect = 16 / 9
) {
  const frame = interiorFraming(half, aspect);
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;
  controls.minPolarAngle = frame.minPolarAngle;
  controls.maxPolarAngle = Math.PI / 2 - 0.1;
  controls.maxDistance = frame.maxDistance;
  controls.minDistance = frame.minDistance;
  if (isometric) {
    anim.pos.set(focusX + frame.offsetX, frame.offsetY, focusZ + frame.offsetZ);
    anim.target.set(focusX, frame.targetY, focusZ);
    anim.active = true;
  }
}
import { WALL_ROT_STEPS, wallAxis } from '../../shared/room-walls.mjs';
import { findInteriorPath } from '../../shared/interior-pathfinding.mjs';
import {
  LOBBY_DOOR_GEOMETRY,
  suiteDoorRoomStandPoint,
} from '../../shared/hotel-door-geometry.mjs';
import { bindingHeld, bindingMatchesEvent } from '../../shared/keybindings.mjs';
import { getBinding } from '../game/keybindings';
import type {
  ActiveResident,
  AvatarConfig,
  EmoteType,
  GameMode,
  LightingMood,
  PlacedItem,
  RoomSurfaceConfig,
  ViewMode,
  WorldLocation,
} from '../game/types';
import type { RemotePlayer, TransitLine, TransitVehicle } from '../net/realtime';
import type { TransitHub } from '../net/api';

/** Stored rotation step for a wall item, matching its wall facing. */
function wallRotationFor(wall: PlacedItem['wall']): 0 | 1 | 2 | 3 {
  const step = WALL_ROT_STEPS[wall ?? 'north'];
  return (step ?? 0) as 0 | 1 | 2 | 3;
}

/** One live avatar for another connected player. */
interface RemoteRigEntry {
  rig: AvatarRig;
  signature: string;
  target: { x: number; y: number; z: number; yaw: number };
  emote: EmoteType;
  moving: boolean;
  phase: number;
  location: string;
  zone: string;
  floor: number;
  room: string | null;
  /** Hidden by default; only the deliberately selected player shows a name. */
  nameTag: THREE.Sprite;
}

interface NestedZone {
  id: string;
  parent?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ceiling?: number;
}

/** Fade a whole object, including lights, without touching a nested zone group. */
function setTreeOpacity(root: THREE.Object3D, opacity: number) {
  const shown = opacity > 0.04;
  root.traverse((object) => {
    const light = object as THREE.Light;
    if (light.isLight) {
      object.visible = opacity > 0.45;
      return;
    }
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (!material) continue;
      const tagged = material as THREE.Material & { userData: { baseOpacity?: number } };
      if (tagged.userData.baseOpacity === undefined) tagged.userData.baseOpacity = material.opacity;
      material.transparent = opacity < 0.98 || tagged.userData.baseOpacity < 1;
      material.opacity = tagged.userData.baseOpacity * opacity;
      material.depthWrite = opacity > 0.85;
    }
    mesh.visible = shown || mesh.userData.cutSide === 'ceiling';
  });
}

function zonesUnder(root: THREE.Object3D): NestedZone[] {
  const zones: NestedZone[] = [];
  root.traverse((object) => {
    const zone = object.userData.zone as NestedZone | undefined;
    if (zone && typeof zone.id === 'string') zones.push(zone);
  });
  return zones;
}

const EMOTE_SET = new Set<string>(['idle', 'walk', 'sit', 'lie', 'wave', 'dance', 'cheer', 'jump']);

/** Floating name label above a remote player. */
function createNameTag(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = text.slice(0, 18);
    const width = Math.min(248, ctx.measureText(label).width + 30);
    ctx.fillStyle = 'rgba(17, 24, 39, 0.82)';
    ctx.beginPath();
    ctx.roundRect((256 - width) / 2, 10, width, 44, 14);
    ctx.fill();
    ctx.fillStyle = '#f8f9ff';
    ctx.fillText(label, 128, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  sprite.scale.set(1.5, 0.375, 1);
  sprite.position.y = 2.05;
  // Nameplates are hidden by default: clicking a character reveals identity
  // through the player card, not permanent floating labels.
  sprite.visible = false;
  return sprite;
}

interface RoomViewportProps {
  location: WorldLocation;
  guestMode: boolean;
  hallwayFloor: number;
  /** The networked Meridian location the local player is in. */
  shellId?: string | null;
  /** Live room-design studio: frames one shell and applies its draft. */
  designStudio?: DesignStudioBridge | null;
  playerSuiteNumber: string;
  playerSuiteFloor: number;
  unlockedRooms: string[];
  mainDoorUnlocked: boolean;
  roomDoorUnlocked: boolean;
  activeResident: ActiveResident | null;
  viewMode: ViewMode;
  mode: GameMode;
  items: PlacedItem[];
  surfaces: RoomSurfaceConfig;
  /** Storey being edited or walked (0 = ground). */
  buildLevel?: number;
  /** Per-storey finishes; index 0 mirrors `surfaces`. */
  levelFloors?: { floor: RoomSurfaceConfig['floor']; wall: RoomSurfaceConfig['wall'] }[];
  onLevelChange?: (level: number) => void;
  mood: LightingMood;
  avatarConfig: AvatarConfig;
  activeEmote: EmoteType;
  emoteTriggerId: number;
  selectedUid: string | null;
  /** Full creator selection (primary first). Falls back to `selectedUid`. */
  selectedUids?: string[];
  placingCatalogId: string | null;
  placingRotation: 0 | 1 | 2 | 3;
  placingColor: string;
  /** Creator customization of the piece being placed. */
  placingFinish?: string | null;
  placingScale?: number;
  placingYaw?: number;
  /** Placement assistance (grid, 90° rotation, surface alignment). */
  snap?: { grid: boolean; rotation: boolean; surfaces: boolean };
  /** Live ghost confirm action, so the HUD can commit without another click. */
  placementApiRef?: React.MutableRefObject<{ confirm?: () => void } | null>;
  movingUid: string | null;
  /** Z: close vs wide camera distance only. */
  closeZoom?: boolean;
  /** F (Isometric Mode): orbit target tracks the avatar. */
  followCharacter?: boolean;
  modalOpen?: boolean;
  isTouch?: boolean;
  /** Platform graphics preference; applied when the renderer is created. */
  graphicsQuality?: 'low' | 'medium' | 'high';
  /**
   * Fully resolved graphics profile (tier, pixel ratio, shadows, effects,
   * distance, frame cap). Built by App from the account settings and the
   * device capability; software GL is still degraded here at creation.
   */
  graphicsProfile?: GraphicsProfile;
  /** Mobile/tablet: cap pixel ratio and shadows for the smaller GPU budget. */
  lowPowerGraphics?: boolean;
  /** Dev capture: `shot` query value for scripted camera spawn. */
  devCaptureSpawn?: string | null;
  /** Dev capture: `quality` query, so screenshots can force a tier. */
  devGraphicsQuality?: string | null;
  /** Server-chosen landing point of a door transition (id bumps per entry). */
  shellSpawn?: { x: number; z: number; yaw?: number; id?: number } | null;
  /** Enter a shell through its own door: a real network-location transition. */
  onEnterShell?: (shellId: string, doorId?: string | null) => void;
  remotePlayers?: RemotePlayer[];
  /** Character click opens the player card; the selected player's tag shows. */
  selectedRemoteConnId?: string | null;
  onSelectRemotePlayer?: (connId: string) => void;
  playerPoseRef?: React.MutableRefObject<{
    x: number;
    y?: number;
    z: number;
    yaw: number;
    known?: boolean;
    zone?: string;
    /** Hotel suite the body is inside; keeps seat occupancy per-suite. */
    room?: string | null;
  }>;
  transitLines?: TransitLine[];
  transitVehicles?: TransitVehicle[];
  transitHubs?: TransitHub[];
  ridingVehicle?: { x: number; y?: number; z: number; heading: number } | null;
  ridingLabel?: string | null;
  onBoardTransit?: (lineId: string, stopId: string) => void;
  onHailTaxi?: (vehicleId: string) => void;
  onOpenRailStation?: () => void;
  onExitTransit?: () => void;
  onChangeLocation: (next: WorldLocation) => void;
  /** Take the stair flight at the current landing. */
  onUseStairs?: (direction: 'up' | 'down') => void;
  /** Server-resolved main-world access; false while TheCity is under development. */
  cityAccessAllowed?: boolean;
  cityUnderDevelopmentMessage?: string;
  onSelectItem: (uid: string | null) => void;
  /** Multi-select-aware selection. `additive` is shift/ctrl/meta. */
  onSelectUid?: (uid: string | null, additive: boolean) => void;
  onPlaceItem: (candidate: Omit<PlacedItem, 'uid'>) => void;
  onFinishMove: (
    uid: string,
    gx: number,
    gz: number,
    rot: 0 | 1 | 2 | 3,
    wall?: PlacedItem['wall'],
    yaw?: number
  ) => void;
  onToggleInteractive: (uid: string) => void;
  onSetMediaUrl: (uid: string, url: string) => void;
  onEmoteChange: (emote: EmoteType) => void;
  onWalkHint?: (text: string | null) => void;
  onNpcChat?: (speaker: string, message: string) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onProximityPrompt?: (label: string | null) => void;
  onCityStreetChange?: (label: string) => void;
  onOpenDoorTerminal: () => void;
  onOpenAirportDeparture: () => void;
  onOpenClothingStore: () => void;
  /** Market Hall furniture counter. */
  onOpenFurnitureShop?: () => void;
  /** TG-Bank ATM; the id tells the bank which machine validated a cash move. */
  onOpenBank?: (atmId?: string) => void;
  /** One-shot request to walk to a public destination's entrance. */
  travelRequest?: { x: number; z: number; label: string; yaw?: number; at: number } | null;
  onEnterGuestRoom: () => void;
  onOpenCloset: () => void;
  onOpenBathroomMirror: () => void;
  onOpenSalon: () => void;
  onOpenElevator: () => void;
  /** Reception check-out: opens the confirm-then-leave dialog in App. */
  onCheckOut?: () => void;
  onUnlockRoomDoor: () => void;
  onUnlockHallwayDoor: (roomNumber: string) => void;
  onEnterSuiteFromHallway: (roomNumber: string) => void;
  /** Authoritative door records keyed by the universal door id. */
  doorStates?: Record<string, DoorView>;
  /** Send one door action; the gateway decides whether it is allowed. */
  onDoorAction?: (doorId: string, action: string) => void;
  /** Open the contextual door menu (available actions come from the state). */
  onOpenDoorPanel?: (doorId: string, screenPosition?: { x: number; y: number }) => void;
  /** Ring a real player's suite doorbell; the gateway checks the owner is home. */
  onRingDoorbell: (roomNumber: string) => void;
  /** Set while the player is inside a loft rather than their hotel suite. */
  mediaWorldId?: string | null;
  mediaDevices?: Record<string, MediaDeviceView>;
  personalVolume?: number;
  personalMuted?: boolean;
  playbackUnmuted?: boolean;
  onOpenMedia?: (target: MediaTarget) => void;
  onMediaSync?: (spaceId: string) => void;
  onPlaybackUnmute?: () => void;
}

/** A door record as rendered here; the authoritative shape lives in shared/doors.mjs. */
export interface DoorView {
  id: string;
  label?: string;
  kind?: string;
  ownerId?: string | null;
  ownerName?: string | null;
  lockable?: boolean;
  range?: number;
  locked: boolean;
  open: boolean;
  revision?: number;
}

const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const RESIDENT_NPC_POS = { x: 1.2, z: -1.6 };

function shortestAngleDiff(a: number, b: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function buildPlazaPath(
  sx: number,
  sz: number,
  gx: number,
  gz: number
): { x: number; z: number }[] {
  const { bounds, loftCenter } = CITY_LAYOUT;
  const tz = Math.max(bounds.zMin + 0.5, Math.min(bounds.zMax - 0.5, gz));
  const rawU = worldToU(gx, tz);
  const clampedU = Math.max(bounds.uMin + 0.5, Math.min(bounds.uMax - 0.5, rawU));
  const tx = uzToWorldX(clampedU, tz);

  // Dodge central fountain around loftCenter + (0.6, 1.6)
  const fX = loftCenter.x + 0.6;
  const fZ = loftCenter.z + 1.6;
  const rsx = sx - fX;
  const rsz = sz - fZ;
  const rtx = tx - fX;
  const rtz = tz - fZ;
  const dx = rtx - rsx;
  const dz = rtz - rsz;
  const lenSq = dx * dx + dz * dz;
  if (lenSq > 0.01) {
    const t = Math.max(0, Math.min(1, -(rsx * dx + rsz * dz) / lenSq));
    const closestX = rsx + t * dx;
    const closestZ = rsz + t * dz;
    const dist = Math.hypot(closestX, closestZ);
    if (dist < 2.45) {
      const cross = rsx * rtz - rsz * rtx;
      const side = cross >= 0 ? 1 : -1;
      const len = Math.sqrt(lenSq);
      const perpX = (-dz / len) * side;
      const perpZ = (dx / len) * side;
      return [
        { x: fX + perpX * 2.9, z: fZ + perpZ * 2.9 },
        { x: tx, z: tz },
      ];
    }
  }
  return [{ x: tx, z: tz }];
}

function syncOutdoorExposure(
  h: { cityEnv: CityEnvironment; renderer: THREE.WebGLRenderer },
  location: WorldLocation,
  venueInterior: boolean
) {
  // The rooftop is a real open-air plate, so it needs the outdoor exposure and
  // sky environment instead of the interior lighting rig.
  const outdoor = (location === 'world' || location === 'rooftop') && !venueInterior;
  h.cityEnv.setOutdoor(outdoor);
  // The Meridian's public floors are wide pale limestone plates under the
  // full interior rig; a lower exposure keeps their warm stone readable.
  const meridianPlate =
    location === 'lobby' || location === 'marketplace' || location === 'casino' || location === 'hallway';
  h.renderer.toneMappingExposure = outdoor
    ? location === 'rooftop'
      ? CITY_ENVIRONMENT.outdoorExposure * 0.82
      : CITY_ENVIRONMENT.outdoorExposure
    : meridianPlate
      ? CITY_ENVIRONMENT.indoorExposure * 0.78
      : CITY_ENVIRONMENT.indoorExposure;
}

/**
 * Capture-only camera positions for the 25 Floor 2 shells. Each view stands
 * inside the room on its entrance side and looks at the furniture the room
 * actually holds, so a still shows the room as a player sees it. Positions are
 * plan coordinates (metres); they never change movement or network state.
 */
const L2_CAPTURE_VIEWS: Record<string, { x: number; z: number; h: number; tx: number; tz: number; th?: number }> = {
  'casino-entry': { x: 2, z: 18, h: 6.5, tx: 0, tz: -10, th: 1.6 },
  'arcade-hall': { x: -22.4, z: -24, h: 6.2, tx: -32, tz: -24, th: 1.0 },
  'music-venue': { x: 23.6, z: -24, h: 3.6, tx: 33, tz: -24, th: 1.6 },
  'ent-event-space': { x: -29, z: 14, h: 2.8, tx: -29, tz: 32 },
  'ent-bar': { x: 29, z: 32, h: 2.6, tx: 29, tz: 15 },
  'theatre-foyer': { x: 18, z: -45.5, h: 4, tx: -30, tz: -45.5 },
  'theatre-restrooms': { x: 23.5, z: -43.4, h: 2.6, tx: 33, tz: -46.5 },
  'theatre': { x: -7, z: -43.5, h: 7.0, tx: -7, tz: -58 },
  'theatre-backstage': { x: 29, z: -44, h: 2.4, tx: 29, tz: -58 },
  'club-entry': { x: 0, z: 38.5, h: 4, tx: -30, tz: 38.5 },
  'nightclub': { x: -14, z: 44, h: 3.4, tx: -14, tz: 58 },
  'club-lounge': { x: 17, z: 44, h: 2.8, tx: 17, tz: 58 },
  'vip-lounge': { x: 31, z: 44, h: 2.8, tx: 31, tz: 58 },
  'casino-promenade': { x: -39, z: -32, h: 3, tx: -39, tz: 20 },
  'gaming-hall': { x: -43, z: 33, h: 6.5, tx: -55, tz: 8 },
  'high-limit': { x: -44, z: -13, h: 3, tx: -58, tz: -13 },
  'private-room-1': { x: -44, z: -32, h: 2.4, tx: -58, tz: -32 },
  'private-room-2': { x: -44, z: -24, h: 2.4, tx: -58, tz: -24 },
  'cashier': { x: -39, z: 25, h: 2.4, tx: -39, tz: 35 },
  'cannabis-entry': { x: 39, z: -32, h: 3, tx: 39, tz: 20 },
  'cannabis-lounge': { x: 52, z: 33, h: 3.6, tx: 52, tz: 8 },
  'cannabis-salon': { x: 44, z: -15, h: 2.6, tx: 58, tz: -15 },
  'cannabis-private-1': { x: 44, z: -33, h: 2.4, tx: 58, tz: -33 },
  'cannabis-private-2': { x: 44, z: -27, h: 2.4, tx: 58, tz: -27 },
  'cannabis-service': { x: 39, z: 25, h: 2.4, tx: 39, tz: 35 },
};
function l2CaptureView(roomId: string | null | undefined) {
  return roomId ? L2_CAPTURE_VIEWS[roomId] : undefined;
}

export const RoomViewport: React.FC<RoomViewportProps> = ({
  onRingDoorbell,
  mediaWorldId = null,
  mediaDevices = {},
  personalVolume = 80,
  personalMuted = false,
  playbackUnmuted = false,
  onOpenMedia,
  onMediaSync,
  onPlaybackUnmute,
  location,
  guestMode,
  hallwayFloor,
  shellId = null,
  shellSpawn = null,
  onEnterShell,
  designStudio = null,
  playerSuiteNumber,
  playerSuiteFloor,
  unlockedRooms,
  mainDoorUnlocked,
  roomDoorUnlocked,
  activeResident,
  viewMode,
  mode,
  items,
  surfaces,
  buildLevel = 0,
  levelFloors,
  onLevelChange,
  mood,
  avatarConfig,
  activeEmote,
  emoteTriggerId,
  selectedUid,
  selectedUids = [],
  placingCatalogId,
  placingRotation,
  placingColor,
  placingFinish = null,
  placingScale = 1,
  placingYaw = 0,
  snap = { grid: true, rotation: true, surfaces: true },
  placementApiRef,
  movingUid,
  closeZoom = false,
  followCharacter = true,
  graphicsQuality = 'high',
  graphicsProfile,
  modalOpen = false,
  isTouch = false,
  lowPowerGraphics = false,
  devCaptureSpawn = null,
  devGraphicsQuality = null,
  remotePlayers = [],
  selectedRemoteConnId = null,
  onSelectRemotePlayer,
  playerPoseRef,
  transitLines = [],
  transitVehicles = [],
  transitHubs = [],
  ridingVehicle = null,
  ridingLabel = null,
  onBoardTransit,
  onHailTaxi,
  onOpenRailStation,
  onExitTransit,
  onChangeLocation,
  onUseStairs,
  cityAccessAllowed = true,
  cityUnderDevelopmentMessage,
  onSelectItem,
  onSelectUid,
  onPlaceItem,
  onFinishMove,
  onToggleInteractive,
  onSetMediaUrl,
  onEmoteChange,
  onWalkHint,
  onNpcChat,
  onPointerLockChange,
  onProximityPrompt,
  onCityStreetChange,
  onOpenDoorTerminal,
  onOpenAirportDeparture,
  onOpenClothingStore,
  onOpenFurnitureShop,
  onOpenBank,
  travelRequest,
  onEnterGuestRoom,
  onOpenCloset,
  onOpenBathroomMirror,
  onOpenSalon,
  onOpenElevator,
  onCheckOut,
  onUnlockRoomDoor,
  onUnlockHallwayDoor,
  onEnterSuiteFromHallway,
  doorStates,
  onDoorAction,
  onOpenDoorPanel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // Absolute city arrival point for the next world transition. Waterfront,
  // airport and store exits set this so the player lands on open pavement
  // instead of inside the building they just left. Null means the hotel
  // forecourt, with a small per-client jitter to avoid overlapping avatars.
  const citySpawnTargetRef = useRef<{ x: number; z: number } | null>(null);
  // Which side of the arrival building the isometric camera should sit on.
  // The airport faces north; the hotel and clothing store face south.
  const cityArrivalViewRef = useRef<'hotel' | 'airport' | 'store'>('hotel');
  const cityCaptureCameraRef = useRef<{
    x: number;
    y: number;
    z: number;
    focus?: { x: number; y: number; z: number };
  } | null>(null);
  useEffect(() => {
    const shot = parseCaptureShotId(devCaptureSpawn);
    if (!shot) return;
    citySpawnTargetRef.current = {
      x: CITY_CAPTURE_SHOTS[shot].x,
      z: CITY_CAPTURE_SHOTS[shot].z,
    };
    cityArrivalViewRef.current =
      shot === 'airport' ? 'airport' : shot === 'store' ? 'store' : 'hotel';
    cityCaptureCameraRef.current = CITY_CAPTURE_SHOTS[shot].camera ?? null;
  }, [devCaptureSpawn]);
  const [webglError, setWebglError] = useState(false);
  // Thin outlines for every selected piece (multi-select).
  const selectionHelpersRef = useRef<Map<string, THREE.BoxHelper>>(new Map());

  // Camera distance/position captured the first time Z zoomed in, so the second
  // press returns to the exact previous view instead of a default.
  const zoomStateRef = useRef<{
    wideDistance?: number;
    playDist?: number;
  }>({});

  const activeItems =
    location === 'resident_room' && activeResident ? activeResident.items : items;
  const activeSurfaces =
    location === 'resident_room' && activeResident ? activeResident.surfaces : surfaces;
  const activeMood =
    location === 'resident_room' && activeResident ? activeResident.mood : mood;

  const lastLandingIdRef = useRef<number | null>(null);
  const propsRef = useRef({
    location,
    shellSpawn,
    onEnterShell,
    cityAccessAllowed,
    cityUnderDevelopmentMessage,
    guestMode,
    hallwayFloor,
    shellId,
    designStudio,
    playerSuiteNumber,
    playerSuiteFloor,
    unlockedRooms,
    mainDoorUnlocked,
    roomDoorUnlocked,
    activeResident,
    viewMode,
    mode,
    items: itemsOnLevel(activeItems, buildLevel),
    itemsAll: activeItems,
    buildLevel,
    levelFloors,
    onLevelChange,
    surfaces: activeSurfaces,
    mood: activeMood,
    avatarConfig,
    activeEmote,
    selectedUid,
    selectedUids,
    placingCatalogId,
    placingRotation,
    placingColor,
    placingFinish,
    placingScale,
    placingYaw,
    snap,
    placementApiRef,
    movingUid,
    closeZoom,
    followCharacter,
    modalOpen,
    isTouch,
    remotePlayers,
    selectedRemoteConnId,
    onSelectRemotePlayer,
    playerPoseRef,
    transitLines,
    transitVehicles,
    transitHubs,
    ridingVehicle,
    ridingLabel,
    onBoardTransit,
    onHailTaxi,
    onOpenRailStation,
    onExitTransit,
    onChangeLocation,
    onUseStairs,
    onSelectItem,
    onSelectUid,
    onPlaceItem,
    onFinishMove,
    onToggleInteractive,
    onSetMediaUrl,
    onEmoteChange,
    onWalkHint,
    onNpcChat,
    onPointerLockChange,
    onProximityPrompt,
    onCityStreetChange,
    onOpenDoorTerminal,
    onOpenAirportDeparture,
    onOpenClothingStore,
    onOpenFurnitureShop,
    onOpenBank,
    travelRequest,
    onEnterGuestRoom,
    onOpenCloset,
    onOpenBathroomMirror,
    onOpenSalon,
    onOpenElevator,
  onCheckOut,
    onUnlockRoomDoor,
    onUnlockHallwayDoor,
    onEnterSuiteFromHallway,
    onRingDoorbell,
    doorStates,
    onDoorAction,
    onOpenDoorPanel,
    mediaWorldId,
    mediaDevices,
    personalVolume,
    personalMuted,
    playbackUnmuted,
    onOpenMedia,
    onMediaSync,
    onPlaybackUnmute,
  });
  propsRef.current = {
    location,
    shellSpawn,
    onEnterShell,
    cityAccessAllowed,
    cityUnderDevelopmentMessage,
    guestMode,
    hallwayFloor,
    shellId,
    designStudio,
    playerSuiteNumber,
    playerSuiteFloor,
    unlockedRooms,
    mainDoorUnlocked,
    roomDoorUnlocked,
    activeResident,
    viewMode,
    mode,
    items: itemsOnLevel(activeItems, buildLevel),
    itemsAll: activeItems,
    buildLevel,
    levelFloors,
    onLevelChange,
    surfaces: activeSurfaces,
    mood: activeMood,
    avatarConfig,
    activeEmote,
    selectedUid,
    selectedUids,
    placingCatalogId,
    placingRotation,
    placingColor,
    placingFinish,
    placingScale,
    placingYaw,
    snap,
    placementApiRef,
    movingUid,
    closeZoom,
    followCharacter,
    modalOpen,
    isTouch,
    remotePlayers,
    selectedRemoteConnId,
    onSelectRemotePlayer,
    playerPoseRef,
    transitLines,
    transitVehicles,
    transitHubs,
    ridingVehicle,
    ridingLabel,
    onBoardTransit,
    onHailTaxi,
    onOpenRailStation,
    onExitTransit,
    onChangeLocation,
    onUseStairs,
    onSelectItem,
    onSelectUid,
    onPlaceItem,
    onFinishMove,
    onToggleInteractive,
    onSetMediaUrl,
    onEmoteChange,
    onWalkHint,
    onNpcChat,
    onPointerLockChange,
    onProximityPrompt,
    onCityStreetChange,
    onOpenDoorTerminal,
    onOpenAirportDeparture,
    onOpenClothingStore,
    onOpenFurnitureShop,
    onOpenBank,
    travelRequest,
    onEnterGuestRoom,
    onOpenCloset,
    onOpenBathroomMirror,
    onOpenSalon,
    onOpenElevator,
  onCheckOut,
    onUnlockRoomDoor,
    onUnlockHallwayDoor,
    onEnterSuiteFromHallway,
    onRingDoorbell,
    doorStates,
    onDoorAction,
    onOpenDoorPanel,
    mediaWorldId,
    mediaDevices,
    personalVolume,
    personalMuted,
    playbackUnmuted,
    onOpenMedia,
    onMediaSync,
    onPlaybackUnmute,
  };

  const prevLocationRef = useRef<{ loc: WorldLocation; roomNumber: string | null }>({
    loc: location,
    roomNumber: activeResident?.roomNumber ?? null,
  });

  const sceneHandlesRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    maxAnisotropy: number;
    isSoftwareGl: boolean;
    roomContainer: THREE.Group;
    lobbyContainer: THREE.Group;
    hallwayContainer: THREE.Group;
    worldContainer: THREE.Group;
    airportContainer: THREE.Group;
    clothingStoreContainer: THREE.Group;
    amenityContainers: Record<AmenityId, THREE.Group>;
    boutiqueContainer: THREE.Group;
    rooftopContainer: THREE.Group;
    furnitureRoot: THREE.Group;
    furnitureMap: Map<string, THREE.Group>;
    popAnimations: Map<string, number>;
    avatarRig: AvatarRig;
    residentNpcRig: AvatarRig;
    remoteRigs: Map<string, RemoteRigEntry>;
    roomHandles: ReturnType<typeof buildRoomArchitecture>;
    floorShells: Map<number, FloorShell>;
    rebuildFloorShells: (
      styles: { floor: RoomSurfaceConfig['floor']; wall: RoomSurfaceConfig['wall'] }[],
      count: number,
      active: number
    ) => void;
    lobbyHandles: ReturnType<typeof buildMeridianLobby>;
    hallwayHandles: ReturnType<typeof buildMeridianGallery>;
    mainWorld: ReturnType<typeof buildMainWorld>;
    airportHandles: ReturnType<typeof buildAirportTerminal>;
    clothingStoreHandles: ReturnType<typeof buildClothingStore>;
    amenities: Record<AmenityId, AmenityInterior>;
    boutiqueHandles: ReturnType<typeof buildHotelBoutique>;
    rooftopHandles: ReturnType<typeof buildMeridianRooftop>;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    fillLight: THREE.DirectionalLight;
    selectionBox: THREE.LineSegments;
    ghostGroup: THREE.Group | null;
    ghostKey: string;
          ghostState: {
        valid: boolean;
        gx: number;
        gz: number;
        rot: 0 | 1 | 2 | 3;
        wall?: PlacedItem['wall'];
      };
      wallCut: { north: boolean; south: boolean; east: boolean; west: boolean };
      nestedCam: {
        originX: number;
        originZ: number;
        halfX: number;
        halfZ: number;
        maxHeight: number;
      } | null;
      venueCeiling: number;
      venueFramedId: string | null;
    cityVenueId: VenueId | null;
    cityEnv: CityEnvironment;
    captureCameraLock: boolean;
    cameraAnim: {
      active: boolean;
      pos: THREE.Vector3;
      target: THREE.Vector3;
    };
    playCam: {
      yaw: number;
      pitch: number;
      dist: number;
      /** Where the distance is easing to; Z changes only this. */
      targetDist: number;
      currentScale: number;
      lastManualLookTime: number;
    };
    avatarState: {
      x: number;
      z: number;
      y: number;
      yaw: number;
      path: { x: number; z: number }[];
      pendingSeat: {
        uid: string;
        seatPos: { x: number; y: number; z: number };
        facingYaw: number;
        exitPos?: { x: number; z: number };
      } | null;
      /** Universal interaction in flight; runs on path arrival. */
      pendingAction: (InteractionTarget & { at: number }) | null;
      lastInteractionId: string | null;
      lastInteractionAt: number;
      /** Whether the current seat is a chair (sit) or a bed (lie). */
      seatedKind: 'seat' | 'bed';
      pendingPortal:
        | 'toWorld'
        | 'toLobby'
        | 'toHallway'
        | 'openDoorTerminal'
        | 'openGuestRoom'
        | 'openElevator'
        | null;
      pendingHallDoor: string | null;
      /** Door id the avatar is walking to so its action menu can open. */
      pendingDoorId: string | null;
      pendingNpcId: string | null;
      seatedUid: string | null;
      seatExitPos: { x: number; z: number } | null;
      jumpVel: number;
      jumpY: number;
      stepTimer: number;
      doorSwingTimer: number;
      portalCooldown: number;
      residentGreetTimer: number;
      /** Timestamp of the last completed door use, for tap de-duplication. */
      lastDoorActivationAt: number;
    };
    standUp: () => void;
    ensureUnstuck: () => void;
  } | null>(null);

  // Initialize WebGL Scene once
  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // Resolve the concrete renderer budget before the context is created:
    // antialias and the pixel ratio are fixed for the life of the context.
    const profile: GraphicsProfile = applyGraphicsRuntimeLimits(
      graphicsProfile ??
        resolveGraphicsProfile(
          { quality: graphicsQuality },
          {
            lowPower: lowPowerGraphics,
            deviceClass: lowPowerGraphics ? 'mobile' : 'desktop',
            softwareGl: isSoftwareGl,
            devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
          }
        ),
      { softwareGl: isSoftwareGl }
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: profile.antialias,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = CITY_ENVIRONMENT.outdoorExposure;
    // Phones, tablets and software GL stay on the direct low tier during play
    // so bloom cannot wash the outdoor city out. Capture stills force the
    // high tier unless ?tier= or ?quality= pins one.
    const captureParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const captureCity =
      captureParams?.get('dev') === 'capture-city' || captureParams?.get('dev') === 'capture-interior';
    const pinnedTier = captureParams?.get('tier') || captureParams?.get('quality') || devGraphicsQuality;
    // Capture stills keep their diagnostic behaviour; live play uses the
    // resolved profile (which already includes the device ceiling).
    const renderTier: GraphicsProfile['tier'] = captureCity
      ? pinnedTier === 'low' || pinnedTier === 'medium' || pinnedTier === 'high'
        ? pinnedTier
        : 'high'
      : profile.tier;
    // Diagnostic switch for the performance audit: `?fx=off` drops shadows and
    // post effects so the draw path can be measured on its own.
    const fxOff =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('fx') === 'off';
    renderer.setPixelRatio(profile.pixelRatio);
    renderer.shadowMap.enabled = profile.shadows && !fxOff;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    // Without this a phone pan is claimed by the browser (scroll/zoom) and the
    // drag-look pointer events are cancelled mid-gesture.
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);
    const mediaStage = new MediaStage(mount);
    let lastMediaSpace = '';

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => setWebglError(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const maxAnisotropy = Math.min(profile.anisotropy, renderer.capabilities.getMaxAnisotropy());

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dfe8f2');
    scene.fog = new THREE.Fog('#dfe8f2', profile.fogNear, profile.fogFar);

    const cityEnv = applyCityEnvironment(renderer, scene, renderTier);

    const camera = new THREE.PerspectiveCamera(
      36,
      mount.clientWidth / mount.clientHeight,
      0.1,
      profile.cameraFar
    );
    camera.position.set(14.5, 12.0, 14.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 0.85, 0);
    controls.minDistance = 5.0;
    controls.maxDistance = 30;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.1;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.update();

    // Effects off is a real direct-render path; captures keep the full chain.
    const usePostFX = !fxOff && (captureCity ? renderTier !== 'low' : profile.effects !== 'off');
    const postFX = usePostFX
      ? createCityPostFX(renderer, scene, camera, renderTier, {
          // SSAO at 1400² is too slow on llvmpipe to finish a capture.
          ssao: !isSoftwareGl && (captureCity || profile.effects === 'full'),
        })
      : null;

    const hemiLight = new THREE.HemisphereLight(0xdceeff, 0x9c826b, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.9);
    keyLight.position.set(-12, 16, 8);
    keyLight.castShadow = true;
    const shadowRes = Math.max(512, profile.shadowMapSize || 0);
    keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 70;
    const d = 16;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    scene.add(keyLight.target);

    const fillLight = new THREE.DirectionalLight(0xbcd6ff, 0.52);
    fillLight.position.set(10, 8, -9);
    // Simple lighting keeps the key + hemisphere only, which is the cheapest
    // way to hold a stable frame rate without flattening the scene.
    if (profile.lighting === 'full' || captureCity) scene.add(fillLight);

    // 1. Hotel Suite Container (14x14m room + furniture + resident NPC)
    const roomContainer = new THREE.Group();
    scene.add(roomContainer);

    const roomHandles = buildRoomArchitecture(
      propsRef.current.surfaces.floor,
      propsRef.current.surfaces.wall,
      maxAnisotropy
    );
    roomContainer.add(roomHandles.roomGroup);

    // Stacked storeys: real slabs, walls and railings at fixed elevations.
    const floorShells = new Map<number, FloorShell>();
    const rebuildFloorShells = (
      styles: { floor: RoomSurfaceConfig['floor']; wall: RoomSurfaceConfig['wall'] }[],
      count: number,
      active: number
    ) => {
      for (const shell of floorShells.values()) shell.dispose();
      floorShells.clear();
      const base = {
        floor: styles[0]?.floor ?? propsRef.current.surfaces.floor,
        wall: styles[0]?.wall ?? propsRef.current.surfaces.wall,
      };
      for (let level = 1; level < count; level += 1) {
        const shell = buildFloorShell(level, shellSurfaceFor({ ...base, floors: styles }, level), {
          maxAnisotropy,
          rooftop: level === count - 1,
        });
        shell.group.visible = level <= active;
        floorShells.set(level, shell);
        roomContainer.add(shell.group);
      }
    };
    rebuildFloorShells(
      propsRef.current.levelFloors ?? [propsRef.current.surfaces],
      Math.max(1, propsRef.current.levelFloors?.length ?? 1),
      propsRef.current.buildLevel
    );

    const furnitureRoot = new THREE.Group();
    roomContainer.add(furnitureRoot);

    const residentNpcRig = createLightweightAvatarRig(HOTEL_RESIDENTS[0].avatar);
    residentNpcRig.root.position.set(RESIDENT_NPC_POS.x, 0, RESIDENT_NPC_POS.z);
    residentNpcRig.root.userData.isResidentNpc = true;
    residentNpcRig.root.visible = false;
    // Resident rooms do not spawn a computer-controlled occupant.

    const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.08, 1));
    const selectionBox = new THREE.LineSegments(
      boxEdges,
      new THREE.LineBasicMaterial({ color: 0xf472b6 })
    );
    selectionBox.visible = false;
    roomContainer.add(selectionBox);

    // 2. Hotel Main Lobby Container
    const lobbyContainer = new THREE.Group();
    const lobbyHandles = buildMeridianLobby();
    lobbyContainer.add(lobbyHandles.lobbyGroup);
    scene.add(lobbyContainer);

    // 3. Hotel Upper Floor Hallway Container
    const hallwayContainer = new THREE.Group();
    const hallwayHandles = buildMeridianGallery();
    hallwayHandles.setFloorState(
      propsRef.current.hallwayFloor,
      new Set(propsRef.current.unlockedRooms),
      [],
      propsRef.current.avatarConfig.name,
      propsRef.current.playerSuiteNumber,
      propsRef.current.playerSuiteFloor,
      maxAnisotropy
    );
    hallwayContainer.add(hallwayHandles.hallwayGroup);
    scene.add(hallwayContainer);

    // 4. Main City Outdoor Container
    const worldContainer = new THREE.Group();
    const mainWorld = buildMainWorld(maxAnisotropy, isSoftwareGl && renderTier === 'low', renderTier);
    worldContainer.add(mainWorld.worldGroup);
    scene.add(worldContainer);

    if (captureCity) {
      let frames = 0;
      let assetsIdle = false;
      onCityAssetsIdle(() => {
        assetsIdle = true;
      });
      const markCaptureReady = () => {
        frames += 1;
        if ((assetsIdle && frames >= 8) || frames >= 900) {
          (window as Window & { __LOFTLIFE_CITY_CAPTURE_READY__?: boolean }).__LOFTLIFE_CITY_CAPTURE_READY__ =
            true;
          return;
        }
        requestAnimationFrame(markCaptureReady);
      };
      requestAnimationFrame(markCaptureReady);
    }

    // 4b. TheCity International Airport terminal interior.
    const airportContainer = new THREE.Group();
    const airportHandles = buildAirportTerminal(maxAnisotropy);
    airportContainer.add(airportHandles.airportGroup);
    scene.add(airportContainer);

    // 4c. LoftLife Threads — separate clothing store interior.
    const clothingStoreContainer = new THREE.Group();
    const clothingStoreHandles = buildClothingStore(maxAnisotropy);
    clothingStoreContainer.add(clothingStoreHandles.storeGroup);
    scene.add(clothingStoreContainer);

    // 4d. The casino-resort interiors off the lobby's east wall: the gaming
    // floor, the food court, the public restrooms and the back-of-house
    // offices. Each returns the same AmenityInterior contract.
    const amenityBuilders: Record<AmenityId, (anisotropy: number) => AmenityInterior> = {
      casino: () => buildMeridianAmenity('casino'),
      marketplace: () => buildMeridianAmenity('marketplace'),
      food_court: () => buildMeridianAmenity('food_court'),
      restrooms: () => buildMeridianAmenity('restrooms'),
      offices: () => buildMeridianAmenity('offices'),
      'resort-wing': () => buildMeridianAmenity('resort-wing'),
      'entertainment-wing': () => buildMeridianAmenity('entertainment-wing'),
    };
    const amenities = {} as Record<AmenityId, AmenityInterior>;
    const amenityContainers = {} as Record<AmenityId, THREE.Group>;
    for (const id of AMENITY_IDS) {
      const built = amenityBuilders[id](maxAnisotropy);
      const container = new THREE.Group();
      container.name = `amenity-${id}`;
      container.add(built.group);
      scene.add(container);
      amenities[id] = built;
      amenityContainers[id] = container;
    }

    // 4e. The Loft Boutique — gifts and clothing, reusing the store interior
    // and the existing purchase path.
    const boutiqueContainer = new THREE.Group();
    const boutiqueHandles = buildHotelBoutique(maxAnisotropy);
    boutiqueContainer.add(boutiqueHandles.storeGroup);
    scene.add(boutiqueContainer);

    // 4f. Level 9 rooftop pool deck. Reached by the main elevator; the deck is
    // open to the sky, so it registers no interior ceilings.
    const rooftopContainer = new THREE.Group();
    const rooftopHandles = buildMeridianRooftop();
    rooftopContainer.add(rooftopHandles.group);
    scene.add(rooftopContainer);

    // Per-room geometry loading. Each interior returns one geometry unit per
    // room; these managers attach and detach those rooms by the player's
    // position, and rebuild only the room whose design changed. Shared
    // structure (plates, perimeter, ceilings, halls) is never in a unit.
    const shellManagers: Record<string, ShellGeometryManager> = {};
    const touchFirst = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    const shellRadius = touchFirst ? 44 : 72;
    if (lobbyHandles.shells) {
      shellManagers.lobby = createShellGeometryManager({
        level: 1,
        units: lobbyHandles.shells,
        radius: shellRadius,
        unloadRadius: shellRadius + 18,
        mobile: touchFirst,
      });
    }
    const amenityShellLevel: Partial<Record<AmenityId, number>> = {
      casino: 2,
      marketplace: 0,
      food_court: 1,
      restrooms: 1,
      offices: 1,
      'resort-wing': 1,
      'entertainment-wing': 2,
    };
    for (const id of AMENITY_IDS) {
      const level = amenityShellLevel[id];
      const shells = amenities[id].shells;
      if (level === undefined || !shells) continue;
      shellManagers[`amenity:${id}`] = createShellGeometryManager({
        level,
        units: shells,
        radius: touchFirst ? 26 : 44,
        unloadRadius: touchFirst ? 34 : 56,
        mobile: touchFirst,
      });
    }
    // The roof deck is a real Meridian level too: its rooms load and unload by
    // the same focus rule as the lobby and the amenity wings.
    if (rooftopHandles.shells) {
      shellManagers.rooftop = createShellGeometryManager({
        level: 9,
        units: rooftopHandles.shells,
        radius: touchFirst ? 30 : 48,
        unloadRadius: touchFirst ? 40 : 62,
        mobile: touchFirst,
      });
    }
    // The studio edits a room that may be in another interior of this level.
    // Each shell manager owns one container, so the studio can show exactly
    // that interior while it frames the room, and restore normal visibility
    // when it closes.
    const shellManagerContainers: Record<string, THREE.Group> = {
      lobby: lobbyContainer,
      rooftop: rooftopContainer,
    };
    for (const id of AMENITY_IDS) shellManagerContainers[`amenity:${id}`] = amenityContainers[id];
    const shellManagerRaycast: Record<string, THREE.Object3D> = {
      lobby: lobbyHandles.groundRaycastPlane,
      rooftop: rooftopHandles.groundRaycastPlane,
    };
    for (const id of AMENITY_IDS) {
      shellManagerRaycast[`amenity:${id}`] = amenities[id].groundRaycastPlane;
    }
    const allInteriorContainers = [
      roomContainer,
      lobbyContainer,
      hallwayContainer,
      worldContainer,
      airportContainer,
      clothingStoreContainer,
      boutiqueContainer,
      rooftopContainer,
      ...Object.values(amenityContainers),
    ];
    const syncInteriorContainers = () => {
      const loc = propsRef.current.location;
      roomContainer.visible = loc === 'room' || loc === 'resident_room';
      lobbyContainer.visible = loc === 'lobby';
      hallwayContainer.visible = loc === 'hallway';
      worldContainer.visible = loc === 'world';
      airportContainer.visible = loc === 'airport';
      clothingStoreContainer.visible = loc === 'clothing_store';
      boutiqueContainer.visible = loc === 'boutique';
      rooftopContainer.visible = loc === 'rooftop';
      for (const id of AMENITY_IDS) amenityContainers[id].visible = loc === id;
    };

    // Keeping the shared structure and the open halls visible while one room is
    // isolated: a destination door must look onto the promenade, never onto a
    // black hole left by the hidden street.
    const isolationKeep = (key: string, unitId: string): THREE.Object3D[] => {
      const keep: THREE.Object3D[] = [];
      const raycast = shellManagerRaycast[key];
      if (raycast) keep.push(raycast);
      const unitGroup = handles.shellManagers[key]?.group(unitId);
      const parent = unitGroup?.parent;
      if (!parent) return keep;
      const amenityId = key.startsWith('amenity:') ? (key.slice('amenity:'.length) as AmenityId) : null;
      const units = amenityId ? amenities[amenityId].shells : null;
      const halls = new Set<THREE.Object3D>();
      if (units) {
        for (const unit of units.values()) if (unit.alwaysLoaded) halls.add(unit.group);
      }
      for (const child of parent.children) {
        if (child.userData.sharedStructure || halls.has(child)) keep.push(child);
      }
      return keep;
    };

    // Persisted designs are applied on top of the committed defaults. A fetch
    // failure leaves the committed geometry in place; the room is never blank.
    for (const [key, manager] of Object.entries(shellManagers)) {
      const level =
        key === 'lobby'
          ? 1
          : key === 'rooftop'
            ? 9
            : amenityShellLevel[key.slice('amenity:'.length) as AmenityId];
      if (level === undefined) continue;
      void api
        .meridianDesigns(level)
        .then((payload) => manager.setDesigns(payload.designs))
        .catch(() => {});
    }

    // Universal interior occlusion. Every interior registers its real ceilings
    // once; the manager fades them only while the ISO camera looks down through
    // them and restores them when the camera is back underneath.
    const interiorOcclusion = createInteriorOcclusion();
    interiorOcclusion.registerAll([
      ...roomHandles.ceilings.map((object) => ({ object, kind: 'ceiling' as const, height: 3.42 })),
      ...lobbyHandles.ceilings.map((object) => ({ object, kind: 'ceiling' as const, height: 4.97 })),
      ...hallwayHandles.ceilings.map((object) => ({ object, kind: 'ceiling' as const, height: 3.36 })),
      ...AMENITY_IDS.flatMap((id) =>
        (amenities[id].ceilings ?? []).map((entry) => ({ object: entry.object, kind: 'ceiling' as const, height: entry.height }))
      ),
    ]);
    // Suite doors live on the west wall; their prompts are on the room side.
    const roomDoorStand = suiteDoorRoomStandPoint();
    roomHandles.entryDoorRig.setInteractionPoint(roomDoorStand.x, roomDoorStand.z, 3.2);
    roomHandles.bathroomDoor.setInteractionPoint(
      SUITE_BATHROOM.door.x,
      SUITE_BATHROOM.door.z + 0.95,
      2.4
    );

    // Rideable LoftLine vehicles + stop markers (server-owned positions).
    const transitGroup = new THREE.Group();
    transitGroup.name = 'loftline';
    scene.add(transitGroup);
    const transitMeshes = new Map<string, THREE.Group>();
    const stopMarkers = new Map<string, THREE.Group>();
    const hubMeshes = new Map<string, THREE.Group>();

    // Visibility sync on boot
    roomContainer.visible =
      propsRef.current.location === 'room' || propsRef.current.location === 'resident_room';
    lobbyContainer.visible = propsRef.current.location === 'lobby';
    hallwayContainer.visible = propsRef.current.location === 'hallway';
    worldContainer.visible = propsRef.current.location === 'world';
    airportContainer.visible = propsRef.current.location === 'airport';
    clothingStoreContainer.visible = propsRef.current.location === 'clothing_store';
    for (const id of AMENITY_IDS) {
      amenityContainers[id].visible = propsRef.current.location === id;
    }
    boutiqueContainer.visible = propsRef.current.location === 'boutique';
    rooftopContainer.visible = propsRef.current.location === 'rooftop';

    // 5. Player Avatar
    const avatarRig = createAvatarRig(propsRef.current.avatarConfig);
    const initialAmenity = amenityIdFor(propsRef.current.location);
    const initialCitySpawn =
      propsRef.current.location === 'world'
        ? mainWorld.loftDoorEntryPos
        : propsRef.current.location === 'airport'
        ? airportHandles.entrancePos
        : propsRef.current.location === 'clothing_store'
        ? clothingStoreHandles.entrancePos
        : initialAmenity
        ? amenities[initialAmenity].entrancePos
        : propsRef.current.location === 'boutique'
        ? boutiqueHandles.entrancePos
        : propsRef.current.location === 'rooftop'
        ? rooftopHandles.elevatorPos
        : { x: 0.5, z: 1.8 };
    avatarRig.root.position.set(initialCitySpawn.x, 0, initialCitySpawn.z);
    scene.add(avatarRig.root);

    const rippleMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.27, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.position.y = 0.03;
    scene.add(rippleMesh);
    let rippleLife = 0;

    let lastTravelAt = 0;
    // QA-only still camera (?dev=qa-doorway): a scripted capture can frame a
    // view the chase camera cannot reach, such as looking up an atrium.
    let qaCamera: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
    // Light budget: the Meridian scene can hold 150+ point lights, and every
    // lit fragment loops over all of them. Keep only the nearest few visible;
    // the rest stay in the scene and return as the camera moves.
    const lightCap = renderTier === 'high' ? 12 : renderTier === 'medium' ? 8 : 6;
    let lastLightCull = 0;
    const lightWorld = new THREE.Vector3();
    const cullLights = (now: number) => {
      if (now - lastLightCull < 400) return;
      lastLightCull = now;
      const lights: THREE.Light[] = [];
      scene.traverse((object) => {
        const light = object as THREE.Light & {
          isAmbientLight?: boolean;
          isHemisphereLight?: boolean;
          isDirectionalLight?: boolean;
        };
        if (!light.isLight) return;
        if (light.isAmbientLight || light.isHemisphereLight || light.isDirectionalLight) return;
        lights.push(light);
      });
      lights.sort((a, b) => {
        const da = a.getWorldPosition(lightWorld).distanceToSquared(camera.position);
        const db = b.getWorldPosition(lightWorld).distanceToSquared(camera.position);
        return da - db;
      });
      lights.forEach((light, index) => {
        light.visible = index < lightCap;
      });
    };

    // Adaptive quality: if the browser cannot present a frame in 45 ms, drop
    // the post chain, shadows and extra pixel ratio once. Hardware that keeps
    // up never sees this; slow runtimes stay playable instead of frozen.
    let postFxOn = Boolean(postFX);
    let qualityDropped = false;
    const frameSamples: number[] = [];
    const adaptQuality = (deltaSeconds: number) => {
      if (qualityDropped) return;
      frameSamples.push(deltaSeconds * 1000);
      if (frameSamples.length > 24) frameSamples.shift();
      if (frameSamples.length < 24) return;
      const sorted = [...frameSamples].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      if (median <= 45) return;
      qualityDropped = true;
      postFxOn = false;
      renderer.shadowMap.enabled = false;
      renderer.setPixelRatio(1);
    };

    const drawFrame = () => {
      cullLights(performance.now());
      if (qaCamera) {
        camera.position.copy(qaCamera.pos);
        camera.lookAt(qaCamera.target);
      }
      // Count every pass in one frame, not just the last fullscreen quad.
      renderer.info.autoReset = false;
      renderer.info.reset();
      const renderStart = performance.now();
      const out = postFxOn && postFX ? postFX.render() : renderer.render(scene, camera);
      const renderMs = performance.now() - renderStart;
      // Dev probe: draw-call and memory numbers for the performance audit.
      if (import.meta.env.DEV) {
        const info = renderer.info;
        let lights = 0;
        let transparent = 0;
        let skinned = 0;
        let instanced = 0;
        scene.traverse((object) => {
          const anyObject = object as unknown as {
            isLight?: boolean;
            isSkinnedMesh?: boolean;
            isInstancedMesh?: boolean;
            material?: { transparent?: boolean } | Array<{ transparent?: boolean }>;
          };
          if (anyObject.isLight) lights += 1;
          if (anyObject.isSkinnedMesh) skinned += 1;
          if (anyObject.isInstancedMesh) instanced += 1;
          const material = anyObject.material;
          const list = Array.isArray(material) ? material : material ? [material] : [];
          if (list.some((entry) => entry.transparent)) transparent += 1;
        });
        (window as unknown as Record<string, unknown>).__loftlifeScene = scene;
        (window as unknown as Record<string, unknown>).__loftlifeRenderer = renderer;
        (window as unknown as Record<string, unknown>).__renderStats = {
          visibleLights: (() => {
            let visible = 0;
            scene.traverse((object) => {
              const light = object as unknown as { isLight?: boolean; visible?: boolean };
              if (light.isLight && light.visible) visible += 1;
            });
            return visible;
          })(),
          lights,
          transparent,
          skinned,
          instanced,
          calls: info.render.calls,
          triangles: info.render.triangles,
          programs: info.programs?.length ?? 0,
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          renderMs: Math.round(renderMs),
          tier: renderTier,
          pixelRatio: renderer.getPixelRatio(),
          shadows: renderer.shadowMap.enabled,
          effects: profile.effects,
        };
      }
      return out;
    };

    const handles = {
      capturePrompt:
        (captureParams?.get('dev') === 'capture-ui' && captureParams?.get('shot') === 'prompt') ||
        (captureParams?.get('dev') === 'capture-interior' && captureParams?.has('prompt'))
          ? 'Press E · Sit on Armchair'
          : null,
      scene,
      camera,
      controls,
      renderer,
      postFX,
      maxAnisotropy,
      isSoftwareGl,
      roomContainer,
      lobbyContainer,
      hallwayContainer,
      worldContainer,
      airportContainer,
      clothingStoreContainer,
      amenityContainers,
      boutiqueContainer,
      rooftopContainer,
      furnitureRoot,
      furnitureMap: new Map<string, THREE.Group>(),
      popAnimations: new Map<string, number>(),
      avatarRig,
      residentNpcRig,
      remoteRigs: new Map<string, RemoteRigEntry>(),
      roomHandles,
      floorShells,
      rebuildFloorShells,
      lobbyHandles,
      hallwayHandles,
      mainWorld,
      airportHandles,
      clothingStoreHandles,
      amenities,
      boutiqueHandles,
      rooftopHandles,
      shellManagers,
      keyLight,
      hemiLight,
      fillLight,
      selectionBox,
      ghostGroup: null as THREE.Group | null,
      ghostKey: '',
      ghostState: { valid: false, gx: 0, gz: 0, rot: 0 as 0 | 1 | 2 | 3, wall: undefined as PlacedItem['wall'] },
      wallCut: { north: false, south: false, east: false, west: false },
      venueCuts: new Map<VenueId, { north: boolean; south: boolean; east: boolean; west: boolean }>(),
      nestedCam: null as {
        originX: number;
        originZ: number;
        halfX: number;
        halfZ: number;
        maxHeight: number;
      } | null,
      venueCeiling: 0,
      venueFramedId: null as string | null,
      cityVenueId: null as VenueId | null,
      cityEnv,
      captureCameraLock: false,
      cameraAnim: {
        active: false,
        pos: new THREE.Vector3(),
        target: new THREE.Vector3(),
      },
      playCam: {
        yaw: 0,
        pitch: 0.26,
        dist: 3.7,
        targetDist: 3.7,
        currentScale: 1.0,
        lastManualLookTime: 0,
      },
      avatarState: {
        x: initialCitySpawn.x,
        z: initialCitySpawn.z,
        y: 0,
        yaw: 0,
        path: [] as { x: number; z: number }[],
        pendingSeat: null as {
          uid: string;
          seatPos: { x: number; y: number; z: number };
          facingYaw: number;
          exitPos?: { x: number; z: number };
        } | null,
        /** Universal interaction in flight; runs on path arrival. */
        pendingAction: null as (InteractionTarget & { at: number }) | null,
        lastInteractionId: null as string | null,
        lastInteractionAt: 0,
        /** Device the local avatar is seated on, for occupancy and E-to-stand. */
        seatedKind: 'seat' as 'seat' | 'bed',
        pendingPortal: null as
          | 'toWorld'
          | 'toLobby'
          | 'toHallway'
          | 'openDoorTerminal'
          | 'openGuestRoom'
          | 'openElevator'
          | null,
        pendingHallDoor: null as string | null,
        pendingDoorId: null as string | null,
        pendingNpcId: null as string | null,
        seatedUid: null as string | null,
        seatExitPos: null as { x: number; z: number } | null,
        jumpVel: 0,
        jumpY: 0,
        stepTimer: 0,
        doorSwingTimer: 0,
        portalCooldown: 0,
        residentGreetTimer: 0,
        lastDoorActivationAt: 0,
      },
      standUp: () => {},
      ensureUnstuck: () => {},
    };
    seedEmissiveFixtures(roomHandles.roomGroup, 'city/hotel/suite/bath', 2, false, 0.22);
    seedEmissiveFixtures(lobbyHandles.lobbyGroup, 'city/hotel/lobby', 6, false);
    seedEmissiveFixtures(hallwayHandles.hallwayGroup, 'city/hotel/hall', 6, false);
    seedEmissiveFixtures(airportHandles.airportGroup, 'city/airport', 8, false);
    seedEmissiveFixtures(clothingStoreHandles.storeGroup, 'city/store', 4, false);
    for (const id of AMENITY_IDS) {
      seedEmissiveFixtures(amenities[id].group, `city/hotel/${id.replace('_', '-')}`, 10, false);
    }
    seedEmissiveFixtures(boutiqueHandles.storeGroup, 'city/hotel/boutique', 4, false);
    const interiorLighting = createInteriorLighting(scene);
    const windowPortals = createWindowPortals({
      renderer,
      scene,
      room: roomContainer,
      lobby: lobbyContainer,
      hallway: hallwayContainer,
      airport: airportContainer,
      store: clothingStoreContainer,
      world: worldContainer,
      avatar: avatarRig.root,
      loftDoor: mainWorld.loftDoorEntryPos,
      keyLight,
      hemiLight,
      fillLight,
    });
    const mirrors = createMirrorBudget();
    let interiorFrame = 0;
    sceneHandlesRef.current = handles;

    // Development-only probe for the browser smoke tests. Read-only, and gone
    // from production builds.
    if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
      (window as unknown as Record<string, unknown>).__loftlife = {
        camera: () => camera.position.toArray(),
        scene: () => scene,
        target: () => controls.target.toArray(),
        distance: () => camera.position.distanceTo(controls.target),
        cutaway: () => ({ ...handles.wallCut }),
        view: () => propsRef.current.viewMode,
        follow: () => propsRef.current.followCharacter,
        zoom: () => propsRef.current.closeZoom,
        mode: () => propsRef.current.mode,
        location: () => propsRef.current.location,
        avatar: () => ({ x: handles.avatarState.x, z: handles.avatarState.z }),
        // Room geometry probe: reads the per-shell managers and moves only the
        // geometry focus, never the player or the network location.
        shells: () =>
          Object.fromEntries(
            Object.entries(handles.shellManagers).map(([key, manager]) => [key, manager.stats()])
          ),
        shellFocus: (key: string, x: number, z: number) =>
          handles.shellManagers[key]?.setFocus(x, z, { force: true }) ?? null,
        shellRebuild: (key: string, id: string, design: Record<string, unknown>) =>
          handles.shellManagers[key]?.rebuild(id, design) ?? false,
        doors: () => ({
          location: propsRef.current.location,
          room: activeRoomNumber(),
          rigs: doorRigsHere().map((rig) => ({
            id: rig.id,
            x: rig.interaction?.x,
            z: rig.interaction?.z,
            range: rig.interaction?.range,
            open: rig.isOpen(),
            leafAngle: rig.leafPivot.rotation.y,
          })),
          nearby: doorNearby({ x: handles.avatarState.x, z: handles.avatarState.z }),
          action: getNearbyAction()?.label ?? null,
          states: doorStatesNow(),
        }),
        interact: () => {
          const action = getNearbyAction();
          if (!action) return null;
          action.execute();
          return action.label;
        },
        // Same entry point as a tap on the door mesh, for scripted QA.
        tapDoor: (id: string) => {
          walkToDoor(id);
          return id;
        },
        // Universal interaction probe: every seat and anchor in this space,
        // plus the same beginInteraction path a click uses.
        seats: () =>
          seatTargetsNow().map((seat) => ({
            id: seat.id,
            kind: seat.kind,
            label: seat.label,
            x: seat.x,
            z: seat.z,
          })),
        anchors: () => anchorTargetsNow().map((anchor) => ({ id: anchor.id, label: anchor.label })),
        seated: () => handles.avatarState.seatedUid,
        seatedKind: () => handles.avatarState.seatedKind,
        pending: () => handles.avatarState.pendingAction?.id ?? null,
        tapSeat: (id: string) => {
          const target = seatById(id);
          return target ? beginInteraction(target) : false;
        },
        tapAnchor: (id: string) => {
          const target = anchorTargetsNow().find((anchor) => anchor.id === id);
          return target ? beginInteraction(target) : false;
        },
        place: (x: number, z: number) => {
          handles.avatarState.x = x;
          handles.avatarState.z = z;
          handles.avatarState.path = [];
          avatarRig.root.position.set(x, handles.avatarState.y, z);
        },
        renderInfo: () => ({
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
        }),
        wallItems: () =>
          propsRef.current.items
            .filter((item) => Boolean(item.wall))
            .map((item) => ({
              wall: item.wall,
              visible: handles.furnitureMap.get(item.uid)?.visible ?? null,
            })),
      };
    }

    controls.addEventListener('start', () => {
      handles.cameraAnim.active = false;
    });

    const releaseCursorForModal = () => {
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }
      for (const k of Object.keys(keys)) keys[k] = false;
    };

    // ── Universal door helpers ───────────────────────────────────────────────
    // One lookup path for every interior. The state is authoritative; the rigs
    // only render it, and collision reads the same record so a locked door is
    // never walkable while another client renders it closed.
    const doorStatesNow = () => propsRef.current.doorStates ?? {};
    // A visible door always has a usable record. The authority's record wins;
    // before it arrives (or while multiplayer reconnects) the shared definition
    // supplies identity and defaults so a tap can never be a dead end. Defaults
    // are conservative: a record the client may not resolve locally arrives
    // locked until the server says otherwise.
    const doorRecord = (id: string) =>
      doorStatesNow()[id] ?? doorStateOrDefault(id, { locked: true });
    const doorIsOpen = (id: string) => {
      const state = doorRecord(id);
      return Boolean(state && state.open && !state.locked);
    };
    const doorIsLocked = (id: string) => doorRecord(id)?.locked === true;
    const activeRoomNumber = () =>
      propsRef.current.location === 'resident_room'
        ? propsRef.current.activeResident?.roomNumber ?? propsRef.current.playerSuiteNumber
        : propsRef.current.playerSuiteNumber;
    const entryDoorId = () => suiteDoorId(activeRoomNumber());
    const bathroomDoorIdNow = () => bathroomDoorId(activeRoomNumber());

    function doorRigsHere(): DoorRig[] {
      const loc = propsRef.current.location;
      if (loc === 'hallway') return hallwayHandles.interactiveDoors;
      if (loc === 'lobby') return lobbyHandles.interactiveDoors;
      if (loc === 'room' || loc === 'resident_room') return roomHandles.interactiveDoors;
      return [];
    }

    function doorNearby(point: { x: number; z: number }) {
      const rigs = doorRigsHere();
      if (rigs.length === 0) return null;
      const states = doorStatesNow();
      const entries = rigs.map((rig) => ({
        id: rig.id,
        x: rig.interaction.x,
        z: rig.interaction.z,
        range: states[rig.id]?.range ?? rig.interaction.range,
        rig,
      }));
      const hit = nearestDoor(point, entries) as {
        door: (typeof entries)[number];
        distance: number;
      } | null;
      if (!hit) return null;
      return {
        id: hit.door.id,
        rig: hit.door.rig,
        state: states[hit.door.id] ?? null,
        distance: hit.distance,
      };
    }

    const doorScreenPosition = (id: string) => {
      const rig = doorRigsHere().find((entry) => entry.id === id);
      if (!rig) return undefined;
      const point = new THREE.Vector3(rig.interaction.x, 1.25, rig.interaction.z).project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: rect.left + ((point.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - point.y) / 2) * rect.height,
      };
    };
    const openDoorPanel = (id: string) => {
      propsRef.current.onOpenDoorPanel?.(id, doorScreenPosition(id));
    };

    const doorPromptFor = (hit: NonNullable<ReturnType<typeof doorNearby>>) => {
      const state = hit.state;
      const label = state?.label ?? hit.rig.group.userData.doorStyle ?? 'Door';
      const suffix = state?.locked ? ' · Locked' : '';
      return {
        label: actionLabel(`${label}${suffix}`),
        // E uses the door exactly like a click: walk to it if needed, then
        // open, transition or show the permission panel. A second, different
        // door behaviour for the keyboard is what this system replaces.
        execute: () => walkToDoor(hit.id),
      };
    };

    /**
     * Use a door once the avatar is standing at it: open it when needed and,
     * for doors that lead somewhere, complete the transition. Every path ends in
     * a cleared movement/interaction state, so a failed tap can never leave the
     * avatar frozen mid-command.
     */
    function activateDoor(id: string) {
      const av = handles.avatarState;
      const rig = doorRigsHere().find((entry) => entry.id === id);
      const state = doorRecord(id);
      const now = performance.now();
      // Repeated taps on the same door must not fire two transitions.
      if (!transitionAllowed(av.lastDoorActivationAt, now)) return;
      av.lastDoorActivationAt = now;
      if (!rig) return;

      av.path = [];
      av.pendingDoorId = null;
      av.pendingPortal = null;
      av.pendingHallDoor = null;
      av.pendingSeat = null; av.pendingAction = null;
      propsRef.current.onEmoteChange('idle');

      if (!state) {
        propsRef.current.onWalkHint?.('That door is not available right now.');
        return;
      }
      if (state.locked) {
        releaseCursorForModal();
        sfx.playRemove();
        propsRef.current.onWalkHint?.('That door is locked.');
        openDoorPanel(id);
        return;
      }

      const target = doorTransitionTarget(id, propsRef.current.location);
      // A door with no destination (the ensuite bathroom, housekeeping doors)
      // is a plain toggle: click a shut door to open it, click the open leaf to
      // close it. It must not raise an action menu for something this simple.
      if (!target) {
        const nextAction = state.open ? 'close' : 'open';
        sfx.playToggle(nextAction === 'open');
        propsRef.current.onDoorAction?.(id, nextAction);
        propsRef.current.onWalkHint?.(
          `${nextAction === 'open' ? 'Opened' : 'Closed'} ${
            state.label ?? 'the door'
          }.`
        );
        return;
      }

      if (!state.open) {
        sfx.playToggle(true);
        // Offline-safe: the app applies this locally when the socket is down and
        // reconciles with the authority on reconnect.
        propsRef.current.onDoorAction?.(id, 'open');
      }

      av.portalCooldown = Math.max(av.portalCooldown, 0.9);
      releaseCursorForModal();
      if (target.location === 'hallway') {
        propsRef.current.onChangeLocation('hallway');
        return;
      }
      if (target.location === 'room') {
        if (target.roomNumber) propsRef.current.onEnterSuiteFromHallway(target.roomNumber);
        return;
      }
      propsRef.current.onChangeLocation(target.location as WorldLocation);
    }

    /**
     * Walk to a door using the universal pipeline, then use it.
     *
     * The leaf centre comes from the built group, so the same id resolves to
     * the corridor leaf in the hallway and the in-room leaf in a suite. The
     * approach is sampled against the live collision map by the shared domain,
     * and works in both Isometric and Third-Person views.
     */
    function walkToDoor(id: string) {
      const rig = doorRigsHere().find((entry) => entry.id === id);
      if (!rig) return;
      const state = doorRecord(id);
      const range = state?.range ?? rig.interaction.range;
      const leaf = new THREE.Vector3();
      rig.group.getWorldPosition(leaf);
      beginInteraction({
        id,
        kind: 'door',
        label: state?.label ?? (rig.group.userData.doorStyle as string) ?? 'Door',
        x: leaf.x,
        z: leaf.z,
        approach: { x: rig.interaction.x, z: rig.interaction.z },
        range,
        run: () => activateDoor(id),
      });
    }

    // Reveal one door's state on every rig in the current interior. The leaf
    // animation is owned by the rig; the record is owned by the server.
    function syncDoorRigs() {
      const states = doorStatesNow();
      for (const rig of doorRigsHere()) {
        const state = states[rig.id];
        if (!state) continue;
        rig.setState(state.open, state.locked);
      }
    }

    function checkWalkableForLoc(x: number, z: number, loc: WorldLocation, list: PlacedItem[]) {
      if (loc === 'world') {
        return isMainWorldPosWalkable(
          x,
          z,
          mainWorld.obstacles,
          0.28,
          propsRef.current.mainDoorUnlocked
        );
      }
      if (loc === 'lobby') return lobbyHandles.isWalkable(x, z);
      if (loc === 'hallway') return hallwayHandles.isWalkable(x, z);
      if (loc === 'airport') return airportHandles.isWalkable(x, z);
      if (loc === 'clothing_store') return clothingStoreHandles.isWalkable(x, z);
      const amenity = amenityIdFor(loc);
      if (amenity) return amenities[amenity].isWalkable(x, z);
      if (loc === 'boutique') return boutiqueHandles.isWalkable(x, z);
      if (loc === 'rooftop') return rooftopHandles.isWalkable(x, z);
      // Door states are authoritative for collision too: a shut suite door or
      // bathroom door blocks its own opening until it is opened.
      const suiteOpen = doorIsOpen(suiteDoorId(activeRoomNumber()));
      const bathOpen = doorIsOpen(bathroomDoorId(activeRoomNumber()));
      return isWorldPosWalkable(x, z, list, 0.25, suiteOpen, bathOpen);
    }

    /** Set a collision-aware click-to-walk route for any hotel interior. */
    function setInteriorWalkPath(target: { x: number; z: number }, loc = propsRef.current.location): boolean {
      const av = handles.avatarState;
      const path = findInteriorPath(
        { x: av.x, z: av.z },
        target,
        (x: number, z: number) => checkWalkableForLoc(x, z, loc, propsRef.current.items),
        { step: 0.4, snapRadius: 2.4 }
      );
      if (path.length === 0) {
        av.path = [];
        if (Math.hypot(av.x - target.x, av.z - target.z) > 0.45) {
          propsRef.current.onWalkHint?.('That spot is blocked or unreachable. Choose a clear route.');
          propsRef.current.onEmoteChange('idle');
        }
        return false;
      }
      av.path = path;
      return true;
    }

    // Dev-only probe for `?dev=qa-doorway`: reads the live avatar and the
    // same walkability function movement uses, and can place a body for a
    // scripted test. It is never installed outside the QA capture URL.
    const qaWindow = window as Window & { __loftlife_qa_view?: Record<string, unknown> };
    if (captureParams?.get('dev') === 'capture-interior') {
      // Still-camera probe for the Floor 1 visual QA pass: frame any view,
      // render it and return the PNG without the slow browser screenshot path.
      (window as Window & { __loftlife_capture?: Record<string, unknown> }).__loftlife_capture = {
        setCamera(view: { pos: [number, number, number]; target: [number, number, number] } | null) {
          qaCamera = view
            ? { pos: new THREE.Vector3(...view.pos), target: new THREE.Vector3(...view.target) }
            : null;
        },
        setPose(x: number, z: number, yaw?: number) {
          const av = handles.avatarState;
          av.x = x;
          av.z = z;
          if (typeof yaw === 'number') av.yaw = yaw;
          av.path = [];
        },
        clearCamera() {
          qaCamera = null;
        },
        openAllDoors() {
          for (const rig of doorRigsHere()) rig.setState(true, false, true);
        },
        openDoor(id: string) {
          activateDoor(id);
        },
        doors() {
          return doorRigsHere().map((rig) => ({ id: rig.id, open: rig.isOpen() }));
        },
        canStand(x: number, z: number) {
          return checkWalkableForLoc(x, z, propsRef.current.location, propsRef.current.items);
        },
        get location() {
          return propsRef.current.location;
        },
        get ready() {
          return (window as Window & { __LOFTLIFE_INTERIOR_CAPTURE_READY__?: boolean }).__LOFTLIFE_INTERIOR_CAPTURE_READY__ === true;
        },
        png() {
          drawFrame();
          return renderer.domElement.toDataURL('image/png');
        },
      };
    }
    if (
      captureParams?.get('dev') === 'qa-doorway' ||
      captureParams?.get('dev') === 'capture-interior'
    ) {
      qaWindow.__loftlife_qa_view = {
        setCamera(view: { pos: [number, number, number]; target: [number, number, number] } | null) {
          qaCamera = view
            ? { pos: new THREE.Vector3(...view.pos), target: new THREE.Vector3(...view.target) }
            : null;
        },
        get location() {
          return propsRef.current.location;
        },
        get x() {
          return handles.avatarState.x;
        },
        get z() {
          return handles.avatarState.z;
        },
        get yaw() {
          return handles.avatarState.yaw;
        },
        get doors() {
          return doorStatesNow();
        },
        setPose(x: number, z: number, yaw?: number) {
          const av = handles.avatarState;
          av.x = x;
          av.z = z;
          if (typeof yaw === 'number') {
            av.yaw = yaw;
            // Keep the first-person camera behind the avatar, as arrivals do.
            handles.playCam.yaw = yaw + Math.PI;
          }
          av.path = [];
          av.pendingPortal = null;
          av.pendingHallDoor = null;
          av.pendingDoorId = null;
          av.seatedUid = null;
        },
        canStand(x: number, z: number) {
          return checkWalkableForLoc(x, z, propsRef.current.location, propsRef.current.items);
        },
      };
    }

    function findNearestWalkable(
      fromX: number,
      fromZ: number,
      prefX: number,
      prefZ: number,
      loc: WorldLocation,
      list: PlacedItem[]
    ): { x: number; z: number } {
      if (checkWalkableForLoc(prefX, prefZ, loc, list)) {
        return { x: prefX, z: prefZ };
      }
      if (checkWalkableForLoc(fromX, fromZ, loc, list)) {
        return { x: fromX, z: fromZ };
      }
      for (let r = 0.2; r <= 3.6; r += 0.2) {
        let best: { x: number; z: number } | null = null;
        let bestScore = Infinity;
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2;
          const cx = fromX + Math.cos(ang) * r;
          const cz = fromZ + Math.sin(ang) * r;
          if (checkWalkableForLoc(cx, cz, loc, list)) {
            const score = Math.hypot(cx - prefX, cz - prefZ);
            if (score < bestScore) {
              bestScore = score;
              best = { x: cx, z: cz };
            }
          }
        }
        if (best) return best;
      }
      return { x: fromX, z: fromZ };
    }

    function standUpFromSeat() {
      const av = handles.avatarState;
      const curLoc = propsRef.current.location;
      const curList = propsRef.current.items;
      if (av.seatedUid) {
        const pref = av.seatExitPos ?? { x: av.x, z: av.z };
        const safe = findNearestWalkable(av.x, av.z, pref.x, pref.z, curLoc, curList);
        av.x = safe.x;
        av.z = safe.z;
        av.seatedUid = null;
        av.seatExitPos = null;
      }
      av.y = curLoc === 'world' ? getCityGroundY(av.x, av.z) : 0;
      av.seatedKind = 'seat';
    }

    function sitOnSeat(
      uid: string,
      seatPos: { x: number; y: number; z: number },
      facingYaw: number,
      approachPos?: { x: number; z: number },
      kind: 'seat' | 'bed' = 'seat'
    ) {
      const av = handles.avatarState;
      const curLoc = propsRef.current.location;
      const curList = propsRef.current.items;
      const pref =
        approachPos && checkWalkableForLoc(approachPos.x, approachPos.z, curLoc, curList)
          ? approachPos
          : { x: av.x, z: av.z };
      av.seatExitPos = findNearestWalkable(
        seatPos.x,
        seatPos.z,
        pref.x,
        pref.z,
        curLoc,
        curList
      );
      av.path = [];
      av.pendingAction = null;
      av.pendingSeat = null; av.pendingAction = null;
      av.x = seatPos.x;
      av.y = seatPos.y - 0.35;
      av.z = seatPos.z;
      av.yaw = facingYaw;
      av.seatedUid = uid;
      av.seatedKind = kind;
    }

    // ── Universal interaction pipeline ──────────────────────────────────────
    // Every door, seat, lift, counter and future object resolves through these
    // functions. Availability, approach points and seat occupancy come from
    // shared/interactions.mjs; movement uses the same collision predicate and
    // A* as walking. No location branch owns its own seating or door-walk code.

    const isWalkableHere = (x: number, z: number) =>
      checkWalkableForLoc(x, z, propsRef.current.location, propsRef.current.items);

    const seatSpaceId = () => {
      const loc = propsRef.current.location;
      if (loc === 'room') return `suite:${propsRef.current.playerSuiteNumber ?? 'own'}`;
      if (loc === 'resident_room') {
        return `suite:${propsRef.current.activeResident?.roomNumber ?? 'guest'}`;
      }
      return loc;
    };

    const seatRoomId = (): string | null => {
      const loc = propsRef.current.location;
      if (loc === 'room') return propsRef.current.playerSuiteNumber ?? null;
      if (loc === 'resident_room') return propsRef.current.activeResident?.roomNumber ?? null;
      return null;
    };

    /** Authoritative poses of every other player in the shared space. */
    const occupancyPlayers = () =>
      (propsRef.current.remotePlayers ?? []).map((player) => ({
        connId: player.connId,
        userId: player.userId,
        name: player.name || player.handle,
        x: player.x,
        z: player.z,
        location: player.location,
        room: (player as { room?: string | null }).room ?? null,
      }));

    const seatAnimationFor = (kind: InteractionKind): 'sit' | 'lie' =>
      kind === 'bed' ? 'lie' : 'sit';

    const seatTarget = (
      seat: {
        id: string;
        label: string;
        seatPos: { x: number; y: number; z: number };
        approachPos: { x: number; z: number };
        facingYaw: number;
      },
      kind: InteractionKind = 'seat',
      options: { animation?: 'sit' | 'lie'; range?: number; cooldownMs?: number } = {}
    ): InteractionTarget => ({
      id: seat.id,
      kind,
      label: seat.label,
      x: seat.seatPos.x,
      z: seat.seatPos.z,
      approach: seat.approachPos,
      range: interactionRange(kind, options.range),
      animation: options.animation ?? seatAnimationFor(kind),
      cooldownMs: options.cooldownMs,
      seat: {
        seatPos: seat.seatPos,
        approachPos: seat.approachPos,
        facingYaw: seat.facingYaw,
      },
      run: () => {},
    });

    /**
     * Every seat point one placed asset provides.
     *
     * The asset's definition is the source of truth: a Cloud Sofa yields two
     * targets, a bed one lying target. Ids are unique per cushion
     * (`uid::left`), so occupancy, "stand up from the seat I am on" and the
     * pending-action pipeline all work for multi-seat furniture without a
     * second code path. Single-seat items keep their old item uid.
     */
    function itemSeatTargets(item: PlacedItem): InteractionTarget[] {
      const cat = getCatalogItem(item.catalogId);
      if (!cat?.sittable) return [];
      const infos = getSeatWorldInfos(item);
      if (infos.length === 0) return [];
      const definition = assetInteractionFor(item.catalogId, {
        sittable: cat.sittable,
        seatOffset: cat.seatOffset,
        seatApproach: cat.seatApproach,
      }) as {
        kind: string;
        animation: string;
        range: number;
        cooldownMs: number;
      } | null;
      const kind: InteractionKind = definition?.kind === 'bed' ? 'bed' : 'seat';
      return infos.map((info, index) =>
        seatTarget(
          {
            id: furnitureSeatId(item.uid, info.slot, infos.length),
            label:
              infos.length > 1
                ? `${cat.name} · Seat ${index + 1}`
                : cat.name,
            ...info,
          },
          kind,
          {
            animation: definition?.animation === 'lie' || info.animation === 'lie' ? 'lie' : 'sit',
            range: definition?.range,
            cooldownMs: definition?.cooldownMs,
          }
        )
      );
    }

    /** Every seat in the current space, from the builders' real geometry. */
    function seatTargetsNow(): InteractionTarget[] {
      const loc = propsRef.current.location;
      if (loc === 'world') return mainWorld.seats.map((seat) => seatTarget(seat));
      if (loc === 'lobby') return lobbyHandles.seats.map((seat) => seatTarget(seat));
      const amenity = amenityIdFor(loc);
      if (amenity) return amenities[amenity].seats.map((seat) => seatTarget(seat));
      if (loc === 'airport') return airportHandles.seats.map((seat) => seatTarget(seat));
      if (loc === 'room' || loc === 'resident_room') {
        return propsRef.current.items.flatMap((item) => itemSeatTargets(item));
      }
      return [];
    }

    /** The shared registry is the only lookup for "what did I just click". */
    function seatRegistryNow() {
      return createInteractionRegistry(
        seatTargetsNow().map((target) => ({
          id: target.id,
          kind: target.kind,
          label: target.label,
          location: propsRef.current.location,
          position: { x: target.x, z: target.z },
          approach: target.approach ?? null,
          range: target.range,
          seat: target.seat ?? null,
          data: target,
        }))
      );
    }

    function seatNearPoint(point: { x: number; z: number }, maxDistance = 1.4) {
      const hit = seatRegistryNow().nearest(point, { maxDistance });
      return hit ? (hit.target.data as InteractionTarget) : null;
    }

    function seatById(id: string | undefined | null) {
      if (!id) return null;
      return seatTargetsNow().find((target) => target.id === id) ?? null;
    }

    /** Nearest seat within E range; ties resolve to the closest, never seat[0]. */
    function nearestSeatIn<
      T extends {
        id: string;
        label: string;
        seatPos: { x: number; y: number; z: number };
        approachPos: { x: number; z: number };
        facingYaw: number;
      }
    >(seats: readonly T[], maxDistance: number): T | null {
      const av = handles.avatarState;
      let best: T | null = null;
      let bestDistance = maxDistance;
      for (const seat of seats) {
        const distance = Math.hypot(av.x - seat.seatPos.x, av.z - seat.seatPos.z);
        if (distance >= bestDistance) continue;
        best = seat;
        bestDistance = distance;
      }
      return best;
    }

    /** Occupant of one seat, resolved from authoritative player poses. */
    function seatOccupant(id: string) {
      const target = seatById(id);
      if (!target?.seat) return null;
      const occupied = occupiedSeatKeys(
        [{ id: target.id, seatPos: target.seat.seatPos }],
        occupancyPlayers(),
        {
          spaceId: seatSpaceId(),
          location: propsRef.current.location,
          room: seatRoomId(),
        }
      );
      return occupied.get(seatKey(seatSpaceId(), target.id)) ?? null;
    }

    /** Drop every pending command before a new one starts. */
    function cancelInteraction() {
      const av = handles.avatarState;
      av.path = [];
      av.pendingAction = null;
      av.pendingDoorId = null;
      av.pendingSeat = null; av.pendingAction = null;
      av.pendingPortal = null;
      av.pendingHallDoor = null;
      av.pendingNpcId = null;
    }

    /**
     * Is the clicked object actually visible from the camera?
     *
     * The click dispatch raycasts only the interactive groups, so a wall, floor
     * slab or closed door between the camera and a seat used to be invisible to
     * it: the ray passed straight through and the avatar walked to a seat in the
     * next room. This re-projects the object's own point onto the camera ray and
     * checks the real scene for a closer visible solid. Geometry that belongs to
     * the target (its cushion, its leaf) sits at the same distance and passes;
     * a wall in front is nearer and blocks. Hover and keyboard paths are
     * unaffected: E already requires the player to stand next to the object.
     */
    function interactionVisibleFromCamera(target: InteractionTarget): boolean {
      const point = new THREE.Vector3(
        target.seat?.seatPos.x ?? target.x,
        target.seat ? target.seat.seatPos.y + 0.35 : 1.1,
        target.seat?.seatPos.z ?? target.z
      );
      camera.updateMatrixWorld();
      // Behind the camera: the dispatch could not have picked it, so leave the
      // decision to the existing range checks rather than guessing here.
      const view = point.clone().applyMatrix4(camera.matrixWorldInverse);
      if (view.z > -0.05) return true;
      const intendedDistance = camera.position.distanceTo(point);
      if (!Number.isFinite(intendedDistance) || intendedDistance < 0.05) return true;

      const projected = point.clone().project(camera);
      const savedX = pointerNDC.x;
      const savedY = pointerNDC.y;
      const savedFar = raycaster.far;
      pointerNDC.set(projected.x, projected.y);
      raycaster.setFromCamera(pointerNDC, camera);
      raycaster.far = intendedDistance + 1.0;
      const hits = raycaster.intersectObjects(scene.children, true);
      raycaster.far = savedFar;
      pointerNDC.set(savedX, savedY);

      for (const hit of hits) {
        const object = hit.object;
        if (object.userData?.interactionEffect === true) continue;
        if (isWithinObject(object, avatarRig.root)) continue;
        if (!isVisiblyAttached(object)) continue;
        return !targetOccluded(intendedDistance, hit.distance);
      }
      return true;
    }

    /** True when an object and every ancestor is visible (cutaway walls are not). */
    function isVisiblyAttached(object: THREE.Object3D | null): boolean {
      let current: THREE.Object3D | null = object;
      while (current) {
        if (!current.visible) return false;
        current = current.parent;
      }
      return true;
    }

    function isWithinObject(object: THREE.Object3D | null, root: THREE.Object3D): boolean {
      let current: THREE.Object3D | null = object;
      while (current) {
        if (current === root) return true;
        current = current.parent;
      }
      return false;
    }

    /**
     * The universal click/tap/E entry point.
     *
     * Click and tap always walk to a collision-checked approach point first and
     * run on arrival. E (`direct`) only acts when the player is already inside
     * the object's interaction range, matching the keyboard contract. Seats are
     * checked against the shared occupancy rule before any movement starts.
     */
    function beginInteraction(
      target: InteractionTarget,
      options: { direct?: boolean } = {}
    ): boolean {
      const av = handles.avatarState;
      const now = performance.now();
      if (propsRef.current.modalOpen) return false;
      const loc = propsRef.current.location;
      if (loc === 'room' && propsRef.current.mode === 'edit') return false;
      if (target.seat && av.seatedUid === target.id) {
        // Using the seat you are already on stands you up.
        standUpFromSeat();
        propsRef.current.onEmoteChange('idle');
        propsRef.current.onWalkHint?.('Stood up.');
        sfx.playClick();
        return true;
      }
      if (target.seat && av.seatedUid) {
        // Another seat: stand first, then plan the walk from a walkable point.
        standUpFromSeat();
        propsRef.current.onEmoteChange('idle');
      }
      if (!target.seat && av.seatedUid) {
        // Doors, lifts and counters are used standing up.
        standUpFromSeat();
        propsRef.current.onEmoteChange('idle');
      }
      if (
        !options.direct &&
        av.lastInteractionId === target.id &&
        !interactionAllowed(
          av.lastInteractionAt,
          now,
          Math.max(INTERACTION_DEBOUNCE_MS, target.cooldownMs ?? 0)
        )
      ) {
        return true;
      }
      // A click never reaches an object through a wall, floor or closed door.
      // The check runs before any movement or occupancy hint so a blocked click
      // is a no-op with a reason, not a walk to the far side of the geometry.
      if (!options.direct && !interactionVisibleFromCamera(target)) {
        sfx.playRemove();
        propsRef.current.onWalkHint?.(
          interactionReasonText('unreachable', target.label)
        );
        return true;
      }

      const range = interactionRange(target.kind, target.range);
      let approach = target.approach ?? null;
      let resolved = target;

      if (resolved.seat) {
        const plan = planSeatInteraction({
          seat: {
            id: resolved.id,
            label: resolved.label,
            kind: resolved.kind,
            seatPos: resolved.seat.seatPos,
            approachPos: resolved.seat.approachPos,
            facingYaw: resolved.seat.facingYaw,
          },
          player: { x: av.x, z: av.z },
          players: occupancyPlayers(),
          spaceId: seatSpaceId(),
          location: loc,
          room: seatRoomId(),
          isWalkable: isWalkableHere,
          range,
        });
        if (plan.status !== 'available') {
          sfx.playRemove();
          propsRef.current.onWalkHint?.(interactionReasonText(plan.status, resolved.label));
          return true;
        }
        approach = plan.approach ?? approach;
        resolved = {
          ...resolved,
          approach,
          seat: { ...resolved.seat, facingYaw: plan.facingYaw },
        };
      } else {
        // A builder stand point is a hint: furniture can be placed over it. If
        // it is no longer walkable, re-sample around the object.
        let reachable = false;
        if (approach) {
          try {
            reachable = Boolean(isWalkableHere(approach.x, approach.z));
          } catch {
            reachable = false;
          }
        }
        if (!reachable) {
          const resolvedPoint = resolveApproach({
            center: { x: resolved.x, z: resolved.z },
            player: { x: av.x, z: av.z },
            preferred: approach,
            isWalkable: isWalkableHere,
            range,
          });
          approach = resolvedPoint ? { x: resolvedPoint.x, z: resolvedPoint.z } : null;
        }
      }

      const perform = () => {
        av.lastInteractionId = resolved.id;
        av.lastInteractionAt = performance.now();
        if (resolved.seat) {
          const pose = resolved.animation ?? seatAnimationFor(resolved.kind);
          sitOnSeat(
            resolved.id,
            resolved.seat.seatPos,
            resolved.seat.facingYaw,
            resolved.approach ?? resolved.seat.approachPos,
            pose === 'lie' ? 'bed' : 'seat'
          );
          propsRef.current.onEmoteChange(pose);
          sfx.playClick();
          return;
        }
        resolved.run();
      };

      const nearTarget = Math.hypot(av.x - resolved.x, av.z - resolved.z) <= range;
      if (options.direct) {
        if (!nearTarget) return false;
        cancelInteraction();
        perform();
        return true;
      }

      if (!approach) {
        sfx.playRemove();
        propsRef.current.onWalkHint?.(interactionReasonText('unreachable', resolved.label));
        return true;
      }
      const distanceToApproach = Math.hypot(av.x - approach.x, av.z - approach.z);
      if (distanceToApproach <= ARRIVAL_RADIUS) {
        cancelInteraction();
        perform();
        return true;
      }
      if (Math.hypot(av.x - resolved.x, av.z - resolved.z) <= Math.min(range, 1.1)) {
        cancelInteraction();
        perform();
        return true;
      }

      const path =
        loc === 'world'
          ? buildPlazaPath(av.x, av.z, approach.x, approach.z)
          : findInteriorPath(
              { x: av.x, z: av.z },
              approach,
              isWalkableHere,
              { step: 0.4, snapRadius: 2.4 }
            );
      if (path.length === 0) {
        if (distanceToApproach <= 0.85) {
          cancelInteraction();
          perform();
          return true;
        }
        cancelInteraction();
        propsRef.current.onWalkHint?.(
          interactionReasonText('unreachable', resolved.label)
        );
        propsRef.current.onEmoteChange('idle');
        return true;
      }

      cancelInteraction();
      av.path = path;
      // Seats have no pre-built run function: their sit/lie pose is composed in
      // `perform`, so the pending action must carry that closure, not the
      // target's placeholder.
      av.pendingAction = { ...resolved, approach, at: now, run: perform };
      av.lastInteractionId = resolved.id;
      av.lastInteractionAt = now;
      propsRef.current.onEmoteChange('walk');
      propsRef.current.onWalkHint?.(`Walking to ${resolved.label}…`);
      sfx.playClick();
      return true;
    }

    /**
     * Use an anchor: show its hint and, at a real serving point, apply a meal
     * or drink to the live vitals store. The garden terrace counters, the sky
     * bar and the rooftop pool bar are the places hunger and thirst recover.
     */
    function useAnchor(anchor: {
      id?: string;
      serves?: 'meal' | 'drink' | 'both';
      opens?: 'clothing' | 'furniture';
      /** Marketplace destination: using the frontage enters that shell. */
      enters?: string | null;
      doorId?: string | null;
      hint: string;
    }) {
      // A designed entrance is a real transition: the room is a separate shell,
      // entered at that door's own inside point and left back through it.
      if (anchor.enters) {
        propsRef.current.onEnterShell?.(anchor.enters, anchor.doorId ?? null);
        return;
      }
      releaseCursorForModal();
      // Reception is the in-world check-out: players spawn already checked in.
      if (anchor.id === 'lobby-reception') {
        propsRef.current.onCheckOut?.();
        return;
      }
      sfx.playClick();
      propsRef.current.onWalkHint?.(anchor.hint);
      if (anchor.serves) playerVitals.serve(anchor.serves);
      if (anchor.opens === 'clothing') propsRef.current.onOpenClothingStore();
      if (anchor.opens === 'furniture') propsRef.current.onOpenFurnitureShop?.();
    }

    /**
     * Contextual anchors: mirrors, closets, counters, cafés, check-in desks,
     * fitting rooms and merchandise. Each one is plain registry data with a
     * range and an action, so clicking it uses the same walk-then-run pipeline
     * as a door or a chair. New objects add an entry here, never a new control.
     */
    function anchorTargetsNow(): InteractionTarget[] {
      const loc = propsRef.current.location;
      const targets: InteractionTarget[] = [];
      const add = (
        id: string,
        label: string,
        x: number,
        z: number,
        run: () => void,
        range = 2.4
      ) => {
        targets.push({ id, kind: 'anchor', label, x, z, range, run });
      };

      if (loc === 'room') {
        add(
          'suite:mirror',
          'Bathroom Mirror',
          SUITE_BATHROOM.mirror.x,
          SUITE_BATHROOM.mirror.z,
          () => {
            releaseCursorForModal();
            propsRef.current.onOpenBathroomMirror();
          },
          1.9
        );
        add(
          'suite:closet',
          'Closet',
          4.8,
          5.35,
          () => {
            releaseCursorForModal();
            propsRef.current.onOpenCloset();
          },
          1.9
        );
      }

      // The Meridian lobby's desks, shops and cafés are plan-driven anchors on
      // the lobby handles; without this the reception and concierge never
      // produced a prompt.
      if (loc === 'lobby') {
        for (const anchor of lobbyHandles.anchors) {
          add(anchor.id, anchor.label, anchor.x, anchor.z, () => useAnchor(anchor), anchor.range);
        }
      }

      const amenity = amenityIdFor(loc);
      if (amenity) {
        const interior = amenities[amenity];
        for (const anchor of interior.anchors) {
          add(anchor.id, anchor.label, anchor.x, anchor.z, () => useAnchor(anchor), anchor.range);
        }
        // The amenity doorway is a portal, not a door rig: clicking it must
        // leave the room the same way walking through the threshold does.
        add(
          `${amenity}:exit`,
          interior.exitTo === 'lobby' ? 'Return to the Hotel Lobby' : 'Return to the Casino Floor',
          interior.entrancePos.x,
          interior.entrancePos.z - 1.2,
          () => {
            sfx.playToggle(true);
            propsRef.current.onChangeLocation(interior.exitTo);
          },
          2.2
        );
      }

      if (loc === 'boutique') {
        add(
          'boutique:checkout',
          'Boutique Collection',
          boutiqueHandles.checkoutPos.x,
          boutiqueHandles.checkoutPos.z,
          () => {
            releaseCursorForModal();
            sfx.playClick();
            propsRef.current.onOpenClothingStore();
          },
          2.6
        );
        add(
          'boutique:gifts',
          'Hotel Gifts',
          boutiqueHandles.giftPos.x,
          boutiqueHandles.giftPos.z,
          () =>
            propsRef.current.onWalkHint?.(
              'Loft Boutique · Mugs, postcards, snow globes and hotel gifts — pay at the counter'
            ),
          2.4
        );
        add(
          'boutique:fitting',
          'Fitting Room',
          boutiqueHandles.fittingPos.x,
          boutiqueHandles.fittingPos.z,
          () =>
            propsRef.current.onWalkHint?.(
              'Fitting room · Purchase first, then change outfits at your home closet'
            ),
          2.2
        );
        add(
          'boutique:mirror',
          'Boutique Mirror',
          boutiqueHandles.mirrorPos.x,
          boutiqueHandles.mirrorPos.z,
          () =>
            propsRef.current.onWalkHint?.('Full-length mirror · Outfits are changed at your home closet'),
          2.2
        );
        add(
          'boutique:exit',
          'Return to the Hotel Lobby',
          boutiqueHandles.entrancePos.x,
          boutiqueHandles.entrancePos.z - 1.4,
          () => {
            sfx.playToggle(true);
            propsRef.current.onChangeLocation('lobby');
          },
          2.2
        );
      }

      if (loc === 'airport') {
        add(
          'airport:check-in',
          'Check-In Desk',
          airportHandles.checkInPos.x,
          airportHandles.checkInPos.z,
          () => {
            releaseCursorForModal();
            sfx.playClick();
            propsRef.current.onOpenAirportDeparture();
          },
          3.2
        );
        add(
          'airport:gate',
          'Departure Gate',
          airportHandles.gatePos.x,
          airportHandles.gatePos.z,
          () => {
            releaseCursorForModal();
            sfx.playClick();
            propsRef.current.onOpenAirportDeparture();
          },
          3.2
        );
        add(
          'airport:baggage',
          'Baggage Carousel',
          airportHandles.baggagePos.x,
          airportHandles.baggagePos.z,
          () => {
            sfx.playToggle(true);
            propsRef.current.onWalkHint?.(
              'Baggage carousel 1 · Your bag will arrive on the next belt loop'
            );
          },
          3.0
        );
        add(
          'airport:cafe',
          'Airport Café',
          airportHandles.cafePos.x,
          airportHandles.cafePos.z,
          () => propsRef.current.onWalkHint?.('Coffee, pastries and a seat with a view of the apron.'),
          2.6
        );
        add(
          'airport:transport',
          'Ground Transport',
          airportHandles.transportPos.x,
          airportHandles.transportPos.z,
          () => propsRef.current.onWalkHint?.('Taxis and the LoftLine stop outside Arrivals.'),
          2.6
        );
        add(
          'airport:exit',
          'Exit to City · Airport Drop-off',
          airportHandles.entrancePos.x,
          airportHandles.entrancePos.z,
          () => {
            sfx.playToggle(true);
            citySpawnTargetRef.current = {
              x: CITY_LAYOUT.airportDoorPos.x,
              z: CITY_LAYOUT.airportDoorPos.z - 3.4,
            };
            cityArrivalViewRef.current = 'airport';
            propsRef.current.onChangeLocation('world');
          },
          2.4
        );
      }

      if (loc === 'clothing_store') {
        add(
          'store:checkout',
          'Threads Collection',
          clothingStoreHandles.checkoutPos.x,
          clothingStoreHandles.checkoutPos.z,
          () => {
            releaseCursorForModal();
            sfx.playClick();
            propsRef.current.onOpenClothingStore();
          },
          2.6
        );
        add(
          'store:fitting',
          'Fitting Room',
          clothingStoreHandles.fittingPos.x,
          clothingStoreHandles.fittingPos.z,
          () =>
            propsRef.current.onWalkHint?.(
              'Fitting room · Purchase first, then change outfits at your home closet'
            ),
          2.2
        );
        add(
          'store:mirror',
          'Store Mirror',
          clothingStoreHandles.mirrorPos.x,
          clothingStoreHandles.mirrorPos.z,
          () =>
            propsRef.current.onWalkHint?.('Full-length mirror · Outfits are changed at your home closet'),
          2.2
        );
        add(
          'store:exit',
          'Exit to the City',
          clothingStoreHandles.entrancePos.x,
          clothingStoreHandles.entrancePos.z,
          () => {
            sfx.playToggle(true);
            citySpawnTargetRef.current = {
              x: CITY_LAYOUT.clothingStoreDoorPos.x,
              z: CITY_LAYOUT.clothingStoreDoorPos.z + 3.4,
            };
            cityArrivalViewRef.current = 'store';
            propsRef.current.onChangeLocation('world');
          },
          2.4
        );
      }

      return targets;
    }

    /**
     * Click a counter, mirror or merchandise display. The ray has already been
     * built by the pointer handler; anchors are picked by ray proximity so an
     * anchor still works when its decoration is grouped deep inside a builder.
     */
    function tapAnchorAlongRay(): boolean {
      const targets = anchorTargetsNow();
      if (targets.length === 0) return false;
      const point = new THREE.Vector3();
      let best: InteractionTarget | null = null;
      let bestDistance = 1.0;
      for (const target of targets) {
        point.set(target.x, 1.05, target.z);
        const distance = raycaster.ray.distanceToPoint(point);
        if (distance >= bestDistance) continue;
        bestDistance = distance;
        best = target;
      }
      return best ? beginInteraction(best) : false;
    }

    handles.standUp = standUpFromSeat;
    handles.ensureUnstuck = () => {
      const av = handles.avatarState;
      const curLoc = propsRef.current.location;
      const curList = propsRef.current.items;
      if (!av.seatedUid && !checkWalkableForLoc(av.x, av.z, curLoc, curList)) {
        const safe = findNearestWalkable(av.x, av.z, av.x, av.z, curLoc, curList);
        av.x = safe.x;
        av.z = safe.z;
      }
    };

    // Unified proximity action evaluation (runs in Isometric Walk & Play View!)
    let lastPrompt: string | null = null;
    // Phones have no E key, so contextual actions are tapped and the prompt says so.
    const actionLabel = (text: string) =>
      propsRef.current.isTouch ? `Tap · ${text}` : `Press E · ${text}`;
    function getNearbyAction(): { label: string; execute: () => void } | null {
      const {
        location: loc,
        mode: curMode,
        items: list,
        roomDoorUnlocked: suiteUnlocked,
        mainDoorUnlocked: hotelDoorUnlocked,
        activeResident: resident,
      } = propsRef.current;

      if (propsRef.current.modalOpen) return null;
      if (loc === 'room' && curMode === 'edit') return null;

      const av = handles.avatarState;
      const mediaSpaceNow = () => {
        if (loc === 'room') {
          const worldId = propsRef.current.mediaWorldId;
          return worldId ? `world:${worldId}` : `suite:${propsRef.current.playerSuiteNumber}`;
        }
        if (loc === 'resident_room') return `suite:${resident?.roomNumber ?? ''}`;
        if (loc === 'lobby') return 'lobby';
        if (loc === 'airport') return 'airport';
        if (loc === 'world') {
          const venue = findCityVenueAt(av.x, av.z);
          return venue ? `venue:${venue}` : null;
        }
        return null;
      };
      const considerMedia = () => {
        const spaceId = mediaSpaceNow();
        if (!spaceId) return null;
        const hit = findMediaPrompt(av.x, av.z, spaceId);
        if (!hit) return null;
        return {
          label: actionLabel(hit.prompt),
          execute: () => {
            releaseCursorForModal();
            sfx.playClick();
            propsRef.current.onOpenMedia?.(hit);
          },
        };
      };

      // Riding: the only contextual action is stepping off at the next stop.
      if (propsRef.current.ridingVehicle) {
        return {
          label: actionLabel(`Step off ${propsRef.current.ridingLabel ?? 'the LoftLine'}`),
          execute: () => {
            sfx.playClick();
            propsRef.current.onExitTransit?.();
          },
        };
      }

      if (av.seatedUid) {
        return {
          label: actionLabel('Stand Up'),
          execute: () => {
            standUpFromSeat();
            propsRef.current.onEmoteChange('idle');
            sfx.playClick();
          },
        };
      }

      // 1. Inside Player Suite, Guest Room, or Resident Suite
      if (loc === 'room' || loc === 'resident_room') {
        if (loc === 'room' && Math.hypot(av.x - SUITE_BATHROOM.mirror.x, av.z - SUITE_BATHROOM.mirror.z) < 1.75) {
          return { label: actionLabel('Use Bathroom Mirror'), execute: () => { releaseCursorForModal(); propsRef.current.onOpenBathroomMirror(); } };
        }
        if (loc === 'room' && Math.hypot(av.x - 4.8, av.z - 5.35) < 1.75) {
          return { label: actionLabel('Open Closet'), execute: () => { releaseCursorForModal(); propsRef.current.onOpenCloset(); } };
        }
        // Every doorway in the suite (entry and bathroom) uses the universal
        // menu. The prompt only exists inside the door's interaction range.
        const nearbyDoor = doorNearby({ x: av.x, z: av.z });
        if (nearbyDoor) return doorPromptFor(nearbyDoor);

        if (
          loc === 'resident_room' &&
          resident &&
          Math.hypot(av.x - RESIDENT_NPC_POS.x, av.z - RESIDENT_NPC_POS.z) < 2.2
        ) {
          return {
            label: actionLabel(`Talk to ${resident.name}`),
            execute: () => {
              av.residentGreetTimer = 4.0;
              propsRef.current.onEmoteChange('wave');
              propsRef.current.onNpcChat?.(resident.name, resident.greeting);
              sfx.playEmote();
            },
          };
        }

        let bestDist = 1.25;
        let bestItem: PlacedItem | null = null;
        for (const it of list) {
          const cat = getCatalogItem(it.catalogId);
          if (!cat || (!cat.interactive && !cat.sittable)) continue;
          const [ew, ed] = getEffectiveSize(it.catalogId, it.rot);
          const minX = -GRID_SIZE / 2 + it.gx;
          const maxX = -GRID_SIZE / 2 + it.gx + ew;
          const minZ = -GRID_SIZE / 2 + it.gz;
          const maxZ = -GRID_SIZE / 2 + it.gz + ed;
          const cx = Math.max(minX, Math.min(av.x, maxX));
          const cz = Math.max(minZ, Math.min(av.z, maxZ));
          const dist = Math.hypot(av.x - cx, av.z - cz);
          if (dist < bestDist) {
            bestDist = dist;
            bestItem = it;
          }
        }
        if (bestItem) {
          const cat = getCatalogItem(bestItem.catalogId)!;
          if (cat.interactive) {
            const mediaKind = mediaKindForCatalog(bestItem.catalogId);
            if (mediaKind) {
              const spaceId = mediaSpaceNow();
              const deviceId = spaceId ? deviceIdForPlacement(spaceId, bestItem.catalogId, bestItem.uid) : null;
              const prompt = mediaPromptForKind(mediaKind);
              if (spaceId && deviceId && prompt) {
                return {
                  label: actionLabel(prompt),
                  execute: () => {
                    releaseCursorForModal();
                    sfx.playClick();
                    propsRef.current.onOpenMedia?.({
                      deviceId,
                      spaceId,
                      kind: mediaKind,
                      prompt,
                      label: cat.name,
                    });
                  },
                };
              }
            }
            return { label: actionLabel((bestItem.active ? 'Turn Off ' : 'Turn On ') + cat.name), execute: () => {
              if (loc === 'room') {
                sfx.playToggle(true); propsRef.current.onToggleInteractive(bestItem!.uid); propsRef.current.onWalkHint?.(cat.name + (bestItem!.active ? ' turned off' : ' turned on'));
              } else { propsRef.current.onWalkHint?.((resident?.name || 'Resident') + "'s " + cat.name); }
            }};
          }
          if (cat.sittable) {
            const seatTargets = itemSeatTargets(bestItem);
            if (seatTargets.length > 0) {
              const av = handles.avatarState;
              // A multi-seat sofa offers the nearest free cushion; only when
              // every point is taken does the prompt read as occupied.
              let chosen: InteractionTarget | null = null;
              let bestDistance = Infinity;
              for (const candidate of seatTargets) {
                if (seatOccupant(candidate.id)) continue;
                const distance = Math.hypot(av.x - candidate.x, av.z - candidate.z);
                if (distance < bestDistance) {
                  bestDistance = distance;
                  chosen = candidate;
                }
              }
              if (!chosen) {
                return {
                  label: actionLabel(`${cat.name} · Occupied`),
                  execute: () =>
                    propsRef.current.onWalkHint?.(interactionReasonText('occupied', cat.name)),
                };
              }
              const isBed = (chosen.animation ?? 'sit') === 'lie';
              return {
                label: actionLabel((isBed ? 'Lie Down on ' : 'Sit on ') + cat.name),
                execute: () => {
                  beginInteraction(chosen!, { direct: true });
                },
              };
            }
          }
        }
        return null;
      }

      // Every modelled lift bank answers, on every floor that has one: the
      // lobby's six banks, the B1 marketplace and the Level 2 floor included.
      const liftPrompt = (
        banks: readonly { pos: { x: number; z: number } }[] | undefined,
        range: number
      ) => {
        if (!banks?.some((bank) => Math.hypot(av.x - bank.pos.x, av.z - bank.pos.z) < range)) return null;
        return {
          label: actionLabel('Ride Elevator'),
          execute: () => {
            releaseCursorForModal();
            sfx.playElevatorDing();
            propsRef.current.onOpenElevator();
          },
        };
      };

      // Stair landings are checked before the location-specific branches.
      // Every interior used to return from its own branch first, which made
      // the lobby, hallway and rooftop flights unusable even though the unit
      // tests passed.
      for (const point of stairPointsAt(loc)) {
        if (Math.hypot(av.x - point.x, av.z - point.z) < 1.9) {
          return {
            label: actionLabel(
              (point as { kind?: string }).kind === 'escalator'
                ? `Ride escalator ${point.direction}`
                : `Take stairs ${point.direction}`
            ),
            execute: () => {
              sfx.playToggle(true);
              propsRef.current.onUseStairs?.(point.direction);
            },
          };
        }
      }

      // 2. Inside Hotel Hallway (Floors 2, 3, 4)
      if (loc === 'hallway') {
        if (
          hallwayHandles.elevators.some(
            (bank) => Math.hypot(av.x - bank.pos.x, av.z - bank.pos.z) < 1.95
          )
        ) {
          return {
            label: actionLabel('Ride Elevator'),
            execute: () => {
              releaseCursorForModal();
              sfx.playElevatorDing();
              propsRef.current.onOpenElevator();
            },
          };
        }

        const nearbyHallDoor = doorNearby({ x: av.x, z: av.z });
        if (nearbyHallDoor) return doorPromptFor(nearbyHallDoor);
        return null;
      }

      // 2b. Rooftop pool deck: the lift is the only vertical route, so it must
      // always answer from the arrival mat.
      if (loc === 'rooftop') {
        const roofLift = liftPrompt(
          [{ pos: rooftopHandles.elevatorPos }, ...rooftopHandles.elevators],
          2.4
        );
        if (roofLift) return roofLift;
        const anchor = rooftopHandles.anchors.find(
          (entry) => Math.hypot(av.x - entry.x, av.z - entry.z) < (entry.range ?? 2.2)
        );
        if (anchor) {
          return {
            label: actionLabel(anchor.label),
            execute: () => useAnchor(anchor),
          };
        }
        return null;
      }

      // 3. Inside Main Hotel Lobby
      if (loc === 'lobby') {
        const lobbyLift = liftPrompt(
          [{ pos: lobbyHandles.elevatorPos }, ...lobbyHandles.elevators],
          2.2
        );
        if (lobbyLift) return lobbyLift;
        if (
          Math.hypot(av.x - lobbyHandles.streetDoorPos.x, av.z - lobbyHandles.streetDoorPos.z) <
          1.95
        ) {
          const cityOpen = propsRef.current.cityAccessAllowed !== false;
          return {
            label: cityOpen
              ? actionLabel('Exit to Main City')
              : actionLabel('The City is Under Development'),
            execute: () => {
              if (!cityOpen) {
                propsRef.current.onWalkHint?.(
                  propsRef.current.cityUnderDevelopmentMessage ??
                    'The city will return in a future LoftLife release.'
                );
                return;
              }
              sfx.playToggle(true);
              propsRef.current.onChangeLocation('world');
            },
          };
        }
        const nearbyLobbyDoor = doorNearby({ x: av.x, z: av.z });
        if (nearbyLobbyDoor) return doorPromptFor(nearbyLobbyDoor);
        // Reception, concierge, shops and cafés: the nearest anchor in range.
        let nearestLobbyAnchor: (typeof lobbyHandles.anchors)[number] | null = null;
        let nearestLobbyGap = Infinity;
        for (const anchor of lobbyHandles.anchors) {
          const gap = Math.hypot(av.x - anchor.x, av.z - anchor.z) - (anchor.range ?? 2.6);
          if (gap < 0 && gap < nearestLobbyGap) {
            nearestLobbyAnchor = anchor;
            nearestLobbyGap = gap;
          }
        }
        if (nearestLobbyAnchor) {
          const anchor = nearestLobbyAnchor;
          return { label: actionLabel(anchor.label), execute: () => useAnchor(anchor) };
        }
        for (const npc of lobbyHandles.npcs) {
          if (Math.hypot(av.x - (npc.x + 2.0), av.z - npc.z) < 2.15) {
            return {
              label: actionLabel(`Talk to ${npc.name}`),
              execute: () => {
                npc.greetTimer = 4.0;
                av.yaw = Math.atan2(npc.x - av.x, npc.z - av.z);
                propsRef.current.onEmoteChange('wave');
                propsRef.current.onNpcChat?.(npc.name, npc.greeting);
                sfx.playEmote();
              },
            };
          }
        }
        const lobbySeat = nearestSeatIn(lobbyHandles.seats, 1.95);
        if (lobbySeat) {
          const target = seatTarget(lobbySeat);
          const occupant = seatOccupant(target.id);
          if (occupant) {
            return {
              label: actionLabel(`${lobbySeat.label} · Occupied`),
              execute: () =>
                propsRef.current.onWalkHint?.(
                  interactionReasonText('occupied', lobbySeat.label)
                ),
            };
          }
          return {
            label: actionLabel(`Sit on ${lobbySeat.label}`),
            execute: () => {
              beginInteraction(target, { direct: true });
            },
          };
        }
        return considerMedia();
      }

      // 3a. Casino-resort amenities: gaming floor, food court, public
      // restrooms and offices. Every one shares the AmenityInterior contract,
      // so anchors, seats and the exit behave identically in all four.
      const amenityLoc = amenityIdFor(loc);
      if (amenityLoc) {
        const amenity = amenities[amenityLoc];
        // A designed room entrance outranks everything else that shares the
        // doorway (the lift prompt, kiosks, a neighbour's sign): standing on a
        // shop's threshold must enter that shop.
        const entranceAnchor = amenity.anchors.find(
          (anchor) =>
            Boolean(anchor.enters) &&
            Math.hypot(av.x - anchor.x, av.z - anchor.z) < (anchor.range ?? 2.6)
        );
        if (entranceAnchor) {
          return {
            label: actionLabel(entranceAnchor.label),
            execute: () => useAnchor(entranceAnchor),
          };
        }
        const amenityLift = liftPrompt(amenity.elevators, 2.4);
        if (amenityLift) return amenityLift;
        // Otherwise the nearest anchor in range wins, never the first built: a
        // room's own counter must not lose to a neighbour's.
        let nearestAnchor: (typeof amenity.anchors)[number] | null = null;
        let nearestGap = Infinity;
        for (const anchor of amenity.anchors) {
          const gap = Math.hypot(av.x - anchor.x, av.z - anchor.z) - (anchor.range ?? 2.6);
          if (gap < 0 && gap < nearestGap) {
            nearestGap = gap;
            nearestAnchor = anchor;
          }
        }
        if (nearestAnchor) {
          const anchor = nearestAnchor;
          return {
            label: actionLabel(anchor.label),
            execute: () => useAnchor(anchor),
          };
        }
        const amenitySeat = nearestSeatIn(amenity.seats, 1.9);
        if (amenitySeat) {
          const target = seatTarget(amenitySeat);
          const occupant = seatOccupant(target.id);
          if (occupant) {
            return {
              label: actionLabel(`${amenitySeat.label} · Occupied`),
              execute: () =>
                propsRef.current.onWalkHint?.(
                  interactionReasonText('occupied', amenitySeat.label)
                ),
            };
          }
          return {
            label: actionLabel(`Sit at ${amenitySeat.label}`),
            execute: () => {
              beginInteraction(target, { direct: true });
            },
          };
        }
        if (
          Math.hypot(av.x - amenity.entrancePos.x, av.z - (amenity.entrancePos.z - 1.2)) < 2.2 ||
          (amenity.exitSide === 'west' &&
            av.x < amenity.entrancePos.x + 1.6 &&
            Math.abs(av.z - amenity.entrancePos.z) < 2.2)
        ) {
          return {
            label: actionLabel(
              amenity.exitTo === 'lobby'
                ? 'Return to the Hotel Lobby'
                : 'Return to the Casino Floor'
            ),
            execute: () => {
              sfx.playToggle(true);
              propsRef.current.onChangeLocation(amenity.exitTo);
            },
          };
        }
        return null;
      }

      // 3a2. The Loft Boutique — gifts and clothing
      if (loc === 'boutique') {
        if (
          Math.hypot(av.x - boutiqueHandles.checkoutPos.x, av.z - boutiqueHandles.checkoutPos.z) <
          2.6
        ) {
          return {
            label: actionLabel('Shop the Boutique Collection'),
            execute: () => {
              releaseCursorForModal();
              sfx.playClick();
              propsRef.current.onOpenClothingStore();
            },
          };
        }
        if (Math.hypot(av.x - boutiqueHandles.giftPos.x, av.z - boutiqueHandles.giftPos.z) < 2.4) {
          return {
            label: actionLabel('Browse Hotel Gifts'),
            execute: () =>
              propsRef.current.onWalkHint?.(
                'Loft Boutique · Mugs, postcards, snow globes and hotel gifts — pay at the counter'
              ),
          };
        }
        if (
          Math.hypot(av.x - boutiqueHandles.fittingPos.x, av.z - boutiqueHandles.fittingPos.z) < 2.2
        ) {
          return {
            label: actionLabel('Try On in the Fitting Room'),
            execute: () =>
              propsRef.current.onWalkHint?.(
                'Fitting room · Purchase first, then change outfits at your home closet'
              ),
          };
        }
        if (Math.hypot(av.x - boutiqueHandles.mirrorPos.x, av.z - boutiqueHandles.mirrorPos.z) < 2.2) {
          return {
            label: actionLabel('Check the Mirror'),
            execute: () =>
              propsRef.current.onWalkHint?.('Full-length mirror · Outfits are changed at your home closet'),
          };
        }
        if (Math.hypot(av.x - boutiqueHandles.entrancePos.x, av.z - (boutiqueHandles.entrancePos.z - 1.4)) < 2.2) {
          return {
            label: actionLabel('Return to the Hotel Lobby'),
            execute: () => {
              sfx.playToggle(true);
              propsRef.current.onChangeLocation('lobby');
            },
          };
        }
        return null;
      }

      // 3b. Inside TheCity International Airport
      if (loc === 'airport') {
        const entranceDist = Math.hypot(av.x - airportHandles.entrancePos.x, av.z - (airportHandles.entrancePos.z - 1.2));
        if (Math.hypot(av.x - airportHandles.checkInPos.x, av.z - airportHandles.checkInPos.z) < 3.2) {
          return {
            label: actionLabel('Check In for a Flight'),
            execute: () => {
              releaseCursorForModal();
              sfx.playClick();
              propsRef.current.onOpenAirportDeparture();
            },
          };
        }
        if (Math.hypot(av.x - airportHandles.gatePos.x, av.z - airportHandles.gatePos.z) < 3.2) {
          return {
            label: actionLabel('Board at Departure Gate'),
            execute: () => {
              releaseCursorForModal();
              sfx.playClick();
              propsRef.current.onOpenAirportDeparture();
            },
          };
        }
        if (Math.hypot(av.x - airportHandles.baggagePos.x, av.z - airportHandles.baggagePos.z) < 3.0) {
          return {
            label: actionLabel('Collect Checked Bag'),
            execute: () => {
              sfx.playToggle(true);
              propsRef.current.onWalkHint?.('Baggage carousel 1 · Your bag will arrive on the next belt loop');
            },
          };
        }
        for (const npc of airportHandles.npcs) {
          if (Math.hypot(av.x - npc.x, av.z - npc.z) < 2.1) {
            return {
              label: actionLabel(`Talk to ${npc.name}`),
              execute: () => {
                npc.greetTimer = 4.0;
                av.yaw = Math.atan2(npc.x - av.x, npc.z - av.z);
                propsRef.current.onEmoteChange('wave');
                propsRef.current.onNpcChat?.(npc.name, npc.greeting);
                sfx.playEmote();
              },
            };
          }
        }
        const airportSeat = nearestSeatIn(airportHandles.seats, 1.9);
        if (airportSeat) {
          const target = seatTarget(airportSeat);
          const occupant = seatOccupant(target.id);
          if (occupant) {
            return {
              label: actionLabel(`${airportSeat.label} · Occupied`),
              execute: () =>
                propsRef.current.onWalkHint?.(
                  interactionReasonText('occupied', airportSeat.label)
                ),
            };
          }
          return {
            label: actionLabel(`Sit at ${airportSeat.label}`),
            execute: () => {
              beginInteraction(target, { direct: true });
            },
          };
        }
        if (entranceDist < 2.2) {
          return {
            label: actionLabel('Exit to City · Airport Drop-off'),
            execute: () => {
              sfx.playToggle(true);
              citySpawnTargetRef.current = {
                x: CITY_LAYOUT.airportDoorPos.x,
                z: CITY_LAYOUT.airportDoorPos.z - 3.4,
              };
              cityArrivalViewRef.current = 'airport';
              propsRef.current.onChangeLocation('world');
            },
          };
        }
        return considerMedia();
      }

      // 3c. Inside LoftLife Threads
      if (loc === 'clothing_store') {
        if (Math.hypot(av.x - clothingStoreHandles.checkoutPos.x, av.z - clothingStoreHandles.checkoutPos.z) < 2.6) {
          return {
            label: actionLabel('Shop the Collection'),
            execute: () => {
              releaseCursorForModal();
              sfx.playClick();
              propsRef.current.onOpenClothingStore();
            },
          };
        }
        if (Math.hypot(av.x - clothingStoreHandles.fittingPos.x, av.z - clothingStoreHandles.fittingPos.z) < 2.2) {
          return {
            label: actionLabel('Try On in Fitting Room'),
            execute: () => propsRef.current.onWalkHint?.('Fitting room · Purchase first, then change outfits at your home closet'),
          };
        }
        if (Math.hypot(av.x - clothingStoreHandles.mirrorPos.x, av.z - clothingStoreHandles.mirrorPos.z) < 2.2) {
          return {
            label: actionLabel('Check the Mirror'),
            execute: () => propsRef.current.onWalkHint?.('Full-length mirror · Outfits are changed at your home closet'),
          };
        }

        return null;
      }

      // 4. Outdoor Main City ('world')
      if (loc === 'world') {
        const insideVenue = considerMedia();
        if (insideVenue) return insideVenue;
      }
      for (const spot of mainWorld.venueInteractions) {
        if (Math.hypot(av.x - spot.x, av.z - spot.z) < spot.radius) {
          if (spot.kind === 'shop_furniture') {
            return {
              label: actionLabel(spot.label),
              execute: () => {
                releaseCursorForModal();
                sfx.playClick();
                propsRef.current.onOpenFurnitureShop?.();
              },
            };
          }
          if (spot.kind === 'atm') {
            return {
              label: actionLabel(spot.label),
              execute: () => {
                releaseCursorForModal();
                sfx.playClick();
                propsRef.current.onOpenBank?.(spot.atmId);
              },
            };
          }
          return {
            label: actionLabel(spot.label),
            execute: () => {
              sfx.playClick();
              propsRef.current.onWalkHint?.(spot.hint ?? spot.label);
            },
          };
        }
      }

      if (Math.hypot(av.x - CITY_LAYOUT.clothingStoreDoorPos.x, av.z - CITY_LAYOUT.clothingStoreDoorPos.z) < 2.4) {
        return { label: actionLabel('Enter LoftLife Threads'), execute: () => { sfx.playToggle(true); propsRef.current.onChangeLocation('clothing_store'); } };
      }
      if (Math.hypot(av.x - CITY_LAYOUT.airportDoorPos.x, av.z - CITY_LAYOUT.airportDoorPos.z) < 2.8) {
        return { label: actionLabel('Enter TheCity International Airport'), execute: () => { sfx.playToggle(true); propsRef.current.onChangeLocation('airport'); } };
      }
      if (Math.hypot(av.x - CITY_LAYOUT.salonPos.x, av.z - CITY_LAYOUT.salonPos.z) < 3.0) {
        return { label: actionLabel('Visit The Salon'), execute: () => { releaseCursorForModal(); propsRef.current.onOpenSalon(); } };
      }
      if (Math.hypot(av.x - mainWorld.loftDoorEntryPos.x, av.z - mainWorld.loftDoorEntryPos.z) < 2.5) {
        if (propsRef.current.guestMode) {
          // The Meridian has a walkable lobby, so a checked-in guest goes in
          // through the front doors like everyone else and rides up to their
          // suite. A guest whose stay has not been opened yet still checks in
          // straight to the room, as the guest rollout intended.
          if (propsRef.current.mainDoorUnlocked) {
            return {
              label: actionLabel('Enter Main Lobby'),
              execute: () => {
                sfx.playToggle(true);
                propsRef.current.onChangeLocation('lobby');
              },
            };
          }
          return { label: actionLabel('Enter Private Guest Room'), execute: () => { releaseCursorForModal(); sfx.playClick(); propsRef.current.onEnterGuestRoom(); } };
        }
        return {
          label: hotelDoorUnlocked
            ? actionLabel('Enter Main Lobby')
            : actionLabel('Enter Keycard or Ring Active User'),
          execute: () => {
            releaseCursorForModal();
            sfx.playClick();
            propsRef.current.onOpenDoorTerminal();
          },
        };
      }
      if (
        Math.hypot(
          av.x - mainWorld.djDeckGroup.position.x,
          av.z - mainWorld.djDeckGroup.position.z
        ) < 2.1
      ) {
        return {
          label: actionLabel('Toggle Dance Lights'),
          execute: () => {
            const isOn = mainWorld.togglePartyMode();
            sfx.playToggle(isOn);
            propsRef.current.onWalkHint?.(
              isOn ? 'Plaza Dance Floor lights ON' : 'Plaza Dance Floor lights dimmed'
            );
          },
        };
      }
      for (const npc of mainWorld.npcs) {
        if (Math.hypot(av.x - npc.x, av.z - npc.z) < 2.1) {
          return {
            label: actionLabel(`Talk to ${npc.name}`),
            execute: () => {
              npc.greetTimer = 4.0;
              av.yaw = Math.atan2(npc.x - av.x, npc.z - av.z);
              propsRef.current.onEmoteChange('wave');
              propsRef.current.onNpcChat?.(npc.name, npc.greeting);
              sfx.playEmote();
            },
          };
        }
      }
      const worldSeat = nearestSeatIn(mainWorld.seats, 1.75);
      if (worldSeat) {
        const target = seatTarget(worldSeat);
        const occupant = seatOccupant(target.id);
        if (occupant) {
          return {
            label: actionLabel(`${worldSeat.label} · Occupied`),
            execute: () =>
              propsRef.current.onWalkHint?.(interactionReasonText('occupied', worldSeat.label)),
          };
        }
        return {
          label: actionLabel(`Sit on ${worldSeat.label}`),
          execute: () => {
            beginInteraction(target, { direct: true });
          },
        };
      }
      // Autonomous taxis: the server decides whether dispatch accepts a hail.
      for (const vehicle of propsRef.current.transitVehicles ?? []) {
        if (vehicle.kind !== 'taxi') continue;
        if (Math.hypot(av.x - vehicle.x, av.z - vehicle.z) > 5.5) continue;
        return {
          label: actionLabel('Hail Autonomous Taxi'),
          execute: () => {
            sfx.playClick();
            propsRef.current.onHailTaxi?.(vehicle.id);
          },
        };
      }

      // Intercity rail hall: opens destination selection, not a room menu.
      for (const hub of propsRef.current.transitHubs ?? []) {
        if (Math.hypot(av.x - hub.x, av.z - hub.z) < 7.5) {
          return {
            label: actionLabel(`Enter ${hub.label}`),
            execute: () => {
              sfx.playClick();
              propsRef.current.onOpenRailStation?.();
            },
          };
        }
      }

      // LoftLine stops: board the server-driven bus or light-rail train.
      for (const line of propsRef.current.transitLines ?? []) {
        for (const stop of line.stops) {
          if (Math.hypot(av.x - stop.x, av.z - stop.z) < 6) {
            return {
              label: actionLabel(
                `Board ${line.kind === 'rail' ? 'train' : 'bus'} · ${line.label} at ${stop.name}`
              ),
              execute: () => {
                sfx.playClick();
                propsRef.current.onBoardTransit?.(line.id, stop.id);
              },
            };
          }
        }
      }
      return null;
    }

    const keys: Record<string, boolean> = {};
          const onKeyDown = (e: KeyboardEvent) => {
      if (propsRef.current.modalOpen) return;
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      keys[e.code] = true;

      // Escape is the universal recovery gesture: it drops a queued interaction
      // and stands the avatar up, so a click that cannot complete never leaves
      // the player walking or locked in a pose. Open menus keep Escape for
      // themselves (modalOpen returns above).
      if (e.code === 'Escape') {
        const av = handles.avatarState;
        const hadCommand =
          av.path.length > 0 || av.pendingAction || av.pendingSeat || av.seatedUid;
        if (hadCommand) {
          e.preventDefault();
          cancelInteraction();
          standUpFromSeat();
          propsRef.current.onEmoteChange('idle');
          propsRef.current.onWalkHint?.('Interaction cancelled.');
        }
        return;
      }

      if (bindingMatchesEvent(getBinding('interact'), e)) {
        const action = getNearbyAction();
        if (action) {
          e.preventDefault();
          action.execute();
        }
      }

      if (
        bindingMatchesEvent(getBinding('jump'), e) &&
        (propsRef.current.mode === 'walk' || propsRef.current.location !== 'room')
      ) {
        e.preventDefault();
        const av = handles.avatarState;
        if (av.seatedUid) {
          standUpFromSeat();
          propsRef.current.onEmoteChange('idle');
        }
        if (av.jumpY <= 0.001) {
          av.jumpVel = 4.4;
          sfx.playClick();
        }
      }
      if (e.code === 'KeyR' && dragCandidate?.active) {
        const cat = getCatalogItem(dragCandidate.catalogId);
        if (cat && cat.layer !== 'wall') {
          e.preventDefault();
          e.stopImmediatePropagation();
          dragCandidate.rot = ((dragCandidate.rot + 1) % 4) as 0 | 1 | 2 | 3;
          sfx.playClick();
          updateGhostAtPointer(lastLookX, lastLookY);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    const onWindowBlur = () => {
      for (const k of Object.keys(keys)) keys[k] = false;
      draggingLook = false;
      if (dragCandidate) {
        clearDragGhost();
        if (propsRef.current.viewMode !== 'play') controls.enabled = true;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === renderer.domElement;
      propsRef.current.onPointerLockChange?.(locked);
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastLookX = 0;
    let lastLookY = 0;
    let draggingLook = false;
    let lastMoveRaycast = 0;
    let lastHoverCheck = 0;
    let dragCandidate: {
      uid: string;
      catalogId: string;
      rot: 0 | 1 | 2 | 3;
      color: string;
      startX: number;
      startY: number;
      active: boolean;
    } | null = null;
    let dragGhostGroup: THREE.Group | null = null;

    // Design studio state: the last applied draft, and the piece being dragged.
    let lastStudioKey = '';
    let studioDrag: {
      uid: string;
      startX: number;
      startY: number;
      active: boolean;
      x: number;
      z: number;
    } | null = null;
    const studioFloor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02);
    const studioHitPoint = new THREE.Vector3();
    const studioOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0x6ee7f9, transparent: true, opacity: 0.95, depthTest: false })
    );
    studioOutline.name = 'design-studio-selection';
    studioOutline.visible = false;
    scene.add(studioOutline);
    // The player's location lighting stays on their current room; the studio
    // may edit another interior, so it brings its own soft fill light.
    const studioFill = new THREE.HemisphereLight(0xf4f7ff, 0x6a5f52, 0);
    studioFill.name = 'design-studio-fill';
    scene.add(studioFill);

    /** Manager and unit that draw one shell, if that interior is loaded here. */
    const studioUnitFor = (shellId: string) => {
      const shell = shellById(shellId);
      if (!shell) return null;
      const unitId = geometryIdForShell(shell.id);
      for (const [key, manager] of Object.entries(shellManagers)) {
        if (manager.unitIds().includes(unitId)) return { key, manager, unitId, shell };
      }
      return null;
    };

    function clearDragGhost() {
      if (dragGhostGroup) {
        scene.remove(dragGhostGroup);
        dragGhostGroup = null;
      }
      if (dragCandidate) {
        const orig = handles.furnitureMap.get(dragCandidate.uid);
        if (orig) orig.visible = true;
        dragCandidate = null;
      }
    }

    function updateNDC(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    }

    // Placement snapping: whole tiles by default, quarter tiles in precision
    // mode. Wall runs use the same step along the wall.
    const snapValue = (value: number) =>
      snapPosition(value, GRID_SIZE, {
        snapping: propsRef.current.snap.grid,
        step: PRECISION_STEP,
      });

    function updateGhostAtPointer(clientX: number, clientY: number) {
      const {
        location: loc,
        mode: m,
        placingCatalogId: pId,
        movingUid: mUid,
        placingRotation: pRot,
        items: list,
      } = propsRef.current;

      const isDirectDrag = Boolean(dragCandidate && dragCandidate.active);
      const targetGhost = isDirectDrag ? dragGhostGroup : handles.ghostGroup;

      if (loc !== 'room' || m !== 'edit' || (!pId && !mUid && !isDirectDrag)) {
        if (handles.ghostGroup) handles.ghostGroup.visible = false;
        if (dragGhostGroup) dragGhostGroup.visible = false;
        return;
      }

      const activeUid = isDirectDrag ? dragCandidate!.uid : mUid ?? undefined;
      const rot = isDirectDrag ? dragCandidate!.rot : pRot;
      const activeCatalogId = isDirectDrag
        ? dragCandidate!.catalogId
        : pId || list.find((it) => it.uid === mUid)?.catalogId || null;
      if (!activeCatalogId) return;
      const cat = getCatalogItem(activeCatalogId);
      if (!cat) return;

      updateNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, camera);

      let gx = 0;
      let gz = 0;
      let wall: PlacedItem['wall'];
      let foundHit = false;

      if (cat.layer === 'wall') {
        const wallPlanes: { mesh: THREE.Mesh; wall: NonNullable<PlacedItem['wall']> }[] = [
          { mesh: wallPlaneFor('north'), wall: 'north' },
          { mesh: wallPlaneFor('south'), wall: 'south' },
          { mesh: wallPlaneFor('west'), wall: 'west' },
          { mesh: wallPlaneFor('east'), wall: 'east' },
        ];
        const wallHits = raycaster.intersectObjects(wallPlanes.map((entry) => entry.mesh));
        if (wallHits.length > 0) {
          const hit = wallHits[0];
          const target = wallPlanes.find((entry) => entry.mesh === hit.object);
          if (target) {
            wall = target.wall;
            const span = cat.size[0];
            const along = wallAxis(wall) === 'x' ? hit.point.x : hit.point.z;
            const start = snapValue(along + GRID_SIZE / 2 - span / 2);
            const clamped = Math.max(0, Math.min(GRID_SIZE - span, start));
            if (wallAxis(wall) === 'x') {
              gx = clamped;
              gz = 0;
            } else {
              gz = clamped;
              gx = 0;
            }
            foundHit = true;
          }
        }
      } else {
        const floorHits = raycaster.intersectObject(activeFloorPlane());
        if (floorHits.length > 0) {
          foundHit = true;
          const pt = floorHits[0].point;
          const [ew, ed] = getEffectiveSize(activeCatalogId, rot);
          gx = snapValue(pt.x + GRID_SIZE / 2 - ew / 2);
          gz = snapValue(pt.z + GRID_SIZE / 2 - ed / 2);
          gx = Math.max(0, Math.min(GRID_SIZE - ew, gx));
          gz = Math.max(0, Math.min(GRID_SIZE - ed, gz));
        }
      }

      if (!foundHit || !targetGhost) {
        if (targetGhost) targetGhost.visible = false;
        return;
      }

      let placeRot: 0 | 1 | 2 | 3 = cat.layer === 'wall' ? wallRotationFor(wall) : rot;
      if (cat.layer !== 'wall' && propsRef.current.snap.surfaces) {
        // Surface alignment: a floor piece that lands flush to a wall turns to
        // face the room and keeps that edge against the wall. Switched off, the
        // piece keeps the rotation the player chose.
        const oriented = orientAgainstWall(gx, gz, activeCatalogId, rot);
        gx = oriented.gx;
        gz = oriented.gz;
        placeRot = oriented.rot;
      }

      const valid = isValidPlacement(
        {
          uid: activeUid,
          catalogId: activeCatalogId,
          gx,
          gz,
          rot: placeRot,
          wall,
          color: '#ffffff',
        },
        list
      );

      handles.ghostState = { valid, gx, gz, rot: placeRot, wall };
      const t = getItemWorldTransform({
        uid: 'ghost',
        catalogId: activeCatalogId,
        gx,
        gz,
        rot: placeRot,
        wall,
        color: '#ffffff',
        level: propsRef.current.buildLevel,
      }, list);
      targetGhost.visible = true;
      targetGhost.position.set(t.x, t.y + 0.01, t.z);
      targetGhost.rotation.y =
        !propsRef.current.snap.rotation && (pId || mUid)
          ? ((pId ? propsRef.current.placingYaw : list.find((it) => it.uid === mUid)?.yaw ?? 0) *
              Math.PI) /
            180
          : t.rotY;

      const tint = valid ? 0xf472b6 : 0xe07a5f;
      targetGhost.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.color.setHex(tint);
        }
      });
    }

    /**
     * Groups that can answer a click in the current space. Used only for the
     * Play View "interact instead of grabbing the cursor" test and the PC hover
     * cursor, so the cost stays a handful of raycasts per click.
     */
    const interactiveGroupsNow = (): THREE.Object3D[] => {
      const loc = propsRef.current.location;
      if (loc === 'world') {
        return [
          mainWorld.loftPortalGroup,
          mainWorld.djDeckGroup,
          ...mainWorld.seats.map((seat) => seat.mesh),
          ...mainWorld.npcs.map((npc) => npc.rig.root),
        ];
      }
      if (loc === 'lobby') {
        return [
          lobbyHandles.elevatorGroup,
          lobbyHandles.streetDoorGroup,
          ...lobbyHandles.seats.map((seat) => seat.mesh),
          ...lobbyHandles.interactiveDoors.map((door) => door.group),
        ];
      }
      if (loc === 'hallway') {
        return [
          hallwayHandles.elevatorGroup,
          ...hallwayHandles.doors.map((door) => door.doorGroup),
        ];
      }
      const amenity = amenityIdFor(loc);
      if (amenity) return [amenities[amenity].group];
      if (loc === 'boutique') return [boutiqueHandles.storeGroup];
      if (loc === 'airport') return [airportHandles.airportGroup];
      if (loc === 'clothing_store') return [clothingStoreHandles.storeGroup];
      // Suite: only doors and furniture that actually interacts. Including all
      // furniture would stop empty decor clicks from grabbing Pointer Lock in
      // Play View.
      const suiteGroups = doorRigsHere().map((rig) => rig.group);
      for (const item of propsRef.current.items) {
        const cat = getCatalogItem(item.catalogId);
        if (!cat?.sittable && !cat?.interactive) continue;
        const group = handles.furnitureMap.get(item.uid);
        if (group) suiteGroups.push(group);
      }
      return suiteGroups;
    };

    const interactiveHitAt = (clientX: number, clientY: number) => {
      updateNDC(clientX, clientY);
      raycaster.setFromCamera(pointerNDC, camera);
      const groups = interactiveGroupsNow();
      if (raycaster.intersectObjects(groups, true).length > 0) return true;
      // Anchors (mirrors, counters, racks) are picked by ray proximity.
      const point = new THREE.Vector3();
      for (const anchor of anchorTargetsNow()) {
        point.set(anchor.x, 1.05, anchor.z);
        if (raycaster.ray.distanceToPoint(point) <= 1.0) return true;
      }
      return false;
    };

    const activeFloorPlane = () =>
      floorShells.get(propsRef.current.buildLevel)?.floorPlane ?? roomHandles.floorRaycastPlane;
    const wallPlaneFor = (side: 'north' | 'south' | 'east' | 'west') => {
      const shell = floorShells.get(propsRef.current.buildLevel);
      if (shell) return shell.wallPlanes[side];
      return side === 'north'
        ? roomHandles.northWallRaycastPlane
        : side === 'south'
        ? roomHandles.southWallRaycastPlane
        : side === 'east'
        ? roomHandles.eastWallRaycastPlane
        : roomHandles.westWallRaycastPlane;
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      const studioNow = propsRef.current.designStudio;
      if (studioNow?.active) {
        if (e.button !== 0) return;
        updateNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, camera);
        const unitNow = studioUnitFor(studioNow.shellId);
        const groupNow = unitNow?.manager.group(unitNow.unitId) ?? null;
        const hits = groupNow ? raycaster.intersectObjects(groupNow.children, true) : [];
        // The shell's own walls and ceiling stay in the model but are hidden in
        // the studio, and the raycaster still returns them. Walk the hits in
        // order and take the first one that belongs to a placement, so a click
        // on a piece selects the piece instead of the room around it.
        let node: THREE.Object3D | null = null;
        for (const hit of hits) {
          let candidate: THREE.Object3D | null = hit.object;
          while (candidate && !candidate.userData.designUid) candidate = candidate.parent;
          if (candidate) {
            node = candidate;
            break;
          }
        }
        const uid = (node?.userData.designUid as string | undefined) ?? null;
        studioNow.onPick?.(uid);
        studioDrag = uid
          ? { uid, startX: e.clientX, startY: e.clientY, active: false, x: 0, z: 0 }
          : null;
        return;
      }
      if (propsRef.current.viewMode === 'play') {
        draggingLook = true;
        return;
      }
      if (
        e.button === 0 &&
        !propsRef.current.modalOpen &&
        propsRef.current.location === 'room' &&
        propsRef.current.mode === 'edit' &&
        !propsRef.current.placingCatalogId &&
        !propsRef.current.movingUid
      ) {
        updateNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, camera);
        const furHits = raycaster.intersectObjects(furnitureRoot.children, true);
        if (furHits.length > 0) {
          let obj: THREE.Object3D | null = furHits[0].object;
          while (obj && !obj.userData.uid) obj = obj.parent;
          const uid = obj?.userData.uid as string | undefined;
          const item = uid ? propsRef.current.items.find((it) => it.uid === uid) : undefined;
          if (item) {
            dragCandidate = {
              uid: item.uid,
              catalogId: item.catalogId,
              rot: item.rot,
              color: item.color,
              startX: e.clientX,
              startY: e.clientY,
              active: false,
            };
            controls.enabled = false;
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const studioMove = propsRef.current.designStudio;
      if (studioMove?.active) {
        const drag = studioDrag;
        if (!drag) return;
        if (!drag.active) {
          if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) <= 3) return;
          drag.active = true;
        }
        updateNDC(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNDC, camera);
        if (!raycaster.ray.intersectPlane(studioFloor, studioHitPoint)) return;
        const shellNow = shellById(studioMove.shellId);
        const volume = shellNow ? shellVolume(shellNow) : null;
        const design = studioMove.design as
          | {
              placements?: Array<{
                uid: string;
                catalogId?: string;
                assetId?: string;
                w?: number;
                d?: number;
                h?: number;
                yaw?: number;
                scale?: number;
              }>;
            }
          | null;
        const placement = design?.placements?.find((entry) => entry.uid === drag.uid);
        if (!volume || !placement) return;
        const assetSize =
          placement.assetId && Number(placement.w) > 0 && Number(placement.d) > 0
            ? { w: Number(placement.w), d: Number(placement.d), h: Number(placement.h ?? 0) }
            : null;
        const clamped = clampPlacementToVolume(
          volume,
          {
            catalogId: placement.catalogId ?? '',
            x: studioHitPoint.x,
            z: studioHitPoint.z,
            yaw: Number(placement.yaw ?? 0),
            scale: Number(placement.scale ?? 1),
          },
          assetSize
        );
        drag.x = clamped.x;
        drag.z = clamped.z;
        const unitNow = studioUnitFor(studioMove.shellId);
        const groupNow = unitNow?.manager.group(unitNow.unitId) ?? null;
        const matches: THREE.Object3D[] = [];
        groupNow?.traverse((object) => {
          if (object.userData.designUid === drag.uid) matches.push(object);
        });
        const piece = matches[0];
        if (piece) piece.position.set(clamped.x, piece.position.y, clamped.z);
        return;
      }
      if (propsRef.current.modalOpen) return;
      if (propsRef.current.viewMode === 'play') {
        const isLocked = document.pointerLockElement === renderer.domElement;
        if (isLocked || draggingLook) {
          const mx = isLocked ? e.movementX : e.clientX - lastLookX;
          const my = isLocked ? e.movementY : e.clientY - lastLookY;
          lastLookX = e.clientX;
          lastLookY = e.clientY;
          handles.playCam.lastManualLookTime = performance.now();
          // A finger needs a little more travel per pixel than a mouse; a
          // full-width swipe still turns roughly half a circle.
          const lookScale = propsRef.current.isTouch ? 1.35 : 1;
          handles.playCam.yaw -= mx * 0.0042 * lookScale;
          handles.playCam.pitch = THREE.MathUtils.clamp(
            handles.playCam.pitch + my * 0.0036 * lookScale,
            -0.22,
            1.02
          );
        }
        return;
      }

      lastLookX = e.clientX;
      lastLookY = e.clientY;

      if (dragCandidate && !dragCandidate.active) {
        if (Math.hypot(e.clientX - dragCandidate.startX, e.clientY - dragCandidate.startY) > 5) {
          dragCandidate.active = true;
          const orig = handles.furnitureMap.get(dragCandidate.uid);
          if (orig) orig.visible = false;
          handles.selectionBox.visible = false;
          const dragItem = propsRef.current.items.find((it) => it.uid === dragCandidate!.uid);
          dragGhostGroup = buildFurnitureGroup(
            {
              uid: 'ghost',
              catalogId: dragCandidate.catalogId,
              gx: 0,
              gz: 0,
              rot: dragCandidate.rot,
              color: dragCandidate.color,
              finish: dragItem?.finish,
              scale: dragItem?.scale,
            },
            { maxAnisotropy: handles.maxAnisotropy, isGhost: true, isSoftwareGl: handles.isSoftwareGl }
          );
          dragGhostGroup.rotation.y =
            dragItem?.yaw !== undefined
              ? (dragItem.yaw * Math.PI) / 180
              : (dragCandidate.rot * Math.PI) / 2;
          dragGhostGroup.visible = false;
          scene.add(dragGhostGroup);
          updateGhostAtPointer(e.clientX, e.clientY);
          return;
        }
      }

      const now = performance.now();
      if (now - lastMoveRaycast < 24) return;
      lastMoveRaycast = now;

      // Subtle PC hover affordance: the cursor becomes a pointer over anything
      // the universal interaction system would accept. Throttled so moving the
      // mouse never runs a raycast per frame.
      if (!propsRef.current.isTouch) {
        if (now - lastHoverCheck > 140) {
          lastHoverCheck = now;
          renderer.domElement.style.cursor = interactiveHitAt(e.clientX, e.clientY)
            ? 'pointer'
            : '';
        }
      }

      if (propsRef.current.location === 'room' && propsRef.current.mode === 'edit') {
        updateGhostAtPointer(e.clientX, e.clientY);
      }
    };

    // The HUD can commit the ghost exactly where it is. This is the same path
    // as tapping the floor, so it obeys every permission and placement rule.
    if (placementApiRef) {
      placementApiRef.current = {
        confirm: () => {
          if (propsRef.current.modalOpen) return;
          const pId = propsRef.current.placingCatalogId;
          const mUid = propsRef.current.movingUid;
          if (!pId && !mUid) return;
          const { valid, gx, gz, rot: placeRot, wall } = handles.ghostState;
          if (!valid) {
            propsRef.current.onWalkHint?.('Move the piece onto free floor, then confirm');
            return;
          }
          const finish = propsRef.current.placingFinish ?? undefined;
          const scale = propsRef.current.placingScale ?? 1;
          const yaw = propsRef.current.snap.rotation ? undefined : propsRef.current.placingYaw;
          if (pId) {
            const cat = getCatalogItem(pId);
            sfx.playPlace();
            propsRef.current.onPlaceItem({
              catalogId: pId,
              gx,
              gz,
              rot: cat?.layer === 'wall' ? wallRotationFor(wall) : placeRot,
              wall,
              color: propsRef.current.placingColor,
              level: propsRef.current.buildLevel,
              active: cat?.interactive ? true : undefined,
              finish,
              scale: scale !== 1 ? scale : undefined,
              yaw,
            });
            return;
          }
          const existing = propsRef.current.items.find((it) => it.uid === mUid);
          const cat = existing ? getCatalogItem(existing.catalogId) : undefined;
          sfx.playPlace();
          propsRef.current.onFinishMove(
            mUid!,
            gx,
            gz,
            cat?.layer === 'wall' ? wallRotationFor(wall) : placeRot,
            wall,
            yaw
          );
        },
      };
    }

    const onPointerUp = (e: PointerEvent) => {
      const studioUp = propsRef.current.designStudio;
      if (studioUp?.active) {
        const drag = studioDrag;
        studioDrag = null;
        controls.enabled = false;
        if (drag?.active) studioUp.onMove?.(drag.uid, drag.x, drag.z);
        return;
      }
      draggingLook = false;
      if (propsRef.current.viewMode !== 'play') {
        controls.enabled = true;
      }
      if (dragCandidate) {
        const cand = dragCandidate;
        if (cand.active) {
          updateGhostAtPointer(e.clientX, e.clientY);
          const { valid, gx, gz, rot: placeRot, wall } = handles.ghostState;
          clearDragGhost();
          if (valid && !propsRef.current.modalOpen) {
            const cat = getCatalogItem(cand.catalogId);
            sfx.playPlace();
            propsRef.current.onFinishMove(
              cand.uid,
              gx,
              gz,
              cat?.layer === 'wall' ? wallRotationFor(wall) : placeRot,
              wall
            );
          } else {
            sfx.playRemove();
          }
          return;
        }
        clearDragGhost();
      }
      if (propsRef.current.modalOpen) return;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return;

      // A character is selectable before the free-look lock: clicking a remote
      // avatar opens its player card instead of grabbing the pointer.
      updateNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNDC, camera);
      const remoteRoots = [...handles.remoteRigs.values()]
        .filter((entry) => entry.rig.root.visible)
        .map((entry) => entry.rig.root);
      if (remoteRoots.length > 0) {
        const remoteHit = raycaster.intersectObjects(remoteRoots, true)[0];
        if (remoteHit) {
          let node: THREE.Object3D | null = remoteHit.object;
          while (node && !node.userData.remoteConnId) node = node.parent;
          const connId = node?.userData.remoteConnId as string | undefined;
          if (connId) {
            propsRef.current.onSelectRemotePlayer?.(connId);
            return;
          }
        }
      }

      // In Play View a click on an interactable is an interaction; clicking
      // empty space still requests Pointer Lock for free mouse-look. Phones
      // skip the lock entirely: a tap is always an interaction.
      if (propsRef.current.viewMode === 'play' && !propsRef.current.isTouch) {
        if (interactiveHitAt(e.clientX, e.clientY)) {
          // Fall through to the universal interaction dispatch below.
        } else {
          if (document.pointerLockElement !== renderer.domElement) {
            try {
              const maybePromise = renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
              if (maybePromise && typeof maybePromise.catch === 'function') {
                maybePromise.catch(() => {});
              }
            } catch {
              // Pointer lock may be blocked in some iframes; drag-look remains active
            }
          }
          return;
        }
      }

      const {
        location: loc,
        mode: m,
        items: list,
        placingCatalogId: pId,
        placingRotation: rot,
        placingColor: pColor,
        movingUid: mUid,
      } = propsRef.current;

      updateNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNDC, camera);
      const av = handles.avatarState;

      // ---------------- 1. MAIN WORLD INTERACTIONS ----------------
      if (loc === 'world') {
        // Tapping a LoftLine stop or the bus itself boards / steps off it.
        if (propsRef.current.isTouch) {
          const transitHits = raycaster.intersectObject(transitGroup, true);
          if (transitHits.length > 0) {
            const transitAction = getNearbyAction();
            if (transitAction) {
              transitAction.execute();
              return;
            }
          }
        }

        const portalHits = raycaster.intersectObject(mainWorld.loftPortalGroup, true);
        if (portalHits.length > 0) {
          standUpFromSeat();
          av.pendingSeat = null; av.pendingAction = null;
          av.pendingNpcId = null;
          av.pendingHallDoor = null;

          const unlocked = propsRef.current.mainDoorUnlocked;
          const nearDoor =
            Math.hypot(av.x - mainWorld.loftDoorEntryPos.x, av.z - mainWorld.loftDoorEntryPos.z) <
            2.6;

          if (!unlocked && nearDoor && propsRef.current.guestMode) {
            releaseCursorForModal(); sfx.playClick(); propsRef.current.onEnterGuestRoom(); return;
          }
          if (!unlocked && nearDoor && !propsRef.current.guestMode) {
            releaseCursorForModal(); sfx.playClick(); propsRef.current.onOpenDoorTerminal(); return;
          }

          if (unlocked) {
            av.path = buildPlazaPath(
              av.x,
              av.z,
              mainWorld.loftDoorEntryPos.x,
              mainWorld.loftDoorEntryPos.z
            );
            av.pendingPortal = 'toLobby';
            propsRef.current.onWalkHint?.('Walking to the hotel entrance...');
          } else if (propsRef.current.guestMode) {
            av.path = buildPlazaPath(av.x, av.z, mainWorld.loftDoorEntryPos.x, mainWorld.loftDoorEntryPos.z);
            av.pendingPortal = 'openGuestRoom';
            propsRef.current.onWalkHint?.('Walking to your private guest-room entrance...');
          } else {
            av.path = buildPlazaPath(av.x, av.z, mainWorld.loftDoorEntryPos.x, mainWorld.loftDoorEntryPos.z);
            av.pendingPortal = 'openDoorTerminal';
            propsRef.current.onWalkHint?.('Walking to Hotel Main Entrance Intercom...');
          }
          propsRef.current.onEmoteChange('walk');
          sfx.playClick();
          return;
        }

        const npcRoots = mainWorld.npcs.map((n) => n.rig.root);
        const npcHits = raycaster.intersectObjects(npcRoots, true);
        if (npcHits.length > 0) {
          let obj: THREE.Object3D | null = npcHits[0].object;
          while (obj && !obj.userData.npcId) obj = obj.parent;
          const npc = mainWorld.npcs.find((n) => n.id === obj?.userData.npcId);
          if (npc) {
            standUpFromSeat();
            av.pendingSeat = null; av.pendingAction = null;
            av.pendingPortal = null;
            const ang = Math.atan2(av.x - npc.x, av.z - npc.z);
            const stopX = npc.x + Math.sin(ang) * 1.15;
            const stopZ = npc.z + Math.cos(ang) * 1.15;
            av.path = buildPlazaPath(av.x, av.z, stopX, stopZ);
            av.pendingNpcId = npc.id;
            npc.greetTimer = 4.0;
            propsRef.current.onEmoteChange('walk');
            propsRef.current.onNpcChat?.(npc.name, npc.greeting);
            sfx.playEmote();
            return;
          }
        }

        const djHits = raycaster.intersectObject(mainWorld.djDeckGroup, true);
        if (djHits.length > 0) {
          const isOn = mainWorld.togglePartyMode();
          sfx.playToggle(isOn);
          propsRef.current.onWalkHint?.(
            isOn ? 'Plaza Dance Floor lights ON' : 'Plaza Dance Floor lights dimmed'
          );
          return;
        }

        const seatMeshes = mainWorld.seats.map((s) => s.mesh);
        const seatHits = raycaster.intersectObjects(seatMeshes, true);
        if (seatHits.length > 0) {
          let obj: THREE.Object3D | null = seatHits[0].object;
          while (obj && !obj.userData.worldSeatId) obj = obj.parent;
          const target = seatById(obj?.userData.worldSeatId as string | undefined);
          if (target && beginInteraction(target)) return;
          const near = seatNearPoint(seatHits[0].point, 1.5);
          if (near && beginInteraction(near)) return;
        }

        const groundHits = raycaster.intersectObject(mainWorld.groundRaycastPlane);
        if (groundHits.length > 0) {
          const pt = groundHits[0].point;
          standUpFromSeat();
          cancelInteraction();
          av.path = buildPlazaPath(av.x, av.z, pt.x, pt.z);
          propsRef.current.onEmoteChange('walk');
          const dest = av.path[av.path.length - 1];
          rippleMesh.position.set(dest.x, getCityGroundY(dest.x, dest.z) + 0.03, dest.z);
          rippleLife = 1.0;
          sfx.playClick();
        }
        return;
      }

      // ---------------- 2. HOTEL LOBBY INTERACTIONS ----------------
      if (loc === 'lobby') {
        const elevHits = raycaster.intersectObject(lobbyHandles.elevatorGroup, true);
        if (elevHits.length > 0) {
          standUpFromSeat();
          av.pendingSeat = null; av.pendingAction = null;
          if (Math.hypot(av.x - lobbyHandles.elevatorPos.x, av.z - lobbyHandles.elevatorPos.z) < 1.35) {
            releaseCursorForModal();
            sfx.playElevatorDing();
            propsRef.current.onOpenElevator();
          } else if (setInteriorWalkPath(lobbyHandles.elevatorPos, 'lobby')) {
            av.pendingPortal = 'openElevator';
            propsRef.current.onEmoteChange('walk');
            propsRef.current.onWalkHint?.('Walking to Lobby Elevator...');
            sfx.playClick();
          }
          return;
        }

        const streetDoorHits = raycaster.intersectObject(lobbyHandles.streetDoorGroup, true);
        if (streetDoorHits.length > 0) {
          standUpFromSeat();
          av.pendingSeat = null; av.pendingAction = null;
          const streetTarget = lobbyHandles.streetDoorPos;
          if (Math.hypot(av.x - streetTarget.x, av.z - streetTarget.z) < 0.75) {
            av.pendingPortal = null;
            propsRef.current.onChangeLocation('world');
          } else if (setInteriorWalkPath(streetTarget, 'lobby')) {
            av.pendingPortal = 'toWorld';
            propsRef.current.onEmoteChange('walk');
            propsRef.current.onWalkHint?.('Walking to the main entrance...');
            sfx.playClick();
          }
          return;
        }

        const npcHits = raycaster.intersectObjects(
          lobbyHandles.npcs.map((n) => n.rig.root),
          true
        );
        if (npcHits.length > 0) {
          const morgan = lobbyHandles.npcs[0];
          standUpFromSeat();
          av.pendingSeat = null; av.pendingAction = null;
          av.pendingPortal = null;
          av.path = [{ x: -4.15, z: -1.2 }];
          morgan.greetTimer = 4.0;
          propsRef.current.onEmoteChange('walk');
          propsRef.current.onNpcChat?.(morgan.name, morgan.greeting);
          sfx.playEmote();
          return;
        }

        const seatHits = raycaster.intersectObjects(
          lobbyHandles.seats.map((s) => s.mesh),
          true
        );
        if (seatHits.length > 0) {
          let obj: THREE.Object3D | null = seatHits[0].object;
          while (obj && !obj.userData.hotelSeatId) obj = obj.parent;
          const picked = seatById(obj?.userData.hotelSeatId as string | undefined);
          if (picked && beginInteraction(picked)) return;
          // Fall back to the nearest seat to the hit point; never seat[0].
          const near = seatNearPoint(seatHits[0].point, 1.6);
          if (near && beginInteraction(near)) return;
        }

        const lobbyDoorHits = raycaster.intersectObjects(
        lobbyHandles.interactiveDoors.map((door) => door.group),
        true
      );
      if (lobbyDoorHits.length > 0) {
        let obj: THREE.Object3D | null = lobbyDoorHits[0].object;
        while (obj && obj.userData.doorId === undefined) obj = obj.parent;
        const doorId = obj?.userData.doorId as string | undefined;
        if (doorId) {
          av.seatedUid = null;
          cancelInteraction();
          walkToDoor(doorId);
          return;
        }
      }
      if (tapAnchorAlongRay()) return;
      const floorHits = raycaster.intersectObject(lobbyHandles.groundRaycastPlane);
        if (floorHits.length > 0) {
          const pt = floorHits[0].point;
          if (lobbyHandles.isWalkable(pt.x, pt.z)) {
            standUpFromSeat();
            cancelInteraction();
            if (setInteriorWalkPath({ x: pt.x, z: pt.z }, 'lobby')) {
              propsRef.current.onEmoteChange('walk');
              rippleMesh.position.set(pt.x, 0.03, pt.z);
              rippleLife = 1.0;
              sfx.playClick();
            }
          }
        }
        return;
      }

      // ---------------- 2b. ROOFTOP POOL DECK INTERACTIONS ----------------
      if (loc === 'rooftop') {
        const roofElevHits = raycaster.intersectObject(rooftopHandles.elevatorGroup, true);
        if (roofElevHits.length > 0) {
          av.seatedUid = null;
          av.y = 0;
          if (
            Math.hypot(av.x - rooftopHandles.elevatorPos.x, av.z - rooftopHandles.elevatorPos.z) <
            1.6
          ) {
            releaseCursorForModal();
            sfx.playElevatorDing();
            propsRef.current.onOpenElevator();
          } else if (setInteriorWalkPath(rooftopHandles.elevatorPos, 'rooftop')) {
            av.pendingPortal = 'openElevator';
            propsRef.current.onEmoteChange('walk');
            propsRef.current.onWalkHint?.('Walking to the rooftop elevator...');
            sfx.playClick();
          }
          return;
        }
        const roofFloorHits = raycaster.intersectObject(rooftopHandles.groundRaycastPlane);
        if (roofFloorHits.length > 0) {
          const pt = roofFloorHits[0].point;
          if (rooftopHandles.isWalkable(pt.x, pt.z)) {
            standUpFromSeat();
            av.pendingSeat = null;
            av.pendingPortal = null;
            if (setInteriorWalkPath({ x: pt.x, z: pt.z }, 'rooftop')) {
              propsRef.current.onEmoteChange('walk');
              rippleMesh.position.set(pt.x, 0.03, pt.z);
              rippleLife = 1.0;
              sfx.playClick();
            }
          }
        }
        return;
      }

      // ---------------- 3. HOTEL HALLWAY INTERACTIONS ----------------
      if (loc === 'hallway') {
        const elevHits = raycaster.intersectObject(hallwayHandles.elevatorGroup, true);
        if (elevHits.length > 0) {
          av.seatedUid = null;
          av.pendingHallDoor = null;
          av.y = 0;
          if (Math.hypot(av.x - hallwayHandles.elevatorPos.x, av.z - hallwayHandles.elevatorPos.z) < 1.35) {
            releaseCursorForModal();
            sfx.playElevatorDing();
            propsRef.current.onOpenElevator();
          } else if (setInteriorWalkPath(hallwayHandles.elevatorPos, 'hallway')) {
            av.pendingPortal = 'openElevator';
            propsRef.current.onEmoteChange('walk');
            propsRef.current.onWalkHint?.('Walking to Elevator...');
            sfx.playClick();
          }
          return;
        }

        const doorHits = raycaster.intersectObjects(
          hallwayHandles.doors.filter((d) => d.doorGroup.visible).map((d) => d.doorGroup),
          true
        );
        if (doorHits.length > 0) {
          let obj: THREE.Object3D | null = doorHits[0].object;
          while (obj && obj.userData.hallDoorIndex === undefined) obj = obj.parent;
          const idx = obj?.userData.hallDoorIndex as number | undefined;
          const slot = idx !== undefined ? hallwayHandles.doors[idx] : undefined;
          if (slot) {
            av.seatedUid = null;
            av.pendingPortal = null;
            av.y = 0;
            walkToDoor(slot.doorId);
            return;
          }
        }

        const floorHits = raycaster.intersectObject(hallwayHandles.groundRaycastPlane);
        if (floorHits.length > 0) {
          const pt = floorHits[0].point;
          if (hallwayHandles.isWalkable(pt.x, pt.z)) {
            av.seatedUid = null;
            cancelInteraction();
            av.y = 0;
            if (setInteriorWalkPath({ x: pt.x, z: pt.z }, 'hallway')) {
              propsRef.current.onEmoteChange('walk');
              rippleMesh.position.set(pt.x, 0.03, pt.z);
              rippleLife = 1.0;
              sfx.playClick();
            }
          }
        }
        return;
      }

      // ---------------- 3c. CASINO AMENITIES & BOUTIQUE FLOOR ----------------
      const amenityFloor = amenityIdFor(loc);
      if (amenityFloor || loc === 'boutique') {
        const plane = amenityFloor
          ? amenities[amenityFloor].groundRaycastPlane
          : boutiqueHandles.groundRaycastPlane;
        const walkable = amenityFloor
          ? amenities[amenityFloor].isWalkable
          : boutiqueHandles.isWalkable;
        const sceneGroup = amenityFloor
          ? amenities[amenityFloor].group
          : boutiqueHandles.storeGroup;
        const sceneHits = raycaster.intersectObject(sceneGroup, true);
        if (sceneHits.length > 0) {
          const nearSeat = seatNearPoint(sceneHits[0].point, 1.5);
          if (nearSeat && beginInteraction(nearSeat)) return;
        }
        if (tapAnchorAlongRay()) return;
        const floorHits = raycaster.intersectObject(plane);
        if (floorHits.length > 0) {
          const pt = floorHits[0].point;
          if (walkable(pt.x, pt.z)) {
            standUpFromSeat();
            cancelInteraction();
            av.y = 0;
            if (setInteriorWalkPath({ x: pt.x, z: pt.z }, loc)) {
              propsRef.current.onEmoteChange('walk');
              rippleMesh.position.set(pt.x, 0.03, pt.z);
              rippleLife = 1.0;
              sfx.playClick();
            }
          }
        }
        return;
      }

      // ---------------- 3d. AIRPORT & CLOTHING STORE ----------------
      if (loc === 'airport' || loc === 'clothing_store') {
        const group =
          loc === 'airport'
            ? airportHandles.airportGroup
            : clothingStoreHandles.storeGroup;
        const sceneHits = raycaster.intersectObject(group, true);
        if (sceneHits.length > 0) {
          const nearSeat = seatNearPoint(sceneHits[0].point, 1.5);
          if (nearSeat && beginInteraction(nearSeat)) return;
        }
        if (tapAnchorAlongRay()) return;
        if (propsRef.current.viewMode !== 'play') {
          const plane =
            loc === 'airport'
              ? airportHandles.groundRaycastPlane
              : clothingStoreHandles.groundRaycastPlane;
          const walkable =
            loc === 'airport' ? airportHandles.isWalkable : clothingStoreHandles.isWalkable;
          const floorHits = raycaster.intersectObject(plane);
          if (floorHits.length > 0) {
            const pt = floorHits[0].point;
            if (walkable(pt.x, pt.z)) {
              standUpFromSeat();
              cancelInteraction();
              if (setInteriorWalkPath({ x: pt.x, z: pt.z }, loc)) {
                propsRef.current.onEmoteChange('walk');
                rippleMesh.position.set(pt.x, 0.03, pt.z);
                rippleLife = 1.0;
                sfx.playClick();
              }
            }
          }
        }
        return;
      }

      // ---------------- 4. HOTEL SUITE EDIT MODE ----------------
      if (loc === 'room' && m === 'edit') {
        if (pId) {
          updateGhostAtPointer(e.clientX, e.clientY);
          const { valid, gx, gz, rot: placeRot, wall } = handles.ghostState;
          if (valid) {
            const cat = getCatalogItem(pId);
            sfx.playPlace();
            propsRef.current.onPlaceItem({
              catalogId: pId,
              gx,
              gz,
              rot: cat?.layer === 'wall' ? wallRotationFor(wall) : placeRot,
              wall,
              color: pColor,
              level: propsRef.current.buildLevel,
              active: cat?.interactive ? true : undefined,
              finish: propsRef.current.placingFinish ?? undefined,
              scale:
                (propsRef.current.placingScale ?? 1) !== 1
                  ? propsRef.current.placingScale
                  : undefined,
              yaw: propsRef.current.snap.rotation ? undefined : propsRef.current.placingYaw,
            });
          } else {
            sfx.playRemove();
          }
          return;
        }

        if (mUid) {
          updateGhostAtPointer(e.clientX, e.clientY);
          const { valid, gx, gz, rot: placeRot, wall } = handles.ghostState;
          if (valid) {
            const existing = list.find((it) => it.uid === mUid);
            const cat = existing ? getCatalogItem(existing.catalogId) : undefined;
            sfx.playPlace();
            propsRef.current.onFinishMove(
              mUid,
              gx,
              gz,
              cat?.layer === 'wall' ? wallRotationFor(wall) : placeRot,
              wall
            );
          } else {
            sfx.playRemove();
          }
          return;
        }

        const furHits = raycaster.intersectObjects(furnitureRoot.children, true);
        if (furHits.length > 0) {
          let obj: THREE.Object3D | null = furHits[0].object;
          while (obj && !obj.userData.uid) {
            obj = obj.parent;
          }
          if (obj?.userData.uid) {
            sfx.playClick();
            const additive = e.shiftKey || e.ctrlKey || e.metaKey;
            if (propsRef.current.onSelectUid) {
              propsRef.current.onSelectUid(obj.userData.uid, additive);
            } else {
              propsRef.current.onSelectItem(obj.userData.uid);
            }
            return;
          }
        }
        if (propsRef.current.onSelectUid) propsRef.current.onSelectUid(null, false);
        else propsRef.current.onSelectItem(null);
        return;
      }

      // ---------------- 5. HOTEL SUITE WALK MODE (OWN OR RESIDENT) ----------------
      if (loc === 'resident_room' && propsRef.current.activeResident) {
        const resHits = raycaster.intersectObject(residentNpcRig.root, true);
        if (resHits.length > 0) {
          av.residentGreetTimer = 4.0;
          propsRef.current.onEmoteChange('wave');
          propsRef.current.onNpcChat?.(
            propsRef.current.activeResident.name,
            propsRef.current.activeResident.greeting
          );
          sfx.playEmote();
          return;
        }
      }

      // Tapping either physical suite door walks to it and opens its menu;
      // permissions decide which actions are offered.
      const doorHits = raycaster.intersectObject(roomHandles.exitDoorGroup, true);
      if (doorHits.length > 0) {
        standUpFromSeat();
        av.pendingSeat = null; av.pendingAction = null;
        av.pendingNpcId = null;
        walkToDoor(entryDoorId());
        return;
      }
      const bathDoorHits = raycaster.intersectObject(roomHandles.bathroomDoor.group, true);
      if (bathDoorHits.length > 0) {
        standUpFromSeat();
        av.pendingSeat = null; av.pendingAction = null;
        av.pendingNpcId = null;
        walkToDoor(bathroomDoorIdNow());
        return;
      }

      if (tapAnchorAlongRay()) return;

      const furHits = raycaster.intersectObjects(furnitureRoot.children, true);
      if (furHits.length > 0) {
        let obj: THREE.Object3D | null = furHits[0].object;
        while (obj && !obj.userData.uid) {
          obj = obj.parent;
        }
        if (obj?.userData.uid) {
          const item = list.find((it) => it.uid === obj!.userData.uid);
          const cat = item ? getCatalogItem(item.catalogId) : undefined;
          if (item && cat) {
            if (cat.interactive) {
              if (loc === 'room') {
                sfx.playToggle(!item.active);
                propsRef.current.onToggleInteractive(item.uid);
                propsRef.current.onWalkHint?.(
                  `${cat.name} turned ${!item.active ? 'on' : 'off'}`
                );
              }
              return;
            }
            if (cat.sittable) {
              // The cushion under the pointer, not always the first one: a
              // two-seat sofa must sit where the player actually clicked.
              const seatTargets = itemSeatTargets(item);
              if (seatTargets.length > 0) {
                const hitPoint = furHits[0].point;
                let chosen = seatTargets[0];
                let bestDistance = Infinity;
                for (const candidate of seatTargets) {
                  const distance = Math.hypot(candidate.x - hitPoint.x, candidate.z - hitPoint.z);
                  if (distance < bestDistance) {
                    bestDistance = distance;
                    chosen = candidate;
                  }
                }
                if (beginInteraction(chosen)) return;
              }
            }
          }
        }
      }

      const floorHits = raycaster.intersectObject(activeFloorPlane());
      // Play View never accepts point-and-click movement; touch taps there are
      // interactions only. Isometric remains the click/tap-to-walk mode.
      if (propsRef.current.viewMode !== 'play' && floorHits.length > 0) {
        const pt = floorHits[0].point;
        standUpFromSeat();
        cancelInteraction();
        const path = findPath(av.x, av.z, pt.x, pt.z, list);
        if (path.length > 0) {
          av.path = path;
          propsRef.current.onEmoteChange('walk');
          const dest = path[path.length - 1];
          rippleMesh.position.set(dest.x, 0.03 + levelElevation(propsRef.current.buildLevel), dest.z);
          rippleLife = 1.0;
          sfx.playClick();
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (propsRef.current.viewMode === 'play') {
        handles.playCam.lastManualLookTime = performance.now();
        handles.playCam.targetDist = THREE.MathUtils.clamp(
          handles.playCam.targetDist + e.deltaY * 0.0025,
          2.1,
          6.5
        );
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      postFX?.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    // Frame-rate preference: skip rAF ticks without consuming clock delta, so
    // movement speed and animations stay correct at any cap.
    const minFrameMs = profile.frameCap > 0 ? 1000 / profile.frameCap - 0.5 : 0;
    let lastFrameAt = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let lastStreetLabel = '';
    let stairCooldown = 0;
    // Outdoor ISO spring-arm compression is independent of the GTA-style chase camera.
    let isoOcclusionScale = 1;
    let interiorZone = zoneForLocation(propsRef.current.location);
    let interiorFade = 1;
    let lastIsoAspect = camera.aspect;
    let nestedOrbit = false;
    let savedMaxDistance = 30;
    let savedMinPolar = 0.25;

    /** Keep rendered buses/stops in sync with the latest server state. */
    function syncTransit() {
      const inCity = propsRef.current.location === 'world';
      const vehicles = inCity ? propsRef.current.transitVehicles ?? [] : [];
      const seen = new Set<string>();
      for (const vehicle of vehicles) {
        seen.add(vehicle.id);
        let mesh = transitMeshes.get(vehicle.id);
        if (!mesh) {
          mesh =
            vehicle.kind === 'taxi'
              ? createTaxiMesh()
              : vehicle.kind === 'rail'
              ? createRailCarMesh(vehicle.color)
              : createTransitBusMesh();
          transitGroup.add(mesh);
          transitMeshes.set(vehicle.id, mesh);
        }
        // Rail cars run on the elevated 16th Street viaduct; road vehicles stay
        // on the asphalt. Keeps the two modes visually separate.
        mesh.position.set(vehicle.x, vehicle.kind === 'rail' ? 6.52 : 0.02, vehicle.z);
        mesh.rotation.y = vehicle.heading;
      }
      for (const [id, mesh] of [...transitMeshes]) {
        if (seen.has(id)) continue;
        transitGroup.remove(mesh);
        transitMeshes.delete(id);
      }

      const wantedStops = new Set<string>();
      if (inCity) {
        for (const line of propsRef.current.transitLines ?? []) {
          for (const stop of line.stops) {
            const key = `${line.id}:${stop.id}`;
            wantedStops.add(key);
            let marker = stopMarkers.get(key);
            if (!marker) {
              marker =
                line.kind === 'rail'
                  ? createRailStationMarker(line.color)
                  : createTransitStopMarker();
              transitGroup.add(marker);
              stopMarkers.set(key, marker);
            }
            marker.position.set(stop.x, 0, stop.z);
            // Platforms and signs face the lane. 0 and π keep a rail platform
            // parallel to 16th Street; π/2 would lay it across the viaduct.
            marker.rotation.y = stop.yaw ?? 0;
          }
        }
      }
      for (const [key, marker] of [...stopMarkers]) {
        if (wantedStops.has(key)) continue;
        transitGroup.remove(marker);
        stopMarkers.delete(key);
      }

      const wantedHubs = new Set<string>();
      if (inCity) {
        for (const hub of propsRef.current.transitHubs ?? []) {
          wantedHubs.add(hub.id);
          let hubMesh = hubMeshes.get(hub.id);
          if (!hubMesh) {
            hubMesh = createIntercityStation();
            transitGroup.add(hubMesh);
            hubMeshes.set(hub.id, hubMesh);
          }
          hubMesh.position.set(hub.x, 0, hub.z);
          hubMesh.rotation.y = Math.PI;
        }
      }
      for (const [id, mesh] of [...hubMeshes]) {
        if (wantedHubs.has(id)) continue;
        transitGroup.remove(mesh);
        hubMeshes.delete(id);
      }
      transitGroup.visible = inCity;
    }

    function tick(now?: number) {
      if (disposed) return;
      if (minFrameMs > 0 && typeof now === 'number') {
        if (now - lastFrameAt < minFrameMs) {
          frameId = requestAnimationFrame(tick);
          return;
        }
        lastFrameAt = now;
      }
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();

      const av = handles.avatarState;
      av.portalCooldown = Math.max(0, av.portalCooldown - delta);
      const currentLoc = propsRef.current.location;
      const currentView = propsRef.current.viewMode;
      const currentMode = propsRef.current.mode;
      const currentItems = propsRef.current.items;
      const storeyElevation =
        propsRef.current.location === 'room' || propsRef.current.location === 'resident_room'
          ? levelElevation(propsRef.current.buildLevel)
          : 0;
      const canWalk =
        !propsRef.current.modalOpen && (currentLoc !== 'room' || currentMode === 'walk');
      let isMoving = false;
      const held = (actionId: string) => bindingHeld(getBinding(actionId), keys);
      const sprinting = Boolean(held('sprint') || touchInput.sprint);
      const prevAvX = av.x;
      const prevAvZ = av.z;
      const ride = propsRef.current.ridingVehicle;

      // Touch input shares the keyboard code path.
      if (touchInput.interact) {
        touchInput.interact = false;
        if (!propsRef.current.modalOpen) getNearbyAction()?.execute();
      }
      if (touchInput.jump) {
        touchInput.jump = false;
        if (canWalk && av.jumpY <= 0.001) {
          if (av.seatedUid) standUpFromSeat();
          av.jumpVel = 4.4;
          sfx.playClick();
        }
      }
      if (touchInput.lookDx !== 0 || touchInput.lookDy !== 0) {
        if (currentView === 'play') {
          handles.playCam.lastManualLookTime = performance.now();
          handles.playCam.yaw -= touchInput.lookDx;
          handles.playCam.pitch = THREE.MathUtils.clamp(
            handles.playCam.pitch + touchInput.lookDy,
            -0.22,
            1.02
          );
        }
        touchInput.lookDx = 0;
        touchInput.lookDy = 0;
      }

      // The server owns the bus; ease the avatar onto its seat.
      if (ride) {
        const follow = 1 - Math.exp(-14 * delta);
        av.x += (ride.x - av.x) * follow;
        av.y += ((ride.y ?? 0.34) - av.y) * follow;
        av.z += (ride.z - av.z) * follow;
        av.yaw += shortestAngleDiff(av.yaw, ride.heading) * (1 - Math.exp(-10 * delta));
        av.path = [];
        av.pendingSeat = null; av.pendingAction = null;
        av.pendingPortal = null;
        av.pendingHallDoor = null;
        av.pendingNpcId = null;
      }

      // Auto-unstuck if avatar overlaps any couch/furniture/obstacle while standing
      if (canWalk && !av.seatedUid && !checkWalkableForLoc(av.x, av.z, currentLoc, currentItems)) {
        const safe = findNearestWalkable(av.x, av.z, av.x, av.z, currentLoc, currentItems);
        av.x = safe.x;
        av.z = safe.z;
      }

      // Vertical navigation: standing on a staircase on this storey climbs to
      // the next one; a staircase on the storey below (same tile) descends.
      stairCooldown = Math.max(0, stairCooldown - delta);
      if (canWalk && !av.seatedUid && currentLoc === 'room' && stairCooldown === 0) {
        const totalLevels = Math.max(1, propsRef.current.levelFloors?.length ?? 1);
        const level = propsRef.current.buildLevel;
        const stairAt = (candidateLevel: number) =>
          propsRef.current.itemsAll?.find((item) => {
            if ((item.level ?? 0) !== candidateLevel) return false;
            const cat = getCatalogItem(item.catalogId);
            if (!cat?.model || cat.model.kind !== 'stairs') return false;
            const [ew, ed] = getEffectiveSize(item.catalogId, item.rot);
            const minX = -GRID_SIZE / 2 + item.gx - 0.2;
            const maxX = minX + ew + 0.4;
            const minZ = -GRID_SIZE / 2 + item.gz - 0.2;
            const maxZ = minZ + ed + 0.4;
            return av.x > minX && av.x < maxX && av.z > minZ && av.z < maxZ;
          });
        const upStair = stairAt(level);
        const downStair = level > 0 ? stairAt(level - 1) : undefined;
        if (upStair && level + 1 < totalLevels) {
          stairCooldown = 1.4;
          propsRef.current.onLevelChange?.(level + 1);
          propsRef.current.onWalkHint?.(`Climbed to Level ${level + 2}`);
          sfx.playStep();
        } else if (downStair && level > 0) {
          stairCooldown = 1.4;
          propsRef.current.onLevelChange?.(level - 1);
          propsRef.current.onWalkHint?.(level === 1 ? 'Back on the ground floor' : `Went down to Level ${level}`);
          sfx.playStep();
        }
      }

      // 1. Input. Both views use camera-relative WASD movement; Isometric
      // additionally keeps click-to-walk available.
      let moveX = 0;
      let moveZ = 0;
      if (currentView === 'play') {
        if (held('playForward')) moveZ -= 1;
        if (held('playBack')) moveZ += 1;
        if (held('playLeft')) moveX -= 1;
        if (held('playRight')) moveX += 1;
        moveX += touchInput.moveX;
        moveZ += touchInput.moveZ;
      } else {
        // Custom bindings are authoritative; arrows no longer silently bypass a
        // remap. In Isometric Mode, WASD moves the avatar instead of dragging
        // the entire camera across the map.
        if (held('isoForward')) moveZ -= 1;
        if (held('isoBack')) moveZ += 1;
        if (held('isoLeft')) moveX -= 1;
        if (held('isoRight')) moveX += 1;
        if (currentMode === 'walk') {
          moveX += touchInput.moveX;
          moveZ += touchInput.moveZ;
        }
      }

      if (
        canWalk &&
        !ride &&
        (currentView === 'play' || currentView === 'isometric') &&
        (moveX !== 0 || moveZ !== 0)
      ) {
        {
          av.path = [];
          // Manual movement cancels an in-flight door approach as well as
          // other click-to-walk actions. Leaving this id set can reopen the
          // door modal after the player has already walked away.
          av.pendingDoorId = null;
          av.pendingAction = null;
          av.pendingSeat = null; av.pendingAction = null;
          av.pendingPortal = null;
          av.pendingHallDoor = null;
          av.pendingNpcId = null;
          if (av.seatedUid) {
            standUpFromSeat();
          }

          // Both gameplay views move relative to the current camera. In
          // Isometric Mode this gives WASD the familiar game feel while the
          // mouse remains responsible for orbiting the view.
          let fwdX: number;
          let fwdZ: number;
          let rightX: number;
          let rightZ: number;
          if (currentView === 'play') {
            fwdX = -Math.sin(handles.playCam.yaw);
            fwdZ = -Math.cos(handles.playCam.yaw);
            rightX = Math.cos(handles.playCam.yaw);
            rightZ = -Math.sin(handles.playCam.yaw);
          } else {
            camera.getWorldDirection(_vec3);
            _vec3.y = 0;
            if (_vec3.lengthSq() < 1e-6) _vec3.set(0, 0, -1);
            _vec3.normalize();
            fwdX = _vec3.x;
            fwdZ = _vec3.z;
            rightX = -_vec3.z;
            rightZ = _vec3.x;
            av.path = [];
            av.pendingDoorId = null;
            av.pendingAction = null;
            av.pendingSeat = null; av.pendingAction = null;
            av.pendingPortal = null;
            av.pendingHallDoor = null;
            av.pendingNpcId = null;
          }
          const dirX = rightX * moveX - fwdX * moveZ;
          const dirZ = rightZ * moveX - fwdZ * moveZ;

          const len = Math.hypot(dirX, dirZ) || 1;
          const nx = dirX / len;
          const nz = dirZ / len;
          const baseSpeed = currentLoc === 'world' ? 4.4 : 2.85;
          const speed = sprinting ? (currentLoc === 'world' ? 10.5 : 4.4) : baseSpeed;
          // Analogue stick: a half-deflected stick walks at half speed. Keys
          // and click-to-walk leave the magnitude at 1.
          const touchMagnitude = Math.min(1, Math.hypot(touchInput.moveX, touchInput.moveZ));
          const analog = touchMagnitude > 0 ? touchMagnitude : 1;
          const step = speed * analog * delta;

          const nextX = av.x + nx * step;
          const nextZ = av.z + nz * step;

          if (checkWalkableForLoc(nextX, av.z, currentLoc, currentItems)) av.x = nextX;
          if (checkWalkableForLoc(av.x, nextZ, currentLoc, currentItems)) av.z = nextZ;

          const targetYaw = Math.atan2(nx, nz);
          av.yaw += shortestAngleDiff(av.yaw, targetYaw) * (1 - Math.exp(-15 * delta));
          isMoving = true;

          // Auto-recentre only the Play View chase camera. Isometric follow
          // is handled by the orbit target below, preserving the user's angle.
          if (
            currentView === 'play' &&
            moveZ <= 0 &&
            performance.now() - handles.playCam.lastManualLookTime > 900
          ) {
            const targetCamYaw = av.yaw + Math.PI;
            handles.playCam.yaw +=
              shortestAngleDiff(handles.playCam.yaw, targetCamYaw) *
              (1 - Math.exp(-2.6 * delta));
          }
        }
      }

      // Isometric point-and-click walking remains available alongside direct movement.
      // Click-to-walk is Isometric-only, but an interaction the player already
      // committed to (a door, a seat, a counter) follows its path in both
      // camera modes, so Third-Person clicks are not dead ends.
      if (
        canWalk &&
        !ride &&
        (currentView === 'isometric' || av.pendingAction) &&
        av.path.length > 0
      ) {
        {
          const target = av.path[0];
          const dx = target.x - av.x;
          const dz = target.z - av.z;
          const dist = Math.hypot(dx, dz);
          const speed = currentLoc === 'world' ? 4.2 : 2.8;

          if (dist <= speed * delta + 0.04) {
            const targetIsWalkable = checkWalkableForLoc(
              target.x,
              target.z,
              currentLoc,
              currentItems
            );
            if (!targetIsWalkable) {
              av.path = [];
              av.pendingDoorId = null;
              av.pendingPortal = null;
              av.pendingAction = null;
              propsRef.current.onWalkHint?.('That spot is blocked. Choose a clear approach.');
              propsRef.current.onEmoteChange('idle');
            } else {
              av.x = target.x;
              av.z = target.z;
              av.path.shift();
              if (av.path.length === 0) {
                if (av.pendingAction) {
                  // Universal arrival: seats sit, doors transition, counters and
                  // mirrors run their registered action. One arrival path.
                  const action = av.pendingAction;
                  av.pendingAction = null;
                  av.lastInteractionAt = performance.now();
                  action.run();
                } else if (av.pendingDoorId) {
                  // Arrived at the door: open it and complete the transition.
                  const doorId = av.pendingDoorId;
                  av.pendingDoorId = null;
                  av.pendingPortal = null;
                  activateDoor(doorId);
                } else if (av.pendingPortal === 'toWorld') {
                  av.pendingPortal = null;
                  av.portalCooldown = 1.0;
                  propsRef.current.onChangeLocation('world');
                } else if (av.pendingPortal === 'toLobby') {
                  av.pendingPortal = null;
                  av.portalCooldown = 1.0;
                  propsRef.current.onChangeLocation('lobby');
                } else if (av.pendingPortal === 'toHallway') {
                  av.pendingPortal = null;
                  if (!doorIsOpen(entryDoorId())) {
                    propsRef.current.onWalkHint?.('Open the suite door before walking out.');
                    propsRef.current.onEmoteChange('idle');
                  } else {
                    av.portalCooldown = 1.0;
                    propsRef.current.onChangeLocation('hallway');
                  }
                } else if (av.pendingPortal === 'openDoorTerminal') {
                  av.pendingPortal = null;
                  releaseCursorForModal();
                  sfx.playClick();
                  propsRef.current.onOpenDoorTerminal();
                  propsRef.current.onEmoteChange('idle');
                } else if (av.pendingPortal === 'openGuestRoom') {
                  av.pendingPortal = null; av.portalCooldown = 1.0; releaseCursorForModal(); sfx.playClick();
                  propsRef.current.onEnterGuestRoom(); propsRef.current.onEmoteChange('idle');
                } else if (av.pendingPortal === 'openElevator') {
                  av.pendingPortal = null;
                  av.portalCooldown = 1.4;
                  releaseCursorForModal();
                  sfx.playElevatorDing();
                  propsRef.current.onOpenElevator();
                  propsRef.current.onEmoteChange('idle');
                } else if (av.pendingHallDoor) {
                  const roomNum = av.pendingHallDoor;
                  av.pendingHallDoor = null;
                  const slot = hallwayHandles.doors.find((d) => d.roomNumber === roomNum);
                  if (slot) {
                    if (slot.unlocked) {
                      av.portalCooldown = 1.0;
                      propsRef.current.onEnterSuiteFromHallway(roomNum);
                    } else if (slot.isPlayerSuite) {
                      sfx.playKeycardBeep();
                      propsRef.current.onUnlockHallwayDoor(roomNum);
                      propsRef.current.onWalkHint?.(
                        `Keycard accepted · Walk through to enter Suite ${roomNum}`
                      );
                    } else if (slot.resident) {
                      const res = slot.resident;
                      sfx.playIntercomRing();
                      propsRef.current.onWalkHint?.(`Ringing ${res.name} (Suite ${roomNum})...`);
                      window.setTimeout(() => {
                        sfx.playKeycardBeep();
                        propsRef.current.onUnlockHallwayDoor(roomNum);
                        propsRef.current.onNpcChat?.(
                          res.name,
                          `Door is unlocked — come on into Suite ${roomNum}!`
                        );
                      }, 550);
                    } else {
                      sfx.playRemove();
                      propsRef.current.onWalkHint?.(`Suite ${roomNum} is vacant`);
                    }
                  }
                  propsRef.current.onEmoteChange('idle');
                } else if (av.pendingSeat) {
                  const ps = av.pendingSeat;
                  av.pendingSeat = null; av.pendingAction = null;
                  sitOnSeat(ps.uid, ps.seatPos, ps.facingYaw, ps.exitPos);
                  propsRef.current.onEmoteChange('sit');
                } else if (av.pendingNpcId) {
                  const npc = mainWorld.npcs.find((n) => n.id === av.pendingNpcId);
                  av.pendingNpcId = null;
                  if (npc) {
                    av.yaw = Math.atan2(npc.x - av.x, npc.z - av.z);
                  }
                  propsRef.current.onEmoteChange('wave');
                } else {
                  propsRef.current.onEmoteChange('idle');
                }
              }
            }
          } else {
            const stepX = av.x + (dx / dist) * speed * delta;
            const stepZ = av.z + (dz / dist) * speed * delta;
            if (currentLoc === 'world') {
              let movedAny = false;
              if (
                isMainWorldPosWalkable(
                  stepX,
                  av.z,
                  mainWorld.obstacles,
                  0.28,
                  propsRef.current.mainDoorUnlocked
                )
              ) {
                av.x = stepX;
                movedAny = true;
              }
              if (
                isMainWorldPosWalkable(
                  av.x,
                  stepZ,
                  mainWorld.obstacles,
                  0.28,
                  propsRef.current.mainDoorUnlocked
                )
              ) {
                av.z = stepZ;
                movedAny = true;
              }
              if (!movedAny) {
                av.path = [];
                av.pendingDoorId = null;
                av.pendingAction = null;
                propsRef.current.onEmoteChange('idle');
              } else {
                isMoving = true;
              }
            } else {
              // Apply room/interior movement one axis at a time. The pathfinder
              // plans around furniture, but the old runtime branch moved directly
              // to stepX/stepZ without checking the collision grid, allowing the
              // avatar to clip through beds, wardrobes, desks and walls.
              let movedX = false;
              let movedZ = false;
              if (checkWalkableForLoc(stepX, av.z, currentLoc, currentItems)) {
                av.x = stepX;
                movedX = true;
              }
              if (checkWalkableForLoc(av.x, stepZ, currentLoc, currentItems)) {
                av.z = stepZ;
                movedZ = true;
              }
              isMoving = movedX || movedZ;
              if (!isMoving && av.path.length > 0) {
                av.path = [];
                // A blocked approach must release its pending interaction;
                // otherwise the avatar stays in a stale door-walk state.
                av.pendingDoorId = null;
                av.pendingAction = null;
                propsRef.current.onWalkHint?.('Can’t reach that door. Move closer and try again.');
                propsRef.current.onEmoteChange('idle');
              }
            }
            const targetYaw = Math.atan2(dx, dz);
            av.yaw += shortestAngleDiff(av.yaw, targetYaw) * (1 - Math.exp(-14 * delta));
          }
        }
      }

      // Smoothly match ground elevation in Main City (street vs sidewalk/plaza)
      if (currentLoc === 'world' && !av.seatedUid && !ride) {
        const groundY = getCityGroundY(av.x, av.z);
        av.y = THREE.MathUtils.lerp(av.y, groundY, 1 - Math.exp(-18 * delta));
      }

      // Isometric camera follows the avatar in every explorable space.
      // Hallways are intentionally constrained to their long axis; rooms,
      // lobbies, shops, the airport, and other interiors track both axes.
      // OrbitControls remains enabled, so the player can freely rotate 360°
      // around the moving focus without the camera snapping back to a preset.
      if (
        currentView === 'isometric' &&
        !handles.cameraAnim.active
      ) {
        const dpx = av.x - prevAvX;
        const dpz = currentLoc === 'hallway' ? 0 : av.z - prevAvZ;
        if (Math.abs(dpx) > 1e-5 || Math.abs(dpz) > 1e-5) {
          controls.target.x += dpx;
          controls.target.z += dpz;
          camera.position.x += dpx;
          camera.position.z += dpz;
        }
      }

      // Walk-through door & elevator triggers across all hotel spaces
      if (av.portalCooldown <= 0 && !propsRef.current.modalOpen) {
        const suiteEntryOpen = doorIsOpen(entryDoorId());

        if (
          (currentLoc === 'room' || currentLoc === 'resident_room') &&
          suiteEntryOpen &&
          av.x < -6.9 &&
          Math.abs(av.z - SUITE_DOOR_Z) < 0.56
        ) {
          av.portalCooldown = 1.0;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation('hallway');
        } else if (
          currentLoc === 'world' &&
          propsRef.current.mainDoorUnlocked &&
          Math.hypot(av.x - CITY_LAYOUT.loftDoorPos.x, av.z - CITY_LAYOUT.loftDoorPos.z) < 0.92
        ) {
          av.portalCooldown = 1.0;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation('lobby');
        } else if (
          currentLoc === 'world' &&
          Math.hypot(av.x - CITY_LAYOUT.airportDoorPos.x, av.z - CITY_LAYOUT.airportDoorPos.z) < 1.15
        ) {
          av.portalCooldown = 1.2;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation('airport');
        } else if (
          currentLoc === 'world' &&
          Math.hypot(av.x - CITY_LAYOUT.clothingStoreDoorPos.x, av.z - CITY_LAYOUT.clothingStoreDoorPos.z) < 1.15
        ) {
          av.portalCooldown = 1.2;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation('clothing_store');
        } else if (currentLoc === 'airport' && av.z > 35.0 && Math.abs(av.x) < 6.2) {
          av.portalCooldown = 1.2;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          citySpawnTargetRef.current = {
            x: CITY_LAYOUT.airportDoorPos.x,
            z: CITY_LAYOUT.airportDoorPos.z - 3.4,
          };
          cityArrivalViewRef.current = 'airport';
          propsRef.current.onChangeLocation('world');
        } else if (currentLoc === 'clothing_store' && av.z > 6.35 && Math.abs(av.x) < 2.2) {
          av.portalCooldown = 1.2;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          citySpawnTargetRef.current = {
            x: CITY_LAYOUT.clothingStoreDoorPos.x,
            z: CITY_LAYOUT.clothingStoreDoorPos.z + 3.4,
          };
          cityArrivalViewRef.current = 'store';
          propsRef.current.onChangeLocation('world');
        } else if (currentLoc === 'lobby' && lobbyAmenityPortal(av.x, av.z)) {
          const destination = lobbyAmenityPortal(av.x, av.z)!;
          av.portalCooldown = 1.2;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation(destination);
        } else if (
          amenityIdFor(currentLoc) &&
          (amenities[amenityIdFor(currentLoc)!].exitSide === 'west'
            ? av.x < amenities[amenityIdFor(currentLoc)!].exitLine &&
              Math.abs(av.z - amenities[amenityIdFor(currentLoc)!].entrancePos.z) <
                amenities[amenityIdFor(currentLoc)!].exitHalfWidth
            : av.z > amenities[amenityIdFor(currentLoc)!].exitLine &&
              Math.abs(av.x - amenities[amenityIdFor(currentLoc)!].entrancePos.x) <
                amenities[amenityIdFor(currentLoc)!].exitHalfWidth)
        ) {
          const leaving = amenityIdFor(currentLoc)!;
          av.portalCooldown = 1.2;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation(amenities[leaving].exitTo);
        } else if (currentLoc === 'boutique' && av.z > 6.35 && Math.abs(av.x) < 2.2) {
          av.portalCooldown = 1.2;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation('lobby');
        } else if (
          currentLoc === 'lobby' &&
          av.z > 52.6 &&
          Math.abs(av.x) < 4.2 &&
          propsRef.current.cityAccessAllowed !== false
        ) {
          av.portalCooldown = 1.0;
          av.path = [];
          av.pendingPortal = null;
          sfx.playToggle(true);
          propsRef.current.onChangeLocation('world');
        // Lift banks open their panel from the E prompt only. The old walk-in
        // trigger zones belonged to the small pre-Meridian floors; on the
        // Meridian plates they covered whole galleries and popped the panel
        // whenever a player stepped near a bank.
        } else if (currentLoc === 'hallway') {
          for (const d of hallwayHandles.doors) {
              if (!d.doorGroup.visible) continue;
              const doorState = doorRecord(d.doorId);
              const atThreshold = Math.hypot(av.x - d.x, av.z - d.z) < 1.25;
              if (doorState?.open && !doorState.locked && atThreshold) {
                av.portalCooldown = 1.0;
                av.path = [];
                av.pendingHallDoor = null;
                propsRef.current.onEnterSuiteFromHallway(d.roomNumber);
                break;
              }
          }
        }
      }

      // City directory: place the avatar at a chosen public destination.
      const travel = propsRef.current.travelRequest;
      if (travel && travel.at !== lastTravelAt) {
        lastTravelAt = travel.at;
        if (currentLoc !== 'world') {
          propsRef.current.onChangeLocation('world');
        }
        av.x = travel.x;
        av.z = travel.z;
        if (typeof travel.yaw === 'number') {
          av.yaw = travel.yaw;
          // Put the chase camera behind the avatar on the street side.
          handles.playCam.yaw = travel.yaw + Math.PI;
          handles.playCam.lastManualLookTime = 0;
        }
        av.path = [];
        av.pendingPortal = null;
        av.portalCooldown = 1.4;
        propsRef.current.onWalkHint?.(`Arrived at ${travel.label}`);
      }

      const interiorRoot =
        currentLoc === 'room' || currentLoc === 'resident_room'
          ? roomHandles.roomGroup
          : currentLoc === 'lobby'
            ? lobbyHandles.lobbyGroup
            : currentLoc === 'airport'
              ? airportHandles.airportGroup
              : currentLoc === 'clothing_store'
                ? clothingStoreHandles.storeGroup
                : amenityIdFor(currentLoc)
                  ? amenities[amenityIdFor(currentLoc)!].group
                  : currentLoc === 'boutique'
                    ? boutiqueHandles.storeGroup
                    : null;
      if (interiorRoot) {
        const nestedZones = zonesUnder(interiorRoot);
        interiorZone = resolveInteriorZone(
          interiorZone,
          av.x,
          av.z,
          nestedZones,
          zoneForLocation(currentLoc)
        );
        const nested = interiorZone.includes('/bath');
        const targetFade = nested ? 0 : 1;
        const previousFade = interiorFade;
        interiorFade += (targetFade - interiorFade) * Math.min(1, delta * 7);
        if (Math.abs(previousFade - targetFade) > 0.004 || Math.abs(interiorFade - targetFade) > 0.004) {
          for (const child of interiorRoot.children) {
            if (child.userData.zoneId) {
              child.visible = !nested || child.userData.zoneId === interiorZone;
              continue;
            }
            setTreeOpacity(child, interiorFade);
          }
        } else if (nested) {
          for (const child of interiorRoot.children) {
            if (child.userData.zoneId) child.visible = child.userData.zoneId === interiorZone;
          }
        }
        if (currentLoc === 'airport') airportHandles.setCeilingVisible(false);
        if (currentLoc === 'clothing_store') {
          const storeCeiling = clothingStoreHandles.storeGroup.getObjectByName('ceiling');
          if (storeCeiling) storeCeiling.visible = false;
        }
        if (currentLoc === 'boutique') {
          const boutiqueCeiling = boutiqueHandles.storeGroup.getObjectByName('ceiling');
          if (boutiqueCeiling) boutiqueCeiling.visible = false;
        }
        const amenityCeilingId = amenityIdFor(currentLoc);
        if (amenityCeilingId && !amenities[amenityCeilingId].ceilings) {
          const amenityCeiling = amenities[amenityCeilingId].group.getObjectByName('ceiling');
          if (amenityCeiling) amenityCeiling.visible = false;
        }
        const activeZone = nestedZones.find((zone) => zone.id === interiorZone);
        if (nested && activeZone) {
          const entered = !nestedOrbit;
          if (entered) {
            savedMaxDistance = controls.maxDistance;
            savedMinPolar = controls.minPolarAngle;
            nestedOrbit = true;
          }
          const cam = interiorCameraFor(activeZone);
          const frame = suiteCameraFrame(Math.max(cam.halfX, cam.halfZ));
          controls.maxDistance = frame.maxDistance;
          controls.minDistance = frame.minDistance;
          controls.minPolarAngle = frame.minPolarAngle;
          controls.maxPolarAngle = Math.PI / 2 - 0.1;
          handles.nestedCam = cam;
          if (entered) {
            handles.cameraAnim.pos.set(
              cam.originX + frame.offsetX,
              frame.offsetY,
              cam.originZ + frame.offsetZ
            );
            handles.cameraAnim.target.set(cam.originX, frame.targetY, cam.originZ);
            handles.cameraAnim.active = true;
          }
        } else if (nestedOrbit) {
          controls.maxDistance = savedMaxDistance;
          controls.minDistance = 5;
          controls.minPolarAngle = savedMinPolar;
          nestedOrbit = false;
          handles.nestedCam = null;
        }
      } else {
        interiorZone = zoneForLocation(currentLoc);
        if (interiorFade < 0.999) interiorFade = 1;
        if (nestedOrbit) {
          controls.maxDistance = savedMaxDistance;
          controls.minDistance = 5;
          controls.minPolarAngle = savedMinPolar;
          nestedOrbit = false;
          handles.nestedCam = null;
        }
      }

      // Health/stamina HUD is fed by the same movement step that moves the
      // avatar: sprinting costs stamina, walking and standing recover it.
      playerVitals.tick({
        deltaSeconds: delta,
        sprinting,
        moving: isMoving,
        inVehicle: Boolean(ride),
        suspended: Boolean(propsRef.current.modalOpen),
      });

      // Apply a door transition's landing point once per accepted transition:
      // the player stands just inside the door they used, not at a default spawn.
      const landing = propsRef.current.shellSpawn;
      if (landing && landing.id !== lastLandingIdRef.current) {
        lastLandingIdRef.current = landing.id ?? null;
        av.x = landing.x;
        av.z = landing.z;
        if (Number.isFinite(landing.yaw)) av.yaw = Number(landing.yaw);
        av.path = [];
        av.pendingDoorId = null;
        avatarRig.root.position.set(av.x, av.y ?? 0, av.z);
      }

      // Share player coords for live City Map & Street HUD
      if (propsRef.current.playerPoseRef) {
        propsRef.current.playerPoseRef.current.x = av.x;
        propsRef.current.playerPoseRef.current.y = av.y;
        propsRef.current.playerPoseRef.current.z = av.z;
        propsRef.current.playerPoseRef.current.zone = interiorZone;
        propsRef.current.playerPoseRef.current.yaw = av.yaw;
        propsRef.current.playerPoseRef.current.room = seatRoomId();
        propsRef.current.playerPoseRef.current.known = true;
      }
      if (currentLoc === 'world') {
        const label = getCityLocationLabel(av.x, av.z);
        if (label !== lastStreetLabel) {
          lastStreetLabel = label;
          propsRef.current.onCityStreetChange?.(label);
        }
      }

      if (av.jumpVel !== 0 || av.jumpY > 0) {
        av.jumpY += av.jumpVel * delta;
        av.jumpVel -= 14.5 * delta;
        if (av.jumpY <= 0) {
          av.jumpY = 0;
          av.jumpVel = 0;
        }
      }

      if (isMoving && av.jumpY <= 0.01) {
        av.stepTimer -= delta;
        if (av.stepTimer <= 0) {
          sfx.playStep();
          av.stepTimer = sprinting ? 0.22 : 0.32;
        }
      } else {
        av.stepTimer = 0.05;
      }

      // 2. Camera Update (Play View Third-Person GTA Chase vs Isometric Orbit)
      // Viewport changes (phone rotation, tablet split view, desktop resize)
      // refit the ISO arm and FOV. Play View keeps its own fixed lens.
      if (currentView !== 'play' && !handles.captureCameraLock) {
        const wantedFov = interiorFov(camera.aspect);
        if (Math.abs(camera.fov - wantedFov) > 0.01) {
          camera.fov = wantedFov;
          camera.updateProjectionMatrix();
        }
        if (Math.abs(camera.aspect - lastIsoAspect) > 0.01) {
          const previousAspect = lastIsoAspect;
          lastIsoAspect = camera.aspect;
          const half =
            currentLoc === 'lobby'
              ? 24
              : currentLoc === 'hallway'
                ? 12
                : currentLoc === 'airport'
                  ? 16
                  : currentLoc === 'clothing_store'
                    ? 10.5
                    : amenityIdFor(currentLoc)
                      ? AMENITY_FRAME[amenityIdFor(currentLoc)!].half
                      : currentLoc === 'boutique'
                        ? 10.5
                        : 7;
          // A phone rotation changes the aspect sharply. Refit the whole ISO
          // arm, not only its limits, so the character stays framed in portrait.
          if (Math.abs(camera.aspect - previousAspect) > 0.25) {
            frameInteriorCamera(controls, handles.cameraAnim, av.x, av.z, half, true, camera.aspect);
          } else {
            const frame = interiorFraming(half, camera.aspect);
            controls.maxDistance = Math.max(controls.maxDistance, frame.maxDistance);
            controls.minDistance = Math.min(controls.minDistance, frame.minDistance);
          }
        }
      }
      if (currentView === 'play') {
        const fwdX = -Math.sin(handles.playCam.yaw);
        const fwdZ = -Math.cos(handles.playCam.yaw);
        const rightX = Math.cos(handles.playCam.yaw);
        const rightZ = -Math.sin(handles.playCam.yaw);

        const targetX = av.x + rightX * 0.34;
        const targetY = av.y + 1.32 + av.jumpY * 0.45 + storeyElevation;
        const targetZ = av.z + rightZ * 0.34;

        // The distance eases so Z is a smooth zoom, never a cut.
        handles.playCam.dist = dampValue(
          handles.playCam.dist,
          handles.playCam.targetDist,
          10,
          delta
        );
        const horizDist = handles.playCam.dist * Math.cos(handles.playCam.pitch);
        const vertOffset = handles.playCam.dist * Math.sin(handles.playCam.pitch);

        let desiredX = targetX - fwdX * horizDist;
        let desiredY = Math.max(0.45, targetY + vertOffset);
        let desiredZ = targetZ - fwdZ * horizDist;

        // Spring-arm camera occlusion avoidance (outdoor skyscrapers & viaduct + indoor walls)
        let hitScale = 1.0;
        if (currentLoc === 'world') {
          hitScale = resolveCityCameraScale(
            targetX,
            targetY,
            targetZ,
            desiredX,
            desiredY,
            desiredZ,
            mainWorld.cameraOccluders
          );
        } else if (currentLoc === 'room' || currentLoc === 'resident_room') {
          // All four walls pull the chase camera in when it would cross them.
          const minWall = -GRID_SIZE / 2 + 0.35;
          const maxWall = GRID_SIZE / 2 - 0.35;
          if (desiredX < minWall && targetX > minWall) {
            hitScale = Math.min(hitScale, (targetX - minWall) / (targetX - desiredX));
          }
          if (desiredX > maxWall && targetX < maxWall) {
            hitScale = Math.min(hitScale, (maxWall - targetX) / (desiredX - targetX));
          }
          if (desiredZ < minWall && targetZ > minWall) {
            hitScale = Math.min(hitScale, (targetZ - minWall) / (targetZ - desiredZ));
          }
          if (desiredZ > maxWall && targetZ < maxWall) {
            hitScale = Math.min(hitScale, (maxWall - targetZ) / (desiredZ - targetZ));
          }
          hitScale = Math.max(0.28, hitScale);
        } else if (currentLoc === 'hallway') {
          // The residential plate is 124 m square, not the old 24 m gallery.
          const edge = 61.6;
          if (desiredX < -edge && targetX > -edge) hitScale = Math.min(hitScale, (targetX + edge) / (targetX - desiredX));
          if (desiredX > edge && targetX < edge) hitScale = Math.min(hitScale, (edge - targetX) / (desiredX - targetX));
          if (desiredZ < -edge && targetZ > -edge) hitScale = Math.min(hitScale, (targetZ + edge) / (targetZ - desiredZ));
          if (desiredZ > edge && targetZ < edge) hitScale = Math.min(hitScale, (edge - targetZ) / (desiredZ - targetZ));
          hitScale = Math.max(0.32, hitScale);
        } else if (amenityIdFor(currentLoc) && amenities[amenityIdFor(currentLoc)!].bounds) {
          // Keep the chase camera inside the floor's outer walls. The bounds
          // carry a metre of slack past the plate edge; the arm stops 0.5 m
          // inside the wall so the player is never framed from outside it.
          const b = amenities[amenityIdFor(currentLoc)!].bounds!;
          const lo = { x: b.minX + 1.2, z: b.minZ + 1.2 };
          const hi = { x: b.maxX - 1.2, z: b.maxZ - 1.2 };
          if (desiredX < lo.x && targetX > lo.x) hitScale = Math.min(hitScale, (targetX - lo.x) / (targetX - desiredX));
          if (desiredX > hi.x && targetX < hi.x) hitScale = Math.min(hitScale, (hi.x - targetX) / (desiredX - targetX));
          if (desiredZ < lo.z && targetZ > lo.z) hitScale = Math.min(hitScale, (targetZ - lo.z) / (targetZ - desiredZ));
          if (desiredZ > hi.z && targetZ < hi.z) hitScale = Math.min(hitScale, (hi.z - targetZ) / (desiredZ - targetZ));
          hitScale = Math.max(0.32, hitScale);
        } else if (currentLoc === 'lobby') {
          if (desiredX < -8.6 && targetX > -8.6) {
            hitScale = Math.min(hitScale, (targetX - -8.6) / (targetX - desiredX));
          }
          if (desiredZ < -7.6 && targetZ > -7.6) {
            hitScale = Math.min(hitScale, (targetZ - -7.6) / (targetZ - desiredZ));
          }
          hitScale = Math.max(0.32, hitScale);
        }

        // Fast pull-in when occluded, smooth release when clear
        const scaleRate = hitScale < handles.playCam.currentScale ? 22 : 6;
        handles.playCam.currentScale = THREE.MathUtils.lerp(
          handles.playCam.currentScale,
          hitScale,
          1 - Math.exp(-scaleRate * delta)
        );
        desiredX = targetX + (desiredX - targetX) * handles.playCam.currentScale;
        desiredY = targetY + (desiredY - targetY) * handles.playCam.currentScale;
        desiredZ = targetZ + (desiredZ - targetZ) * handles.playCam.currentScale;
        if (currentLoc === 'world') {
          desiredY = Math.max(getCityGroundY(desiredX, desiredZ) + 0.45, desiredY);
        }

        const camK = 14;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredX, camK, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredY, camK, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredZ, camK, delta);
        _lookTarget.set(targetX, targetY, targetZ);
        camera.lookAt(_lookTarget);
      } else {
        if (!handles.cameraAnim.active && !propsRef.current.followCharacter) {
          const targetY = 0.85 + storeyElevation;
          const deltaY = targetY - controls.target.y;
          controls.target.y = THREE.MathUtils.damp(controls.target.y, targetY, 6, delta);
          camera.position.y += deltaY * (1 - Math.exp(-6 * delta));
        }
        if (handles.cameraAnim.active) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            handles.cameraAnim.pos.x,
            6,
            delta
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            handles.cameraAnim.pos.y,
            6,
            delta
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            handles.cameraAnim.pos.z,
            6,
            delta
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            handles.cameraAnim.target.x,
            6,
            delta
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            handles.cameraAnim.target.y,
            6,
            delta
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            handles.cameraAnim.target.z,
            6,
            delta
          );
          if (
            camera.position.distanceTo(handles.cameraAnim.pos) < 0.03 &&
            controls.target.distanceTo(handles.cameraAnim.target) < 0.03
          ) {
            handles.cameraAnim.active = false;
          }
        }
        // Follow Character: translate the target and camera onto the avatar
        // while preserving the player's orbit angle and zoom distance.
        if (propsRef.current.followCharacter && !handles.cameraAnim.active && !handles.captureCameraLock) {
          const follow = followCamera({
            camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
            target: { x: controls.target.x, y: controls.target.y, z: controls.target.z },
            focus: { x: av.x, y: av.y + 1.0 + storeyElevation, z: av.z },
            delta,
          });
          camera.position.set(follow.camera.x, follow.camera.y, follow.camera.z);
          controls.target.set(follow.target.x, follow.target.y, follow.target.z);
        }
        // In the outdoor city, ISO always keeps the active avatar as its focus.
        // Compress the orbit arm before it crosses a building so façades cannot
        // hide the player. This is deliberately separate from Play View's chase
        // camera and does not alter room/lobby camera behavior.
        const venueNow =
          currentLoc === 'world'
            ? CITY_VENUES.find((venue) => venue.id === findCityVenueAt(av.x, av.z))
            : undefined;
        if (venueNow) {
          isoOcclusionScale = 1;
          handles.venueCeiling = venueNow.ceiling;
          if (handles.venueFramedId !== venueNow.id) {
            handles.venueFramedId = venueNow.id;
            const span = Math.min(venueNow.u1 - venueNow.u0, venueNow.z1 - venueNow.z0) / 2;
            frameInteriorCamera(controls, handles.cameraAnim, av.x, av.z, Math.max(span, 7), true, camera.aspect);
          }
        } else if (handles.venueCeiling) {
          controls.maxDistance = 48;
          controls.minPolarAngle = 0.25;
          handles.venueCeiling = 0;
          handles.venueFramedId = null;
        }
        if (currentLoc === 'world' && !venueNow && !handles.cameraAnim.active && !handles.captureCameraLock) {
          const focusX = av.x;
          const focusY = av.y + 1.0;
          const focusZ = av.z;
          // OrbitControls operates on the compressed camera from the prior
          // frame. Recover its intended orbit arm before testing, otherwise a
          // clear compressed ray would immediately release and oscillate.
          const previousScale = Math.max(0.22, isoOcclusionScale);
          const rawCameraX = focusX + (camera.position.x - focusX) / previousScale;
          const rawCameraY = focusY + (camera.position.y - focusY) / previousScale;
          const rawCameraZ = focusZ + (camera.position.z - focusZ) / previousScale;
          const hitScale = resolveCityCameraScale(
            focusX, focusY, focusZ,
            rawCameraX, rawCameraY, rawCameraZ,
            mainWorld.cameraOccluders
          );
          const scaleRate = hitScale < isoOcclusionScale ? 24 : 4.5;
          isoOcclusionScale = THREE.MathUtils.damp(isoOcclusionScale, hitScale, scaleRate, delta);
          camera.position.set(
            focusX + (rawCameraX - focusX) * isoOcclusionScale,
            focusY + (rawCameraY - focusY) * isoOcclusionScale,
            focusZ + (rawCameraZ - focusZ) * isoOcclusionScale
          );
          controls.target.set(focusX, focusY, focusZ);
        } else if (currentLoc !== 'world') {
          isoOcclusionScale = 1;
        }
        // Close zoom may sit inside the orbit's normal minimum; restore the
        // wide range once the camera is home and Z is off.
        if (
          !handles.cameraAnim.active &&
          !propsRef.current.closeZoom &&
          !nestedOrbit &&
          controls.minDistance !== 5.0
        ) {
          controls.minDistance = 5.0;
        }
        controls.update();
      }

      // Design studio: frame the edited room and apply the draft to that one
      // shell unit. This is a camera and a local draft; it never changes the
      // player's position, location or network shell.
      const studioTick = propsRef.current.designStudio;
      if (studioTick) {
        const unitNow = studioUnitFor(studioTick.shellId);
        const studioKey = unitNow ? `${studioTick.shellId}|${studioTick.revision}` : '';
        if (unitNow && studioKey !== lastStudioKey) {
          lastStudioKey = studioKey;
          unitNow.manager.load(unitNow.unitId);
          unitNow.manager.rebuild(unitNow.unitId, studioTick.design as ShellDesignInput);
        }
        if (studioTick.active) {
          // Show the interior that owns the edited room and hide the rest, so a
          // studio opened from a suite still frames the public room.
          const ownerContainer = unitNow ? shellManagerContainers[unitNow.key] ?? null : null;
          if (ownerContainer) {
            for (const container of allInteriorContainers) container.visible = container === ownerContainer;
          }
          for (const [key, manager] of Object.entries(handles.shellManagers)) {
            manager.isolate(
              unitNow?.key === key ? unitNow.unitId : null,
              unitNow?.key === key && unitNow ? isolationKeep(key, unitNow.unitId) : []
            );
          }
          const volume = unitNow?.shell ? shellVolume(unitNow.shell) : null;
          if (volume) {
            const cx = volume.x + volume.w / 2;
            const cz = volume.z + volume.d / 2;
            const span = Math.max(volume.w, volume.d, 6);
            // A close, readable view of one room, even in a very long hall.
            const reach = Math.min(18, Math.max(6, span * 0.7));
            handles.cameraAnim.active = false;
            controls.enabled = false;
            controls.target.set(cx, 0.7, cz);
            camera.position.set(cx + reach * 0.78, Math.max(6.5, reach), cz + reach * 0.95);
            camera.lookAt(cx, 0.7, cz);
            studioFill.position.set(cx, Math.max(8, reach), cz);
          }
          studioFill.intensity = 1.15;
          avatarRig.root.visible = false;
          const groupNow = unitNow?.manager.group(unitNow.unitId) ?? null;
          // Open-dollhouse view, like the rest of the interiors: the room's own
          // walls and ceiling stay in the model but do not block the camera.
          const wallsNow = groupNow?.getObjectByName('shell-walls');
          if (wallsNow) wallsNow.visible = false;
          const matches: THREE.Object3D[] = [];
          if (groupNow && studioTick.selectedUid) {
            groupNow.traverse((object) => {
              if (object.userData.designUid === studioTick.selectedUid) matches.push(object);
            });
          }
          const target = matches[0] ?? null;
          if (target) {
            const box = new THREE.Box3().setFromObject(target);
            if (!box.isEmpty()) {
              const size = box.getSize(new THREE.Vector3());
              const middle = box.getCenter(new THREE.Vector3());
              studioOutline.position.copy(middle);
              studioOutline.scale.set(size.x + 0.1, size.y + 0.1, size.z + 0.1);
              studioOutline.visible = true;
            }
          } else {
            studioOutline.visible = false;
          }
        } else {
          // Inactive bridge: the published design was rebuilt after exit, so
          // the camera and the avatar return to normal play.
          studioOutline.visible = false;
          studioFill.intensity = 0;
          avatarRig.root.visible = true;
          controls.enabled = propsRef.current.viewMode !== 'play';
          const wallsNow = unitNow?.manager.group(unitNow.unitId)?.getObjectByName('shell-walls');
          if (wallsNow) wallsNow.visible = true;
          syncInteriorContainers();
        }
      } else if (lastStudioKey) {
        lastStudioKey = '';
        studioOutline.visible = false;
        studioFill.intensity = 0;
        avatarRig.root.visible = true;
        controls.enabled = propsRef.current.viewMode !== 'play';
        syncInteriorContainers();
      }

      // Rotating four-wall cutaway. Computed from the camera's final position in
      // BOTH modes, so a 360° orbit works at either zoom distance: any wall the
      // camera has passed outside of is hidden, and returns when it comes back.
      const inSuite = currentLoc === 'room' || currentLoc === 'resident_room';
      const inLobby = currentLoc === 'lobby';
      const inHallway = currentLoc === 'hallway';
      const nestedCam = handles.nestedCam;
      const subject = { x: av.x, z: av.z };
      const camPoint = { x: camera.position.x, z: camera.position.z };
      const cut = nestedCam
        ? cutawayAroundSubject(
            camPoint,
            subject,
            { x: nestedCam.originX, z: nestedCam.originZ },
            nestedCam.halfX,
            nestedCam.halfZ,
            handles.wallCut
          )
        : inSuite
          ? cutawayAroundSubject(camPoint, subject, { x: 0, z: 0 }, GRID_SIZE / 2, GRID_SIZE / 2, handles.wallCut)
          : inLobby
            ? cutawayAroundSubject(camPoint, subject, { x: 0, z: 0 }, 16, 12, handles.wallCut)
            : inHallway
              ? cutawayAroundSubject(camPoint, subject, { x: 0, z: 0 }, 12, 4.2, handles.wallCut)
              : currentLoc === 'airport'
                ? cutawayAroundSubject(
                    camPoint,
                    subject,
                    {
                      x: (AIRPORT_BOUNDS.minX + AIRPORT_BOUNDS.maxX) / 2,
                      z: (AIRPORT_BOUNDS.minZ + AIRPORT_BOUNDS.maxZ) / 2,
                    },
                    (AIRPORT_BOUNDS.maxX - AIRPORT_BOUNDS.minX) / 2,
                    (AIRPORT_BOUNDS.maxZ - AIRPORT_BOUNDS.minZ) / 2,
                    handles.wallCut
                  )
                : currentLoc === 'clothing_store'
                  ? cutawayAroundSubject(camPoint, subject, { x: 0, z: 0 }, 10.5, 7.5, handles.wallCut)
                  : amenityIdFor(currentLoc)
                    ? cutawayAroundSubject(
                        camPoint,
                        subject,
                        { x: 0, z: 0 },
                        AMENITY_FRAME[amenityIdFor(currentLoc)!].hx,
                        AMENITY_FRAME[amenityIdFor(currentLoc)!].hz,
                        handles.wallCut
                      )
                    : currentLoc === 'boutique'
                      ? cutawayAroundSubject(camPoint, subject, { x: 0, z: 0 }, 10.5, 7.5, handles.wallCut)
                      : currentLoc === 'world'
                    ? (() => {
                        // Destinations are dollhouses, exactly like the suite in
                        // iso mode: the roof is open and the walls between the
                        // camera and the room drop away whether you stand
                        // inside or out on the street.
                        const camU = worldToU(camera.position.x, camera.position.z);
                        const subjectU = worldToU(av.x, av.z);
                        const insideId = findCityVenueAt(av.x, av.z);
                        for (const venue of CITY_VENUES) {
                          const origin = {
                            x: (venue.u0 + venue.u1) / 2,
                            z: (venue.z0 + venue.z1) / 2,
                          };
                          const previous = handles.venueCuts.get(venue.id) ?? {
                            north: false,
                            south: false,
                            east: false,
                            west: false,
                          };
                          const next = cutawayAroundSubject(
                            { x: camU, z: camera.position.z },
                            venue.id === insideId ? { x: subjectU, z: av.z } : origin,
                            origin,
                            (venue.u1 - venue.u0) / 2,
                            (venue.z1 - venue.z0) / 2,
                            previous
                          );
                          handles.venueCuts.set(venue.id, next);
                          mainWorld.setVenueWallCutaway(venue.id, next);
                        }
                        return { north: false, south: false, east: false, west: false };
                      })()
                    : { north: false, south: false, east: false, west: false };

      // The isolated room has its own four wall groups, so the camera can orbit
      // around that room without exposing a neighbouring shell.
      if (!propsRef.current.designStudio?.active && propsRef.current.shellId) {
        const roomShell = shellById(propsRef.current.shellId);
        const managerKey =
          currentLoc === 'lobby'
            ? 'lobby'
            : currentLoc === 'rooftop'
              ? 'rooftop'
              : amenityIdFor(currentLoc)
                ? `amenity:${amenityIdFor(currentLoc)}`
                : null;
        const manager = managerKey ? handles.shellManagers[managerKey] : null;
        const unitId = roomShell ? geometryIdForShell(roomShell.id) : null;
        const wallRoot = unitId ? manager?.group(unitId)?.getObjectByName('shell-walls') : null;
        if (roomShell && roomShell.category !== 'circulation' && wallRoot) {
          const rect = roomShell.rect;
          const shellCut = cutawayAroundSubject(
            camPoint,
            subject,
            { x: rect.x + rect.w / 2, z: rect.z + rect.d / 2 },
            rect.w / 2,
            rect.d / 2,
            handles.wallCut
          );
          for (const side of ['north', 'south', 'east', 'west'] as const) {
            const wall = wallRoot.getObjectByName(`shell-wall-${side}`);
            if (wall) wall.visible = !shellCut[side];
          }
        }
      }

      if (
        cut.north !== handles.wallCut.north ||
        cut.south !== handles.wallCut.south ||
        cut.east !== handles.wallCut.east ||
        cut.west !== handles.wallCut.west
      ) {
        handles.wallCut = cut;
        if (nestedCam) {
          const root =
            inSuite
              ? handles.roomHandles.roomGroup
              : inLobby
                ? handles.lobbyHandles.lobbyGroup
                : currentLoc === 'airport'
                  ? handles.airportHandles.airportGroup
                  : currentLoc === 'clothing_store'
                    ? handles.clothingStoreHandles.storeGroup
                    : amenityIdFor(currentLoc)
                      ? handles.amenities[amenityIdFor(currentLoc)!].group
                      : currentLoc === 'boutique'
                        ? handles.boutiqueHandles.storeGroup
                        : null;
          const bath = root?.children.find((child) => child.userData.zoneId === interiorZone);
          if (bath) applyBathroomCutaway(bath, cut, false);
        }         else if (inSuite) handles.roomHandles.setWallCutaway(cut);
        else if (inLobby) handles.lobbyHandles.setWallCutaway(cut);
        else if (inHallway) handles.hallwayHandles.setWallCutaway(cut);
        else if (currentLoc === 'airport') handles.airportHandles.setWallCutaway(cut);
        else if (currentLoc === 'clothing_store') handles.clothingStoreHandles.setWallCutaway(cut);
        else if (amenityIdFor(currentLoc)) {
          handles.amenities[amenityIdFor(currentLoc)!].setWallCutaway(cut);
        }
        else if (currentLoc === 'boutique') handles.boutiqueHandles.setWallCutaway(cut);
      }
      const zoneRoot =
        inSuite
          ? handles.roomHandles.roomGroup
          : inLobby
            ? handles.lobbyHandles.lobbyGroup
            : currentLoc === 'airport'
              ? handles.airportHandles.airportGroup
              : currentLoc === 'clothing_store'
                ? handles.clothingStoreHandles.storeGroup
                : amenityIdFor(currentLoc)
                  ? handles.amenities[amenityIdFor(currentLoc)!].group
                  : currentLoc === 'boutique'
                    ? handles.boutiqueHandles.storeGroup
                    : null;
      if (zoneRoot) {
        for (const child of zoneRoot.children) {
          if (!child.userData.zoneId) continue;
          if (handles.nestedCam && child.userData.zoneId === interiorZone) {
            applyBathroomCutaway(child, cut, false);
          } else if (!handles.nestedCam) {
            applyBathroomCutaway(child, { north: false, south: false, east: false, west: false }, true);
          }
        }
      }
      // Door rendering, prompts and the ceiling occlusion pass all run after
      // the camera has settled, so their decisions match what is on screen.
      syncDoorRigs();
      if (inSuite) {
        roomHandles.entryDoorRig.update(delta);
        roomHandles.bathroomDoor.update(delta);
      } else if (inLobby) {
        for (const rig of lobbyHandles.interactiveDoors) rig.update(delta);
      }
      const nearbyDoorNow = doorNearby(subject);
      for (const rig of doorRigsHere()) {
        rig.setHighlighted(Boolean(nearbyDoorNow && nearbyDoorNow.id === rig.id));
      }
      if (inSuite) {
        interiorOcclusion.update({
          camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          player: subject,
          bounds: { minX: -GRID_SIZE / 2, maxX: GRID_SIZE / 2, minZ: -GRID_SIZE / 2, maxZ: GRID_SIZE / 2 },
          delta,
        });
      } else if (inLobby) {
        interiorOcclusion.update({
          camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          player: subject,
          // The whole Meridian Level 1 plate (x -106..106, z -58..54).
          bounds: { minX: -108, maxX: 108, minZ: -60, maxZ: 56 },
          delta,
        });
      } else if (inHallway) {
        interiorOcclusion.update({
          camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          player: subject,
          // The full residential gallery, wing to wing, not the old 24 m hall.
          bounds: { minX: -110, maxX: 110, minZ: -80, maxZ: 80 },
          delta,
        });
      } else if (amenityIdFor(currentLoc) && amenities[amenityIdFor(currentLoc)!].bounds) {
        interiorOcclusion.update({
          camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
          player: subject,
          bounds: amenities[amenityIdFor(currentLoc)!].bounds!,
          delta,
        });
      } else {
        interiorOcclusion.clear();
      }

      // Wall-mounted decor follows its wall every frame, so art placed or
      // recoloured while a wall is hidden cannot pop back into view.
      for (const item of currentItems) {
        if (!item.wall) continue;
        const group = handles.furnitureMap.get(item.uid);
        if (!group) continue;
        const wanted = inSuite ? !cut[item.wall] : true;
        if (group.visible !== wanted) group.visible = wanted;
      }

      // Proximity prompt check in BOTH Play View and Isometric Walk!
      const nearby = getNearbyAction();
      const nextLabel = handles.capturePrompt ?? (nearby ? nearby.label : null);
      if (nextLabel !== lastPrompt) {
        lastPrompt = nextLabel;
        propsRef.current.onProximityPrompt?.(nextLabel);
      }

      // Suite and bathroom leaves animate from the authoritative door record
      // (see syncDoorRigs above); proximity alone never opens a door.
      av.doorSwingTimer = 0;

      if (av.seatedUid && (currentLoc === 'room' || currentLoc === 'resident_room')) {
        // Multi-seat ids carry a `::seat` suffix; the item is still the owner.
        const seatedItemUid = furnitureItemUid(av.seatedUid);
        const seatItem = currentItems.find((it) => it.uid === seatedItemUid);
        if (!seatItem) {
          standUpFromSeat();
          propsRef.current.onEmoteChange('idle');
        }
      }

      const interiorShot =
        typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('dev') === 'capture-interior'
          ? new URLSearchParams(window.location.search).get('shot')
          : null;
      if (interiorShot === 'mirror') {
        av.x = 5.15;
        av.z = -4.9;
        av.yaw = Math.PI;
      } else if (interiorShot === 'floor1-atrium') {
        av.x = 0;
        av.z = -8;
        av.yaw = 0;
      } else if (interiorShot === 'floor1-fashion') {
        av.x = -40;
        av.z = 0;
        av.yaw = -Math.PI / 2;
      } else if (interiorShot === 'floor1-dining') {
        av.x = 40;
        av.z = 0;
        av.yaw = Math.PI / 2;
      } else if (interiorShot === 'floor1-entertainment') {
        av.x = 0;
        av.z = -40;
        av.yaw = Math.PI;
      } else if (interiorShot === 'floor1-lifestyle') {
        av.x = 0;
        av.z = 40;
        av.yaw = 0;
      } else if (interiorShot === 'guest-tv' || interiorShot === 'guest-dresser') {
        av.x = -2.2;
        av.z = -2.4;
        av.yaw = 0.6;
      } else if (interiorShot === 'suite-tv') {
        av.x = 3.2;
        av.z = 2.4;
        av.yaw = Math.PI;
      } else if (interiorShot === 'roof-pool') {
        // South pool deck, looking north across the water.
        av.x = 30;
        av.z = -24.6;
        av.yaw = 0;
      } else if (interiorShot === 'roof-bar') {
        // Bar terrace, back to the lift, looking along the counter.
        av.x = 0;
        av.z = -33.2;
        av.yaw = Math.PI;
      } else if (interiorShot === 'roof-lounge') {
        // The large lounge, looking across the fire seat to the garden.
        av.x = -37;
        av.z = -9;
        av.yaw = 0.35;
      } else if (interiorShot === 'roof-cabanas') {
        // Cabana row, looking north along the daybeds.
        av.x = 28;
        av.z = -9.5;
        av.yaw = 0;
      } else if (interiorShot === 'roof-arrival') {
        // Arrival court, looking south from the Bank A mat.
        av.x = -1;
        av.z = -13.5;
        av.yaw = Math.PI;
      } else if (interiorShot === 'roof') {
        // Arrival mat by Bank A, the roof's whole deck beyond.
        av.x = -6;
        av.z = -18;
        av.yaw = 0;
      }
      avatarRig.root.position.set(av.x, av.y + (av.seatedUid ? 0 : storeyElevation), av.z);
      avatarRig.root.rotation.y = av.yaw;
      avatarRig.shadowPlane.visible = !av.seatedUid;

      const effectiveEmote: EmoteType = isMoving
        ? sprinting ? 'run' : 'walk'
        : av.seatedUid
        ? av.seatedKind === 'bed'
          ? 'lie'
          : 'sit'
        : propsRef.current.activeEmote;

      const animElapsed = isMoving && sprinting ? elapsed * 1.35 : elapsed;
      const actualMoveSpeed = isMoving
        ? Math.hypot(av.x - prevAvX, av.z - prevAvZ) / Math.max(delta, 1e-4)
        : 0;
      avatarRig.updateAnimation(effectiveEmote, isMoving, animElapsed, delta, av.jumpY, {
        speed: actualMoveSpeed,
      });

      // Co-presence: a repeated hallway or suite coordinate is not the same
      // room. The same rule drives the HUD list, voice and the server relay.
      const selfScene = {
        location: currentLoc,
        floor:
          currentLoc === 'hallway'
            ? propsRef.current.hallwayFloor
            : currentLoc === 'rooftop'
              ? 9
              : currentLoc === 'casino' || currentLoc === 'entertainment-wing'
                ? 2
                : currentLoc === 'resident_room'
                  ? propsRef.current.activeResident?.floor ?? propsRef.current.playerSuiteFloor
                  : currentLoc === 'room'
                    ? propsRef.current.playerSuiteFloor
                    : 1,
        room:
          currentLoc === 'room'
            ? propsRef.current.playerSuiteNumber ?? null
            : currentLoc === 'resident_room'
              ? propsRef.current.activeResident?.roomNumber ?? null
              : null,
        // Remote bodies are shown only in the same networked shell.
        shell: propsRef.current.shellId ?? null,
      };

      // Remote players: interpolate toward their last server position.
      for (const entry of handles.remoteRigs.values()) {
        _vec3.set(entry.target.x, entry.target.y, entry.target.z);
        const remaining = entry.rig.root.position.distanceTo(_vec3);
        // A stationary player must settle exactly on the last server position;
        // otherwise the tail of the easing reads as sliding on the spot.
        if (!entry.moving && remaining < 0.08) entry.rig.root.position.copy(_vec3);
        else entry.rig.root.position.lerp(_vec3, 1 - Math.exp(-12 * delta));
        const sameInterior =
          entry.location === currentLoc ||
          ((currentLoc === 'room' || currentLoc === 'resident_room') &&
            (entry.location === 'room' || entry.location === 'resident_room')) ||
          (currentLoc === 'world' && entry.location === 'transit');
        const sameScene =
          isSameScene(selfScene, entry) || (currentLoc === 'world' && entry.location === 'transit');
        entry.rig.root.visible =
          sameInterior && sameScene && (!handles.nestedCam || entry.zone === interiorZone);
        entry.nameTag.visible =
          entry.rig.root.visible &&
          Boolean(propsRef.current.selectedRemoteConnId) &&
          propsRef.current.selectedRemoteConnId === (entry.rig.root.userData.remoteConnId as string);
        entry.rig.root.rotation.y +=
          shortestAngleDiff(entry.rig.root.rotation.y, entry.target.yaw) *
          (1 - Math.exp(-10 * delta));
        entry.rig.updateAnimation(entry.emote, entry.moving, elapsed + entry.phase, delta, 0);
      }

      if (rippleLife > 0) {
        rippleLife = Math.max(0, rippleLife - delta * 1.9);
        const s = 1 + (1 - rippleLife) * 1.4;
        rippleMesh.scale.set(s, s, 1);
        (rippleMesh.material as THREE.MeshBasicMaterial).opacity = rippleLife * 0.75;
      }

      // Per-location animations
      if (currentLoc === 'room' || currentLoc === 'resident_room') {
        for (const item of currentItems) {
          const grp = handles.furnitureMap.get(item.uid);
          if (!grp) continue;
          const popT = handles.popAnimations.get(item.uid);
          if (popT !== undefined) {
            const nextT = Math.min(1, popT + delta * 4.5);
            handles.popAnimations.set(item.uid, nextT);
            const ease =
              nextT < 1
                ? 1 - Math.pow(1 - nextT, 3) + Math.sin(nextT * Math.PI) * 0.14
                : 1;
            grp.scale.setScalar(ease);
            if (nextT >= 1) handles.popAnimations.delete(item.uid);
          }
          updateFurnitureAnimations(grp, item, elapsed, delta);
        }

        if (currentLoc === 'resident_room' && residentNpcRig.root.visible) {
          const targetYaw = Math.atan2(av.x - RESIDENT_NPC_POS.x, av.z - RESIDENT_NPC_POS.z);
          residentNpcRig.root.rotation.y +=
            shortestAngleDiff(residentNpcRig.root.rotation.y, targetYaw) *
            (1 - Math.exp(-7 * delta));
          let resEmote: EmoteType = 'idle';
          if (av.residentGreetTimer > 0) {
            av.residentGreetTimer -= delta;
            resEmote = 'wave';
          }
          residentNpcRig.updateAnimation(resEmote, false, elapsed + 1.5, delta, 0);
        }

        if (selectionBox.visible) {
          const pulse = 1 + Math.sin(elapsed * 5) * 0.025;
          selectionBox.scale.set(
            selectionBox.userData.baseW * pulse,
            1,
            selectionBox.userData.baseD * pulse
          );
        }
      } else if (currentLoc === 'lobby') {
        lobbyHandles.updateLobby(elapsed, delta, av.x, av.z);
      } else if (currentLoc === 'hallway') {
        hallwayHandles.updateHallway(elapsed, delta, av.x, av.z);
      } else if (currentLoc === 'airport') {
        airportHandles.updateAirport(elapsed, delta);
        airportHandles.airportGroup.userData.setPlayerPosition?.(av.x, av.z);
        keyLight.target.position.set(av.x, 0, av.z);
        keyLight.position.set(av.x - 14, 24, av.z + 12);
      } else if (currentLoc === 'clothing_store') {
        clothingStoreHandles.updateStore(elapsed, delta, av.x, av.z);
        keyLight.target.position.set(av.x, 0, av.z);
        keyLight.position.set(av.x - 8, 18, av.z + 10);
      } else if (amenityIdFor(currentLoc)) {
        const amenityNow = amenityIdFor(currentLoc)!;
        amenities[amenityNow].update(elapsed, delta, av.x, av.z);
        keyLight.target.position.set(av.x, 0, av.z);
        keyLight.position.set(av.x - 10, 18, av.z + 12);
      } else if (currentLoc === 'boutique') {
        boutiqueHandles.updateStore(elapsed, delta, av.x, av.z);
        keyLight.target.position.set(av.x, 0, av.z);
        keyLight.position.set(av.x - 8, 18, av.z + 10);
      } else if (currentLoc === 'rooftop') {
        rooftopHandles.update(elapsed, delta, av.x, av.z);
        keyLight.target.position.set(av.x, 0, av.z);
        keyLight.position.set(av.x - 10, 24, av.z + 14);
      } else {
        keyLight.target.position.set(av.x, 0, av.z);
        keyLight.position.set(av.x - 12, 18, av.z + 8);
        // The city world is only on screen outdoors. Updating its traffic, NPCs
        // and props while the player stands inside the Meridian cost most of
        // the frame budget for nothing.
        if (currentLoc !== 'world') {
          // Interior locations keep their own rig; nothing else to update here.
        } else {
        mainWorld.updateWorld(elapsed, delta, av.x, av.z, propsRef.current.mood);
        const venueId = findCityVenueAt(av.x, av.z);
        if (venueId !== handles.cityVenueId) {
          handles.cityVenueId = venueId;
          syncOutdoorExposure(handles, 'world', venueId !== null);
          applySceneLighting(
            'world',
            propsRef.current.mood,
            { scene, keyLight, hemiLight, fillLight },
            {
              venueInterior: venueId !== null,
              venueId,
              onSuiteMoodBackdrop: (m) => roomHandles.updateMoodBackdrop(m),
            }
          );
        }
        }
      }

      // Room geometry follows the player, not the network: this only attaches
      // or detaches shell groups and never changes location or presence.
      // The studio may frame a room far from the player. Focus loading follows
      // the player, so it must not unload the room being edited underneath it.
      const tickA = performance.now();
      if (!propsRef.current.designStudio?.active) {
        if (currentLoc === 'lobby') {
          handles.shellManagers.lobby?.setFocus(av.x, av.z);
        } else if (currentLoc === 'rooftop') {
          handles.shellManagers.rooftop?.setFocus(av.x, av.z);
        } else {
          const shellAmenity = amenityIdFor(currentLoc);
          if (shellAmenity) handles.shellManagers[`amenity:${shellAmenity}`]?.setFocus(av.x, av.z);
        }

        // A network shell is also a visual boundary. Retail, dining, lounge,
        // service and other room shells render as their own complete interior;
        // circulation shells intentionally retain their shared concourse.
        const currentShell = propsRef.current.shellId
          ? shellById(propsRef.current.shellId)
          : null;
        const shellManagerKey =
          currentLoc === 'lobby'
            ? 'lobby'
            : currentLoc === 'rooftop'
              ? 'rooftop'
              : amenityIdFor(currentLoc)
                ? `amenity:${amenityIdFor(currentLoc)}`
                : null;
        const shellUnitId = currentShell ? geometryIdForShell(currentShell.id) : null;
        // An open plan area (a lounge, desk or stage on the hall floor) keeps
        // its occupancy but has no walls of its own: isolating it would hide
        // the hall and leave its furniture floating in the dark.
        const openPlanShell = currentShell?.open === true;
        for (const [key, manager] of Object.entries(handles.shellManagers)) {
          if (
            key === shellManagerKey &&
            currentShell &&
            currentShell.category !== 'circulation' &&
            !openPlanShell &&
            shellUnitId
          ) {
            manager.isolate(shellUnitId, isolationKeep(key, shellUnitId));
          } else {
            manager.isolate(null);
          }
        }
      }

      const shellMs = performance.now() - tickA;
      syncTransit();
      postFX?.setGrade(currentLoc === 'world' && !handles.cityVenueId ? 1 : 0);
      const venueNow = currentLoc === 'world' ? findCityVenueAt(av.x, av.z) : null;
      const mediaSpace = currentLoc === 'room'
        ? (propsRef.current.mediaWorldId ? `world:${propsRef.current.mediaWorldId}` : `suite:${propsRef.current.playerSuiteNumber}`)
        : currentLoc === 'resident_room'
          ? `suite:${propsRef.current.activeResident?.roomNumber ?? ''}`
          : currentLoc === 'lobby'
            ? 'lobby'
            : currentLoc === 'airport'
              ? 'airport'
              : currentLoc === 'world'
                ? (venueNow ? `venue:${venueNow}` : null)
                : null;
      if (mediaSpace && mediaSpace !== lastMediaSpace) {
        lastMediaSpace = mediaSpace;
        propsRef.current.onMediaSync?.(mediaSpace);
      } else if (!mediaSpace) {
        lastMediaSpace = '';
      }
      if (propsRef.current.playbackUnmuted) mediaStage.setUnmuted(true);
      const tickB = performance.now();
      mediaStage.update({
        camera,
        scene,
        listener: { x: av.x, z: av.z },
        listenerZone: venueNow ? `city/venue/${venueNow}` : interiorZone,
        zones: interiorRoot ? zonesUnder(interiorRoot) : [],
        spaceId: mediaSpace ?? 'outdoors',
        devices: propsRef.current.mediaDevices ?? {},
        personalVolume: propsRef.current.personalVolume ?? 80,
        personalMuted: Boolean(propsRef.current.personalMuted),
        forceUnmuted: Boolean(propsRef.current.playbackUnmuted),
        onUnmute: () => propsRef.current.onPlaybackUnmute?.(),
        lowPower: renderTier === 'low',
        delta,
        now: Date.now(),
      });
      const mediaMs = performance.now() - tickB;
      interiorFrame += 1;
      const captureMood =
        interiorShot === 'day' || interiorShot === 'window-out' || interiorShot === 'window-in'
          ? 'morning'
          : interiorShot === 'night' || interiorShot === 'mirror' || interiorShot === 'placement'
            ? 'night'
            : propsRef.current.mood;
      const tickC = performance.now();
      interiorLighting.update({
        location: currentLoc,
        mood: captureMood,
        zone: interiorZone,
        tier: renderTier,
        venueId: handles.cityVenueId,
        avatar: av,
        frame: interiorFrame,
      });
      if (interiorShot === 'window-out') {
        camera.position.set(-2.4, 1.6, -0.2);
        camera.lookAt(-6.9, 1.7, -0.5);
      } else if (interiorShot === 'mirror') {
        camera.position.set(4.55, 1.62, -3.55);
        camera.lookAt(5.2, 1.45, -6.4);
      } else if (interiorShot === 'window-in') {
        const door = mainWorld.loftDoorEntryPos;
        camera.position.set(door.x - 3.35, 1.85, door.z + 1.35);
        camera.lookAt(door.x - 3.35, 1.7, door.z - 1.9);
      } else if (interiorShot === 'day' || interiorShot === 'night') {
        camera.position.set(-0.4, 1.72, 1.35);
        camera.lookAt(-6.4, 1.45, -0.55);
      } else if (interiorShot === 'guest-tv') {
        // Stand in the room and look east at the television. Its glass is local
        // +Z, which now points west, so the screen and the console face us
        // instead of the wall behind them.
        camera.position.set(2.4, 1.45, 4.05);
        camera.lookAt(6.4, 1.02, 4.05);
      } else if (interiorShot === 'guest-dresser') {
        camera.position.set(-4.6, 1.35, 3.1);
        camera.lookAt(-5.0, 0.7, 6.4);
      } else if (interiorShot === 'suite-tv') {
        camera.position.set(1.4, 2.05, 0.6);
        camera.lookAt(-1.2, 1.05, -5.6);
      } else if (interiorShot?.startsWith('l2-') && currentLoc === 'casino') {
        // Floor 2 destination still: use its recorded in-room view. Capture
        // only; movement and network state are untouched. The player model is
        // hidden so the room is the subject and a late-loading guest outfit
        // never appears in a still.
        avatarRig.root.visible = false;
        const roomId = new URLSearchParams(window.location.search).get('room');
        const view = l2CaptureView(roomId);
        const capShell = roomId ? shellById(`meridian.l2.${roomId}`) : null;
        if (view) {
          camera.position.set(view.x, view.h, view.z);
          camera.lookAt(view.tx, view.th ?? 1.2, view.tz);
        } else if (capShell) {
          const c = capShell.centre;
          camera.position.set(c.x, 6, c.z + 8);
          camera.lookAt(c.x, 1.2, c.z - 4);
        }
      } else if (interiorShot && currentLoc === 'room') {
        camera.position.set(3.8, 4.6, 5.4);
        camera.lookAt(-1.4, 0.9, -2.2);
      }
      const lightMs = performance.now() - tickC;
      const tickD = performance.now();
      mirrors.update(scene, camera, renderTier);
      windowPortals.render(currentLoc, renderTier, av, captureMood);
      const portalMs = performance.now() - tickD;
      adaptQuality(delta);
      drawFrame();
      if (import.meta.env.DEV) {
        (window as unknown as Record<string, unknown>).__tickStats = {
          shellMs: Math.round(shellMs),
          mediaMs: Math.round(mediaMs),
          lightMs: Math.round(lightMs),
          portalMs: Math.round(portalMs),
          renderMs: (window as unknown as { __renderStats?: { renderMs?: number } }).__renderStats?.renderMs ?? null,
        };
      }
      if (interiorShot && interiorFrame > 18) {
        (window as Window & { __LOFTLIFE_INTERIOR_CAPTURE_READY__?: boolean }).__LOFTLIFE_INTERIOR_CAPTURE_READY__ =
          true;
      }
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (isSoftwareGl) {
      drawFrame();
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      delete (window as unknown as Record<string, unknown>).__loftlife;
      clearDragGhost();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      postFX?.dispose();
      windowPortals.dispose();
      mirrors.dispose();
      studioOutline.geometry.dispose();
      (studioOutline.material as THREE.Material).dispose();
      studioFill.dispose();
      for (const manager of Object.values(shellManagers)) manager.dispose();
      mediaStage.dispose();
      cityEnv.dispose();
      renderer.dispose();
      delete qaWindow.__loftlife_qa_view;
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync ViewMode ('isometric' <-> 'play')
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    // A whole-floor still owns the camera until its page is reloaded.
    if (
      h.captureCameraLock ||
      new URLSearchParams(window.location.search).get('dev') === 'capture-floor'
    ) {
      return;
    }
    const loc = propsRef.current.location;

    if (viewMode === 'play') {
      // The per-frame cutaway recomputes for the chase camera immediately.
      h.wallCut = { north: false, south: false, east: false, west: false };
      h.roomHandles.setWallCutaway(h.wallCut);
      h.lobbyHandles.setWallCutaway(h.wallCut);
      h.hallwayHandles.setWallCutaway(h.wallCut);
      h.controls.enabled = false;
      h.cameraAnim.active = false;
      h.camera.fov = 52;
      h.camera.updateProjectionMatrix();
      h.playCam.yaw = h.avatarState.yaw + Math.PI;
      h.playCam.pitch = 0.24;
      h.avatarState.path = [];
      h.avatarState.pendingSeat = null;
      h.avatarState.pendingPortal = null;
    } else {
      if (document.pointerLockElement === h.renderer.domElement) {
        document.exitPointerLock?.();
      }
      h.controls.enabled = true;
      h.camera.fov = interiorFov(h.camera.aspect);
      h.camera.updateProjectionMatrix();
      const av = h.avatarState;
      if (loc === 'world') {
        h.cameraAnim.pos.set(av.x + 12.5, 11.5, av.z + 14.5);
        h.cameraAnim.target.set(av.x, 0.8, av.z);
        h.cameraAnim.active = true;
      } else if (loc === 'lobby') {
        frameInteriorCamera(h.controls, h.cameraAnim, av.x, av.z, 24, true, h.camera.aspect);
      } else if (amenityIdFor(loc)) {
        frameInteriorCamera(
          h.controls,
          h.cameraAnim,
          av.x,
          av.z,
          AMENITY_FRAME[amenityIdFor(loc)!].half,
          true,
          h.camera.aspect
        );
      } else if (loc === 'boutique') {
        frameInteriorCamera(h.controls, h.cameraAnim, av.x, av.z, 10.5, true, h.camera.aspect);
      } else if (loc === 'rooftop') {
        frameInteriorCamera(h.controls, h.cameraAnim, av.x, av.z, 20, true, h.camera.aspect);
      } else if (loc === 'hallway') {
        frameInteriorCamera(h.controls, h.cameraAnim, av.x, av.z, 12, true, h.camera.aspect);
      } else if (loc === 'airport') {
        frameInteriorCamera(h.controls, h.cameraAnim, av.x, av.z, 16, true, h.camera.aspect);
      } else if (loc === 'clothing_store') {
        frameInteriorCamera(h.controls, h.cameraAnim, av.x, av.z, 10.5, true, h.camera.aspect);
      } else {
        frameInteriorCamera(h.controls, h.cameraAnim, 0, 0, 7, true, h.camera.aspect);
      }
    }
  }, [viewMode]);

  // Sync Location Switching & Floor/Resident Entry Spawns
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const vm = propsRef.current.viewMode;
    const prev = prevLocationRef.current;

    h.avatarState.path = [];
    h.avatarState.pendingSeat = null;
    h.avatarState.pendingAction = null;
    h.avatarState.seatedKind = 'seat';
    h.avatarState.pendingPortal = null;
    h.avatarState.pendingHallDoor = null;
    h.avatarState.pendingDoorId = null;
    h.avatarState.pendingNpcId = null;
    h.avatarState.seatedUid = null;
    h.avatarState.seatExitPos = null;
    h.avatarState.doorSwingTimer = 0;
    h.avatarState.portalCooldown = 0.95;

    h.roomContainer.visible = location === 'room' || location === 'resident_room';
    h.lobbyContainer.visible = location === 'lobby';
    h.hallwayContainer.visible = location === 'hallway';
    h.worldContainer.visible = location === 'world';
    h.airportContainer.visible = location === 'airport';
    h.clothingStoreContainer.visible = location === 'clothing_store';
    for (const id of AMENITY_IDS) h.amenityContainers[id].visible = location === id;
    h.boutiqueContainer.visible = location === 'boutique';
    h.rooftopContainer.visible = location === 'rooftop';

    const fog = h.scene.fog as THREE.Fog;

    if (location === 'world') {
      const entry = h.mainWorld.loftDoorEntryPos;
      // The Meridian's portal faces north: the entry point is outside, the
      // door plane sits 2.2 m south of it.
      const door = { x: entry.x, z: entry.z + 2.2 };
      const target = citySpawnTargetRef.current ?? { x: entry.x, z: entry.z };
      citySpawnTargetRef.current = null;
      const inDoorFrame = (x: number, z: number) =>
        Math.abs(x - door.x) < 1.35 && z > door.z - 0.75 && z < door.z + 0.8;
      const spot = spiralClear(
        target.x,
        target.z,
        (x, z) =>
          !inDoorFrame(x, z) &&
          isMainWorldPosWalkable(x, z, h.mainWorld.obstacles, 0.34, propsRef.current.mainDoorUnlocked),
        18
      );
      const spawnX = spot.x;
      const spawnZ = spot.z;
      h.avatarState.x = spawnX;
      h.avatarState.z = spawnZ;
      h.avatarState.y = getCityGroundY(spawnX, spawnZ);
      h.avatarState.yaw = 0;
      h.playCam.yaw = Math.PI;
      h.controls.minAzimuthAngle = -Infinity;
      h.controls.maxAzimuthAngle = Infinity;
      h.controls.minPolarAngle = 0.25;
      h.controls.maxDistance = 48;
      fog.near = 90;
      fog.far = 300;
      const d = 24;
      h.keyLight.shadow.camera.left = -d;
      h.keyLight.shadow.camera.right = d;
      h.keyLight.shadow.camera.top = d;
      h.keyLight.shadow.camera.bottom = -d;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      // A scripted capture camera may be used from either view mode: QA needs
      // to frame the whole building, not just the play camera.
      const captureShot = parseCaptureShotId(
        new URLSearchParams(window.location.search).get('shot')
      );
      const scripted = captureShot ? CITY_CAPTURE_SHOTS[captureShot].camera ?? null : null;
      if (vm === 'isometric' || scripted) {
        // Hotel: look from the open west forecourt (the airport terminal is
        // immediately south/east of it). Airport: look from the north drop-off
        // toward the terminal. Store: look from the south sidewalk.
        const arrivalView = cityArrivalViewRef.current;
        cityArrivalViewRef.current = 'hotel';
        const focus = new THREE.Vector3(spawnX, 0.9, spawnZ);
        if (scripted) {
          h.captureCameraLock = true;
          // A wide establishing shot sits well beyond the play orbit; let the
          // controls and fog reach it so the frame is what the shot asks for.
          h.controls.maxDistance = 480;
          fog.near = 260;
          fog.far = 900;
          h.cameraAnim.pos.set(scripted.x, scripted.y, scripted.z);
          if (scripted.focus) {
            h.cameraAnim.target.set(scripted.focus.x, scripted.focus.y, scripted.focus.z);
          } else {
            h.cameraAnim.target.copy(focus);
          }
          h.cameraAnim.active = true;
        } else {
          h.captureCameraLock = false;
          const desired =
            arrivalView === 'airport'
              ? new THREE.Vector3(spawnX, 15.5, spawnZ - 18)
              : arrivalView === 'store'
              ? new THREE.Vector3(spawnX, 15.5, spawnZ + 16)
              : new THREE.Vector3(spawnX - 13, 15.5, spawnZ + 7);
          // Pull the camera in front of the first façade between it and the
          // player, so a dense block or the adjacent terminal can never leave
          // the player staring at the inside of a wall.
          const clear = resolveCityCameraScale(
            spawnX,
            1.4,
            spawnZ,
            desired.x,
            desired.y,
            desired.z,
            h.mainWorld.cameraOccluders
          );
          desired.sub(focus).multiplyScalar(Math.max(0.3, clear)).add(focus);
          h.cameraAnim.pos.copy(desired);
          h.cameraAnim.target.copy(focus);
          h.cameraAnim.active = true;
        }
      }
      propsRef.current.onCityStreetChange?.(getCityLocationLabel(spawnX, spawnZ));
      propsRef.current.onEmoteChange('idle');
    } else if (location === 'lobby') {
      if (
        prev.loc === 'hallway' ||
        prev.loc === 'casino' ||
        prev.loc === 'rooftop' ||
        prev.loc === 'entertainment-wing'
      ) {
        // Came down by lift or stair into the atrium lift lobby.
        h.avatarState.x = -6;
        h.avatarState.z = -17.5;
        h.avatarState.yaw = 0;
        h.playCam.yaw = Math.PI;
      } else if (prev.loc === 'marketplace') {
        // Escalator arrival from the marketplace, beside the west flight.
        h.avatarState.x = -17.6;
        h.avatarState.z = 23.5;
        h.avatarState.yaw = Math.PI;
        h.playCam.yaw = 0;
      } else {
        // Entered through the arrival porch into the grand hall.
        h.avatarState.x = 0;
        h.avatarState.z = 44;
        h.avatarState.yaw = Math.PI;
        h.playCam.yaw = 0;
      }
      h.avatarState.y = 0;
      frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, 16, vm === 'isometric', h.camera.aspect);
      // The Meridian lobby is a 212 m plate with a triple-height atrium: keep
      // the fog well beyond the framed view so the hall does not wash out.
      fog.near = 70;
      fog.far = 240;
      const d = 24;
      h.keyLight.shadow.camera.left = -d;
      h.keyLight.shadow.camera.right = d;
      h.keyLight.shadow.camera.top = d;
      h.keyLight.shadow.camera.bottom = -d;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      h.keyLight.target.position.set(0, 0, 0);
      h.keyLight.position.set(-8, 12, 8);
      propsRef.current.onEmoteChange('idle');
    } else if (location === 'hallway') {
      const floorCapture =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('dev') === 'capture-floor';
      if (floorCapture) {
        // Whole-plate still: stand on the public loop and look down over the
        // suites and the central core. Not reachable in normal play.
        h.avatarState.x = 0;
        h.avatarState.z = -46;
        h.avatarState.y = 0;
        h.avatarState.yaw = Math.PI;
        h.playCam.yaw = 0;
        // A floor cut-away: hide this floor's ceilings so the camera can look
        // straight into the suites and the loop.
        for (const ceiling of h.hallwayHandles.ceilings) ceiling.visible = false;
        // Hide every other location container and the city shell. Their
        // stacked geometry sits above this floor and blacks out the overhead
        // view even when this floor's own ceilings are hidden.
        let captureRoot: THREE.Object3D = h.hallwayContainer;
        while (captureRoot.parent) captureRoot = captureRoot.parent;
        const inHallway = (object: THREE.Object3D) => {
          let node: THREE.Object3D | null = object;
          while (node) {
            if (node === h.hallwayContainer) return true;
            node = node.parent;
          }
          return false;
        };
        captureRoot.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          if (!inHallway(mesh)) {
            mesh.visible = false;
            return;
          }
          const bounds = new THREE.Box3().setFromObject(mesh);
          if (bounds.min.y > 4) mesh.visible = false;
        });
        h.captureCameraLock = true;
        h.cameraAnim.active = false;
        // Fit the whole 124 m plate. The old 112 m camera sat inside the fog
        // band, so the far half of the floor turned black.
        h.camera.fov = 95;
        h.camera.far = 1200;
        h.camera.updateProjectionMatrix();
        h.controls.target.set(0, 0, 0);
        h.controls.minPolarAngle = 0.1;
        h.controls.maxPolarAngle = Math.PI / 2;
        h.camera.position.set(0, 75, 6);
        h.camera.lookAt(0, 0, 0);
        h.controls.minDistance = 10;
        h.controls.maxDistance = 340;
        h.controls.update();
        (window as unknown as Record<string, unknown>).__loftlife_capture = {
          camera: () => ({ x: h.camera.position.x, y: h.camera.position.y, z: h.camera.position.z }),
          projection: () => ({ near: h.camera.near, far: h.camera.far, fov: h.camera.fov }),
          probe: () => {
            let probeRoot: THREE.Object3D = h.hallwayContainer;
            while (probeRoot.parent) probeRoot = probeRoot.parent;
            const ray = new THREE.Raycaster(new THREE.Vector3(0, 180, 0), new THREE.Vector3(0, -1, 0));
            return ray.intersectObjects(probeRoot.children, true).slice(0, 12).map((hit) => ({
              name: hit.object.name || hit.object.type,
              y: Math.round(hit.point.y * 100) / 100,
              dist: Math.round(hit.distance * 10) / 10,
            }));
          },
          target: () => ({ x: h.controls.target.x, y: h.controls.target.y, z: h.controls.target.z }),
          ceilings: h.hallwayHandles.ceilings.length,
          visibleCeilings: h.hallwayHandles.ceilings.filter((object) => object.visible).length,
          hallwayVisible: h.hallwayContainer.visible,
          setView: (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 95) => {
            h.captureCameraLock = true;
            h.cameraAnim.active = false;
            h.camera.fov = fov;
            h.camera.far = 1600;
            h.camera.updateProjectionMatrix();
            h.camera.position.set(x, y, z);
            h.controls.target.set(tx, ty, tz);
            h.controls.update();
            return { camera: { x: h.camera.position.x, y: h.camera.position.y, z: h.camera.position.z }, target: { x: h.controls.target.x, y: h.controls.target.y, z: h.controls.target.z } };
          },
          pose: (x: number, z: number, yaw: number, half = 14) => {
            h.avatarState.x = x;
            h.avatarState.z = z;
            h.avatarState.yaw = yaw;
            frameInteriorCamera(h.controls, h.cameraAnim, x, z, half, true, h.camera.aspect);
            return { x: h.avatarState.x, z: h.avatarState.z };
          },
          bigParts: () => {
            const parts: Array<{ name: string; visible: boolean; w: number; d: number; h: number; y: number }> = [];
            h.hallwayContainer.traverse((object) => {
              const mesh = object as THREE.Mesh;
              if (!mesh.isMesh || !mesh.geometry) return;
              mesh.geometry.computeBoundingBox();
              const box = mesh.geometry.boundingBox;
              if (!box) return;
              const w = box.max.x - box.min.x;
              const d = box.max.z - box.min.z;
              if (w < 20 && d < 20) return;
              parts.push({ name: mesh.name, visible: mesh.visible, w, d, h: box.max.y - box.min.y, y: mesh.position.y });
            });
            return parts;
          },
        };
        console.info('[capture-floor] framed level', propsRef.current.hallwayFloor);
        fog.near = 700;
        fog.far = 1900;
        const d = 100;
        h.keyLight.shadow.camera.left = -d;
        h.keyLight.shadow.camera.right = d;
        h.keyLight.shadow.camera.top = d;
        h.keyLight.shadow.camera.bottom = -d;
        h.keyLight.shadow.camera.updateProjectionMatrix();
        h.keyLight.target.position.set(0, 0, 0);
        h.keyLight.position.set(-18, 40, 18);
      } else {
        if (prev.loc === 'room') {
          // Stepped out of Suite 402
          const slot = h.hallwayHandles.doors.find((d) => d.roomNumber === playerSuiteNumber);
          h.avatarState.x = slot ? slot.x : -2.0;
          h.avatarState.z = -2.0;
          h.avatarState.yaw = 0;
          h.playCam.yaw = Math.PI;
        } else if (prev.loc === 'resident_room' && prev.roomNumber) {
          const slot = h.hallwayHandles.doors.find((d) => d.roomNumber === prev.roomNumber);
          h.avatarState.x = slot ? slot.x : -2.0;
          h.avatarState.z = -2.0;
          h.avatarState.yaw = 0;
          h.playCam.yaw = Math.PI;
        } else {
          // Arrived at the residential core: step out of the lift lobby into
          // the gallery, not in front of a stranger's suite door. Bank A opens
          // north of the core, Bank B south, so the side the player came from
          // picks the arrival face.
          const fromSouth = h.avatarState.z > 0;
          h.avatarState.x = 0;
          h.avatarState.z = fromSouth ? 21 : -21;
          h.avatarState.yaw = fromSouth ? Math.PI : 0;
          h.playCam.yaw = fromSouth ? 0 : Math.PI;
        }
        h.avatarState.y = 0;
        h.captureCameraLock = false;
        frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, 16, vm === 'isometric', h.camera.aspect);
        fog.near = 35;
        fog.far = 90;
        const d = 18;
        h.keyLight.shadow.camera.left = -d;
        h.keyLight.shadow.camera.right = d;
        h.keyLight.shadow.camera.top = d;
        h.keyLight.shadow.camera.bottom = -d;
        h.keyLight.shadow.camera.updateProjectionMatrix();
        h.keyLight.target.position.set(0, 0, 0);
        h.keyLight.position.set(-4, 6, 4);
      }
      if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('dev')) {
        (window as unknown as Record<string, unknown>).__loftlife_view = {
          pose: (x: number, z: number, yaw: number) => {
            h.avatarState.x = x;
            h.avatarState.z = z;
            h.avatarState.yaw = yaw;
            h.playCam.yaw = yaw + Math.PI;
            return { x: h.avatarState.x, z: h.avatarState.z, playYaw: h.playCam.yaw };
          },
          iso: () => frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, 20, true, h.camera.aspect),
          view: (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
            h.cameraAnim.active = false;
            h.camera.position.set(x, y, z);
            h.controls.target.set(tx, ty, tz);
            h.controls.update();
          },
          overview: () => {
            // Dev-only whole-plate view. It hides only the ceilings and the
            // overhead fixtures, as the approved ISO rule requires.
            h.captureCameraLock = true;
            h.cameraAnim.active = false;
            for (const ceiling of h.hallwayHandles.ceilings) ceiling.visible = false;
            // The city shell can leave a roof or upper slab above the room.
            // Hide any mesh wholly above head height; the floor and walls stay.
            let viewRoot: THREE.Object3D = h.hallwayContainer;
            while (viewRoot.parent) viewRoot = viewRoot.parent;
            const inViewHallway = (object: THREE.Object3D) => {
              let node: THREE.Object3D | null = object;
              while (node) {
                if (node === h.hallwayContainer) return true;
                node = node.parent;
              }
              return false;
            };
            viewRoot.traverse((object) => {
              const mesh = object as THREE.Mesh;
              if (!mesh.isMesh) return;
              if (!inViewHallway(mesh)) {
                mesh.visible = false;
                return;
              }
              const bounds = new THREE.Box3().setFromObject(mesh);
              if (bounds.min.y > 4) mesh.visible = false;
            });
            h.camera.fov = 95;
            h.camera.far = 1200;
            h.camera.updateProjectionMatrix();
            h.camera.position.set(0, 75, 6);
            h.controls.target.set(0, 0, 0);
            h.controls.minPolarAngle = 0.1;
            h.controls.maxPolarAngle = Math.PI / 2;
            h.controls.minDistance = 20;
            h.controls.maxDistance = 400;
            fog.near = 700;
            fog.far = 1900;
            h.controls.update();
            return { camera: { x: h.camera.position.x, y: h.camera.position.y, z: h.camera.position.z }, target: { x: 0, y: 0, z: 0 } };
          },
          hideUpperSlabs: () => {
            let hidden = 0;
            h.hallwayContainer.traverse((object) => {
              const mesh = object as THREE.Mesh;
              if (!mesh.isMesh || !mesh.geometry) return;
              mesh.geometry.computeBoundingBox();
              const box = mesh.geometry.boundingBox;
              if (!box) return;
              const w = box.max.x - box.min.x;
              const d = box.max.z - box.min.z;
              const worldY = mesh.getWorldPosition(new THREE.Vector3()).y;
              if ((w > 50 || d > 50) && worldY + box.max.y > 3.5) {
                mesh.visible = false;
                hidden += 1;
              }
            });
            return hidden;
          },
        };
      }
      propsRef.current.onEmoteChange('idle');
    } else if (location === 'airport') {
      const seatShot =
        typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('seat') === '1';
      // Capture only: start inside a gate-seat footprint so the unstuck pass
      // has to step the body out beside the row.
      h.avatarState.x = seatShot ? -6 : 0;
      h.avatarState.z = seatShot ? 16 : 34.2;
      h.avatarState.yaw = Math.PI;
      h.avatarState.y = 0;
      h.playCam.yaw = 0;
      frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, 16, vm === 'isometric', h.camera.aspect);
      fog.near = 16;
      fog.far = 72;
      h.airportHandles.setCeilingVisible(false);
      const d = 46;
      h.keyLight.shadow.camera.left = -d;
      h.keyLight.shadow.camera.right = d;
      h.keyLight.shadow.camera.top = d;
      h.keyLight.shadow.camera.bottom = -d;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      h.keyLight.target.position.set(0, 0, 4);
      h.keyLight.position.set(-8, 14, 28);
      propsRef.current.onEmoteChange('idle');
    } else if (amenityIdFor(location)) {
      const amenity = h.amenities[amenityIdFor(location)!];
      h.avatarState.x = amenity.entrancePos.x;
      h.avatarState.z = amenity.entrancePos.z;
      h.avatarState.yaw = Math.PI;
      h.avatarState.y = 0;
      h.playCam.yaw = 0;
      // Capture-only: `?dev=capture-interior&shot=casino&room=theatre` frames
      // one Floor 2 destination. It moves the avatar and the still camera; it
      // never changes the network location.
      const captureRoom =
        new URLSearchParams(window.location.search).get('dev') === 'capture-interior'
          ? new URLSearchParams(window.location.search).get('room')
          : null;
      const captureShell = captureRoom ? shellById(`meridian.l2.${captureRoom}`) : null;
      if (captureShell && amenityIdFor(location) === 'casino') {
        h.avatarState.x = captureShell.centre.x;
        h.avatarState.z = captureShell.centre.z;
        h.avatarState.yaw = 0;
      }
      frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, AMENITY_FRAME[amenityIdFor(location)!].half, vm === 'isometric', h.camera.aspect);
      if (captureShell && amenityIdFor(location) === 'casino') {
        h.captureCameraLock = true;
        // Use the recorded in-room view for this shell; fall back to a general
        // room view if the id has no entry yet.
        const view = l2CaptureView(captureRoom);
        const c = captureShell.centre;
        if (view) {
          h.cameraAnim.pos.set(view.x, view.h, view.z);
          h.cameraAnim.target.set(view.tx, view.th ?? 1.2, view.tz);
        } else {
          h.cameraAnim.pos.set(c.x, 6, c.z + 8);
          h.cameraAnim.target.set(c.x, 1.2, c.z - 4);
        }
        h.cameraAnim.active = true;
      }
      // Full-plate floors (B1, Level 2) frame far wider than a pavilion.
      fog.near = Math.max(18, AMENITY_FRAME[amenityIdFor(location)!].half * 0.9);
      fog.far = Math.max(72, AMENITY_FRAME[amenityIdFor(location)!].half * 3);
      const amenityCeiling = amenity.ceilings ? null : amenity.group.getObjectByName('ceiling');
      if (amenityCeiling) amenityCeiling.visible = false;
      const da = 24;
      h.keyLight.shadow.camera.left = -da;
      h.keyLight.shadow.camera.right = da;
      h.keyLight.shadow.camera.top = da;
      h.keyLight.shadow.camera.bottom = -da;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      // Aim the key light at the floor being shown: the entertainment wing
      // sits 36–92 m east of the origin and was lit from the wrong place.
      const ab = amenity.bounds;
      const acx = ab ? (ab.minX + ab.maxX) / 2 : 0;
      const acz = ab ? (ab.minZ + ab.maxZ) / 2 : 0;
      h.keyLight.target.position.set(acx, 0, acz);
      h.keyLight.position.set(acx - 12, 18, acz + 14);
      propsRef.current.onEmoteChange('idle');
    } else if (location === 'rooftop') {
      // Step out of the lift onto the arrival mat, facing the pool deck.
      h.avatarState.x = h.rooftopHandles.elevatorPos.x;
      h.avatarState.z = h.rooftopHandles.elevatorPos.z;
      h.avatarState.yaw = 0;
      h.avatarState.y = 0;
      h.playCam.yaw = Math.PI;
      frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, 20, vm === 'isometric', h.camera.aspect);
      fog.near = 55;
      fog.far = 220;
      const dr = 26;
      h.keyLight.shadow.camera.left = -dr;
      h.keyLight.shadow.camera.right = dr;
      h.keyLight.shadow.camera.top = dr;
      h.keyLight.shadow.camera.bottom = -dr;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      h.keyLight.target.position.set(0, 0, 2);
      h.keyLight.position.set(-10, 22, 16);
      propsRef.current.onEmoteChange('idle');
    } else if (location === 'boutique') {
      h.avatarState.x = h.boutiqueHandles.entrancePos.x;
      h.avatarState.z = h.boutiqueHandles.entrancePos.z;
      h.avatarState.yaw = Math.PI;
      h.avatarState.y = 0;
      h.playCam.yaw = 0;
      frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, 10.5, vm === 'isometric', h.camera.aspect);
      fog.near = 14;
      fog.far = 48;
      const boutiqueCeiling = h.boutiqueHandles.storeGroup.getObjectByName('ceiling');
      if (boutiqueCeiling) boutiqueCeiling.visible = false;
      const db = 14;
      h.keyLight.shadow.camera.left = -db;
      h.keyLight.shadow.camera.right = db;
      h.keyLight.shadow.camera.top = db;
      h.keyLight.shadow.camera.bottom = -db;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      h.keyLight.target.position.set(0, 0, 0);
      h.keyLight.position.set(-10, 17, 11);
      propsRef.current.onEmoteChange('idle');
    } else if (location === 'clothing_store') {
      h.avatarState.x = 0;
      h.avatarState.z = 5.6;
      h.avatarState.yaw = Math.PI;
      h.avatarState.y = 0;
      h.playCam.yaw = 0;
      frameInteriorCamera(h.controls, h.cameraAnim, h.avatarState.x, h.avatarState.z, 10.5, vm === 'isometric', h.camera.aspect);
      fog.near = 14;
      fog.far = 48;
      const storeCeiling = h.clothingStoreHandles.storeGroup.getObjectByName('ceiling');
      if (storeCeiling) storeCeiling.visible = false;
      const d = 14;
      h.keyLight.shadow.camera.left = -d;
      h.keyLight.shadow.camera.right = d;
      h.keyLight.shadow.camera.top = d;
      h.keyLight.shadow.camera.bottom = -d;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      h.keyLight.target.position.set(0, 0, 0);
      h.keyLight.position.set(-10, 17, 11);
      propsRef.current.onEmoteChange('idle');
    } else {
      // 'room' or 'resident_room'
      if (prev.loc === 'hallway' || prev.loc === 'world' || prev.loc === 'lobby') {
        h.avatarState.x = -5.85;
        h.avatarState.z = SUITE_DOOR_Z;
        h.avatarState.yaw = Math.PI / 2;
        h.playCam.yaw = -Math.PI / 2;
      }
      // Door identities follow the room the player actually walked into, so a
      // resident's bathroom is not the player's and permissions stay separate.
      const activeRoomNumberNow =
        location === 'resident_room' && activeResident
          ? activeResident.roomNumber
          : playerSuiteNumber;
      h.roomHandles.entryDoorRig.setId(suiteDoorId(activeRoomNumberNow));
      const roomDoorStand = suiteDoorRoomStandPoint();
      h.roomHandles.entryDoorRig.setInteractionPoint(roomDoorStand.x, roomDoorStand.z, 3.2);
      h.roomHandles.bathroomDoor.setId(bathroomDoorId(activeRoomNumberNow));
      const roomItems =
        location === 'resident_room' && activeResident ? activeResident.items : propsRef.current.items;
      const roomOpen = location === 'resident_room' || propsRef.current.roomDoorUnlocked;
      if (!isWorldPosWalkable(h.avatarState.x, h.avatarState.z, roomItems, 0.28, roomOpen)) {
        const spot = spiralClear(
          0.4,
          0.6,
          (x, z) => isWorldPosWalkable(x, z, roomItems, 0.28, roomOpen),
          6
        );
        h.avatarState.x = spot.x;
        h.avatarState.z = spot.z;
      }
      h.avatarState.y = 0;
      // Same elevated cutaway every interior uses. The suite is the reference.
      frameInteriorCamera(h.controls, h.cameraAnim, 0, 0, 7, vm === 'isometric');
      fog.near = 32;
      fog.far = 72;
      const d = 16;
      h.keyLight.shadow.camera.left = -d;
      h.keyLight.shadow.camera.right = d;
      h.keyLight.shadow.camera.top = d;
      h.keyLight.shadow.camera.bottom = -d;
      h.keyLight.shadow.camera.updateProjectionMatrix();
      h.keyLight.target.position.set(0, 0, 0);
      h.keyLight.position.set(-12, 16, 8);
      propsRef.current.onEmoteChange('idle');
    }

    // Cloud/mobile runtimes can throttle requestAnimationFrame hard during a
    // scene build. A room-to-city transition must still land on the player,
    // not on the previous scene's coordinates, so snap large camera moves.
    if (vm === 'isometric' && h.cameraAnim.active) {
      if (h.camera.position.distanceTo(h.cameraAnim.pos) > 40) {
        h.camera.position.copy(h.cameraAnim.pos);
        h.controls.target.copy(h.cameraAnim.target);
        h.cameraAnim.active = false;
        h.controls.update();
      }
    }

    h.cityVenueId = location === 'world' ? findCityVenueAt(h.avatarState.x, h.avatarState.z) : null;
    syncOutdoorExposure(h, location, h.cityVenueId !== null);
    applySceneLighting(
      location,
      propsRef.current.mood,
      {
        scene: h.scene,
        keyLight: h.keyLight,
        hemiLight: h.hemiLight,
        fillLight: h.fillLight,
      },
      {
        venueInterior: h.cityVenueId !== null,
        venueId: h.cityVenueId,
        onSuiteMoodBackdrop: (m) => h.roomHandles.updateMoodBackdrop(m),
      }
    );

    h.wallCut = { north: false, south: false, east: false, west: false };
    h.roomHandles.setWallCutaway(h.wallCut);
    h.lobbyHandles.setWallCutaway(h.wallCut);
    h.hallwayHandles.setWallCutaway(h.wallCut);

    prevLocationRef.current = {
      loc: location,
      roomNumber: activeResident?.roomNumber ?? null,
    };
  }, [location, hallwayFloor, activeResident, activeMood]);

  // A floor change inside the same hallway is an elevator arrival. Put the
  // player on the public loop by the core, never at the suite door they used
  // before boarding.
  const lastHallwayFloorRef = useRef(hallwayFloor);
  useEffect(() => {
    const changed = lastHallwayFloorRef.current !== hallwayFloor;
    lastHallwayFloorRef.current = hallwayFloor;
    const h = sceneHandlesRef.current;
    if (!changed || !h || location !== 'hallway') return;
    if (new URLSearchParams(window.location.search).get('dev') === 'capture-floor') return;
    const fromSouth = h.avatarState.z > 0;
    h.avatarState.x = 0;
    h.avatarState.z = fromSouth ? 21 : -21;
    h.avatarState.y = 0;
    h.avatarState.yaw = fromSouth ? Math.PI : 0;
    h.playCam.yaw = fromSouth ? 0 : Math.PI;
    frameInteriorCamera(h.controls, h.cameraAnim, 0, h.avatarState.z, 4, viewMode === 'isometric', h.camera.aspect);
  }, [hallwayFloor, location, viewMode]);

  // Sync Hallway Floor Plaques & Lock Status
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    h.hallwayHandles.setFloorState(
      hallwayFloor,
      new Set(unlockedRooms),
      [],
      avatarConfig.name,
      playerSuiteNumber,
      playerSuiteFloor,
      h.maxAnisotropy
    );
  }, [hallwayFloor, unlockedRooms, avatarConfig.name, playerSuiteNumber, playerSuiteFloor]);

  // Sync Main Hotel Door Lock & Suite Door Lock
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    h.mainWorld.setMainDoorUnlocked(mainDoorUnlocked);
  }, [mainDoorUnlocked]);

  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const suiteBadge =
      location === 'resident_room' && activeResident
        ? activeResident.roomNumber
        : playerSuiteNumber;
    h.roomHandles.setRoomBadge(suiteBadge, h.maxAnisotropy);
    h.roomHandles.setDoorUnlocked(location === 'resident_room' ? true : roomDoorUnlocked);
  }, [location, activeResident, roomDoorUnlocked]);

  // Sync Resident NPC inside resident_room
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    if (location === 'resident_room' && activeResident) {
      h.residentNpcRig.rebuildAppearance(activeResident.avatar);
      h.residentNpcRig.root.position.set(RESIDENT_NPC_POS.x, 0, RESIDENT_NPC_POS.z);
      h.residentNpcRig.root.visible = true;
      h.avatarState.residentGreetTimer = 2.5;
    } else {
      h.residentNpcRig.root.visible = false;
    }
  }, [location, activeResident]);

  // Sync Room Mode
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    h.roomHandles.setGridVisible(location === 'room' && mode === 'edit');
    if (mode === 'walk' || location !== 'room') {
      h.selectionBox.visible = false;
      if (h.ghostGroup) h.ghostGroup.visible = false;
      h.ensureUnstuck();
    }
  }, [mode, location]);

  // Sync Surfaces (own suite vs visited resident suite)
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    h.roomHandles.updateSurfaces(activeSurfaces.floor, activeSurfaces.wall, h.maxAnisotropy);
  }, [activeSurfaces.floor, activeSurfaces.wall]);

  // Sync lighting: city mood affects only the outdoor view. Suites ignore it.
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const venueId =
      propsRef.current.location === 'world' ? findCityVenueAt(h.avatarState.x, h.avatarState.z) : null;
    h.cityVenueId = venueId;
    syncOutdoorExposure(h, propsRef.current.location, venueId !== null);
    applySceneLighting(
      propsRef.current.location,
      activeMood,
      {
        scene: h.scene,
        keyLight: h.keyLight,
        hemiLight: h.hemiLight,
        fillLight: h.fillLight,
      },
      {
        venueInterior: venueId !== null,
        venueId,
        onSuiteMoodBackdrop: (m) => h.roomHandles.updateMoodBackdrop(m),
      }
    );
  }, [activeMood, location]);

  // Sync remote multiplayer avatars against the latest presence snapshot.
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const incoming = new Map((remotePlayers ?? []).map((player) => [player.connId, player]));

    for (const [connId, entry] of [...h.remoteRigs]) {
      if (incoming.has(connId)) continue;
      h.scene.remove(entry.rig.root);
      entry.rig.root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      h.remoteRigs.delete(connId);
    }

    for (const [connId, player] of incoming) {
      const signature = JSON.stringify(player.avatar ?? null);
      let entry = h.remoteRigs.get(connId);
      if (!entry) {
        const rig = createLightweightAvatarRig(player.avatar ?? DEFAULT_AVATAR);
        const nameTag = createNameTag(player.name || player.handle);
        rig.root.add(nameTag);
        rig.root.userData.remoteConnId = connId;
        rig.root.position.set(player.x, player.y, player.z);
        h.scene.add(rig.root);
        entry = {
          rig,
          signature,
          target: { x: player.x, y: player.y, z: player.z, yaw: player.yaw },
          emote: 'idle',
          moving: false,
          phase: Math.random() * 6,
          location: player.location,
          zone: player.zone ?? zoneForLocation(player.location),
          floor: player.floor ?? 1,
          room: player.room ?? null,
          nameTag,
        };
        h.remoteRigs.set(connId, entry);
      } else if (entry.signature !== signature) {
        if (player.avatar) entry.rig.rebuildAppearance(player.avatar);
        entry.signature = signature;
      }

      // Locomotion must be driven by actual position changes, not the
      // client's emote label. A stale "walk" emote can otherwise make a
      // stationary remote player appear to walk forever.
      const moved = Math.hypot(player.x - entry.target.x, player.z - entry.target.z) > 0.03;
      entry.target = { x: player.x, y: player.y, z: player.z, yaw: player.yaw };
      entry.location = player.location;
      entry.zone = player.zone ?? zoneForLocation(player.location);
      entry.floor = player.floor ?? 1;
      entry.room = player.room ?? null;
      entry.moving = moved;
      entry.emote = (player.emote === 'walk'
        ? (moved ? 'walk' : 'idle')
        : EMOTE_SET.has(player.emote)
        ? player.emote
        : moved
        ? 'walk'
        : 'idle') as EmoteType;
    }
  }, [remotePlayers]);

  // Sync Avatar Appearance
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    h.avatarRig.rebuildAppearance(avatarConfig);
  }, [avatarConfig]);

  // Emote & Jump trigger
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h || emoteTriggerId === 0) return;
    if (activeEmote === 'jump') {
      h.avatarState.jumpVel = 4.4;
    }
    if (activeEmote !== 'sit' && h.avatarState.seatedUid) {
      h.standUp();
    }
    if (activeEmote !== 'walk') {
      h.avatarState.path = [];
      h.avatarState.pendingSeat = null;
      h.avatarState.pendingAction = null;
      h.avatarState.pendingPortal = null;
    }
  }, [emoteTriggerId, activeEmote]);

  // Sync Furniture Items diffing (uses activeItems: player suite OR visited resident's suite)
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;

    const existingKeys = new Set(h.furnitureMap.keys());
    const nextIds = new Set(activeItems.map((it) => it.uid));

    for (const uid of existingKeys) {
      if (!nextIds.has(uid)) {
        const grp = h.furnitureMap.get(uid);
        if (grp) {
          unregisterMediaRig(grp);
          h.furnitureRoot.remove(grp);
        }
        h.furnitureMap.delete(uid);
      }
    }

    for (const item of activeItems) {
      const prevGrp = h.furnitureMap.get(item.uid);
      const sig = `${item.catalogId}|${item.color}|${item.active ? 1 : 0}|${item.brightness ?? 1}|${item.colorTemp ?? 'warm'}|${item.finish ?? ''}|${item.scale ?? 1}`;
      const needsRebuild = !prevGrp || prevGrp.userData.sig !== sig;

      if (needsRebuild) {
        if (prevGrp) {
          unregisterMediaRig(prevGrp);
          h.furnitureRoot.remove(prevGrp);
        }
        const newGrp = buildFurnitureGroup(item, {
          maxAnisotropy: h.maxAnisotropy,
          isSoftwareGl: h.isSoftwareGl,
        });
        newGrp.userData.sig = sig;
        newGrp.userData.catalogId = item.catalogId;
        newGrp.userData.uid = item.uid;
        registerMediaRig(newGrp);
        const t = getItemWorldTransform(item, activeItems);
        newGrp.position.set(t.x, t.y, t.z);
        newGrp.rotation.y = item.yaw !== undefined ? (item.yaw * Math.PI) / 180 : t.rotY;
        newGrp.traverse((object) => {
          const light = object as THREE.PointLight;
          if (light.isLight && light.userData.fixtureLight) {
            light.userData.lightZone = lightZoneId(
              location === 'resident_room' ? 'resident_room' : 'room',
              location === 'resident_room'
                ? propsRef.current.activeResident?.roomNumber
                : propsRef.current.playerSuiteNumber
            );
          }
        });
        newGrp.visible = !(location === 'room' && item.uid === movingUid);
        h.furnitureRoot.add(newGrp);
        h.furnitureMap.set(item.uid, newGrp);
        if (!prevGrp) h.popAnimations.set(item.uid, 0.05);
      } else if (prevGrp) {
        const t = getItemWorldTransform(item, activeItems);
        prevGrp.position.set(t.x, t.y, t.z);
        prevGrp.rotation.y = item.yaw !== undefined ? (item.yaw * Math.PI) / 180 : t.rotY;
        prevGrp.visible = !(location === 'room' && item.uid === movingUid);
      }
    }
  }, [activeItems, movingUid, location]);

  // Rebuild stacked storeys when the stack changes, and show at most the active
  // storey plus the ones below it (upper floors never occlude the build view).
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const styles = levelFloors ?? surfaces.floors ?? [surfaces];
    h.rebuildFloorShells(styles, Math.max(1, styles.length), buildLevel);
    for (const [level, shell] of h.floorShells) shell.group.visible = level <= buildLevel;
  }, [levelFloors, surfaces, buildLevel]);

  // Sync Placement Ghost
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;

    const movingItem = activeItems.find((it) => it.uid === movingUid);
    const activeCatalogId = placingCatalogId || movingItem?.catalogId || null;
    // The ghost shows exactly what will be committed: the same finish, scale
    // and free-rotation value as the placed piece.
    const ghostFinish = placingCatalogId ? placingFinish : movingItem?.finish ?? null;
    const ghostScale = placingCatalogId ? placingScale : movingItem?.scale ?? 1;
    const ghostColor = placingCatalogId ? placingColor : movingItem?.color ?? placingColor;
    const ghostYaw = snap.rotation
      ? null
      : placingCatalogId
        ? placingYaw
        : movingItem?.yaw ?? null;

    if (location !== 'room' || mode !== 'edit' || !activeCatalogId) {
      if (h.ghostGroup) {
        h.scene.remove(h.ghostGroup);
        h.ghostGroup = null;
        h.ghostKey = '';
      }
      return;
    }

    const nextGhostKey = `${activeCatalogId}|${ghostFinish ?? ''}|${ghostScale}`;
    if (h.ghostKey !== nextGhostKey) {
      if (h.ghostGroup) h.scene.remove(h.ghostGroup);
      const g = buildFurnitureGroup(
        {
          uid: 'ghost',
          catalogId: activeCatalogId,
          gx: 0,
          gz: 0,
          rot: placingRotation,
          color: ghostColor,
          finish: ghostFinish ?? undefined,
          scale: ghostScale,
        },
        { maxAnisotropy: h.maxAnisotropy, isGhost: true, isSoftwareGl: h.isSoftwareGl }
      );
      g.visible = false;
      h.scene.add(g);
      h.ghostGroup = g;
      h.ghostKey = nextGhostKey;
    }
    if (h.ghostGroup) {
      h.ghostGroup.rotation.y =
        ghostYaw !== null
          ? (ghostYaw * Math.PI) / 180
          : (placingRotation * Math.PI) / 2;
    }
  }, [
    location,
    mode,
    placingCatalogId,
    movingUid,
    placingRotation,
    placingColor,
    placingFinish,
    placingScale,
    placingYaw,
    snap.rotation,
    activeItems,
  ]);

  // Sync Selection Outline Box
  useEffect(() => {
    const h = sceneHandlesRef.current;
    const helpers = selectionHelpersRef.current;
    // Rebuild the thin outlines from scratch: selection and object transforms
    // change together, and a stale box would point at the old position.
    for (const helper of helpers.values()) {
      h?.scene.remove(helper);
      helper.geometry.dispose();
      (helper.material as THREE.Material | undefined)?.dispose?.();
    }
    helpers.clear();
    if (!h) return;

    const uids = selectedUids.length > 0 ? selectedUids : selectedUid ? [selectedUid] : [];
    if (location !== 'room' || mode !== 'edit' || uids.length === 0) {
      h.selectionBox.visible = false;
      return;
    }

    const item = selectedUid ? items.find((it) => it.uid === selectedUid) : undefined;
    const cat = item ? getCatalogItem(item.catalogId) : undefined;
    if (!item || !cat || movingUid === selectedUid) {
      h.selectionBox.visible = false;
    } else {
      const t = getItemWorldTransform(item, items);
      const yawY = item.yaw !== undefined ? (item.yaw * Math.PI) / 180 : t.rotY;
      if (cat.layer === 'wall') {
        h.selectionBox.visible = true;
        h.selectionBox.position.set(t.x, t.y, t.z);
        h.selectionBox.rotation.y = yawY;
        h.selectionBox.userData.baseW = cat.size[0];
        h.selectionBox.userData.baseD = 0.35;
        h.selectionBox.scale.set(cat.size[0], 1.2, 0.35);
      } else {
        const [ew, ed] = getEffectiveSize(item.catalogId, item.rot);
        h.selectionBox.visible = true;
        h.selectionBox.position.set(t.x, 0.05, t.z);
        h.selectionBox.rotation.y = 0;
        h.selectionBox.userData.baseW = ew;
        h.selectionBox.userData.baseD = ed;
        h.selectionBox.scale.set(ew, 1, ed);
      }
    }

    // Every selected piece gets a thin, low-opacity edge outline. This is the
    // only multi-select affordance: no glow and no full-screen overlays.
    for (const uid of uids) {
      if (uid === movingUid) continue;
      const group = h.furnitureMap.get(uid);
      if (!group || !group.visible) continue;
      const helper = new THREE.BoxHelper(group, 0xd9f99d);
      const material = helper.material as THREE.LineBasicMaterial;
      material.transparent = true;
      material.opacity = 0.45;
      material.depthWrite = false;
      helper.renderOrder = 3;
      h.scene.add(helper);
      helpers.set(uid, helper);
    }
  }, [location, mode, selectedUid, selectedUids, movingUid, items]);

  // Close/Wide distance (Z). Only camera distance changes: the viewing
  // direction, orbit target and Follow Character state are untouched. Play
  // View keeps following the avatar at both distances.
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    const zoom = zoomStateRef.current;

    if (viewMode === 'play') {
      zoom.wideDistance = undefined;
      if (closeZoom) {
        if (zoom.playDist === undefined) zoom.playDist = h.playCam.targetDist;
        h.playCam.targetDist = playViewDistance(zoom.playDist, true);
      } else if (zoom.playDist !== undefined) {
        h.playCam.targetDist = playViewDistance(zoom.playDist, false);
        zoom.playDist = undefined;
      }
      return;
    }

    zoom.playDist = undefined;
    const target = new THREE.Vector3(
      h.controls.target.x,
      h.controls.target.y,
      h.controls.target.z
    );
    const offset = new THREE.Vector3().subVectors(h.camera.position, target);
    const distance = offset.length();
    if (distance < 1e-3) return;

    if (closeZoom) {
      if (zoom.wideDistance === undefined) zoom.wideDistance = distance;
      const close = closeDistanceFor(zoom.wideDistance);
      // OrbitControls would otherwise clamp the close-up to its normal range.
      h.controls.minDistance = Math.min(h.controls.minDistance, close);
      offset.setLength(close);
      h.cameraAnim.pos.copy(target).add(offset);
      h.cameraAnim.target.copy(target);
      h.cameraAnim.active = true;
    } else if (zoom.wideDistance !== undefined) {
      // Restore the wide distance around the current target, so a rotation
      // performed while zoomed in is preserved rather than snapped back.
      h.controls.minDistance = 5.0;
      offset.setLength(zoom.wideDistance);
      h.cameraAnim.pos.copy(target).add(offset);
      h.cameraAnim.target.copy(target);
      h.cameraAnim.active = true;
      zoom.wideDistance = undefined;
    }
  }, [closeZoom, viewMode]);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#181a20] text-white p-8">
        <div className="max-w-md text-center space-y-3 bg-[#22252e] border border-white/10 rounded-2xl p-6">
          <h2 className="font-display text-xl font-semibold">3D Viewport Unavailable</h2>
          <p className="text-sm text-slate-300">
            WebGL hardware or software rendering could not initialize in this browser context.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full h-full relative ${
        viewMode === 'play'
          ? 'cursor-crosshair'
          : 'cursor-grab active:cursor-grabbing'
      }`}
    >
    </div>
  );
};
