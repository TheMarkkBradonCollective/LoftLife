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

export declare function closeDistanceFor(
  wideDistance: number,
  factor?: number,
  minDistance?: number
): number;

export declare function playViewDistance(baseDistance: number, close: boolean): number;