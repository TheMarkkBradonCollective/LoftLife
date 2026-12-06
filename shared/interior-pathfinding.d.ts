export interface InteriorPoint { x: number; z: number }
export interface InteriorPathOptions { step?: number; snapRadius?: number; maxExpanded?: number }
export function findInteriorPath(
  start: InteriorPoint,
  goal: InteriorPoint,
  isWalkable: (x: number, z: number) => boolean,
  options?: InteriorPathOptions
): InteriorPoint[];
