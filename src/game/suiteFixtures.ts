/**
 * Built-in suite fixtures that are part of the room shell, not placed furniture.
 * The wardrobe's back face sits on the east wall so there is no gap behind it.
 */
export const SUITE_CLOSET = {
  x: 6.59,
  z: 1.15,
  width: 2.15,
  depth: 0.82,
  /** Turns the front (local -Z, the doors) into the room and the back onto +X. */
  yaw: -Math.PI / 2,
};

/** Collision box in room space after `yaw` is applied. */
export const SUITE_CLOSET_BLOCK = {
  x: SUITE_CLOSET.x,
  z: SUITE_CLOSET.z,
  hw: SUITE_CLOSET.depth / 2,
  hd: SUITE_CLOSET.width / 2,
};
