import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, makeMat, palette, place, sphere, torus, type KitOptions } from './helpers';

/**
 * World kit: the pieces the city is built from — shopfront facades, street
 * furniture, road/ground tiles and the architectural modules (panels, glass
 * balustrades, plinths, grates) that finish them.
 *
 * Everything here is modelled at real-world metres so the same model can be
 * dropped into a lot, stacked into a building or bought in build mode.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const bool = (v: unknown, f: boolean) => (typeof v === 'boolean' ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

const METAL_DARK = 0x2a2d33;
const CONCRETE = 0xc9c4ba;

function metal(colour = METAL_DARK, rough = 0.38) {
  return makeMat(colour, { roughness: rough, metalness: 0.65 });
}

/** Softly rounded box for the street props (2 segments keeps city counts low). */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);
  m.castShadow = true;
  return m;
}

function glassMat() {
  return makeMat(0xcfe4ee, { roughness: 0.06, metalness: 0.05, opacity: 0.28 });
}

/* ────────────────────────────── Facades ────────────────────────────── */

type FacadeStyle = {
  wall: number;
  trim: number;
  frame: number;
  glazing: 'shopfront' | 'wide' | 'two_pane' | 'narrow';
  door: 'glass' | 'solid' | 'recessed' | 'none';
  awning: number | null;
  brick: boolean;
  panels: boolean;
  storeys: number;
};

const FACADE_STYLES: Record<string, FacadeStyle> = {
  modern_grey: { wall: 0xd3cec4, trim: 0xb7b1a5, frame: 0x2c3036, glazing: 'shopfront', door: 'glass', awning: null, brick: false, panels: true, storeys: 1 },
  brick_awning: { wall: 0x9d5a3d, trim: 0x8a4e35, frame: 0x22262b, glazing: 'shopfront', door: 'glass', awning: 0xe79ab5, brick: true, panels: false, storeys: 1 },
  grey_door: { wall: 0xc7c1b6, trim: 0xa8a297, frame: 0x33373d, glazing: 'two_pane', door: 'solid', awning: null, brick: false, panels: true, storeys: 1 },
  brick_two_storey: { wall: 0x96543a, trim: 0x7f452f, frame: 0x25292e, glazing: 'wide', door: 'glass', awning: null, brick: true, panels: false, storeys: 2 },
  wide_window: { wall: 0xcdc8bd, trim: 0xb0aa9e, frame: 0x2f333a, glazing: 'wide', door: 'none', awning: null, brick: false, panels: true, storeys: 1 },
  concrete_door: { wall: 0xb3ada1, trim: 0x99938a, frame: 0x3a3229, glazing: 'narrow', door: 'recessed', awning: null, brick: false, panels: true, storeys: 1 },
  narrow_shop: { wall: 0xc9c2b6, trim: 0xaaa397, frame: 0x2b2f35, glazing: 'two_pane', door: 'glass', awning: null, brick: false, panels: true, storeys: 1 },
  glass_front: { wall: 0xc2bcb1, trim: 0xa39d92, frame: 0x23272c, glazing: 'shopfront', door: 'glass', awning: null, brick: false, panels: false, storeys: 1 },
  yellow_awning: { wall: 0xb8905f, trim: 0x9c7849, frame: 0x2b2f35, glazing: 'shopfront', door: 'glass', awning: 0xe4c46a, brick: false, panels: false, storeys: 1 },
  black_awning: { wall: 0xc4beb2, trim: 0xa19b90, frame: 0x24282d, glazing: 'wide', door: 'glass', awning: 0x24262b, brick: false, panels: true, storeys: 1 },
};

function brickCourses(group: THREE.Group, width: number, height: number, y0: number, mortar: THREE.Material) {
  const rows = Math.max(2, Math.min(14, Math.round(height / 0.26)));
  for (let i = 1; i < rows; i++) {
    place(group, box(width, 0.012, 0.012, mortar), 0, y0 + (height / rows) * i, 0.012);
  }
}

export function buildStorefrontModule(params: Params, opts: KitOptions) {
  const style = FACADE_STYLES[str(params.variant, 'modern_grey')] ?? FACADE_STYLES.modern_grey;
  const width = num(params.width, 4.2);
  const height = num(params.height, style.storeys === 2 ? 6.6 : 3.5);
  const depth = num(params.depth, 0.5);
  const awning = params.awning === false ? null : style.awning;
  const group = new THREE.Group();
  const wall = makeMat(style.wall, { roughness: style.brick ? 0.92 : 0.82 });
  const trim = makeMat(style.trim, { roughness: 0.78 });
  const frame = makeMat(style.frame, { roughness: 0.4, metalness: 0.45 });
  const glass = glassMat();
  const plinthH = 0.32;

  place(group, box(width, height, depth, wall), 0, height / 2, 0);
  place(group, box(width + 0.04, plinthH, depth + 0.03, trim), 0, plinthH / 2, 0.005);
  place(group, box(width + 0.06, 0.16, depth + 0.06, trim), 0, height - 0.08, 0);
  if (style.brick) brickCourses(group, width, height - plinthH - 0.3, plinthH, makeMat(0x7c4630, { roughness: 0.95 }));
  if (style.panels) {
    for (const sx of [-1, 1]) place(group, box(0.06, height - plinthH, 0.02, trim), sx * (width / 2 - 0.03), (height - plinthH) / 2 + plinthH, depth / 2 + 0.006);
  }

  // Ground-floor shopfront: frame, glass, mullions.
  const frontZ = depth / 2 + 0.008;
  const shopW = width - 0.55;
  const shopH = style.storeys === 2 ? 2.0 : Math.min(2.25, height - 1.25);
  const shopY = plinthH + shopH / 2 + 0.1;
  const doorW = Math.min(1.0, shopW * 0.28);
  const glassW = shopW - doorW - 0.16;
  const glassX = -width / 2 + 0.14 + glassW / 2 + 0.08;

  const drawGlazing = (cx: number, cy: number, w: number, h: number, panes: number, withFrame = true) => {
    place(group, new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass), cx, cy, frontZ + 0.001);
    if (withFrame) {
      place(group, box(w + 0.1, 0.07, 0.05, frame), cx, cy + h / 2 + 0.035, frontZ);
      place(group, box(w + 0.1, 0.07, 0.05, frame), cx, cy - h / 2 - 0.035, frontZ);
      place(group, box(0.07, h + 0.14, 0.05, frame), cx - w / 2 - 0.035, cy, frontZ);
      place(group, box(0.07, h + 0.14, 0.05, frame), cx + w / 2 + 0.035, cy, frontZ);
    }
    for (let i = 1; i < panes; i++) {
      place(group, box(0.045, h, 0.035, frame), cx - w / 2 + (w / panes) * i, cy, frontZ);
    }
  };

  if (style.glazing === 'shopfront' || style.glazing === 'wide' || style.glazing === 'two_pane' || style.glazing === 'narrow') {
    if (style.door === 'recessed') {
      const rec = makeMat(0x2a2521, { roughness: 0.72 });
      place(group, box(0.9, shopH + 0.2, 0.16, rec), width / 2 - 0.62, shopY, frontZ - 0.06);
      place(group, box(0.78, shopH - 0.1, 0.05, makeMat(0x1d1c1b, { roughness: 0.6 })), width / 2 - 0.62, shopY - 0.02, frontZ + 0.02);
      place(group, cyl(0.03, 0.03, 0.16, metal(0xc0a35a, 0.25), 10), width / 2 - 0.34, shopY, frontZ + 0.06, Math.PI / 2, 0, 0);
      for (let i = 0; i < 3; i++) place(group, box(0.9, 0.05, 0.3, trim), width / 2 - 0.62, 0.05 + i * 0.06, frontZ + 0.16 + i * 0.12);
      drawGlazing(glassX - 0.2, shopY, Math.max(0.6, glassW - 0.5), shopH, style.glazing === 'narrow' ? 1 : 2);
    } else if (style.door === 'none') {
      drawGlazing(0, shopY, shopW - 0.1, shopH, 3);
    } else {
      drawGlazing(glassX, shopY, glassW, shopH, style.glazing === 'two_pane' ? 2 : style.glazing === 'narrow' ? 1 : 3);
      // Door bay.
      const dx = width / 2 - 0.14 - doorW / 2 - 0.06;
      place(group, box(doorW, shopH + 0.05, 0.05, style.door === 'glass' ? glass : makeMat(0x25282d, { roughness: 0.5 })), dx, shopY, frontZ + 0.02);
      place(group, box(doorW + 0.1, 0.07, 0.06, frame), dx, shopY + shopH / 2 + 0.03, frontZ + 0.01);
      place(group, box(doorW + 0.1, 0.07, 0.06, frame), dx, shopY - shopH / 2 - 0.03, frontZ + 0.01);
      for (const sx of [-1, 1]) place(group, box(0.06, shopH + 0.12, 0.06, frame), dx + sx * (doorW / 2 + 0.03), shopY, frontZ + 0.01);
      place(group, box(0.05, shopH, 0.03, frame), dx, shopY, frontZ + 0.02);
      place(group, cyl(0.022, 0.022, 0.34, metal(0xc7a95c, 0.22), 10), dx - doorW * 0.28, shopY - 0.05, frontZ + 0.07);
      if (style.door === 'glass') place(group, box(doorW - 0.14, shopH - 0.3, 0.02, glass), dx, shopY, frontZ + 0.03);
    }
  }

  // Sign band above the shopfront.
  place(group, box(width - 0.3, 0.34, 0.06, trim), 0, height - (style.storeys === 2 ? 1.1 : 0.42), frontZ + 0.01);
  place(group, box(width - 0.5, 0.22, 0.02, makeMat(0x1f2226, { roughness: 0.5 })), 0, height - (style.storeys === 2 ? 1.1 : 0.42), frontZ + 0.05);

  // Upper storey windows.
  if (style.storeys === 2) {
    const rows = 1;
    for (let r = 0; r < rows; r++) {
      const wy = height - 2.0 - r * 2.4;
      for (let i = 0; i < 3; i++) {
        drawGlazing(-width / 2 + 0.7 + i * ((width - 1.4) / 2), wy, Math.min(1.15, (width - 1.8) / 3), 1.35, 2);
      }
    }
  }

  if (awning !== null) {
    const awn = makeMat(awning, { roughness: 0.82 });
    const awnY = shopY + shopH / 2 + 0.24;
    place(group, box(shopW, 0.05, 0.95, awn), 0, awnY, frontZ + 0.42, 0.26, 0, 0);
    place(group, box(shopW, 0.24, 0.04, new THREE.MeshStandardMaterial({ color: new THREE.Color(awning).offsetHSL(0, 0, -0.06), roughness: 0.85 })), 0, awnY - 0.2, frontZ + 0.9, 0.26, 0, 0);
    for (const sx of [-1, 1]) place(group, box(0.04, 0.04, 0.9, metal(0x8a8a8a, 0.4)), sx * (shopW / 2 - 0.1), awnY + 0.18, frontZ + 0.4, 0.34, 0, 0);
  }
  return group;
}

/** Full building massing for the city: shopfront base plus glazed upper floors. */
export function buildCityBuilding(params: Params, opts: KitOptions) {
  const style = FACADE_STYLES[str(params.style, 'modern_grey')] ?? FACADE_STYLES.modern_grey;
  const width = num(params.width, 8);
  const depth = num(params.depth, 8);
  const floors = Math.max(1, Math.round(num(params.floors, 2)));
  const floorH = 3.3;
  const height = num(params.height, floors * floorH + 0.9);
  const group = new THREE.Group();
  const wallColour = num(params.wallColour, style.wall);
  const wall = makeMat(wallColour, { roughness: style.brick ? 0.92 : 0.8 });
  const trim = makeMat(new THREE.Color(wallColour).offsetHSL(0, -0.02, -0.09), { roughness: 0.8 });
  const frame = makeMat(style.frame, { roughness: 0.4, metalness: 0.45 });
  const glass = glassMat();

  place(group, box(width, height, depth, wall), 0, height / 2, 0);
  place(group, box(width + 0.12, 0.4, depth + 0.12, trim), 0, 0.2, 0);
  place(group, box(width + 0.16, 0.5, depth + 0.16, trim), 0, height - 0.25, 0);
  if (style.brick) brickCourses(group, width, height - 0.9, 0.4, makeMat(0x7c4630, { roughness: 0.95 }));

  const frontZ = depth / 2 + 0.01;
  const shopW = width - 0.9;
  const shopH = 2.35;
  const shopY = 0.45 + shopH / 2;
  const doorW = Math.min(1.1, shopW * 0.24);
  const glassW = shopW - doorW - 0.2;
  const glassX = -width / 2 + 0.2 + glassW / 2 + 0.1;

  const pane = (cx: number, cy: number, w: number, h: number, panes: number) => {
    place(group, new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass), cx, cy, frontZ + 0.002);
    place(group, box(w + 0.12, 0.08, 0.06, frame), cx, cy + h / 2 + 0.04, frontZ);
    place(group, box(w + 0.12, 0.08, 0.06, frame), cx, cy - h / 2 - 0.04, frontZ);
    place(group, box(0.08, h + 0.16, 0.06, frame), cx - w / 2 - 0.04, cy, frontZ);
    place(group, box(0.08, h + 0.16, 0.06, frame), cx + w / 2 + 0.04, cy, frontZ);
    for (let i = 1; i < panes; i++) place(group, box(0.05, h, 0.04, frame), cx - w / 2 + (w / panes) * i, cy, frontZ);
  };

  pane(glassX, shopY, glassW, shopH, Math.max(2, Math.round(glassW / 1.1)));
  const dx = width / 2 - 0.2 - doorW / 2 - 0.08;
  place(group, box(doorW, shopH + 0.1, 0.05, glass), dx, shopY, frontZ + 0.02);
  place(group, box(doorW + 0.12, 0.08, 0.07, frame), dx, shopY + shopH / 2 + 0.02, frontZ);
  place(group, box(doorW + 0.12, 0.08, 0.07, frame), dx, shopY - shopH / 2 - 0.03, frontZ);
  for (const sx of [-1, 1]) place(group, box(0.07, shopH + 0.1, 0.07, frame), dx + sx * (doorW / 2 + 0.04), shopY, frontZ);

  // Sign band.
  place(group, box(width - 0.5, 0.42, 0.08, trim), 0, 0.4 + shopH + 0.36, frontZ);
  place(group, box(width - 0.8, 0.24, 0.02, makeMat(0x1e2126, { roughness: 0.45 })), 0, 0.4 + shopH + 0.36, frontZ + 0.05);

  // Upper floor windows, front and both flanks.
  const upperFloors = Math.max(0, Math.min(6, floors - 1));
  for (let f = 0; f < upperFloors; f++) {
    const y = 0.4 + shopH + 1.0 + f * floorH;
    if (y + 0.8 > height - 0.5) break;
    const count = Math.max(2, Math.round(width / 2.2));
    for (let i = 0; i < count; i++) {
      const cx = -width / 2 + (width / count) * (i + 0.5);
      pane(cx, y, Math.min(1.4, (width / count) * 0.66), 1.5, 2);
    }
    const sideCount = Math.max(1, Math.min(2, Math.round(depth / 4)));
    for (let i = 0; i < sideCount; i++) {
      const cz = -depth / 2 + (depth / sideCount) * (i + 0.5);
      for (const sx of [-1, 1]) {
        place(group, new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), glass), sx * (width / 2 + 0.005), y, cz, 0, sx * Math.PI / 2, 0);
        place(group, box(0.05, 1.5, 1.2, frame), sx * (width / 2 + 0.01), y, cz);
        place(group, box(0.05, 0.06, 1.2, frame), sx * (width / 2 + 0.02), y, cz);
      }
    }
  }

  // Parapet and rooftop plant.
  const parapet = makeMat(new THREE.Color(wallColour).offsetHSL(0, -0.02, -0.12), { roughness: 0.85 });
  const parapetH = 0.85;
  for (const sz of [-1, 1]) place(group, box(width + 0.2, parapetH, 0.18, parapet), 0, height - 0.25 + parapetH / 2, sz * (depth / 2 + 0.1));
  for (const sx of [-1, 1]) place(group, box(0.18, parapetH, depth + 0.2, parapet), sx * (width / 2 + 0.1), height - 0.25 + parapetH / 2, 0);
  if (bool(params.rooftop, true)) {
    place(group, box(2.0, 1.0, 1.6, makeMat(0x9a958b, { roughness: 0.85 })), width * 0.16, height + 0.35, -depth * 0.1);
    place(group, box(1.8, 0.12, 1.4, makeMat(0x7d786f, { roughness: 0.9 })), width * 0.16, height + 0.9, -depth * 0.1);
    place(group, cyl(0.28, 0.28, 0.12, metal(0x8f949c, 0.45), 16), width * 0.16, height + 1.0, -depth * 0.1);
  }
  if (params.awning === true) {
    const awn = makeMat(num(params.awningColour, 0xe79ab5), { roughness: 0.82 });
    place(group, box(shopW, 0.06, 1.15, awn), 0, shopY + shopH / 2 + 0.28, frontZ + 0.52, 0.24, 0, 0);
  }
  return group;
}

export function buildAwning(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const fabric = makeMat(opts.color, { roughness: 0.85 });
  const edge = makeMat(new THREE.Color(opts.color).offsetHSL(0, 0, -0.07), { roughness: 0.86 });
  const width = num(params.width, 3.4);
  const depth = num(params.depth, 1.1);
  const angle = num(params.slope, 0.26);
  const y = num(params.height, 2.9);
  place(group, box(width, 0.06, depth, fabric), 0, y, depth / 2, angle, 0, 0);
  place(group, box(width, 0.26, 0.05, edge), 0, y - Math.sin(angle) * depth / 2 - 0.13, depth, angle, 0, 0);
  for (const sx of [-1, 1]) {
    place(group, box(0.05, 0.05, depth, metal(0x8b8b8b, 0.4)), sx * (width / 2 - 0.08), y + 0.14, depth / 2 - 0.02, 0.6, 0, 0);
    place(group, box(0.08, 0.5, 0.08, metal(0x24272c, 0.45)), sx * (width / 2 - 0.08), y - 0.24, 0.06);
  }
  return group;
}

export function buildWaterTank(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const body = makeMat(0x2f3136, { roughness: 0.6, metalness: 0.25 });
  const band = makeMat(0x40434a, { roughness: 0.55, metalness: 0.3 });
  const leg = metal(0x6a6e75, 0.4);
  const radius = num(params.radius, 0.75);
  const height = num(params.height, 1.5);
  place(group, cyl(radius, radius, height, body, 22), 0, height / 2 + 0.4, 0);
  place(group, new THREE.Mesh(new THREE.ConeGeometry(radius * 1.02, 0.3, 22), band), 0, height + 0.55, 0);
  place(group, cyl(radius * 1.03, radius * 1.03, 0.06, band, 22), 0, height * 0.6 + 0.4, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    place(group, cyl(0.05, 0.06, 0.5, leg, 8), Math.cos(a) * radius * 0.7, 0.2, Math.sin(a) * radius * 0.7);
  }
  place(group, box(radius * 1.5, 0.06, 0.06, leg), 0, 0.44, 0);
  return group;
}

export function buildRollerShutter(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const slat = makeMat(opts.color, { roughness: 0.62, metalness: 0.18 });
  const frame = metal(0x24272c, 0.45);
  const width = num(params.width, 3.0);
  const height = num(params.height, 2.5);
  place(group, box(width, height, 0.08, slat), 0, height / 2, 0);
  for (let i = 1; i < Math.round(height / 0.18); i++) {
    place(group, box(width - 0.04, 0.012, 0.02, makeMat(0x1a1c20, { roughness: 0.8 })), 0, (height / Math.round(height / 0.18)) * i, 0.05);
  }
  for (const sx of [-1, 1]) place(group, box(0.1, height + 0.2, 0.18, frame), sx * (width / 2 + 0.05), height / 2, 0);
  place(group, box(width + 0.3, 0.2, 0.22, frame), 0, height + 0.1, 0);
  place(group, box(0.28, 0.08, 0.04, filmHandle()), 0, 0.6, 0.07);
  return group;
}

function filmHandle() {
  return makeMat(0xb9bec7, { roughness: 0.3, metalness: 0.8 });
}

export function buildEntryDoor(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const frame = metal(0x22252a, 0.42);
  const leaf = makeMat(opts.color, { roughness: 0.5 });
  const width = num(params.width, 1.0);
  const height = num(params.height, 2.2);
  place(group, box(width + 0.24, height + 0.16, 0.16, makeMat(0x9a948a, { roughness: 0.85 })), 0, (height + 0.16) / 2, 0);
  place(group, box(width, height, 0.06, leaf), 0, height / 2, 0.06);
  place(group, box(width - 0.14, height - 0.3, 0.02, makeMat(new THREE.Color(opts.color).offsetHSL(0, 0, 0.05), { roughness: 0.45 })), 0, height / 2 + 0.06, 0.1);
  place(group, box(width - 0.06, 0.16, 0.03, frame), 0, height - 0.08, 0.09);
  place(group, cyl(0.022, 0.022, 0.34, makeMat(0xc9ab63, { roughness: 0.28, metalness: 0.8 }), 10), width / 2 - 0.16, height * 0.46, 0.12, Math.PI / 2, 0, 0);
  return group;
}

export function buildRooftopRail(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const wall = makeMat(CONCRETE, { roughness: 0.88 });
  const rail = metal(0x272a2f, 0.4);
  const width = num(params.width, 3.6);
  place(group, box(width, 0.45, 0.3, wall), 0, 0.22, 0);
  const posts = Math.max(2, Math.round(width / 0.9) + 1);
  for (let i = 0; i < posts; i++) {
    place(group, box(0.04, 0.75, 0.04, rail), -width / 2 + (width / (posts - 1)) * i, 0.82, 0);
  }
  place(group, box(width, 0.05, 0.05, rail), 0, 1.2, 0);
  place(group, box(width, 0.03, 0.03, rail), 0, 0.95, 0);
  place(group, box(width, 0.03, 0.03, rail), 0, 0.7, 0);
  return group;
}

/* ──────────────────────────── Street furniture ──────────────────────────── */

export function buildStreetLamp(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'modern');
  const post = metal(0x353941, 0.4);
  const head = makeMat(0x2b2e34, { roughness: 0.45, metalness: 0.4 });
  const lens = makeMat(0x0d0c0a, { roughness: 0.3, emissive: 0xfff0c8, emissiveIntensity: opts.active ? 2.6 : 1.2 });
  const height = num(params.height, 4.2);
  place(group, cyl(0.09, 0.14, 0.55, post, 14), 0, 0.27, 0);
  place(group, cyl(0.05, 0.075, height - 0.55, post, 12), 0, 0.55 + (height - 0.55) / 2, 0);
  if (variant === 'lantern') {
    place(group, box(0.05, 0.05, 0.32, post), 0, height - 0.06, 0.16);
    place(group, cyl(0.07, 0.07, 0.12, head, 10), 0, height, 0.3);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.52, 8), makeMat(0x1f2227, { roughness: 0.4 }));
    place(group, lantern, 0, height + 0.32, 0.3);
    place(group, cyl(0.2, 0.2, 0.4, lens, 8), 0, height + 0.32, 0.3);
    place(group, new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 8), head), 0, height + 0.66, 0.3);
    place(group, sphere(0.05, head, 8), 0, height + 0.79, 0.3);
  } else {
    place(group, box(0.1, 0.1, 1.05, post), 0, height - 0.02, 0.48);
    place(group, box(0.62, 0.14, 0.92, head), 0, height - 0.1, 0.92, 0.06, 0, 0);
    place(group, box(0.52, 0.04, 0.78, lens), 0, height - 0.19, 0.92, 0.06, 0, 0);
  }
  group.userData.emissiveMats = [lens];
  return group;
}

export function buildTrafficLight(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const post = metal(0x2f3238, 0.42);
  const housing = makeMat(0x25282d, { roughness: 0.5 });
  const height = num(params.height, 3.4);
  place(group, cyl(0.11, 0.15, 0.35, post, 14), 0, 0.17, 0);
  place(group, cyl(0.06, 0.07, height, post, 12), 0, height / 2, 0);
  place(group, box(0.16, 0.16, 0.16, post), 0, height + 0.06, 0);
  const boxW = 0.34;
  place(group, box(boxW, 0.95, 0.26, housing), 0, height + 0.62, 0.18);
  place(group, box(boxW + 0.05, 0.06, 0.3, makeMat(0x1b1d21, { roughness: 0.5 })), 0, height + 1.12, 0.18);
  const colors = [0xd6473f, 0xe0b13c, 0x46a55e];
  colors.forEach((c, i) => {
    const lens = makeMat(0x101012, { roughness: 0.25, emissive: c, emissiveIntensity: i === 2 ? (opts.active ? 2.4 : 1.5) : 0.6 });
    place(group, cyl(0.09, 0.09, 0.04, lens, 14), 0, height + 0.92 - i * 0.3, 0.32, Math.PI / 2, 0, 0);
    place(group, cyl(0.11, 0.11, 0.05, housing, 14), 0, height + 0.92 - i * 0.3, 0.3, Math.PI / 2, 0, 0);
  });
  place(group, box(0.26, 0.34, 0.02, makeMat(0x1b1d21, { roughness: 0.5 })), 0, height - 0.1, 0.19);
  place(group, box(0.05, 0.9, 0.05, post), 0.16, height + 0.62, 0.18);
  return group;
}

export function buildParkBench(params: Params, opts: KitOptions) {
  // Sheet 08: black cast end frames with armrests; timber variant has seat and
  // back slats, metal variant a solid black seat pan and back panel.
  const group = new THREE.Group();
  const variant = str(params.variant, 'timber');
  const back = bool(params.back, true);
  const frame = metal(0x1f2125, 0.45);
  const length = num(params.length, 1.6);
  const seatY = 0.44;
  const isMetal = variant === 'metal';
  const slat = isMetal ? makeMat(0x2c2e33, { roughness: 0.5, metalness: 0.4 }) : makeMat(opts.color, { roughness: 0.8 });
  const inner = length - 0.16;
  if (isMetal) {
    place(group, rbox(inner, 0.05, 0.46, 0.02, slat), 0, seatY, 0.02);
    if (back) place(group, rbox(inner, 0.34, 0.045, 0.02, slat), 0, seatY + 0.3, -0.22, -0.2, 0, 0);
  } else {
    for (let i = 0; i < 3; i++) place(group, rbox(inner, 0.045, 0.13, 0.012, slat), 0, seatY, -0.14 + i * 0.145);
    if (back) for (let i = 0; i < 2; i++) place(group, rbox(inner, 0.12, 0.04, 0.012, slat), 0, seatY + 0.2 + i * 0.15, -0.21 - i * 0.03, -0.2, 0, 0);
  }
  // End frames: front leg, raked back leg/back support, seat rail and armrest.
  for (const sx of [-1, 1]) {
    const x = sx * (length / 2 - 0.06);
    place(group, rbox(0.06, seatY, 0.06, 0.012, frame), x, seatY / 2, 0.2);
    place(group, rbox(0.06, seatY, 0.06, 0.012, frame), x, seatY / 2, -0.2);
    place(group, rbox(0.06, 0.06, 0.5, 0.012, frame), x, seatY - 0.04, 0);
    place(group, rbox(0.06, 0.04, 0.48, 0.012, frame), x, 0.02, 0);
    if (back) place(group, rbox(0.06, 0.48, 0.06, 0.012, frame), x, seatY + 0.2, -0.24, -0.2, 0, 0);
    // Armrest on a short post.
    place(group, rbox(0.07, 0.05, 0.42, 0.018, frame), x, seatY + 0.24, 0.0);
    place(group, rbox(0.05, 0.22, 0.05, 0.012, frame), x, seatY + 0.11, 0.17);
  }
  return group;
}

export function buildLitterBin(params: Params, opts: KitOptions) {
  // Sheet 08: black round bin with a domed lid and front mouth; square bin is a
  // rounded black box with a hooded slot.
  const group = new THREE.Group();
  const variant = str(params.variant, 'round');
  const body = makeMat(0x212327, { roughness: 0.5, metalness: 0.35 });
  const band = makeMat(0x393c42, { roughness: 0.4, metalness: 0.5 });
  const hole = makeMat(0x060607, { roughness: 0.9 });
  if (variant === 'square') {
    place(group, rbox(0.46, 0.8, 0.4, 0.04, body), 0, 0.42, 0);
    place(group, rbox(0.48, 0.05, 0.42, 0.015, band), 0, 0.025, 0);
    place(group, rbox(0.5, 0.08, 0.44, 0.03, band), 0, 0.84, 0);
    place(group, rbox(0.3, 0.09, 0.02, 0.01, hole), 0, 0.7, 0.2);
    place(group, rbox(0.36, 0.03, 0.06, 0.01, band), 0, 0.765, 0.21);
    // Fine perforation rows on the front.
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) place(group, box(0.02, 0.02, 0.004, hole), -0.125 + c * 0.05, 0.22 + r * 0.08, 0.201);
  } else {
    place(group, cyl(0.25, 0.23, 0.78, body, 28), 0, 0.41, 0);
    place(group, cyl(0.25, 0.25, 0.03, band, 28), 0, 0.015, 0);
    place(group, cyl(0.262, 0.262, 0.08, band, 28), 0, 0.8, 0);
    place(group, new THREE.Mesh(new THREE.SphereGeometry(0.25, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2), body), 0, 0.84, 0).scale.y = 0.28;
    // Front mouth cut into the top band.
    const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.1, 16, 1, true, -0.55, 1.1), hole);
    mouth.material.side = THREE.DoubleSide;
    place(group, mouth, 0, 0.72, 0);
  }
  return group;
}

export function buildFireHydrant(params: Params, opts: KitOptions) {
  // Sheet 08: classic pink hydrant: flanged foot, barrel, bolted collar,
  // domed bonnet with a pentagon nut, two side outlets and a big front outlet.
  const group = new THREE.Group();
  const paint = makeMat(opts.color, { roughness: 0.45, metalness: 0.1 });
  const dark = makeMat(new THREE.Color(opts.color).offsetHSL(0, -0.05, -0.12), { roughness: 0.5, metalness: 0.1 });
  const bolt = makeMat(new THREE.Color(opts.color).offsetHSL(0, -0.1, 0.12), { roughness: 0.4, metalness: 0.2 });
  place(group, cyl(0.21, 0.23, 0.06, dark, 24), 0, 0.03, 0);
  place(group, cyl(0.17, 0.2, 0.06, paint, 24), 0, 0.09, 0);
  place(group, cyl(0.14, 0.15, 0.56, paint, 24), 0, 0.4, 0);
  place(group, cyl(0.18, 0.18, 0.06, dark, 24), 0, 0.7, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    place(group, cyl(0.014, 0.014, 0.03, bolt, 8), Math.cos(a) * 0.165, 0.745, Math.sin(a) * 0.165);
  }
  place(group, cyl(0.16, 0.15, 0.08, paint, 24), 0, 0.77, 0);
  place(group, new THREE.Mesh(new THREE.SphereGeometry(0.155, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint), 0, 0.81, 0).scale.y = 0.75;
  place(group, cyl(0.04, 0.05, 0.06, dark, 5), 0, 0.95, 0);
  for (const sx of [-1, 1]) {
    place(group, cyl(0.065, 0.07, 0.11, paint, 18), sx * 0.18, 0.52, 0, 0, 0, Math.PI / 2);
    place(group, cyl(0.075, 0.075, 0.04, dark, 6), sx * 0.25, 0.52, 0, 0, 0, Math.PI / 2);
  }
  place(group, cyl(0.085, 0.09, 0.1, paint, 18), 0, 0.46, 0.17, Math.PI / 2, 0, 0);
  place(group, cyl(0.095, 0.095, 0.045, dark, 6), 0, 0.46, 0.235, Math.PI / 2, 0, 0);
  return group;
}

export function buildBusShelter(params: Params, opts: KitOptions) {
  // Sheet 08: black-framed glass shelter: glazed back in three panes, glazed
  // ends, gently curved roof with a deep fascia, timber bench inside.
  const group = new THREE.Group();
  const frame = metal(0x1f2125, 0.4);
  const glass = glassMat();
  const roof = makeMat(0x2a2c31, { roughness: 0.45, metalness: 0.35 });
  const wood = makeMat(0xa0693c, { roughness: 0.8 });
  const width = num(params.width, 3.6);
  const depth = num(params.depth, 1.4);
  const height = num(params.height, 2.4);
  const post = 0.07;
  const backZ = -depth / 2 + 0.06;
  // Posts: four corners plus two mullions in the back wall.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, box(post, height, post, frame), sx * (width / 2 - 0.05), height / 2, sz * (depth / 2 - 0.05));
  for (const fx of [-1 / 6, 1 / 6]) place(group, box(0.05, height - 0.1, 0.05, frame), fx * width, (height - 0.1) / 2, backZ);
  // Glass: back panes and the two ends, held between top and bottom rails.
  const paneH = height - 0.32;
  place(group, box(width - 0.1, paneH, 0.02, glass), 0, 0.16 + paneH / 2, backZ);
  for (const sx of [-1, 1]) place(group, box(0.02, paneH, depth - 0.12, glass), sx * (width / 2 - 0.05), 0.16 + paneH / 2, 0);
  for (const y of [0.14, height - 0.14]) {
    place(group, box(width - 0.06, 0.04, 0.05, frame), 0, y, backZ);
    for (const sx of [-1, 1]) place(group, box(0.05, 0.04, depth - 0.06, frame), sx * (width / 2 - 0.05), y, 0);
  }
  // Curved roof: a shallow arc across the depth plus a front fascia.
  const roofR = 3.2;
  const span = depth + 0.3;
  const theta = 2 * Math.asin(span / 2 / roofR);
  const roofGeo = new THREE.CylinderGeometry(roofR, roofR, width + 0.2, 32, 1, true, -theta / 2, theta);
  // Arc axis along X, crown pointing up.
  roofGeo.rotateZ(Math.PI / 2);
  roofGeo.rotateX(-Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, roof);
  roofMesh.material.side = THREE.DoubleSide;
  roofMesh.position.set(0, height + 0.06 - roofR, 0);
  group.add(roofMesh);
  place(group, box(width + 0.2, 0.06, span, roof), 0, height + 0.02, 0);
  place(group, box(width + 0.2, 0.12, 0.05, roof), 0, height, span / 2 - 0.02);
  // Bench.
  place(group, rbox(width - 0.6, 0.05, 0.36, 0.012, wood), 0, 0.45, backZ + 0.24);
  for (const sx of [-1, 1]) place(group, box(0.05, 0.43, 0.3, frame), sx * (width / 2 - 0.5), 0.215, backZ + 0.24);
  return group;
}

export function buildMailbox(params: Params, opts: KitOptions) {
  // Sheet 08: blue collection box, arched top seen from the front, pull-down
  // chute door with a handle, raised on four short legs.
  const group = new THREE.Group();
  const blue = makeMat(opts.color, { roughness: 0.4, metalness: 0.25 });
  const dark = makeMat(new THREE.Color(opts.color).offsetHSL(0, 0, -0.12), { roughness: 0.45, metalness: 0.25 });
  const chrome = metal(0xc7cbd1, 0.25);
  const w = 0.5, d = 0.52, legH = 0.26, bodyH = 0.62;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    place(group, box(0.05, legH, 0.05, dark), sx * (w / 2 - 0.04), legH / 2, sz * (d / 2 - 0.04));
    place(group, box(0.09, 0.015, 0.09, dark), sx * (w / 2 - 0.04), 0.008, sz * (d / 2 - 0.04));
  }
  place(group, box(w + 0.02, 0.04, d + 0.02, dark), 0, legH + 0.02, 0);
  place(group, rbox(w, bodyH, d, 0.02, blue), 0, legH + 0.04 + bodyH / 2, 0);
  // Arched top: half cylinder running front to back.
  const archGeo = new THREE.CylinderGeometry(w / 2, w / 2, d, 28, 1, false, -Math.PI / 2, Math.PI);
  archGeo.rotateX(-Math.PI / 2);
  const arch = new THREE.Mesh(archGeo, blue);
  arch.castShadow = true;
  place(group, arch, 0, legH + 0.04 + bodyH, 0);
  // Front chute door and handle, a side seam.
  const topY = legH + 0.04 + bodyH;
  place(group, rbox(w - 0.1, 0.2, 0.02, 0.01, dark), 0, topY - 0.08, d / 2 + 0.005);
  place(group, rbox(0.16, 0.03, 0.04, 0.012, chrome), 0, topY - 0.15, d / 2 + 0.025);
  place(group, box(w - 0.12, 0.012, 0.01, dark), 0, legH + 0.24, d / 2 + 0.006);
  return group;
}

export function buildStreetSign(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'plates');
  const post = metal(0x2c2f35, 0.42);
  const height = num(params.height, 2.5);
  place(group, cyl(0.09, 0.12, 0.2, post, 14), 0, 0.1, 0);
  place(group, cyl(0.035, 0.045, height, post, 10), 0, height / 2, 0);
  if (variant === 'round') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 26), makeMat(0xb03a3a, { roughness: 0.5 }));
    place(group, ring, 0, height - 0.1, 0.06);
    place(group, cyl(0.29, 0.29, 0.03, makeMat(0xe9e6df, { roughness: 0.7 }), 26), 0, height - 0.1, 0.06, Math.PI / 2, 0, 0);
  } else {
    place(group, box(0.62, 0.24, 0.03, makeMat(opts.color, { roughness: 0.5 })), 0.24, height - 0.14, 0.04);
    place(group, box(0.52, 0.03, 0.02, makeMat(0xf0ece4, { roughness: 0.6 })), 0.24, height - 0.14, 0.06);
    place(group, box(0.55, 0.22, 0.03, makeMat(0xe9e5dd, { roughness: 0.6 })), -0.22, height - 0.46, 0.04);
    for (let i = 0; i < 2; i++) place(group, box(0.42, 0.02, 0.01, makeMat(0x3a3d44, { roughness: 0.7 })), -0.22, height - 0.42 + i * 0.07, 0.06);
  }
  return group;
}

export function buildBikeRack(params: Params, opts: KitOptions) {
  // Sheet 08: thick black inverted-U hoop with round foot plates.
  const group = new THREE.Group();
  const metalMat = metal(0x1f2125, 0.35);
  const half = 0.3;
  const h = 0.82;
  const r = 0.16;
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(new THREE.Vector3(-half, 0, 0), new THREE.Vector3(-half, h - r, 0)));
  path.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-half, h - r, 0), new THREE.Vector3(-half, h, 0), new THREE.Vector3(-half + r, h, 0)));
  path.add(new THREE.LineCurve3(new THREE.Vector3(-half + r, h, 0), new THREE.Vector3(half - r, h, 0)));
  path.add(new THREE.QuadraticBezierCurve3(new THREE.Vector3(half - r, h, 0), new THREE.Vector3(half, h, 0), new THREE.Vector3(half, h - r, 0)));
  path.add(new THREE.LineCurve3(new THREE.Vector3(half, h - r, 0), new THREE.Vector3(half, 0, 0)));
  const hoop = new THREE.Mesh(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 48, 0.04, 12, false), metalMat);
  hoop.castShadow = true;
  group.add(hoop);
  for (const sx of [-1, 1]) place(group, cyl(0.08, 0.09, 0.025, metalMat, 16), sx * half, 0.0125, 0);
  return group;
}

export function buildBollard(params: Params, opts: KitOptions) {
  // Sheet 08: polished steel post with two dark bands and a domed cap.
  const group = new THREE.Group();
  const steel = metal(0x9fa4ab, 0.25);
  const bandMat = makeMat(0x2a2c31, { roughness: 0.5, metalness: 0.4 });
  const height = num(params.height, 0.95);
  const r = 0.085;
  place(group, cyl(r + 0.02, r + 0.03, 0.03, bandMat, 20), 0, 0.015, 0);
  place(group, cyl(r, r, height - 0.06, steel, 24), 0, 0.03 + (height - 0.06) / 2, 0);
  for (const y of [height - 0.2, height - 0.3]) place(group, cyl(r + 0.004, r + 0.004, 0.035, bandMat, 24), 0, y, 0);
  place(group, new THREE.Mesh(new THREE.SphereGeometry(r, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel), 0, height - 0.03, 0).scale.y = 0.55;
  return group;
}

export function buildFenceSection(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'metal');
  const width = num(params.width, 2.4);
  const height = num(params.height, variant === 'timber' ? 1.05 : 1.2);
  if (variant === 'timber') {
    const post = makeMat(0x8a5f3a, { roughness: 0.9 });
    place(group, box(0.14, height, 0.14, post), -width / 2, height / 2, 0);
    place(group, box(0.14, height, 0.14, post), width / 2, height / 2, 0);
    place(group, box(width, 0.16, 0.06, post), 0, height - 0.12, 0);
    place(group, box(width, 0.16, 0.06, post), 0, height * 0.45, 0);
  } else {
    const iron = metal(0x24272c, 0.4);
    for (const sx of [-1, 1]) place(group, box(0.1, height, 0.1, iron), sx * (width / 2 - 0.05), height / 2, 0);
    place(group, box(width, 0.07, 0.05, iron), 0, height - 0.04, 0);
    place(group, box(width, 0.05, 0.04, iron), 0, 0.16, 0);
    const bars = Math.max(4, Math.round(width / 0.18));
    for (let i = 1; i < bars; i++) {
      place(group, cyl(0.014, 0.014, height - 0.16, iron, 6), -width / 2 + (width / bars) * i, height / 2 + 0.04, 0);
    }
  }
  return group;
}

/* ───────────────────────────── Ground tiles ───────────────────────────── */

const GROUND_STYLES: Record<string, { base: number; rough?: number; marking?: number; kind: string }> = {
  road_dashed: { base: 0x3b3d42, kind: 'dashed' },
  road_double: { base: 0x3b3d42, kind: 'double' },
  road_corner: { base: 0x3b3d42, kind: 'corner' },
  intersection: { base: 0x3b3d42, kind: 'cross' },
  crosswalk: { base: 0x3b3d42, kind: 'zebra' },
  paving: { base: 0xc9c4b8, kind: 'paving' },
  paving_kerb: { base: 0xc9c4b8, kind: 'paving_kerb' },
  kerb: { base: 0xbdb8ac, kind: 'kerb' },
  grass: { base: 0x5c8446, rough: 0.95, kind: 'grass' },
  dirt: { base: 0x8a6a4a, rough: 0.98, kind: 'dirt' },
  slab: { base: 0xbdb8ad, kind: 'slab' },
  herringbone: { base: 0xc0a98a, kind: 'herringbone' },
  brick_paving: { base: 0x9d6047, kind: 'brick' },
  manhole: { base: 0x3b3d42, kind: 'manhole' },
  grass_edge: { base: 0x5c8446, rough: 0.95, kind: 'grass_edge' },
  road_lane: { base: 0x3b3d42, kind: 'lane' },
};

export function buildGroundTile(params: Params, opts: KitOptions) {
  const style = GROUND_STYLES[str(params.variant, 'paving')] ?? GROUND_STYLES.paving;
  const size = num(params.size, 4);
  const group = new THREE.Group();
  const surface = makeMat(style.base, { roughness: style.rough ?? 0.88 });
  const line = makeMat(0xefeadf, { roughness: 0.8 });
  const yellow = makeMat(0xd8b23c, { roughness: 0.8 });
  const blue = makeMat(0x2f7fc4, { roughness: 0.75 });
  const thick = 0.12;
  place(group, box(size, thick, size, surface), 0, -thick / 2, 0);
  const lift = 0.004;
  const mark = (w: number, d: number, x: number, z: number, mat = line, rot = 0) => place(group, box(w, 0.01, d, mat), x, lift, z, 0, rot, 0);
  const s = size;
  switch (style.kind) {
    case 'dashed':
      for (let i = 0; i < 3; i++) mark(0.18, s * 0.14, 0, -s / 2 + s * 0.16 + i * s * 0.3);
      break;
    case 'double':
      mark(0.12, s, -0.12, 0, yellow);
      mark(0.12, s, 0.12, 0, yellow);
      break;
    case 'corner':
      mark(0.16, s * 0.55, -s * 0.12, s * 0.22);
      mark(s * 0.5, 0.16, s * 0.12, s * 0.48);
      mark(s * 0.5, 0.16, -s * 0.02, s * 0.02);
      break;
    case 'cross':
      for (const z of [-s * 0.32, s * 0.32]) for (let i = 0; i < 4; i++) mark(0.14, s * 0.5, -s * 0.3 + i * s * 0.2, z);
      break;
    case 'zebra':
      for (let i = 0; i < 6; i++) mark(0.34, s * 0.9, -s * 0.35 + i * s * 0.14, 0);
      break;
    case 'paving':
      for (let i = 1; i < 2; i++) {
        mark(s, 0.02, 0, -s / 2 + (s / 2) * i, makeMat(0xa9a49a, { roughness: 0.9 }));
        mark(0.02, s, -s / 2 + (s / 2) * i, 0, makeMat(0xa9a49a, { roughness: 0.9 }));
      }
      break;
    case 'paving_kerb':
      place(group, box(s, 0.16, 0.24, makeMat(0xb3ada1, { roughness: 0.9 })), 0, 0.08, s / 2 - 0.12);
      mark(s, 0.02, 0, -s * 0.1, makeMat(0xa9a49a, { roughness: 0.9 }));
      break;
    case 'kerb':
      place(group, box(s, 0.18, 0.3, makeMat(0xb3ada1, { roughness: 0.9 })), 0, 0.09, 0);
      place(group, box(s, 0.02, 0.3, makeMat(0x9d988d, { roughness: 0.92 })), 0, 0.19, 0);
      break;
    case 'grass':
    case 'dirt':
      break;
    case 'slab':
      mark(0.02, s, 0, 0, makeMat(0xa8a399, { roughness: 0.9 }));
      break;
    case 'herringbone':
      for (let i = 0; i < 8; i++) mark(s * 0.3, 0.03, -s * 0.34 + (i % 4) * s * 0.22, -s * 0.3 + Math.floor(i / 4) * s * 0.5, makeMat(0xa88f70, { roughness: 0.9 }), 0.8);
      break;
    case 'brick':
      for (let r = 1; r < 4; r++) mark(s, 0.025, 0, -s / 2 + (s / 4) * r, makeMat(0x7f4a36, { roughness: 0.95 }));
      for (let i = 0; i < 4; i++) mark(0.025, s, -s / 2 + (s / 4) * (i + 0.5), 0, makeMat(0x7f4a36, { roughness: 0.95 }));
      break;
    case 'manhole':
      place(group, cyl(0.52, 0.52, 0.02, makeMat(0x2c2e33, { roughness: 0.6, metalness: 0.4 }), 26), 0, 0.01, 0);
      for (let i = 0; i < 8; i++) mark(0.08, 0.62, 0, 0, makeMat(0x1d1f23, { roughness: 0.7 }), (i / 8) * Math.PI);
      break;
    case 'grass_edge':
      place(group, box(s, 0.13, s * 0.62, makeMat(0xc9c4b8, { roughness: 0.9 })), 0, -0.05, s * 0.19);
      place(group, box(s, 0.02, s * 0.36, makeMat(0x5c8446, { roughness: 0.95 })), 0, 0.04, -s * 0.3);
      break;
    case 'lane':
      mark(0.16, s, 0, -s * 0.34);
      mark(0.16, s, 0, s * 0.34);
      mark(0.4, s, s * 0.24, 0, blue);
      break;
    default:
      break;
  }
  return group;
}

/* ───────────────────────── Architecture modules ───────────────────────── */

export function buildWallPanel(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'paint');
  const width = num(params.width, 1.2);
  const height = num(params.height, 2.4);
  const thickness = 0.1;
  const base =
    variant === 'brick' ? 0x9d5a3d : variant === 'wood' ? opts.color : variant === 'tile' ? 0xe6e2d8 : opts.color;
  const wall = makeMat(base, { roughness: variant === 'wood' ? 0.72 : 0.85 });
  place(group, box(width, height, thickness, wall), 0, height / 2, 0);
  if (variant === 'brick') {
    for (let i = 1; i < Math.round(height / 0.22); i++) place(group, box(width, 0.01, 0.012, makeMat(0x7c4630, { roughness: 0.95 })), 0, (height / Math.round(height / 0.22)) * i, thickness / 2 + 0.004);
  } else if (variant === 'tile') {
    for (let r = 1; r < 4; r++) place(group, box(width, 0.012, 0.012, makeMat(0xc9c4b8, { roughness: 0.9 })), 0, (height / 4) * r, thickness / 2 + 0.004);
    place(group, box(0.012, height, 0.012, makeMat(0xc9c4b8, { roughness: 0.9 })), 0, height / 2, thickness / 2 + 0.004);
  } else if (variant === 'wood') {
    for (let i = 1; i < 5; i++) place(group, box(0.012, height, 0.012, makeMat(new THREE.Color(base).offsetHSL(0, 0, -0.1), { roughness: 0.75 })), -width / 2 + (width / 5) * i, height / 2, thickness / 2 + 0.004);
  } else {
    place(group, box(width, 0.06, thickness + 0.02, makeMat(0xe8e3d9, { roughness: 0.8 })), 0, height - 0.03, 0);
    place(group, box(width, 0.1, thickness + 0.02, makeMat(new THREE.Color(base).offsetHSL(0, 0, -0.06), { roughness: 0.82 })), 0, 0.05, 0);
  }
  return group;
}

export function buildFloorPanel(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'oak');
  const size = num(params.size, 2);
  const colour = variant === 'oak' ? 0xc69a63 : variant === 'concrete' ? 0xb4afa4 : variant === 'stone' ? 0xa7a29a : variant === 'slate' ? 0x4c4f55 : 0xe4e0d7;
  const mat = makeMat(colour, { roughness: variant === 'oak' ? 0.72 : variant === 'slate' ? 0.62 : 0.9 });
  place(group, box(size, 0.1, size, mat), 0, -0.05, 0);
  const line = makeMat(new THREE.Color(colour).offsetHSL(0, 0, -0.08), { roughness: 0.9 });
  if (variant === 'oak') {
    for (let i = 1; i < 4; i++) place(group, box(size, 0.012, 0.012, line), 0, 0.004, -size / 2 + (size / 4) * i);
  } else if (variant === 'checker') {
    for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) {
      if ((x + z) % 2 === 0) continue;
      place(group, box(size / 4, 0.012, size / 4, makeMat(0x9d9a92, { roughness: 0.85 })), -size / 2 + size / 8 + x * (size / 4), 0.004, -size / 2 + size / 8 + z * (size / 4));
    }
  } else {
    place(group, box(size, 0.012, 0.012, line), 0, 0.004, 0);
    place(group, box(0.012, 0.012, size, line), 0, 0.004, 0);
  }
  return group;
}

export function buildStairKit(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'stair');
  const timber = makeMat(0xb0824f, { roughness: 0.82 });
  const riser = makeMat(0x8d6238, { roughness: 0.85 });
  const rail = metal(0x2b2e33, 0.4);
  const steps = num(params.steps, 4);
  const width = num(params.width, 1.2);
  const rise = 0.19;
  const run = 0.3;
  for (let i = 0; i < steps; i++) {
    const h = rise * (i + 1);
    place(group, box(width, h - 0.04, run, riser), 0, (h - 0.04) / 2, -run * i);
    place(group, box(width, 0.05, run + 0.04, timber), 0, h - 0.02, -run * i + 0.01);
  }
  if (variant === 'deck') {
    place(group, box(width + 0.3, 0.06, run * 1.1, timber), 0, rise * steps + 0.03, -run * steps + run * 0.1);
    place(group, box(0.07, 0.9, 0.07, rail), width / 2, rise * steps + 0.5, 0.02);
    place(group, box(0.07, 0.9, 0.07, rail), width / 2, rise * steps + 0.5, -run * steps + 0.02);
    place(group, box(0.06, 0.06, run * steps, rail), width / 2, rise * steps + 0.93, -run * (steps - 1) / 2, 0.32, 0, 0);
  } else {
    const runLength = run * (steps - 1);
    const climb = rise * steps;
    const railLength = Math.hypot(runLength, climb) + 0.34;
    const midY = rise * (steps + 1) / 2 + 0.9;
    for (const sx of [-1, 1]) {
      place(group, box(0.05, 0.05, railLength, rail), sx * (width / 2 + 0.02), midY, -runLength / 2, Math.atan2(rise, run), 0, 0);
      for (let i = 0; i < steps; i += 1) {
        const h = rise * (i + 1);
        place(group, cyl(0.016, 0.016, 0.9, rail, 6), sx * (width / 2 + 0.02), h + 0.45, -run * i);
      }
      place(group, box(0.05, 0.05, 0.3, rail), sx * (width / 2 + 0.02), rise * steps + 0.92, -runLength - 0.1);
    }
  }
  return group;
}

export function buildParapetRoof(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'parapet');
  const width = num(params.width, 4);
  const depth = num(params.depth, 4);
  const wall = makeMat(num(params.wallColour, CONCRETE), { roughness: 0.88 });
  const slab = makeMat(0x8f8a80, { roughness: 0.9 });
  const cap = makeMat(0x9d988d, { roughness: 0.85 });
  if (variant === 'slab') {
    place(group, box(width, 0.22, depth, slab), 0, -0.11, 0);
    place(group, box(width, 0.32, 0.2, wall), 0, 0.16, depth / 2 - 0.1);
    place(group, box(0.2, 0.32, depth, wall), -width / 2 + 0.1, 0.16, 0);
    place(group, box(width, 0.32, 0.2, wall), 0, 0.16, -depth / 2 + 0.1);
    place(group, box(0.2, 0.32, depth, wall), width / 2 - 0.1, 0.16, 0);
    place(group, box(width + 0.1, 0.05, 0.24, cap), 0, 0.34, depth / 2 - 0.1);
  } else {
    place(group, box(width, 0.2, depth, slab), 0, -0.1, 0);
    place(group, box(width, 0.55, 0.24, wall), 0, 0.28, depth / 2 - 0.12);
    place(group, box(width, 0.55, 0.24, wall), 0, 0.28, -depth / 2 + 0.12);
    place(group, box(0.24, 0.55, depth, wall), -width / 2 + 0.12, 0.28, 0);
    place(group, box(0.24, 0.55, depth, wall), width / 2 - 0.12, 0.28, 0);
    place(group, box(width + 0.12, 0.06, 0.3, cap), 0, 0.58, depth / 2 - 0.12);
    place(group, box(width + 0.12, 0.06, 0.3, cap), 0, 0.58, -depth / 2 + 0.12);
    place(group, box(0.3, 0.06, depth, cap), -width / 2 + 0.12, 0.58, 0);
    place(group, box(0.3, 0.06, depth, cap), width / 2 - 0.12, 0.58, 0);
    place(group, box(1.2, 0.7, 1.0, makeMat(0x9a958b, { roughness: 0.85 })), width * 0.15, 0.35, -depth * 0.05);
    place(group, cyl(0.22, 0.22, 0.1, metal(0x8f949c, 0.45), 14), width * 0.15, 0.75, -depth * 0.05);
  }
  return group;
}

export function buildGlassRail(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const frame = metal(0x2b2e33, 0.38);
  const glass = glassMat();
  const width = num(params.width, 2.2);
  const height = num(params.height, 1.05);
  for (let i = 0; i < Math.max(1, Math.round(width / 1.1)); i++) {
    const w = width / Math.max(1, Math.round(width / 1.1));
    place(group, box(w - 0.06, height - 0.16, 0.02, glass), -width / 2 + w * (i + 0.5), height / 2, 0);
  }
  for (let i = 0; i <= Math.max(1, Math.round(width / 1.1)); i++) {
    place(group, box(0.05, height, 0.06, frame), -width / 2 + (width / Math.max(1, Math.round(width / 1.1))) * i, height / 2, 0);
  }
  place(group, box(width, 0.05, 0.07, frame), 0, height - 0.02, 0);
  place(group, box(width, 0.05, 0.07, frame), 0, 0.05, 0);
  return group;
}

export function buildPlinth(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const stone = makeMat(0xd2cdc2, { roughness: 0.85 });
  const shade = makeMat(0xb8b3a8, { roughness: 0.88 });
  const width = num(params.width, 2.4);
  const height = num(params.height, 0.45);
  place(group, box(width, height, num(params.depth, 0.5), stone), 0, height / 2, 0);
  place(group, box(width + 0.02, 0.05, num(params.depth, 0.5) + 0.02, shade), 0, height, 0);
  return group;
}

export function buildDoorFrame(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const frame = makeMat(0xe8e4da, { roughness: 0.75 });
  const width = num(params.width, 1.0);
  const height = num(params.height, 2.2);
  for (const sx of [-1, 1]) place(group, box(0.1, height, 0.16, frame), sx * (width / 2 + 0.05), height / 2, 0);
  place(group, box(width + 0.2, 0.1, 0.16, frame), 0, height + 0.05, 0);
  return group;
}

export function buildFloorGrate(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const frame = makeMat(0x6f7378, { roughness: 0.5, metalness: 0.5 });
  const dark = makeMat(0x24272b, { roughness: 0.8 });
  const size = num(params.size, 0.6);
  place(group, box(size, 0.04, size, frame), 0, 0.02, 0);
  for (let i = 0; i < 7; i++) {
    place(group, box(size - 0.1, 0.02, 0.03, dark), 0, 0.05, -size / 2 + 0.08 + i * ((size - 0.16) / 6));
  }
  return group;
}

/* Re-exported for the city mounts. */
export { FACADE_STYLES };
export type { FacadeStyle };
