import type * as THREE from 'three';
import type { ShellGeometryUnitHandle } from './resort/types';

/**
 * Contract for the walkable casino-resort interiors that open off the hotel
 * lobby: the gaming floor, the food court, the public restrooms and the
 * back-of-house offices.
 *
 * The renderer owns camera, lighting, the avatar and the door domain; a builder
 * only supplies geometry, collision, sittable seats and the contextual
 * interaction anchors inside its own room. Keeping the four interiors on one
 * contract means the scene code has a single amenity branch instead of four
 * copied ones, and a new interior cannot ship without collision or an exit.
 */
export interface AmenitySeat {
  id: string;
  label: string;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
}

/**
 * One contextual point of interest, e.g. a cashier cage or a restaurant
 * counter. `hint` is the line the HUD shows when the player uses it; `range`
 * is the interaction radius in metres, defaulted by the renderer.
 */
export interface AmenityAnchor {
  id: string;
  label: string;
  hint: string;
  x: number;
  z: number;
  range?: number;
  /** A real serving point: using it restores hunger (meal) or thirst (drink). */
  serves?: 'meal' | 'drink' | 'both';
  /** A real shop: using it opens the catalogue for that department. */
  opens?: 'clothing' | 'furniture';
  /** A designed room entrance: using it enters that shell through this door. */
  enters?: string;
  doorId?: string;
}

export interface AmenityInterior {
  /** Root of the interior, centred on the room's origin. */
  group: THREE.Group;
  /** Invisible floor plane used for click-to-walk raycasts. */
  groundRaycastPlane: THREE.Mesh;
  /** Standing point just inside the entrance doors (local metres). */
  entrancePos: { x: number; z: number };
  /** Interior the entrance doors return to. */
  exitTo: 'lobby' | 'casino';
  /** Walking past this line (inside the doorway strip) leaves the interior. */
  exitLine: number;
  /**
   * Wall the entrance sits on. Defaults to 'south' for the lobby's east-wall
   * interiors; the resort amenity wing opens on its west wall.
   */
  exitSide?: 'south' | 'west' | 'east';
  /** Half-width of the exit threshold around `entrancePos.x`. */
  exitHalfWidth: number;
  /** Lift banks inside the interior, where the plan places one. */
  elevators?: { id: string; group: THREE.Group; doors: THREE.Mesh[]; pos: { x: number; z: number } }[];
  seats: AmenitySeat[];
  anchors: AmenityAnchor[];
  update: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (cut: { north: boolean; south: boolean; east: boolean; west: boolean }) => void;
  /**
   * Ceilings and hung fixtures (pendants, chandeliers, trusses) that the
   * interior occlusion fades for the aerial camera. `height` is the underside.
   */
  ceilings?: { object: THREE.Object3D; height: number }[];
  /** Footprint of the interior for the occlusion test. */
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Per-room geometry units; the renderer loads and unloads them by focus. */
  shells?: Map<string, ShellGeometryUnitHandle>;
}
