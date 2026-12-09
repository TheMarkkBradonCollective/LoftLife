/**
 * Black-and-white architectural plan renderer for the LoftLife building
 * directory. Pure Canvas2D, no dependencies.
 *
 * Plans are drawn from shared/hotel-architecture.mjs in level-local metres
 * (+X east, +Z south) so the drawing, the hit test and the directory all use
 * the same coordinates as the data. Nothing here invents geometry: walls,
 * doors, cores and suite zones come from that module.
 *
 * The functions work in CSS pixels. The caller sizes the canvas element to
 * `cssWidth * devicePixelRatio` and passes the CSS size plus the ratio; the
 * renderer sets the transform itself.
 */

import {
  CORES,
  SUITE_FIXTURES,
  SUITE_ZONES,
  drawingIdForLevel,
  levelBounds,
  levelByNumber,
  levelPlates,
  levelSpaces,
} from '../../shared/hotel-architecture.mjs';

export interface PlanRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export type PlanWall = 'north' | 'south' | 'east' | 'west';

export interface PlanDoor {
  wall: PlanWall;
  at: number;
  width: number;
}

export interface PlanSpace {
  id: string;
  name: string;
  kind: 'amenity' | 'circulation' | 'service' | 'suite' | 'outdoor' | 'core' | string;
  rect: PlanRect;
  door?: PlanDoor;
  to?: string;
  note?: string;
}

export interface PlanLevel {
  number: number;
  name: string;
  use: string;
  plate: PlanRect;
  height: number;
  spaces: PlanSpace[];
  cores: string[];
  /** Annex wings drawn on the same sheet (Levels 1 and 2). */
  wings?: { id: string; name: string; plate: PlanRect; spaces: PlanSpace[] }[];
}

export interface PlanCore {
  id: string;
  name: string;
  kind: 'elevator' | 'stair' | string;
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface PlanTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  plate: PlanRect;
  toPx: (x: number, z: number) => { x: number; y: number };
  toMetres: (px: number, py: number) => { x: number; z: number };
}

export interface DrawPlanOptions {
  level: number;
  /** 1 = fit the plate to the canvas. */
  zoom?: number;
  /** Screen-pixel pan applied after centring. */
  pan?: { x: number; y: number };
  selectedSpaceId?: string | null;
  pixelRatio?: number;
  mode?: 'full' | 'mini';
  /** Player position in level metres, when viewing the current level. */
  playerMarker?: { x: number; z: number } | null;
}

export interface SuitePlanData {
  number: string;
  floor: number;
  type: { id: string; name: string; area: number };
  width: number;
  depth: number;
  area: number;
  ceiling: number;
  entry: PlanDoor;
  bathroomDoor: PlanDoor;
  zones: { id: string; name: string; rect: PlanRect }[];
  fixtures: { id: string; name: string; kind: string; rect: PlanRect }[];
  services: string[];
}

const INK = '#111111';
const MID = '#4a4a4a';
const SOFT = '#8a8a8a';
const HAIR = '#c9c9c9';
const PAPER = '#ffffff';
const KIND_FILL: Record<string, string> = {
  amenity: '#f2f2f2',
  service: '#e6e6e6',
  suite: '#ffffff',
  outdoor: '#fafafa',
  circulation: '#ffffff',
  core: '#efefef',
};

/** Build the metre -> pixel transform for a level. */
export function planTransform(
  level: PlanLevel,
  width: number,
  height: number,
  zoom = 1,
  pan = { x: 0, y: 0 }
): PlanTransform {
  const pad = Math.max(56, Math.min(width, height) * 0.13);
  // Fit the union of the main plate and its wings, not just the lobby slab.
  const plate = levelBounds(level as never) as PlanRect;
  const base = Math.min(
    Math.max(1, width - pad * 2) / Math.max(1, plate.w),
    Math.max(1, height - pad * 2) / Math.max(1, plate.d)
  );
  const scale = base * Math.max(0.4, Math.min(8, zoom));
  const cx = width / 2 + pan.x;
  const cy = height / 2 + pan.y;
  const plateCx = plate.x + plate.w / 2;
  const plateCz = plate.z + plate.d / 2;
  return {
    scale,
    offsetX: cx - plateCx * scale,
    offsetY: cy - plateCz * scale,
    plate,
    toPx: (x, z) => ({ x: cx + (x - plateCx) * scale, y: cy + (z - plateCz) * scale }),
    toMetres: (px, py) => ({
      x: (px - cx) / scale + plateCx,
      z: (py - cy) / scale + plateCz,
    }),
  };
}

function rectToPx(t: PlanTransform, r: PlanRect) {
  const a = t.toPx(r.x, r.z);
  return { x: a.x, y: a.y, w: r.w * t.scale, h: r.d * t.scale };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function overlaps(boxes: LabelBox[], next: LabelBox) {
  return boxes.some(
    (box) =>
      next.x < box.x + box.w &&
      next.x + next.w > box.x &&
      next.y < box.y + box.h &&
      next.y + next.h > box.y
  );
}

/**
 * Draw a label inside a rectangle, shrinking to fit and skipping when it
 * cannot be legible or would collide with an existing label.
 */
function placeLabel(
  ctx: CanvasRenderingContext2D,
  boxes: LabelBox[],
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  maxHeight: number,
  weight = 600,
  families = "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif",
  forcedSize?: number
) {
  if (maxWidth < 8 || maxHeight < 7) return false;
  let size = forcedSize ?? Math.min(15, Math.max(7, Math.floor(maxHeight * 0.42)));
  size = Math.min(size, Math.floor(maxWidth));
  while (size >= 6) {
    ctx.font = `${weight} ${size}px ${families}`;
    const width = ctx.measureText(text).width;
    if (width <= maxWidth && size <= maxHeight) {
      const box: LabelBox = {
        x: cx - width / 2 - 1,
        y: cy - size / 2 - 1,
        w: width + 2,
        h: size + 2,
      };
      if (overlaps(boxes, box)) return false;
      boxes.push(box);
      ctx.fillText(text, cx, cy + size * 0.35);
      return true;
    }
    size -= 1;
  }
  return false;
}

/** Opening + 90 degree swing arc for one door on a space's own wall. */
function drawDoor(
  ctx: CanvasRenderingContext2D,
  t: PlanTransform,
  space: PlanSpace,
  door: PlanDoor,
  boxes: LabelBox[],
  withLabel: boolean
) {
  const r = space.rect;
  const width = door.width;
  if (width * t.scale < 6) return;
  const half = width / 2;
  let hinge: { x: number; z: number };
  let along: { x: number; z: number };
  let into: { x: number; z: number };

  if (door.wall === 'north') {
    hinge = { x: door.at - half, z: r.z };
    along = { x: 1, z: 0 };
    into = { x: 0, z: 1 };
  } else if (door.wall === 'south') {
    hinge = { x: door.at - half, z: r.z + r.d };
    along = { x: 1, z: 0 };
    into = { x: 0, z: -1 };
  } else if (door.wall === 'east') {
    hinge = { x: r.x + r.w, z: door.at - half };
    along = { x: 0, z: 1 };
    into = { x: -1, z: 0 };
  } else {
    hinge = { x: r.x, z: door.at - half };
    along = { x: 0, z: 1 };
    into = { x: 1, z: 0 };
  }

  const hp = t.toPx(hinge.x, hinge.z);
  const openEnd = t.toPx(hinge.x + along.x * width + into.x * width, hinge.z + along.z * width + into.z * width);
  const closedEnd = t.toPx(hinge.x + along.x * width, hinge.z + along.z * width);
  const radius = width * t.scale;

  // Clear the wall over the opening.
  ctx.save();
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = Math.max(3, 0.2 * t.scale);
  ctx.beginPath();
  ctx.moveTo(closedEnd.x, closedEnd.y);
  ctx.lineTo(hp.x, hp.y);
  ctx.stroke();
  ctx.restore();

  // Leaf.
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(hp.x, hp.y);
  ctx.lineTo(openEnd.x, openEnd.y);
  ctx.stroke();

  // Swing arc.
  const startAngle = Math.atan2(closedEnd.y - hp.y, closedEnd.x - hp.x);
  const endAngle = Math.atan2(openEnd.y - hp.y, openEnd.x - hp.x);
  let delta = endAngle - startAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  ctx.strokeStyle = HAIR;
  ctx.lineWidth = 0.8;
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.arc(hp.x, hp.y, radius, startAngle, startAngle + delta, delta < 0);
  ctx.stroke();
  ctx.restore();

  if (withLabel && width >= 1.2) {
    ctx.fillStyle = SOFT;
    const mid = t.toPx(door.at, door.wall === 'north' ? r.z : door.wall === 'south' ? r.z + r.d : r.z + r.d / 2);
    placeLabel(
      ctx,
      boxes,
      `${width.toFixed(2)}`,
      door.wall === 'north' ? mid.x : door.wall === 'south' ? mid.x : mid.x,
      door.wall === 'north' ? mid.y + 8 : door.wall === 'south' ? mid.y - 6 : mid.y,
      44,
      9,
      400,
      "'JetBrains Mono', ui-monospace, monospace",
      7
    );
  }
}

function drawWindowRun(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  const nx = to.y - from.y;
  const ny = -(to.x - from.x);
  const len = Math.hypot(nx, ny) || 1;
  const off = 3.2;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(from.x + (nx / len) * off, from.y + (ny / len) * off);
  ctx.lineTo(to.x + (nx / len) * off, to.y + (ny / len) * off);
  ctx.stroke();
  ctx.restore();
}

function drawStair(
  ctx: CanvasRenderingContext2D,
  t: PlanTransform,
  core: PlanCore,
  boxes: LabelBox[]
) {
  const p = rectToPx(t, { x: core.x, z: core.z, w: core.w, d: core.d });
  ctx.save();
  ctx.fillStyle = '#f7f7f7';
  ctx.strokeStyle = INK;
  ctx.textAlign = 'center';
  ctx.lineWidth = 1.2;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.strokeRect(p.x, p.y, p.w, p.h);

  const flights = 7;
  const inset = Math.min(4, p.w * 0.12);
  const innerW = p.w - inset * 2;
  const tread = innerW / flights;
  ctx.strokeStyle = MID;
  ctx.lineWidth = 0.8;
  for (let i = 0; i <= flights; i += 1) {
    const x = p.x + inset + i * tread;
    ctx.beginPath();
    ctx.moveTo(x, p.y + inset);
    ctx.lineTo(x, p.y + p.h - inset);
    ctx.stroke();
  }
  // Up arrow along the flight.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(p.x + inset + 2, p.y + p.h / 2);
  ctx.lineTo(p.x + p.w - inset - 2, p.y + p.h / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x + p.w - inset - 2, p.y + p.h / 2);
  ctx.lineTo(p.x + p.w - inset - 7, p.y + p.h / 2 - 3);
  ctx.lineTo(p.x + p.w - inset - 7, p.y + p.h / 2 + 3);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  placeLabel(ctx, boxes, 'UP', p.x + p.w / 2, p.y + p.h - 7, p.w - 8, 8, 700, undefined, 7);
}

function drawLift(
  ctx: CanvasRenderingContext2D,
  t: PlanTransform,
  core: PlanCore,
  boxes: LabelBox[]
) {
  const p = rectToPx(t, { x: core.x, z: core.z, w: core.w, d: core.d });
  const count = Math.max(1, Math.round(core.w / (core.w > 8 ? 5 : core.w)));
  const carW = p.w / count;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  for (let i = 0; i < count; i += 1) {
    const x = p.x + i * carW + 1;
    const w = carW - 2;
    ctx.strokeRect(x, p.y + 1, w, p.h - 2);
    ctx.beginPath();
    ctx.moveTo(x, p.y + 1);
    ctx.lineTo(x + w, p.y + p.h - 1);
    ctx.moveTo(x + w, p.y + 1);
    ctx.lineTo(x, p.y + p.h - 1);
    ctx.stroke();
    if (count > 1) {
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      placeLabel(ctx, boxes, `L${i + 1}`, x + w / 2, p.y + p.h / 2, w - 4, 9, 700, undefined, 7);
    }
  }
  ctx.restore();
}

function drawColumns(ctx: CanvasRenderingContext2D, t: PlanTransform, plate: PlanRect) {
  const size = Math.max(2.5, 0.6 * t.scale);
  ctx.save();
  ctx.fillStyle = INK;
  const startX = Math.ceil(plate.x / 10) * 10;
  const startZ = Math.ceil(plate.z / 10) * 10;
  for (let x = startX; x <= plate.x + plate.w + 0.01; x += 10) {
    for (let z = startZ; z <= plate.z + plate.d + 0.01; z += 10) {
      if (x <= plate.x + 0.4 || x >= plate.x + plate.w - 0.4) continue;
      if (z <= plate.z + 0.4 || z >= plate.z + plate.d - 0.4) continue;
      const p = t.toPx(x, z);
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
  }
  ctx.restore();
}

function drawDimension(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  label: string,
  vertical = false
) {
  ctx.save();
  ctx.strokeStyle = MID;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  const tick = 4;
  if (vertical) {
    ctx.beginPath();
    ctx.moveTo(from.x - tick, from.y);
    ctx.lineTo(from.x + tick, from.y);
    ctx.moveTo(to.x - tick, to.y);
    ctx.lineTo(to.x + tick, to.y);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y - tick);
    ctx.lineTo(from.x, from.y + tick);
    ctx.moveTo(to.x, to.y - tick);
    ctx.lineTo(to.x, to.y + tick);
    ctx.stroke();
  }
  ctx.fillStyle = MID;
  ctx.font = "500 9px 'JetBrains Mono', ui-monospace, monospace";
  ctx.textAlign = 'center';
  if (vertical) {
    ctx.save();
    ctx.translate((from.x + to.x) / 2 - 6, (from.y + to.y) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  } else {
    ctx.fillText(label, (from.x + to.x) / 2, from.y + 12);
  }
  ctx.restore();
}

function drawScaleBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  pixelRatio: number
) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200];
  let metres = steps.find((step) => step * scale >= 70) ?? 200;
  while (metres > 1 && metres * scale > 140) metres /= 2;
  const width = metres * scale;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, width, 5);
  ctx.fillRect(x, y, width / 2, 5);
  ctx.fillRect(x + width / 2, y, width / 2, 1.2);
  ctx.font = `500 ${9 * Math.min(1, pixelRatio / 1.5) + 5}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('0', x, y + 16);
  ctx.fillText(`${metres} m`, x + width, y + 16);
  ctx.restore();
}

function drawNorthArrow(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, y - 12);
  ctx.lineTo(x + 5, y + 6);
  ctx.lineTo(x, y + 2);
  ctx.lineTo(x - 5, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.font = "700 8px 'JetBrains Mono', ui-monospace, monospace";
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y + 18);
  ctx.restore();
}

/** Draw a level plan. Returns the transform used, for hit testing. */
export function drawBuildingPlan(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawPlanOptions
): PlanTransform | null {
  const level = levelByNumber(options.level) as PlanLevel | null;
  if (!level) return null;
  const ratio = Math.max(1, Math.min(3, options.pixelRatio ?? 1));
  const transform = planTransform(level, width, height, options.zoom ?? 1, options.pan ?? { x: 0, y: 0 });
  const mini = options.mode === 'mini';
  const boxes: LabelBox[] = [];

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const plates = (levelPlates(level as never) as PlanRect[]).map((slab) => rectToPx(transform, slab));
  const spaces = levelSpaces(level as never) as PlanSpace[];
  const plate = rectToPx(transform, level.plate);

  // Floor slabs: main plate plus every wing. No single-plate clip, or the
  // wing rooms would be cut off at the lobby wall.
  for (const slab of plates) {
    ctx.fillStyle = '#fbfbfb';
    ctx.fillRect(slab.x, slab.y, slab.w, slab.h);
  }

  // Space fills and thin partitions.
  for (const space of spaces) {
    const p = rectToPx(transform, space.rect);
    if (p.w < 1 || p.h < 1) continue;
    ctx.fillStyle = KIND_FILL[space.kind] ?? PAPER;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = space.kind === 'suite' ? INK : MID;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  }

  // Cores.
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  for (const coreId of level.cores) {
    const core = (CORES as Record<string, PlanCore>)[coreId];
    if (!core) continue;
    if (core.kind === 'stair') drawStair(ctx, transform, core, boxes);
    else drawLift(ctx, transform, core, boxes);
  }

  // Glazing: public plates get a curtain wall on the long south facade.
  if (level.use !== 'residential') {
    const y = plate.y + plate.h - 2;
    drawWindowRun(ctx, { x: plate.x + 6, y }, { x: plate.x + plate.w - 6, y });
  } else {
    const y = plate.y + plate.h - 2;
    drawWindowRun(ctx, { x: plate.x + plate.w - 6, y }, { x: plate.x + plate.w - 1, y });
  }

  // Structural columns.
  drawColumns(ctx, transform, level.plate);

  // Doors (drawn after partitions so the opening clears the wall). A suite
  // marker's rectangle touches the gallery on the side opposite the room, so
  // its leaf is drawn on that gallery-facing edge.
  const flipWall = (wall: PlanWall): PlanWall =>
    wall === 'north' ? 'south' : wall === 'south' ? 'north' : wall === 'east' ? 'west' : 'east';
  for (const space of spaces) {
    if (!space.door) continue;
    const door = space.kind === 'suite' ? { ...space.door, wall: flipWall(space.door.wall) } : space.door;
    drawDoor(ctx, transform, space, door, boxes, !mini && level.use !== 'residential');
  }

  // Structural poché last: 0.6 m black exterior wall. The path is inflated by
  // half the stroke so the whole wall lands outside the usable plate.
  const wallWidth = Math.max(3, 0.6 * transform.scale);
  ctx.strokeStyle = INK;
  for (const slab of plates) {
    ctx.lineWidth = wallWidth;
    ctx.strokeRect(
      slab.x - wallWidth / 2,
      slab.y - wallWidth / 2,
      slab.w + wallWidth,
      slab.h + wallWidth
    );
  }

  // Labels.
  ctx.fillStyle = INK;
  for (const space of spaces) {
    const p = rectToPx(transform, space.rect);
    const padX = Math.min(10, p.w * 0.12);
    const padY = Math.min(8, p.h * 0.12);
    const selected = options.selectedSpaceId === space.id;
    if (selected) {
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 2]);
      ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
      ctx.restore();
    }
    // Each room is inside one of the level plates; no single-plate reject.
    if (p.w < 1 || p.h < 1) continue;
    if (space.kind === 'suite') {
      const number = space.name.replace('Suite ', '');
      ctx.fillStyle = INK;
      placeLabel(
        ctx,
        boxes,
        number,
        p.x + p.w / 2,
        p.y + p.h / 2,
        p.w - 3,
        p.h - 2,
        700,
        "'JetBrains Mono', ui-monospace, monospace",
        Math.min(11, Math.max(7, Math.floor(p.h * 0.7)))
      );
      continue;
    }
    if (p.w < 34 || p.h < 16) continue;
    ctx.fillStyle = selected ? INK : MID;
    const nameSize = Math.min(12, Math.max(7, Math.floor(p.h * 0.2)));
    placeLabel(
      ctx,
      boxes,
      space.name,
      p.x + p.w / 2,
      p.y + p.h / 2 + (space.note && !mini ? -4 : 0),
      p.w - padX * 2,
      p.h - padY * 2,
      selected ? 700 : 600,
      undefined,
      nameSize
    );
    if (space.note && !mini && p.h > 34) {
      ctx.fillStyle = SOFT;
      placeLabel(
        ctx,
        boxes,
        space.note,
        p.x + p.w / 2,
        p.y + p.h / 2 + 10,
        p.w - padX * 2,
        Math.min(12, p.h * 0.3),
        400,
        undefined,
        7
      );
    }
    if (!mini && space.to) {
      ctx.strokeStyle = MID;
      ctx.lineWidth = 1;
      const ax = p.x + p.w - 7;
      const ay = p.y + 8;
      ctx.beginPath();
      ctx.moveTo(ax - 4, ay);
      ctx.lineTo(ax, ay);
      ctx.lineTo(ax, ay + 4);
      ctx.stroke();
    }
  }

  if (!mini) {
    // Overall dimensions.
    const boundsPx = rectToPx(transform, levelBounds(level as never) as PlanRect);
    drawDimension(
      ctx,
      { x: boundsPx.x, y: boundsPx.y + boundsPx.h + 30 },
      { x: boundsPx.x + boundsPx.w, y: boundsPx.y + boundsPx.h + 30 },
      `${(levelBounds(level as never) as PlanRect).w.toFixed(1)} m`
    );
    drawDimension(
      ctx,
      { x: boundsPx.x - 26, y: boundsPx.y },
      { x: boundsPx.x - 26, y: boundsPx.y + boundsPx.h },
      `${(levelBounds(level as never) as PlanRect).d.toFixed(1)} m`,
      true
    );

    // Title block and drawing furniture. Clear a paper margin first so a
    // dimension or door label near the plate edge cannot collide with it.
    const blockTop = height - 42;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, blockTop, 190, 42);
    ctx.fillRect(width - 184, blockTop, 184, 42);
    ctx.strokeStyle = HAIR;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, blockTop);
    ctx.lineTo(190, blockTop);
    ctx.moveTo(width - 184, blockTop);
    ctx.lineTo(width, blockTop);
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.font = "700 11px 'JetBrains Mono', ui-monospace, monospace";
    ctx.fillText(drawingIdForLevel(level.number), 12, height - 30);
    ctx.font = "600 10px 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif";
    ctx.fillStyle = MID;
    // The roof is level R, not the tenth number. Keep the tag canonical and
    // trim a long name so it cannot run under the CLG line.
    const tag =
      (level as unknown as { label?: string }).label ?? (level.number === 0 ? 'B1' : `${level.number}`);
    ctx.fillText(fitBlockText(ctx, `LEVEL ${tag} · ${level.name.toUpperCase()}`, 176), 12, height - 17);
    ctx.font = "400 9px 'JetBrains Mono', ui-monospace, monospace";
    ctx.fillStyle = SOFT;
    ctx.fillText(
      `${(level.wings?.length ? `${level.wings.length + 1} PLATES` : 'PLATE')} · CLG ${level.height.toFixed(2)} m`,
      12,
      height - 5
    );

    drawScaleBar(ctx, width - 150, height - 26, transform.scale, ratio);
    drawNorthArrow(ctx, width - 24, 26);

    // Player marker.
    if (options.playerMarker) {
      const p = transform.toPx(options.playerMarker.x, options.playerMarker.z);
      ctx.save();
      ctx.fillStyle = INK;
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  return transform;
}

/* ------------------------------------------------------------------------- */
/* Suite plans                                                                */
/* ------------------------------------------------------------------------- */

function drawFixture(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  kind: string
) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#f4f4f4';
  ctx.lineWidth = 0.9;
  if (kind === 'wc') {
    ctx.beginPath();
    ctx.ellipse(box.x + box.w / 2, box.y + box.h * 0.55, box.w * 0.42, box.h * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeRect(box.x + box.w * 0.1, box.y + box.h * 0.05, box.w * 0.8, box.h * 0.18);
  } else if (kind === 'shower') {
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.beginPath();
    ctx.moveTo(box.x, box.y);
    ctx.lineTo(box.x + box.w, box.y + box.h);
    ctx.moveTo(box.x + box.w, box.y);
    ctx.lineTo(box.x, box.y + box.h);
    ctx.stroke();
  } else if (kind === 'bed') {
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    // Pillows and turned-down sheet.
    ctx.strokeRect(box.x + box.w * 0.08, box.y + box.h * 0.06, box.w * 0.38, box.h * 0.2);
    ctx.strokeRect(box.x + box.w * 0.54, box.y + box.h * 0.06, box.w * 0.38, box.h * 0.2);
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + box.h * 0.38);
    ctx.lineTo(box.x + box.w, box.y + box.h * 0.38);
    ctx.stroke();
  } else if (kind === 'sofa') {
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(box.x + box.w * 0.22, box.y);
    ctx.lineTo(box.x + box.w * 0.22, box.y + box.h);
    ctx.moveTo(box.x + box.w * 0.64, box.y);
    ctx.lineTo(box.x + box.w * 0.64, box.y + box.h);
    ctx.stroke();
  } else if (kind === 'table' || kind === 'desk') {
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeRect(box.x, box.y, box.w, box.h);
  } else if (kind === 'chair') {
    ctx.beginPath();
    ctx.arc(box.x + box.w / 2, box.y + box.h / 2, Math.min(box.w, box.h) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Generic casework: rectangle with a shelf line.
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.beginPath();
    ctx.moveTo(box.x, box.y + box.h * 0.5);
    ctx.lineTo(box.x + box.w, box.y + box.h / 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw a single 14 m x 14 m suite plan. */
export function drawSuitePlan(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plan: SuitePlanData,
  pixelRatio = 1
): void {
  const ratio = Math.max(1, Math.min(3, pixelRatio));
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const pad = Math.max(58, Math.min(width, height) * 0.16);
  const scale = Math.min(
    Math.max(1, width - pad * 2) / plan.width,
    Math.max(1, height - pad * 2) / plan.depth
  );
  const cx = width / 2;
  const cy = height / 2;
  const toPx = (x: number, z: number) => ({ x: cx + x * scale, y: cy + z * scale });
  const rectPx = (r: PlanRect) => {
    const a = toPx(r.x, r.z);
    return { x: a.x, y: a.y, w: r.w * scale, h: r.d * scale };
  };
  const boxes: LabelBox[] = [];

  const halfW = plan.width / 2;
  const halfD = plan.depth / 2;
  const room = { x: -halfW, z: -halfD, w: plan.width, d: plan.depth };
  const roomPx = rectPx(room);

  // Floor + zone fills.
  ctx.fillStyle = '#fcfcfc';
  ctx.fillRect(roomPx.x, roomPx.y, roomPx.w, roomPx.h);
  for (const zone of plan.zones) {
    const p = rectPx(zone.rect);
    ctx.fillStyle = '#f7f7f7';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = HAIR;
    ctx.lineWidth = 0.7;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    ctx.setLineDash([]);
  }

  // Bathroom.
  const bathroom = plan.zones.find((zone) => zone.id === 'bathroom');
  if (bathroom) {
    const p = rectPx(bathroom.rect);
    ctx.fillStyle = '#f1f1f1';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  }

  // Furniture.
  for (const fixture of plan.fixtures) {
    drawFixture(ctx, rectPx(fixture.rect), fixture.kind);
  }

  // Suite entry door (west wall) and bathroom door (north wall of the bathroom).
  drawDoor(
    ctx,
    {
      scale,
      offsetX: cx,
      offsetY: cy,
      plate: room,
      toPx,
      toMetres: (px, py) => ({ x: (px - cx) / scale, z: (py - cy) / scale }),
    },
    { id: 'suite', name: 'Suite', kind: 'suite', rect: room },
    plan.entry,
    boxes,
    false
  );
  if (bathroom) {
    drawDoor(
      ctx,
      {
        scale,
        offsetX: cx,
        offsetY: cy,
        plate: room,
        toPx,
        toMetres: (px, py) => ({ x: (px - cx) / scale, z: (py - cy) / scale }),
      },
      { id: 'bath', name: 'Bathroom', kind: 'service', rect: bathroom.rect },
      plan.bathroomDoor,
      boxes,
      false
    );
  }

  // Exterior walls with a window wall on the south facade.
  const suiteWall = Math.max(3, 0.6 * scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = suiteWall;
  ctx.strokeRect(
    roomPx.x - suiteWall / 2,
    roomPx.y - suiteWall / 2,
    roomPx.w + suiteWall,
    roomPx.h + suiteWall
  );
  drawWindowRun(
    ctx,
    { x: roomPx.x + 8, y: roomPx.y + roomPx.h - 2 },
    { x: roomPx.x + roomPx.w - 8, y: roomPx.y + roomPx.h - 2 }
  );

  // Zone labels.
  ctx.fillStyle = SOFT;
  for (const zone of plan.zones) {
    const p = rectPx(zone.rect);
    if (p.w < 40 || p.h < 20) continue;
    placeLabel(ctx, boxes, zone.name, p.x + p.w / 2, p.y + 14, p.w - 8, 12, 500, undefined, 8);
  }

  // Dimensions.
  drawDimension(
    ctx,
    { x: roomPx.x, y: roomPx.y + roomPx.h + 34 },
    { x: roomPx.x + roomPx.w, y: roomPx.y + roomPx.h + 34 },
    `${plan.width.toFixed(1)} m`
  );
  drawDimension(
    ctx,
    { x: roomPx.x - 30, y: roomPx.y },
    { x: roomPx.x - 30, y: roomPx.y + roomPx.h },
    `${plan.depth.toFixed(1)} m`,
    true
  );

  // Title block.
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = "700 11px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillText(`A-${plan.number}`, 12, height - 30);
  ctx.font = "600 10px 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif";
  ctx.fillStyle = MID;
  ctx.fillText(`SUITE ${plan.number} · ${plan.type.name.toUpperCase()}`, 12, height - 17);
  ctx.font = "400 9px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = SOFT;
  ctx.fillText(
    `${plan.width.toFixed(1)} x ${plan.depth.toFixed(1)} m · ${plan.area.toFixed(0)} m² · CLG ${plan.ceiling.toFixed(2)} m`,
    12,
    height - 5
  );
  drawScaleBar(ctx, width - 130, height - 24, scale, ratio);
  drawNorthArrow(ctx, width - 24, 26);
}

/** Hit test a point in level metres against every space (with a small pad). */
export function hitTestPlan(
  transform: PlanTransform,
  level: PlanLevel,
  px: number,
  py: number,
  padMetres = 0.35
): PlanSpace | null {
  const point = transform.toMetres(px, py);
  let best: PlanSpace | null = null;
  let bestArea = Infinity;
  for (const space of (levelSpaces(level as never) as PlanSpace[])) {
    const r = space.rect;
    if (
      point.x >= r.x - padMetres &&
      point.x <= r.x + r.w + padMetres &&
      point.z >= r.z - padMetres &&
      point.z <= r.z + r.d + padMetres
    ) {
      const area = r.w * r.d;
      if (area < bestArea) {
        best = space;
        bestArea = area;
      }
    }
  }
  return best;
}

/** Trim a caption so it fits the title block instead of running under the next line. */
function fitBlockText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

export { SUITE_FIXTURES, SUITE_ZONES };
