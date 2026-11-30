import * as THREE from 'three';
import {
  box,
  cyl,
  makeMat,
  place,
  roundedRectShape,
  torus,
  type KitOptions,
} from './helpers';

/**
 * The "Essentials" bedroom set: a matching run of bedroom pieces built from the
 * same primitives and material rules as the rest of the catalog. Each builder is
 * parametric (the selected catalog colour drives the main surface) and keeps the
 * reference proportions and details: rounded upholstered frames, plinth-based
 * case goods, plump bedding and pillows, and thin black metal where the
 * reference uses it.
 */

type Params = Record<string, any>;
const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const SHEET = 0xf7f5f0;
const SHEET_SHADE = 0xeeebe3;
const PILLOW_WHITE = 0xfbfaf6;
const BLACK_METAL = 0x232529;
const WARDROBE_HANDLE = 0xb9bec7;

/** Slab rounded in plan (XZ) with softly bevelled top and bottom edges. */
function planSlab(
  width: number,
  depth: number,
  height: number,
  radius: number,
  material: THREE.Material,
  bevel = 0.01,
  curveSegments = 6
) {
  const shape = roundedRectShape(width, depth, radius);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, height - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: Math.min(bevel, Math.max(0.003, radius * 0.8)),
    bevelSegments: 2,
    curveSegments,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.center();
  return new THREE.Mesh(geometry, material);
}

/** Panel rounded in front view (XY), extruded through its thickness. */
function panel(
  width: number,
  height: number,
  depth: number,
  radius: number,
  material: THREE.Material,
  bevel = 0.006,
  curveSegments = 8
) {
  const shape = roundedRectShape(width, height, radius);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  geometry.center();
  return new THREE.Mesh(geometry, material);
}

/** Darker/lighter sibling of the selected colour, used for seams and shadow lines. */
function shade(color: string, lightness: number, saturation = 0) {
  return makeMat(new THREE.Color(color).offsetHSL(0, saturation, lightness), { roughness: 0.72 });
}

export function buildUpholsteredPlatformBed(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 1.7);
  const depth = num(params.depth, 2.12);
  const upholstery = makeMat(opts.color, { roughness: 0.86 });
  const upholsteryShade = shade(opts.color, -0.05);
  const sheet = makeMat(SHEET, { roughness: 0.95 });
  const sheetShade = makeMat(SHEET_SHADE, { roughness: 0.95 });
  const pillowMaterial = makeMat(PILLOW_WHITE, { roughness: 0.9 });
  const foot = makeMat(0x1d1e22, { roughness: 0.5, metalness: 0.25 });

  // Low tapered feet, just visible under the upholstered platform.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      place(group, cyl(0.026, 0.038, 0.07, foot, 10), sx * (width / 2 - 0.13), 0.035, sz * (depth / 2 - 0.13));
    }
  }

  // Upholstered platform base with a piped lower edge and a wide upholstered rim.
  place(group, planSlab(width, depth, 0.22, 0.055, upholstery, 0.016), 0, 0.18, 0);
  place(group, box(width - 0.02, 0.012, depth - 0.02, upholsteryShade), 0, 0.095, 0);

  // Tall padded headboard.
  place(group, panel(width - 0.05, 1.06, 0.13, 0.1, upholstery, 0.02), 0, 0.68, -depth / 2 + 0.03);

  // Mattress, then a lightly filled duvet covering the lower two thirds.
  place(group, planSlab(width - 0.18, depth - 0.24, 0.22, 0.05, sheet, 0.03, 8), 0, 0.39, 0.03);
  place(group, planSlab(width - 0.06, depth * 0.66, 0.1, 0.06, sheet, 0.035, 8), 0, 0.545, depth * 0.14);
  place(
    group,
    planSlab(width - 0.055, 0.24, 0.1, 0.05, sheetShade, 0.03, 8),
    0,
    0.55,
    -depth * 0.17
  );

  // Two plump white pillows leaning on the headboard.
  for (const px of [-width * 0.23, width * 0.23]) {
    const pillow = planSlab(0.66, 0.4, 0.18, 0.1, pillowMaterial, 0.06, 8);
    pillow.rotation.x = 0.32;
    place(group, pillow, px, 0.6, -depth / 2 + 0.29);
  }

  return group;
}

export function buildOakPlatformBed(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 1.64);
  const depth = num(params.depth, 2.04);
  const oak = makeMat(opts.color, { roughness: 0.52 });
  const oakShade = shade(opts.color, -0.08, 0.02);
  const sheet = makeMat(0xf6f4ef, { roughness: 0.95 });
  const duvet = makeMat(0xa7a9ac, { roughness: 0.92 });
  const duvetFold = makeMat(0xb9bbbe, { roughness: 0.92 });
  const pillowMaterial = makeMat(PILLOW_WHITE, { roughness: 0.9 });

  // Square oak legs.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      place(group, box(0.075, 0.2, 0.075, oak), sx * (width / 2 - 0.08), 0.1, sz * (depth / 2 - 0.08));
    }
  }

  // Side rails and a low foot rail.
  for (const sx of [-1, 1]) {
    place(group, box(0.07, 0.17, depth - 0.24, oak), sx * (width / 2 - 0.035), 0.3, 0);
  }
  place(group, box(width - 0.02, 0.17, 0.07, oak), 0, 0.3, depth / 2 - 0.035);
  place(group, box(width - 0.02, 0.17, 0.07, oak), 0, 0.3, -depth / 2 + 0.035);

  // Oak headboard with a shallow top rail.
  place(group, panel(width - 0.04, 0.92, 0.07, 0.055, oak, 0.012), 0, 0.6, -depth / 2 + 0.02);
  place(group, box(width + 0.02, 0.05, 0.12, oakShade), 0, 1.065, -depth / 2 + 0.02);

  // Mattress, then the grey duvet with its lighter turn-down fold.
  place(group, planSlab(width - 0.14, depth - 0.2, 0.2, 0.05, sheet, 0.03, 8), 0, 0.41, 0.02);
  const duvetWidth = width - 0.04;
  const duvetDepth = depth * 0.67;
  const duvetZ = depth * 0.13;
  place(group, planSlab(duvetWidth, duvetDepth, 0.12, 0.055, duvet, 0.035, 8), 0, 0.555, duvetZ);
  place(group, planSlab(width - 0.035, 0.24, 0.12, 0.045, duvetFold, 0.03, 8), 0, 0.56, -depth * 0.185);
  // Draped sides and foot so the duvet wraps the mattress.
  for (const sx of [-1, 1]) {
    place(group, box(0.04, 0.22, duvetDepth, duvet), sx * (duvetWidth / 2 - 0.005), 0.45, duvetZ);
  }
  place(group, box(duvetWidth, 0.22, 0.04, duvet), 0, 0.45, duvetZ + duvetDepth / 2 - 0.005);

  // Two white pillows.
  for (const px of [-width * 0.23, width * 0.23]) {
    const pillow = planSlab(0.62, 0.38, 0.17, 0.1, pillowMaterial, 0.055, 8);
    pillow.rotation.x = 0.3;
    place(group, pillow, px, 0.6, -depth / 2 + 0.28);
  }

  return group;
}

export function buildThreeDrawerDresser(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 0.96);
  const depth = num(params.depth, 0.47);
  const oak = makeMat(opts.color, { roughness: 0.52 });
  const oakFront = makeMat(new THREE.Color(opts.color).offsetHSL(0, -0.02, 0.04), { roughness: 0.5 });
  const seam = makeMat(new THREE.Color(opts.color).offsetHSL(0, -0.05, -0.2), { roughness: 0.7 });

  // Slim recessed plinth.
  place(group, box(width - 0.1, 0.08, depth - 0.07, seam), 0, 0.04, 0);

  // Carcass and overhanging top.
  place(group, panel(width, 0.82, depth, 0.014, oak, 0.01), 0, 0.49, 0);
  place(group, panel(width + 0.035, 0.032, depth + 0.03, 0.012, oak, 0.006), 0, 0.925, 0);

  // Three wide handleless drawers with fine shadow gaps.
  for (let index = 0; index < 3; index += 1) {
    const y = 0.785 - index * 0.25;
    place(group, panel(width - 0.05, 0.232, 0.024, 0.006, oakFront, 0.005), 0, y, depth / 2 + 0.004);
    place(group, box(width - 0.09, 0.005, 0.006, seam), 0, y - 0.119, depth / 2 + 0.014);
  }

  return group;
}

export function buildTwoDoorWardrobe(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 0.94);
  const depth = num(params.depth, 0.58);
  const height = num(params.height, 2.02);
  const lacquer = makeMat(opts.color, { roughness: 0.42 });
  const lacquerShade = shade(opts.color, -0.07);
  const handle = makeMat(WARDROBE_HANDLE, { roughness: 0.24, metalness: 0.85 });

  // Plinth and capped top.
  place(group, box(width - 0.08, 0.08, depth - 0.06, lacquerShade), 0, 0.04, 0);
  place(group, panel(width, height - 0.2, depth, 0.012, lacquer, 0.008), 0, height / 2 + 0.01, 0);
  place(group, panel(width + 0.035, 0.04, depth + 0.04, 0.012, lacquer, 0.006), 0, height + 0.005, 0);

  // Two full-height doors with a central shadow gap.
  for (const sx of [-1, 1]) {
    place(
      group,
      panel(width / 2 - 0.012, height - 0.22, 0.026, 0.008, lacquer, 0.006),
      sx * (width / 4 + 0.002),
      height / 2 + 0.02,
      depth / 2 + 0.006
    );
    place(group, box(0.007, height - 0.24, 0.012, lacquerShade), 0, height / 2 + 0.02, depth / 2 + 0.011);
  }

  // Slim vertical handles just either side of the centre seam.
  for (const sx of [-1, 1]) {
    place(group, cyl(0.008, 0.008, 0.44, handle, 10), sx * 0.062, height * 0.51, depth / 2 + 0.032);
    for (const sy of [-1, 1]) {
      place(group, cyl(0.006, 0.006, 0.02, handle, 8), sx * 0.062, height * 0.51 + sy * 0.2, depth / 2 + 0.019, Math.PI / 2);
    }
  }

  return group;
}

export function buildOpenNightstand(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 0.56);
  const depth = num(params.depth, 0.42);
  const height = num(params.height, 0.55);
  const finish = makeMat(opts.color, { roughness: 0.5 });
  const finishShade = shade(opts.color, -0.09);
  const interior = shade(opts.color, -0.16);
  const handleColor = num(params.handle, 1) ? makeMat(0x5b5f66, { roughness: 0.3, metalness: 0.7 }) : null;

  // Slim feet, side panels, back panel, bottom, shelf and top.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      place(group, cyl(0.016, 0.02, 0.07, finishShade, 8), sx * (width / 2 - 0.05), 0.035, sz * (depth / 2 - 0.05));
    }
    place(group, box(0.028, height - 0.07, depth, finish), sx * (width / 2 - 0.014), height / 2 + 0.035, 0);
  }
  place(group, box(width, height - 0.07, 0.024, finish), 0, height / 2 + 0.035, -depth / 2 + 0.012);
  place(group, box(width, 0.06, depth, finish), 0, 0.075, 0);
  place(group, box(width - 0.056, 0.02, depth - 0.024, finish), 0, height * 0.55, 0.008);
  place(group, panel(width + 0.008, 0.022, depth + 0.008, 0.006, finish, 0.004), 0, height + 0.039, 0);

  // Darker interior so the open cubby reads as depth.
  place(group, box(width - 0.06, height * 0.4, 0.012, interior), 0, height * 0.32, -depth / 2 + 0.026);
  place(group, box(width - 0.06, 0.008, depth - 0.06, interior), 0, 0.11, 0);

  // Drawer above the open shelf.
  place(group, panel(width - 0.02, 0.165, 0.028, 0.006, finish, 0.005), 0, height - 0.115, depth / 2 + 0.004);
  if (handleColor) {
    place(group, box(0.15, 0.014, 0.016, handleColor), 0, height - 0.115, depth / 2 + 0.028);
  } else {
    place(group, box(0.18, 0.01, 0.008, finishShade), 0, height - 0.062, depth / 2 + 0.016);
  }

  return group;
}

/** Thin black frame with an inset mirror plate, shared by both mirrors. */
function mirrorFrame(width: number, height: number, radius: number, thickness: number, depth: number) {
  const outer = roundedRectShape(width, height, radius);
  const inner = roundedRectShape(width - thickness * 2, height - thickness * 2, Math.max(0.01, radius - thickness));
  outer.holes.push(new THREE.Path(inner.getPoints(28)));
  const geometry = new THREE.ExtrudeGeometry(outer, {
    depth: depth - 0.008,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geometry.center();
  return new THREE.Mesh(geometry, makeMat(0x2a2c30, { roughness: 0.38, metalness: 0.4 }));
}

function mirrorPlate(width: number, height: number, radius: number) {
  const glass = makeMat(0xd6e0e6, { roughness: 0.05, metalness: 0.7 });
  const plate = panel(width, height, 0.006, radius, glass, 0.002, 14);
  return plate;
}

export function buildArchedFloorMirror(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 0.58);
  const height = num(params.height, 1.72);
  const depth = num(params.depth, 0.04);
  const metal = makeMat(0x24262a, { roughness: 0.4, metalness: 0.35 });
  const radius = Math.min(0.12, width * 0.22);

  const stand = new THREE.Group();
  stand.position.y = height / 2 + 0.02;
  group.add(stand);

  // Leaning frame with a slim black border.
  const frame = mirrorFrame(width, height, radius, 0.042, depth);
  frame.rotation.x = -0.05;
  stand.add(frame);

  const glass = mirrorPlate(width - 0.098, height - 0.098, Math.max(0.02, radius - 0.045));
  glass.rotation.x = -0.05;
  place(stand, glass, 0, 0, 0.018);

  // Soft diagonal sheen so the glass reads as a mirror in the preview.
  const sheen = box(0.05, height * 0.86, 0.004, makeMat(0xeef4f7, { roughness: 0.25 }));
  sheen.rotation.z = 0.52;
  sheen.rotation.x = -0.05;
  place(stand, sheen, 0.07, 0, 0.024);

  // A-frame easel: two rear legs, a low crossbar and floor feet.
  for (const sx of [-1, 1]) {
    const leg = box(0.028, height * 0.72, 0.028, metal);
    leg.rotation.x = -0.2;
    place(group, leg, sx * (width / 2 - 0.06), height * 0.37, -0.15);
    place(group, box(0.05, 0.022, 0.2, metal), sx * (width / 2 - 0.06), 0.014, -0.2);
  }
  place(group, box(width * 0.6, 0.024, 0.024, metal), 0, height * 0.42, -0.22);

  return group;
}

export function buildRectangularWallMirror(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 0.88);
  const height = num(params.height, 1.18);
  const depth = num(params.depth, 0.055);
  const radius = 0.012;

  const frame = mirrorFrame(width, height, radius, 0.062, depth);
  group.add(frame);
  place(group, mirrorPlate(width - 0.138, height - 0.138, radius), 0, 0, 0.022);
  const sheen = box(0.05, height * 0.8, 0.004, makeMat(0xe9f1f5, { roughness: 0.3 }));
  sheen.rotation.z = 0.5;
  place(group, sheen, 0.08, 0.02, 0.028);

  // Hanging cleat on the back.
  place(group, box(width * 0.6, 0.04, 0.03, makeMat(0x6b5a44, { roughness: 0.8 })), 0, height * 0.3, -depth / 2 - 0.012);

  return group;
}

export function buildPanelLegDesk(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 1.44);
  const depth = num(params.depth, 0.64);
  const height = num(params.height ?? params.topHeight, 0.75);
  const white = makeMat(opts.color, { roughness: 0.45 });

  // Crisp white top, slightly proud of the leg panels.
  place(group, panel(width, 0.046, depth, 0.016, white, 0.008, 10), 0, height - 0.023, 0);

  // Two slab ends, slightly inset from the top edges.
  for (const sx of [-1, 1]) {
    place(group, panel(0.045, height - 0.05, depth - 0.05, 0.008, white, 0.006, 8), sx * (width / 2 - 0.0475), (height - 0.05) / 2, 0);
  }

  return group;
}

export function buildShellDiningChair(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 0.48);
  const depth = num(params.depth, 0.5);
  const shell = makeMat(opts.color, { roughness: 0.8 });
  const shellShade = shade(opts.color, -0.06);
  const legMaterial = makeMat(0x1b1c1f, { roughness: 0.42, metalness: 0.45 });

  // Seat shell with a single softly rounded cushion.
  place(group, planSlab(width - 0.02, depth - 0.02, 0.05, 0.1, shellShade, 0.018, 8), 0, 0.43, 0);
  place(group, planSlab(width, depth, 0.085, 0.095, shell, 0.03, 10), 0, 0.485, 0.008);

  // One gently wrapped backrest, leaning back.
  const back = panel(width - 0.03, 0.44, 0.08, 0.1, shell, 0.026, 12);
  back.rotation.x = -0.12;
  place(group, back, 0, 0.655, -depth / 2 + 0.055);
  const backInset = panel(width - 0.14, 0.35, 0.018, 0.07, shell, 0.01, 10);
  backInset.rotation.x = -0.12;
  place(group, backInset, 0, 0.645, -depth / 2 + 0.099);

  // Four slim, slightly splayed black legs.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = cyl(0.014, 0.021, 0.41, legMaterial, 8);
      leg.rotation.z = -sx * 0.045;
      leg.rotation.x = sz * 0.035;
      place(group, leg, sx * (width / 2 - 0.06), 0.225, sz * (depth / 2 - 0.07));
    }
  }

  return group;
}

export function buildWovenLaundryBasket(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const height = num(params.height, 0.52);
  const topRadius = num(params.radius, 0.25);
  const bottomRadius = topRadius * 0.82;
  const weave = makeMat(opts.color, { roughness: 0.92 });
  const weaveShade = makeMat(new THREE.Color(opts.color).offsetHSL(0, 0.04, -0.07), { roughness: 0.95 });
  const rope = makeMat(0xeee5d4, { roughness: 0.9 });
  const canvas = makeMat(0xf4f1ea, { roughness: 0.95 });

  // Tapered woven body.
  place(group, cyl(topRadius, bottomRadius, height, weave, 32), 0, height / 2 + 0.02, 0);
  place(group, cyl(bottomRadius, bottomRadius, 0.02, weaveShade, 32), 0, 0.02, 0);

  // Fine horizontal weave ridges, nearly flush with the body.
  for (let index = 0; index < 17; index += 1) {
    const y = 0.04 + index * (height / 18);
    const radius = bottomRadius + ((topRadius - bottomRadius) * y) / height;
    place(group, torus(radius + 0.001, 0.004, weaveShade, 32), 0, y, 0, Math.PI / 2);
  }

  // Vertical ribs that follow the taper of the basket wall.
  const tilt = Math.atan((topRadius - bottomRadius) / height);
  const ribLength = Math.hypot(height - 0.02, topRadius - bottomRadius);
  for (let index = 0; index < 30; index += 1) {
    const angle = (index / 30) * Math.PI * 2;
    const midRadius = (topRadius + bottomRadius) / 2;
    const rib = box(0.016, ribLength, 0.012, weaveShade);
    rib.position.set(Math.sin(angle) * midRadius, height / 2 + 0.02, Math.cos(angle) * midRadius);
    rib.rotation.y = angle;
    rib.rotation.order = 'YXZ';
    rib.rotation.x = tilt;
    group.add(rib);
  }

  // Rope rim and the white canvas liner folded over the top.
  place(group, torus(topRadius - 0.002, 0.016, rope, 32), 0, height + 0.02, 0, Math.PI / 2);
  place(group, cyl(topRadius - 0.024, topRadius - 0.04, 0.08, canvas, 32), 0, height - 0.005, 0);
  place(group, torus(topRadius - 0.026, 0.015, canvas, 32), 0, height + 0.006, 0, Math.PI / 2);

  // Small rope handles looped through the rim on both sides.
  for (const sx of [-1, 1]) {
    const handle = torus(0.046, 0.011, rope, 18);
    handle.rotation.y = Math.PI / 2;
    place(group, handle, sx * (topRadius - 0.004), height + 0.018, 0);
  }

  return group;
}

export function buildUpholsteredBench(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 1.24);
  const depth = num(params.depth, 0.54);
  const upholstery = makeMat(opts.color, { roughness: 0.9 });
  const upholsteryShade = shade(opts.color, -0.05);
  const legMaterial = makeMat(0x202125, { roughness: 0.4, metalness: 0.5 });

  // Top cushion over a slimmer upholstered base, with a shadow gap between.
  place(group, planSlab(width, depth, 0.14, 0.055, upholstery, 0.035, 8), 0, 0.45, 0);
  place(group, planSlab(width - 0.03, depth - 0.025, 0.13, 0.045, upholsteryShade, 0.03, 8), 0, 0.315, 0);
  place(group, box(width - 0.06, 0.012, depth - 0.055, makeMat(0x25262a, { roughness: 0.8 })), 0, 0.382, 0);

  // Tapered black metal legs.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = cyl(0.012, 0.02, 0.26, legMaterial, 10);
      leg.rotation.z = -sx * 0.06;
      leg.rotation.x = sz * 0.05;
      place(group, leg, sx * (width / 2 - 0.1), 0.13, sz * (depth / 2 - 0.09));
    }
  }

  return group;
}

export function buildThrowPillow(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const size = num(params.size, 0.52);
  const fabric = makeMat(opts.color, { roughness: 0.94 });
  const piping = makeMat(new THREE.Color(opts.color).offsetHSL(0, -0.02, -0.06), { roughness: 0.95 });

  // Squared plump body with a slightly darker piped core showing at the seam.
  place(group, planSlab(size - 0.015, size - 0.025, 0.155, 0.05, piping, 0.035, 10), 0, 0, 0);
  place(group, planSlab(size, size - 0.01, 0.14, 0.045, fabric, 0.038, 10), 0, 0.012, 0);

  return group;
}

export function buildFoldedBlanketStack(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const width = num(params.width, 0.56);
  const depth = num(params.depth, 0.42);
  const fabric = makeMat(opts.color, { roughness: 0.96 });
  const fabricShade = shade(opts.color, -0.05);
  const lavender = makeMat(0xc9b6e2, { roughness: 0.94 });

  const layers = [
    { y: 0.045, w: width, d: depth, rot: -0.02, mat: fabricShade },
    { y: 0.118, w: width - 0.01, d: depth - 0.01, rot: 0.03, mat: fabric },
    { y: 0.19, w: width - 0.02, d: depth - 0.015, rot: -0.01, mat: fabricShade },
  ];
  for (const layer of layers) {
    const slab = planSlab(layer.w, layer.d, 0.075, 0.016, layer.mat, 0.02, 6);
    slab.rotation.y = layer.rot;
    place(group, slab, 0, layer.y, 0);
    // Rounded folded edge along the front of each layer.
    place(group, cyl(0.037, 0.037, layer.w - 0.02, layer.mat, 12), 0, layer.y + 0.005, layer.d / 2 - 0.045, 0, 0, Math.PI / 2);
  }

  // Lavender band across the folded edge of the top blanket.
  const band = planSlab(width - 0.03, 0.13, 0.08, 0.012, lavender, 0.018, 6);
  band.rotation.y = -0.01;
  place(group, band, 0, 0.192, depth / 2 - 0.09);
  place(group, box(width - 0.06, 0.055, 0.012, lavender), 0, 0.19, depth / 2 - 0.026);

  return group;
}
