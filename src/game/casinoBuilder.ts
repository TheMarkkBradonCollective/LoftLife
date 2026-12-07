import * as THREE from 'three';
import type { AmenityAnchor, AmenityInterior, AmenitySeat } from './amenityInterior';

/**
 * The Niagara Loft Casino gaming floor.
 *
 * A 44 m × 30 m windowless gaming hall in the style of a Niagara Falls casino
 * resort: slot banks along the west side, a table-games pit in the centre, the
 * cashier cage and players club on the approach, a glass-walled high-limit room,
 * a poker room, and the Cascade Lounge (bar, seating, stage) along the east
 * wall. The lobby doors open onto the south wall.
 *
 * The module only supplies geometry, seats, contextual anchors and walkability.
 * The renderer owns the camera, lighting, the avatar, the exit threshold and the
 * door domain, exactly like the other hotel amenities.
 */

const HALF_X = 22;
const HALF_Z = 15;
const WALL_H = 5.2;
const WALL_T = 0.26;
const ENTRY_HALF = 1.5;

const WALNUT = 0x3d2419;
const BRASS = 0xc9a24a;
const CREAM = 0xefe6d8;
const CHARCOAL = 0x1c1a1f;
const FELT = 0x1f6b4a;
const FELT_BLUE = 0x23486e;
const BURGUNDY = 0x5a1a2a;

function box(w: number, h: number, d: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

function add<T extends THREE.Object3D>(
  parent: THREE.Object3D,
  object: T,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): T {
  object.position.set(x, y, z);
  object.rotation.set(rx, ry, rz);
  parent.add(object);
  return object;
}

function cast<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function canvasSign(
  label: string,
  sub: string,
  fg: string,
  bg: string,
  accent: string,
  anisotropy: number,
  width = 512
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, width - 10, 118);
  ctx.fillStyle = fg;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, width / 2, 58);
  ctx.fillStyle = accent;
  ctx.font = '600 21px sans-serif';
  ctx.fillText(sub, width / 2, 98);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function carpetTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3a0f1c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(201,162,74,0.42)';
  ctx.lineWidth = 3;
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = 'rgba(226,188,108,0.55)';
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(112,18,40,0.9)';
      ctx.beginPath();
      ctx.arc(x + 32, y + 32, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function danceFloorTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#2b2333' : '#3d3049';
      ctx.fillRect(x * 32, y * 32, 32, 32);
      ctx.fillStyle = 'rgba(201,162,74,0.18)';
      ctx.fillRect(x * 32 + 2, y * 32 + 2, 28, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function rouletteLayout(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14503a';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = 'rgba(201,162,74,0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 244);
  // Three columns of numbered betting boxes.
  let n = 1;
  for (let col = 0; col < 6; col += 1) {
    for (let row = 0; row < 3; row += 1) {
      const x = 24 + col * 74;
      const y = 26 + row * 68;
      ctx.fillStyle = n % 2 === 0 ? '#b3242e' : '#141414';
      ctx.fillRect(x, y, 66, 58);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 66, 58);
      ctx.fillStyle = '#f7f2e6';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(n), x + 33, y + 38);
      n += 1;
    }
  }
  ctx.fillStyle = '#f7f2e6';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NIAGARA LOFT · ROULETTE', 256, 240);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function buildCasinoFloor(maxAnisotropy: number): AmenityInterior {
  const casinoGroup = new THREE.Group();
  casinoGroup.name = 'niagara-loft-casino';

  // ── Materials ────────────────────────────────────────────────────────────
  const wallMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.78 });
  const wainscotMat = new THREE.MeshStandardMaterial({ color: WALNUT, roughness: 0.42 });
  const brassMat = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.26, metalness: 0.86 });
  const darkMat = new THREE.MeshStandardMaterial({ color: CHARCOAL, roughness: 0.44 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x2a2530, roughness: 0.22, metalness: 0.18 });
  const feltGreen = new THREE.MeshStandardMaterial({ color: FELT, roughness: 0.92 });
  const feltBlue = new THREE.MeshStandardMaterial({ color: FELT_BLUE, roughness: 0.92 });
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x6b2532, roughness: 0.78 });
  const stoolMat = new THREE.MeshStandardMaterial({ color: 0x2f2530, roughness: 0.7 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c8,
    emissive: 0xffcf82,
    emissiveIntensity: 1.35,
    roughness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9e8f2,
    roughness: 0.05,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
  });
  const plantPotMat = new THREE.MeshStandardMaterial({ color: 0x6b5334, roughness: 0.8 });
  const plantLeafMat = new THREE.MeshStandardMaterial({ color: 0x2f6247, roughness: 0.84 });
  const screenMats = [0x57d6ff, 0xff9bd0, 0xffd873, 0x8bffb0].map(
    (color) =>
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.95,
        roughness: 0.4,
      })
  );
  const bottleMats = [
    new THREE.MeshStandardMaterial({ color: 0x2f6b4a, roughness: 0.18, metalness: 0.1 }),
    new THREE.MeshStandardMaterial({ color: 0x6a3a18, roughness: 0.2, metalness: 0.1 }),
    new THREE.MeshStandardMaterial({ color: 0x9fc7d8, roughness: 0.12, metalness: 0.1 }),
  ];

  // ── Floor, slab, raycast plane ───────────────────────────────────────────
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshStandardMaterial({ map: carpetTexture(maxAnisotropy), roughness: 0.88 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  casinoGroup.add(floor);

  add(
    casinoGroup,
    box(HALF_X * 2 + 0.8, 0.4, HALF_Z * 2 + 0.8, new THREE.MeshStandardMaterial({ color: 0x1a1518, roughness: 0.86 })),
    0,
    -0.21,
    0
  );

  // Brass inlay marking the entrance-to-pit promenade.
  add(casinoGroup, box(3.2, 0.02, 11.4, new THREE.MeshStandardMaterial({ color: 0x4a1626, roughness: 0.9 })), 0, 0.012, 8.2);
  for (const sx of [-1.7, 1.7]) {
    add(casinoGroup, box(0.07, 0.025, 11.4, brassMat), sx, 0.02, 8.2);
  }

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  casinoGroup.add(groundRaycastPlane);

  // ── Shell ────────────────────────────────────────────────────────────────
  const cutWalls: Record<'north' | 'south' | 'east' | 'west', THREE.Object3D[]> = {
    north: [],
    south: [],
    east: [],
    west: [],
  };
  const cutAdd = (
    side: 'north' | 'south' | 'east' | 'west',
    object: THREE.Object3D,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0
  ) => cutWalls[side].push(add(casinoGroup, object, x, y, z, rx, ry));

  // North doorway to the arcade, theatre, VIP rooms and sky lounge.
  const NORTH_ENTRY_HALF = 1.8;
  for (const [x0, x1] of [
    [-HALF_X, -NORTH_ENTRY_HALF],
    [NORTH_ENTRY_HALF, HALF_X],
  ] as const) {
    cutAdd('north', cast(box(x1 - x0, WALL_H, WALL_T, wallMat)), (x0 + x1) / 2, WALL_H / 2, -HALF_Z);
  }
  cutAdd('north', cast(box(NORTH_ENTRY_HALF * 2 + 0.6, WALL_H - 3.5, WALL_T, wallMat)), 0, 3.5 + (WALL_H - 3.5) / 2, -HALF_Z);
  cutAdd('west', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), -HALF_X, WALL_H / 2, 0);
  cutAdd('east', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), HALF_X, WALL_H / 2, 0);
  for (const [x0, x1] of [
    [-HALF_X, -ENTRY_HALF],
    [ENTRY_HALF, HALF_X],
  ] as const) {
    cutAdd('south', cast(box(x1 - x0, WALL_H, WALL_T, wallMat)), (x0 + x1) / 2, WALL_H / 2, HALF_Z);
  }
  cutAdd('south', cast(box(ENTRY_HALF * 2 + 0.6, WALL_H - 3.5, WALL_T, wallMat)), 0, 3.5 + (WALL_H - 3.5) / 2, HALF_Z);

  // Walnut wainscot and brass dado line on every wall, split around the doors.
  const wainscotRuns: { side: 'north' | 'south' | 'east' | 'west'; w: number; d: number; x: number; z: number }[] = [
    { side: 'west', w: WALL_T + 0.06, d: HALF_Z * 2, x: -HALF_X + 0.16, z: 0 },
    { side: 'east', w: WALL_T + 0.06, d: HALF_Z * 2, x: HALF_X - 0.16, z: 0 },
  ];
  for (const sx of [-1, 1]) {
    wainscotRuns.push({
      side: 'south',
      w: HALF_X - ENTRY_HALF,
      d: WALL_T + 0.06,
      x: sx * (ENTRY_HALF + HALF_X) / 2,
      z: HALF_Z - 0.16,
    });
    wainscotRuns.push({
      side: 'north',
      w: HALF_X - NORTH_ENTRY_HALF,
      d: WALL_T + 0.06,
      x: sx * (NORTH_ENTRY_HALF + HALF_X) / 2,
      z: -HALF_Z + 0.16,
    });
  }
  for (const run of wainscotRuns) {
    cutAdd(run.side, box(run.w, 0.95, run.d, wainscotMat), run.x, 0.475, run.z);
    cutAdd(run.side, box(run.w, 0.06, run.d, brassMat), run.x, 0.98, run.z);
  }

  // Entrance glazing and doors.
  for (const sx of [-1, 1]) {
    cutAdd('south', new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.6), glassMat), sx * 5.0, 2.2, HALF_Z - 0.14, 0, 0);
    cutAdd('south', box(5.6, 0.1, 0.12, brassMat), sx * 5.0, 0.86, HALF_Z - 0.16);
    cutAdd('south', box(5.6, 0.1, 0.12, brassMat), sx * 5.0, 3.54, HALF_Z - 0.16);
  }
  for (const sx of [-1, 1]) {
    cutAdd('south', cast(box(0.18, 3.5, 0.5, wainscotMat)), sx * (ENTRY_HALF + 0.09), 1.75, HALF_Z - 0.14);
  }

  // North entrance to the entertainment wing: matching glass leaves.
  const northLeftPivot = new THREE.Group();
  northLeftPivot.position.set(-NORTH_ENTRY_HALF, 0, -HALF_Z + 0.1);
  add(northLeftPivot, box(NORTH_ENTRY_HALF, 3.3, 0.07, glassMat), NORTH_ENTRY_HALF / 2, 1.65, 0);
  add(northLeftPivot, box(NORTH_ENTRY_HALF, 0.1, 0.1, brassMat), NORTH_ENTRY_HALF / 2, 3.32, 0);
  add(northLeftPivot, box(0.05, 0.7, 0.08, brassMat), NORTH_ENTRY_HALF - 0.3, 1.2, -0.1);
  casinoGroup.add(northLeftPivot);
  const northRightPivot = new THREE.Group();
  northRightPivot.position.set(NORTH_ENTRY_HALF, 0, -HALF_Z + 0.1);
  add(northRightPivot, box(NORTH_ENTRY_HALF, 3.3, 0.07, glassMat), -NORTH_ENTRY_HALF / 2, 1.65, 0);
  add(northRightPivot, box(NORTH_ENTRY_HALF, 0.1, 0.1, brassMat), -NORTH_ENTRY_HALF / 2, 3.32, 0);
  add(northRightPivot, box(0.05, 0.7, 0.08, brassMat), -NORTH_ENTRY_HALF + 0.3, 1.2, -0.1);
  casinoGroup.add(northRightPivot);

  const northSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 1.15),
    new THREE.MeshBasicMaterial({
      map: canvasSign(
        'ARCADE · THEATRE',
        'SKY LOUNGE · VIP ROOMS · KARAOKE',
        '#f7f2e6',
        '#1a1016',
        '#c9a24a',
        maxAnisotropy,
        768
      ),
      transparent: true,
    })
  );
  northSign.position.set(0, 4.1, -HALF_Z + 0.17);
  casinoGroup.add(northSign);

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-ENTRY_HALF, 0, HALF_Z - 0.1);
  add(leftDoorPivot, box(ENTRY_HALF, 3.3, 0.07, glassMat), ENTRY_HALF / 2, 1.65, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), ENTRY_HALF / 2, 3.32, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), ENTRY_HALF / 2, 0.08, 0);
  add(leftDoorPivot, box(0.05, 0.7, 0.08, brassMat), ENTRY_HALF - 0.3, 1.2, 0.1);
  casinoGroup.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(ENTRY_HALF, 0, HALF_Z - 0.1);
  add(rightDoorPivot, box(ENTRY_HALF, 3.3, 0.07, glassMat), -ENTRY_HALF / 2, 1.65, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), -ENTRY_HALF / 2, 3.32, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), -ENTRY_HALF / 2, 0.08, 0);
  add(rightDoorPivot, box(0.05, 0.7, 0.08, brassMat), -ENTRY_HALF + 0.3, 1.2, 0.1);
  casinoGroup.add(rightDoorPivot);

  // Signage over the entrance, read from inside the hall.
  const mainSign = new THREE.Mesh(
    new THREE.PlaneGeometry(8.4, 1.5),
    new THREE.MeshBasicMaterial({
      map: canvasSign('NIAGARA LOFT CASINO', 'GAMING FLOOR · OPEN 24 HOURS', '#f7f2e6', '#1a1016', '#c9a24a', maxAnisotropy, 768),
      transparent: true,
    })
  );
  add(casinoGroup, mainSign, 0, 4.2, HALF_Z - 0.42, 0, Math.PI);
  cutWalls.south.push(mainSign);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 0.5),
    new THREE.MeshBasicMaterial({
      map: canvasSign('HOTEL LOBBY', 'EXIT', '#1a1016', '#f2e8d4', '#2f6b4a', maxAnisotropy, 256),
      transparent: true,
    })
  );
  add(casinoGroup, exitSign, -3.9, 2.7, HALF_Z - 0.2, 0, Math.PI);
  cutWalls.south.push(exitSign);

  // ── Ceiling ──────────────────────────────────────────────────────────────
  const ceiling = new THREE.Group();
  ceiling.name = 'ceiling';
  const ceilingSlab = box(
    HALF_X * 2 - 0.1,
    0.18,
    HALF_Z * 2 - 0.1,
    new THREE.MeshStandardMaterial({ color: 0x1d1720, roughness: 0.9 })
  );
  add(ceiling, ceilingSlab, 0, WALL_H - 0.09, 0);
  // Coffered beams.
  for (let x = -16; x <= 16; x += 8) {
    add(ceiling, box(0.24, 0.34, HALF_Z * 2 - 0.2, wainscotMat), x, WALL_H - 0.28, 0);
  }
  for (let z = -12; z <= 12; z += 6) {
    add(ceiling, box(HALF_X * 2 - 0.2, 0.34, 0.24, wainscotMat), 0, WALL_H - 0.28, z);
  }
  // Recessed downlights.
  for (const x of [-18, -10, -2, 6, 14, 20]) {
    for (const z of [-11, -5, 1, 7, 12]) {
      add(ceiling, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), glowMat), x, WALL_H - 0.3, z);
    }
  }
  // Central chandelier above the pit.
  const chandelier = new THREE.Group();
  chandelier.position.set(0, WALL_H - 1.0, -1);
  add(chandelier, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6), brassMat), 0, 0.7, 0);
  add(chandelier, new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 8, 32), brassMat), 0, 0, 0, Math.PI / 2);
  add(chandelier, new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 8, 24), brassMat), 0, -0.22, 0, Math.PI / 2);
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    add(
      chandelier,
      new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), glowMat),
      Math.cos(angle) * 1.15,
      -0.06,
      Math.sin(angle) * 1.15
    );
  }
  ceiling.add(chandelier);
  casinoGroup.add(ceiling);

  // Structural columns.
  for (const [cx, cz] of [
    [-12.0, -10.0],
    [-12.0, 9.2],
    [6.8, -8.9],
    [9.4, 8.8],
  ] as const) {
    add(casinoGroup, cast(box(1.1, 0.5, 1.1, wainscotMat)), cx, 0.25, cz);
    add(casinoGroup, cast(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, WALL_H - 0.9, 16), wainscotMat)), cx, (WALL_H - 0.9) / 2 + 0.5, cz);
    add(casinoGroup, box(0.95, 0.2, 0.95, brassMat), cx, WALL_H - 0.55, cz);
  }

  // ── Slot machines ────────────────────────────────────────────────────────
  const cabinetGeo = new THREE.BoxGeometry(0.78, 1.16, 0.72);
  const screenGeo = new THREE.BoxGeometry(0.62, 0.44, 0.04);
  const topperGeo = new THREE.BoxGeometry(0.66, 0.2, 0.4);
  const deckGeo = new THREE.BoxGeometry(0.52, 0.06, 0.22);
  const stoolSeatGeo = new THREE.CylinderGeometry(0.2, 0.22, 0.14, 12);
  const stoolPostGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.5, 10);
  const slotBodyMat = new THREE.MeshStandardMaterial({ color: BURGUNDY, roughness: 0.5, metalness: 0.25 });

  let slotCount = 0;
  const addSlot = (x: number, z: number, yaw: number) => {
    const slot = new THREE.Group();
    slot.position.set(x, 0, z);
    slot.rotation.y = yaw;
    add(slot, cast(new THREE.Mesh(cabinetGeo, slotBodyMat)), 0, 0.6, 0);
    add(slot, new THREE.Mesh(screenGeo, screenMats[slotCount % screenMats.length]), 0, 1.08, 0.37, -0.18, 0);
    add(slot, new THREE.Mesh(topperGeo, screenMats[(slotCount + 1) % screenMats.length]), 0, 1.46, 0.08);
    add(slot, new THREE.Mesh(deckGeo, darkMat), 0, 0.88, 0.42);
    add(slot, new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), brassMat), 0, 0.95, 0.5);
    add(slot, new THREE.Mesh(stoolPostGeo, brassMat), 0, 0.28, 0.98);
    add(slot, new THREE.Mesh(stoolSeatGeo, stoolMat), 0, 0.57, 0.98);
    casinoGroup.add(slot);
    slotCount += 1;
  };

  // Three west columns, nine machines each, facing the aisle to the east.
  for (const columnX of [-20.6, -18.4, -16.2]) {
    for (let i = 0; i < 9; i += 1) addSlot(columnX, -11.5 + i * 1.15, Math.PI / 2);
  }
  // North bank, facing south.
  for (let i = 0; i < 7; i += 1) addSlot(-17.0 + i * 1.25, -13.9, 0);
  // South bank, facing north.
  for (let i = 0; i < 7; i += 1) addSlot(-18.5 + i * 1.25, 13.7, Math.PI);
  // Centre-west island, facing south.
  for (let i = 0; i < 6; i += 1) addSlot(-10.0 + i * 1.2, 6.0, 0);

  // ── Table games ──────────────────────────────────────────────────────────
  const chipMats = [0xb3242e, 0x1f5fa8, 0x2f6b4a, 0x141414, 0xc9a24a].map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
  );

  const addChipStack = (parent: THREE.Object3D, x: number, y: number, z: number, colour: number) => {
    for (let i = 0; i < 4; i += 1) {
      add(parent, new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.022, 12), chipMats[colour % chipMats.length]), x, y + i * 0.024, z);
    }
  };

  const addBlackjackTable = (x: number, z: number, index: number) => {
    const table = new THREE.Group();
    table.position.set(x, 0, z);
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 0.1, 26, 1, false, -Math.PI / 2, Math.PI),
      feltGreen
    );
    top.position.y = 0.95;
    top.castShadow = true;
    table.add(top);
    add(table, box(1.8, 0.86, 0.62, wainscotMat), 0, 0.47, -0.55);
    add(table, box(2.9, 0.06, 0.42, wainscotMat), 0, 0.9, -0.72);
    add(table, box(0.9, 0.14, 0.34, darkMat), 0, 1.02, -0.62);
    add(table, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 16), brassMat), 0, 0.99, 0.55);
    addChipStack(table, -0.55, 1.0, -0.5, index);
    addChipStack(table, 0.62, 1.0, -0.52, index + 2);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.3),
      new THREE.MeshBasicMaterial({
        map: canvasSign('BLACKJACK', 'PAYS 3 TO 2', '#f7f2e6', '#14342a', '#c9a24a', maxAnisotropy, 256),
        transparent: true,
      })
    );
    add(table, plaque, 0, 1.005, 0.28, -Math.PI / 2, 0);
    casinoGroup.add(table);
  };

  addBlackjackTable(-6.0, -4.0, 0);
  addBlackjackTable(0.0, -4.0, 1);
  addBlackjackTable(6.0, -4.0, 2);

  const addRouletteTable = (x: number, z: number) => {
    const table = new THREE.Group();
    table.position.set(x, 0, z);
    add(table, cast(box(3.2, 0.92, 1.7, wainscotMat)), 0, 0.46, 0);
    const layout = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 1.2),
      new THREE.MeshStandardMaterial({ map: rouletteLayout(maxAnisotropy), roughness: 0.9 })
    );
    add(table, layout, -0.35, 0.945, 0, -Math.PI / 2, 0);
    // Brass rim around the felt, never a slab over the betting layout.
    for (const sz of [-0.86, 0.86]) add(table, box(3.3, 0.05, 0.1, brassMat), 0, 0.97, sz);
    for (const sx of [-1.58, 1.58]) add(table, box(0.1, 0.05, 1.82, brassMat), sx, 0.97, 0);
    // Wheel bowl at the dealer end.
    add(table, new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.14, 24), wainscotMat), 1.03, 1.0, 0);
    add(table, new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.05, 8, 28), brassMat), 1.03, 1.09, 0, Math.PI / 2);
    const wheel = new THREE.Group();
    wheel.position.set(1.03, 1.06, 0);
    add(wheel, new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.05, 24), darkMat), 0, 0, 0);
    add(wheel, new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 16), brassMat), 0, 0.1, 0);
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      add(wheel, box(0.06, 0.03, 0.22, i % 2 ? chipMats[0] : chipMats[3]), Math.cos(angle) * 0.36, 0.035, Math.sin(angle) * 0.36, 0, -angle);
    }
    table.add(wheel);
    addChipStack(table, -1.3, 1.0, 0.55, 4);
    casinoGroup.add(table);
    return wheel;
  };
  const rouletteWheel = addRouletteTable(-3.0, 0.6);

  const addCrapsTable = (x: number, z: number) => {
    const table = new THREE.Group();
    table.position.set(x, 0, z);
    add(table, cast(box(4.4, 0.92, 2.2, wainscotMat)), 0, 0.46, 0);
    add(table, box(4.1, 0.06, 1.9, feltGreen), 0, 0.95, 0);
    // Raised rim walls.
    for (const sz of [-0.95, 0.95]) add(table, box(4.4, 0.34, 0.16, wainscotMat), 0, 1.08, sz);
    for (const sx of [-2.12, 2.12]) add(table, box(0.16, 0.34, 2.2, wainscotMat), sx, 1.08, 0);
    add(table, box(4.5, 0.05, 0.05, brassMat), 0, 1.26, -0.95);
    add(table, box(4.5, 0.05, 0.05, brassMat), 0, 1.26, 0.95);
    for (const [dx, dz] of [
      [-0.2, -0.25],
      [0.26, 0.18],
    ] as const) {
      add(table, box(0.11, 0.11, 0.11, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.6 })), dx, 1.03, dz);
    }
    addChipStack(table, -1.55, 1.0, 0.35, 1);
    casinoGroup.add(table);
  };
  addCrapsTable(3.2, 0.6);

  // ── Poker room ───────────────────────────────────────────────────────────
  const addLowWall = (x: number, z: number, w: number, d: number) => {
    add(casinoGroup, cast(box(w, 1.05, d, wainscotMat)), x, 0.525, z);
    add(casinoGroup, box(w, 0.06, d, brassMat), x, 1.08, z);
  };
  addLowWall(8.6, -12.6, 0.14, 2.8);
  addLowWall(8.6, -8.9, 0.14, 1.4);
  addLowWall(12.0, -8.2, 6.8, 0.14);
  addLowWall(15.4, -11.1, 0.14, 5.8);
  const pokerSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 0.55),
    new THREE.MeshBasicMaterial({
      map: canvasSign('POKER ROOM', 'NO LIMIT · 1/3', '#f7f2e6', '#14342a', '#c9a24a', maxAnisotropy, 256),
      transparent: true,
    })
  );
  add(casinoGroup, pokerSign, 12.0, 1.34, -8.08, 0, 0);

  const addPokerTable = (x: number, z: number) => {
    const table = new THREE.Group();
    table.position.set(x, 0, z);
    add(table, cast(new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.1, 24), feltBlue)), 0, 0.88, 0);
    add(table, new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.08, 8, 26), wainscotMat), 0, 0.93, 0, Math.PI / 2);
    add(table, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.86, 12), wainscotMat), 0, 0.43, 0);
    add(table, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.46, 0.06, 18), wainscotMat), 0, 0.03, 0);
    addChipStack(table, -0.4, 0.94, 0.2, 2);
    addChipStack(table, 0.4, 0.94, -0.2, 0);
    casinoGroup.add(table);
  };
  addPokerTable(11.0, -11.0);
  addPokerTable(13.6, -11.0);

  const addChair = (x: number, z: number, yaw: number, material: THREE.Material = chairMat) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = yaw;
    add(chair, box(0.5, 0.07, 0.5, material), 0, 0.45, 0);
    add(chair, box(0.5, 0.52, 0.07, material), 0, 0.72, 0.22);
    for (const sx of [-0.21, 0.21]) {
      for (const sz of [-0.21, 0.21]) {
        add(chair, box(0.05, 0.44, 0.05, wainscotMat), sx, 0.22, sz);
      }
    }
    casinoGroup.add(chair);
  };
  addChair(11.0, -9.55, Math.PI);
  addChair(11.0, -12.45, 0);
  addChair(13.6, -9.55, Math.PI);
  addChair(13.6, -12.45, 0);

  // ── Cashier cage ─────────────────────────────────────────────────────────
  add(casinoGroup, cast(box(8.4, 1.1, 0.8, wainscotMat)), -2.0, 0.55, -13.5);
  add(casinoGroup, box(8.6, 0.08, 0.95, brassMat), -2.0, 1.14, -13.5);
  add(casinoGroup, box(8.4, 0.1, 0.06, brassMat), -2.0, 0.06, -13.1);
  for (let i = 0; i < 16; i += 1) {
    add(casinoGroup, box(0.05, 1.55, 0.05, brassMat), -6.05 + i * 0.55, 1.95, -13.95);
  }
  add(casinoGroup, box(8.4, 0.12, 0.12, brassMat), -2.0, 2.72, -13.95);
  add(casinoGroup, box(8.4, 0.12, 0.12, brassMat), -2.0, 1.18, -13.95);
  add(casinoGroup, box(8.8, 2.6, 0.2, wainscotMat), -2.0, 1.3, -14.72);
  // Chip racks behind the window.
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 6; c += 1) {
      add(casinoGroup, box(0.72, 0.08, 0.34, wainscotMat), -4.9 + c * 1.18, 1.4 + r * 0.34, -14.1);
      addChipStack(casinoGroup, -4.9 + c * 1.18, 1.46 + r * 0.34, -14.1, r + c);
    }
  }
  add(casinoGroup, box(4.7, 1.0, 0.14, wainscotMat), -2.0, 3.3, -14.66);
  const cashierSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.9),
    new THREE.MeshBasicMaterial({
      map: canvasSign('CASHIER', 'CHIPS · TOKENS · PAYOUTS', '#f7f2e6', '#14342a', '#c9a24a', maxAnisotropy),
      transparent: true,
    })
  );
  add(casinoGroup, cashierSign, -2.0, 3.3, -14.57, 0, 0);

  // ── Players Club desk ────────────────────────────────────────────────────
  add(casinoGroup, cast(box(2.9, 1.05, 0.7, wainscotMat)), -7.1, 0.525, 12.9);
  add(casinoGroup, box(3.05, 0.08, 0.85, brassMat), -7.1, 1.1, 12.9);
  add(casinoGroup, box(0.5, 0.34, 0.05, darkMat), -7.5, 1.32, 12.7);
  add(casinoGroup, box(0.45, 0.28, 0.03, screenMats[0]), -7.5, 1.36, 12.66);
  for (const sx of [-1.55, 1.55]) {
    add(casinoGroup, box(0.09, 2.6, 0.09, brassMat), -7.1 + sx, 1.3, 13.35);
  }
  const clubSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.62),
    new THREE.MeshBasicMaterial({
      map: canvasSign('PLAYERS CLUB', 'SIGN UP · REWARDS', '#f7f2e6', '#3a0f1c', '#c9a24a', maxAnisotropy, 384),
      transparent: true,
    })
  );
  add(casinoGroup, clubSign, -7.1, 2.6, 13.34, 0, 0);

  // ── High Limit room ──────────────────────────────────────────────────────
  const addGlassPanel = (x: number, z: number, w: number, d: number) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 2.9, d), glassMat);
    add(casinoGroup, panel, x, 1.45 + 0.5, z);
    add(casinoGroup, box(w, 0.09, d + 0.02, brassMat), x, 3.0, z);
    add(casinoGroup, box(w, 0.09, d + 0.02, brassMat), x, 0.5, z);
  };
  // West wall (solid up to the ceiling) and the south wall with its doorway.
  add(casinoGroup, cast(box(0.16, WALL_H, 5.8, wainscotMat)), 16.2, WALL_H / 2, -11.1);
  addGlassPanel(17.3, -8.2, 2.2, 0.12);
  addGlassPanel(20.8, -8.2, 2.0, 0.12);
  add(casinoGroup, cast(box(2.0, 0.9, 0.16, wainscotMat)), 19.1, 0.45, -8.2);
  for (const px of [17.3, 18.4, 19.8, 20.8]) {
    add(casinoGroup, box(0.08, 3.0, 0.1, brassMat), px, 2.0, -8.2);
  }
  add(casinoGroup, box(1.7, 0.62, 0.14, wainscotMat), 19.1, 3.3, -8.2);
  const limitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.6),
    new THREE.MeshBasicMaterial({
      map: canvasSign('HIGH LIMIT', 'INVITATION ONLY', '#f7f2e6', '#1a1016', '#c9a24a', maxAnisotropy, 320),
      transparent: true,
    })
  );
  add(casinoGroup, limitSign, 19.1, 3.3, -8.11, 0, 0);

  const addHighLimitTable = (x: number, z: number, index: number) => {
    const table = new THREE.Group();
    table.position.set(x, 0, z);
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.3, 0.1, 24, 1, false, -Math.PI / 2, Math.PI),
      feltBlue
    );
    top.position.y = 0.95;
    table.add(top);
    add(table, box(1.5, 0.86, 0.56, wainscotMat), 0, 0.47, -0.5);
    add(table, box(2.45, 0.06, 0.4, wainscotMat), 0, 0.9, -0.62);
    addChipStack(table, -0.5, 1.0, -0.42, index);
    addChipStack(table, 0.5, 1.0, -0.44, index + 2);
    casinoGroup.add(table);
  };
  addHighLimitTable(17.6, -12.4, 0);
  addHighLimitTable(20.4, -12.8, 3);

  // ── Cascade Lounge ───────────────────────────────────────────────────────
  // Bar counter and back bar.
  add(casinoGroup, cast(box(0.7, 1.1, 6.0, wainscotMat)), 20.9, 0.55, -1.0);
  add(casinoGroup, box(0.9, 0.08, 6.2, stoneMat), 20.9, 1.14, -1.0);
  add(casinoGroup, box(0.06, 0.05, 5.8, brassMat), 20.5, 0.3, -1.0);
  add(casinoGroup, cast(box(0.5, 3.1, 6.0, wainscotMat)), 21.72, 1.55, -1.0);
  for (let i = 0; i < 4; i += 1) {
    add(casinoGroup, box(0.56, 0.05, 5.6, brassMat), 21.55, 1.15 + i * 0.48, -1.0);
  }
  for (let i = 0; i < 21; i += 1) {
    const shelf = i % 4;
    add(
      casinoGroup,
      new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 8), bottleMats[i % bottleMats.length]),
      21.5,
      1.36 + shelf * 0.48,
      -3.6 + (i % 7) * 0.82
    );
  }
  const mirror = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x2b3a42, roughness: 0.06, metalness: 0.9 })
  );
  add(casinoGroup, mirror, 21.96, 2.9, -1.0, 0, -Math.PI / 2);
  // Glass rack and taps on the counter.
  for (const z of [-3.4, -2.6, -1.8, -1.0, -0.2, 0.6]) {
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.16, 10), glassMat), 21.05, 1.26, z);
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 8), brassMat), 20.78, 1.28, z + 0.3);
  }
  // Bar stools.
  const addBarStool = (x: number, z: number) => {
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 10), brassMat), x, 0.31, z);
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 12), stoolMat), x, 0.69, z);
    add(casinoGroup, box(0.34, 0.4, 0.06, stoolMat), x, 0.98, z + 0.18);
  };
  for (let i = 0; i < 6; i += 1) addBarStool(19.9, -3.4 + i * 0.9);

  // Lounge seating.
  const addSofa = (x: number, z: number, yaw: number) => {
    const sofa = new THREE.Group();
    sofa.position.set(x, 0, z);
    sofa.rotation.y = yaw;
    add(sofa, cast(box(1.7, 0.36, 0.8, chairMat)), 0, 0.34, 0);
    add(sofa, box(1.7, 0.62, 0.22, chairMat), 0, 0.68, -0.29);
    for (const sx of [-0.72, 0.72]) add(sofa, box(0.22, 0.5, 0.8, chairMat), sx, 0.58, 0);
    for (const sx of [-0.5, 0.5]) add(sofa, box(0.66, 0.12, 0.66, new THREE.MeshStandardMaterial({ color: 0xb08a5e, roughness: 0.85 })), sx, 0.52, 0.03);
    casinoGroup.add(sofa);
  };
  const addArmchair = (x: number, z: number, yaw: number) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = yaw;
    add(chair, cast(box(0.86, 0.34, 0.8, chairMat)), 0, 0.34, 0);
    add(chair, box(0.86, 0.6, 0.2, chairMat), 0, 0.66, -0.3);
    for (const sx of [-0.36, 0.36]) add(chair, box(0.16, 0.46, 0.8, chairMat), sx, 0.56, 0);
    add(chair, box(0.56, 0.12, 0.6, new THREE.MeshStandardMaterial({ color: 0xb08a5e, roughness: 0.85 })), 0, 0.52, 0.04);
    casinoGroup.add(chair);
  };
  addSofa(20.6, 5.0, -Math.PI / 2);
  addSofa(20.6, 7.6, -Math.PI / 2);
  addArmchair(17.4, 5.0, Math.PI / 2);
  addArmchair(17.4, 7.6, Math.PI / 2);
  // Low tables.
  for (const tz of [6.3]) {
    add(casinoGroup, cast(box(0.9, 0.06, 0.9, stoneMat)), 19.0, 0.46, tz);
    add(casinoGroup, box(0.14, 0.44, 0.14, brassMat), 19.0, 0.22, tz);
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 12), glassMat), 19.0, 0.6, tz);
  }

  // Stage and dance floor.
  add(casinoGroup, cast(box(5.4, 0.5, 3.8, wainscotMat)), 18.1, 0.25, 12.3);
  add(casinoGroup, box(5.5, 0.06, 3.9, brassMat), 18.1, 0.51, 12.3);
  // Piano.
  const piano = new THREE.Group();
  piano.position.set(16.9, 0.53, 11.6);
  add(piano, box(1.4, 0.5, 0.8, darkMat), 0, 0.6, 0);
  add(piano, box(1.44, 0.06, 0.84, brassMat), 0, 0.87, 0);
  add(piano, box(1.2, 0.05, 0.24, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.4 })), 0, 0.56, 0.36);
  for (const sx of [-0.55, 0.55]) for (const sz of [-0.28, 0.28]) add(piano, box(0.07, 0.56, 0.07, darkMat), sx, 0.28, sz);
  add(piano, box(1.0, 0.08, 0.42, darkMat), 0, 0.92, -0.24);
  casinoGroup.add(piano);
  // Drum kit.
  const drums = new THREE.Group();
  drums.position.set(19.6, 0.53, 13.0);
  add(drums, new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.4, 16), new THREE.MeshStandardMaterial({ color: 0x7a262c, roughness: 0.5, metalness: 0.3 })), 0, 0.3, 0);
  add(drums, new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16), glowMat), 0, 0.52, 0);
  add(drums, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.18, 14), chipMats[0]), -0.55, 0.62, 0.1, Math.PI / 2);
  add(drums, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 14), chipMats[0]), 0.5, 0.68, -0.12, Math.PI / 2);
  add(drums, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16), brassMat), 0.2, 0.95, -0.35);
  add(drums, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), brassMat), 0.2, 0.48, -0.35);
  casinoGroup.add(drums);
  for (const mx of [17.6, 19.2]) {
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6), brassMat), mx, 1.3, 12.6);
    add(casinoGroup, box(0.06, 0.16, 0.06, darkMat), mx, 2.02, 12.6);
  }
  const danceFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 4.0),
    new THREE.MeshStandardMaterial({ map: danceFloorTexture(maxAnisotropy), roughness: 0.42, metalness: 0.2 })
  );
  danceFloor.rotation.x = -Math.PI / 2;
  danceFloor.position.set(13.3, 0.015, 12.2);
  casinoGroup.add(danceFloor);
  // Stage wash lights.
  for (const lx of [16.4, 18.1, 19.8]) {
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.28, 10), glowMat), lx, 4.4, 10.9);
    add(casinoGroup, box(0.06, 0.5, 0.06, brassMat), lx, 4.75, 10.9);
  }
  const loungeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 0.9),
    new THREE.MeshBasicMaterial({
      map: canvasSign('THE CASCADE LOUNGE', 'BAR · LIVE MUSIC · LATE', '#f7f2e6', '#1a1016', '#c9a24a', maxAnisotropy, 512),
      transparent: true,
    })
  );
  add(casinoGroup, loungeSign, 21.86, 3.6, 5.0, 0, -Math.PI / 2);
  cutWalls.east.push(loungeSign);

  // ── Coat check, ATM, restroom sign, plants ───────────────────────────────
  add(casinoGroup, cast(box(2.8, 1.05, 0.6, wainscotMat)), 10.9, 0.525, 13.7);
  add(casinoGroup, box(2.95, 0.08, 0.75, brassMat), 10.9, 1.1, 13.7);
  add(casinoGroup, box(2.5, 0.05, 0.05, brassMat), 10.9, 1.9, 13.95);
  for (let i = 0; i < 7; i += 1) {
    add(casinoGroup, box(0.22, 0.7, 0.12, new THREE.MeshStandardMaterial({ color: [0x2f3b52, 0x5a1a2a, 0x3c4a3a][i % 3], roughness: 0.86 })), 9.9 + i * 0.34, 1.5, 13.95);
  }
  for (const px of [9.9, 11.9]) {
    add(casinoGroup, box(0.07, 1.0, 0.07, brassMat), px, 1.62, 13.62);
  }
  const coatSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 0.5),
    new THREE.MeshBasicMaterial({
      map: canvasSign('COAT CHECK', 'COMPLIMENTARY', '#f7f2e6', '#1a1016', '#c9a24a', maxAnisotropy, 256),
      transparent: true,
    })
  );
  add(casinoGroup, coatSign, 10.9, 2.3, 13.62, 0, 0);

  add(casinoGroup, cast(box(0.6, 1.7, 0.4, darkMat)), 13.8, 0.85, 14.2);
  add(casinoGroup, box(0.44, 0.34, 0.04, screenMats[3]), 13.8, 1.42, 13.99);
  add(casinoGroup, box(0.3, 0.08, 0.02, brassMat), 13.8, 1.12, 13.99);

  const restroomSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.5),
    new THREE.MeshBasicMaterial({
      map: canvasSign('RESTROOMS', '← LOBBY · FOOD COURT', '#1a1016', '#efe6d8', '#2f6b4a', maxAnisotropy, 256),
      transparent: true,
    })
  );
  add(casinoGroup, restroomSign, 16.4, 2.5, HALF_Z - 0.2, 0, Math.PI);
  cutWalls.south.push(restroomSign);

  const addPlant = (x: number, z: number) => {
    add(casinoGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.6, 14), plantPotMat), x, 0.3, z);
    add(casinoGroup, new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), plantLeafMat), x, 1.0, z);
    add(casinoGroup, new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), plantLeafMat), x + 0.18, 1.28, z - 0.1);
  };
  for (const [px, pz] of [
    [-13.4, 12.6],
    [-13.2, 1.2],
    [12.4, 5.6],
    [16.0, -7.4],
    [-8.6, -7.4],
  ] as const) {
    addPlant(px, pz);
  }

  // ── Collision ────────────────────────────────────────────────────────────
  const blockers: { x: number; z: number; hw: number; hd: number }[] = [
    // Slot banks.
    { x: -20.6, z: -6.9, hw: 0.55, hd: 5.1 },
    { x: -18.4, z: -6.9, hw: 0.55, hd: 5.1 },
    { x: -16.2, z: -6.9, hw: 0.55, hd: 5.1 },
    { x: -13.25, z: -13.9, hw: 4.6, hd: 0.55 },
    { x: -13.75, z: 13.7, hw: 5.1, hd: 0.55 },
    { x: -7.0, z: 6.0, hw: 3.9, hd: 0.55 },
    // Table-games pit.
    { x: -6.0, z: -4.0, hw: 1.8, hd: 1.7 },
    { x: 0.0, z: -4.0, hw: 1.8, hd: 1.7 },
    { x: 6.0, z: -4.0, hw: 1.8, hd: 1.7 },
    { x: -3.0, z: 0.6, hw: 1.65, hd: 1.55 },
    { x: 3.2, z: 0.6, hw: 2.15, hd: 1.55 },
    // Cashier, players club, coat check, ATM.
    { x: -2.0, z: -13.75, hw: 4.3, hd: 0.8 },
    { x: -7.1, z: 12.9, hw: 1.55, hd: 0.5 },
    { x: 10.9, z: 13.7, hw: 1.5, hd: 0.45 },
    { x: 13.8, z: 14.2, hw: 0.42, hd: 0.32 },
    // Poker room partitions.
    { x: 8.6, z: -12.6, hw: 0.1, hd: 1.42 },
    { x: 8.6, z: -8.9, hw: 0.1, hd: 0.72 },
    { x: 12.0, z: -8.2, hw: 3.42, hd: 0.1 },
    { x: 15.4, z: -11.1, hw: 0.1, hd: 2.92 },
    // Poker tables.
    { x: 11.0, z: -11.0, hw: 1.22, hd: 1.22 },
    { x: 13.6, z: -11.0, hw: 1.22, hd: 1.22 },
    // High Limit room.
    { x: 16.2, z: -11.1, hw: 0.12, hd: 2.92 },
    { x: 17.3, z: -8.2, hw: 1.12, hd: 0.12 },
    { x: 20.8, z: -8.2, hw: 1.02, hd: 0.12 },
    { x: 17.6, z: -12.4, hw: 1.42, hd: 1.22 },
    { x: 20.4, z: -12.8, hw: 1.3, hd: 1.1 },
    // Bar and lounge furniture.
    { x: 20.9, z: -1.0, hw: 0.62, hd: 3.08 },
    { x: 20.6, z: 5.0, hw: 0.42, hd: 0.62 },
    { x: 20.6, z: 7.6, hw: 0.42, hd: 0.62 },
    { x: 17.4, z: 5.0, hw: 0.34, hd: 0.44 },
    { x: 17.4, z: 7.6, hw: 0.34, hd: 0.44 },
    { x: 19.0, z: 6.3, hw: 0.5, hd: 0.5 },
    // Stage.
    { x: 18.1, z: 12.3, hw: 2.72, hd: 1.92 },
    // Columns.
    { x: -12.0, z: -10.0, hw: 0.5, hd: 0.5 },
    { x: -12.0, z: 9.2, hw: 0.5, hd: 0.5 },
    { x: 6.8, z: -8.9, hw: 0.5, hd: 0.5 },
    { x: 9.4, z: 8.8, hw: 0.5, hd: 0.5 },
    // Plants.
    { x: -13.4, z: 12.6, hw: 0.36, hd: 0.36 },
    { x: -13.2, z: 1.2, hw: 0.36, hd: 0.36 },
    { x: 12.4, z: 5.6, hw: 0.36, hd: 0.36 },
    { x: 16.0, z: -7.4, hw: 0.36, hd: 0.36 },
    { x: -8.6, z: -7.4, hw: 0.36, hd: 0.36 },
  ];

  const WALL_INSET = 0.44;
  function isWalkable(x: number, z: number, radius = 0.28) {
    // The entrance strips stay walkable so the player can step out to the
    // lobby or north into the entertainment wing.
    if (Math.abs(x) < ENTRY_HALF + 0.25 && z >= HALF_Z - 0.9 && z <= HALF_Z + 0.4) return true;
    if (Math.abs(x) < NORTH_ENTRY_HALF + 0.25 && z <= -HALF_Z + 0.9 && z >= -HALF_Z - 0.4) return true;
    if (
      x < -HALF_X + WALL_INSET + radius ||
      x > HALF_X - WALL_INSET - radius ||
      z < -HALF_Z + WALL_INSET + radius ||
      z > HALF_Z - WALL_INSET - radius
    ) {
      return false;
    }
    for (const blocker of blockers) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) {
        return false;
      }
    }
    return true;
  }

  function update(_elapsed: number, delta: number, px: number, pz: number) {
    const near = Math.hypot(px, pz - HALF_Z) < 3.2;
    const angle = near ? 1.24 : 0;
    const k = 1 - Math.exp(-9 * delta);
    leftDoorPivot.rotation.y = THREE.MathUtils.lerp(leftDoorPivot.rotation.y, angle, k);
    rightDoorPivot.rotation.y = THREE.MathUtils.lerp(rightDoorPivot.rotation.y, -angle, k);
    const nearNorth = Math.hypot(px, pz + HALF_Z) < 3.2;
    const northAngle = nearNorth ? 1.24 : 0;
    northLeftPivot.rotation.y = THREE.MathUtils.lerp(northLeftPivot.rotation.y, -northAngle, k);
    northRightPivot.rotation.y = THREE.MathUtils.lerp(northRightPivot.rotation.y, northAngle, k);
    rouletteWheel.rotation.y += delta * 0.35;
  }

  const seats: AmenitySeat[] = [];
  // Six bar stools.
  for (let i = 0; i < 6; i += 1) {
    const z = -3.4 + i * 0.9;
    seats.push({
      id: `casino_bar_${i + 1}`,
      label: 'Cascade Bar Stool',
      seatPos: { x: 19.9, y: 0.76, z },
      approachPos: { x: 18.9, z },
      facingYaw: Math.PI / 2,
    });
  }
  // Lounge chairs and sofas.
  seats.push(
    { id: 'casino_sofa_1', label: 'Lounge Sofa', seatPos: { x: 20.6, y: 0.5, z: 5.0 }, approachPos: { x: 19.5, z: 5.0 }, facingYaw: -Math.PI / 2 },
    { id: 'casino_sofa_2', label: 'Lounge Sofa', seatPos: { x: 20.6, y: 0.5, z: 7.6 }, approachPos: { x: 19.5, z: 7.6 }, facingYaw: -Math.PI / 2 },
    { id: 'casino_chair_1', label: 'Lounge Armchair', seatPos: { x: 17.4, y: 0.5, z: 5.0 }, approachPos: { x: 18.4, z: 5.0 }, facingYaw: Math.PI / 2 },
    { id: 'casino_chair_2', label: 'Lounge Armchair', seatPos: { x: 17.4, y: 0.5, z: 7.6 }, approachPos: { x: 18.4, z: 7.6 }, facingYaw: Math.PI / 2 }
  );
  // Poker chairs.
  seats.push(
    { id: 'casino_poker_1', label: 'Poker Chair', seatPos: { x: 11.0, y: 0.46, z: -9.55 }, approachPos: { x: 11.0, z: -8.85 }, facingYaw: Math.PI },
    { id: 'casino_poker_2', label: 'Poker Chair', seatPos: { x: 11.0, y: 0.46, z: -12.45 }, approachPos: { x: 11.0, z: -13.15 }, facingYaw: 0 },
    { id: 'casino_poker_3', label: 'Poker Chair', seatPos: { x: 13.6, y: 0.46, z: -9.55 }, approachPos: { x: 13.6, z: -8.85 }, facingYaw: Math.PI },
    { id: 'casino_poker_4', label: 'Poker Chair', seatPos: { x: 13.6, y: 0.46, z: -12.45 }, approachPos: { x: 13.6, z: -13.15 }, facingYaw: 0 }
  );

  const anchors: AmenityAnchor[] = [
    {
      id: 'cashier',
      label: 'Buy Chips at the Cashier',
      hint: 'Cashier · Chips, tokens and payouts, open all night — the cage window faces the gaming floor',
      x: -2.0,
      z: -12.2,
    },
    {
      id: 'players-club',
      label: 'Join the Players Club',
      hint: 'Players Club · Sign up for a card, check your points and ask about tonight’s promotions',
      x: -7.1,
      z: 11.4,
    },
    {
      id: 'blackjack',
      label: 'Take a Seat at Blackjack',
      hint: 'Blackjack · Three tables, dealer stands on all seventeens — pull up a stool and watch a shoe',
      x: 0.0,
      z: -1.9,
    },
    {
      id: 'roulette',
      label: 'Watch the Roulette Wheel',
      hint: 'Roulette · The wheel is spinning, and the layout takes inside and outside bets',
      x: -3.0,
      z: 2.6,
    },
    {
      id: 'craps',
      label: 'Try the Craps Table',
      hint: 'Craps · The tub is open — pass line, odds and a lot of shouting when the shooter heats up',
      x: 3.2,
      z: 2.6,
    },
    {
      id: 'slots',
      label: 'Play the Slots',
      hint: 'Slots · Forty-odd machines from pennies to high denominations, lit up along the west wall',
      x: -13.4,
      z: 4.0,
      range: 2.8,
    },
    {
      id: 'bar',
      label: 'Order at the Cascade Bar',
      hint: 'Cascade Bar · Cocktails, local craft beer and late-night coffee, with the stage just beyond',
      x: 19.4,
      z: 2.9,
    },
    {
      id: 'stage',
      label: 'Check the Lounge Stage',
      hint: 'Cascade Lounge stage · Live sets on weekends, a house piano and a dance floor',
      x: 14.2,
      z: 11.6,
    },
    {
      id: 'high-limit',
      label: 'Peek into the High Limit Room',
      hint: 'High Limit · Quieter tables, higher stakes — the host at the glass door will take your name',
      x: 19.6,
      z: -10.0,
    },
    {
      id: 'coat-check',
      label: 'Check Your Coat',
      hint: 'Coat check · Leave your coat and bag with the attendant before you hit the floor',
      x: 10.9,
      z: 11.9,
    },
  ];

  return {
    group: casinoGroup,
    groundRaycastPlane,
    entrancePos: { x: 0, z: HALF_Z - 0.9 },
    exitTo: 'lobby',
    exitLine: HALF_Z - 0.45,
    exitHalfWidth: 1.6,
    seats,
    anchors,
    update,
    isWalkable,
    setWallCutaway: (cut: { north: boolean; south: boolean; east: boolean; west: boolean }) => {
      for (const side of ['north', 'south', 'east', 'west'] as const) {
        for (const mesh of cutWalls[side]) mesh.visible = !cut[side];
      }
    },
  };
}
