export declare const CAMERA_LIMITS: {
  cutMargin: number;
  cutDeadband: number;
  panSpeed: number;
  followRate: number;
};

export type WallCutState = {
  north: boolean;
  south: boolean;
  east: boolean;
  west: boolean;
};

export declare function cutawayForCamera(
  input: {
    x: number;
    z: number;
    half?: number;
    halfX?: number;
    halfZ?: number;
    margin?: number;
    deadband?: number;
  },
  previous?: Partial<WallCutState>
): WallCutState;

export declare function panCamera(input: {
  camera: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  forward: { x: number; z: number };
  right: { x: number; z: number };
  moveX: number;
  moveZ: number;
  speed?: number;
  delta: number;
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
}): { camera: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; moved: number };

export declare function followCamera(input: {
  camera: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  focus: { x: number; y: number; z: number };
  rate?: number;
  delta: number;
}): { camera: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; offset: { x: number; y: number; z: number } };

export declare function panBoundsFor(location: string): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

export declare const SUITE_CAMERA: {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  targetY: number;
  minPolarAngle: number;
  maxDistance: number;
  minDistance: number;
  half: number;
};

export declare function suiteCameraFrame(half: number): {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  targetY: number;
  minPolarAngle: number;
  maxDistance: number;
  minDistance: number;
};

export declare function cutawayAroundSubject(
  camera: { x: number; z: number },
  subject: { x: number; z: number },
  origin: { x: number; z: number },
  halfX: number,
  halfZ: number,
  previous?: Partial<WallCutState>
): WallCutState;

export declare function interiorFraming(half: number, aspect?: number): {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  targetY: number;
  minPolarAngle: number;
  maxDistance: number;
  minDistance: number;
  fov: number;
  portrait: boolean;
};

export declare function interiorFov(aspect: number): number;

export declare function closeDistanceFor(
  wideDistance: number,
  factor?: number,
  minDistance?: number
): number;

export declare function playViewDistance(baseDistance: number, close: boolean): number;