import * as THREE from 'three';

/**
 * Built-in character for the six Meridian suite types (SUITE_TYPES in
 * shared/resort-architecture.mjs). The player's furniture, floor and wall
 * finish stay theirs; each type adds its own architecture: a feature wall on
 * the north wall, a ceiling treatment, curtains at the two window walls, a
 * pendant and a rug, so a Loft Studio and a Sky Penthouse read as different
 * rooms from the door and from above.
 *
 * Every set is built once and toggled, so the ceiling pieces are registered
 * with the interior occlusion from the start.
 */

type Kit = {
  panel: number;
  detail: number;
  feature: 'slats' | 'frame' | 'reveals' | 'rail' | 'limewash';
  ceiling: 'beams' | 'slats' | 'coffer' | 'cove' | 'ducts';
  beam: number;
  rug: number;
  rugShape: 'rect' | 'round';
  curtain: number;
  pendant: 'drum' | 'globe' | 'woven' | 'industrial' | 'chandelier' | 'brass';
  plants: number;
};

export const SUITE_STYLE_KITS: Record<string, Kit> = {
  'garden-deluxe': { panel: 0xd9c4a0, detail: 0x9a7650, feature: 'slats', ceiling: 'beams', beam: 0xb08a5c, rug: 0xd8ccb4, rugShape: 'rect', curtain: 0xefe6d6, pendant: 'drum', plants: 2 },
  'atrium-grand': { panel: 0x8fa287, detail: 0x5a3e2b, feature: 'slats', ceiling: 'slats', beam: 0x5a3e2b, rug: 0x6f8570, rugShape: 'rect', curtain: 0xc9d3bf, pendant: 'brass', plants: 1 },
  'corner-signature': { panel: 0xefe4c8, detail: 0xb08d4a, feature: 'frame', ceiling: 'coffer', beam: 0xb08d4a, rug: 0xe9dcc0, rugShape: 'round', curtain: 0xf6f0e2, pendant: 'globe', plants: 1 },
  'terrace-suite': { panel: 0xc98a62, detail: 0x8f5a3a, feature: 'limewash', ceiling: 'beams', beam: 0x9a6b44, rug: 0xc2a074, rugShape: 'rect', curtain: 0xe7c9ad, pendant: 'woven', plants: 3 },
  'loft-studio': { panel: 0x2e3136, detail: 0xb08d4a, feature: 'rail', ceiling: 'ducts', beam: 0x1d1f23, rug: 0x3a3e44, rugShape: 'rect', curtain: 0x3b3e44, pendant: 'industrial', plants: 1 },
  'sky-penthouse': { panel: 0xbfb4a3, detail: 0x6e5235, feature: 'reveals', ceiling: 'cove', beam: 0x6e5235, rug: 0xd8d0c4, rugShape: 'round', curtain: 0xd8d0c4, pendant: 'chandelier', plants: 2 },
};

function std(color: number, options: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...options });
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
function bx(parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(unitBox, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function instancedBoxes(parent: THREE.Object3D, mat: THREE.Material, size: [number, number, number], positions: [number, number, number][]) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(...size), mat, positions.length);
  const m4 = new THREE.Matrix4();
  positions.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1], p[2]);
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
  return mesh;
}

function plant(parent: THREE.Object3D, x: number, z: number, scale: number, pot: THREE.Material, leaf: THREE.Material) {
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * scale, 0.2 * scale, 0.5 * scale, 12), pot);
  p.position.set(x, 0.25 * scale, z);
  parent.add(p);
  const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55 * scale, 1), leaf);
  f.position.set(x, 0.95 * scale, z);
  f.scale.y = 1.25;
  parent.add(f);
}

export function buildSuiteStyleSets(wallHeight: number) {
  const ground = new THREE.Group();
  ground.name = 'suite-style';
  const upper = new THREE.Group();
  upper.name = 'suite-style-upper';
  const sets = new Map<string, { ground: THREE.Group; upper: THREE.Group }>();
  const leaf = std(0x5f7a52, { roughness: 0.85, flatShading: true });
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffc97a, emissiveIntensity: 1.4 });
  const cove = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb764, emissiveIntensity: 1.1 });
  const ceilY = wallHeight - 0.05;

  for (const [id, kit] of Object.entries(SUITE_STYLE_KITS)) {
    const g = new THREE.Group();
    const u = new THREE.Group();
    g.name = `suite-style-${id}`;
    u.name = `suite-style-upper-${id}`;
    g.visible = false;
    u.visible = false;
    const panelMat = std(kit.panel, { roughness: kit.feature === 'reveals' ? 0.5 : 0.8 });
    const detailMat = std(kit.detail, { roughness: 0.4, metalness: kit.feature === 'frame' || kit.feature === 'rail' || kit.feature === 'reveals' ? 0.7 : 0.05 });
    const beamMat = std(kit.beam, { roughness: 0.6 });
    // North feature wall, x -6.6..2.8 (the bathroom takes the north-east corner).
    const fw = 9.2;
    const fx = -1.95;
    const fz = -6.975;
    const fh = kit.feature === 'limewash' ? wallHeight - 0.05 : 2.7;
    bx(g, panelMat, fw, fh, 0.02, fx, fh / 2, fz);
    if (kit.feature === 'slats') {
      const slats: [number, number, number][] = [];
      for (let x = fx - fw / 2 + 0.1; x <= fx + fw / 2 - 0.1; x += 0.18) slats.push([x, 1.35, fz + 0.03]);
      instancedBoxes(g, detailMat, [0.06, 2.7, 0.04], slats);
    } else if (kit.feature === 'frame') {
      const mirror = std(0xd8e0e2, { roughness: 0.06, metalness: 0.9 });
      bx(g, mirror, 2.2, 1.6, 0.02, fx, 1.6, fz + 0.02);
      for (const [w, h, x, y] of [[2.4, 0.08, fx, 2.44], [2.4, 0.08, fx, 0.76], [0.08, 1.76, fx - 1.16, 1.6], [0.08, 1.76, fx + 1.16, 1.6]] as const) bx(g, detailMat, w, h, 0.04, x, y, fz + 0.03);
      bx(g, detailMat, fw, 0.04, 0.03, fx, 2.7, fz + 0.02);
    } else if (kit.feature === 'reveals') {
      for (const y of [0.9, 1.8]) bx(g, detailMat, fw, 0.02, 0.03, fx, y, fz + 0.02);
      for (let k = 1; k < 4; k += 1) bx(g, detailMat, 0.02, 2.7, 0.03, fx - fw / 2 + (fw / 4) * k, 1.35, fz + 0.02);
      bx(g, cove, fw, 0.04, 0.04, fx, 2.72, fz + 0.04);
    } else if (kit.feature === 'rail') {
      bx(g, detailMat, fw, 0.05, 0.05, fx, 2.1, fz + 0.03);
      bx(g, detailMat, fw, 0.05, 0.05, fx, 0.9, fz + 0.03);
    } else {
      bx(g, detailMat, fw, 0.12, 0.03, fx, 0.06, fz + 0.02);
    }
    // Curtains at the window edges (west window z -4..3, south window x -4..3).
    const curtainMat = std(kit.curtain, { roughness: 0.95 });
    for (const z of [-4.35, 3.32]) bx(g, curtainMat, 0.08, 2.55, 0.5, -6.88, 1.6, z);
    for (const x of [-4.35, 3.35]) bx(g, curtainMat, 0.5, 2.55, 0.08, x, 1.6, 6.88);
    bx(g, detailMat, 0.05, 0.05, 8.0, -6.84, 2.9, -0.5);
    bx(g, detailMat, 8.0, 0.05, 0.05, -0.5, 2.9, 6.84);
    // Rug in the living area.
    const rugMat = std(kit.rug, { roughness: 0.98 });
    const rug = kit.rugShape === 'round'
      ? new THREE.Mesh(new THREE.CircleGeometry(1.7, 40), rugMat)
      : new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.7), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-3.8, 0.006, 1.0);
    rug.receiveShadow = true;
    g.add(rug);
    const border = new THREE.Mesh(kit.rugShape === 'round' ? new THREE.RingGeometry(1.55, 1.62, 40) : new THREE.PlaneGeometry(3.5, 2.4), std(kit.detail, { roughness: 0.9 }));
    border.rotation.x = -Math.PI / 2;
    border.position.set(-3.8, kit.rugShape === 'round' ? 0.008 : 0.005, 1.0);
    if (kit.rugShape === 'rect') border.visible = false;
    g.add(border);
    // Plants by the windows.
    const potMat = std(kit.feature === 'rail' ? 0x2a2c30 : 0xc8b89a, { roughness: 0.8 });
    const plantSpots = [[-6.3, 6.3], [2.6, 6.3], [-6.3, -3.6]] as const;
    for (let k = 0; k < kit.plants; k += 1) plant(g, plantSpots[k][0], plantSpots[k][1], k === 0 ? 1.2 : 0.9, potMat, leaf);

    // Ceiling treatment.
    if (kit.ceiling === 'beams' || kit.ceiling === 'ducts') {
      for (let k = 0; k < 5; k += 1) bx(u, beamMat, 13.6, kit.ceiling === 'ducts' ? 0.26 : 0.18, kit.ceiling === 'ducts' ? 0.3 : 0.22, 0, ceilY - 0.12, -5.6 + k * 2.8);
      if (kit.ceiling === 'ducts') {
        const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 13.4, 14), std(0x8d9196, { roughness: 0.35, metalness: 0.7 }));
        duct.rotation.z = Math.PI / 2;
        duct.position.set(0, ceilY - 0.42, 2.0);
        u.add(duct);
      }
    } else if (kit.ceiling === 'slats') {
      const slats: [number, number, number][] = [];
      for (let x = -6.6; x <= 1.5; x += 0.3) slats.push([x, ceilY - 0.06, 1.0]);
      instancedBoxes(u, beamMat, [0.08, 0.1, 5.6], slats);
    } else if (kit.ceiling === 'coffer') {
      for (let k = -2; k <= 2; k += 1) {
        bx(u, beamMat, 13.4, 0.05, 0.08, 0, ceilY - 0.05, k * 2.6);
        bx(u, beamMat, 0.08, 0.05, 13.4, k * 2.6, ceilY - 0.05, 0);
      }
    } else if (kit.ceiling === 'cove') {
      for (const [w, d, x, z] of [[11, 0.08, 0, -5.6], [11, 0.08, 0, 5.6], [0.08, 11.2, -5.5, 0], [0.08, 11.2, 5.5, 0]] as const) bx(u, cove, w, 0.05, d, x, ceilY - 0.1, z);
      bx(u, beamMat, 11.2, 0.12, 0.3, 0, ceilY - 0.06, -5.75);
    }
    // Pendant over the living rug.
    const py = ceilY - 1.0;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 4), detailMat);
    rod.position.set(-3.8, ceilY - 0.5, 1.0);
    u.add(rod);
    if (kit.pendant === 'chandelier') {
      for (const r of [0.7, 0.45]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 28), detailMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(-3.8, py + (r < 0.6 ? -0.12 : 0), 1.0);
        u.add(ring);
      }
      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.025, 6, 28), bulb);
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.set(-3.8, py - 0.05, 1.0);
      u.add(glowRing);
    } else if (kit.pendant === 'globe') {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), bulb);
      globe.position.set(-3.8, py, 1.0);
      u.add(globe);
    } else {
      const shadeMat = kit.pendant === 'industrial' ? std(0x1d1f23, { roughness: 0.5, metalness: 0.5 })
        : kit.pendant === 'brass' ? detailMat
        : std(kit.pendant === 'woven' ? 0x9a6b44 : kit.curtain, { roughness: 0.95, side: THREE.DoubleSide });
      const shade = new THREE.Mesh(
        kit.pendant === 'drum' ? new THREE.CylinderGeometry(0.42, 0.42, 0.34, 20, 1, true) : new THREE.CylinderGeometry(0.12, 0.38, 0.36, 16, 1, true),
        shadeMat
      );
      shade.position.set(-3.8, py, 1.0);
      u.add(shade);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), bulb);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(-3.8, py - 0.15, 1.0);
      u.add(disc);
    }
    ground.add(g);
    upper.add(u);
    sets.set(id, { ground: g, upper: u });
  }

  // The occlusion fades the ceiling set by writing material opacity, so it
  // must not share materials with the floor-level set.
  const copies = new Map<THREE.Material, THREE.Material>();
  upper.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const source = mesh.material as THREE.Material;
    let copy = copies.get(source);
    if (!copy) {
      copy = source.clone();
      copies.set(source, copy);
    }
    mesh.material = copy;
  });

  let active: string | null = null;
  function apply(styleId: string | null) {
    if (styleId === active) return;
    if (active) {
      const prev = sets.get(active);
      if (prev) {
        prev.ground.visible = false;
        prev.upper.visible = false;
      }
    }
    active = styleId && sets.has(styleId) ? styleId : null;
    if (active) {
      const next = sets.get(active)!;
      next.ground.visible = true;
      next.upper.visible = true;
    }
  }
  return { ground, upper, apply };
}
