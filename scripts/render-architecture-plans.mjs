#!/usr/bin/env node
/**
 * LoftLife architectural drawing generator.
 *
 * Emits original black-and-white presentation drawings straight from
 * shared/hotel-architecture.mjs, the same data the game map and the tests use:
 *
 *   docs/architecture/A-00..A-09.svg      one complete plan per level (B1..L9)
 *   docs/architecture/rooms/A-<number>.svg one plan per suite (281)
 *   docs/architecture/A-10-overview.svg   building section / stack
 *   docs/architecture/A-11-directory.svg  numbering schedule
 *
 * No dependencies, no canvas, no external plans. Everything is metre-accurate
 * string SVG generated from the shared rectangles.
 *
 *   node scripts/render-architecture-plans.mjs
 */

import { mkdirSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  LEVELS,
  CORES,
  ESCALATORS,
  BUILDING_BOUNDS,
  BUILDING_HEIGHT,
  BUILDING_NAME,
  levelArea,
  levelBounds,
  levelPlates,
  levelSpaces,
  roomPlanFor,
  roomSchedule,
  buildingSummary,
  drawingIdForLevel,
  validateArchitecture,
} from '../shared/hotel-architecture.mjs';
import {
  HOTEL_FLOORS,
  ROOM_SLOTS_PER_FLOOR,
  roomRangeLabel,
  roomsOnFloor,
  roomNumberForSlot,
} from '../shared/hotel-layout.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'docs', 'architecture');
const ROOM_DIR = join(OUT_DIR, 'rooms');

/* ───────────────────────────── palette ───────────────────────────── */

const INK = '#000';
const INK_SOFT = '#1a1a1a';
const MID = '#555';
const SOFT = '#777';
const FAINT = '#999';
const HAIR = '#bbb';
const GRID = '#ddd';
const PAPER = '#fff';
const FILL_OUTDOOR = '#f2f2f2';
const FILL_SERVICE = '#eee';
const FILL_CIRC = '#fafafa';
const FILL_CORE = '#ddd';
const FILL_SUITE = '#f5f5f5';
const FILL_AMENITY = '#fff';

const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "'Courier New', Courier, monospace";

/* ───────────────────────────── helpers ───────────────────────────── */

const n = (value) => (Math.round(Number(value) * 100) / 100).toString();
const esc = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function text(x, y, content, opts = {}) {
  const {
    size = 12,
    anchor = 'start',
    weight = 400,
    fill = INK,
    family = FONT,
    rotate = 0,
    letter = 0,
    opacity = 1,
  } = opts;
  const transform = rotate ? ` transform="rotate(${n(rotate)} ${n(x)} ${n(y)})"` : '';
  const spacing = letter ? ` letter-spacing="${n(letter)}"` : '';
  return `<text x="${n(x)}" y="${n(y)}" font-family="${family}" font-size="${n(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${spacing}${transform} opacity="${n(opacity)}">${esc(content)}</text>`;
}

function line(x1, y1, x2, y2, opts = {}) {
  const { stroke = INK, width = 1, dash = null, opacity = 1 } = opts;
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${n(width)}"${dashAttr} opacity="${n(opacity)}"/>`;
}

function rect(x, y, w, h, opts = {}) {
  const { fill = 'none', stroke = 'none', width = 1, dash = null, opacity = 1 } = opts;
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}" fill="${fill}" stroke="${stroke}" stroke-width="${n(width)}"${dashAttr} opacity="${n(opacity)}"/>`;
}

function path(d, opts = {}) {
  const { fill = 'none', stroke = INK, width = 1, dash = null } = opts;
  const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${n(width)}"${dashAttr}/>`;
}

function circle(cx, cy, r, opts = {}) {
  const { fill = 'none', stroke = INK, width = 1 } = opts;
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${n(width)}"/>`;
}

/** Metre-space projector: world (x, z) -> sheet (px, px), z increasing south. */
function projector(plate, box, padM = 6) {
  const minX = plate.x - padM;
  const maxX = plate.x + plate.w + padM;
  const minZ = plate.z - padM;
  const maxZ = plate.z + plate.d + padM;
  const s = Math.min(box.w / (maxX - minX), box.h / (maxZ - minZ));
  const ox = box.x + (box.w - (maxX - minX) * s) / 2;
  const oy = box.y + (box.h - (maxZ - minZ) * s) / 2;
  return {
    s,
    minX,
    minZ,
    X: (x) => ox + (x - minX) * s,
    Z: (z) => oy + (z - minZ) * s,
  };
}

/** Drawing tag for a level: B1 for the basement, L1..L9 above grade. */
function levelTag(level) {
  return level.label ?? (level.number === 0 ? 'B1' : `L${level.number}`);
}

/** Sheet number inside the set: one sheet per level plus overview and schedule. */
const SHEET_COUNT = 13;
const OVERVIEW_ID = 'A-10';
const DIRECTORY_ID = 'A-11';

/** Label placement that refuses to overprint an earlier label. */
function labelEngine() {
  const placed = [];
  return {
    tryPlace(cx, cy, content, size, opts = {}) {
      const width = String(content).length * size * 0.56;
      const height = size * 1.15;
      let y = cy;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const box = {
          x0: cx - width / 2,
          x1: cx + width / 2,
          y0: y - height * 0.8,
          y1: y + height * 0.25,
        };
        const hit = placed.some(
          (p) => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0
        );
        if (!hit) {
          placed.push(box);
          return text(cx, y, content, { size, anchor: 'middle', ...opts });
        }
        y += height + 2;
      }
      return '';
    },
  };
}

/** A door: erase the wall over the opening, draw jambs, leaf and swing arc. */
function doorMark(out, p, wall, at, width, coord, opts = {}) {
  const { swing = 1, label = null } = opts;
  const w = width * p.s;
  if (wall === 'north' || wall === 'south') {
    const zc = p.Z(coord);
    const x1 = p.X(at - width / 2);
    const x2 = p.X(at + width / 2);
    const dir = wall === 'north' ? 1 : -1;
    out.push(rect(x1 - 1, zc - 6, x2 - x1 + 2, 12, { fill: PAPER }));
    out.push(line(x1, zc - 4, x1, zc + 4, { stroke: HAIR, width: 1 }));
    out.push(line(x2, zc - 4, x2, zc + 4, { stroke: HAIR, width: 1 }));
    const hy = zc + dir * w;
    out.push(line(x1, zc, x1, hy, { stroke: INK, width: 1.6 }));
    out.push(
      path(`M ${n(x1)} ${n(hy)} A ${n(w)} ${n(w)} 0 0 ${dir > 0 ? 0 : 1} ${n(x2)} ${n(zc)}`, {
        stroke: SOFT,
        width: 1,
        dash: '3 3',
      })
    );
    if (label) out.push(text((x1 + x2) / 2, zc + (dir > 0 ? w + 10 : -w - 4), label, { size: 8, anchor: 'middle', fill: SOFT }));
    return;
  }
  const xc = p.X(coord);
  const y1 = p.Z(at - width / 2);
  const y2 = p.Z(at + width / 2);
  const dir = wall === 'west' ? 1 : -1;
  out.push(rect(xc - 6, y1 - 1, 12, y2 - y1 + 2, { fill: PAPER }));
  out.push(line(xc - 4, y1, xc + 4, y1, { stroke: HAIR, width: 1 }));
  out.push(line(xc - 4, y2, xc + 4, y2, { stroke: HAIR, width: 1 }));
  const hx = xc + dir * w;
  out.push(line(xc, y1, hx, y1, { stroke: INK, width: 1.6 }));
  out.push(
    path(`M ${n(hx)} ${n(y1)} A ${n(w)} ${n(w)} 0 0 ${dir > 0 ? 1 : 0} ${n(xc)} ${n(y2)}`, {
      stroke: SOFT,
      width: 1,
      dash: '3 3',
    })
  );
}

/** Glazed band along a wall: two rails + mullions. */
function glazing(out, p, wall, from, to, coord) {
  const a = wall === 'north' || wall === 'south' ? p.X(from) : p.Z(from);
  const b = wall === 'north' || wall === 'south' ? p.X(to) : p.Z(to);
  const c = wall === 'north' || wall === 'south' ? p.Z(coord) : p.X(coord);
  if (wall === 'north' || wall === 'south') {
    out.push(line(a, c - 2.2, b, c - 2.2, { stroke: INK, width: 1 }));
    out.push(line(a, c + 2.2, b, c + 2.2, { stroke: INK, width: 1 }));
    for (let x = from; x <= to + 0.01; x += 2) {
      out.push(line(p.X(x), c - 2.6, p.X(x), c + 2.6, { stroke: MID, width: 0.9 }));
    }
  } else {
    out.push(line(c - 2.2, a, c - 2.2, b, { stroke: INK, width: 1 }));
    out.push(line(c + 2.2, a, c + 2.2, b, { stroke: INK, width: 1 }));
    for (let z = from; z <= to + 0.01; z += 2) {
      out.push(line(c - 2.6, p.Z(z), c + 2.6, p.Z(z), { stroke: MID, width: 0.9 }));
    }
  }
}

/** Stair symbol: treads plus a direction arrow. */
function stairSymbol(out, p, r, label = 'STAIR') {
  const x0 = p.X(r.x);
  const y0 = p.Z(r.z);
  const x1 = p.X(r.x + r.w);
  const y1 = p.Z(r.z + r.d);
  const horizontal = r.w >= r.d;
  out.push(rect(x0, y0, x1 - x0, y1 - y0, { fill: FILL_CORE, stroke: INK, width: 1.6 }));
  if (horizontal) {
    const treads = Math.max(5, Math.round(r.w / 0.28));
    for (let i = 1; i < treads; i += 1) {
      const x = x0 + ((x1 - x0) * i) / treads;
      out.push(line(x, y0 + 2, x, y1 - 2, { stroke: MID, width: 0.7 }));
    }
    const midY = (y0 + y1) / 2;
    out.push(line(x0 + 4, midY, x1 - 4, midY, { stroke: INK, width: 1.2 }));
    out.push(path(`M ${n(x1 - 4)} ${n(midY)} l -6 -3 l 0 6 z`, { fill: INK, stroke: INK, width: 0.5 }));
    if (x1 - x0 > 46) out.push(text((x0 + x1) / 2, midY - 6, 'UP', { size: 7, anchor: 'middle', fill: MID }));
  } else {
    const treads = Math.max(5, Math.round(r.d / 0.28));
    for (let i = 1; i < treads; i += 1) {
      const y = y0 + ((y1 - y0) * i) / treads;
      out.push(line(x0 + 2, y, x1 - 2, y, { stroke: MID, width: 0.7 }));
    }
    const midX = (x0 + x1) / 2;
    out.push(line(midX, y0 + 4, midX, y1 - 4, { stroke: INK, width: 1.2 }));
    out.push(path(`M ${n(midX)} ${n(y1 - 4)} l -3 -6 l 6 0 z`, { fill: INK, stroke: INK, width: 0.5 }));
    if (y1 - y0 > 46) out.push(text(midX + 7, (y0 + y1) / 2, 'UP', { size: 7, fill: MID, rotate: -90 }));
  }
  if (label) out.push(text((x0 + x1) / 2, y1 + 11, label, { size: 7.5, anchor: 'middle', fill: MID }));
}

/** Lift symbol: car outline with the standard cross. */
function liftSymbol(out, p, r, label = 'LIFT') {
  const x0 = p.X(r.x);
  const y0 = p.Z(r.z);
  const x1 = p.X(r.x + r.w);
  const y1 = p.Z(r.z + r.d);
  out.push(rect(x0, y0, x1 - x0, y1 - y0, { fill: FILL_CORE, stroke: INK, width: 1.8 }));
  out.push(line(x0 + 2, y0 + 2, x1 - 2, y1 - 2, { stroke: INK, width: 1 }));
  out.push(line(x1 - 2, y0 + 2, x0 + 2, y1 - 2, { stroke: INK, width: 1 }));
  if (label) out.push(text((x0 + x1) / 2, y1 + 11, label, { size: 7.5, anchor: 'middle', fill: MID }));
}

/** Overall dimension line with ticks and a metre value. */
function dimension(out, p, axis, atCoord, from, to, label, opts = {}) {
  const { offset = 0, flip = 1 } = opts;
  if (axis === 'x') {
    const y = p.Z(atCoord) + offset;
    const x1 = p.X(from);
    const x2 = p.X(to);
    out.push(line(x1, y, x2, y, { stroke: MID, width: 0.9 }));
    for (const x of [x1, x2]) {
      out.push(line(x, y - 4, x, y + 4, { stroke: MID, width: 0.9 }));
      out.push(line(x, y - flip * 4, x, y - flip * 9, { stroke: HAIR, width: 0.6 }));
    }
    out.push(text((x1 + x2) / 2, y - 5, label, { size: 8.5, anchor: 'middle', fill: INK_SOFT }));
  } else {
    const x = p.X(atCoord) + offset;
    const y1 = p.Z(from);
    const y2 = p.Z(to);
    out.push(line(x, y1, x, y2, { stroke: MID, width: 0.9 }));
    for (const y of [y1, y2]) {
      out.push(line(x - 4, y, x + 4, y, { stroke: MID, width: 0.9 }));
      out.push(line(x - flip * 4, y, x - flip * 9, y, { stroke: HAIR, width: 0.6 }));
    }
    out.push(
      text(x - 5, (y1 + y2) / 2, label, { size: 8.5, anchor: 'middle', fill: INK_SOFT, rotate: -90 })
    );
  }
}

/** 0-5-10 m bar plus a real-world scale note. */
function scaleBar(out, x, y, p) {
  const unit = 5 * p.s;
  out.push(rect(x, y, unit, 8, { fill: PAPER, stroke: INK, width: 1 }));
  out.push(rect(x + unit, y, unit, 8, { fill: INK, stroke: INK, width: 1 }));
  out.push(text(x, y + 20, '0', { size: 8, anchor: 'middle', fill: MID }));
  out.push(text(x + unit, y + 20, '5', { size: 8, anchor: 'middle', fill: MID }));
  out.push(text(x + unit * 2, y + 20, '10 m', { size: 8, anchor: 'middle', fill: MID }));
}

function northArrow(out, cx, cy, r = 16) {
  out.push(circle(cx, cy, r, { stroke: INK, width: 1.2 }));
  out.push(path(`M ${n(cx)} ${n(cy - r + 2)} L ${n(cx + r * 0.46)} ${n(cy + r * 0.36)} L ${n(cx)} ${n(cy + r * 0.12)} L ${n(cx - r * 0.46)} ${n(cy + r * 0.36)} Z`, { fill: INK, stroke: INK, width: 0.6 }));
  out.push(text(cx, cy - r - 6, 'N', { size: 9, anchor: 'middle', weight: 700 }));
}

/* ───────────────────────────── sheet furniture ───────────────────────────── */

function sheetHeader(out, { title, subtitle, drawingId, sheet }) {
  out.push(rect(40, 34, 1520, 66, { fill: PAPER, stroke: INK, width: 1.2 }));
  out.push(line(40, 66, 1560, 66, { stroke: INK, width: 0.8 }));
  out.push(text(58, 56, `LOFTLIFE · ${BUILDING_NAME.toUpperCase()}`, { size: 12.5, weight: 700, letter: 1.4 }));
  out.push(text(58, 84, 'CONTEMPORARY CITY RESORT · ARCHITECTURAL DRAWING SET', { size: 8.5, fill: MID, letter: 1.1 }));
  out.push(text(1542, 55, drawingId, { size: 17, anchor: 'end', weight: 700, family: MONO }));
  out.push(text(1542, 82, sheet, { size: 8.5, anchor: 'end', fill: MID, family: MONO }));
  out.push(text(1542, 24, title, { size: 10.5, anchor: 'end', weight: 700 }));
  out.push(text(1542, 12, subtitle, { size: 8, anchor: 'end', fill: MID }));
}

function titleBlock(out, { drawingId, title, subtitle, scale, area, extra = [], sheet }) {
  const x = 1118;
  const y = 800;
  const w = 442;
  const h = 246;
  out.push(rect(x, y, w, h, { fill: PAPER, stroke: INK, width: 1.6 }));
  out.push(line(x, y + 34, x + w, y + 34, { stroke: INK, width: 0.9 }));
  out.push(line(x, y + 74, x + w, y + 74, { stroke: INK, width: 0.9 }));
  out.push(line(x, y + 166, x + w, y + 166, { stroke: INK, width: 0.9 }));
  out.push(line(x + 96, y + 74, x + 96, y + 166, { stroke: INK, width: 0.9 }));
  out.push(text(x + 14, y + 23, 'LOFTLIFE', { size: 13, weight: 700, letter: 2 }));
  out.push(text(x + w - 14, y + 23, BUILDING_NAME.toUpperCase(), { size: 8.5, anchor: 'end', fill: MID, letter: 0.8 }));
  out.push(text(x + 14, y + 53, 'DRAWING', { size: 7.5, fill: MID, letter: 0.9 }));
  out.push(text(x + 14, y + 68, title, { size: 11.5, weight: 700 }));
  out.push(text(x + 14, y + 92, 'DRAWING No.', { size: 7.5, fill: MID, letter: 0.9 }));
  out.push(text(x + 14, y + 122, drawingId, { size: 24, weight: 700, family: MONO }));

  const rows = [
    ['SCALE', scale],
    ['GROSS AREA', area],
    ['SHEET', sheet],
    ...extra,
  ];
  rows.slice(0, 3).forEach(([k, v], i) => {
    out.push(text(x + 110, y + 92 + i * 24, k, { size: 7.5, fill: MID }));
    out.push(text(x + 190, y + 92 + i * 24, v, { size: 9, weight: 600 }));
  });
  out.push(text(x + 300, y + 92, 'DATE', { size: 7.5, fill: MID }));
  out.push(text(x + 300, y + 104, '2026-12-07', { size: 8.5 }));
  out.push(text(x + 300, y + 124, 'STATUS', { size: 7.5, fill: MID }));
  out.push(text(x + 300, y + 136, 'ISSUED FOR BUILD', { size: 8.5 }));
  out.push(text(x + 14, y + 190, 'ARCHITECTURAL · BLACK & WHITE PRESENTATION', { size: 8, fill: MID, letter: 0.7 }));
  out.push(text(x + 14, y + 208, 'Do not scale from this drawing. All dimensions in metres.', { size: 7.5, fill: FAINT }));
  out.push(text(x + 14, y + 224, 'Original LoftLife design. Suites 14.0 × 14.0 m; gallery levels as drawn.', { size: 7.5, fill: FAINT }));
  out.push(text(x + 14, y + 238, `Level heights: ${LEVELS.map((level) => `${level.label} ${n(level.height)} m`).join(' · ')}`, { size: 6.6, fill: FAINT }));
}

function svgDoc(width, height, title, body) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
${rect(0, 0, width, height, { fill: PAPER })}
${body}
</svg>
`;
}

/* ───────────────────────────── level plans ───────────────────────────── */

function fillForKind(kind) {
  if (kind === 'outdoor') return FILL_OUTDOOR;
  if (kind === 'service') return FILL_SERVICE;
  if (kind === 'circulation') return FILL_CIRC;
  if (kind === 'core') return FILL_CORE;
  if (kind === 'suite') return FILL_SUITE;
  return FILL_AMENITY;
}

function drawLevel(level) {
  const out = [];
  const bounds = levelBounds(level);
  const p = projector(bounds, { x: 60, y: 130, w: 1030, h: 570 }, level.number === 10 ? 5 : 4.5);
  const labels = labelEngine();
  const plate = level.plate;
  const allSpaces = levelSpaces(level);

  sheetHeader(out, {
    title: level.name.toUpperCase(),
    subtitle: `LEVEL ${levelTag(level)} · ${level.use.toUpperCase()} · ${n(levelArea(level))} m² · ${n(level.height)} m CLEAR`,
    drawingId: drawingIdForLevel(level.number),
    sheet: `SHEET ${level.number + 1} OF ${SHEET_COUNT} · LEVEL ${levelTag(level)}`,
  });

  // Space fills, largest first so small rooms read on top. Wing rooms are
  // included here, so a wing cannot be drawn as a blank block.
  const spaces = [...allSpaces].sort(
    (a, b) => b.rect.w * b.rect.d - a.rect.w * a.rect.d
  );
  for (const space of spaces) {
    const r = space.rect;
    const x = p.X(r.x);
    const y = p.Z(r.z);
    const w = r.w * p.s;
    const h = r.d * p.s;
    out.push(rect(x, y, w, h, { fill: fillForKind(space.kind), stroke: INK_SOFT, width: space.kind === 'suite' ? 1.1 : 1.9 }));
  }

  // Suite markers: a suite space is the entry sliver on the gallery wall, so it
  // is drawn as its real door in its real wall and numbered on the gallery side.
  for (const space of allSpaces) {
    if (space.kind !== 'suite') continue;
    const r = space.rect;
    const number = space.id.replace('suite-', '');
    const x = p.X(r.x);
    const y = p.Z(r.z);
    const w = r.w * p.s;
    const h = r.d * p.s;
    out.push(rect(x, y, w, h, { fill: PAPER, stroke: INK, width: 1.2 }));
    const door = space.door;
    if (door) {
      const coord =
        door.wall === 'north'
          ? r.z
          : door.wall === 'south'
          ? r.z + r.d
          : door.wall === 'west'
          ? r.x
          : r.x + r.w;
      doorMark(out, p, door.wall, door.at, door.width, coord, { label: null });
    }
    // Keep the number inside the room so an outer suite at the plate edge
    // cannot push its label off the sheet.
    const labelY = y + h / 2 + 2.5;
    out.push(
      text(x + w / 2, labelY, number, {
        size: 7,
        anchor: 'middle',
        weight: 700,
        family: MONO,
      })
    );
  }

  // Plate poché — a heavy line reads as the structural envelope. Every wing
  // plate gets its own envelope; the main plate keeps the heavier line.
  for (const slab of levelPlates(level)) {
    const heavy = slab === plate;
    out.push(rect(p.X(slab.x), p.Z(slab.z), slab.w * p.s, slab.d * p.s, {
      fill: 'none',
      stroke: INK,
      width: heavy ? 9 : 6,
    }));
    out.push(rect(p.X(slab.x), p.Z(slab.z), slab.w * p.s, slab.d * p.s, {
      fill: 'none',
      stroke: INK,
      width: heavy ? 2 : 1.5,
    }));
  }

  // Glazing on the public south façades and the suite window wall.
  if (level.number === 1) glazing(out, p, 'south', -18, -4.4, plate.z + plate.d);
  if (level.number === 1) glazing(out, p, 'south', 4.4, 18, plate.z + plate.d);
  if (level.number === 1) glazing(out, p, 'north', -17, -11, plate.z);
  if (level.number === 2) glazing(out, p, 'west', -11, 7, plate.x);
  if (level.number === 10) {
    glazing(out, p, 'south', -20, -6, plate.z + plate.d);
    glazing(out, p, 'east', -11, 7, plate.x + plate.w);
  }
  if (level.use === 'residential') {
    glazing(out, p, 'south', -10, 10, plate.z + plate.d);
    glazing(out, p, 'north', -10, 10, plate.z);
  }

  // Vertical cores: each shaft is clipped to the plate it actually passes
  // through, so a residential floor shows the west, east and rear banks on
  // their own plates instead of losing them outside the main gallery slab.
  const drawnCores = [];
  for (const id of level.cores) {
    const core = CORES[id];
    if (!core) continue;
    for (const slab of levelPlates(level)) {
      const x0 = Math.max(core.x, slab.x);
      const z0 = Math.max(core.z, slab.z);
      const x1 = Math.min(core.x + core.w, slab.x + slab.w);
      const z1 = Math.min(core.z + core.d, slab.z + slab.d);
      if (x1 - x0 <= 0.05 || z1 - z0 <= 0.05) continue;
      const r = { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
      if (core.kind === 'elevator') liftSymbol(out, p, r, '');
      else stairSymbol(out, p, r, '');
      drawnCores.push({ core, rect: r });
      break;
    }
  }
  // Name each core once, under its footprint, so a reader can match the plan
  // to the circulation schedule on the overview sheet.
  for (const { core, rect } of drawnCores) {
    out.push(
      text(p.X(rect.x + rect.w / 2), p.Z(rect.z + rect.d) + 10, (core.short ?? core.name).toUpperCase(), {
        size: 6.5,
        anchor: 'middle',
        fill: MID,
        letter: 0.3,
      })
    );
  }

  // Escalators are drawn where they exist: B1 and L1 share the two flights.
  for (const escalator of Object.values(ESCALATORS)) {
    if (escalator.from !== level.number && escalator.to !== level.number) continue;
    const x0 = p.X(escalator.x);
    const y0 = p.Z(escalator.z);
    const w = escalator.w * p.s;
    const h = escalator.d * p.s;
    out.push(rect(x0, y0, w, h, { fill: FILL_CORE, stroke: INK, width: 1.6 }));
    for (let i = 1; i < 6; i += 1) {
      const y = y0 + (h * i) / 6;
      out.push(line(x0 + 2, y, x0 + w - 2, y, { stroke: MID, width: 0.7 }));
    }
    const dir = escalator.to > escalator.from ? (level.number === escalator.from ? 'UP' : 'DOWN') : 'DOWN';
    out.push(
      text(x0 + w / 2, y0 + h / 2, dir, { size: 6.5, anchor: 'middle', fill: INK_SOFT, weight: 700 })
    );
    out.push(
      text(x0 + w / 2, y0 + h + 9, (escalator.short ?? escalator.name).toUpperCase(), {
        size: 6.5,
        anchor: 'middle',
        fill: MID,
      })
    );
  }

  // Doors that belong to the level itself (entrances, amenity leaves).
  for (const space of allSpaces) {
    if (!space.door || space.kind === 'suite') continue;
    const d = space.door;
    if (d.wall === 'south') doorMark(out, p, 'south', d.at, d.width, space.rect.z + space.rect.d);
    else if (d.wall === 'north') doorMark(out, p, 'north', d.at, d.width, space.rect.z);
    else if (d.wall === 'east') doorMark(out, p, 'east', d.at, d.width, space.rect.x + space.rect.w);
    else doorMark(out, p, 'west', d.at, d.width, space.rect.x);
  }

  // Space names. Suite markers already carry their number. Narrow wing rooms
  // get a wrapped two/three-line name so a 4 m office does not spill into its
  // neighbour on a composite sheet.
  const wrapName = (name, maxChars) => {
    const words = name.toUpperCase().split(/\s+/);
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (next.length > maxChars && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines.slice(0, 3);
  };
  for (const space of spaces) {
    if (space.kind === 'suite') continue;
    const r = space.rect;
    const cx = p.X(r.x + r.w / 2);
    const cy = p.Z(r.z + r.d / 2);
    const w = r.w * p.s;
    const h = r.d * p.s;
    if (w < 18 || h < 11) continue;
    // Tall, narrow service rooms (lockers, laundry, H/K, staff) read better
    // with a vertical label than with three cramped lines.
    if (w < 62 && h > 48) {
      const label = (space.short ?? space.name).toUpperCase();
      const size = Math.max(5.2, Math.min(9, h / (label.length * 0.6), w * 0.9));
      out.push(
        text(cx, cy, label, {
          size,
          anchor: 'middle',
          weight: 600,
          fill: INK_SOFT,
          rotate: -90,
        })
      );
    } else {
    const lines = wrapName(space.short ?? space.name, Math.max(7, Math.floor(w / 4.4)));
    const longest = Math.max(...lines.map((line) => line.length));
    const fitSize = Math.min(w / (longest * 0.66), h / (lines.length * 1.5), 11);
    const size = Math.max(5.8, fitSize);
    const lineHeight = size * 1.16;
    const startY = cy - ((lines.length - 1) * lineHeight) / 2 - 1;
    lines.forEach((line, index) => {
      out.push(
        text(cx, startY + index * lineHeight, line, {
          size,
          anchor: 'middle',
          weight: 600,
          fill: INK_SOFT,
        })
      );
    });
    }
    if (space.note && h > 40 && w > 60) {
      const note = labels.tryPlace(cx, cy + 16, space.note, 6, {
        fill: SOFT,
      });
      if (note) out.push(note);
    }
  }

  // Room-number range callout for residential levels.
  if (level.use === 'residential') {
    const count = roomsOnFloor(level.number);
    out.push(
      text(p.X(plate.x), p.Z(plate.z) - 20, `RESIDENTIAL LOOP · ${count} SUITES · ${roomRangeLabel(level.number)}`, {
        size: 10,
        weight: 700,
        letter: 0.6,
      })
    );
    out.push(
      text(p.X(plate.x), p.Z(plate.z) - 7, 'Each numbered door opens into a 14.0 × 14.0 m private suite (see room plans).', {
        size: 8,
        fill: MID,
      })
    );
  }

  // Dimensions: the composite envelope, then every plate the level is built
  // from, so a four-gallery residential floor is measured wing by wing.
  const dimZ = bounds.z + bounds.d;
  dimension(out, p, 'x', dimZ, bounds.x, bounds.x + bounds.w, `${n(bounds.w)} m OVERALL`, { offset: 32 });
  dimension(out, p, 'z', bounds.x, bounds.z, bounds.z + bounds.d, `${n(bounds.d)} m OVERALL`, { offset: -32 });
  dimension(out, p, 'x', plate.z + plate.d, plate.x, plate.x + plate.w, `${n(plate.w)} m MAIN PLATE`, { offset: 16 });
  let plateRow = 0;
  for (const slab of levelPlates(level)) {
    if (slab === plate) continue;
    dimension(
      out,
      p,
      'x',
      slab.z + slab.d,
      slab.x,
      slab.x + slab.w,
      `${n(slab.w)} m PLATE ${plateRow + 2}`,
      { offset: 10 }
    );
    plateRow += 1;
  }

  // Circulation schedule: what serves this level, in words, next to the plan.
  const circulationTop = 470;
  out.push(text(1120, circulationTop, 'VERTICAL CIRCULATION', { size: 8.5, weight: 700, letter: 1 }));
  out.push(line(1120, circulationTop + 7, 1560, circulationTop + 7, { stroke: INK, width: 0.8 }));
  let circRow = 0;
  for (const id of level.cores) {
    const core = CORES[id];
    if (!core) continue;
    out.push(
      text(1120, circulationTop + 24 + circRow * 15, core.name, { size: 7.5, fill: INK_SOFT })
    );
    out.push(
      text(1560, circulationTop + 24 + circRow * 15, core.kind === 'elevator' ? 'LIFT' : 'STAIR', {
        size: 7,
        anchor: 'end',
        fill: MID,
        family: MONO,
      })
    );
    circRow += 1;
  }
  for (const escalator of Object.values(ESCALATORS)) {
    if (escalator.from !== level.number && escalator.to !== level.number) continue;
    out.push(text(1120, circulationTop + 24 + circRow * 15, escalator.name, { size: 7.5, fill: INK_SOFT }));
    out.push(
      text(1560, circulationTop + 24 + circRow * 15, 'ESCALATOR', { size: 7, anchor: 'end', fill: MID, family: MONO })
    );
    circRow += 1;
  }

  // Scale, north, key.
  scaleBar(out, 70, 790, p);
  northArrow(out, 316, 800, 15);
  out.push(text(346, 792, 'SCALE 1:250 @ A3 · DIMENSIONS IN METRES', { size: 8.5, fill: MID }));
  out.push(
    text(346, 824, `DRAWN FROM shared/resort-architecture.mjs · LEVEL ${levelTag(level)} · ${levelPlates(level).length} PLATE(S)`, {
      size: 7.5,
      fill: FAINT,
    })
  );

  // Legend.
  const legend = [
    ['amenity', 'PUBLIC / AMENITY'],
    ['circulation', 'CIRCULATION'],
    ['service', 'SERVICE'],
    ['outdoor', 'OUTDOOR / POOL DECK'],
    ['suite', 'SUITE ENTRY'],
    ['core', 'VERTICAL CORE'],
  ];
  legend.forEach(([kind, name], i) => {
    const lx = 760 + (i % 3) * 122;
    const ly = 790 + Math.floor(i / 3) * 18;
    out.push(rect(lx, ly - 8, 12, 9, { fill: fillForKind(kind), stroke: INK_SOFT, width: 0.9 }));
    out.push(text(lx + 17, ly, name, { size: 7.5, fill: MID }));
  });

  titleBlock(out, {
    drawingId: drawingIdForLevel(level.number),
    title: `Level ${levelTag(level)} — ${level.name}`,
    subtitle: `${level.use.toUpperCase()} · ${levelPlates(level).length} PLATE(S) · ${n(levelArea(level))} m²`,
    scale: '1:250 @ A3',
    area: `${n(levelArea(level))} m²`,
    extra: [['Level tag', levelTag(level)]],
    sheet: `${drawingIdForLevel(level.number)} / ${SHEET_COUNT}`,
  });

  return svgDoc(
    1600,
    1100,
    `Level ${levelTag(level)} — ${level.name} — LoftLife architectural plan`,
    out.join('\n')
  );
}

/* ───────────────────────────── suite plans ───────────────────────────── */

function furniture(out, p, item) {
  const r = item.rect;
  const x = p.X(r.x);
  const y = p.Z(r.z);
  const w = r.w * p.s;
  const h = r.d * p.s;
  switch (item.kind) {
    case 'bed':
      out.push(rect(x, y, w, h, { fill: PAPER, stroke: INK, width: 1.2 }));
      out.push(line(x + 3, y + h * 0.28, x + w - 3, y + h * 0.28, { stroke: MID, width: 0.7 }));
      out.push(rect(x + 8, y + 8, w * 0.36, h * 0.16, { fill: 'none', stroke: FAINT, width: 0.7 }));
      out.push(rect(x + w - 8 - w * 0.36, y + 8, w * 0.36, h * 0.16, { fill: 'none', stroke: FAINT, width: 0.7 }));
      out.push(line(x, y + h * 0.62, x + w, y + h * 0.62, { stroke: FAINT, width: 0.6 }));
      break;
    case 'sofa':
      out.push(rect(x, y, w, h, { fill: PAPER, stroke: INK, width: 1.1 }));
      out.push(line(x + w * 0.72, y, x + w * 0.72, y + h, { stroke: MID, width: 0.7 }));
      out.push(line(x, y + h / 2, x + w * 0.72, y + h / 2, { stroke: FAINT, width: 0.6 }));
      break;
    case 'table':
    case 'desk':
      out.push(rect(x, y, w, h, { fill: PAPER, stroke: INK, width: 1 }));
      out.push(rect(x + 2, y + 2, Math.max(0, w - 4), Math.max(0, h - 4), { fill: 'none', stroke: FAINT, width: 0.5 }));
      break;
    case 'chair':
      out.push(rect(x, y, w, h, { fill: PAPER, stroke: MID, width: 0.9 }));
      out.push(line(x, y, x + w, y + h, { stroke: FAINT, width: 0.5 }));
      break;
    case 'wc':
      out.push(rect(x, y, w, h * 0.3, { fill: PAPER, stroke: MID, width: 0.8 }));
      out.push(`<ellipse cx="${n(x + w / 2)}" cy="${n(y + h * 0.64)}" rx="${n(w * 0.42)}" ry="${n(h * 0.3)}" fill="none" stroke="${MID}" stroke-width="0.9"/>`);
      break;
    case 'shower':
      out.push(rect(x, y, w, h, { fill: PAPER, stroke: MID, width: 0.9 }));
      out.push(line(x, y, x + w, y + h, { stroke: FAINT, width: 0.6 }));
      out.push(circle(x + w / 2, y + h / 2, 2, { stroke: MID, width: 0.7 }));
      break;
    default:
      out.push(rect(x, y, w, h, { fill: PAPER, stroke: MID, width: 0.9 }));
      break;
  }
}

function drawSuite(plan) {
  const out = [];
  const half = 7;
  const plate = { x: -half, z: -half, w: 14, d: 14 };
  const p = projector(plate, { x: 180, y: 160, w: 720, h: 560 }, 1.8);
  const labels = labelEngine();

  sheetHeader(out, {
    title: `SUITE ${plan.number} · ${plan.type.name.toUpperCase()}`,
    subtitle: `LEVEL ${plan.floor} · ${plan.width.toFixed(1)} × ${plan.depth.toFixed(1)} m · ${plan.area} m²`,
    drawingId: `A-${plan.number}`,
    sheet: `ROOM PLAN ${plan.number}`,
  });

  // Floor finish hatch.
  out.push(rect(p.X(plate.x), p.Z(plate.z), plate.w * p.s, plate.d * p.s, { fill: PAPER, stroke: INK, width: 9 }));
  out.push(rect(p.X(plate.x), p.Z(plate.z), plate.w * p.s, plate.d * p.s, { fill: 'none', stroke: INK, width: 1.6 }));

  // Dimension grid every 2 m, very light, so the plan reads as a measured drawing.
  for (let g = -6; g <= 6; g += 2) {
    out.push(line(p.X(g), p.Z(-7), p.X(g), p.Z(7), { stroke: GRID, width: 0.5, dash: '2 4' }));
    out.push(line(p.X(-7), p.Z(g), p.X(7), p.Z(g), { stroke: GRID, width: 0.5, dash: '2 4' }));
  }

  // Bathroom enclosure.
  const bath = plan.zones.find((z) => z.id === 'bathroom').rect;
  out.push(rect(p.X(bath.x), p.Z(bath.z), bath.w * p.s, bath.d * p.s, { fill: FILL_SERVICE, stroke: INK, width: 2 }));
  out.push(text(p.X(bath.x) + 5, p.Z(bath.z) + 11, 'BATHROOM', { size: 8, fill: MID, letter: 0.6 }));

  // Furniture.
  for (const item of plan.fixtures) furniture(out, p, item);

  // Bathroom door: opens south into the suite (the game's door point).
  doorMark(out, p, 'south', 5.05, 0.92, bath.z + bath.d);
  // Suite entry on the west wall.
  doorMark(out, p, 'west', 5.0, 0.96, -7, { label: 'ENTRY' });

  // Window wall on the south façade.
  glazing(out, p, 'south', -7, 7, 7);
  out.push(text(p.X(0), p.Z(7) + 54, 'FULL-HEIGHT GLAZING / WINDOW WALL', { size: 7.5, anchor: 'middle', fill: MID, letter: 0.5 }));

  // Zone labels.
  for (const zone of plan.zones) {
    if (zone.id === 'bathroom' || zone.id === 'window') continue;
    const cx = p.X(zone.rect.x + zone.rect.w / 2);
    const cy = p.Z(zone.rect.z + zone.rect.d / 2);
    const label = labels.tryPlace(cx, cy, zone.name.toUpperCase(), 8.5, { fill: SOFT, letter: 0.5 });
    if (label) out.push(label);
  }

  // Key furniture labels.
  const keyLabels = [
    ['bed', 'KING BED'],
    ['sofa', 'SOFA'],
    ['desk', 'DESK'],
    ['wardrobe', 'WARDROBE'],
    ['bath-shower', 'SHOWER'],
    ['dining', 'DINING'],
  ];
  for (const [id, label] of keyLabels) {
    const item = plan.fixtures.find((f) => f.id === id);
    if (!item) continue;
    const cx = p.X(item.rect.x + item.rect.w / 2);
    const cy = p.Z(item.rect.z + item.rect.d / 2);
    const placed = labels.tryPlace(cx, cy, label, 7.5, { fill: MID });
    if (placed) out.push(placed);
  }

  // Dimensions.
  dimension(out, p, 'x', 7, -7, 7, '14.00 m', { offset: 34 });
  dimension(out, p, 'z', -7, -7, 7, '14.00 m', { offset: -34 });
  dimension(out, p, 'x', -7, 3.25, 6.85, '3.60 m', { offset: -18 });
  dimension(out, p, 'x', 7, -7, -0.0, '7.00 m', { offset: 18 });

  scaleBar(out, 70, 840, p);
  northArrow(out, 330, 850, 14);
  out.push(text(366, 842, 'SCALE 1:50 @ A3 · DIMENSIONS IN METRES', { size: 8.5, fill: MID }));
  out.push(text(366, 876, 'Typical furniture layout shown; the suite is fully reconfigurable in game.', { size: 7.5, fill: FAINT }));

  // Service schedule.
  out.push(text(1118, 330, 'SUITE SCHEDULE', { size: 10, weight: 700, letter: 1 }));
  out.push(line(1118, 338, 1560, 338, { stroke: INK, width: 0.9 }));
  const rows = [
    ['Suite number', plan.number],
    ['Level', String(plan.floor)],
    ['Type', plan.type.name],
    ['Internal area', `${plan.area} m²`],
    ['Clear height', `${plan.ceiling} m`],
    ['Gallery side', `${String(plan.wing ?? '').charAt(0).toUpperCase()}${String(plan.wing ?? '').slice(1)} · ${plan.side}`],
    ['Entry door', '0.96 m leaf, west wall'],
    ['Bathroom', '3.60 × 3.57 m, private'],
    ['Wardrobe', 'Built-in, 2.15 m'],
    ['Glazing', 'South window wall'],
  ];
  rows.forEach(([k, v], i) => {
    const y = 360 + i * 24;
    out.push(text(1118, y, k.toUpperCase(), { size: 7.5, fill: MID, letter: 0.5 }));
    out.push(text(1560, y, String(v), { size: 9, anchor: 'end', weight: 600 }));
  });
  out.push(line(1118, 360 + rows.length * 24 - 12, 1560, 360 + rows.length * 24 - 12, { stroke: HAIR, width: 0.7 }));
  out.push(text(1118, 360 + rows.length * 24 + 8, 'SERVICES', { size: 7.5, fill: MID, letter: 0.6 }));
  plan.services.forEach((service, i) => {
    out.push(text(1118, 360 + rows.length * 24 + 24 + i * 16, `· ${service}`, { size: 8, fill: INK_SOFT }));
  });

  titleBlock(out, {
    drawingId: `A-${plan.number}`,
    title: `Suite ${plan.number} — ${plan.type.name}`,
    subtitle: `LEVEL ${plan.floor} · ${String(plan.wing ?? plan.side).toUpperCase()} GALLERY`,
    scale: '1:50 @ A3',
    area: `${plan.area} m²`,
    extra: [],
    sheet: `A-${plan.number} / ROOM`,
  });

  return svgDoc(1600, 1100, `Suite ${plan.number} plan — LoftLife`, out.join('\n'));
}

/* ───────────────────────────── overview ───────────────────────────── */

function drawOverview() {
  const out = [];
  const summary = buildingSummary();
  sheetHeader(out, {
    title: 'BUILDING OVERVIEW & SECTION',
    subtitle: 'TEN LEVELS · ONE CONNECTED BUILDING',
    drawingId: OVERVIEW_ID,
    sheet: 'COVER / SECTION',
  });

  // Stack the real levels: B1 sits below the ground line, L1..L9 above it.
  const groundY = 900;
  const pxPerM = 13;
  const left = 300;
  const width = 640;
  const planted = [];
  let base = 0;
  for (const level of LEVELS) {
    if (level.number === 0) {
      planted.push({ level, base: -level.height });
      base = 0;
      continue;
    }
    planted.push({ level, base });
    base += level.height;
  }
  const topElevation = base;

  out.push(text(60, 140, 'SECTION A–A', { size: 11, weight: 700, letter: 1.4 }));
  out.push(
    text(60, 154, 'Schematic stack through the vertical core · heights to scale, width schematic', {
      size: 8,
      fill: MID,
    })
  );

  // Ground line and the basement zone below it.
  out.push(line(left - 40, groundY, left + width + 40, groundY, { stroke: INK, width: 2.4 }));
  for (let x = left - 40; x < left + width + 40; x += 18) {
    out.push(line(x, groundY, x - 9, groundY + 12, { stroke: HAIR, width: 0.7 }));
  }
  out.push(text(left + width + 48, groundY + 4, '±0.00 GROUND', { size: 7.5, fill: MID, family: MONO }));

  for (const { level, base: elevation } of [...planted].reverse()) {
    const h = level.height;
    const yTop = groundY - (elevation + h) * pxPerM;
    const hPx = h * pxPerM;
    const fill =
      level.number === 0
        ? FILL_SERVICE
        : level.use === 'residential'
        ? FILL_SUITE
        : level.number === 10
        ? FILL_OUTDOOR
        : PAPER;
    out.push(rect(left, yTop, width, hPx, { fill, stroke: INK, width: 2 }));
    out.push(rect(left, yTop + hPx - 4, width, 4, { fill: INK, stroke: INK, width: 0 }));
    out.push(rect(left - 8, yTop + hPx - 4, 8, 4, { fill: INK, stroke: INK, width: 0 }));
    // Level tag.
    out.push(rect(left - 92, yTop + 4, 74, Math.min(30, Math.max(16, hPx - 8)), { fill: PAPER, stroke: INK, width: 1 }));
    out.push(
      text(left - 55, yTop + 21, levelTag(level), { size: 10.5, anchor: 'middle', weight: 700, family: MONO })
    );
    // Name, use and area.
    out.push(text(left + 16, yTop + 18, level.name.toUpperCase(), { size: 9, weight: 600 }));
    out.push(
      text(
        left + 16,
        yTop + 31,
        `${level.use.toUpperCase()} · ${n(h)} m clear · ${n(levelArea(level))} m² · ${levelPlates(level).length} PLATE(S)`,
        { size: 7.5, fill: MID }
      )
    );
    out.push(
      text(left + width - 10, yTop + 14, `${elevation >= 0 ? '+' : ''}${n(elevation)}`, {
        size: 7.5,
        anchor: 'end',
        fill: MID,
        family: MONO,
      })
    );
  }

  // Core shafts: every lift is drawn over the levels it serves.
  const sectionLeft = left + 40;
  const sectionWidth = width - 80;
  for (const core of Object.values(CORES)) {
    if (core.kind !== 'elevator') continue;
    const relative = (core.x + core.w / 2 - BUILDING_BOUNDS.x) / BUILDING_BOUNDS.w;
    const x = sectionLeft + relative * sectionWidth;
    const served = core.serves.map((num) => planted.find((row) => row.level.number === num)).filter(Boolean);
    if (served.length === 0) continue;
    const topBase = Math.max(...served.map((row) => row.base + row.level.height));
    const bottomBase = Math.min(...served.map((row) => row.base));
    out.push(
      line(x, groundY - topBase * pxPerM + 2, x, groundY - bottomBase * pxPerM - 2, {
        stroke: MID,
        width: 1,
        dash: '5 3',
      })
    );
  }

  // Overall height dimension, plus the basement depth below grade.
  const topY = groundY - topElevation * pxPerM;
  const dimX = left + width + 78;
  out.push(line(dimX, groundY, dimX, topY, { stroke: INK, width: 1 }));
  out.push(line(dimX - 8, groundY, dimX + 8, groundY, { stroke: INK, width: 1 }));
  out.push(line(dimX - 8, topY, dimX + 8, topY, { stroke: INK, width: 1 }));
  out.push(
    text(dimX + 16, (groundY + topY) / 2, `${n(BUILDING_HEIGHT)} m`, {
      size: 11,
      weight: 700,
      rotate: -90,
      anchor: 'middle',
    })
  );
  const basementY = groundY + LEVELS[0].height * pxPerM;
  out.push(line(dimX, groundY, dimX, basementY, { stroke: INK, width: 0.9, dash: '4 3' }));
  out.push(
    text(dimX + 4, (groundY + basementY) / 2 + 4, `B1 ${n(LEVELS[0].height)} m`, {
      size: 8,
      rotate: -90,
      anchor: 'middle',
      fill: MID,
    })
  );

  // Right-hand building data.
  const rx = 1120;
  out.push(text(rx, 140, 'BUILDING DATA', { size: 11, weight: 700, letter: 1.2 }));
  out.push(line(rx, 148, 1560, 148, { stroke: INK, width: 1.2 }));
  const data = [
    ['Building', summary.name],
    ['Tagline', summary.tagline],
    ['Levels', `${summary.levels} (B1 + lobby + casino + ${summary.residentialFloors} residential + rooftop)`],
    ['Overall height', `${n(summary.height)} m`],
    ['Floor-to-floor', `${n(summary.floorToFloor)} m typical`],
    ['Envelope', `${n(summary.bounds.w)} × ${n(summary.bounds.d)} m (${n(summary.bounds.w * summary.bounds.d)} m²)`],
    ['Total suites', `${summary.suites}`],
    ['Guest rooms', `${summary.guestRooms} designated, allocated first`],
    ['Lift banks', `${summary.liftBanks}`],
    ['Stairs', `${summary.stairs}`],
    ['Escalators', `${summary.escalators} (B1 ↔ L1)`],
    ['Structure', summary.columns],
  ];
  data.forEach(([k, v], i) => {
    const y = 172 + i * 24;
    out.push(text(rx, y, k.toUpperCase(), { size: 7, fill: MID, letter: 0.4 }));
    out.push(text(1560, y, v, { size: 8.4, anchor: 'end', weight: 600 }));
    out.push(line(rx, y + 7, 1560, y + 7, { stroke: HAIR, width: 0.4 }));
  });

  out.push(text(rx, 490, 'VERTICAL CORES', { size: 10, weight: 700, letter: 1 }));
  out.push(line(rx, 498, 1560, 498, { stroke: INK, width: 1 }));
  Object.values(CORES).forEach((core, i) => {
    const y = 518 + i * 22;
    out.push(text(rx, y, core.name.toUpperCase(), { size: 7.2, fill: MID }));
    out.push(
      text(rx + 12, y + 12, `serves ${core.serves.map((num) => (num === 0 ? 'B1' : `L${num}`)).join(' · ')}`, {
        size: 7.4,
        fill: INK_SOFT,
        family: MONO,
      })
    );
  });

  out.push(text(rx + 250, 518, 'ESCALATORS', { size: 10, weight: 700, letter: 1 }));
  out.push(line(rx + 250, 526, 1560, 526, { stroke: INK, width: 1 }));
  Object.values(ESCALATORS).forEach((escalator, i) => {
    const y = 546 + i * 22;
    out.push(text(rx + 250, y, escalator.name.toUpperCase(), { size: 7.2, fill: MID }));
    out.push(
      text(rx + 262, y + 12, `B1 ↔ L1 · x ${n(escalator.x)} · z ${n(escalator.z)}`, {
        size: 7.4,
        fill: INK_SOFT,
        family: MONO,
      })
    );
  });

  out.push(text(rx, 782, 'SUITE COUNT', { size: 10, weight: 700, letter: 1 }));
  out.push(text(rx, 826, String(summary.suites), { size: 40, weight: 700, family: MONO }));
  out.push(text(rx + 110, 812, 'private suites across', { size: 8.5, fill: MID }));
  out.push(
    text(rx + 110, 826, `${summary.residentialFloors} residential levels`, { size: 8.5, fill: MID })
  );
  out.push(
    text(rx + 110, 840, `${summary.guestRooms} reserved for guest stays`, { size: 8.5, fill: MID })
  );

  scaleBar(out, 70, 962, { s: pxPerM });
  out.push(text(196, 972, `VERTICAL SCALE 1:200 @ A3 · ${n(pxPerM)} px/m`, { size: 8.5, fill: MID }));

  titleBlock(out, {
    drawingId: OVERVIEW_ID,
    title: 'Building overview & section',
    subtitle: 'TEN LEVELS · SINGLE CONNECTED BUILDING',
    scale: '1:200 vertical @ A3',
    area: `${n(summary.bounds.w)} × ${n(summary.bounds.d)} m envelope`,
    extra: [['Escalators', '2 (B1 ↔ L1)']],
    sheet: `${OVERVIEW_ID} / ${SHEET_COUNT}`,
  });

  return svgDoc(1600, 1100, `${BUILDING_NAME} building overview and section`, out.join('\n'));
}

/* ───────────────────────────── directory ───────────────────────────── */

function drawDirectory() {
  const out = [];
  const summary = buildingSummary();
  const schedule = roomSchedule();
  sheetHeader(out, {
    title: 'BUILDING DIRECTORY & ROOM SCHEDULE',
    subtitle: 'NUMBERING, AREAS, CIRCULATION AND DRAWING REFERENCES',
    drawingId: DIRECTORY_ID,
    sheet: 'SCHEDULE / SET',
  });

  /* Level directory ------------------------------------------------------ */
  out.push(text(60, 140, 'LEVEL DIRECTORY', { size: 11, weight: 700, letter: 1.2 }));
  out.push(line(60, 148, 1090, 148, { stroke: INK, width: 1.2 }));

  const cols = [60, 120, 430, 560, 650, 730, 900, 1000];
  const headers = ['LEVEL', 'NAME', 'USE', 'PLATES', 'SUITES', 'RANGE', 'AREA m²', 'DRAWING'];
  headers.forEach((h, i) => out.push(text(cols[i], 168, h, { size: 7.5, fill: MID, letter: 0.6 })));
  out.push(line(60, 174, 1090, 174, { stroke: INK, width: 0.8 }));

  LEVELS.forEach((level, i) => {
    const y = 194 + i * 24;
    if (i % 2 === 1) out.push(rect(60, y - 15, 1030, 24, { fill: FILL_CIRC, stroke: 'none', width: 0 }));
    out.push(text(cols[0], y, levelTag(level), { size: 10, weight: 700, family: MONO }));
    out.push(text(cols[1], y, level.name, { size: 8.5 }));
    out.push(text(cols[2], y, level.use.toUpperCase(), { size: 7.2, fill: MID }));
    out.push(text(cols[3], y, String(levelPlates(level).length), { size: 8, family: MONO, fill: MID }));
    const count = roomsOnFloor(level.number);
    out.push(text(cols[4], y, count ? String(count) : '—', { size: 8.5, family: MONO }));
    out.push(text(cols[5], y, count ? roomRangeLabel(level.number) : '—', { size: 7.6, family: MONO }));
    out.push(text(cols[6], y, n(levelArea(level)), { size: 8, family: MONO }));
    out.push(text(cols[7], y, `${drawingIdForLevel(level.number)}.svg`, { size: 8, fill: INK_SOFT, family: MONO }));
  });
  const levelTableBottom = 194 + LEVELS.length * 24 - 12;
  out.push(line(60, levelTableBottom, 1090, levelTableBottom, { stroke: INK, width: 0.8 }));
  out.push(
    text(60, levelTableBottom + 16, `TOTAL PRIVATE SUITES ${summary.suites} · GUEST ROOMS ${summary.guestRooms}`, {
      size: 9,
      weight: 700,
      letter: 0.6,
    })
  );

  /* Circulation schedule ------------------------------------------------- */
  const cx = 1130;
  out.push(text(cx, 140, 'VERTICAL CIRCULATION', { size: 10.5, weight: 700, letter: 1 }));
  out.push(line(cx, 148, 1560, 148, { stroke: INK, width: 1.1 }));
  out.push(text(cx, 166, 'CORE', { size: 7, fill: MID, letter: 0.5 }));
  out.push(text(1560, 166, 'SERVES', { size: 7, anchor: 'end', fill: MID, letter: 0.5 }));
  out.push(line(cx, 172, 1560, 172, { stroke: HAIR, width: 0.6 }));
  let row = 0;
  for (const core of Object.values(CORES)) {
    const y = 190 + row * 17;
    out.push(text(cx, y, core.name, { size: 7.2, fill: INK_SOFT }));
    out.push(
      text(1560, y, core.serves.map((num) => (num === 0 ? 'B1' : `L${num}`)).join(' '), {
        size: 7,
        anchor: 'end',
        fill: MID,
        family: MONO,
      })
    );
    row += 1;
  }
  for (const escalator of Object.values(ESCALATORS)) {
    const y = 190 + row * 17;
    out.push(text(cx, y, escalator.name, { size: 7.2, fill: INK_SOFT }));
    out.push(
      text(1560, y, `B1 ↔ L1 · x ${n(escalator.x)} z ${n(escalator.z)}`, {
        size: 7,
        anchor: 'end',
        fill: MID,
        family: MONO,
      })
    );
    row += 1;
  }
  out.push(line(cx, 190 + row * 17 - 8, 1560, 190 + row * 17 - 8, { stroke: HAIR, width: 0.6 }));

  /* Numbering rules ------------------------------------------------------ */
  const notesTop = levelTableBottom + 44;
  out.push(text(60, notesTop, 'NUMBERING RULES', { size: 9, weight: 700, letter: 0.8 }));
  const notes = [
    'Level digit + two-digit door slot: 301 is Level 3, slot 01; 847 is Level 8, slot 47.',
    'Slots 01–11 open onto the central atrium gallery, 12–23 the west (Fashion) gallery,',
    '24–35 the east (Dining) gallery and 36–47 the rear (Garden) gallery.',
    'Level 7 has 46 suites: slot 10 is the housekeeping and linen room, drawn on A-07.',
    `Guest stays borrow the ${summary.guestRooms} designated guest rooms first (336–347 and 436–447).`,
    'Every suite has its own 1:50 plan in rooms/: 281 drawings in this set.',
  ];
  notes.forEach((note, i) => {
    out.push(text(60, notesTop + 16 + i * 13, note, { size: 7.6, fill: i === 5 ? MID : INK_SOFT }));
  });

  /* Suite schedule ------------------------------------------------------- */
  const tableTop = notesTop + 110;
  out.push(text(60, tableTop, 'SUITE NUMBERING SCHEDULE', { size: 11, weight: 700, letter: 1.2 }));
  out.push(
    text(1082, tableTop, `${schedule.length} suites · ${summary.guestRooms} guest · every suite drawn`, {
      size: 8,
      anchor: 'end',
      fill: MID,
    })
  );
  out.push(line(60, tableTop + 8, 1082, tableTop + 8, { stroke: INK, width: 1.2 }));

  const columns = 9;
  const colWidth = 113;
  const rowHeight = 11.5;
  const rows = Math.ceil(schedule.length / columns);
  schedule.forEach((suite, index) => {
    const c = Math.floor(index / rows);
    const r = index % rows;
    const x = 60 + c * colWidth;
    const y = tableTop + 30 + r * rowHeight;
    if (r % 2 === 0) out.push(rect(x, y - 9, colWidth - 10, rowHeight, { fill: FILL_CIRC, stroke: 'none', width: 0 }));
    out.push(text(x, y, suite.number, { size: 7, weight: 700, family: MONO }));
    out.push(text(x + 26, y, suite.wing.toUpperCase(), { size: 5.6, fill: MID }));
    out.push(text(x + colWidth - 12, y, `A-${suite.number}`, { size: 6.4, anchor: 'end', fill: INK_SOFT, family: MONO }));
  });

  const totalsY = tableTop + 30 + rows * rowHeight + 14;
  out.push(line(60, totalsY - 10, 1082, totalsY - 10, { stroke: INK, width: 0.8 }));
  out.push(text(60, totalsY + 4, `TOTAL SUITES ${schedule.length}`, { size: 10, weight: 700, letter: 0.8 }));
  out.push(
    text(1082, totalsY + 4, `${summary.levels} LEVELS · ${n(summary.height)} m · ${n(summary.bounds.w)} × ${n(summary.bounds.d)} m`, {
      size: 7.6,
      anchor: 'end',
      fill: MID,
      family: MONO,
    })
  );

  out.push(text(60, 1010, 'NOT TO SCALE · DIMENSIONS IN METRES · THIS SHEET IS THE INDEX TO THE SET', { size: 7.5, fill: MID }));

  titleBlock(out, {
    drawingId: DIRECTORY_ID,
    title: 'Building directory & room schedule',
    subtitle: 'NUMBERING · AREAS · CIRCULATION · DRAWING INDEX',
    scale: 'NTS',
    area: `${summary.suites} suites`,
    extra: [['Envelope', `${n(summary.bounds.w)} × ${n(summary.bounds.d)} m`]],
    sheet: `${DIRECTORY_ID} / ${SHEET_COUNT}`,
  });

  return svgDoc(1600, 1100, `${BUILDING_NAME} building directory and suite schedule`, out.join('\n'));
}

/* ───────────────────────────── README ───────────────────────────── */

function readme() {
  const summary = buildingSummary();
  const schedule = roomSchedule();
  const lines = [];
  lines.push('# The Meridian — Architectural Drawing Set');
  lines.push('');
  lines.push('Original black-and-white architectural drawings for the **LoftLife Meridian**,');
  lines.push('generated directly from `shared/resort-architecture.mjs` and `shared/hotel-layout.mjs` —');
  lines.push('the same data the in-game building, directory, map and automated tests read. Every');
  lines.push('floor in this set is the floor that exists in the game: plate sizes, core positions,');
  lines.push('suite numbers and door slots are runtime values, not an illustration.');
  lines.push('');
  lines.push('> Regenerate with `npm run plans:render` (or `node scripts/render-architecture-plans.mjs`).');
  lines.push('');
  lines.push(`**${summary.name}** · ${summary.tagline} · ${summary.levels} levels · ${summary.suites} suites · ${n(summary.height)} m · ${n(summary.bounds.w)} × ${n(summary.bounds.d)} m envelope.`);
  lines.push('');
  lines.push('## Drawing index');
  lines.push('');
  lines.push('| Drawing | Title | Content |');
  lines.push('| --- | --- | --- |');
  lines.push(`| [${OVERVIEW_ID}](A-10-overview.svg) | Building overview & section | Eleven stacked levels to scale, core shafts, heights, building data |`);
  LEVELS.forEach((level) => {
    lines.push(
      `| [${drawingIdForLevel(level.number)}](${drawingIdForLevel(level.number)}.svg) | ${levelTag(level)} — ${level.name} | Complete floor plan, ${n(levelArea(level))} m², ${levelPlates(level).length} plate(s) |`
    );
  });
  lines.push(`| [${DIRECTORY_ID}](A-11-directory.svg) | Building directory | Level directory, circulation schedule and all ${schedule.length} suite numbers |`);
  lines.push('');
  lines.push('## Suite room plans');
  lines.push('');
  lines.push(`Every private suite has its own 1:50 plan in [rooms/](rooms/): **${schedule.length} drawings**.`);
  lines.push('');
  lines.push('| Level | Suites | Range | Plans |');
  lines.push('| --- | --- | --- | --- |');
  for (const floor of HOTEL_FLOORS) {
    const numbers = [];
    for (let slot = 0; slot < ROOM_SLOTS_PER_FLOOR; slot += 1) {
      const number = roomNumberForSlot(floor, slot);
      if (number) numbers.push(number);
    }
    lines.push(
      `| ${floor} | ${numbers.length} | ${roomRangeLabel(floor)} | ${numbers.length} plans in rooms/ |`
    );
  }
  lines.push('');
  lines.push('## Dimensions');
  lines.push('');
  lines.push('| Item | Value |');
  lines.push('| --- | --- |');
  lines.push(`| Levels | ${summary.levels} (B1 + L1 + L2 + ${summary.residentialFloors} residential + rooftop) |`);
  lines.push(`| Overall height | ${n(summary.height)} m |`);
  lines.push(`| Typical floor-to-floor | ${n(summary.floorToFloor)} m |`);
  lines.push(`| Building envelope | ${n(summary.bounds.w)} × ${n(summary.bounds.d)} m |`);
  lines.push(`| Suite module | 14.0 × 14.0 m (196 m²) |`);
  lines.push(`| Residential gallery width | 8.4 m |`);
  lines.push(`| Suites | ${summary.suites} private suites, all resident-ownable |`);
  lines.push(`| Guest rooms | ${summary.guestRooms} designated, allocated before resident rooms |`);
  lines.push(`| Lift banks | ${summary.liftBanks} |`);
  lines.push(`| Stairs | ${summary.stairs} |`);
  lines.push(`| Escalators | ${summary.escalators} (B1 ↔ L1) |`);
  lines.push(`| Structure | ${summary.columns} |`);
  lines.push('');
  lines.push('### Level areas and heights');
  lines.push('');
  lines.push('| Level | Name | Use | Plates | Area m² | Clear height m |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  LEVELS.forEach((level) => {
    lines.push(
      `| ${levelTag(level)} | ${level.name} | ${level.use} | ${levelPlates(level).length} | ${n(levelArea(level))} | ${n(level.height)} |`
    );
  });
  lines.push('');
  lines.push('## Vertical circulation');
  lines.push('');
  lines.push('| Core | Kind | Serves |');
  lines.push('| --- | --- | --- |');
  for (const core of Object.values(CORES)) {
    lines.push(
      `| ${core.name} | ${core.kind} | ${core.serves.map((num) => (num === 0 ? 'B1' : `L${num}`)).join(', ')} |`
    );
  }
  for (const escalator of Object.values(ESCALATORS)) {
    lines.push(
      `| ${escalator.name} | escalator | B1 ↔ L1 at x ${n(escalator.x)}, z ${n(escalator.z)} |`
    );
  }
  lines.push('');
  lines.push('## Room numbering');
  lines.push('');
  lines.push('A room number is the level digit followed by the two-digit door slot: **301** is');
  lines.push('Level 3, slot 01; **847** is Level 8, slot 47. Slots 01–11 open onto the central');
  lines.push('atrium gallery, 12–23 the west (Fashion) gallery, 24–35 the east (Dining) gallery');
  lines.push('and 36–47 the rear (Garden) gallery. Level 7 carries 46 suites because slot 10 is');
  lines.push(`the housekeeping and linen room. The ${summary.guestRooms} guest rooms (336–347 and`);
  lines.push('436–447) are borrowed by guest stays before any resident suite is touched.');
  lines.push('');
  lines.push('## The four-gallery model');
  lines.push('');
  lines.push('Levels 3–8 are drawn as the game implements them: a 176 m spine gallery with the');
  lines.push('central atrium suites, a west and an east wing of twelve suites each, and a rear');
  lines.push('garden gallery of twelve suites reached through the annex. Each numbered door opens');
  lines.push('into an independent 14.0 × 14.0 m private suite, documented on its own 1:50 plan.');
  lines.push('The level plan shows circulation, cores and every suite entry; the room plan shows');
  lines.push('the suite you enter.');
  lines.push('');
  lines.push('## Drawing conventions');
  lines.push('');
  lines.push('- Pure black and white on white; grey tints only separate programme (amenity, service, outdoor, core).');
  lines.push('- Structural walls are poché: heavy black envelope, 1.8–2.0 mm partitions.');
  lines.push('- Doors are drawn open at 90° with a dashed swing arc; the gap is the clear opening.');
  lines.push('- Windows are double lines with mullions; stairs show treads and an UP arrow; lifts show the standard cross.');
  lines.push('- Escalators are drawn as treaded flights with their travel direction.');
  lines.push('- All dimensions in metres. Do not scale from the drawing.');
  lines.push('- Sheet size A3, level plans 1:250, suite plans 1:50.');
  lines.push('');
  lines.push(`_Generated ${new Date().toISOString().slice(0, 10)} from the shared building data._`);
  lines.push('');
  return lines.join('\n');
}

/* ───────────────────────────── main ───────────────────────────── */

function main() {
  const problems = validateArchitecture();
  if (problems.length) {
    // The drawings still clip to each plate so the set remains coherent, but a
    // rectangle that escapes its slab is a data defect and must be reported.
    console.warn(`Architecture validation reported ${problems.length} issue(s):`);
    for (const problem of problems) console.warn(` - ${problem}`);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  // Remove last run's sheets so a removed or renamed level cannot linger.
  for (const entry of readdirSync(OUT_DIR)) {
    if (/^A-\d+.*\.svg$/i.test(entry)) rmSync(join(OUT_DIR, entry), { force: true });
  }
  rmSync(ROOM_DIR, { recursive: true, force: true });
  mkdirSync(ROOM_DIR, { recursive: true });

  writeFileSync(join(OUT_DIR, `${OVERVIEW_ID}-overview.svg`), drawOverview());
  for (const level of LEVELS) {
    writeFileSync(join(OUT_DIR, `${drawingIdForLevel(level.number)}.svg`), drawLevel(level));
  }
  const schedule = roomSchedule();
  for (const row of schedule) {
    const plan = roomPlanFor(row.number);
    if (!plan) throw new Error(`no plan for suite ${row.number}`);
    writeFileSync(join(ROOM_DIR, `A-${row.number}.svg`), drawSuite(plan));
  }
  writeFileSync(join(OUT_DIR, `${DIRECTORY_ID}-directory.svg`), drawDirectory());
  writeFileSync(join(OUT_DIR, 'README.md'), readme());

  console.log(
    `Wrote ${LEVELS.length} level plans (${LEVELS.map((level) => levelTag(level)).join(', ')}), ` +
      `${schedule.length} suite plans, 1 overview, 1 directory, 1 README to docs/architecture/`
  );
}

main();
