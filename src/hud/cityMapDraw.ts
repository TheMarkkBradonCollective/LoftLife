import {
  CITY_LAYOUT,
  DIAGONAL_LETTERS,
  ordinalStreet,
  uzToWorldX,
} from '../game/cityLayout';
import { TRANSIT_LINES } from '../../shared/transit-lines.mjs';
import { LEVEL_LOBBY, levelByNumber, levelPlates } from '../../shared/resort-architecture.mjs';
import { buildingRectToWorld } from '../../shared/meridian-parcel.mjs';

/** The Meridian's ground-floor plates in world space, from the plan and the parcel. */
const MERIDIAN_FOOTPRINT = (levelPlates(levelByNumber(LEVEL_LOBBY)) as { x: number; z: number; w: number; d: number }[]).map(
  (plate) => buildingRectToWorld(plate) as { x: number; z: number; w: number; d: number }
);

export interface MapPose {
  x: number;
  z: number;
  yaw: number;
}

interface DrawOptions {
  mode: 'mini' | 'full';
  pose: MapPose;
  /** Canvas pixels per CSS pixel, so labels stay readable on a phone. */
  pixelRatio?: number;
  /**
   * Minmap zoom: 1 shows 168 m across the player, 2 shows 84 m. Only the mini
   * view zooms; the full city map always fits the whole street grid.
   */
  zoom?: number;
}

const LANDMARKS = [
  { label: 'HOTEL', color: '#f472b6', x: CITY_LAYOUT.hotelCenter.x, z: CITY_LAYOUT.hotelCenter.z },
  { label: 'AIRPORT', color: '#7dd3fc', x: CITY_LAYOUT.airportCenter.x, z: CITY_LAYOUT.airportCenter.z },
  { label: 'THREADS', color: '#fbbf24', x: CITY_LAYOUT.clothingStoreCenter.x, z: CITY_LAYOUT.clothingStoreCenter.z },
  { label: 'SALON', color: '#f9a8d4', x: CITY_LAYOUT.salonPos.x, z: CITY_LAYOUT.salonPos.z },
] as const;

/**
 * Draw the generated street grid in world metres, so the diagonal A–Z avenues
 * match the city the player is walking through.
 */
export function drawCityMap(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: DrawOptions
): void {
  const { mode, pose } = options;
  const dpr = options.pixelRatio ?? 1;
  const {
    uLines,
    zLines,
    uIsMajor,
    zIsMajor,
    uClasses,
    zClasses,
    blocks,
    bounds,
    metroLineZ,
    districts,
  } = CITY_LAYOUT;

  const minX = Math.min(uzToWorldX(bounds.uMin, bounds.zMin), uzToWorldX(bounds.uMin, bounds.zMax));
  const maxX = Math.max(uzToWorldX(bounds.uMax, bounds.zMin), uzToWorldX(bounds.uMax, bounds.zMax));
  const minZ = bounds.zMin;
  const maxZ = bounds.zMax;

  const pad = mode === 'mini' ? 8 * dpr : 36 * dpr;
  let viewMinX = minX;
  let viewMaxX = maxX;
  let viewMinZ = minZ;
  let viewMaxZ = maxZ;
  if (mode === 'mini') {
    const zoom = Math.max(0.6, Math.min(4, Number(options.zoom) || 1));
    const metersAcross = 168 / zoom;
    const halfX = metersAcross / 2;
    const halfZ = (metersAcross * height) / (2 * Math.max(1, width));
    viewMinX = pose.x - halfX;
    viewMaxX = pose.x + halfX;
    viewMinZ = pose.z - halfZ;
    viewMaxZ = pose.z + halfZ;
  }

  const scale = Math.min(
    (width - pad * 2) / Math.max(1, viewMaxX - viewMinX),
    (height - pad * 2) / Math.max(1, viewMaxZ - viewMinZ)
  );
  const offsetX = pad + (width - pad * 2 - (viewMaxX - viewMinX) * scale) / 2;
  const offsetY = pad + (height - pad * 2 - (viewMaxZ - viewMinZ) * scale) / 2;
  const toPx = (wx: number, wz: number): [number, number] => [
    offsetX + (wx - viewMinX) * scale,
    offsetY + (wz - viewMinZ) * scale,
  ];
  const visible = (wx: number, wz: number, margin = 24) => {
    const [px, py] = toPx(wx, wz);
    return px >= -margin && py >= -margin && px <= width + margin && py <= height + margin;
  };

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#16130f';
  ctx.fillRect(0, 0, width, height);

  const districtById = new Map(districts.map((district) => [district.id, district]));
  for (const block of blocks) {
    const corners: [number, number][] = [
      [uzToWorldX(block.uMin, block.zMin), block.zMin],
      [uzToWorldX(block.uMax, block.zMin), block.zMin],
      [uzToWorldX(block.uMax, block.zMax), block.zMax],
      [uzToWorldX(block.uMin, block.zMax), block.zMax],
    ];
    if (!corners.some(([wx, wz]) => visible(wx, wz, 40))) continue;
    const district = districtById.get(block.district);
    ctx.beginPath();
    corners.forEach(([wx, wz], index) => {
      const [px, py] = toPx(wx, wz);
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle =
      block.kind === 'park'
        ? '#1c4a2c'
        : block.kind === 'loft_hotel'
          ? '#214232'
          : block.kind === 'airport'
            ? '#1a4158'
            : block.kind === 'clothing_store'
              ? '#4a3a1c'
              : block.kind === 'loft_plaza' || block.kind === 'plaza'
                ? '#2c4030'
                : (district?.color ?? '#18211c');
    ctx.fill();
  }

  const road = (major: boolean, boulevard: boolean) => {
    ctx.lineWidth = (boulevard ? 4.2 : major ? 2.2 : 1.15) * dpr;
    ctx.strokeStyle = boulevard
      ? 'rgba(244, 114, 182, 0.95)'
      : major
        ? 'rgba(248, 249, 255, 0.72)'
        : 'rgba(183, 171, 156, 0.4)';
  };

  const campus = CITY_LAYOUT.airportCampus;
  const paintUz = (corners: Array<[number, number]>, fill: string) => {
    ctx.beginPath();
    corners.forEach(([u, z], index) => {
      const [px, py] = toPx(uzToWorldX(u, z), z);
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  paintUz(
    [
      [campus.u0, campus.z0],
      [campus.u1, campus.z0],
      [campus.u1, campus.z1],
      [campus.u0, campus.z1],
    ],
    '#163246'
  );
  paintUz(
    [
      [campus.runway.u0, campus.runway.z - campus.runway.half],
      [campus.runway.u1, campus.runway.z - campus.runway.half],
      [campus.runway.u1, campus.runway.z + campus.runway.half],
      [campus.runway.u0, campus.runway.z + campus.runway.half],
    ],
    '#2c3238'
  );
  paintUz(
    [
      [campus.terminal.u0, campus.terminal.z0],
      [campus.terminal.u1, campus.terminal.z0],
      [campus.terminal.u1, campus.terminal.z1],
      [campus.terminal.u0, campus.terminal.z1],
    ],
    '#3d4c56'
  );

  const streetSouth = zLines[zLines.length - 1];
  for (let i = 0; i < uLines.length; i += 1) {
    const top = toPx(uzToWorldX(uLines[i], bounds.zMin), bounds.zMin);
    const bot = toPx(uzToWorldX(uLines[i], streetSouth), streetSouth);
    road(uIsMajor[i], uClasses[i] === 'boulevard');
    ctx.beginPath();
    ctx.moveTo(top[0], top[1]);
    ctx.lineTo(bot[0], bot[1]);
    ctx.stroke();
  }
  for (let j = 0; j < zLines.length; j += 1) {
    const left = toPx(uzToWorldX(bounds.uMin, zLines[j]), zLines[j]);
    const right = toPx(uzToWorldX(bounds.uMax, zLines[j]), zLines[j]);
    road(zIsMajor[j], false);
    if (j === 14) {
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.9)';
    }
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    ctx.lineTo(right[0], right[1]);
    ctx.stroke();
  }

  // The Meridian precinct covers its retired streets; the building's real
  // ground-floor footprint is drawn on it from the same data as the exterior.
  const mp = CITY_LAYOUT.meridianPrecinct;
  paintUz(
    [
      [mp.uMin, mp.zMin],
      [mp.uMax, mp.zMin],
      [mp.uMax, mp.zMax],
      [mp.uMin, mp.zMax],
    ],
    'rgb(42, 58, 48)'
  );
  ctx.fillStyle = 'rgb(201, 164, 106)';
  for (const plate of MERIDIAN_FOOTPRINT) {
    const [ax, ay] = toPx(plate.x, plate.z);
    const [bx, by] = toPx(plate.x + plate.w, plate.z + plate.d);
    ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
  }

  const railA = toPx(uzToWorldX(bounds.uMin, metroLineZ), metroLineZ);
  const railB = toPx(uzToWorldX(bounds.uMax, metroLineZ), metroLineZ);
  ctx.save();
  ctx.setLineDash([5 * dpr, 4 * dpr]);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6 * dpr;
  ctx.beginPath();
  ctx.moveTo(railA[0], railA[1]);
  ctx.lineTo(railB[0], railB[1]);
  ctx.stroke();
  ctx.restore();

  const labelSize = (mode === 'mini' ? 9 : 11) * dpr;
  ctx.font = `600 ${labelSize}px 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const labelEvery = mode === 'mini' ? 2 : 1;
  for (let i = 0; i < DIAGONAL_LETTERS.length; i += labelEvery) {
    if (mode === 'mini' && !uIsMajor[i] && i !== 12) continue;
    const anchorZ = mode === 'mini' ? pose.z : bounds.zMin;
    const [px, py] = toPx(uzToWorldX(uLines[i], anchorZ), anchorZ);
    if (px < 10 * dpr || px > width - 10 * dpr) continue;
    ctx.fillStyle = i === 12 ? '#fce7f3' : 'rgba(248, 249, 255, 0.9)';
    const labelY = mode === 'mini' ? Math.min(height - 22 * dpr, Math.max(12 * dpr, py - 8 * dpr)) : Math.max(14 * dpr, py - 6 * dpr);
    ctx.fillText(DIAGONAL_LETTERS[i], px, labelY);
  }
  ctx.textAlign = 'left';
  for (let j = 0; j < zLines.length; j += 1) {
    if (mode === 'mini' && !zIsMajor[j]) continue;
    if (mode === 'full' && !zIsMajor[j] && j % 2 !== 0) continue;
    const [px, py] = toPx(viewMinX, zLines[j]);
    if (py < 10 * dpr || py > height - 6 * dpr) continue;
    ctx.fillStyle = j === 14 ? '#fce7f3' : 'rgba(237, 233, 254, 0.82)';
    ctx.fillText(ordinalStreet(j + 1).replace(' St', ''), 4 * dpr, py - 2);
  }

  for (const line of TRANSIT_LINES) {
    for (const stop of line.stops) {
      if (!visible(stop.x, stop.z, 8)) continue;
      const [px, py] = toPx(stop.x, stop.z);
      ctx.fillStyle = line.kind === 'rail' ? '#38bdf8' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(px, py, (line.kind === 'rail' ? 3.2 : 2.4) * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const placedLabels: { x: number; y: number }[] = [];
  for (const landmark of LANDMARKS) {
    if (!visible(landmark.x, landmark.z, 12)) continue;
    const [px, py] = toPx(landmark.x, landmark.z);
    ctx.fillStyle = landmark.color;
    ctx.beginPath();
    ctx.arc(px, py, (mode === 'mini' ? 3.4 : 5) * dpr, 0, Math.PI * 2);
    ctx.fill();
    if (mode === 'full') {
      ctx.font = `700 ${10 * dpr}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillStyle = '#f8f9ff';
      ctx.textAlign = 'left';
      let labelX = px + 7 * dpr;
      let labelY = py + 3 * dpr;
      for (const placed of placedLabels) {
        if (Math.abs(labelX - placed.x) < 78 * dpr && Math.abs(labelY - placed.y) < 14 * dpr) {
          labelY = placed.y + 14 * dpr;
        }
      }
      placedLabels.push({ x: labelX, y: labelY });
      ctx.fillText(landmark.label, labelX, labelY);
    }
  }

  const [px, py] = toPx(pose.x, pose.z);
  ctx.save();
  ctx.translate(px, py);
  // yaw 0 faces +Z, which is down on this map. Positive yaw turns toward +X.
  ctx.rotate(pose.yaw);
  ctx.fillStyle = '#f472b6';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 * dpr;
  ctx.beginPath();
  ctx.moveTo(0, 8 * dpr);
  ctx.lineTo(-5.5 * dpr, -6 * dpr);
  ctx.lineTo(0, -2.5 * dpr);
  ctx.lineTo(5.5 * dpr, -6 * dpr);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (mode === 'full') {
    ctx.fillStyle = 'rgba(214, 224, 214, 0.8)';
    ctx.font = `600 ${10 * dpr}px ui-monospace, monospace`;
    ctx.textAlign = 'left';
    ctx.fillText('N ↑  ·  streets match the city', pad, height - 10 * dpr);
  }
}
