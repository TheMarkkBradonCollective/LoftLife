#!/usr/bin/env node
/**
 * Plan sheets for the approved Floor 1: the Grand Atrium and each wing.
 *
 *   node scripts/render-floor1-areas.mjs
 *
 * Writes one SVG per area under docs/screenshots/. Everything is read from
 * shared/meridian-floor1.mjs, so a sheet cannot drift from the built floor.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ATRIUM_SIZE,
  FLOOR1_DESTINATIONS,
  FLOOR1_LIFT_BANKS,
  FLOOR1_SPACES,
  FLOOR1_WINGS,
  floor1DestinationInventory,
} from '../shared/meridian-floor1.mjs';

const OUT = join('docs', 'screenshots');
mkdirSync(OUT, { recursive: true });

const WING_COLORS = {
  'fashion-wing': ['#f3e7d7', '#8a5a34'],
  'dining-wing': ['#f7e3d1', '#a34a24'],
  'entertainment-wing': ['#e6e1e8', '#6b2a6b'],
  'lifestyle-wing': ['#e3ecdf', '#3f6b45'],
};

const KIND_FILL = {
  circulation: '#f6f1e6',
  amenity: '#fffaf1',
  service: '#eef1f2',
  lounge: '#f7efe1',
  suite: '#ffffff',
  core: '#e9e4da',
};

const esc = (value) =>
  String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function text(x, y, value, { size = 11, fill = '#2b2620', anchor = 'middle', weight = 400, italic = false } = {}) {
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="Inter, Helvetica, Arial, sans-serif" font-size="${size}" font-weight="${weight}"${italic ? ' font-style="italic"' : ''} fill="${fill}" text-anchor="${anchor}">${esc(value)}</text>`;
}

function sheet({ title, subtitle, area, spaces, note, width = 1200, height = 820, accent = '#8a5a34' }) {
  const pad = 56;
  const header = 96;
  const drawW = width - pad * 2;
  const drawH = height - header - pad - 40;
  const s = Math.min(drawW / area.w, drawH / area.d);
  const ox = pad + (drawW - area.w * s) / 2;
  const oy = header + (drawH - area.d * s) / 2;
  const X = (x) => ox + (x - area.x) * s;
  const Z = (z) => oy + (z - area.z) * s;

  const parts = [];
  parts.push(`<rect width="${width}" height="${height}" fill="#fbf7ef"/>`);
  parts.push(text(pad, 46, title, { size: 30, weight: 700, anchor: 'start', fill: '#211c16' }));
  parts.push(text(pad, 74, subtitle, { size: 14, anchor: 'start', fill: '#6c6254' }));
  parts.push(text(width - pad, 46, 'LOFTLIFE MERIDIAN · FLOOR 1', { size: 12, anchor: 'end', fill: '#9a8f80', weight: 600 }));
  parts.push(text(width - pad, 68, '1:200 plan drawing from shared/meridian-floor1.mjs', { size: 11, anchor: 'end', fill: '#9a8f80', italic: true }));

  // Area envelope.
  parts.push(
    `<rect x="${X(area.x)}" y="${Z(area.z)}" width="${area.w * s}" height="${area.d * s}" fill="#f2ece1" stroke="#3a332a" stroke-width="2"/>`
  );

  // Everything inside the area is clipped to its envelope, so a wing room
  // that touches the hall never covers the title block.
  parts.push(`<clipPath id="area"><rect x="${X(area.x)}" y="${Z(area.z)}" width="${area.w * s}" height="${area.d * s}"/></clipPath><g clip-path="url(#area)">`);

  // Floors.
  for (const space of spaces) {
    const r = space.rect;
    const fill = space.wing ? (WING_COLORS[space.wing]?.[0] ?? '#f6f1e6') : (KIND_FILL[space.kind] ?? '#f6f1e6');
    parts.push(
      `<rect x="${X(r.x)}" y="${Z(r.z)}" width="${r.w * s}" height="${r.d * s}" fill="${fill}" stroke="#b9ac99" stroke-width="1"/>`
    );
  }

  // Doors and frontages.
  for (const space of spaces) {
    const door = space.door;
    if (!door) continue;
    const r = space.rect;
    const horizontal = door.wall === 'north' || door.wall === 'south';
    const half = door.width / 2;
    const x1 = horizontal ? door.at - half : door.wall === 'west' ? r.x : r.x + r.w;
    const x2 = horizontal ? door.at + half : x1;
    const z1 = horizontal ? (door.wall === 'north' ? r.z : r.z + r.d) : door.at - half;
    const z2 = horizontal ? z1 : door.at + half;
    parts.push(
      `<line x1="${X(x1)}" y1="${Z(z1)}" x2="${X(x2)}" y2="${Z(z2)}" stroke="${accent}" stroke-width="${Math.max(3, door.width * s * 0.12)}" stroke-linecap="round" opacity="0.85"/>`
    );
  }

  // Lift banks: one square per car.
  for (const bank of FLOOR1_LIFT_BANKS) {
    const r = bank.rect;
    if (r.x + r.w < area.x || r.x > area.x + area.w || r.z + r.d < area.z || r.z > area.z + area.d) continue;
    parts.push(
      `<rect x="${X(r.x)}" y="${Z(r.z)}" width="${r.w * s}" height="${r.d * s}" fill="none" stroke="#3f3a32" stroke-width="1.5"/>`
    );
    const step = r.w / bank.cars;
    for (let i = 0; i < bank.cars; i += 1) {
      const cx = X(r.x + step * (i + 0.5));
      const cz = Z(r.z + r.d / 2);
      parts.push(
        `<rect x="${cx - Math.max(2, 0.3 * s)}" y="${cz - Math.max(2, 0.3 * s)}" width="${Math.max(4, 0.6 * s)}" height="${Math.max(4, 0.6 * s)}" fill="#3f3a32"/>`
      );
    }
  }

  parts.push('</g>');

  // Labels on top.
  for (const space of spaces) {
    // The hall envelope and the atrium floor are the sheet, not a room label.
    if (space.id === 'grand-atrium' || space.id.endsWith('-wing')) continue;
    const r = space.rect;
    const cx = Math.max(pad + 40, Math.min(width - pad - 40, X(r.x + r.w / 2)));
    const cz = Z(r.z + r.d / 2);
    const labelW = Math.max(3, r.w * s);
    const labelH = Math.max(3, r.d * s);
    const name = space.name;
    const maxChars = Math.max(6, Math.floor(labelW / 6.2));
    const lines = name.length > maxChars ? [name.slice(0, maxChars - 1) + '…'] : [name];
    if (labelH > 34 && labelW > 54) {
      const size = labelW > 150 ? 12 : 10;
      parts.push(text(cx, cz + size * 0.35, lines[0], { size, weight: 600, fill: '#2b2620' }));
      if (labelH > 52) {
        parts.push(
          text(cx, cz + size * 0.35 + 13, `${r.w.toFixed(1)} × ${r.d.toFixed(1)} m`, { size: 9, fill: '#80756a' })
        );
      }
    }
  }

  // Scale bar and note.
  const bar = s * 10;
  const by = height - 34;
  parts.push(`<line x1="${pad}" y1="${by}" x2="${pad + bar}" y2="${by}" stroke="#2b2620" stroke-width="2"/>`);
  parts.push(text(pad + bar / 2, by - 6, '10 m', { size: 10, fill: '#6c6254' }));
  const inventory = floor1DestinationInventory();
  const count = spaces.filter((space) => space.wing).length;
  parts.push(
    text(width - pad, by, note ?? `${count} wing destinations · ${inventory.length} rooms on the floor · plan drawing, not a photo`, {
      size: 10,
      anchor: 'end',
      fill: '#80756a',
    })
  );

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts.join('')}</svg>\n`;
}

// Atrium sheet: the 36 m hall plus the four wing mouths that touch it.
{
  const size = ATRIUM_SIZE;
  const area = { x: -size / 2 - 4, z: -size / 2 - 4, w: size + 8, d: size + 8 };
  const spaces = FLOOR1_SPACES.filter((space) => {
    const r = space.rect;
    const cx = r.x + r.w / 2;
    const cz = r.z + r.d / 2;
    return cx > -size / 2 && cx < size / 2 && cz > -size / 2 && cz < size / 2;
  });
  const svg = sheet({
    title: 'Grand Central Atrium',
    subtitle: '36 × 36 m · reception, concierge, guest services, lounge, bar, stage, restrooms and two lift banks',
    area,
    spaces,
    note: '4 wing openings · 40 rooms on the floor · plan drawing, not a photo',
    accent: '#8a5a34',
  });
  writeFileSync(join(OUT, 'floor1-atrium.svg'), svg);
}

for (const wing of FLOOR1_WINGS) {
  const rooms = FLOOR1_SPACES.filter(
    (space) =>
      space.id === wing.id ||
      space.wing === wing.id ||
      (space.rect.x < wing.rect.x + wing.rect.w && space.rect.x + space.rect.w > wing.rect.x &&
        space.rect.z < wing.rect.z + wing.rect.d && space.rect.z + space.rect.d > wing.rect.z)
  );
  const pad = 3;
  const area = {
    x: wing.rect.x - pad,
    z: wing.rect.z - pad,
    w: wing.rect.w + pad * 2,
    d: wing.rect.d + pad * 2,
  };
  const svg = sheet({
    title: `${wing.name}`,
    subtitle: `${wing.rect.w} × ${wing.rect.d} m · six destinations on two sides · central lounge and open circulation band`,
    area,
    spaces: rooms,
    accent: WING_COLORS[wing.id]?.[1] ?? '#8a5a34',
  });
  writeFileSync(join(OUT, `floor1-${wing.id}.svg`), svg);
}

const destinations = FLOOR1_DESTINATIONS.length;
console.log(`Floor 1 plan sheets written to ${OUT} (${destinations} wall-fronted destinations).`);
