/** Spiral outward until `clear` accepts a floor point. */
export function spiralClear(
  x: number,
  z: number,
  clear: (x: number, z: number) => boolean,
  maxRadius = 8
): { x: number; z: number } {
  if (Number.isFinite(x) && Number.isFinite(z) && clear(x, z)) return { x, z };
  const originX = Number.isFinite(x) ? x : 0;
  const originZ = Number.isFinite(z) ? z : 0;
  for (let radius = 0.35; radius <= maxRadius; radius += 0.35) {
    const steps = Math.max(8, Math.round((Math.PI * 2 * radius) / 0.45));
    for (let i = 0; i < steps; i += 1) {
      const angle = (i / steps) * Math.PI * 2;
      const px = originX + Math.cos(angle) * radius;
      const pz = originZ + Math.sin(angle) * radius;
      if (clear(px, pz)) return { x: px, z: pz };
    }
  }
  return { x: originX, z: originZ };
}
