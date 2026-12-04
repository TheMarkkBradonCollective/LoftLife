/**
 * Camera behaviour shared by the two gameplay modes.
 *
 * Isometric: WASD pans the camera, the orbit target can follow the avatar, and
 * the four walls hide themselves when the camera crosses outside them.
 * Play: the chase camera is separate and untouched by these helpers.
 *
 * Everything here is pure so pan/follow/cutaway behaviour can be tested in
 * node without WebGL.
 */

/** @typedef {{x: number, y: number, z: number}} Vec3 */

export const CAMERA_LIMITS = {
  /** Camera must be this far outside a wall before it is hidden. */
  cutMargin: 0.35,
  /** Extra distance before a hidden wall returns, to stop cutaway flicker. */
  cutDeadband: 0.22,
  /** Metres per second for isometric WASD panning at the default zoom. */
  panSpeed: 6.5,
  /** How quickly the follow target eases back to the avatar. */
  followRate: 8,
};

/**
 * The high-rise suite orbit. Every interior uses this framing: an elevated
 * camera outside the near walls, a full 360° spin, and the same polar range.
 * `half` is the suite's half-extent, the size the offset was framed for.
 */
export const SUITE_CAMERA = {
  offsetX: 14.5,
  offsetY: 12,
  offsetZ: 14.5,
  targetY: 0.85,
  minPolarAngle: 0.25,
  maxDistance: 30,
  minDistance: 5,
  half: 7,
};

/**
 * Same angle as a suite, pulled in for a room smaller than the suite so the
 * walls still fill the frame. Larger rooms keep the suite offset exactly.
 *
 * @param {number} half Largest half-extent of the room, in metres.
 */
export function suiteCameraFrame(half) {
  const span = Number.isFinite(half) && half > 0 ? half : SUITE_CAMERA.half;
  const scale = Math.min(1, Math.max(0.28, span / SUITE_CAMERA.half));
  return {
    offsetX: SUITE_CAMERA.offsetX * scale,
    offsetY: SUITE_CAMERA.offsetY * scale,
    offsetZ: SUITE_CAMERA.offsetZ * scale,
    targetY: SUITE_CAMERA.targetY,
    minPolarAngle: SUITE_CAMERA.minPolarAngle,
    maxDistance: SUITE_CAMERA.maxDistance,
    minDistance: span < 4 ? 1.2 : SUITE_CAMERA.minDistance,
  };
}

/**
 * Which walls sit between the camera and the room.
 *
 * `previous` supplies hysteresis: a wall that is already hidden stays hidden a
 * little longer, so orbiting along a boundary cannot strobe.
 *
 * @param {{x: number, z: number, half?: number, halfX?: number, halfZ?: number, margin?: number, deadband?: number}} input
 * @param {{north?: boolean, south?: boolean, east?: boolean, west?: boolean}} [previous]
 * @returns {{north: boolean, south: boolean, east: boolean, west: boolean}}
 */
export function cutawayForCamera(input, previous = {}) {
  const halfX = Number.isFinite(input.halfX)
    ? input.halfX
    : Number.isFinite(input.half)
      ? input.half
      : 7;
  const halfZ = Number.isFinite(input.halfZ)
    ? input.halfZ
    : Number.isFinite(input.half)
      ? input.half
      : 7;
  const margin = Number.isFinite(input.margin) ? Number(input.margin) : CAMERA_LIMITS.cutMargin;
  const deadband = Number.isFinite(input.deadband) ? Number(input.deadband) : CAMERA_LIMITS.cutDeadband;
  const lowX = -halfX + margin;
  const highX = halfX - margin;
  const lowZ = -halfZ + margin;
  const highZ = halfZ - margin;
  const isLow = (value, was, low) => (was ? value < low + deadband : value < low);
  const isHigh = (value, was, high) => (was ? value > high - deadband : value > high);
  return {
    north: isLow(input.z, previous.north === true, lowZ),
    south: isHigh(input.z, previous.south === true, highZ),
    east: isHigh(input.x, previous.east === true, highX),
    west: isLow(input.x, previous.west === true, lowX),
  };
}

/**
 * Suite cutaway for any interior.
 *
 * A wall hides when the camera has crossed outside the room, and also when it
 * sits on that side of the player, so a partition or tall piece between the
 * camera and the player drops away the same way a suite wall does.
 *
 * @param {{x: number, z: number}} camera
 * @param {{x: number, z: number}} subject
 * @param {{x: number, z: number}} origin Centre of the interior.
 * @param {number} halfX
 * @param {number} halfZ
 * @param {{north?: boolean, south?: boolean, east?: boolean, west?: boolean}} [previous]
 */
export function cutawayAroundSubject(camera, subject, origin, halfX, halfZ, previous = {}) {
  const bounds = cutawayForCamera(
    {
      x: camera.x - origin.x,
      z: camera.z - origin.z,
      halfX,
      halfZ,
    },
    previous
  );
  const beside = cutawayForCamera(
    {
      x: camera.x - subject.x,
      z: camera.z - subject.z,
      halfX: 0.45,
      halfZ: 0.45,
    },
    previous
  );
  return {
    north: bounds.north || beside.north,
    south: bounds.south || beside.south,
    east: bounds.east || beside.east,
    west: bounds.west || beside.west,
  };
}

/**
 * Move the orbit camera and its target together, so rotation and zoom distance
 * are untouched. The target is clamped to the playable bounds; the camera moves
 * by exactly the applied delta.
 *
 * @param {{
 *   camera: Vec3,
 *   target: Vec3,
 *   forward: {x: number, z: number},
 *   right: {x: number, z: number},
 *   moveX: number,
 *   moveZ: number,
 *   speed?: number,
 *   delta: number,
 *   bounds?: {minX: number, maxX: number, minZ: number, maxZ: number},
 * }} input
 * @returns {{camera: Vec3, target: Vec3, moved: number}}
 */
export function panCamera(input) {
  const speed = Number.isFinite(input.speed) ? Number(input.speed) : CAMERA_LIMITS.panSpeed;
  const delta = Math.max(0, Number(input.delta) || 0);
  const length = Math.hypot(input.moveX, input.moveZ);
  if (length < 1e-6 || delta === 0) {
    return {
      camera: { ...input.camera },
      target: { ...input.target },
      moved: 0,
    };
  }
  // Same convention as character movement: W is negative moveZ (forward).
  const dirX = (input.right.x * input.moveX - input.forward.x * input.moveZ) / length;
  const dirZ = (input.right.z * input.moveX - input.forward.z * input.moveZ) / length;
  const step = speed * delta;

  let targetX = input.target.x + dirX * step;
  let targetZ = input.target.z + dirZ * step;
  const bounds = input.bounds;
  if (bounds) {
    targetX = Math.max(bounds.minX, Math.min(bounds.maxX, targetX));
    targetZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, targetZ));
  }
  const dx = targetX - input.target.x;
  const dz = targetZ - input.target.z;
  return {
    camera: { x: input.camera.x + dx, y: input.camera.y, z: input.camera.z + dz },
    target: { x: targetX, y: input.target.y, z: targetZ },
    moved: Math.hypot(dx, dz),
  };
}

/**
 * Ease the orbit target toward a focus point while translating the camera by
 * the same delta: the viewing direction and distance stay exactly as the player
 * left them.
 *
 * @param {{camera: Vec3, target: Vec3, focus: Vec3, rate?: number, delta: number}} input
 * @returns {{camera: Vec3, target: Vec3, offset: Vec3}}
 */
export function followCamera(input) {
  const rate = Number.isFinite(input.rate) ? Number(input.rate) : CAMERA_LIMITS.followRate;
  const delta = Math.max(0, Number(input.delta) || 0);
  const k = 1 - Math.exp(-rate * delta);
  const dx = (input.focus.x - input.target.x) * k;
  const dy = (input.focus.y - input.target.y) * k;
  const dz = (input.focus.z - input.target.z) * k;
  return {
    camera: { x: input.camera.x + dx, y: input.camera.y + dy, z: input.camera.z + dz },
    target: {
      x: input.target.x + dx,
      y: input.target.y + dy,
      z: input.target.z + dz,
    },
    offset: {
      x: input.camera.x - input.target.x,
      y: input.camera.y - input.target.y,
      z: input.camera.z - input.target.z,
    },
  };
}

/**
 * Pan bounds for the orbit target, per location. The camera itself may sit
 * outside; only the focus is clamped so WASD cannot lose the room.
 * @param {string} location
 */
export function panBoundsFor(location) {
  switch (location) {
    case 'room':
    case 'resident_room':
      return { minX: -5.8, maxX: 5.8, minZ: -5.8, maxZ: 5.8 };
    case 'lobby':
      return { minX: -7, maxX: 7, minZ: -6, maxZ: 6 };
    case 'hallway':
      return { minX: -10.5, maxX: 10.5, minZ: -2.6, maxZ: 2.2 };
    case 'world':
    default:
      return { minX: -90, maxX: 90, minZ: -90, maxZ: 90 };
  }
}

/**
 * Round-trip helper for the two zoom levels. Z changes only the distance, so a
 * caller can restore the previous wide distance without touching the follow
 * state or the camera angle.
 * @param {number} wideDistance
 * @param {number} factor
 * @param {number} minDistance
 */
export function closeDistanceFor(wideDistance, factor = 0.45, minDistance = 3.2) {
  return Math.max(minDistance, wideDistance * factor);
}

/**
 * Aspect-aware ISO framing for one interior.
 *
 * A portrait phone sees roughly a third of the horizontal world that a
 * landscape window sees at the same vertical FOV, so the same suite camera
 * leaves the player small and the room cropped. The arm is lengthened (never
 * the walls), the camera is lifted a little, and the vertical FOV widens in
 * portrait. Landscape, tablet and desktop keep the suite framing unchanged.
 *
 * `half` is the largest half-extent of the interior, `aspect` is width/height.
 *
 * @param {number} half
 * @param {number} [aspect]
 */
export function interiorFraming(half, aspect) {
  const base = suiteCameraFrame(half);
  const ratio = Number.isFinite(aspect) && aspect > 0 ? Math.max(0.4, Math.min(3.2, Number(aspect))) : 16 / 9;
  const portrait = ratio < 0.95;
  // 1 / aspect^0.62 fits the room width on a portrait phone without turning
  // the view into a distant dollhouse on a landscape monitor.
  const fit = Math.max(1, Math.min(1.85, Math.pow(1 / Math.min(ratio, 1), 0.62)));
  return {
    offsetX: base.offsetX * fit,
    offsetY: base.offsetY * (portrait ? 1.1 : 1),
    offsetZ: base.offsetZ * fit,
    targetY: base.targetY,
    minPolarAngle: base.minPolarAngle,
    maxDistance: base.maxDistance * fit,
    minDistance: base.minDistance,
    fov: ratio < 0.72 ? 46 : portrait ? 42 : 36,
    portrait,
  };
}

/** Vertical FOV used by ISO mode for a viewport aspect (width / height). */
export function interiorFov(aspect) {
  return interiorFraming(7, aspect).fov;
}

/**
 * Distance and clamped value for the chase camera in Play View.
 * @param {number} baseDistance
 * @param {boolean} close
 */
export function playViewDistance(baseDistance, close) {
  const base = Number.isFinite(baseDistance) ? baseDistance : 3.7;
  return close ? Math.max(1.5, base * 0.45) : base;
}
