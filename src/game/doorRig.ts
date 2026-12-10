import * as THREE from 'three';

/**
 * One reusable physical door, shared by every interior.
 *
 * The rig owns the frame, the hinged leaf, the handle and an optional keypad
 * indicator; the caller owns identity, permissions and collision. A door's
 * visual state is driven entirely by the authoritative record passed to
 * `setState`, and the animation eases toward it so remote players see the same
 * opening and closing a local player does.
 */

export type DoorStyle = 'suite' | 'bathroom' | 'amenity' | 'housekeeping';

export interface DoorRigOptions {
  id: string;
  /** Clear opening width, metres. Defaults follow the real architectural spec. */
  width?: number;
  height?: number;
  style?: DoorStyle;
  hinge?: 'left' | 'right';
  /** +1 opens toward local +Z, -1 toward local -Z. */
  swing?: 1 | -1;
  label?: string;
  frameColor?: number;
  leafColor?: number;
  keypad?: boolean;
  /** Doors the player can interact with; false for purely decorative leaves. */
  interactive?: boolean;
}

export interface DoorRig {
  id: string;
  style: DoorStyle;
  group: THREE.Group;
  leafPivot: THREE.Group;
  width: number;
  height: number;
  /** World-space point the player stands near, refreshed by `setInteractionPoint`. */
  interaction: { x: number; z: number; range: number };
  setId: (id: string) => void;
  setState: (open: boolean, locked: boolean, instant?: boolean) => void;
  setInteractionPoint: (x: number, z: number, range?: number) => void;
  setHighlighted: (on: boolean) => void;
  isOpen: () => boolean;
  isLocked: () => boolean;
  update: (delta: number) => void;
  dispose: () => void;
}

const STYLE_SPEC: Record<
  DoorStyle,
  { width: number; height: number; leaf: number; frame: number; opening: number }
> = {
  suite: { width: 0.9, height: 2.1, leaf: 0x5c3a24, frame: 0x262932, opening: 1.28 },
  bathroom: { width: 0.9, height: 2.05, leaf: 0xece6dc, frame: 0xd6cec1, opening: 1.42 },
  amenity: { width: 1.6, height: 2.6, leaf: 0x4b3120, frame: 0x2a2d34, opening: 1.5 },
  housekeeping: { width: 0.95, height: 2.15, leaf: 0x6b6f75, frame: 0x2a2d34, opening: 1.2 },
};

export function createDoorRig(options: DoorRigOptions): DoorRig {
  const style = options.style ?? 'suite';
  const spec = STYLE_SPEC[style];
  const width = options.width ?? spec.width;
  const height = options.height ?? spec.height;
  const hinge = options.hinge ?? 'left';
  const swing = options.swing ?? 1;
  const interactive = options.interactive !== false;
  const group = new THREE.Group();
  group.name = `door:${options.id}`;
  group.userData.doorId = options.id;
  group.userData.doorStyle = style;

  const frameMat = new THREE.MeshStandardMaterial({
    color: options.frameColor ?? spec.frame,
    roughness: 0.4,
    metalness: 0.45,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: options.leafColor ?? spec.leaf,
    roughness: 0.44,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd8b45a,
    roughness: 0.24,
    metalness: 0.88,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: (options.leafColor ?? spec.leaf) === 0xece6dc ? 0xf6f2ea : 0x4a2f1d,
    roughness: 0.52,
    metalness: 0.03,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x39ff14,
    emissive: 0x39ff14,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  // Frame: real jambs and a head, so a doorway reads as constructed rather
  // than as a hole in a wall.
  const jamb = 0.07;
  for (const side of [-1, 1] as const) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(jamb, height, 0.19), frameMat);
    post.position.set(side * (width / 2 + jamb / 2), height / 2, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(width + jamb * 2, jamb, 0.19),
    frameMat
  );
  head.position.set(0, height + jamb / 2, 0);
  group.add(head);

  // Threshold strip keeps the floor edge finished and makes the doorway legible
  // from an isometric camera.
  const threshold = new THREE.Mesh(
    new THREE.BoxGeometry(width + jamb * 2, 0.019, 0.16),
    frameMat
  );
  threshold.position.set(0, 0.01, 0);
  threshold.receiveShadow = true;
  group.add(threshold);

  const leafPivot = new THREE.Group();
  const hingeX = hinge === 'left' ? -width / 2 + 0.012 : width / 2 - 0.012;
  leafPivot.position.set(hingeX, 0, 0);
  leafPivot.userData.doorPivot = true;
  group.add(leafPivot);

  const leafOffset = (hinge === 'left' ? 1 : -1) * (width / 2);
  const leafHeight = height - 0.035;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, leafHeight, 0.055), leafMat);
  leaf.position.set(leafOffset, leafHeight / 2 + 0.01, 0);
  leaf.castShadow = true;
  leaf.userData.doorLeaf = true;
  leafPivot.add(leaf);

  // Recessed panels on both faces, sized like a real hotel door.
  for (const face of [-1, 1] as const) {
    for (const [py, ph] of [
      [leafHeight * 0.68, leafHeight * 0.36],
      [leafHeight * 0.25, leafHeight * 0.3],
    ] as const) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.66, ph, 0.012),
        panelMat
      );
      panel.position.set(leafOffset, py, face * 0.033);
      leafPivot.add(panel);
    }
  }

  // Lever handle on both faces, near the free edge.
  const freeX = leafOffset + (hinge === 'left' ? 1 : -1) * (width / 2 - 0.09);
  for (const face of [-1, 1] as const) {
    const escutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.16, 0.03), brassMat);
    escutcheon.position.set(freeX, 1.04, face * 0.042);
    leafPivot.add(escutcheon);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.035), brassMat);
    lever.position.set(freeX - (hinge === 'left' ? 0.04 : -0.04), 1.05, face * 0.06);
    leafPivot.add(lever);
  }

  if (options.keypad) {
    const device = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.2, 0.11),
      new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.3, metalness: 0.75 })
    );
    device.position.set(width / 2 + 0.14, 1.16, 0.06);
    group.add(device);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.07), ledMat);
    led.position.set(width / 2 + 0.175, 1.22, 0.06);
    group.add(led);
  }

  // Door itself is raycastable; frame stays out of the hit set so a tap on the
  // wall around it never counts as a door tap.
  group.userData.isInteractiveDoor = interactive;

  let open = false;
  let locked = false;
  let targetAngle = 0;
  let currentAngle = 0;
  let highlighted = false;
  const openAngle = spec.opening * (hinge === 'left' ? 1 : -1) * swing;

  const setHighlighted = (on: boolean) => {
    if (highlighted === on) return;
    highlighted = on;
    leafMat.emissive.setHex(on ? 0x3a2c12 : 0x000000);
    leafMat.emissiveIntensity = on ? 0.55 : 0;
    frameMat.emissive.setHex(on ? 0x22180a : 0x000000);
    frameMat.emissiveIntensity = on ? 0.4 : 0;
  };

  const setState = (nextOpen: boolean, nextLocked: boolean, instant = false) => {
    open = nextOpen && !nextLocked;
    locked = nextLocked;
    targetAngle = open ? openAngle : 0;
    if (instant) {
      currentAngle = targetAngle;
      leafPivot.rotation.y = currentAngle;
    }
    const led = locked ? 0xd94040 : open ? 0x39ff14 : 0xf5c94a;
    ledMat.color.setHex(led);
    ledMat.emissive.setHex(led);
    group.userData.doorOpen = open;
    group.userData.doorLocked = locked;
  };

  setState(false, style === 'housekeeping');
  return {
    id: options.id,
    style,
    group,
    leafPivot,
    width,
    height,
    interaction: { x: 0, z: 0, range: style === 'suite' ? 3.2 : 2.6 },
    setId(id: string) {
      this.id = id;
      group.name = `door:${id}`;
      group.userData.doorId = id;
    },
    setState,
    setInteractionPoint(x: number, z: number, range?: number) {
      this.interaction.x = x;
      this.interaction.z = z;
      if (Number.isFinite(range)) this.interaction.range = Number(range);
    },
    setHighlighted,
    isOpen: () => open,
    isLocked: () => locked,
    update(delta: number) {
      const rate = 1 - Math.exp(-11 * Math.max(0, delta));
      currentAngle += (targetAngle - currentAngle) * rate;
      if (Math.abs(targetAngle - currentAngle) < 0.001) currentAngle = targetAngle;
      leafPivot.rotation.y = currentAngle;
    },
    dispose() {
      group.removeFromParent();
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      });
    },
  };
}

/**
 * True when a point would cross a closed leaf's threshold. The authority owns
 * permissions; this keeps the client's collision honest so a locked door is not
 * something a player can walk through.
 */
export function doorBlocksPoint(door: DoorRig, x: number, z: number, radius = 0.25): boolean {
  if (door.isOpen()) return false;
  const world = new THREE.Vector3();
  door.group.getWorldPosition(world);
  const dx = x - world.x;
  const dz = z - world.z;
  // Use the world rotation: hallway rigs are nested under a rotated wall group.
  const worldQuat = new THREE.Quaternion();
  door.group.getWorldQuaternion(worldQuat);
  const angle = new THREE.Euler().setFromQuaternion(worldQuat, 'YXZ').y;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  return Math.abs(localX) <= door.width / 2 + 0.1 && Math.abs(localZ) <= 0.3 + radius;
}

export function doorsBlockPoint(
  doors: readonly DoorRig[],
  x: number,
  z: number,
  radius = 0.25
): boolean {
  for (const door of doors) {
    if (doorBlocksPoint(door, x, z, radius)) return true;
  }
  return false;
}
