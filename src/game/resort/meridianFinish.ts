import * as THREE from 'three';
import { M, block, flat, oliveTree, planterBed, sofa } from './meridianAtrium';

/**
 * LoftLife Meridian — finishing kit.
 *
 * The plan builder (resortBuilding.ts) lays out every level from
 * shared/resort-architecture.mjs: plates, walls, openings and the furniture
 * that carries seats and prompts. This module adds the finish the atrium set
 * as the standard: travertine, bronze and walnut, lit shopfronts with their
 * names over the door, floor finishes that say what each room is from the
 * aerial camera, and the set pieces of the venues (club, music hall, arena,
 * casino salons, food hall, dock, metro).
 *
 * Anything hung near a ceiling goes into `upper`, which the builder registers
 * with the interior occlusion so the aerial camera sees through it while the
 * first-person camera sees the full room.
 */

export type Rect = { x: number; z: number; w: number; d: number };
export type Side = 'north' | 'south' | 'east' | 'west';
export type Opening = { side: Side; at: number; width: number };
type Blocker = { x: number; z: number; hw: number; hd: number };
type Seat = { id: string; label: string; x: number; z: number; y?: number; yaw: number; kind: 'sofa' | 'chair' | 'lounger' | 'bench' };
type Anchor = {
  id: string;
  label: string;
  hint: string;
  x: number;
  z: number;
  range?: number;
  serves?: 'meal' | 'drink' | 'both';
  opens?: 'clothing' | 'furniture';
};
export interface FinishSink {
  blockers: Blocker[];
  seats: Seat[];
  anchors: Anchor[];
}
export interface PlanRoom {
  id: string;
  name: string;
  kind: string;
  rect: Rect;
  /** Public service rooms (for example the atrium restrooms) get a frontage. */
  access?: string;
}

export type Theme =
  | 'fashion' | 'beauty' | 'market' | 'home' | 'dining' | 'foodhall' | 'bar' | 'arcade'
  | 'casino' | 'highlimit' | 'vip' | 'club' | 'dj' | 'music' | 'arena' | 'lounge'
  | 'spa' | 'gym' | 'library' | 'garden' | 'event' | 'kitchen' | 'dock' | 'office'
  | 'restroom' | 'store' | 'service' | 'frontdesk'
  | 'karaoke' | 'cinema' | 'pool';

/** What a plan room is, read from its id and name. */
export function themeFor(space: { id: string; name: string; kind: string }): Theme {
  const n = `${space.id} ${space.name}`.toLowerCase();
  // Reception and the service desks are front desks whether the plan files
  // them as service or as an open amenity in the atrium.
  if (/reception|front desk|frontdesk|concierge|guest services|journey desk/.test(n)) return 'frontdesk';
  if (space.kind === 'service') {
    if (n.includes('kitchen') || n.includes('bakery')) return 'kitchen';
    if (n.includes('loading')) return 'dock';
    if (n.includes('restroom') || n.includes('locker') || n.includes('changing')) return 'restroom';
    if (
      n.includes('reception') || n.includes('concierge') || n.includes('guest services') ||
      n.includes('information') || n.includes('directory') || n.includes('check-out') ||
      n.includes('check-in') || n.includes('journey desk')
    ) return 'frontdesk';
    if (n.includes('office') || n.includes('operations') || n.includes('management') || n.includes('security') || n.includes('cashier') || n.includes('cage')) return 'office';
    if (n.includes('stock') || n.includes('storage') || n.includes('larder') || n.includes('store') || n.includes('linen') || n.includes('housekeeping')) return 'store';
    return 'service';
  }
  if (n.includes('nightclub')) return 'club';
  // A karaoke room is its own kind of venue: a private booth with a screen,
  // not a dance floor and not a sofa lounge.
  if (n.includes('karaoke')) return 'karaoke';
  if (n.includes('cinema') || n.includes('screening room')) return 'cinema';
  if (n.includes('billiard') || n.includes('pool hall') || n.includes('pool-hall')) return 'pool';
  if (n.includes('dj stage')) return 'dj';
  if (n.includes('music')) return 'music';
  // "Arcade & Competition Hall" is an arcade, not an arena: check the arcade
  // word first so the giant arena screen is not built in the cabinet hall.
  if (n.includes('arcade') || n.includes('game lounge')) return 'arcade';
  if (n.includes('competition') || n.includes('arena')) return 'arena';
  // "Private Gaming Salon" is a private table room, not a sofa salon: the
  // hyphen-only check missed it and left the salons without a game.
  if (n.includes('private') && (n.includes('gaming') || n.includes('poker'))) return 'highlimit';
  if (n.includes('vip') || n.includes('private salon') || n.includes('private-room') || n.includes('private dining')) return 'vip';
  if (n.includes('high-limit')) return 'highlimit';
  if (n.includes('gaming hall') || n.includes('poker')) return 'casino';
  if (n.includes('food hall') || n.includes('food-hall')) return 'foodhall';
  if (n.includes('bar') && !n.includes('barber')) return 'bar';
  if (n.includes('café') || n.includes('cafe') || n.includes('dining') || n.includes('restaurant') || n.includes('grill') || n.includes('kitchen')) return 'dining';
  if (/\bspa\b/.test(n) || n.includes('treatment') || n.includes('wellness') || n.includes('sauna')) return 'spa';
  if (n.includes('salon') || n.includes('barber') || n.includes('makeup') || n.includes('nail') || n.includes('beauty') || n.includes('fragrance') || n.includes('style studio')) return 'beauty';
  if (n.includes('furniture') || n.includes('living') || n.includes('lighting') || n.includes('interior design') || n.includes('home') || n.includes('concept store')) return 'home';
  if (
    n.includes('atelier') || n.includes('denim') || n.includes('footwear') || n.includes('shoe') || n.includes('accessories') ||
    n.includes('tailoring') || n.includes('preview') || n.includes('boutique') || n.includes('fashion') || n.includes('edit') ||
    n.includes('evening') || n.includes('resortwear') || n.includes('clothing') || n.includes('showroom') || n.includes('display') ||
    n.includes('prow showcase') || n.includes('design studio')
  ) return 'fashion';
  if (n.includes('convenience') || n.includes('sundries') || n.includes('news') || n.includes('goods') || n.includes('specialty') || n.includes('vendor') || n.includes('gift') || n.includes('provisions')) return 'market';
  if (n.includes('fitness') || n.includes('gym')) return 'gym';
  if (n.includes('library') || n.includes('study') || n.includes('reading') || n.includes('bookshop') || n.includes('book shop')) return 'library';
  if (n.includes('garden') || n.includes('terrace')) return 'garden';
  if (n.includes('event') || n.includes('assembly') || n.includes('gathering')) return 'event';
  return 'lounge';
}

const RETAIL: Theme[] = ['fashion', 'beauty', 'market', 'home', 'dining', 'foodhall', 'bar', 'arcade', 'spa', 'library'];

/* ─────────────────────────── textures ─────────────────────────── */

const texCache = new Map<string, THREE.Texture | null>();
function canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeat?: [number, number]) {
  if (texCache.has(key)) return texCache.get(key)!;
  let texture: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      draw(ctx, w, h);
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      if (repeat) {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(repeat[0], repeat[1]);
      }
    }
  }
  texCache.set(key, texture);
  return texture;
}

function carpet(key: string, base: string, line: string, motif: string) {
  return canvasTexture(`carpet-${key}`, 128, 128, (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = line;
    c.lineWidth = 3;
    c.strokeRect(4, 4, w - 8, h - 8);
    c.fillStyle = motif;
    c.beginPath();
    c.moveTo(w / 2, 22);
    c.lineTo(w - 22, h / 2);
    c.lineTo(w / 2, h - 22);
    c.lineTo(22, h / 2);
    c.closePath();
    c.fill();
    c.fillStyle = line;
    c.beginPath();
    c.arc(w / 2, h / 2, 9, 0, Math.PI * 2);
    c.fill();
  });
}

function planks(key: string, a: string, b: string, seam: string) {
  return canvasTexture(`planks-${key}`, 128, 128, (c, w, h) => {
    for (let i = 0; i < 8; i += 1) {
      c.fillStyle = i % 2 ? a : b;
      c.fillRect(0, i * 16, w, 16);
      c.fillStyle = seam;
      c.fillRect(0, i * 16, w, 1.5);
      c.fillRect(((i * 37) % 96) + 16, i * 16, 1.5, 16);
    }
  });
}

function tiles(key: string, a: string, b: string, grout: string, n = 4) {
  return canvasTexture(`tiles-${key}`, 128, 128, (c, w, h) => {
    const s = w / n;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        c.fillStyle = (i + j) % 2 ? a : b;
        c.fillRect(i * s, j * s, s, s);
      }
    }
    c.strokeStyle = grout;
    c.lineWidth = 1.5;
    for (let i = 0; i <= n; i += 1) {
      c.beginPath();
      c.moveTo(i * s, 0);
      c.lineTo(i * s, h);
      c.moveTo(0, i * s);
      c.lineTo(w, i * s);
      c.stroke();
    }
  });
}

const GOODS_PALETTES: Record<string, string[]> = {
  fashion: ['#e8dccb', '#2c2a2e', '#a3473b', '#c9a46a', '#6d7f8f', '#f1ece4', '#5b4a3c', '#b98a86'],
  beauty: ['#f3d6d0', '#d9a7a0', '#efe6dc', '#c8a06a', '#b98a86', '#ffffff', '#8c5a6a'],
  market: ['#d1493f', '#f2c14e', '#3a7d44', '#2f6fa8', '#f6efe2', '#e07b39', '#6b4e9b'],
  home: ['#c9b89a', '#7a5a3c', '#e9e1d2', '#4e5d4a', '#b07a4a', '#2f3135'],
  bar: ['#c98b3a', '#7fa36a', '#a8c4d8', '#d8c07a', '#9a3b2e', '#e8e0c8'],
  library: ['#6b2e2a', '#2f4a3f', '#a07a3c', '#1f3550', '#7a6a52', '#c0a878', '#3a2a22'],
  foodhall: ['#f4e3c1', '#c0392b', '#e67e22', '#27ae60', '#f1c40f'],
  dining: ['#f4e3c1', '#c98b3a', '#7a5a3c'],
  arcade: ['#ff4fa3', '#36d1ff', '#ffe14d', '#7c4dff', '#4dff88'],
  spa: ['#e9e1d2', '#c8d6c4', '#d8cdbb', '#a8b8a0'],
};

/** A lit shelf of merchandise, drawn once per theme. */
function goodsTexture(theme: string) {
  const colors = GOODS_PALETTES[theme] ?? GOODS_PALETTES.market;
  return canvasTexture(`goods-${theme}`, 256, 128, (c, w, h) => {
    c.fillStyle = theme === 'arcade' ? '#120f1f' : theme === 'bar' ? '#2a1d14' : '#efe4d0';
    c.fillRect(0, 0, w, h);
    let seed = theme.length * 97;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    if (theme === 'fashion') {
      c.fillStyle = '#9a7340';
      c.fillRect(8, 18, w - 16, 3);
      for (let x = 14; x < w - 14; x += 13) {
        c.fillStyle = colors[Math.floor(rnd() * colors.length)];
        const len = 50 + rnd() * 40;
        c.fillRect(x, 22, 10, len);
      }
      c.fillStyle = '#d9ccb5';
      c.fillRect(0, h - 14, w, 14);
      return;
    }
    const rows = 3;
    for (let r = 0; r < rows; r += 1) {
      const y = 12 + r * 38;
      c.fillStyle = theme === 'bar' ? '#d8954f' : '#9a7340';
      c.fillRect(0, y + 30, w, 4);
      for (let x = 6; x < w - 8; ) {
        const iw = theme === 'library' ? 5 + rnd() * 5 : theme === 'bar' || theme === 'beauty' ? 7 + rnd() * 5 : 10 + rnd() * 14;
        const ih = theme === 'library' ? 20 + rnd() * 9 : 12 + rnd() * 16;
        c.fillStyle = colors[Math.floor(rnd() * colors.length)];
        c.fillRect(x, y + 30 - ih, iw, ih);
        x += iw + (theme === 'library' ? 1 : 4);
      }
    }
  });
}

function signTex(text: string, sub?: string, palette: 'walnut' | 'neon' | 'stone' = 'walnut') {
  return canvasTexture(`sign-${palette}-${text}-${sub ?? ''}`, 512, 96, (c, w, h) => {
    c.fillStyle = palette === 'neon' ? '#140f1c' : palette === 'stone' ? '#d8cbb2' : '#2a2119';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = palette === 'neon' ? '#ff5fb0' : '#b8894a';
    c.lineWidth = 4;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = sub ? 34 : 40;
    c.font = `600 ${size}px Georgia, 'Times New Roman', serif`;
    while (c.measureText(text.toUpperCase()).width > w - 40 && size > 14) {
      size -= 2;
      c.font = `600 ${size}px Georgia, 'Times New Roman', serif`;
    }
    c.fillStyle = palette === 'neon' ? '#ffd6ef' : palette === 'stone' ? '#3a2a1c' : '#e9c98a';
    c.fillText(text.toUpperCase(), w / 2, sub ? h / 2 - 12 : h / 2 + 2);
    if (sub) {
      c.font = `500 18px Georgia, serif`;
      c.fillStyle = palette === 'neon' ? '#8fe3ff' : '#cdb48a';
      c.fillText(sub, w / 2, h / 2 + 24);
    }
  });
}

/* ─────────────────────────── materials ─────────────────────────── */

function std(color: number, options: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...options });
}
function glow(color: number, emissive: number, intensity = 1) {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.5 });
}

export const F = {
  felt: std(0x1f5a44, { roughness: 0.9 }),
  feltRed: std(0x6e1e28, { roughness: 0.9 }),
  velvet: std(0x5a1f2e, { roughness: 0.85 }),
  velvetNavy: std(0x1f2a44, { roughness: 0.85 }),
  leather: M.leather,
  leatherDark: std(0x3a2418, { roughness: 0.55 }),
  steel: std(0xb8bcc0, { roughness: 0.32, metalness: 0.75 }),
  concrete: std(0x8d8a84, { roughness: 0.95 }),
  charcoal: std(0x24262b, { roughness: 0.6 }),
  black: std(0x111114, { roughness: 0.35 }),
  hazard: std(0xd8a21c, { roughness: 0.7 }),
  shutter: std(0x9aa0a6, { roughness: 0.6, metalness: 0.4 }),
  pallet: std(0xa98252, { roughness: 0.9 }),
  crate: std(0xc2a074, { roughness: 0.9 }),
  marbleWhite: std(0xe8e2d8, { roughness: 0.35 }),
  mirror: std(0xcfd8dc, { roughness: 0.08, metalness: 0.9 }),
  cove: glow(0xffe2b0, 0xffb764, 1.1),
  pink: glow(0xffc2dc, 0xff4fa3, 1.4),
  cyan: glow(0xbfefff, 0x36c8ff, 1.4),
  violet: glow(0xd6c2ff, 0x7c4dff, 1.3),
  amber: glow(0xffe2b0, 0xffa640, 1.3),
  screen: glow(0x10202c, 0x2f83b8, 0.9),
  bulb: glow(0xfff1cf, 0xffc97a, 1.5),
};

const floorCache = new Map<Theme, THREE.Material>();
function floorMat(theme: Theme): THREE.Material | null {
  if (floorCache.has(theme)) return floorCache.get(theme)!;
  let mat: THREE.Material | null = null;
  const tex = (t: THREE.Texture | null, color = 0xffffff, rough = 0.7) => std(color, { map: t ?? undefined, roughness: rough });
  switch (theme) {
    case 'fashion': mat = tex(planks('oak', '#c9a77a', '#bf9c6e', '#8c6a44'), 0xffffff, 0.55); break;
    case 'home': mat = tex(planks('walnut', '#8a6644', '#7d5b3b', '#4e3320'), 0xffffff, 0.55); break;
    case 'beauty': mat = tex(tiles('blush', '#e6d3c8', '#dcc6b9', '#c8ab9a'), 0xffffff, 0.4); break;
    case 'market': mat = tex(tiles('terrazzo', '#c9b596', '#bfa98a', '#9a8466'), 0xffffff, 0.5); break;
    case 'dining': case 'foodhall': mat = tex(tiles('travertine', '#c2ab8a', '#b39c7c', '#8a7860', 2), 0xffffff, 0.5); break;
    case 'bar': mat = tex(planks('bar', '#5a3c26', '#4e3320', '#2a1a10'), 0xffffff, 0.45); break;
    case 'arcade': mat = tex(carpet('arcade', '#1a1430', '#36d1ff', '#3a1f5c')); break;
    case 'casino': mat = tex(carpet('casino', '#5a1a24', '#c99a4a', '#7a2a30')); break;
    case 'highlimit': mat = tex(carpet('highlimit', '#123528', '#c99a4a', '#1d4a38')); break;
    case 'vip': mat = tex(carpet('vip', '#3a1a34', '#c99a4a', '#4e2446')); break;
    case 'club': case 'dj': mat = std(0x2c2638, { roughness: 0.4, metalness: 0.1, emissive: 0x241c38, emissiveIntensity: 0.22 }); break;
    case 'music': mat = tex(planks('stage', '#3a2a1e', '#33251a', '#1a120c')); break;
    case 'arena': mat = std(0x3b4048, { roughness: 0.6, emissive: 0x161a22, emissiveIntensity: 0.4 }); break;
    case 'lounge': mat = tex(carpet('lounge', '#6f5a4a', '#b8894a', '#7d6654')); break;
    case 'library': mat = tex(carpet('library', '#2f4a3f', '#b8894a', '#365646')); break;
    case 'garden': mat = tex(planks('teak', '#9a6b44', '#8a5c34', '#5a3a20'), 0xffffff, 0.8); break;
    case 'spa': mat = tex(tiles('spa', '#ddd3c2', '#d4c9b6', '#b8ab94', 2), 0xffffff, 0.45); break;
    case 'gym': mat = std(0x3a3d42, { roughness: 0.92 }); break;
    case 'event': mat = tex(planks('event', '#b08a5c', '#a57f52', '#7a5a3c')); break;
    case 'kitchen': case 'restroom': mat = tex(tiles('white', '#e4e0d8', '#dcd7cd', '#b8b2a6', 8), 0xffffff, 0.35); break;
    case 'dock': case 'store': case 'service': mat = F.concrete; break;
    case 'office': mat = tex(carpet('office', '#5e636b', '#70757d', '#666b73')); break;
  }
  if (mat && (mat as THREE.MeshStandardMaterial).map) {
    const map = (mat as THREE.MeshStandardMaterial).map!;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
  }
  floorCache.set(theme, mat!);
  return mat;
}

const goodsMatCache = new Map<string, THREE.Material>();
function goodsMat(theme: string, lit = true) {
  const key = `${theme}-${lit}`;
  if (goodsMatCache.has(key)) return goodsMatCache.get(key)!;
  const map = goodsTexture(theme);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: map ?? undefined,
    emissive: lit ? 0xffffff : 0x000000,
    emissiveMap: lit && map ? map : undefined,
    emissiveIntensity: lit ? 0.42 : 0,
    roughness: 0.6,
    // A stocked wall panel hangs on a room face; seen from the room side of a
    // shell it must not fall back to the void behind the wall.
    side: THREE.DoubleSide,
  });
  goodsMatCache.set(key, mat);
  return mat;
}

function signMat(text: string, sub?: string, palette: 'walnut' | 'neon' | 'stone' = 'walnut') {
  const map = signTex(text, sub, palette);
  if (!map) return M.bronzeDark;
  return new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: palette === 'neon' ? 0.9 : 0.5, roughness: 0.5 });
}

/* ─────────────────────────── geometry helpers ─────────────────────────── */

const planeGeo = new THREE.PlaneGeometry(1, 1);

/** A vertical plane of size w × h, centred at (x, y, z), facing yaw ry. */
export function panel(parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, x: number, y: number, z: number, ry: number) {
  const mesh = new THREE.Mesh(planeGeo, mat);
  mesh.scale.set(w, h, 1);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  parent.add(mesh);
  return mesh;
}

/** A floor finish with its texture repeated at roughly `tile` metres. */
export function floorFinish(parent: THREE.Object3D, theme: Theme, rect: Rect, inset = 0.14, tile = 2) {
  const base = floorMat(theme);
  if (!base) return null;
  const w = rect.w - inset * 2;
  const d = rect.d - inset * 2;
  if (w <= 0.4 || d <= 0.4) return null;
  let mat = base;
  const map = (base as THREE.MeshStandardMaterial).map;
  if (map) {
    const own = (base as THREE.MeshStandardMaterial).clone();
    own.map = map.clone();
    own.map.needsUpdate = true;
    own.map.repeat.set(Math.max(1, w / tile), Math.max(1, d / tile));
    mat = own;
  }
  return flat(parent, mat, w, d, rect.x + rect.w / 2, 0.012, rect.z + rect.d / 2);
}

/** Where a side of a room is, its length and the yaw that faces out of the room. */
function sideFrame(rect: Rect, side: Side) {
  switch (side) {
    case 'north': return { along: 'x' as const, line: rect.z, from: rect.x, to: rect.x + rect.w, out: -1, ry: Math.PI };
    case 'south': return { along: 'x' as const, line: rect.z + rect.d, from: rect.x, to: rect.x + rect.w, out: 1, ry: 0 };
    case 'west': return { along: 'z' as const, line: rect.x, from: rect.z, to: rect.z + rect.d, out: -1, ry: -Math.PI / 2 };
    case 'east': return { along: 'z' as const, line: rect.x + rect.w, from: rect.z, to: rect.z + rect.d, out: 1, ry: Math.PI / 2 };
  }
}

function onFace(rect: Rect, side: Side, t: number, offset: number) {
  const f = sideFrame(rect, side);
  const n = f.line + f.out * offset;
  return f.along === 'x' ? { x: t, z: n, ry: f.ry } : { x: n, z: t, ry: f.ry };
}

const opposite: Record<Side, Side> = { north: 'south', south: 'north', east: 'west', west: 'east' };

/* ─────────────────────────── shopfront ─────────────────────────── */

/**
 * The street face of a room on its circulation side: a lit fascia with the
 * room's name, a bronze portal round the opening, lit display windows either
 * side and a warm cove line along the top of the wall.
 */
export function shopfront(parent: THREE.Object3D, room: PlanRoom, front: Opening, wallHeight: number, theme: Theme) {
  const f = sideFrame(room.rect, front.side);
  const len = f.to - f.from;
  const faceOff = 0.125;
  const neon = ['club', 'dj', 'arcade', 'arena', 'music'].includes(theme);
  // Fascia sign.
  // Keep the sign inside the doorway sight line and close to the 512:96
  // texture ratio. The old 6.6 m plate stretched the text and ran off both
  // edges of the screen when the player stood at the door.
  const fw = Math.min(len - 0.6, Math.max(3.0, front.width - 0.4));
  const signHeight = Math.min(0.72, Math.max(0.4, fw / 5.33));
  const fy = Math.min(wallHeight - signHeight / 2 - 0.06, 2.86);
  const fc = Math.min(Math.max(front.at, f.from + fw / 2 + 0.2), f.to - fw / 2 - 0.2);
  const sp = onFace(room.rect, front.side, fc, faceOff + 0.02);
  panel(parent, signMat(room.name, undefined, neon ? 'neon' : 'walnut'), fw, signHeight, sp.x, fy, sp.z, sp.ry);
  // Bronze portal.
  const jambs = [front.at - front.width / 2 - 0.07, front.at + front.width / 2 + 0.07];
  for (const t of jambs) {
    const p = onFace(room.rect, front.side, t, faceOff);
    const b = block(parent, M.bronze, f.along === 'x' ? 0.14 : 0.1, 2.42, f.along === 'x' ? 0.1 : 0.14, p.x, 0, p.z);
    b.castShadow = false;
  }
  {
    const p = onFace(room.rect, front.side, front.at, faceOff);
    block(parent, M.bronze, f.along === 'x' ? front.width + 0.28 : 0.1, 0.14, f.along === 'x' ? 0.1 : front.width + 0.28, p.x, 2.32, p.z);
  }
  // Display windows.
  if (RETAIL.includes(theme)) {
    const segs: [number, number][] = [
      [f.from + 0.5, front.at - front.width / 2 - 0.55],
      [front.at + front.width / 2 + 0.55, f.to - 0.5],
    ];
    for (const [a, b] of segs) {
      const w = Math.min(b - a, 7);
      if (w < 1.3) continue;
      const c = (a + b) / 2;
      const p = onFace(room.rect, front.side, c, faceOff + 0.01);
      panel(parent, goodsMat(theme === 'foodhall' || theme === 'dining' ? 'dining' : theme), w, 1.9, p.x, 1.25, p.z, p.ry);
      block(parent, M.bronze, f.along === 'x' ? w + 0.1 : 0.08, 0.08, f.along === 'x' ? 0.08 : w + 0.1, p.x, 0.26, p.z);
      block(parent, M.bronze, f.along === 'x' ? w + 0.1 : 0.08, 0.06, f.along === 'x' ? 0.08 : w + 0.1, p.x, 2.2, p.z);
    }
  } else if (neon) {
    for (const t of [f.from + 0.4, f.to - 0.4]) {
      const p = onFace(room.rect, front.side, t, faceOff + 0.01);
      block(parent, theme === 'arcade' || theme === 'arena' ? F.cyan : F.pink, 0.1, Math.min(wallHeight - 0.4, 3.6), 0.1, p.x, 0.1, p.z);
    }
  }
  // Cove line along the top of the face.
  {
    const p = onFace(room.rect, front.side, (f.from + f.to) / 2, faceOff + 0.02);
    const cy = Math.min(wallHeight - 0.12, 3.9);
    block(parent, neon ? (theme === 'club' || theme === 'dj' ? F.pink : F.cyan) : F.cove, f.along === 'x' ? len - 0.2 : 0.05, 0.06, f.along === 'x' ? 0.05 : len - 0.2, p.x, cy, p.z);
  }
}

/** A stocked wall: lit merchandise on the inner face of one side of a room. */
function stockedWall(parent: THREE.Object3D, room: PlanRoom, side: Side, theme: string, height = 2.2, y = 1.35) {
  const f = sideFrame(room.rect, side);
  const len = f.to - f.from;
  const w = Math.min(len - 1.4, 12);
  if (w < 1.2) return;
  const p = onFace(room.rect, side, (f.from + f.to) / 2, -0.125);
  panel(parent, goodsMat(theme, true), w, height, p.x, y, p.z, p.ry + Math.PI);
}

/* ─────────────────────────── set pieces ─────────────────────────── */

export function chandelier(upper: THREE.Object3D, x: number, y: number, z: number, radius = 1.6) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.05, 6, 32), M.bronze);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.62, 0.04, 6, 24), F.cove);
  inner.rotation.x = Math.PI / 2;
  inner.position.y = -0.18;
  g.add(inner);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 4), M.bronzeDark);
  rod.position.y = 0.6;
  g.add(rod);
  upper.add(g);
  return g;
}

export function pendant(upper: THREE.Object3D, x: number, y: number, z: number) {
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 0.34, 12, 1, true), M.bronze);
  shade.position.set(x, y, z);
  upper.add(shade);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.36, 12), F.bulb);
  bulb.rotation.x = Math.PI / 2;
  bulb.position.set(x, y - 0.16, z);
  upper.add(bulb);
}

function stool(parent: THREE.Object3D, x: number, z: number, mat: THREE.Material = F.leatherDark) {
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.16, 0.62, 8), M.bronze);
  leg.position.set(x, 0.31, z);
  parent.add(leg);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), mat);
  seat.position.set(x, 0.66, z);
  parent.add(seat);
}

function feltTable(parent: THREE.Object3D, x: number, z: number, ry: number, felt: THREE.Material) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.08, 28, 1, false, 0, Math.PI), felt);
  top.position.y = 0.82;
  g.add(top);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 8, 28, Math.PI), F.leatherDark);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 0.86;
  g.add(rail);
  block(g, M.walnut, 2.5, 0.12, 0.3, 0, 0.76, -0.05);
  block(g, M.walnut, 0.5, 0.76, 0.5, 0, 0, 0.35);
  for (let i = 0; i < 5; i += 1) {
    const a = Math.PI * (0.12 + i * 0.19);
    stool(g, Math.cos(a) * 1.75, Math.sin(a) * 1.75);
  }
  parent.add(g);
  return g;
}

function slotBank(parent: THREE.Object3D, x: number, z: number, count: number, ry: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  for (let i = 0; i < count; i += 1) {
    const sx = (i - (count - 1) / 2) * 0.82;
    block(g, F.charcoal, 0.74, 1.3, 0.62, sx, 0, 0);
    block(g, F.screen, 0.6, 0.5, 0.04, sx, 1.0, 0.32);
    block(g, i % 2 ? F.pink : F.amber, 0.74, 0.3, 0.6, sx, 1.62, 0);
    block(g, M.bronze, 0.62, 0.08, 0.3, sx, 0.82, 0.38);
  }
  block(g, M.bronze, count * 0.82, 0.08, 0.66, 0, 1.92, 0);
  parent.add(g);
  return g;
}

/* ─────────────────────────── room finishing ─────────────────────────── */

export interface FinishOptions {
  /** The opening onto circulation, when the room has one. */
  front: Opening | null;
  wallHeight: number;
  ceilingHeight: number;
}

/**
 * Finish one plan room. Returns true when the room was fully furnished here,
 * so the generic furnisher should skip it.
 */
export function finishRoom(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions): boolean {
  const theme = themeFor(room);
  const r = room.rect;
  // The residents' kitchen is a home kitchen for the people who live here,
  // not a restaurant line: island, stools, pantry and a table for six.
  if (/residents[- ]kitchen/.test(`${room.id} ${room.name}`.toLowerCase())) {
    return furnishResidentsKitchen(parent, upper, room, sink, options);
  }
  floorFinish(parent, theme, r);
  const publicRoom =
    room.kind !== 'service' && room.kind !== 'circulation' && room.kind !== 'suite' && room.kind !== 'core';
  // A public restroom is a destination too: name it and frame its door instead
  // of leaving a plain white box in the hall.
  if ((publicRoom || room.access === 'public') && options.front) {
    shopfront(parent, room, options.front, options.wallHeight, theme);
  }
  const back: Side = options.front ? opposite[options.front.side] : 'north';
  if (['fashion', 'beauty', 'market', 'home', 'library'].includes(theme) && r.w >= 5 && r.d >= 5) stockedWall(parent, room, back, theme);
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  const id = room.id;
  const big = r.w * r.d > 140;
  if (big && publicRoom && !['club', 'dj', 'arena', 'music', 'garden'].includes(theme)) {
    const lightY = Math.min(options.ceilingHeight - 0.9, 4.2);
    const nx = Math.max(1, Math.round(r.w / 9));
    const nz = Math.max(1, Math.round(r.d / 9));
    for (let i = 0; i < nx; i += 1) {
      for (let j = 0; j < nz; j += 1) {
        const px = r.x + (r.w / nx) * (i + 0.5);
        const pz = r.z + (r.d / nz) * (j + 0.5);
        if (theme === 'casino' || theme === 'highlimit' || theme === 'vip') chandelier(upper, px, lightY, pz, 1.4);
        else pendant(upper, px, lightY, pz);
      }
    }
  }
  switch (theme) {
    case 'karaoke': return furnishKaraoke(parent, upper, room, sink, options);
    case 'cinema': return furnishCinema(parent, room, sink, options);
    case 'pool': return furnishPoolHall(parent, room, sink);
    case 'club': return furnishClub(parent, upper, room, sink, options, false);
    case 'dj': return furnishClub(parent, upper, room, sink, options, true);
    case 'music': return furnishMusic(parent, upper, room, sink, options);
    case 'arena': return furnishArena(parent, room, sink, options);
    case 'vip': return furnishVip(parent, upper, room, sink, options);
    case 'casino': return furnishGaming(parent, room, sink, options, false);
    case 'highlimit': return furnishGaming(parent, room, sink, options, true);
    case 'market': return furnishMarket(parent, upper, room, sink, options);
    case 'foodhall': return furnishFoodHall(parent, room, sink, options);
    case 'dock': return furnishDock(parent, room, sink);
    case 'kitchen': return furnishKitchen(parent, room, sink);
    case 'library': return furnishLibrary(parent, room, sink, options);
    case 'garden': return furnishGarden(parent, room, sink, options);
    case 'event': return furnishEvent(parent, upper, room, sink, options);
    case 'restroom': return furnishRestroom(parent, room, sink, options);
    case 'store': return furnishStore(parent, room, sink, options);
    case 'office': return furnishOfficeRoom(parent, room, sink, options);
    case 'service': return furnishService(parent, room, sink, options);
    case 'frontdesk': return furnishFrontDesk(parent, room, sink, options);
    default:
      void cx; void cz; void id;
      return false;
  }
}

/* ─────────────────── back of house, events and desks ─────────────────── */

/** A point inside a room group, given local offsets and the group's yaw. */
function localPoint(origin: { x: number; z: number; face: number }, lx: number, lz: number) {
  const cos = Math.cos(origin.face);
  const sin = Math.sin(origin.face);
  return { x: origin.x + lx * cos + lz * sin, z: origin.z - lx * sin + lz * cos };
}

/** A plain chair that faces a shared point, with its seat and blocker. */
function chairAt(
  parent: THREE.Object3D,
  sink: FinishSink,
  x: number,
  z: number,
  towardX: number,
  towardZ: number,
  mat: THREE.Material,
  label: string
) {
  const ry = Math.atan2(towardX - x, towardZ - z);
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  block(g, mat, 0.48, 0.44, 0.48, 0, 0, 0);
  block(g, mat, 0.48, 0.55, 0.08, 0, 0.44, -0.2);
  block(g, M.bronze, 0.06, 0.2, 0.4, -0.18, 0.02, 0);
  block(g, M.bronze, 0.06, 0.2, 0.4, 0.18, 0.02, 0);
  parent.add(g);
  sink.blockers.push({ x, z, hw: 0.3, hd: 0.3 });
  sink.seats.push({ id: `${label}-${Math.round(x * 10)}-${Math.round(z * 10)}`, label: 'Chair', x, z, yaw: ry, kind: 'chair' });
}

/** A round banquet table with a cloth, a centrepiece and its ring of chairs. */
function banquetRound(
  parent: THREE.Object3D,
  sink: FinishSink,
  x: number,
  z: number,
  radius: number,
  seatMat: THREE.Material
) {
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.32, 0.74, 20), M.linen);
  cloth.position.set(x, 0.37, z);
  cloth.castShadow = true;
  parent.add(cloth);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.05, 20), M.walnut);
  top.position.set(x, 0.76, z);
  parent.add(top);
  const centre = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.22, 8), M.bronze);
  centre.position.set(x, 0.84, z);
  parent.add(centre);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), F.cove);
  glow.position.set(x, 0.97, z);
  parent.add(glow);
  sink.blockers.push({ x, z, hw: radius, hd: radius });
  const around = 6;
  for (let i = 0; i < around; i += 1) {
    const a = (i / around) * Math.PI * 2 + Math.PI / around;
    const cx = x + Math.cos(a) * (radius + 0.5);
    const cz = z + Math.sin(a) * (radius + 0.5);
    chairAt(parent, sink, cx, cz, x, z, seatMat, 'banquet');
  }
}

/**
 * Assembly and event halls: a lit stage with a lectern and a screen at the
 * back, banquet rounds on the floor, a side credenza and its own lighting.
 * The doorway strip stays clear, so a queued crowd can walk in.
 */
function furnishEvent(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const stage = roomPoint(room, options, 0.5, 2.0);
  const g = new THREE.Group();
  g.position.set(stage.x, 0, stage.z);
  g.rotation.y = stage.face;
  const sw = Math.max(4, Math.min(W - 2.4, 13));
  block(g, F.charcoal, sw, 0.42, 2.6, 0, 0, 0);
  block(g, F.steel, sw, 0.05, 0.08, 0, 0.42, 1.28);
  block(g, F.steel, sw, 0.05, 0.08, 0, 0.42, -1.28);
  panel(g, M.linen, sw, Math.min(options.ceilingHeight - 0.5, 4.4), 0, 2.5, -1.32, 0);
  panel(g, F.screen, Math.max(2, Math.min(sw - 2.6, 9)), 2.1, 0, 2.5, -1.28, 0);
  block(g, M.walnut, 0.8, 1.05, 0.5, -sw / 2 + 1.1, 0.42, 0.5);
  block(g, F.cove, 0.62, 0.05, 0.06, -sw / 2 + 1.1, 1.5, 0.5);
  block(g, M.walnut, 0.8, 1.05, 0.5, sw / 2 - 1.1, 0.42, 0.5);
  parent.add(g);
  addBlockerRot(sink, stage.x, stage.z, sw, 2.6, stage.face);
  const stageFront = localPoint(stage, 0, 2.6);
  sink.anchors.push({
    id: `${room.id}-event-stage`,
    label: room.name,
    hint: 'Take the stage or host the gathering',
    x: stageFront.x,
    z: stageFront.z,
    range: 3.4,
  });

  // Banquet rounds, leaving the aisles and the entrance clear. A shallow
  // gathering room holds the stage only; a round placed past its depth would
  // sit in the next room.
  const twoColumns = W >= 11;
  const radius = twoColumns ? 0.85 : 0.75;
  const fromBack = 6.4;
  const lastRow = D - 1.8;
  const rows = lastRow < fromBack ? 0 : Math.max(1, Math.floor((lastRow - fromBack) / 3.4) + 1);
  for (let row = 0; row < rows; row += 1) {
    const v = Math.min(lastRow, fromBack + row * 3.4);
    const columns = twoColumns ? [0.3, 0.7] : [0.5];
    for (const u of columns) {
      const p = roomPoint(room, options, u, v);
      banquetRound(parent, sink, p.x, p.z, radius, row % 2 ? F.velvet : F.velvetNavy);
    }
  }

  // Credenza with water on the side wall, and a low light on the stage.
  const credLen = Math.min(3.4, D - 6);
  if (credLen > 1.6) {
    const p = roomPoint(room, options, 0.03, D * 0.5);
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    c.rotation.y = p.face + Math.PI / 2;
    block(c, M.walnut, credLen, 0.92, 0.5, 0, 0, 0);
    block(c, M.limestone, credLen + 0.08, 0.05, 0.55, 0, 0.92, 0);
    for (let i = 0; i < Math.floor(credLen / 0.8); i += 1) {
      block(c, F.cove, 0.16, 0.2, 0.16, -credLen / 2 + 0.4 + i * 0.8, 0.97, 0);
    }
    parent.add(c);
    const turned = Math.abs(Math.sin(p.face)) < 0.5;
    sink.blockers.push({ x: p.x, z: p.z, hw: turned ? 0.3 : credLen / 2, hd: turned ? credLen / 2 : 0.3 });
  }
  for (let i = 0; i < 4; i += 1) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.26, 10), F.amber);
    lamp.position.set(stage.x + (i - 1.5) * (sw / 4), Math.min(options.ceilingHeight - 1.6, 4.6), stage.z);
    upper.add(lamp);
  }
  return true;
}

/**
 * Public restrooms: stalls on the back wall, a vanity with basins and mirrors
 * on a side wall, a hand-dryer and a clear walking apron to the door.
 */
function furnishRestroom(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const back = roomPoint(room, options, 0.5, 0.4);
  const stalls = Math.max(2, Math.min(5, Math.floor((W - 1.6) / 1.35)));
  const g = new THREE.Group();
  g.position.set(back.x, 0, back.z);
  g.rotation.y = back.face;
  for (let i = 0; i <= stalls; i += 1) {
    block(g, M.bronzeDark, 0.06, 2.05, 1.45, -((stalls * 1.35) / 2) + i * 1.35, 0, 0.25);
  }
  for (let i = 0; i < stalls; i += 1) {
    const x = -((stalls * 1.35) / 2) + 0.675 + i * 1.35;
    block(g, M.linen, 1.22, 1.95, 0.05, x, 0, 1.0);
    block(g, M.bronze, 0.14, 0.04, 0.14, x + 0.45, 1.02, 1.03);
    block(g, F.marbleWhite, 0.5, 0.42, 0.6, x, 0, -0.05);
  }
  parent.add(g);
  const span = stalls * 1.35;
  const backCentre = localPoint(back, 0, 0.25);
  const turnedBack = Math.abs(Math.sin(back.face)) > 0.5;
  sink.blockers.push({
    x: backCentre.x,
    z: backCentre.z,
    hw: turnedBack ? 0.75 : span / 2,
    hd: turnedBack ? span / 2 : 0.75,
  });

  // Vanity along a side wall, with a mirror above it.
  const vanityLen = Math.max(1.6, Math.min(D - 2.6, 3.6));
  const v = roomPoint(room, options, 0.02, D * 0.55);
  const bar = new THREE.Group();
  bar.position.set(v.x, 0, v.z);
  bar.rotation.y = v.face + Math.PI / 2;
  block(bar, M.walnut, vanityLen, 0.86, 0.5, 0, 0, 0);
  block(bar, F.marbleWhite, vanityLen + 0.06, 0.06, 0.55, 0, 0.86, 0);
  const basins = Math.max(1, Math.floor(vanityLen / 1.2));
  for (let i = 0; i < basins; i += 1) {
    const bx = -vanityLen / 2 + (vanityLen / basins) * (i + 0.5);
    block(bar, F.marbleWhite, 0.44, 0.12, 0.36, bx, 0.86, 0.06);
    block(bar, M.bronze, 0.05, 0.22, 0.05, bx, 0.92, -0.16);
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.0), M.glass);
    mirror.position.set(bx, 1.72, -0.24);
    bar.add(mirror);
    block(bar, F.cove, 0.9, 0.05, 0.04, bx, 2.26, -0.24);
  }
  parent.add(bar);
  sink.blockers.push({ x: v.x, z: v.z, hw: Math.abs(Math.cos(v.face)) > 0.5 ? 0.3 : vanityLen / 2, hd: Math.abs(Math.cos(v.face)) > 0.5 ? vanityLen / 2 : 0.3 });

  // Hand-dryer on the opposite wall.
  const dry = roomPoint(room, options, 0.98, Math.min(D - 1.2, 2.6));
  const dryer = block(parent, F.steel, 0.34, 0.44, 0.2, dry.x, 1.05, dry.z);
  dryer.rotation.y = dry.face - Math.PI / 2;
  sink.anchors.push({
    id: `${room.id}-restroom`,
    label: room.name,
    hint: 'Wash up before the next room',
    x: backCentre.x,
    z: backCentre.z - Math.abs(Math.cos(back.face)) * 1.6,
    range: 3,
  });
  return true;
}

/** A four-board shelving run, sized to the wall it stands against. */
function shelvingRun(parent: THREE.Object3D, x: number, z: number, ry: number, length: number, height = 1.9) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  block(g, M.walnut, length, height, 0.06, 0, 0, -0.22);
  for (const sx of [-length / 2, length / 2]) block(g, M.walnut, 0.06, height, 0.5, sx, 0, 0);
  for (let i = 0; i < 4; i += 1) {
    const y = 0.18 + i * ((height - 0.3) / 4);
    block(g, M.walnut, length, 0.04, 0.48, 0, y, 0);
    block(g, i % 2 ? F.pallet : F.crate, length * 0.72, 0.16, 0.3, (i % 2 ? -1 : 1) * length * 0.06, y + 0.04, 0);
  }
  parent.add(g);
  return g;
}

/**
 * Stockrooms, storage, linen and housekeeping: shelving on the walls, crates
 * and trolleys in the middle, and a clear route to the door.
 */
function furnishStore(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const runLen = Math.max(1.4, Math.min(D - 2.2, 4.2));
  for (const [u, side] of [[0.02, 1], [0.98, -1]] as const) {
    const p = roomPoint(room, options, u, D * 0.52);
    shelvingRun(parent, p.x, p.z, p.face + side * Math.PI / 2, runLen);
    const alongZ = Math.abs(Math.cos(p.face)) > 0.5;
    sink.blockers.push({ x: p.x, z: p.z, hw: alongZ ? 0.3 : runLen / 2, hd: alongZ ? runLen / 2 : 0.3 });
  }
  // A crate island, grouped in pairs and stacked to head height.
  const crates = W > 9 ? 3 : 2;
  for (let i = 0; i < crates; i += 1) {
    const v = Math.min(D - 1.9, 2.4 + (i % 2) * 1.4);
    const p = roomPoint(room, options, 0.5 + (i - (crates - 1) / 2) * 0.18, v);
    const stack = 1 + (i % 2);
    for (let s = 0; s < stack; s += 1) block(parent, i % 2 ? F.crate : F.pallet, 0.9, 0.6, 0.7, p.x, s * 0.62, p.z);
    sink.blockers.push({ x: p.x, z: p.z, hw: 0.5, hd: 0.4 });
  }
  // Trolley and a packing table, only where there is width for one.
  if (W >= 5.6 && D >= 4.5) {
    const t = roomPoint(room, options, 0.66, D - 1.9);
    block(parent, F.steel, 1.4, 0.06, 0.6, t.x, 0.86, t.z);
    for (const sx of [-0.6, 0.6]) block(parent, F.steel, 0.06, 0.86, 0.06, t.x + sx, 0, t.z - 0.24);
    for (const sz of [-0.24, 0.24]) block(parent, F.steel, 0.06, 0.86, 0.06, t.x - 0.6, 0, t.z + sz);
    sink.blockers.push({ x: t.x, z: t.z, hw: 0.72, hd: 0.32 });
  }
  const shelf = roomPoint(room, options, 0.5, 0.45);
  sink.anchors.push({
    id: `${room.id}-store`,
    label: room.name,
    hint: 'Check the stock and the linen count',
    x: shelf.x,
    z: shelf.z + Math.cos(shelf.face) * 1.4,
    range: 3,
  });
  return true;
}

/**
 * Offices: back-to-back desk pods with monitors, a meeting table, a credenza
 * and a whiteboard. Every desk keeps its chair and a walking gap.
 */
function furnishOfficeRoom(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const pods = Math.max(1, Math.min(4, Math.floor((W - 2) / 2.8)));
  for (let i = 0; i < pods; i += 1) {
    const u = pods === 1 ? 0.5 : 0.22 + (0.56 / (pods - 1)) * i;
    const p = roomPoint(room, options, u, 2.2);
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.face;
    block(g, M.walnut, 1.7, 0.05, 0.9, 0, 0.72, 0);
    for (const sx of [-0.75, 0.75]) block(g, M.bronze, 0.06, 0.72, 0.7, sx, 0, 0);
    panel(g, F.screen, 0.56, 0.34, 0, 1.02, -0.4, 0);
    block(g, M.bronzeDark, 0.12, 0.03, 0.16, 0, 0.74, 0.26);
    parent.add(g);
    const seat = localPoint(p, 0, 0.95);
    chairAt(parent, sink, seat.x, seat.z, p.x, p.z, F.leatherDark, `desk-${i}`);
    sink.blockers.push({ x: p.x, z: p.z, hw: Math.abs(Math.cos(p.face)) > 0.5 ? 0.9 : 0.5, hd: Math.abs(Math.cos(p.face)) > 0.5 ? 0.5 : 0.9 });
  }
  // Meeting table in the middle of the room, clear of the entrance.
  if (D >= 9 && W >= 5) {
    const m = roomPoint(room, options, 0.5, D * 0.62);
    const mg = new THREE.Group();
    mg.position.set(m.x, 0, m.z);
    mg.rotation.y = m.face;
    block(mg, M.walnut, 2.6, 0.06, 1.1, 0, 0.73, 0);
    for (const sx of [-1.1, 1.1]) block(mg, M.bronze, 0.08, 0.73, 0.9, sx, 0, 0);
    panel(mg, F.cove, 2.2, 0.03, 0, 0.82, 0, 0);
    parent.add(mg);
    sink.blockers.push({ x: m.x, z: m.z, hw: Math.abs(Math.cos(m.face)) > 0.5 ? 1.35 : 0.6, hd: Math.abs(Math.cos(m.face)) > 0.5 ? 0.6 : 1.35 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i += 1) {
        const seat = localPoint(m, (i - 0.5) * 1.1, side * 0.95);
        chairAt(parent, sink, seat.x, seat.z, m.x, m.z, F.leather, 'meeting');
      }
    }
    // Whiteboard on a side wall, never across the doorway.
    const wb = roomPoint(room, options, 0.015, D * 0.55);
    panel(parent, M.linen, Math.min(D - 3, 2.8), 1.2, wb.x, 1.75, wb.z, wb.face + Math.PI / 2);
  }
  const c = roomPoint(room, options, 0.9, 1.2);
  block(parent, M.walnut, 0.5, 1.05, 1.4, c.x, 0, c.z);
  sink.blockers.push({ x: c.x, z: c.z, hw: 0.3, hd: 0.75 });
  sink.anchors.push({
    id: `${room.id}-office`,
    label: room.name,
    hint: 'Use the desk and the meeting table',
    x: c.x,
    z: c.z + Math.cos(c.face) * 0.9,
    range: 3,
  });
  return true;
}

/**
 * Back-of-house service rooms. The room's name picks the fit-out: a plant
 * room gets boilers and a pipe run, staff facilities get lockers and a break
 * table, porters get luggage racks, and any other service room gets utility
 * shelving, a sink and a noticeboard.
 */
function furnishService(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const n = `${room.id} ${room.name}`.toLowerCase();
  if (n.includes('plant') || n.includes('maintenance') || n.includes('boiler')) {
    const p = roomPoint(room, options, 0.5, D * 0.62);
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.face;
    const units = Math.max(2, Math.min(4, Math.floor((W - 1.4) / 2.2)));
    for (let i = 0; i < units; i += 1) {
      const sx = -((units - 1) * 2.0) / 2 + i * 2.0;
      block(g, F.shutter, 1.5, 1.9, 1.1, sx, 0, 0);
      block(g, F.charcoal, 0.5, 0.4, 0.06, sx, 1.3, 0.57);
      block(g, F.steel, 0.2, 1.2, 0.2, sx + 0.5, 1.9, -0.2);
    }
    block(g, F.steel, Math.min(W - 1.2, 6), 0.14, 0.14, 0, 2.5, -0.75);
    parent.add(g);
    addBlockerRot(sink, p.x, p.z, units * 2.0, 1.2, p.face);
    const line = roomPoint(room, options, 0.5, 1.2);
    flat(parent, F.hazard, Math.min(W - 1, 6), 0.14, line.x, 0.02, line.z);
    const bench = roomPoint(room, options, 0.08, D * 0.3);
    block(parent, M.walnut, 0.5, 0.9, Math.min(D - 2, 2.4), bench.x, 0, bench.z);
    sink.blockers.push({ x: bench.x, z: bench.z, hw: 0.3, hd: Math.min(D - 2, 2.4) / 2 });
    sink.anchors.push({ id: `${room.id}-plant`, label: room.name, hint: 'Check the plant and the risers', x: p.x, z: p.z + Math.cos(p.face) * 2.2, range: 3 });
    return true;
  }

  // Tiny ice, vending and store cupboards: one compact unit and its prompt.
  if (W < 3.6 || D < 3.6) {
    const p = roomPoint(room, options, 0.5, 0.55);
    const cw = Math.max(0.7, Math.min(W - 0.7, 1.3));
    const c = new THREE.Group();
    c.position.set(p.x, 0, p.z);
    c.rotation.y = p.face;
    block(c, F.charcoal, cw, 1.85, 0.7, 0, 0, 0);
    block(c, F.cove, cw * 0.72, 0.8, 0.05, 0, 0.85, 0.36);
    block(c, F.steel, cw * 0.9, 0.04, 0.6, 0, 1.86, 0);
    parent.add(c);
    addBlockerRot(sink, p.x, p.z, cw, 0.75, p.face);
    sink.anchors.push({ id: `${room.id}-service`, label: room.name, hint: 'Use the vending unit', x: p.x, z: p.z + Math.cos(p.face) * 1.0, range: 2.2 });
    return true;
  }

  if (n.includes('luggage') || n.includes('porter')) {
    const racks = Math.max(2, Math.min(4, Math.floor((W - 1.6) / 1.8)));
    for (let i = 0; i < racks; i += 1) {
      const p = roomPoint(room, options, 0.2 + i * 0.2, 2.0);
      block(parent, M.bronze, 1.3, 0.08, 0.5, p.x, 1.0, p.z);
      for (const sx of [-0.6, 0.6]) block(parent, M.bronze, 0.05, 1.0, 0.05, p.x + sx, 0, p.z);
      block(parent, F.leather, 0.6, 0.4, 0.4, p.x, 0.3, p.z);
      sink.blockers.push({ x: p.x, z: p.z, hw: 0.7, hd: 0.3 });
    }
    // Porter desk on a side wall, so the doorway stays free.
    const desk = roomPoint(room, options, 0.03, D * 0.55);
    const dg = new THREE.Group();
    dg.position.set(desk.x, 0, desk.z);
    dg.rotation.y = desk.face + Math.PI / 2;
    block(dg, M.walnut, 2.0, 1.0, 0.6, 0, 0, 0);
    block(dg, M.limestone, 2.1, 0.06, 0.65, 0, 1.0, 0);
    parent.add(dg);
    sink.blockers.push({ x: desk.x, z: desk.z, hw: 0.35, hd: 1.05 });
    sink.anchors.push({ id: `${room.id}-porters`, label: room.name, hint: 'Leave a bag with the porters', x: desk.x + Math.sin(desk.face + Math.PI / 2) * 1.1, z: desk.z + Math.cos(desk.face + Math.PI / 2) * 1.1, range: 3 });
    return true;
  }

  // Staff room: lockers, a break table with chairs, a noticeboard and vending.
  const lockers = Math.max(2, Math.min(6, Math.floor((W - 1.4) / 0.9)));
  const lp = roomPoint(room, options, 0.5, 0.55);
  const lg = new THREE.Group();
  lg.position.set(lp.x, 0, lp.z);
  lg.rotation.y = lp.face;
  for (let i = 0; i < lockers; i += 1) {
    const sx = -((lockers - 1) * 0.82) / 2 + i * 0.82;
    block(lg, F.shutter, 0.78, 1.95, 0.46, sx, 0, 0);
    block(lg, F.charcoal, 0.5, 0.03, 0.03, sx, 1.45, 0.24);
    block(lg, M.bronze, 0.08, 0.14, 0.04, sx + 0.24, 1.2, 0.24);
  }
  parent.add(lg);
  addBlockerRot(sink, lp.x, lp.z, lockers * 0.82, 0.5, lp.face);

  const tableLen = Math.min(W - 2.6, 2.6);
  if (tableLen > 1.4 && D > 5) {
    const t = roomPoint(room, options, 0.5, D * 0.62);
    block(parent, M.walnut, tableLen, 0.74, 0.9, t.x, 0, t.z);
    sink.blockers.push({ x: t.x, z: t.z, hw: tableLen / 2, hd: 0.55 });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i += 1) {
        const seatX = t.x + (i - 0.5) * (tableLen * 0.45);
        chairAt(parent, sink, seatX, t.z + side * 0.85, t.x, t.z, F.leatherDark, 'break');
      }
    }
    block(parent, F.screen, 0.8, 0.55, 0.06, t.x, 1.5, t.z - 0.9);
    for (let i = 0; i < Math.max(1, Math.floor(tableLen / 1.2)); i += 1) {
      block(parent, F.cove, 0.12, 0.16, 0.12, t.x - tableLen / 2 + 0.5 + i * 1.2, 0.78, t.z);
    }
  }
  const nb = roomPoint(room, options, 1, D * 0.72);
  panel(parent, goodsMat('market'), Math.min(D - 2, 1.6), 1.0, nb.x, 1.55, nb.z, nb.face - Math.PI / 2);
  const vend = roomPoint(room, options, 0.03, D * 0.3);
  block(parent, F.charcoal, 0.9, 1.9, 0.7, vend.x, 0, vend.z);
  block(parent, F.cove, 0.6, 0.9, 0.05, vend.x, 0.8, vend.z + 0.4);
  sink.blockers.push({ x: vend.x, z: vend.z, hw: 0.5, hd: 0.4 });
  sink.anchors.push({ id: `${room.id}-staff`, label: room.name, hint: 'Take a break between shifts', x: lp.x, z: lp.z + Math.cos(lp.face) * 1.6, range: 3 });
  return true;
}

/**
 * A true front desk: a stone-topped counter on the back wall, a lit shelf of
 * records behind it, a terminal, a bell, staff stools and a signage fascia.
 * Used by the information desk, guest services, the directory and the check-in
 * desks that are not part of the open atrium.
 */
function furnishFrontDesk(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const p = roomPoint(room, options, 0.5, 1.3);
  const cw = Math.max(2.2, Math.min(W - 2, 4.8));
  const g = new THREE.Group();
  g.position.set(p.x, 0, p.z);
  g.rotation.y = p.face;
  block(g, M.walnut, cw, 1.0, 0.72, 0, 0, 0);
  block(g, M.limestone, cw + 0.12, 0.06, 0.8, 0, 1.0, 0);
  block(g, M.bronze, cw + 0.14, 0.05, 0.06, 0, 0.16, 0.36);
  // Terminal, bell and a card reader on the counter.
  block(g, F.screen, 0.5, 0.34, 0.04, -cw * 0.18, 1.06, -0.1);
  block(g, M.bronze, 0.06, 0.12, 0.06, -cw * 0.18, 1.0, 0.16);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.1, 12), M.bronze);
  bell.position.set(cw * 0.3, 1.08, 0.12);
  g.add(bell);
  // Records shelf behind the desk, lit.
  block(g, M.walnut, cw * 0.9, 1.8, 0.4, 0, 0, -0.95);
  for (let i = 0; i < 3; i += 1) block(g, M.walnut, cw * 0.86, 0.04, 0.42, 0, 0.4 + i * 0.5, -0.95);
  panel(g, goodsMat('market'), cw * 0.8, 0.42, 0, 0.62, -0.74, 0);
  block(g, F.cove, cw * 0.86, 0.05, 0.04, 0, 1.86, -0.72);
  parent.add(g);
  addBlockerRot(sink, p.x, p.z, cw, 1.5, p.face);
  // Staff stools behind the counter.
  for (const sx of [-cw * 0.24, cw * 0.24]) {
    const seat = localPoint(p, sx, -0.62);
    stool(parent, seat.x, seat.z);
  }
  // Finished feature wall behind the desk: fluted walnut, bronze trim, a lit
  // wordmark and two sconces. It gives reception a clear identity from the
  // arrival hall instead of a blank masonry face.
  {
    const fw = roomPoint(room, options, 0.5, 0.14);
    const wall = new THREE.Group();
    wall.position.set(fw.x, 0, fw.z);
    wall.rotation.y = fw.face;
    const fwW = Math.min(W - 1.2, 7.2);
    block(wall, M.walnut, fwW, 3.7, 0.16, 0, 0, 0.08);
    for (let i = 0; i < 13; i += 1) {
      const fx = -fwW / 2 + 0.3 + ((fwW - 0.6) / 12) * i;
      block(wall, M.bronze, 0.045, 3.55, 0.05, fx, 0.05, 0.19);
    }
    block(wall, M.bronze, fwW + 0.12, 0.08, 0.22, 0, 3.7, 0.06);
    block(wall, M.bronze, fwW + 0.12, 0.08, 0.22, 0, 0, 0.06);
    block(wall, F.cove, fwW - 0.5, 0.06, 0.06, 0, 3.55, 0.23);
    panel(wall, signMat('MERIDIAN', 'Front Desk · Check-in · Concierge'), Math.min(fwW - 1.4, 4.6), 0.9, 0, 2.62, 0.23, 0);
    for (const sx of [-fwW / 2 + 0.75, fwW / 2 - 0.75]) {
      block(wall, M.bronze, 0.16, 0.62, 0.1, sx, 2.1, 0.22);
      block(wall, F.cove, 0.12, 0.5, 0.04, sx, 2.16, 0.29);
    }
    parent.add(wall);
  }
  // Fascia sign above the desk, on the back wall.
  const fs = roomPoint(room, options, 0.5, 0.32);
  panel(parent, signMat(room.name, 'Meridian guest services'), Math.min(W - 2, 4.2), 0.6, fs.x, Math.min(options.wallHeight - 0.5, 2.9), fs.z, fs.face);
  const front = localPoint(p, 0, 1.2);
  sink.anchors.push({
    id: `${room.id}-desk`,
    label: room.name,
    hint: 'Ask at the desk',
    x: front.x,
    z: front.z,
    range: 3,
  });
  return true;
}

function frontInfo(room: PlanRoom, options: FinishOptions) {
  const side = options.front?.side ?? 'south';
  const f = sideFrame(room.rect, opposite[side]);
  // Unit vector from the front wall towards the back wall.
  const inward = side === 'north' ? { x: 0, z: 1 } : side === 'south' ? { x: 0, z: -1 } : side === 'west' ? { x: 1, z: 0 } : { x: -1, z: 0 };
  return { side, back: f, inward };
}

/** Point in the room by (u along the back wall 0..1, v from back wall in metres). */
function roomPoint(room: PlanRoom, options: FinishOptions, u: number, v: number) {
  const r = room.rect;
  const { side } = frontInfo(room, options);
  switch (side) {
    case 'south': return { x: r.x + r.w * u, z: r.z + v, face: 0 };
    case 'north': return { x: r.x + r.w * (1 - u), z: r.z + r.d - v, face: Math.PI };
    case 'east': return { x: r.x + v, z: r.z + r.d * (1 - u), face: Math.PI / 2 };
    case 'west': return { x: r.x + r.w - v, z: r.z + r.d * u, face: -Math.PI / 2 };
  }
}

function roomDepth(room: PlanRoom, options: FinishOptions) {
  const side = options.front?.side ?? 'south';
  return side === 'north' || side === 'south' ? room.rect.d : room.rect.w;
}
function roomWidth(room: PlanRoom, options: FinishOptions) {
  const side = options.front?.side ?? 'south';
  return side === 'north' || side === 'south' ? room.rect.w : room.rect.d;
}

function addBlockerRot(sink: FinishSink, x: number, z: number, w: number, d: number, face: number) {
  const turned = Math.abs(Math.sin(face)) > 0.5;
  sink.blockers.push({ x, z, hw: (turned ? d : w) / 2, hd: (turned ? w : d) / 2 });
}

function furnishClub(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions, stageOnly: boolean) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const centre = roomPoint(room, options, 0.5, D * 0.52);
  const floorW = Math.min(W - 4, 14);
  const floorD = Math.min(D - 7, 10);
  const tex = canvasTexture('dancefloor', 128, 128, (c, w, h) => {
    const cols = ['#ff4fa3', '#36c8ff', '#7c4dff', '#ffd24d', '#1a1a24'];
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) {
      c.fillStyle = cols[(i * 3 + j * 2) % cols.length];
      c.fillRect(i * 32 + 1, j * 32 + 1, 30, 30);
    }
  });
  // The dance floor is a lit floor, not a light box: the old 0.75 emissive
  // turned it pure white under the tone mapper and blew out the whole room.
  const dance = new THREE.MeshStandardMaterial({ color: 0x6e6878, map: tex ?? undefined, emissive: 0x6e6878, emissiveMap: tex ?? undefined, emissiveIntensity: 0.22, roughness: 0.5 });
  if (tex) {
    const own = tex.clone();
    own.wrapS = own.wrapT = THREE.RepeatWrapping;
    own.repeat.set(floorW / 2.4, floorD / 2.4);
    own.needsUpdate = true;
    dance.map = own;
    dance.emissiveMap = own;
  }
  const turned = Math.abs(Math.sin(centre.face)) > 0.5;
  flat(parent, dance, turned ? floorD : floorW, turned ? floorW : floorD, centre.x, 0.02, centre.z);
  // DJ booth against the back wall.
  const booth = roomPoint(room, options, 0.5, 1.6);
  const g = new THREE.Group();
  g.position.set(booth.x, 0, booth.z);
  g.rotation.y = booth.face;
  block(g, F.black, Math.min(W - 2, stageOnly ? W - 1.5 : 8), 0.5, 3.2, 0, 0, -0.4);
  block(g, F.charcoal, 3.4, 1.1, 1.0, 0, 0.5, 0.2);
  block(g, F.pink, 3.4, 0.08, 0.04, 0, 1.2, 0.72);
  block(g, F.cyan, 3.4, 0.06, 0.04, 0, 0.9, 0.72);
  for (const sx of [-0.9, 0.9]) {
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 20), F.black);
    deck.position.set(sx, 1.64, 0.2);
    g.add(deck);
  }
  // The old flat screen panel sat in front of the lit back wall and read as a
  // black void. The wall composition below replaces it.
  for (const sx of [-1, 1]) block(g, F.black, 1.0, 2.4, 0.9, sx * Math.min(W / 2 - 1.2, 5.5), 0.5, -0.6);
  parent.add(g);
  addBlockerRot(sink, booth.x, booth.z, Math.min(W - 2, 8), 3.4, booth.face);

  // Booth close-up: twin monitors, a lit console, a neon fascia and an LED
  // frame around the screen. The stage read as a bare platform from the floor.
  {
    const d = new THREE.Group();
    d.position.set(booth.x, 0, booth.z);
    d.rotation.y = booth.face;
    const ledW = Math.min(W - 3, 9);
    for (const sx of [-1.05, 1.05]) {
      block(d, F.screen, 0.64, 0.4, 0.06, sx, 1.74, 0.06);
      block(d, F.black, 0.12, 0.34, 0.12, sx, 1.42, 0.06);
      block(d, F.cyan, 0.5, 0.02, 0.02, sx, 1.8, 0.1);
    }
    block(d, F.pink, 3.1, 0.05, 0.07, 0, 1.55, 0.6);
    block(d, F.cyan, 3.1, 0.04, 0.07, 0, 1.49, 0.6);
    for (const sx of [-ledW / 2, ledW / 2]) block(d, F.pink, 0.07, 2.6, 0.07, sx, 0.3, -1.88);
    block(d, F.cyan, ledW + 0.14, 0.07, 0.07, 0, 2.9, -1.88);
    panel(d, signMat('MERIDIAN', 'RESIDENT DJ', 'neon'), 4.4, 0.9, 0, 3.15, -1.9, 0);
    // Back-wall composition: a tall logo wall and LED columns behind the
    // booth, so the centre view has an anchor instead of a black void.
    const backH = Math.max(3.6, Math.min(5.0, options.ceilingHeight - 0.15));
    const wallW = Math.min(W - 3, 12);
    // Sit the composition in front of the old screen panel (z = -1.9) or it
    // is buried inside it and the wall reads black.
    block(d, F.black, wallW + 0.3, backH, 0.12, 0, backH / 2, -1.05);
    // LED wash across the wall, 1.5 m to 5 m: the wall reads at eye height
    // even above and below the logo. Thin slats keep it cheap.
    const washTop = Math.min(backH - 0.15, 5.0);
    panel(d, F.violet, wallW - 0.6, washTop - 1.5, 0, (washTop + 1.5) / 2, -0.99, 0);
    const slatCount = 18;
    for (let i = 0; i < slatCount; i += 1) {
      const sx = -wallW / 2 + 0.5 + (i * (wallW - 1)) / (slatCount - 1);
      block(d, i % 2 ? F.cyan : F.pink, 0.07, washTop - 1.55, 0.06, sx, (washTop + 1.5) / 2, -0.91);
    }
    // Lower, larger logo centred at 3.2 m so the dance floor sees it.
    panel(d, signMat('MERIDIAN', 'NIGHTCLUB', 'neon'), Math.min(6.4, wallW - 1.0), 1.5, 0, 3.2, -0.87, 0);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        block(d, i % 2 ? F.cyan : F.pink, 0.09, backH - 0.5, 0.09, sx * (wallW / 2 - 0.2 - i * 0.55), (backH - 0.4) / 2, -0.93);
      }
    }
    block(d, F.pink, wallW, 0.06, 0.06, 0, backH - 0.08, -0.93);
    block(d, F.cyan, wallW, 0.06, 0.06, 0, 0.12, -0.93);
    // Lit console face, readable from the dance floor.
    panel(d, signMat('DJ', 'RESIDENT', 'neon'), 2.6, 0.5, 0, 0.62, 0.55, 0);
    // The group was built but never attached, so none of the booth detail or
    // the back-wall composition ever reached the scene.
    parent.add(d);
  }
  // Banquette booths along the side walls, each with its own low table and
  // candle, so the room reads as a club floor and not a bare hall.
  if (!stageOnly) {
    for (const u of [0.04, 0.96]) {
      for (let k = 0; k < 3; k += 1) {
        const p = roomPoint(room, options, u, 4.5 + k * ((D - 7) / 2.5));
        const yaw = p.face + (u < 0.5 ? -Math.PI / 2 : Math.PI / 2);
        sofaLong(parent, p.x, p.z, yaw, F.velvetNavy);
        addBlockerRot(sink, p.x, p.z, 0.9, 2.4, p.face);
        sink.seats.push({ id: `${room.id}-booth-${u}-${k}`, label: 'Club Booth', x: p.x, z: p.z, yaw, kind: 'sofa' });
        // Pull the table towards the middle of the room, never into the wall.
        const rx = room.rect.x + room.rect.w / 2 - p.x;
        const rz = room.rect.z + room.rect.d / 2 - p.z;
        const reach = Math.hypot(rx, rz) || 1;
        const tx = p.x + (rx / reach) * 1.45;
        const tz = p.z + (rz / reach) * 1.45;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 18), M.walnut);
        top.position.set(tx, 0.62, tz);
        parent.add(top);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 0.6, 12), M.bronzeDark);
        base.position.set(tx, 0.31, tz);
        parent.add(base);
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), F.amber);
        candle.position.set(tx, 0.73, tz);
        parent.add(candle);
        sink.blockers.push({ x: tx, z: tz, hw: 0.42, hd: 0.42 });
      }
    }
    // Planted screens beside the stage, clear of the bar: they mark the booth
    // rows and soften the shell without closing the sight line to the stage.
    if (W >= 30) {
      for (const u of [0.27, 0.73]) {
        const p = roomPoint(room, options, u, 2.8);
        planterBed(parent, 2.4, 1.1, p.x, p.z);
        sink.blockers.push({ x: p.x, z: p.z, hw: 1.2, hd: 0.55 });
      }
    }
  }
  // Truss with coloured lamps over the floor.
  const trussY = Math.min(options.ceilingHeight - 1.0, 5.6);
  const t = new THREE.Group();
  t.position.set(centre.x, trussY, centre.z);
  t.rotation.y = centre.face;
  block(t, F.steel, floorW, 0.12, 0.12, 0, 0, -floorD / 2);
  block(t, F.steel, floorW, 0.12, 0.12, 0, 0, floorD / 2);
  // A closed truss ring reads as a lighting rig from the floor.
  block(t, F.steel, 0.12, 0.12, floorD, -floorW / 2, 0, 0);
  block(t, F.steel, 0.12, 0.12, floorD, floorW / 2, 0, 0);
  for (let i = 0; i < 6; i += 1) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.3, 8), [F.pink, F.cyan, F.violet][i % 3]);
    lamp.position.set(-floorW / 2 + (floorW / 5) * i, -0.2, (i % 2 ? 1 : -1) * floorD / 2);
    t.add(lamp);
  }
  upper.add(t);

  // Moving heads under the truss: a soft beam cone per lamp, wide at the
  // floor. Transparent and added so the dance floor reads as lit air.
  {
    const beamMats = [0xff7bd0, 0x6ad8ff, 0xa98bff].map(
      (colour) =>
        new THREE.MeshBasicMaterial({
          color: colour,
          transparent: true,
          opacity: 0.13,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        })
    );
    for (let i = 0; i < 6; i += 1) {
      const lampX = -floorW / 2 + (floorW / 5) * i;
      const lampZ = (i % 2 ? 1 : -1) * floorD / 2;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.34, 10), F.black);
      head.position.set(centre.x + lampX, trussY - 0.32, centre.z + lampZ);
      upper.add(head);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), [F.pink, F.cyan, F.violet][i % 3]);
      lens.rotation.x = -Math.PI / 2;
      lens.position.set(centre.x + lampX, trussY - 0.5, centre.z + lampZ);
      upper.add(lens);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 1.05, trussY - 0.5, 12, 1, true), beamMats[i % 3]);
      beam.position.set(centre.x + lampX, (trussY - 0.5) / 2, centre.z + lampZ);
      parent.add(beam);
    }
    // Four corner downlights on the truss ring, aimed into the floor. They put
    // visible light across the room from every angle, not just one side.
    const corners: Array<[number, number]> = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    corners.forEach(([sx, sz], index) => {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), [F.pink, F.cyan, F.violet, F.pink][index % 4]);
      lens.rotation.x = -Math.PI / 2;
      lens.position.set(centre.x + sx * (floorW / 2 - 0.2), trussY - 0.45, centre.z + sz * (floorD / 2 - 0.2));
      upper.add(lens);
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 1.35, trussY - 0.55, 12, 1, true),
        beamMats[index % 3]
      );
      cone.position.set(
        centre.x + sx * (floorW / 2 - 0.2) * 0.85,
        (trussY - 0.55) / 2,
        centre.z + sz * (floorD / 2 - 0.2) * 0.85
      );
      parent.add(cone);
    });
  }

  // Ceiling baffles over the floor, so the dark ceiling reads as an acoustic
  // ceiling instead of a void.
  {
    const baffleY = Math.min(options.ceilingHeight - 0.6, trussY + 0.35);
    for (let i = 0; i < 5; i += 1) {
      const z = centre.z - floorD / 2 + (floorD / 4) * i;
      block(upper, F.charcoal, floorW * 0.9, 0.22, 0.12, centre.x, baffleY, z);
    }
  }

  // Acoustic felt panels and framed posters on the two long side walls, clear
  // of the booth and the bar.
  for (const u of [0.025, 0.975]) {
    for (const v of [0.3, 0.5, 0.7]) {
      const p = roomPoint(room, options, u, D * v);
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.face;
      panel(g, u < 0.5 ? F.charcoal : M.walnut, 2.2, 1.25, 0, 2.9, 0, Math.PI);
      block(g, F.pink, 2.28, 0.04, 0.05, 0, 3.55, -0.04);
      block(g, F.cyan, 2.28, 0.04, 0.05, 0, 2.25, -0.04);
      parent.add(g);
    }
  }

  // VIP rail: bronze posts and a red rope line along the quiet side, with a
  // clear sight line to the stage.
  if (!stageOnly && D >= 12) {
    const postAt = (v: number) => roomPoint(room, options, 0.1, D * v);
    const posts = [0.24, 0.42, 0.6, 0.78].map(postAt);
    for (const p of posts) {
      block(parent, M.bronze, 0.09, 0.95, 0.09, p.x, 0, p.z);
      block(parent, M.bronzeDark, 0.2, 0.05, 0.2, p.x, 0, p.z);
      sink.blockers.push({ x: p.x, z: p.z, hw: 0.12, hd: 0.12 });
    }
    for (let i = 1; i < posts.length; i += 1) {
      const a = posts[i - 1];
      const b = posts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z) - 0.16;
      block(parent, F.velvet, len, 0.05, 0.05, (a.x + b.x) / 2, 0.86, (a.z + b.z) / 2, Math.atan2(-(b.z - a.z), b.x - a.x));
    }
  }

  // A dark ceiling with pink and cyan coves, and low cove lines on the side
  // walls. Without them the club read as a black void above a white floor.
  {
    const coves = new THREE.Group();
    const covY = Math.min(options.ceilingHeight - 0.35, 7.4);
    for (const [side, mat] of [[-1, F.pink], [1, F.cyan]] as const) {
      block(coves, mat, floorW + 2.4, 0.06, 0.06, centre.x, covY, centre.z + side * (floorD / 2 + 1.0));
    }
    for (const [side, mat] of [[-1, F.cyan], [1, F.pink]] as const) {
      block(coves, mat, 0.06, 0.06, floorD + 2.4, centre.x + side * (floorW / 2 + 1.0), covY, centre.z);
    }
    upper.add(coves);
    for (const u of [0.025, 0.975]) {
      const p = roomPoint(room, options, u, D * 0.5);
      const turned = Math.abs(Math.sin(p.face)) > 0.5;
      block(parent, F.pink, turned ? 0.05 : Math.max(2, D - 2.4), 0.04, turned ? Math.max(2, D - 2.4) : 0.05, p.x, 2.55, p.z);
    }
    // One soft violet wash over the floor. It lifts the walls a little without
    // brightening the room past a nightclub.
    const wash = new THREE.PointLight(0x9a6cff, 0.45, Math.max(10, W * 0.7), 2);
    wash.position.set(centre.x, 4.4, centre.z);
    parent.add(wash);
  }

  // Steps up to the DJ stage, so the platform reads as a stage and a player
  // can see how to reach it.
  {
    const steps = new THREE.Group();
    steps.position.set(booth.x, 0, booth.z);
    steps.rotation.y = booth.face;
    const stepW = Math.max(2.4, Math.min(6.2, W - 2.2));
    for (let i = 0; i < 3; i += 1) {
      block(steps, F.charcoal, stepW - i * (stepW * 0.06), 0.14 * (i + 1), 0.52, 0, 0, 3.3 - i * 0.52);
    }
    block(steps, F.pink, stepW - 0.6, 0.03, 0.05, 0, 0.14, 3.56);
    parent.add(steps);
    const stepCentre = localPoint(booth, 0, 2.85);
    addBlockerRot(sink, stepCentre.x, stepCentre.z, stepW + 0.2, 1.7, booth.face);
  }

  // A proper back bar on the stage wall beside the booth: bottle shelves, a
  // stone counter, stools and pendants. It faces the dance floor.
  if (!stageOnly && W >= 14 && D >= 12) {
    const barLen = Math.min(7.4, W * 0.36);
    // Beside the booth on the stage wall and angled into the room, so the lit
    // back bar sits in the centre sight line instead of at the far edge.
    const barU = Math.min(
      0.86,
      0.5 + (W / 2 - barLen / 2 - 1.4) / W,
      0.5 + (4.0 + barLen / 2 + 0.8) / W
    );
    const base = roomPoint(room, options, barU, 1.5);
    // Every local point (stools, anchor, blocker, pendants) uses this origin so
    // the angled bar stays consistent.
    const p = { ...base, face: base.face + (barU > 0.5 ? -0.22 : 0.22) };
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.face;
    block(g, M.walnut, barLen - 0.4, 2.8, 0.18, 0, 0, -0.95);
    panel(g, goodsMat('bar'), barLen - 0.8, 2.0, 0, 1.55, -0.85, 0);
    for (let i = 0; i < 10; i += 1) {
      const bx = -(barLen - 1.4) / 2 + (i % 5) * ((barLen - 1.4) / 4);
      const by = i < 5 ? 1.2 : 1.85;
      block(g, i % 3 === 0 ? F.amber : i % 3 === 1 ? F.cyan : F.pink, 0.1, 0.34, 0.08, bx, by, -0.72);
    }
    block(g, M.bronze, barLen - 0.2, 0.07, 0.24, 0, 2.86, -0.86);
    block(g, F.cove, barLen - 1.0, 0.05, 0.05, 0, 2.74, -0.78);
    // Glass rack under the top shelf, with a row of hanging glasses.
    block(g, M.bronze, barLen - 1.4, 0.035, 0.035, 0, 2.45, -0.62);
    block(g, M.bronze, barLen - 1.4, 0.035, 0.035, 0, 2.45, -0.4);
    for (let i = 0; i < 7; i += 1) {
      const gx = -(barLen - 1.8) / 2 + ((barLen - 1.8) / 6) * i;
      block(g, F.mirror, 0.09, 0.16, 0.09, gx, 2.28, -0.51);
    }
    panel(g, signMat('COCKTAILS', 'SIGNATURE LIST', 'neon'), Math.min(2.8, barLen - 1.6), 0.72, 0, 2.35, -0.9, 0);
    block(g, M.walnut, barLen, 1.02, 0.62, 0, 0, 0);
    block(g, F.marbleWhite, barLen + 0.2, 0.06, 0.72, 0, 1.02, 0.02);
    block(g, M.bronze, barLen, 0.06, 0.06, 0, 0.18, 0.34);
    // Beer taps on the counter, each with a handle, so the bar reads as a bar
    // and not a sideboard.
    for (const tx of [-0.42, 0, 0.42]) {
      block(g, F.steel, 0.06, 0.3, 0.06, tx, 1.08, 0.14);
      block(g, M.bronzeDark, 0.05, 0.16, 0.05, tx, 1.36, 0.14);
      block(g, F.leatherDark, 0.16, 0.04, 0.04, tx, 1.5, 0.14);
    }
    const stoolPitch = Math.min(1.8, barLen / 4);
    const stoolXs = [-1.5, -0.5, 0.5, 1.5].map((n) => n * stoolPitch);
    for (const sx of stoolXs) stool(g, sx, 0.95);
    parent.add(g);
    addBlockerRot(sink, p.x, p.z, barLen + 0.4, 1.65, p.face);
    stoolXs.forEach((sx, index) => {
      const sp = localPoint(p, sx, 1.05);
      sink.seats.push({ id: `${room.id}-bar-stool-${index}`, label: 'Bar Stool', x: sp.x, z: sp.z, y: 0.66, yaw: p.face + Math.PI, kind: 'chair' });
    });
    const ap = localPoint(p, 0, 2.2);
    sink.anchors.push({ id: `${room.id}-bar`, label: 'Club Bar', hint: 'Order a drink at the bar', x: ap.x, z: ap.z, range: 3.2, serves: 'drink' });
    for (const sx of [-barLen / 3, 0, barLen / 3]) {
      const lp = localPoint(p, sx, -0.2);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 0.26, 10, 1, true), M.bronze);
      shade.position.set(lp.x, 2.5, lp.z);
      upper.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), F.bulb);
      bulb.position.set(lp.x, 2.38, lp.z);
      upper.add(bulb);
    }
  }

  // The entrance wall is the face a player turns to on the way out, so it gets
  // fluted walnut panelling and a neon cove either side of the door.
  const front = options.front;
  if (front) {
    const frame = sideFrame(room.rect, front.side);
    const doorFrom = front.at - front.width / 2 - 0.9;
    const doorTo = front.at + front.width / 2 + 0.9;
    const spans: [number, number][] = [
      [frame.from + 0.8, Math.min(doorFrom, frame.to - 0.8)],
      [Math.max(doorTo, frame.from + 0.8), frame.to - 0.8],
    ];
    for (const [a, b] of spans) {
      const len = b - a;
      if (len < 2.2) continue;
      const w = Math.min(len, 9);
      const c = (a + b) / 2;
      const facePoint = onFace(room.rect, front.side, c, -0.13);
      panel(parent, M.walnut, w, 2.9, facePoint.x, 1.55, facePoint.z, facePoint.ry + Math.PI);
      const ribs = Math.max(3, Math.round(w / 0.55));
      for (let i = 0; i <= ribs; i += 1) {
        const t = a + (len - w) / 2 + (w / ribs) * i;
        const rib = onFace(room.rect, front.side, t, -0.2);
        block(parent, M.bronzeDark, frame.along === 'x' ? 0.045 : 0.1, 2.7, frame.along === 'x' ? 0.1 : 0.045, rib.x, 0.1, rib.z);
      }
      const cove = onFace(room.rect, front.side, c, -0.23);
      block(parent, F.pink, frame.along === 'x' ? w - 0.15 : 0.05, 0.06, frame.along === 'x' ? 0.05 : w - 0.15, cove.x, 2.82, cove.z);
    }
    // Planted plinths flank the door, inside the room and clear of the opening.
    for (const side of [-1, 1]) {
      const t = front.at + side * (front.width / 2 + 2.3);
      if (t <= frame.from + 1 || t >= frame.to - 1) continue;
      const p = onFace(room.rect, front.side, t, -frame.out * 0.62);
      planterBed(parent, 1.1, 1.1, p.x, p.z);
      sink.blockers.push({ x: p.x, z: p.z, hw: 0.55, hd: 0.55 });
    }
  }

  // A ring of practical bulbs over the floor and a mirror ball under the truss.
  {
    const ringY = Math.min(options.ceilingHeight - 1.3, trussY - 0.45);
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), i % 2 ? F.pink : F.cyan);
      bulb.position.set(centre.x + Math.cos(a) * 3.2, ringY, centre.z + Math.sin(a) * 3.2);
      upper.add(bulb);
    }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), F.mirror);
    ball.position.set(centre.x, Math.min(options.ceilingHeight - 0.7, 6.0), centre.z);
    upper.add(ball);
  }

  sink.anchors.push({ id: `${room.id}-dance`, label: stageOnly ? 'DJ Stage' : 'Dance Floor', hint: stageOnly ? 'Take the decks for a set' : 'Dance to the resident DJ', x: centre.x, z: centre.z, range: 4 });
  return true;
}

function sofaLong(parent: THREE.Object3D, x: number, z: number, ry: number, mat: THREE.Material) {
  return sofa(parent, x, z, ry, mat, 2.4);
}

/** A private singing booth: banquette, table, screen, mics, neon edges. */
function furnishKaraoke(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const pods = W >= 13 ? [0.3, 0.7] : [0.5];
  const screenMat = signMat('KARAOKE', 'PICK A SONG', 'neon');
  pods.forEach((u, index) => {
    const p = roomPoint(room, options, u, Math.min(D - 4.4, 5.0));
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.face;
    // The booth faces its screen on the wall behind it.
    sofa(g, 0, 1.15, 0, F.velvet, 2.8);
    block(g, M.walnut, 1.5, 0.7, 0.8, 0, 0, -0.15);
    block(g, M.limestone, 1.62, 0.06, 0.92, 0, 0.72, -0.15);
    for (const side of [-1, 1]) {
      block(g, F.velvetNavy, 0.55, 0.9, 1.0, side * 1.4, 0, -0.15);
      block(g, F.velvetNavy, 0.55, 0.34, 0.9, side * 1.4, 0.9, 0.15);
    }
    panel(g, screenMat, Math.min(3.2, W * 0.5), 1.7, 0, 2.35, -1.95, 0);
    block(g, M.bronzeDark, Math.min(3.4, W * 0.53), 1.86, 0.08, 0, 2.35, -2.03);
    block(g, F.pink, 3.3, 0.05, 0.05, 0, 3.28, -1.9);
    block(g, F.cyan, 3.3, 0.05, 0.05, 0, 1.42, -1.9);
    for (const side of [-0.55, 0.55]) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 1.1, 8), F.charcoal);
      stand.position.set(side, 0.55, 0.85);
      g.add(stand);
      const mic = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), F.steel);
      mic.position.set(side, 1.16, 0.85);
      g.add(mic);
    }
    parent.add(g);
    addBlockerRot(sink, p.x, p.z, 3.3, 3.4, p.face);
    sink.seats.push({
      id: `${room.id}-karaoke-${index}`,
      label: 'Karaoke Booth',
      x: p.x,
      z: p.z - 1.1,
      yaw: p.face + Math.PI,
      kind: 'sofa',
    });
    sink.anchors.push({
      id: `${room.id}-sing-${index}`,
      label: 'Karaoke Booth',
      hint: 'Pick a song and take the mic',
      x: p.x,
      z: p.z + 1.9,
      range: 3.2,
    });
    // A dim warm bulb over each booth, so the room is dark but not black.
    const glowBulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), F.bulb);
    glowBulb.position.set(p.x, 3.0, p.z - 0.3);
    upper.add(glowBulb);
  });
  return true;
}

/** A screening room: big screen, stepped rows, aisle lights, dark walls. */
function furnishCinema(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const screen = roomPoint(room, options, 0.5, 0.5);
  const screenW = Math.min(W - 3, 14);
  block(parent, M.bronzeDark, screenW + 0.5, 4.6, 0.12, screen.x, 3.1, screen.z);
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x101820, emissive: 0x2f83b8, emissiveIntensity: 0.35, roughness: 0.4 });
  panel(parent, screenMat, screenW, 4.0, screen.x, 3.1, screen.z + 0.09, screen.face);
  block(parent, F.cove, screenW, 0.06, 0.06, screen.x, 1.02, screen.z + 0.12);
  // The screen follows the room's front wall, so its blocker must turn with it.
  addBlockerRot(sink, screen.x, screen.z, screenW + 0.5, 0.24, screen.face);
  // Stepped rows, with a centre aisle.
  const rows = Math.max(3, Math.min(7, Math.floor((D - 5) / 1.5)));
  const cols = Math.max(4, Math.floor((W - 4) / 0.78));
  const mid = (cols - 1) / 2;
  for (let row = 0; row < rows; row += 1) {
    const v = 3.4 + row * 1.45;
    if (v > D - 1.4) break;
    for (let col = 0; col < cols; col += 1) {
      if (Math.abs(col - mid) < 0.6) continue;
      const p = roomPoint(room, options, (col + 1) / (cols + 1), v);
      const ry = p.face + Math.PI;
      const y = row * 0.12;
      block(parent, F.velvetNavy, 0.55, 0.34, 0.5, p.x, y, p.z);
      block(parent, F.velvetNavy, 0.55, 0.52, 0.1, p.x, y + 0.34, p.z - 0.2);
      if (col % 2 === 0) {
        sink.seats.push({ id: `${room.id}-cinema-${row}-${col}`, label: 'Cinema Seat', x: p.x, z: p.z, y: y + 0.34, yaw: ry, kind: 'chair' });
      }
    }
    // Aisle marker and a low step edge, so the rake reads in the dark.
    const edge = roomPoint(room, options, 0.5, v - 0.62);
    block(parent, F.cove, W - 3.4, 0.03, 0.05, edge.x, row * 0.12 + 0.04, edge.z);
  }
  // Wall sconces up the side walls.
  for (const u of [0.18, 0.38, 0.58, 0.78]) {
    for (const v of [0.28, 0.52, 0.76]) {
      const p = roomPoint(room, options, u, D * v);
      const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), F.amber);
      sconce.position.set(p.x, 2.6, p.z);
      parent.add(sconce);
    }
  }
  const front = roomPoint(room, options, 0.5, D - 2.2);
  sink.anchors.push({ id: `${room.id}-screen`, label: room.name, hint: 'Take a seat for the screening', x: front.x, z: front.z, range: 4 });
  return true;
}

/** A billiards room: two or three tables under warm shades, cues on the wall. */
function furnishPoolHall(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink) {
  const W = room.rect.w;
  const D = room.rect.d;
  const count = W >= 17 ? 3 : 2;
  // Tables line the far side of the room and leave the door wall as a clear
  // cue-and-walk aisle.
  for (let i = 0; i < count; i += 1) {
    const x = room.rect.x + (count === 3 ? 2.6 + i * 2.6 : 2.8 + i * 3.2);
    const z = room.rect.z + D * (count === 3 ? 0.3 + i * 0.2 : 0.3 + i * 0.4);
    // Table: walnut frame, green felt bed, rails and six pockets.
    block(parent, M.walnut, 2.5, 0.78, 1.35, x, 0, z);
    block(parent, F.felt, 2.6, 0.08, 1.45, x, 0.8, z);
    for (const side of [-1, 1]) {
      block(parent, M.bronzeDark, 2.7, 0.12, 0.12, x, 0.86, z + side * 0.74);
      block(parent, M.bronzeDark, 0.12, 0.12, 1.5, x + side * 1.32, 0.86, z);
    }
    for (const sx of [-1.24, 1.24]) {
      for (const sz of [-0.68, 0, 0.68]) {
        const pocket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10), F.black);
        pocket.position.set(x + sx, 0.87, z + sz);
        parent.add(pocket);
      }
    }
    for (const [bx, bz, mat] of [[0.2, 0.1, F.marbleWhite], [-0.5, -0.2, F.amber], [0.7, -0.35, F.bulb]] as const) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mat);
      ball.position.set(x + bx, 0.9, z + bz);
      parent.add(ball);
    }
    // The low shade over each table is the light you see from the door.
    const shade = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.85), M.bronzeDark);
    shade.position.set(x, 2.35, z);
    parent.add(shade);
    for (const sx of [-0.7, 0.7]) block(parent, F.cove, 0.5, 0.04, 0.5, x + sx, 2.3, z);
    for (const sx of [-0.8, 0.8]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 6), M.bronzeDark);
      rod.position.set(x + sx, 2.9, z);
      parent.add(rod);
    }
    // Two stools and a cue leaning on the wall side.
    for (const side of [-1, 1]) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.62, 12), F.leatherDark);
      stool.position.set(x + side * 1.7, 0.31, z + 0.75);
      parent.add(stool);
      sink.blockers.push({ x: x + side * 1.7, z: z + 0.75, hw: 0.3, hd: 0.3 });
    }
    sink.blockers.push({ x, z, hw: 1.45, hd: 0.85 });
    sink.anchors.push({ id: `${room.id}-pool-${i}`, label: 'Pool Table', hint: 'Rack the balls and take a cue', x: x, z: z + 1.5, range: 3 });
  }
  // Cue rack on the back wall.
  const rackZ = room.rect.z + 0.25;
  for (let i = 0; i < count * 2; i += 1) {
    const cue = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 1.45, 6), M.walnut);
    cue.position.set(room.rect.x + 2 + i * 0.55, 0.95, rackZ);
    cue.rotation.x = 0.16;
    parent.add(cue);
  }
  return true;
}

/** The residents' kitchen: island, pantry, fridge and a table for six. */
function furnishResidentsKitchen(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const r = room.rect;
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  // Back run on the window wall, away from the door so the entry stays clear.
  const runW = Math.max(3.4, Math.min(r.w - 3, 7.2));
  const runZ = r.z + r.d - 0.55;
  block(parent, M.walnut, runW, 2.3, 0.65, cx, 0, runZ);
  block(parent, M.limestone, runW + 0.06, 0.06, 0.7, cx, 0.94, runZ - 0.05);
  block(parent, F.steel, 1.0, 2.1, 0.7, cx - runW / 2 + 0.8, 0, runZ);
  block(parent, F.screen, 0.9, 0.5, 0.04, cx - runW / 2 + 0.8, 1.5, runZ - 0.35);
  for (let i = 0; i < 4; i += 1) block(parent, F.black, 0.5, 0.04, 0.36, cx + 0.4 + i * 0.62, 0.97, runZ - 0.03);
  block(parent, F.steel, runW * 0.72, 0.24, 0.5, cx + 0.2, 2.06, runZ - 0.17);
  sink.blockers.push({ x: cx, z: runZ, hw: runW / 2, hd: 0.4 });
  // Island with a hob, sink and four stools.
  const islandW = Math.max(2.8, Math.min(r.w - 4, 6.0));
  const islandZ = r.z + 6.0;
  block(parent, M.walnut, islandW, 0.88, 1.1, cx, 0, islandZ);
  block(parent, M.limestone, islandW + 0.08, 0.07, 1.2, cx, 0.9, islandZ);
  block(parent, F.black, 1.4, 0.03, 0.6, cx - 0.4, 0.94, islandZ);
  block(parent, F.steel, 0.5, 0.03, 0.36, cx + 1.1, 0.94, islandZ);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i += 1) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.64, 12), F.leatherDark);
      stool.position.set(cx + side * (0.9 + i * 0.9), 0.32, islandZ + 1.1);
      parent.add(stool);
      sink.blockers.push({ x: cx + side * (0.9 + i * 0.9), z: islandZ + 1.1, hw: 0.26, hd: 0.26 });
    }
  }
  sink.blockers.push({ x: cx, z: islandZ, hw: islandW / 2, hd: 0.62 });
  // Dining table for six, on the far side of the island.
  const tz = r.z + 9.8;
  block(parent, M.walnut, 2.8, 0.06, 1.1, cx, 0.74, tz);
  for (const sx of [-1.1, 1.1]) block(parent, M.bronzeDark, 0.12, 0.74, 0.12, cx + sx, 0, tz);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      const x = cx - 0.9 + i * 0.9;
      block(parent, M.linen, 0.44, 0.42, 0.44, x, 0, tz + side * 0.85);
      block(parent, M.linen, 0.44, 0.55, 0.1, x, 0.42, tz + side * 0.85 + side * 0.19);
      sink.seats.push({ id: `${room.id}-dine-${side}-${i}`, label: 'Kitchen Table', x, z: tz + side * 0.85, yaw: side > 0 ? Math.PI : 0, kind: 'chair' });
    }
  }
  sink.blockers.push({ x: cx, z: tz, hw: 1.5, hd: 0.7 });
  // Open pantry shelving and jars on the side wall.
  if (r.w > 8) {
    shelvingRun(parent, r.x + r.w - 0.6, cz - 1.2, -Math.PI / 2, Math.min(3.4, r.d - 4), 2.1);
    sink.blockers.push({ x: r.x + r.w - 0.6, z: cz - 1.2, hw: 0.35, hd: Math.min(1.7, (r.d - 4) / 2) });
  }
  // Three pendants over the island.
  for (const dx of [-1.1, 0, 1.1]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.26, 14, 1, true), M.bronze);
    shade.position.set(cx + dx, 2.55, islandZ);
    upper.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), F.bulb);
    bulb.position.set(cx + dx, 2.4, islandZ);
    upper.add(bulb);
  }
  sink.anchors.push({ id: `${room.id}-island`, label: room.name, hint: 'Cook, eat and catch up with neighbours', x: cx, z: islandZ + 1.8, range: 3.4 });
  return true;
}

function furnishMusic(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const stage = roomPoint(room, options, 0.5, 2.6);
  const g = new THREE.Group();
  g.position.set(stage.x, 0, stage.z);
  g.rotation.y = stage.face;
  const sw = Math.min(W - 3, 16);
  block(g, M.walnut, sw, 0.9, 5, 0, 0, 0);
  block(g, M.bronze, sw + 0.1, 0.06, 0.1, 0, 0.9, 2.5);
  block(g, F.charcoal, sw, Math.min(options.ceilingHeight - 1.5, 4.6), 0.12, 0, 0.9, -2.45);
  // A dark projection screen with a bronze frame and a warm lit strip, so the
  // back of the stage reads as a venue wall, not a blank board.
  const screenW = Math.min(sw * 0.82, 10);
  block(g, M.bronze, screenW + 0.24, 1.7, 0.1, 0, 3.3, -2.33);
  block(g, F.charcoal, screenW, 1.46, 0.08, 0, 3.3, -2.38);
  block(g, F.cove, screenW, 0.06, 0.06, 0, 2.5, -2.28);
  for (const sx of [-1, 1]) {
    block(g, F.black, 1.2, 2.6, 1.0, sx * (sw / 2 + 0.9), 0, 1.6);
    block(g, F.charcoal, 1.0, 0.7, 0.9, sx * (sw / 2 - 1.2), 0.9, 1.6);
  }
  // Drum riser, amps and a grand piano silhouette.
  block(g, F.charcoal, 3, 0.4, 2.2, 0, 0.9, -1.2);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 16), M.bronze);
  drum.position.set(0, 1.55, -1.2);
  g.add(drum);
  const piano = block(g, F.black, 1.6, 1.0, 2.0, -sw / 2 + 2.2, 0.9, -0.4);
  void piano;
  parent.add(g);
  addBlockerRot(sink, stage.x, stage.z, sw + 2.8, 5.2, stage.face);
  // Standing tables on the floor, each with a candle.
  for (let k = 0; k < 4; k += 1) {
    const p = roomPoint(room, options, 0.2 + k * 0.2, D * 0.62);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.28, 1.05, 8), M.bronze);
    leg.position.set(p.x, 0.52, p.z);
    parent.add(leg);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), M.walnut);
    top.position.set(p.x, 1.07, p.z);
    parent.add(top);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 8), F.amber);
    candle.position.set(p.x, 1.18, p.z);
    parent.add(candle);
    sink.blockers.push({ x: p.x, z: p.z, hw: 0.45, hd: 0.45 });
  }

  // A compact bar against a side wall, clear of the stage and the door, with a
  // bottle shelf, three stools and warm pendants. This gives the venue a second
  // place to gather and finishes the long blank wall.
  const frontSide = options.front?.side ?? 'south';
  const alongX = frontSide === 'north' || frontSide === 'south';
  if (W >= 10 && D >= 12) {
    const barLen = Math.min(4.2, (alongX ? D : W) * 0.28);
    const mid = alongX ? room.rect.z + room.rect.d * 0.62 : room.rect.x + room.rect.w * 0.62;
    const wall = alongX
      ? { x: room.rect.x + 1.05, z: mid, yaw: Math.PI / 2 }
      : { x: mid, z: room.rect.z + 1.05, yaw: 0 };
    const g = new THREE.Group();
    g.position.set(wall.x, 0, wall.z);
    g.rotation.y = wall.yaw;
    block(g, M.walnut, barLen + 0.3, 2.5, 0.16, 0, 0, -0.82);
    panel(g, goodsMat('bar'), barLen - 0.2, 1.7, 0, 1.45, -0.72, 0);
    block(g, M.walnut, barLen, 1.02, 0.58, 0, 0, 0);
    block(g, F.marbleWhite, barLen + 0.12, 0.06, 0.66, 0, 1.02, 0.02);
    block(g, F.cove, barLen - 0.4, 0.05, 0.05, 0, 2.55, -0.68);
    for (const sx of [-1.25, 0, 1.25]) stool(g, sx, 0.85);
    parent.add(g);
    addBlockerRot(sink, wall.x, wall.z, barLen + 0.6, 1.55, wall.yaw);
    [-1.25, 0, 1.25].forEach((sx, index) => {
      const sp = localPoint({ x: wall.x, z: wall.z, face: wall.yaw }, sx, 0.95);
      sink.seats.push({ id: `${room.id}-bar-stool-${index}`, label: 'Bar Stool', x: sp.x, z: sp.z, y: 0.66, yaw: wall.yaw + Math.PI, kind: 'chair' });
    });
    const ap = localPoint({ x: wall.x, z: wall.z, face: wall.yaw }, 0, 1.9);
    sink.anchors.push({ id: `${room.id}-bar`, label: 'Venue Bar', hint: 'Order a drink between sets', x: ap.x, z: ap.z, range: 3.2, serves: 'drink' });
    for (const sx of [-1.2, 1.2]) {
      const lp = localPoint({ x: wall.x, z: wall.z, face: wall.yaw }, sx, -0.1);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 0.24, 10, 1, true), M.bronze);
      shade.position.set(lp.x, 2.32, lp.z);
      upper.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), F.bulb);
      bulb.position.set(lp.x, 2.21, lp.z);
      upper.add(bulb);
    }
  }

  // Acoustic timber panels on the two walls away from the door: vertical slats
  // over a dark felt backing, the standard treatment that also breaks up the
  // blank wall.
  {
    const wallA = alongX ? { line: room.rect.x, ry: Math.PI / 2 } : { line: room.rect.z, ry: 0 };
    const wallB = alongX ? { line: room.rect.x + room.rect.w, ry: -Math.PI / 2 } : { line: room.rect.z + room.rect.d, ry: Math.PI };
    const from = alongX ? room.rect.z + 3.2 : room.rect.x + 3.2;
    const to = alongX ? room.rect.z + room.rect.d - 3.2 : room.rect.x + room.rect.w - 3.2;
    if (to - from > 4) {
      const len = Math.min(to - from, 10);
      for (const wall of [wallA, wallB]) {
        const mid = (from + to) / 2;
        const cx = alongX ? wall.line + (wall.ry > 0 ? 0.16 : -0.16) : mid;
        const cz = alongX ? mid : wall.line + (wall.ry === 0 ? 0.16 : -0.16);
        panel(parent, F.charcoal, len, 2.3, cx, 1.75, cz, wall.ry);
        const slats = Math.max(4, Math.round(len / 0.6));
        for (let i = 0; i <= slats; i += 1) {
          const t = mid - len / 2 + (len / slats) * i;
          const sx = alongX ? wall.line + (wall.ry > 0 ? 0.23 : -0.23) : t;
          const sz = alongX ? t : wall.line + (wall.ry === 0 ? 0.23 : -0.23);
          block(parent, M.walnut, alongX ? 0.07 : 0.12, 2.3, alongX ? 0.12 : 0.07, sx, 0.6, sz);
        }
      }
    }
  }

  const trussY = Math.min(options.ceilingHeight - 1.0, 5.8);
  const t = new THREE.Group();
  t.position.set(stage.x, trussY, stage.z);
  t.rotation.y = stage.face;
  block(t, F.steel, sw, 0.14, 0.14, 0, 0, 2.6);
  for (let i = 0; i < 7; i += 1) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.3, 8), i % 2 ? F.amber : F.violet);
    lamp.position.set(-sw / 2 + (sw / 6) * i, -0.22, 2.6);
    t.add(lamp);
  }
  upper.add(t);
  // Dance floor between the stage and the door, with side banquettes. They
  // give the venue a floor and a crowd edge instead of open boards.
  const r = room.rect;
  const dance = roomPoint(room, options, 0.5, D * 0.52);
  flat(parent, F.charcoal, Math.min(W - 5, 9), Math.min(D - 9, 7), dance.x, 0.02, dance.z);
  for (const [zWall, ry] of [[r.z + 1.3, 0], [r.z + r.d - 1.3, Math.PI]] as const) {
    for (const x of [r.x + r.w * 0.32, r.x + r.w * 0.62]) {
      sofaLong(parent, x, zWall, ry, F.velvet);
      addBlockerRot(sink, x, zWall, 2.4, 1.0, ry);
      sink.seats.push({ id: `${room.id}-banquette-${Math.round(x)}-${Math.round(zWall)}`, label: 'Venue Banquette', x, z: zWall, yaw: ry, kind: 'sofa' });
    }
  }
  // Proscenium: two towers and a header frame the stage, with a velvet valance
  // and a lit reveal so the venue reads as a theatre from the back rows.
  {
    const pro = new THREE.Group();
    pro.position.set(stage.x, 0, stage.z);
    pro.rotation.y = stage.face;
    const towerH = Math.min(options.ceilingHeight - 0.6, 5.4);
    for (const sx of [-1, 1]) {
      block(pro, M.bronzeDark, 0.55, towerH, 0.6, sx * (sw / 2 + 0.55), 0, 2.35);
      block(pro, F.cove, 0.06, towerH - 0.8, 0.06, sx * (sw / 2 + 0.26), 0.4, 2.62);
    }
    block(pro, M.bronzeDark, sw + 1.7, 0.6, 0.6, 0, towerH - 0.3, 2.35);
    block(pro, F.velvet, sw + 1.2, 0.55, 0.12, 0, towerH - 0.85, 2.5);
    block(pro, F.cove, sw + 1.2, 0.04, 0.05, 0, towerH - 1.16, 2.56);
    parent.add(pro);
    // Lectern at the stage edge.
    const lec = new THREE.Group();
    lec.position.set(stage.x + Math.sin(stage.face) * 1.4, 0.9, stage.z + Math.cos(stage.face) * 1.4);
    lec.rotation.y = stage.face;
    block(lec, M.walnut, 0.7, 1.05, 0.5, 0, 0, 0);
    block(lec, M.walnut, 0.8, 0.06, 0.6, 0, 1.05, -0.06);
    block(lec, F.cove, 0.5, 0.03, 0.03, 0, 1.1, 0.24);
    parent.add(lec);
  }
  // Tiered rows facing the stage, split by a centre aisle. Each row is a
  // raised platform with a velvet bench and registered seats.
  {
    const rowW = Math.min(W - 4, 13);
    const blockW = rowW / 2 - 0.55;
    const rows = Math.max(2, Math.min(4, Math.floor((D - 10) / 2.4)));
    for (let row = 0; row < rows; row += 1) {
      const v = D * 0.56 + row * 2.2;
      // Stop short of the door zone at the back of the room.
      if (v > D - 5.5) break;
      const p = roomPoint(room, options, 0.5, v);
      const tier = new THREE.Group();
      tier.position.set(p.x, 0, p.z);
      tier.rotation.y = p.face;
      const rise = 0.18 + row * 0.16;
      block(tier, F.charcoal, rowW, rise, 1.5, 0, 0, 0);
      for (const side of [-1, 1]) {
        const bx = side * (blockW / 2 + 0.55);
        block(tier, F.velvet, blockW, 0.42, 0.55, bx, rise, 0.1);
        block(tier, F.velvet, blockW, 0.55, 0.14, bx, rise + 0.42, 0.34);
        block(tier, M.bronze, blockW, 0.05, 0.06, bx, rise + 0.42, -0.18);
      }
      parent.add(tier);
      addBlockerRot(sink, p.x, p.z, rowW, 1.5, p.face);
      for (const side of [-1, 1]) {
        const bx = side * (blockW / 2 + 0.55);
        const sp = localPoint({ x: p.x, z: p.z, face: p.face }, bx, 0.1);
        sink.seats.push({ id: `${room.id}-row-${row}-${side}`, label: 'Theatre Seat', x: sp.x, z: sp.z, y: rise + 0.42, yaw: p.face + Math.PI, kind: 'bench' });
      }
    }
    // Control booth against the side wall opposite the door, clear of the
    // doorway strip and the seating rows.
    const doorSide = options.front?.side ?? 'south';
    const boothWest = doorSide === 'east';
    const bp = {
      x: boothWest ? room.rect.x + 1.5 : room.rect.x + room.rect.w - 1.5,
      z: room.rect.z + room.rect.d * 0.66,
      face: boothWest ? Math.PI / 2 : -Math.PI / 2,
    };
    const booth = new THREE.Group();
    booth.position.set(bp.x, 0, bp.z);
    booth.rotation.y = bp.face;
    block(booth, F.charcoal, Math.min(W - 6, 6), 0.7, 1.4, 0, 0, 0);
    block(booth, M.walnut, Math.min(W - 6.4, 5.6), 0.08, 0.7, 0, 0.7, 0.2);
    for (const sx of [-1.2, 1.2]) block(booth, F.screen, 1.1, 0.6, 0.05, sx, 1.15, 0.05);
    block(booth, F.cove, Math.min(W - 6.4, 5.6), 0.04, 0.04, 0, 1.5, 0.55);
    parent.add(booth);
    addBlockerRot(sink, bp.x, bp.z, Math.min(W - 6, 6), 1.4, bp.face);
    // Exit signs over the two side walls.
    for (const side of [-1, 1]) {
      const ex = room.rect.x + (side < 0 ? 0.2 : room.rect.w - 0.2);
      const ez = room.rect.z + room.rect.d * 0.5;
      const sign = new THREE.Group();
      sign.position.set(ex, 2.7, ez);
      sign.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      block(sign, F.charcoal, 0.9, 0.3, 0.06, 0, 0, 0);
      panel(sign, glow(0x9dffc4, 0x2fbf6a, 1.2), 0.78, 0.2, 0, 0, 0.04, 0);
      parent.add(sign);
    }
  }
  sink.anchors.push({ id: `${room.id}-stage`, label: room.name, hint: 'Catch tonight’s live set', x: stage.x + Math.sin(stage.face) * 4.2, z: stage.z + Math.cos(stage.face) * 4.2, range: 4 });
  return true;
}

function furnishArena(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  // Big screen on the back wall.
  const screenTex = canvasTexture('arena-screen', 256, 128, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1a2a6c');
    grad.addColorStop(1, '#7c1f5c');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    c.font = '700 26px sans-serif';
    c.textAlign = 'center';
    c.fillText('MERIDIAN CUP', w / 2, 52);
    c.font = '500 16px sans-serif';
    c.fillStyle = '#8fe3ff';
    c.fillText('ROUND OF 16 · LIVE', w / 2, 82);
  });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: screenTex ?? undefined, emissive: 0xffffff, emissiveMap: screenTex ?? undefined, emissiveIntensity: 0.85 });
  const sp = roomPoint(room, options, 0.5, 0.14);
  panel(parent, screenMat, Math.min(W - 4, 12), 4.2, sp.x, 3.0, sp.z, sp.face);
  // Stage with two team desks.
  const st = roomPoint(room, options, 0.5, 4);
  const g = new THREE.Group();
  g.position.set(st.x, 0, st.z);
  g.rotation.y = st.face;
  block(g, F.charcoal, Math.min(W - 6, 12), 0.6, 4.4, 0, 0, 0);
  block(g, F.cyan, Math.min(W - 6, 12), 0.05, 0.05, 0, 0.6, 2.2);
  for (const sx of [-1, 1]) {
    block(g, F.black, 4.2, 0.8, 0.9, sx * 3, 0.6, 0.6);
    block(g, sx < 0 ? F.cyan : F.pink, 4.2, 0.12, 0.04, sx * 3, 1.3, 1.06);
    for (let k = 0; k < 3; k += 1) block(g, F.screen, 0.7, 0.42, 0.04, sx * 3 + (k - 1) * 1.3, 1.62, 0.3);
  }
  parent.add(g);
  addBlockerRot(sink, st.x, st.z, Math.min(W - 6, 12), 4.6, st.face);
  // Tiered seating facing the stage.
  for (let row = 0; row < 3; row += 1) {
    const v = D - 2.2 - row * 1.4;
    if (v < 9) break;
    const p = roomPoint(room, options, 0.5, v);
    const tier = new THREE.Group();
    tier.position.set(p.x, 0, p.z);
    tier.rotation.y = p.face;
    const tw = Math.min(W - 3, 16);
    block(tier, F.charcoal, tw, 0.25 + (2 - row) * 0.3, 1.3, 0, 0, 0);
    block(tier, F.velvetNavy, tw - 0.4, 0.4, 0.5, 0, 0.25 + (2 - row) * 0.3, 0.1);
    parent.add(tier);
    addBlockerRot(sink, p.x, p.z, tw, 1.3, p.face);
    sink.seats.push({ id: `${room.id}-tier-${row}`, label: 'Arena Seat', x: p.x, z: p.z, y: 0.7 + (2 - row) * 0.3, yaw: p.face + Math.PI, kind: 'bench' });
  }
  sink.anchors.push({ id: `${room.id}-arena`, label: room.name, hint: 'Watch the match or join the next bracket', x: st.x + Math.sin(st.face) * 3.4, z: st.z + Math.cos(st.face) * 3.4, range: 4 });
  return true;
}

function furnishVip(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const r = room.rect;
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  flat(parent, M.rug, Math.min(r.w - 3, 9), Math.min(r.d - 3, 6), cx, 0.02, cz);
  const dining = room.name.toLowerCase().includes('dining');
  if (dining) {
    block(parent, M.walnut, 5, 0.76, 1.4, cx, 0, cz);
    sink.blockers.push({ x: cx, z: cz, hw: 2.6, hd: 0.8 });
    for (let i = 0; i < 4; i += 1) {
      for (const side of [-1, 1]) {
        const x = cx - 1.8 + i * 1.2;
        const z = cz + side * 1.1;
        block(parent, F.velvet, 0.5, 0.46, 0.5, x, 0, z);
        block(parent, F.velvet, 0.5, 0.6, 0.1, x, 0.46, z + side * 0.22);
        sink.seats.push({ id: `${room.id}-chair-${i}-${side}`, label: 'Dining Chair', x, z, yaw: side > 0 ? 0 : Math.PI, kind: 'chair' });
      }
    }
  } else {
    for (const [dx, dz, ry] of [[0, -2.2, 0], [0, 2.2, Math.PI], [-3.4, 0, Math.PI / 2], [3.4, 0, -Math.PI / 2]] as const) {
      if (Math.abs(dx) + 1.6 > r.w / 2 || Math.abs(dz) + 1.2 > r.d / 2) continue;
      sofa(parent, cx + dx, cz + dz, ry, F.velvet, 2.4);
      addBlockerRot(sink, cx + dx, cz + dz, 2.4, 1.0, ry);
      sink.seats.push({ id: `${room.id}-sofa-${dx}-${dz}`, label: 'Salon Sofa', x: cx + dx, z: cz + dz, yaw: ry, kind: 'sofa' });
    }
    block(parent, F.marbleWhite, 1.6, 0.4, 1.0, cx, 0, cz);
    sink.blockers.push({ x: cx, z: cz, hw: 0.85, hd: 0.55 });
    // A private gaming salon needs its table: the general VIP kit only adds
    // salon sofas, which left the private rooms without a game.
    if (/gaming|poker/i.test(room.name)) {
      block(parent, F.felt, 3.0, 0.06, 1.5, cx, 0.82, cz);
      block(parent, M.walnut, 0.3, 0.8, 1.3, cx, 0, cz);
      block(parent, F.cove, 3.0, 0.03, 0.04, cx, 0.86, cz - 0.75);
      sink.blockers.push({ x: cx, z: cz, hw: 1.7, hd: 0.9 });
    }
  }
  // Bar cabinet on the back wall.
  const back = roomPoint(room, options, 0.5, 0.45);
  const cab = new THREE.Group();
  cab.position.set(back.x, 0, back.z);
  cab.rotation.y = back.face;
  block(cab, M.walnut, 3.2, 1.0, 0.6, 0, 0, 0);
  panel(cab, goodsMat('bar'), 3.0, 1.2, 0, 1.75, -0.28, 0);
  block(cab, F.cove, 3.2, 0.04, 0.04, 0, 2.4, -0.2);
  parent.add(cab);
  addBlockerRot(sink, back.x, back.z, 3.2, 0.7, back.face);
  chandelier(upper, cx, Math.min(options.ceilingHeight - 0.9, 4.6), cz, 1.3);
  sink.anchors.push({ id: `${room.id}-salon`, label: room.name, hint: dining ? 'Reserve the private table' : 'Book the salon for your party', x: cx, z: cz + Math.min(r.d / 2 - 1.2, 3.4), range: 3.4, serves: 'drink' });
  return true;
}

function furnishGaming(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions, highLimit: boolean) {
  const r = room.rect;
  const felt = highLimit ? F.feltRed : F.felt;
  const pitchX = highLimit ? 7.5 : 7;
  const pitchZ = highLimit ? 6.5 : 6.2;
  const cols = Math.max(1, Math.floor((r.w - 6) / pitchX));
  const rows = Math.max(1, Math.floor((r.d - 2) / pitchZ));
  const x0 = r.x + (r.w - (cols - 1) * pitchX) / 2;
  const z0 = r.z + (r.d - (rows - 1) * pitchZ) / 2;
  let n = 0;
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const x = x0 + i * pitchX;
      const z = z0 + j * pitchZ;
      const poker = (i + j) % 3 === 0;
      feltTable(parent, x, z, 0, felt);
      sink.blockers.push({ x, z: z + 0.2, hw: 1.5, hd: 1.0 });
      sink.anchors.push({
        id: `${room.id}-table-${i}-${j}`,
        label: poker ? 'Poker Table' : highLimit ? 'High-Limit Table' : 'Gaming Table',
        hint: 'Social chips only: take a seat at the table',
        x,
        z: z + 2.1,
        range: 2.4,
      });
      n += 1;
    }
  }
  // Slot banks at both ends of the hall.
  if (!highLimit && r.w > 30) {
    for (const end of [-1, 1]) {
      const x = end < 0 ? r.x + 1.4 : r.x + r.w - 1.4;
      for (let k = 0; k < Math.floor((r.d - 4) / 5.2); k += 1) {
        const z = r.z + 3 + k * 5.2;
        slotBank(parent, x, z, 4, end < 0 ? Math.PI / 2 : -Math.PI / 2);
        sink.blockers.push({ x, z, hw: 0.45, hd: 1.7 });
        if (k % 2 === 0) sink.seats.push({ id: `${room.id}-slot-${end}-${k}`, label: 'Slot Stool', x: x - end * 0.95, z, yaw: end < 0 ? Math.PI / 2 : -Math.PI / 2, kind: 'chair' });
      }
    }
    sink.anchors.push({ id: `${room.id}-slots`, label: 'Social Slots', hint: 'Spin the social slots (no cash value)', x: r.x + 3.2, z: r.z + r.d / 2, range: 3 });
  } else if (highLimit) {
    // Velvet ropes at the salon entrance.
    if (options.front) {
      const f = options.front;
      for (const d of [-1, 1]) {
        const p = onFace(room.rect, f.side, f.at + d * (f.width / 2 + 0.5), -0.6);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1.0, 10), M.bronze);
        post.position.set(p.x, 0.5, p.z);
        parent.add(post);
      }
    }
  }
  void n;
  return true;
}

/* ───────────────────────────── market (LL) ───────────────────────────── */

const MARKET_STALLS: Array<{ name: string; sub: string; colors: number[]; awning: THREE.Material }> = [
  { name: 'Green Grocer', sub: 'Produce', colors: [0x5a8c3a, 0xd8a21c, 0xb33a2a, 0x6aa84a], awning: F.felt },
  { name: 'Baker & Co', sub: 'Bread', colors: [0xc98a4a, 0xb0723a, 0xe0c08a, 0x9a5a2a], awning: M.linen },
  { name: 'Flower Stall', sub: 'Blooms', colors: [0xc4487a, 0xe0a0b8, 0x6a8c3a, 0xd8c05a], awning: F.velvet },
  { name: 'Fromagerie', sub: 'Cheese & jars', colors: [0xe0c880, 0xd8b060, 0x8a6a3a, 0xf0e0b0], awning: F.feltRed },
  { name: 'Fabric House', sub: 'Textiles', colors: [0x4a6a8c, 0x8c4a3a, 0x6a7a4a, 0xb89a6a], awning: F.velvetNavy },
];

/**
 * A market stall: counter, lit awning, priced display and produce. The Lower
 * Level used to show bare white boxes here; the stall now reads as a shop from
 * both the aerial camera and the aisle.
 */
function marketStall(
  parent: THREE.Object3D,
  upper: THREE.Object3D,
  sink: FinishSink,
  room: PlanRoom,
  index: number,
  x: number,
  z: number,
  face: number,
  width: number
) {
  const spec = MARKET_STALLS[index % MARKET_STALLS.length];
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = face;
  const w = Math.max(1.8, Math.min(width, 4.4));
  // Counter and stone top.
  block(g, M.walnut, w, 0.92, 0.75, 0, 0, 0.42);
  block(g, F.marbleWhite, w + 0.1, 0.05, 0.86, 0, 0.94, 0.42);
  // Canopy with a warm strip under it, so the stall reads as lit.
  block(g, spec.awning, w + 0.18, 0.09, 1.2, 0, 2.52, 0.22);
  block(g, F.cove, w + 0.1, 0.04, 0.05, 0, 2.44, 0.22);
  // Stall name over the counter, plus a small price board.
  panel(g, signMat(spec.name, spec.sub), Math.min(w - 0.4, 2.6), 0.5, 0, 2.12, 0.03, 0);
  block(g, F.charcoal, 0.56, 0.34, 0.04, w / 2 - 0.45, 1.22, 0.78);
  // Crates at both ends of the counter.
  block(g, F.crate, 0.42, 0.3, 0.36, -w / 2 + 0.34, 1.1, 0.42);
  block(g, F.pallet, 0.42, 0.26, 0.36, w / 2 - 0.34, 1.08, 0.42);
  parent.add(g);
  // Produce: one instanced mesh for the whole stall keeps this to one draw.
  const produce = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 0.14, 0.16),
    new THREE.MeshStandardMaterial({ roughness: 0.75 }),
    18
  );
  produce.castShadow = true;
  const m = new THREE.Matrix4();
  const colour = new THREE.Color();
  const rows = 2;
  const cols = 3;
  for (let i = 0; i < rows * cols * 3; i += 1) {
    const row = Math.floor(i / (cols * 3));
    const col = Math.floor((i % (cols * 3)) / 3);
    const layer = i % 3;
    const px = x + Math.cos(face) * (-w / 2 + 0.55 + col * (w - 1.1) / Math.max(1, cols - 1)) + Math.sin(face) * 0.42;
    const pz = z - Math.sin(face) * (-w / 2 + 0.55 + col * (w - 1.1) / Math.max(1, cols - 1)) + Math.cos(face) * 0.42;
    m.makeTranslation(px, 1.08 + layer * 0.14 + row * 0.02, pz);
    produce.setMatrixAt(i, m);
    produce.setColorAt(i, colour.setHex(spec.colors[i % spec.colors.length]));
  }
  produce.instanceMatrix.needsUpdate = true;
  if (produce.instanceColor) produce.instanceColor.needsUpdate = true;
  parent.add(produce);
  // A pendant over the stall, on the occluded upper layer.
  const lampX = x + Math.sin(face) * 0.6;
  const lampZ = z + Math.cos(face) * 0.6;
  pendant(upper, lampX, 3.05, lampZ);
  sink.blockers.push({ x: x + Math.sin(face) * 0.42, z: z + Math.cos(face) * 0.42, hw: Math.abs(Math.cos(face)) * w / 2 + 0.12, hd: Math.abs(Math.sin(face)) * w / 2 + 0.5 });
  sink.anchors.push({
    id: `${room.id}-stall-${index}`,
    label: spec.name,
    hint: 'Browse the stall',
    x: x + Math.sin(face) * 1.9,
    z: z + Math.cos(face) * 1.9,
    range: 2.6,
  });
}

function furnishMarket(parent: THREE.Object3D, upper: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions): boolean {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  if (W < 3 || D < 3) return false;
  const count = Math.max(1, Math.min(MARKET_STALLS.length, Math.max(2, Math.floor(W / 4.6))));
  const stallWidth = Math.min(4.4, W / count - 0.7);
  for (let k = 0; k < count; k += 1) {
    const p = roomPoint(room, options, (k + 0.5) / count, 1.15);
    marketStall(parent, upper, sink, room, k, p.x, p.z, p.face, stallWidth);
  }
  // The aisle stays clear: only a light runner marks it.
  const centre = roomPoint(room, options, 0.5, D * 0.62);
  const turned = Math.abs(Math.sin(centre.face)) > 0.5;
  flat(parent, F.marbleWhite, turned ? Math.min(2.4, D - 2) : Math.min(2.4, W - 2), turned ? Math.min(2.4, W - 2) : Math.min(2.4, D - 2), centre.x, 0.014, centre.z);
  const sign = signMat(room.name, 'Meridian Marketplace', 'stone');
  const end = roomPoint(room, options, 0.5, D - 1.1);
  const g = new THREE.Group();
  g.position.set(end.x, 2.5, end.z);
  g.rotation.y = end.face + Math.PI;
  panel(g, sign, Math.min(3.4, W - 2), 0.62, 0, 0, 0.03, 0);
  upper.add(g);
  return true;
}

function furnishFoodHall(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const W = roomWidth(room, options);
  const D = roomDepth(room, options);
  const stalls = ['Noodle Bar', 'Wood-Fired', 'Patisserie', 'Market Grill', 'Raw Bar'];
  const count = Math.max(2, Math.min(stalls.length, Math.floor(W / 5)));
  for (let k = 0; k < count; k += 1) {
    const p = roomPoint(room, options, (k + 0.5) / count, 1.0);
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.face;
    const sw = W / count - 0.8;
    block(g, M.walnut, sw, 1.02, 0.8, 0, 0, 0.4);
    block(g, F.marbleWhite, sw + 0.1, 0.06, 0.9, 0, 1.02, 0.4);
    panel(g, signMat(stalls[k], 'Order at the counter', 'stone'), Math.min(sw - 0.4, 3.4), 0.64, 0, 2.7, -0.3, 0);
    block(g, F.cove, sw, 0.04, 0.04, 0, 2.3, -0.2);
    parent.add(g);
    addBlockerRot(sink, p.x + Math.sin(p.face) * 0.4, p.z + Math.cos(p.face) * 0.4, sw, 0.9, p.face);
    sink.anchors.push({ id: `${room.id}-stall-${k}`, label: stalls[k], hint: 'Order from the food hall counter', x: p.x + Math.sin(p.face) * 1.8, z: p.z + Math.cos(p.face) * 1.8, range: 2.6, serves: 'meal' });
  }
  // Communal tables.
  const rows = Math.max(1, Math.floor((D - 5) / 3.2));
  for (let j = 0; j < rows; j += 1) {
    for (const u of W > 14 ? [0.3, 0.7] : [0.5]) {
      const p = roomPoint(room, options, u, 4.4 + j * 3.2);
      const tw = Math.min(W * 0.32, 5);
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.face;
      block(g, M.walnut, tw, 0.06, 0.9, 0, 0.74, 0);
      block(g, M.bronze, tw - 0.4, 0.72, 0.08, 0, 0, 0);
      block(g, M.walnut, tw, 0.06, 0.32, 0, 0.44, -0.75);
      block(g, M.walnut, tw, 0.06, 0.32, 0, 0.44, 0.75);
      parent.add(g);
      addBlockerRot(sink, p.x, p.z, tw, 1.0, p.face);
      sink.seats.push({ id: `${room.id}-bench-${j}-${u}`, label: 'Food Hall Bench', x: p.x + Math.sin(p.face) * 0.75, z: p.z + Math.cos(p.face) * 0.75, yaw: p.face + Math.PI, kind: 'bench' });
    }
  }
  return true;
}

function furnishDock(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink) {
  const r = room.rect;
  // Roller shutters on the north wall (the service road side) with bumpers.
  const doors = Math.max(1, Math.floor(r.w / 6));
  for (let k = 0; k < doors; k += 1) {
    const x = r.x + (r.w / doors) * (k + 0.5);
    const z = r.z + 0.14;
    block(parent, F.shutter, 3.6, 3.6, 0.06, x, 0, z);
    for (let s = 0; s < 6; s += 1) block(parent, F.charcoal, 3.6, 0.03, 0.08, x, 0.5 + s * 0.55, z + 0.02);
    for (const dx of [-2.1, 2.1]) block(parent, F.black, 0.3, 0.6, 0.3, x + dx, 0.4, z + 0.2);
    flat(parent, F.hazard, 3.8, 0.18, x, 0.02, z + 1.4);
    sink.blockers.push({ x, z: z + 0.1, hw: 1.9, hd: 0.2 });
  }
  // Pallets of goods.
  for (let k = 0; k < 4; k += 1) {
    const x = r.x + 2 + (k % 2) * 3;
    const z = r.z + 4.5 + Math.floor(k / 2) * 3;
    block(parent, F.pallet, 1.2, 0.15, 1.0, x, 0, z);
    block(parent, F.crate, 1.1, 0.9 - (k % 2) * 0.3, 0.9, x, 0.15, z);
    sink.blockers.push({ x, z, hw: 0.65, hd: 0.55 });
  }
  flat(parent, F.hazard, 0.14, r.d - 1, r.x + r.w - 3, 0.02, r.z + r.d / 2);
  sink.anchors.push({ id: `${room.id}-dock`, label: 'Loading Dock', hint: 'Deliveries for the marketplace arrive here', x: r.x + r.w / 2, z: r.z + r.d - 2, range: 3.4 });
  return true;
}

function furnishKitchen(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink) {
  const r = room.rect;
  const cx = r.x + r.w / 2;
  const len = Math.max(2, r.w - 1.4);
  // Cooking line along the back wall: steel counters, a hob, a hood and a
  // plated pass in front of it.
  block(parent, F.steel, len, 0.92, 0.7, cx, 0, r.z + 0.55);
  block(parent, F.steel, len, 0.5, 0.9, cx, 2.2, r.z + 0.6);
  for (let i = 0; i < Math.max(2, Math.floor(len / 1.2)); i += 1) {
    block(parent, F.black, 0.4, 0.04, 0.4, r.x + 1 + i * 1.2, 0.92, r.z + 0.55);
  }
  block(parent, F.steel, len * 0.9, 0.06, 0.06, cx, 1.0, r.z + 0.92);
  block(parent, F.steel, len, 0.08, 0.16, cx, 2.02, r.z + 1.05);
  sink.blockers.push({ x: cx, z: r.z + 0.55, hw: len / 2, hd: 0.4 });
  // Prep island and a shelf of pans, clear of the doorway.
  if (r.d > 6.4) {
    block(parent, F.steel, len * 0.55, 0.92, 1.0, cx, 0, r.z + r.d * 0.55);
    block(parent, F.steel, len * 0.55 + 0.06, 0.05, 1.06, cx, 0.92, r.z + r.d * 0.55);
    sink.blockers.push({ x: cx, z: r.z + r.d * 0.55, hw: len * 0.275, hd: 0.55 });
  }
  const shelfLen = Math.min(r.d - 2, 3.6);
  if (shelfLen > 1.4) {
    shelvingRun(parent, r.x + r.w - 0.9, r.z + r.d * 0.5, -Math.PI / 2, shelfLen, 2.0);
    sink.blockers.push({ x: r.x + r.w - 0.9, z: r.z + r.d * 0.5, hw: 0.35, hd: shelfLen / 2 });
  }
  sink.anchors.push({
    id: `${room.id}-pass`,
    label: room.name,
    hint: 'Collect a dish from the pass',
    x: cx,
    z: r.z + 1.6,
    range: 2.6,
  });
  return true;
}

function furnishLibrary(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const r = room.rect;
  for (const side of ['north', 'east', 'west'] as Side[]) {
    if (options.front?.side === side) continue;
    stockedWall(parent, room, side, 'library', 2.6, 1.4);
  }
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  flat(parent, M.rug, Math.min(r.w - 3, 8), Math.min(r.d - 3, 5), cx, 0.02, cz);
  block(parent, M.walnut, 3.2, 0.76, 1.3, cx, 0, cz);
  sink.blockers.push({ x: cx, z: cz, hw: 1.7, hd: 0.75 });
  for (const dx of [-1.1, 0, 1.1]) {
    for (const side of [-1, 1]) {
      block(parent, F.leatherDark, 0.5, 0.46, 0.5, cx + dx, 0, cz + side * 1.05);
      sink.seats.push({ id: `${room.id}-read-${dx}-${side}`, label: 'Reading Chair', x: cx + dx, z: cz + side * 1.05, yaw: side > 0 ? 0 : Math.PI, kind: 'chair' });
    }
  }
  for (const dx of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.26, 10), F.amber);
    lamp.position.set(cx + dx, 1.0, cz);
    parent.add(lamp);
  }
  // Freestanding book aisles down the long room, with a rolling ladder.
  const aisleLen = Math.min(6.2, r.d - 5);
  if (r.w >= 16 && aisleLen > 3) {
    for (const dx of [-14, 14]) {
      if (Math.abs(dx) + 1 > r.w / 2 - 2) continue;
      shelvingRun(parent, cx + dx, cz, Math.PI / 2, aisleLen, 2.35);
      sink.blockers.push({ x: cx + dx, z: cz, hw: 0.4, hd: aisleLen / 2 });
    }
    const ladder = new THREE.Group();
    ladder.position.set(cx - 14 + 0.6, 0, cz + aisleLen / 2 - 0.4);
    for (const side of [-0.22, 0.22]) block(ladder, M.walnut, 0.06, 2.4, 0.06, side, 1.2, 0, 0.14);
    for (let i = 0; i < 6; i += 1) block(ladder, M.bronze, 0.5, 0.04, 0.05, 0, 0.35 + i * 0.36, 0, 0.14);
    parent.add(ladder);
    sink.blockers.push({ x: cx - 13.4, z: cz + aisleLen / 2 - 0.4, hw: 0.35, hd: 0.35 });
  }
  // A stone fireplace on the wall opposite the door, with two reading chairs.
  if (r.d >= 9 && options.front?.side !== 'south') {
    const fz = r.z + r.d - 0.45;
    block(parent, M.limestone, 4.2, 3.2, 0.5, cx, 1.6, fz);
    block(parent, M.walnut, 4.6, 0.12, 0.75, cx, 1.32, fz - 0.1);
    block(parent, F.black, 2.0, 1.2, 0.14, cx, 0.62, fz - 0.28);
    block(parent, F.amber, 1.7, 0.1, 0.1, cx, 0.26, fz - 0.3);
    block(parent, F.cove, 1.9, 0.03, 0.04, cx, 1.24, fz - 0.32);
    sink.blockers.push({ x: cx, z: fz, hw: 2.2, hd: 0.4 });
    for (const side of [-1, 1]) {
      const chair = new THREE.Group();
      chair.position.set(cx + side * 2.5, 0, fz - 2.2);
      chair.rotation.y = Math.PI;
      block(chair, F.leatherDark, 0.75, 0.42, 0.75, 0, 0, 0);
      block(chair, F.leatherDark, 0.75, 0.75, 0.18, 0, 0.42, 0.3);
      block(chair, F.leatherDark, 0.16, 0.5, 0.75, -0.3, 0.4, 0);
      block(chair, F.leatherDark, 0.16, 0.5, 0.75, 0.3, 0.4, 0);
      parent.add(chair);
      sink.blockers.push({ x: cx + side * 2.5, z: fz - 2.2, hw: 0.45, hd: 0.45 });
      sink.seats.push({ id: `${room.id}-fireside-${side}`, label: 'Fireside Chair', x: cx + side * 2.5, z: fz - 2.2, yaw: 0, kind: 'chair' });
    }
  }
  sink.anchors.push({ id: `${room.id}-library`, label: room.name, hint: 'Borrow a book and settle in', x: cx, z: cz + 1.8, range: 3 });
  return true;
}

function furnishGarden(parent: THREE.Object3D, room: PlanRoom, sink: FinishSink, options: FinishOptions) {
  const r = room.rect;
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  for (const [u, v] of [[0.16, 0.22], [0.84, 0.22], [0.16, 0.78], [0.84, 0.78]] as const) {
    const x = r.x + r.w * u;
    const z = r.z + r.d * v;
    planterBed(parent, 2.4, 2.4, x, z);
    const tree = oliveTree(0.8);
    tree.position.set(x, 0.85, z);
    parent.add(tree);
    sink.blockers.push({ x, z, hw: 1.3, hd: 1.3 });
  }
  for (const dx of [-2, 2]) {
    sofa(parent, cx + dx, cz, dx < 0 ? Math.PI / 2 : -Math.PI / 2, M.linen, 2.2);
    sink.blockers.push({ x: cx + dx, z: cz, hw: 0.5, hd: 1.15 });
    sink.seats.push({ id: `${room.id}-garden-${dx}`, label: 'Garden Sofa', x: cx + dx, z: cz, yaw: dx < 0 ? Math.PI / 2 : -Math.PI / 2, kind: 'sofa' });
  }
  // A timber pergola over the seating, with strings of warm bulbs. On a 60 m
  // garden floor this gives the middle of the room a ceiling and a scale.
  if (r.w >= 18 && r.d >= 10) {
    const postY = Math.min(2.8, options.ceilingHeight - 0.6);
    const beams = new THREE.Group();
    for (const x of [-7, 7]) {
      for (const z of [-3.2, 3.2]) {
        block(parent, M.walnut, 0.18, postY, 0.18, cx + x, postY / 2, cz + z);
        sink.blockers.push({ x: cx + x, z: cz + z, hw: 0.14, hd: 0.14 });
      }
    }
    for (const z of [-3.2, 3.2]) block(beams, M.walnut, 14.2, 0.16, 0.18, cx, postY, cz + z);
    for (let i = 0; i < 9; i += 1) block(beams, M.walnut, 0.12, 0.1, 6.6, cx - 6.8 + i * 1.7, postY + 0.09, cz);
    for (let i = 0; i < 8; i += 1) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), F.bulb);
      bulb.position.set(cx - 6.4 + i * 1.8, postY - 0.18, cz - 1.6 + (i % 2) * 3.2);
      beams.add(bulb);
    }
    parent.add(beams);
    // Benches under the pergola, facing the sofas.
    for (const z of [-4.6, 4.6]) {
      block(parent, M.linen, 5.6, 0.34, 0.5, cx, 0.18, cz + z);
      block(parent, M.bronze, 5.2, 0.18, 0.36, cx, 0.09, cz + z);
      sink.blockers.push({ x: cx, z: cz + z, hw: 2.8, hd: 0.3 });
      sink.seats.push({ id: `${room.id}-pergola-bench-${z}`, label: 'Garden Bench', x: cx, z: cz + z, yaw: z < 0 ? 0 : Math.PI, kind: 'bench' });
    }
  }
  block(parent, M.limestone, 1.4, 0.38, 1.4, cx, 0, cz);
  const fire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 16), F.amber);
  fire.position.set(cx, 0.42, cz);
  parent.add(fire);
  sink.blockers.push({ x: cx, z: cz, hw: 0.75, hd: 0.75 });
  sink.anchors.push({ id: `${room.id}-garden`, label: room.name, hint: 'Sit among the olive trees', x: cx, z: cz + 1.6, range: 3 });
  return true;
}

/* ─────────────────────────── concourses ─────────────────────────── */

/**
 * The Lower Level shopping street. The promenade used to be a bare runner with
 * one sign; it now has a double row of market kiosks set back against the shop
 * lines, a seating island, a directory and festoon lights over the lane. The
 * walking lane stays clear: kiosks stop two metres short of the centre line.
 */
function promenadeFitout(parent: THREE.Object3D, upper: THREE.Object3D, hall: PlanRoom, ceilingHeight: number) {
  const r = hall.rect;
  const alongX = r.w >= r.d;
  const len = alongX ? r.w : r.d;
  const wid = alongX ? r.d : r.w;
  if (len < 12 || wid < 7) return;
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  const sink: FinishSink = { blockers: [], seats: [], anchors: [] };
  const count = Math.max(2, Math.min(8, Math.floor((len - 10) / 6)));
  for (let i = 0; i < count; i += 1) {
    const t = -len / 2 + 5 + ((len - 10) * i) / Math.max(1, count - 1);
    for (const side of [-1, 1]) {
      const off = side * (wid / 2 - 1.35);
      const x = cx + (alongX ? t : off);
      const z = cz + (alongX ? off : t);
      const face = alongX ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI / 2 : Math.PI / 2;
      marketStall(parent, upper, sink, hall, i + (side > 0 ? 1 : 0), x, z, face, 3.2);
    }
  }
  // Seating island: two benches back to back, planters, a bin and a directory.
  const islands = Math.max(1, Math.floor(len / 22));
  for (let i = 0; i < islands; i += 1) {
    const t = -len / 2 + (len / islands) * (i + 0.5);
    const x = cx + (alongX ? t : 0);
    const z = cz + (alongX ? 0 : t);
    const ry = alongX ? 0 : Math.PI / 2;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    for (const side of [-1, 1]) {
      block(g, M.linen, 3.0, 0.34, 0.55, 0, 0.2, side * 0.42);
      block(g, M.bronze, 2.7, 0.16, 0.4, 0, 0.1, side * 0.42);
      block(g, M.linen, 3.0, 0.5, 0.12, 0, 0.54, side * 0.72);
    }
    parent.add(g);
    for (const side of [-1, 1]) {
      planterBed(parent, 0.9, 0.9, x + (alongX ? 2.4 : side * 1.5), z + (alongX ? side * 1.5 : 2.4));
      const tree = oliveTree(0.55);
      tree.position.set(x + (alongX ? 2.4 : side * 1.5), 0.5, z + (alongX ? side * 1.5 : 2.4));
      parent.add(tree);
    }
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.8, 10), F.charcoal);
    bin.position.set(x + (alongX ? -2.4 : 0), 0.4, z + (alongX ? 0 : -2.4));
    parent.add(bin);
    // Directory totem at the island head.
    const totem = new THREE.Group();
    totem.position.set(x + (alongX ? 0 : 2.6), 0, z + (alongX ? 2.6 : 0));
    totem.rotation.y = alongX ? Math.PI : -Math.PI / 2;
    block(totem, M.bronzeDark, 0.9, 2.3, 0.16, 0, 0, 0);
    panel(totem, signMat(hall.name, 'Shops · Food · Metro', 'stone'), 0.8, 1.5, 0, 1.35, 0.1, 0);
    parent.add(totem);
  }
  // Festoon strings across the lane, warm bulbs on the occluded layer.
  const y = Math.min(ceilingHeight - 0.7, 3.6);
  const strings = Math.max(2, Math.floor(len / 7));
  for (let i = 0; i < strings; i += 1) {
    const t = -len / 2 + (len / strings) * (i + 0.5);
    const x = cx + (alongX ? t : 0);
    const z = cz + (alongX ? 0 : t);
    const span = Math.min(wid - 1.6, 7);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, span, 4), F.charcoal);
    wire.rotation.z = Math.PI / 2;
    if (!alongX) wire.rotation.y = Math.PI / 2;
    wire.position.set(x, y, z);
    upper.add(wire);
    for (let b = 0; b < 5; b += 1) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), F.bulb);
      const off = -span / 2 + (span / 4) * b;
      bulb.position.set(x + (alongX ? 0 : off), y - 0.12, z + (alongX ? off : 0));
      upper.add(bulb);
    }
  }
}

/**
 * A public concourse: a travertine runner with bronze edges, pendants on its
 * centre line and a hanging name sign at each end.
 */
export function finishConcourse(parent: THREE.Object3D, upper: THREE.Object3D, hall: PlanRoom, ceilingHeight: number) {
  const r = hall.rect;
  if (r.w < 6 && r.d < 6) return;
  if (/market-promenade|market-cross|market-metro/.test(hall.id)) {
    promenadeFitout(parent, upper, hall, ceilingHeight);
  }
  const alongX = r.w >= r.d;
  const len = alongX ? r.w : r.d;
  const wid = alongX ? r.d : r.w;
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  const rw = Math.max(2.4, Math.min(wid - 3, 5));
  flat(parent, M.travertine, alongX ? len - 1 : rw, alongX ? rw : len - 1, cx, 0.008, cz);
  for (const s of [-1, 1]) {
    const off = s * (rw / 2 + 0.08);
    flat(parent, M.bronze, alongX ? len - 1 : 0.12, alongX ? 0.12 : len - 1, cx + (alongX ? 0 : off), 0.011, cz + (alongX ? off : 0));
  }
  const y = Math.min(ceilingHeight - 0.9, 4.0);
  const n = Math.max(1, Math.floor(len / 10));
  for (let i = 0; i < n; i += 1) {
    const t = -len / 2 + (len / n) * (i + 0.5);
    pendant(upper, cx + (alongX ? t : 0), y, cz + (alongX ? 0 : t));
  }
  // Lane ends: a planted bay and a framed mural where the hall has no sign
  // wall. This is the detail that the L1 bays were missing when seen from the
  // walkway.
  for (const end of [-1, 1]) {
    const t = end * (len / 2 - 1.15);
    const px = cx + (alongX ? t : 0);
    const pz = cz + (alongX ? 0 : t);
    planterBed(parent, 1.05, 1.05, px, pz);
    const tree = oliveTree(0.6);
    tree.position.set(px, 0.55, pz);
    parent.add(tree);
    if (len <= 14) {
      const ry = alongX ? (end < 0 ? Math.PI / 2 : -Math.PI / 2) : end < 0 ? 0 : Math.PI;
      const g = new THREE.Group();
      g.position.set(px + (alongX ? end * 0.6 : 0), 2.15, pz + (alongX ? 0 : end * 0.6));
      g.rotation.y = ry;
      panel(g, signMat(hall.name, 'The Meridian', 'stone'), Math.min(wid - 1.4, 3.2), 1.05, 0, 0, 0.04, 0);
      block(g, M.bronze, Math.min(wid - 1.1, 3.5), 0.07, 0.09, 0, 0.6, 0.04);
      block(g, M.bronze, Math.min(wid - 1.1, 3.5), 0.07, 0.09, 0, -0.6, 0.04);
      upper.add(g);
    }
  }
  if (len > 14) {
    const sy = Math.min(ceilingHeight - 1.1, 3.4);
    const mat = signMat(hall.name, 'The Meridian');
    for (const end of [-1, 1]) {
      const t = end * (len / 2 - 2.5);
      const x = cx + (alongX ? t : 0);
      const z = cz + (alongX ? 0 : t);
      const ry = alongX ? (end < 0 ? Math.PI / 2 : -Math.PI / 2) : end < 0 ? 0 : Math.PI;
      const g = new THREE.Group();
      g.position.set(x, sy, z);
      g.rotation.y = ry;
      panel(g, mat, Math.min(wid - 1.5, 4), 0.6, 0, 0, 0.02, 0);
      panel(g, mat, Math.min(wid - 1.5, 4), 0.6, 0, 0, -0.02, Math.PI);
      upper.add(g);
    }
  }
}
