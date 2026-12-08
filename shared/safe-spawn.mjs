/**
 * World-space spawn clearance shared by the Node gateway and the Worker.
 *
 * Room, lobby, airport and store coordinates are local to those scenes, so
 * callers must only use this for `location === 'world'`. The hotel door wings
 * match the collision boxes in worldBuilder (relative to the hotel landmark).
 */
import { CITY_LANDMARKS } from './city-landmarks.mjs';

// The arrival portal faces north (world −z): the vestibule piers stand inside
// the hall (+z), the bollards, rope posts and kiosk stand in the forecourt (−z).
const DOOR_WINGS = [
  { dx: -3.35, dz: 2.0, hw: 2.28, hd: 2.25 },
  { dx: 3.35, dz: 2.0, hw: 2.28, hd: 2.25 },
  { dx: 1.48, dz: -0.72, hw: 0.22, hd: 0.22 },
  { dx: -5.7, dz: -3.55, hw: 0.4, hd: 1.05 },
  { dx: 5.7, dz: -3.55, hw: 0.4, hd: 1.05 },
  { dx: 4.05, dz: -3.55, hw: 0.55, hd: 0.4 },
];

const DOOR_CIRCLES = [
  { dx: -4.6, dz: -2.0, r: 0.78 },
  { dx: 4.6, dz: -2.0, r: 0.78 },
];

export function isHotelDoorBlocked(x, z, radius = 0.34) {
  const door = CITY_LANDMARKS.hotel;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return true;
  // The door frame itself. The forecourt arrival (door.z − 4.2) stays clear.
  if (Math.abs(x - door.x) < 1.25 + radius && z > door.z - 0.7 && z < door.z + 0.75) return true;
  for (const wing of DOOR_WINGS) {
    if (
      Math.abs(x - (door.x + wing.dx)) < wing.hw + radius &&
      Math.abs(z - (door.z + wing.dz)) < wing.hd + radius
    ) {
      return true;
    }
  }
  for (const circle of DOOR_CIRCLES) {
    if (Math.hypot(x - (door.x + circle.dx), z - (door.z + circle.dz)) < circle.r + radius) return true;
  }
  return false;
}

/** Nearest point that is not inside the hotel door frame or its wings. */
export function findClearHotelSpawn(x, z) {
  const arrival = CITY_LANDMARKS.hotel.arrival;
  if (!isHotelDoorBlocked(x, z)) return { x, z };
  const originX = Number.isFinite(x) ? x : arrival.x;
  const originZ = Number.isFinite(z) ? z : arrival.z;
  for (let radius = 0.4; radius <= 18; radius += 0.4) {
    const steps = 16;
    for (let i = 0; i < steps; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const px = originX + Math.cos(angle) * radius;
      const pz = originZ + Math.sin(angle) * radius;
      if (!isHotelDoorBlocked(px, pz)) return { x: px, z: pz };
    }
  }
  return { x: arrival.x, z: arrival.z };
}
