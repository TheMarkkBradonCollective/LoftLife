/**
 * LoftLife building-map renderer.
 *
 * One Canvas2D renderer draws the full building map and the HUD minimap from
 * the same scene data (`shared/building-map.mjs`). Rooms, doors, wings, lifts
 * and stairs come from the canonical architecture, so the map never invents
 * geometry.
 *
 * Coordinates are plan metres (+X east, +Z south). The caller passes the live
 * player point already converted with `scenePoint()`.
 */

export interface MapRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface MapSpace {
  id: string;
  spaceId?: string;
  name: string;
  kind: string;
  rect: MapRect;
  suiteNumber?: string | null;
  access?: string;
  door?: { wall: 'north' | 'south' | 'east' | 'west'; at: number; width: number } | null;
  note?: string;
  doorPoint?: { x: number; z: number } | null;
}

export interface MapCore {
  id: string;
  name: string;
  kind: string;
  rect: MapRect;
  centre: { x: number; z: number };
}

export interface MapScene {
  id: string;
  kind: 'floor' | 'suite' | 'interior';
  level: number;
  label: string;
  bounds: MapRect;
  plate: MapRect;
  plates: MapRect[];
  spaces: MapSpace[];
  cores: MapCore[];
  offset?: { x: number; z: number };
  suiteNumber?: string | null;
}

export interface MapMarker {
  x: number;
  z: number;
  yaw?: number;
  label?: string;
  id?: string;
}

export interface MapRouteLine {
  pointsByLevel?: Record<number, { x: number; z: number }[]>;
  level?: number;
  destinationPoint?: { x: number; z: number } | null;
  ok?: boolean;
}

export interface MapTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  toPx: (x: number, z: number) => { x: number; y: number };
  toMetres: (px: number, py: number) => { x: number; z: number };
}

export interface DrawBuildingMapOptions {
  scene: MapScene;
  mode: 'mini' | 'full';
  zoom?: number;
  pan?: { x: number; z: number } | { x: number; y: number };
  pixelRatio?: number;
  player?: MapMarker | null;
  destination?: { x: number; z: number; label?: string } | null;
  route?: MapRouteLine | null;
  friends?: MapMarker[];
  selectedSpaceId?: string | null;
  selectedSuiteNumber?: string | null;
  showGrid?: boolean;
}

const COLOURS = {
  background: '#0b0f0c',
  paper: '#111711',
  plate: '#18211a',
  plateEdge: '#2c3a2e',
  wing: '#161f19',
  room: '#202b22',
  amenity: '#243429',
  circulation: '#1b2a21',
  service: '#292720',
  suite: '#2b2722',
  outdoor: '#1c3327',
  core: '#2c291d',
  edge: '#425443',
  label: '#d9e3d7',
  soft: '#8fa18f',
  lamp: '#d4af5a',
  lampBright: '#f5d98f',
  player: '#39ff88',
  friend: '#7dd3fc',
  route: '#f2c96b',
  routeShadow: 'rgba(242, 201, 107, 0.20)',
  private: '#5c4a35',
};

function rectRight(rect: MapRect) {
  return rect.x + rect.w;
}

function rectBottom(rect: MapRect) {
  return rect.z + rect.d;
}

export function mapTransform(
  scene: MapScene,
  width: number,
  height: number,
  zoom = 1,
  pan: { x: number; y?: number; z?: number } = { x: 0, z: 0 }
): MapTransform {
  const pad = Math.max(18, Math.min(width, height) * (scene.kind === 'floor' ? 0.09 : 0.13));
  const bounds = scene.bounds;
  const base = Math.min(
    Math.max(1, width - pad * 2) / Math.max(1, bounds.w),
    Math.max(1, height - pad * 2) / Math.max(1, bounds.d)
  );
  const scale = base * Math.max(0.55, Math.min(8, zoom));
  const cx = width / 2 + (pan.x ?? 0);
  const cy = height / 2 + ('y' in pan && Number.isFinite(pan.y) ? Number(pan.y) : (pan.z ?? 0));
  const bx = bounds.x + bounds.w / 2;
  const bz = bounds.z + bounds.d / 2;
  return {
    scale,
    offsetX: cx - bx * scale,
    offsetY: cy - bz * scale,
    toPx: (x, z) => ({ x: cx + (x - bx) * scale, y: cy + (z - bz) * scale }),
    toMetres: (px, py) => ({ x: (px - cx) / scale + bx, z: (py - cy) / scale + bz }),
  };
}

function rectToPx(t: MapTransform, rect: MapRect) {
  const a = t.toPx(rect.x, rect.z);
  return { x: a.x, y: a.y, w: rect.w * t.scale, h: rect.d * t.scale };
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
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

function fitLabel(
  ctx: CanvasRenderingContext2D,
  boxes: LabelBox[],
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  maxHeight: number,
  options: { weight?: number; size?: number; mono?: boolean; colour?: string } = {}
) {
  if (maxWidth < 10 || maxHeight < 7) return false;
  let size = options.size ?? Math.min(13, Math.max(7, Math.floor(maxHeight * 0.46)));
  size = Math.min(size, Math.floor(maxWidth / 2));
  while (size >= 6) {
    ctx.font = `${options.weight ?? 600} ${size}px ${
      options.mono
        ? "'JetBrains Mono', ui-monospace, monospace"
        : "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif"
    }`;
    const width = ctx.measureText(text).width;
    if (width <= maxWidth && size <= maxHeight) {
      const box = { x: cx - width / 2 - 1, y: cy - size / 2 - 1, w: width + 2, h: size + 2 };
      if (overlaps(boxes, box)) return false;
      boxes.push(box);
      ctx.fillStyle = options.colour ?? COLOURS.label;
      ctx.fillText(text, cx, cy + size * 0.34);
      return true;
    }
    size -= 1;
  }
  return false;
}

function spaceFill(kind: string) {
  if (kind === 'amenity') return COLOURS.amenity;
  if (kind === 'circulation') return COLOURS.circulation;
  if (kind === 'service') return COLOURS.service;
  if (kind === 'suite') return COLOURS.suite;
  if (kind === 'outdoor') return COLOURS.outdoor;
  if (kind === 'core') return COLOURS.core;
  return COLOURS.room;
}

function drawDoor(
  ctx: CanvasRenderingContext2D,
  t: MapTransform,
  space: MapSpace,
  mini: boolean
) {
  const door = space.door;
  if (!door) return;
  const width = Math.max(3, door.width * t.scale);
  if (width < 3) return;
  const r = space.rect;
  let from: { x: number; z: number };
  let to: { x: number; z: number };
  if (door.wall === 'north' || door.wall === 'south') {
    const z = door.wall === 'north' ? r.z : rectBottom(r);
    from = { x: door.at - door.width / 2, z };
    to = { x: door.at + door.width / 2, z };
  } else {
    const x = door.wall === 'west' ? r.x : rectRight(r);
    from = { x, z: door.at - door.width / 2 };
    to = { x, z: door.at + door.width / 2 };
  }
  const a = t.toPx(from.x, from.z);
  const b = t.toPx(to.x, to.z);
  ctx.save();
  ctx.strokeStyle = COLOURS.lamp;
  ctx.lineWidth = mini ? 2 : 2.4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

function drawCore(ctx: CanvasRenderingContext2D, t: MapTransform, core: MapCore, mini: boolean) {
  const p = rectToPx(t, core.rect);
  if (p.w < 2 || p.h < 2) return;
  ctx.save();
  drawRoundRect(ctx, p.x, p.y, p.w, p.h, Math.min(3, p.w / 4));
  ctx.fillStyle = 'rgba(212, 175, 90, 0.14)';
  ctx.fill();
  ctx.strokeStyle = COLOURS.lamp;
  ctx.lineWidth = mini ? 1 : 1.3;
  ctx.stroke();

  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  if (core.kind === 'elevator') {
    ctx.strokeStyle = COLOURS.lampBright;
    ctx.lineWidth = mini ? 1 : 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x + p.w * 0.28, p.y + p.h * 0.28);
    ctx.lineTo(p.x + p.w * 0.72, p.y + p.h * 0.72);
    ctx.moveTo(p.x + p.w * 0.72, p.y + p.h * 0.28);
    ctx.lineTo(p.x + p.w * 0.28, p.y + p.h * 0.72);
    ctx.stroke();
  } else {
    const flights = Math.max(3, Math.floor(p.h / 6));
    ctx.strokeStyle = COLOURS.lampBright;
    ctx.lineWidth = 1;
    for (let i = 1; i < flights; i += 1) {
      const y = p.y + (p.h / flights) * i;
      ctx.beginPath();
      ctx.moveTo(p.x + p.w * 0.18, y);
      ctx.lineTo(p.x + p.w * 0.82, y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, p.y + p.h * 0.78);
    ctx.lineTo(cx, p.y + p.h * 0.22);
    ctx.moveTo(cx, p.y + p.h * 0.22);
    ctx.lineTo(cx - 2.5, p.y + p.h * 0.34);
    ctx.moveTo(cx, p.y + p.h * 0.22);
    ctx.lineTo(cx + 2.5, p.y + p.h * 0.34);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMarker(
  ctx: CanvasRenderingContext2D,
  point: { x: number; y: number },
  colour: string,
  yaw: number | undefined,
  pixelRatio: number,
  kind: 'player' | 'friend' | 'destination',
  label?: string
) {
  const dpr = Math.max(1, pixelRatio);
  ctx.save();
  ctx.translate(point.x, point.y);

  if (kind === 'destination') {
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#10140f';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -12 * dpr);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -15 * dpr, 4.5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -15 * dpr, 8 * dpr, 0, Math.PI * 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.2 * dpr;
    ctx.stroke();
  } else if (kind === 'player') {
    // Halo.
    ctx.fillStyle = 'rgba(57, 255, 136, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 12 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(yaw ?? 0);
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#08110a';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(0, 9 * dpr);
    ctx.lineTo(-6 * dpr, -7 * dpr);
    ctx.lineTo(0, -3.5 * dpr);
    ctx.lineTo(6 * dpr, -7 * dpr);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = colour;
    ctx.strokeStyle = '#071016';
    ctx.lineWidth = 1.8 * dpr;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.2 * dpr;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5 * dpr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  if (label && kind !== 'player') {
    ctx.save();
    ctx.font = `600 ${9 * dpr}px 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = colour;
    ctx.fillText(label, point.x, point.y - (kind === 'destination' ? 25 : 12) * dpr);
    ctx.restore();
  }
}

function drawScaleBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dpr: number
) {
  let metres = 10;
  while (metres > 1 && metres * scale > 110) metres /= 2;
  const width = metres * scale;
  ctx.save();
  ctx.fillStyle = COLOURS.lamp;
  ctx.strokeStyle = COLOURS.lamp;
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, width, 4);
  ctx.fillRect(x, y, width / 2, 4);
  ctx.font = `500 ${8 * dpr}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.fillStyle = COLOURS.soft;
  ctx.textAlign = 'center';
  ctx.fillText(`${metres} m`, x + width / 2, y + 15);
  ctx.restore();
}

function drawNorthArrow(ctx: CanvasRenderingContext2D, x: number, y: number, dpr: number) {
  ctx.save();
  ctx.fillStyle = COLOURS.label;
  ctx.strokeStyle = COLOURS.label;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - 10 * dpr);
  ctx.lineTo(x + 4.5 * dpr, y + 5 * dpr);
  ctx.lineTo(x, y + 2 * dpr);
  ctx.lineTo(x - 4.5 * dpr, y + 5 * dpr);
  ctx.closePath();
  ctx.fill();
  ctx.font = `700 ${7 * dpr}px 'JetBrains Mono', ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y + 14 * dpr);
  ctx.restore();
}

/**
 * Draw a scene. Returns the transform used for hit testing.
 */
export function drawBuildingMap(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawBuildingMapOptions
): MapTransform {
  const { scene, mode } = options;
  const dpr = Math.max(1, Math.min(3, options.pixelRatio ?? 1));
  const mini = mode === 'mini';
  const pan = options.pan ?? { x: 0, z: 0 };
  const transform = mapTransform(scene, width, height, options.zoom ?? 1, pan as never);
  const boxes: LabelBox[] = [];

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = COLOURS.background;
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Plates.
  for (const plate of scene.plates ?? [scene.plate]) {
    const p = rectToPx(transform, plate);
    ctx.fillStyle = COLOURS.plate;
    drawRoundRect(ctx, p.x, p.y, p.w, p.h, mini ? 2 : 4);
    ctx.fill();
    ctx.strokeStyle = COLOURS.plateEdge;
    ctx.lineWidth = mini ? 1 : 1.4;
    ctx.stroke();
  }

  // A subtle 10 m grid makes distances legible without visual noise.
  if (options.showGrid && !mini && transform.scale > 3) {
    const bounds = scene.bounds;
    ctx.save();
    ctx.strokeStyle = 'rgba(143, 161, 143, 0.10)';
    ctx.lineWidth = 0.6;
    const startX = Math.ceil(bounds.x / 10) * 10;
    const startZ = Math.ceil(bounds.z / 10) * 10;
    for (let x = startX; x <= bounds.x + bounds.w; x += 10) {
      const a = transform.toPx(x, bounds.z);
      const b = transform.toPx(x, bounds.z + bounds.d);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let z = startZ; z <= bounds.z + bounds.d; z += 10) {
      const a = transform.toPx(bounds.x, z);
      const b = transform.toPx(bounds.x + bounds.w, z);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Rooms.
  for (const space of scene.spaces ?? []) {
    const p = rectToPx(transform, space.rect);
    if (p.w < 1 || p.h < 1) continue;
    const selected =
      options.selectedSpaceId === space.id ||
      options.selectedSpaceId === space.spaceId ||
      (space.suiteNumber && options.selectedSuiteNumber === space.suiteNumber);
    ctx.fillStyle = spaceFill(space.kind);
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = selected ? COLOURS.lamp : COLOURS.edge;
    ctx.lineWidth = selected ? 2 : space.kind === 'suite' ? 1.2 : 0.9;
    ctx.strokeRect(p.x + 0.5, p.y + 0.5, Math.max(0, p.w - 1), Math.max(0, p.h - 1));
    if (selected) {
      ctx.save();
      ctx.fillStyle = 'rgba(212, 175, 90, 0.12)';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.restore();
    }
    if (space.access === 'private' && !mini) {
      ctx.save();
      ctx.fillStyle = 'rgba(92, 74, 53, 0.16)';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.restore();
    }
  }

  // Corridor centre line: reads as circulation at a glance.
  if (!mini) {
    ctx.save();
    ctx.strokeStyle = 'rgba(143, 161, 143, 0.18)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 7]);
    for (const space of scene.spaces ?? []) {
      if (space.kind !== 'circulation' || space.spaceId?.includes('elevator')) continue;
      const p = rectToPx(transform, space.rect);
      if (p.w < 40 || p.h < 24) continue;
      const horizontal = p.w >= p.h;
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(p.x + 8, p.y + p.h / 2);
        ctx.lineTo(p.x + p.w - 8, p.y + p.h / 2);
      } else {
        ctx.moveTo(p.x + p.w / 2, p.y + 8);
        ctx.lineTo(p.x + p.w / 2, p.y + p.h - 8);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Doors.
  for (const space of scene.spaces ?? []) drawDoor(ctx, transform, space, mini);

  // Cores.
  for (const core of scene.cores ?? []) drawCore(ctx, transform, core, mini);

  // Outer wall poché.
  ctx.save();
  ctx.strokeStyle = '#0a0d0a';
  ctx.lineWidth = Math.max(2, 0.45 * transform.scale);
  for (const plate of scene.plates ?? [scene.plate]) {
    const p = rectToPx(transform, plate);
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  }
  ctx.restore();

  // Route for this floor.
  const routePoints = options.route?.pointsByLevel?.[scene.level] ?? [];
  if (routePoints.length > 1) {
    const pts = routePoints.map((point) => transform.toPx(point.x, point.z));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = COLOURS.routeShadow;
    ctx.lineWidth = (mini ? 7 : 9) * dpr;
    ctx.beginPath();
    pts.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
    ctx.stroke();
    ctx.strokeStyle = COLOURS.route;
    ctx.lineWidth = (mini ? 2 : 2.6) * dpr;
    ctx.beginPath();
    pts.forEach((point, index) => (index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
    ctx.stroke();
    // Direction ticks every few segments.
    if (!mini) {
      ctx.fillStyle = COLOURS.route;
      for (let i = 1; i < pts.length - 1; i += 2) {
        const point = pts[i];
        ctx.beginPath();
        ctx.arc(point.x, point.y, 2.2 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Room labels.
  ctx.textAlign = 'center';
  for (const space of scene.spaces ?? []) {
    const p = rectToPx(transform, space.rect);
    if (space.kind === 'suite' || space.suiteNumber) {
      const number = space.suiteNumber ?? space.name.replace(/Suite\s*/i, '').replace(' entry', '');
      ctx.fillStyle = COLOURS.label;
      fitLabel(ctx, boxes, number, p.x + p.w / 2, p.y + p.h / 2, p.w - 3, p.h - 2, {
        weight: 700,
        size: Math.min(11, Math.max(7, Math.floor(p.h * 0.66))),
        mono: true,
        colour: COLOURS.label,
      });
      continue;
    }
    if (space.kind === 'core') continue;
    if (p.w < (mini ? 46 : 30) || p.h < (mini ? 20 : 13)) continue;
    // Full names first, then the short form, then the leading word. Narrow
    // rooms such as Reception (4.4 m) still get a readable label instead of
    // disappearing from the plan at fit-to-screen zoom.
    const full = space.name;
    const compact = compactLabel(space.name);
    const candidates = mini ? [compact] : [full, compact, full.split(' ')[0]];
    for (const label of candidates) {
      const drawn = fitLabel(ctx, boxes, label, p.x + p.w / 2, p.y + p.h / 2, p.w - 6, p.h - 4, {
        weight: 600,
        size: mini
          ? Math.min(9, Math.max(6, Math.floor(p.h * 0.25)))
          : Math.min(12, Math.max(7, Math.floor(p.h * 0.2))),
        colour: space.access === 'staff' ? COLOURS.soft : COLOURS.label,
      });
      if (drawn) break;
    }
  }

  // Destination marker for this floor.
  if (
    options.destination &&
    Number.isFinite(options.destination.x) &&
    Number.isFinite(options.destination.z) &&
    (options.route?.level === undefined || options.route?.level === scene.level)
  ) {
    const point = transform.toPx(options.destination.x, options.destination.z);
    drawMarker(ctx, point, COLOURS.lampBright, 0, dpr, 'destination', mini ? undefined : options.destination.label);
  }

  // Friends.
  for (const friend of options.friends ?? []) {
    const point = transform.toPx(friend.x, friend.z);
    drawMarker(ctx, point, COLOURS.friend, friend.yaw, dpr, 'friend', mini ? undefined : friend.label);
  }

  // Player marker last, always visible.
  if (options.player && Number.isFinite(options.player.x) && Number.isFinite(options.player.z)) {
    const point = transform.toPx(options.player.x, options.player.z);
    drawMarker(ctx, point, COLOURS.player, options.player.yaw, dpr, 'player');
  }

  if (!mini) {
    // Frame furniture.
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 90, 0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, width - 16, height - 16);
    ctx.restore();

    drawNorthArrow(ctx, width - 22 * dpr, 28 * dpr, dpr);
    drawScaleBar(ctx, width - 142 * dpr, height - 28 * dpr, transform.scale, dpr);

    ctx.textAlign = 'left';
    // A short (handheld) frame has no room for a title block over the plan, so
    // the designation lives in the sheet header there. A tall frame keeps the
    // usual bottom-left caption.
    const captionTop = height / dpr < 470;
    const levelBaseline = height - 38 * dpr;
    const labelBaseline = height - 22 * dpr;
    ctx.fillStyle = COLOURS.lamp;
    ctx.font = `700 ${10 * dpr}px 'JetBrains Mono', ui-monospace, monospace`;
    // The roof reads R; the other storeys keep their number.
    if (captionTop) {
      ctx.textAlign = 'left';
      return transform;
    }
    ctx.fillText(`LEVEL ${scene.level === 9 ? 'R' : scene.level === 1 ? 'L' : scene.level}`, 18 * dpr, levelBaseline);
    ctx.fillStyle = COLOURS.soft;
    ctx.font = `600 ${9 * dpr}px 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif`;
    // One short line on the left; the plate note sits on the right at the same
    // baseline, so the two texts cannot collide at any font size.
    let caption = scene.level === 9 ? 'ROOF' : scene.label.toUpperCase();
    if (caption.length > 30) caption = `${caption.slice(0, 29).trimEnd()}…`;
    ctx.fillText(caption, 18 * dpr, labelBaseline);
    ctx.font = `400 ${8 * dpr}px 'JetBrains Mono', ui-monospace, monospace`;
    // Right-aligned on the caption baseline, so a long level name can never sit
    // on top of this line at any font size.
    ctx.textAlign = 'right';
    ctx.fillText(
      scene.kind === 'suite'
        ? 'SUITE PLAN · 14 × 14 m'
        : scene.kind === 'interior'
          ? 'INTERIOR PLAN · PORTAL ROOM'
          : `${scene.plates.length > 1 ? `${scene.plates.length} PLATES` : 'PLATE'} · CLG ${(scene as unknown as { height?: number }).height?.toFixed(2) ?? '—'} m`,
      width - 18 * dpr,
      labelBaseline
    );
    ctx.textAlign = 'left';
  }

  return transform;
}

function compactLabel(name: string) {
  return name
    .replace(' & Check-in', '')
    .replace(' & Concierge', '')
    .replace('Elevator Lobby', 'Lift Lobby')
    .replace('Restrooms', 'WC');
}

/** Hit test a click in CSS pixels against the scene's rooms. */
export function hitTestBuildingMap(
  transform: MapTransform,
  scene: MapScene,
  px: number,
  py: number,
  padMetres = 0.4
): MapSpace | null {
  const point = transform.toMetres(px, py);
  let best: MapSpace | null = null;
  let bestArea = Infinity;
  for (const space of scene.spaces ?? []) {
    const r = space.rect;
    if (
      point.x >= r.x - padMetres &&
      point.x <= rectRight(r) + padMetres &&
      point.z >= r.z - padMetres &&
      point.z <= rectBottom(r) + padMetres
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
