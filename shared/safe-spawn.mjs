/**
 * World-space spawn clearance shared by the Node gateway and the Worker.
 *
 * The hotel door and its forecourt were part of the deleted city map, archived
 * under `archive/map-data-2026-12-10/`. The empty world has no door geometry to
 * avoid, so every finite point is clear.
 */

export function isHotelDoorBlocked(x, z, _radius = 0.34) {
  return !Number.isFinite(x) || !Number.isFinite(z);
}

export function findClearHotelSpawn(x, z) {
  const originX = Number.isFinite(x) ? x : 0;
  const originZ = Number.isFinite(z) ? z : 0;
  return { x: originX, z: originZ };
}
