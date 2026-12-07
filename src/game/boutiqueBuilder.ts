import * as THREE from 'three';
import { buildClothingStore } from './clothingStoreBuilder';

/**
 * The Loft Boutique — the Grand Hotel's gift & clothing shop.
 *
 * The room, the racks, the fitting rooms, the checkout counter and every
 * purchase path are the existing LoftLife Threads build (one catalogue, one
 * inventory, one checkout). This module only adds the gift-merchandise display
 * the hotel needs and exposes the same handles the store already provides, so
 * the city store and the hotel shop can never drift apart.
 */

export interface BoutiqueHandles {
  storeGroup: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  entrancePos: { x: number; z: number };
  checkoutPos: { x: number; z: number };
  fittingPos: { x: number; z: number };
  mirrorPos: { x: number; z: number };
  /** Gift merchandise display, in the same local coordinates as the store. */
  giftPos: { x: number; z: number };
  updateStore: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (cut: { north: boolean; south: boolean; east: boolean; west: boolean }) => void;
}

/**
 * Gift shelving and table footprints. The boutique shares the store's floor
 * plan, so these sit in the one clear run of floor the clothing fixtures leave
 * free: between the folded-stock tables (z ≈ 3.25) and the window mannequins
 * (z ≈ 5.15), west of the entrance → checkout route.
 */
const GIFT_BLOCKERS = [
  { x: -5.9, z: 4.5, hw: 2.55, hd: 0.25 }, // long shelving run, x -8.45..-3.35
  { x: -8.6, z: 3.55, hw: 0.25, hd: 0.98 }, // return leg, z 2.57..4.53
  { x: -1.2, z: 4.2, hw: 0.82, hd: 0.46 }, // gift display table
  { x: -2.55, z: 2.7, hw: 0.4, hd: 0.4 }, // postcard spinner
];

function giftSignTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#23302a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d4af5a';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#f7f3ea';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LOFT BOUTIQUE · GIFTS', 256, 60);
  ctx.fillStyle = '#d4af5a';
  ctx.font = '600 21px sans-serif';
  ctx.fillText('HOTEL SOUVENIRS · POSTCARDS · SMALL GIFTS', 256, 96);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** One glazed shelf bay inside the gift run. */
function buildGiftShelfBay(
  group: THREE.Group,
  x: number,
  z: number,
  width: number,
  rotY: number,
  wood: THREE.Material,
  brass: THREE.Material,
  glow: THREE.Material
) {
  const bay = new THREE.Group();
  bay.position.set(x, 0, z);
  bay.rotation.y = rotY;

  const back = new THREE.Mesh(new THREE.BoxGeometry(width, 2.0, 0.06), wood);
  back.position.set(0, 1.0, 0.24);
  bay.add(back);
  for (const sx of [-1, 1]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.0, 0.5), wood);
    upright.position.set((sx * width) / 2, 1.0, 0);
    bay.add(upright);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, 0.5), wood);
  top.position.set(0, 2.0, 0);
  bay.add(top);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.5), wood);
  plinth.position.set(0, 0.09, 0);
  bay.add(plinth);

  const shelfYs = [0.5, 0.88, 1.26, 1.64];
  for (const sy of shelfYs) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.05, 0.46), wood);
    shelf.position.set(0, sy, 0);
    shelf.receiveShadow = true;
    bay.add(shelf);
    // Hidden strip light under each shelf, so the merchandise reads at night.
    const strip = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, 0.03, 0.05), glow);
    strip.position.set(0, sy - 0.04, -0.14);
    bay.add(strip);
    // A brass price rail along the front edge of every shelf.
    const rail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.02, 0.02), brass);
    rail.position.set(0, sy + 0.03, 0.23);
    bay.add(rail);
  }
  group.add(bay);
  return bay;
}

/** Mugs, candles and globes arranged along one shelf. */
function stockShelf(
  bay: THREE.Group,
  width: number,
  y: number,
  seed: number,
  materials: {
    ceramic: THREE.Material[];
    wax: THREE.Material;
    globe: THREE.Material;
    globeBase: THREE.Material;
    glass: THREE.Material;
  }
) {
  const count = Math.max(3, Math.floor(width / 0.55));
  for (let i = 0; i < count; i += 1) {
    const localX = -width / 2 + 0.36 + (i / Math.max(1, count - 1)) * (width - 0.72);
    const kind = (i + seed) % 3;
    if (kind === 0) {
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.075, 0.16, 14, 1, true),
        materials.ceramic[(i + seed) % materials.ceramic.length]
      );
      mug.position.set(localX, y + 0.1, 0);
      bay.add(mug);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12), materials.ceramic[(i + seed) % materials.ceramic.length]);
      handle.position.set(localX + 0.085, y + 0.11, 0);
      handle.rotation.y = Math.PI / 2;
      bay.add(handle);
    } else if (kind === 1) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.17, 12), materials.glass);
      jar.position.set(localX, y + 0.1, 0);
      bay.add(jar);
      const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.14, 12), materials.wax);
      wax.position.set(localX, y + 0.09, 0);
      bay.add(wax);
      const wick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6),
        new THREE.MeshStandardMaterial({ color: 0x2b241f, roughness: 0.9 })
      );
      wick.position.set(localX, y + 0.17, 0);
      bay.add(wick);
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.06, 14), materials.globeBase);
      base.position.set(localX, y + 0.05, 0);
      bay.add(base);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), materials.globe);
      globe.position.set(localX, y + 0.16, 0);
      bay.add(globe);
    }
  }
}

export function buildHotelBoutique(maxAnisotropy: number): BoutiqueHandles {
  const store = buildClothingStore(maxAnisotropy, {
    label: 'THE LOFT BOUTIQUE',
    sub: 'GIFTS · CLOTHING · HOTEL ATRIUM',
    saleLabel: 'HOTEL GUEST OFFER',
    saleSub: 'ASK AT THE COUNTER',
  });

  const wood = new THREE.MeshStandardMaterial({ color: 0x4b3120, roughness: 0.46 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.24, metalness: 0.85 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.78 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xfff1d2, emissive: 0xffd99a, emissiveIntensity: 1.15 });
  const ceramic = [
    new THREE.MeshStandardMaterial({ color: 0x2f5d4d, roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ color: 0xd8c9b4, roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ color: 0x785874, roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ color: 0x9e5440, roughness: 0.5 }),
  ];
  const wax = new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.85 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xdff2ff, roughness: 0.08, transparent: true, opacity: 0.55 });
  const globeMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe6ff, roughness: 0.05, transparent: true, opacity: 0.5 });
  const globeBase = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.4, metalness: 0.5 });

  const giftGroup = new THREE.Group();
  giftGroup.name = 'loft-boutique-gifts';

  // Long run facing the shop floor, plus a return leg at the west end.
  const bays = [-7.55, -5.9, -4.25];
  for (let i = 0; i < bays.length; i += 1) {
    const bay = buildGiftShelfBay(giftGroup, bays[i], 4.5, 1.55, 0, wood, brass, glow);
    stockShelf(bay, 1.55, 0.5, i, { ceramic, wax, globe: globeMat, globeBase, glass });
    stockShelf(bay, 1.55, 0.88, i + 1, { ceramic, wax, globe: globeMat, globeBase, glass });
    stockShelf(bay, 1.55, 1.26, i + 2, { ceramic, wax, globe: globeMat, globeBase, glass });
  }
  const returnBay = buildGiftShelfBay(giftGroup, -8.6, 3.55, 1.9, Math.PI / 2, wood, brass, glow);
  stockShelf(returnBay, 1.9, 0.5, 0, { ceramic, wax, globe: globeMat, globeBase, glass });
  stockShelf(returnBay, 1.9, 0.88, 2, { ceramic, wax, globe: globeMat, globeBase, glass });
  stockShelf(returnBay, 1.9, 1.26, 1, { ceramic, wax, globe: globeMat, globeBase, glass });

  // Gift display table: wrapped boxes, a plush bear and a card stand.
  const table = new THREE.Group();
  table.position.set(-1.2, 0, 4.2);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.9), wood);
  top.position.y = 0.84;
  table.add(top);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.82, 0.78), new THREE.MeshStandardMaterial({ color: 0x2f3b34, roughness: 0.72 }));
  skirt.position.y = 0.41;
  table.add(skirt);
  const wrapColors = [0x9e5440, 0x2f5d4d, 0xc7b08e, 0x39465c];
  for (let i = 0; i < 4; i += 1) {
    const size = 0.24 + (i % 2) * 0.07;
    const gift = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, size),
      new THREE.MeshStandardMaterial({ color: wrapColors[i], roughness: 0.62 })
    );
    gift.position.set(-0.56 + i * 0.24, 0.92 + size / 2, 0.16 - (i % 2) * 0.2);
    gift.rotation.y = (i * 0.4) % 1.1;
    table.add(gift);
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(size + 0.01, 0.028, size * 0.16), brass);
    ribbon.position.copy(gift.position);
    ribbon.position.y += 0.005;
    ribbon.rotation.y = gift.rotation.y;
    table.add(ribbon);
  }
  const bearMat = new THREE.MeshStandardMaterial({ color: 0xa9793f, roughness: 0.9 });
  const bear = new THREE.Group();
  bear.position.set(0.36, 0.88, -0.06);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), bearMat);
  body.position.y = 0.13;
  bear.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), bearMat);
  head.position.y = 0.31;
  bear.add(head);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), bearMat);
    ear.position.set(sx * 0.06, 0.38, 0);
    bear.add(ear);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), bearMat);
    paw.position.set(sx * 0.11, 0.16, 0.03);
    bear.add(paw);
  }
  const muzzle = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xd9c4a3, roughness: 0.9 })
  );
  muzzle.position.set(0, 0.29, 0.075);
  bear.add(muzzle);
  table.add(bear);
  const tote = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.08), cream);
  tote.position.set(0.6, 1.03, 0.2);
  tote.rotation.y = -0.35;
  table.add(tote);
  giftGroup.add(table);

  // Card spinner beside the table.
  const spinner = new THREE.Group();
  spinner.position.set(-2.55, 0, 2.7);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), brass);
  post.position.y = 0.75;
  spinner.add(post);
  for (const sy of [0.55, 0.85, 1.15, 1.45]) {
    for (let k = 0; k < 4; k += 1) {
      const angle = (k / 4) * Math.PI * 2;
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.22, 0.012),
        new THREE.MeshStandardMaterial({ color: wrapColors[(k + Math.round(sy * 10)) % wrapColors.length], roughness: 0.8 })
      );
      card.position.set(Math.cos(angle) * 0.13, sy, Math.sin(angle) * 0.13);
      card.rotation.y = -angle;
      spinner.add(card);
    }
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 16), brass);
  base.position.y = 0.03;
  spinner.add(base);
  giftGroup.add(spinner);

  // Boutique gift signage over the shelving.
  const giftSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 0.78),
    new THREE.MeshBasicMaterial({ map: giftSignTexture(maxAnisotropy), transparent: true })
  );
  giftSign.position.set(-5.9, 2.5, 4.69);
  giftSign.rotation.y = Math.PI;
  giftGroup.add(giftSign);

  store.storeGroup.add(giftGroup);

  // The store owns its own collision; the gift fixtures add to it rather than
  // replacing it, so the clear route to the checkout stays exactly as it was.
  const storeWalkable = store.isWalkable;
  function isWalkable(x: number, z: number, radius = 0.28) {
    if (!storeWalkable(x, z, radius)) return false;
    for (const b of GIFT_BLOCKERS) {
      if (Math.abs(x - b.x) < b.hw + radius && Math.abs(z - b.z) < b.hd + radius) return false;
    }
    return true;
  }

  return {
    storeGroup: store.storeGroup,
    groundRaycastPlane: store.groundRaycastPlane,
    entrancePos: { x: store.entrancePos.x, z: store.entrancePos.z },
    checkoutPos: { x: store.checkoutPos.x, z: store.checkoutPos.z },
    fittingPos: { x: store.fittingPos.x, z: store.fittingPos.z },
    mirrorPos: { x: store.mirrorPos.x, z: store.mirrorPos.z },
    giftPos: { x: -5.9, z: 3.72 },
    updateStore: store.updateStore,
    isWalkable,
    setWallCutaway: store.setWallCutaway,
  };
}
