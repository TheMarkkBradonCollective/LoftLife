import {
  createShellAssetLedger,
  planShellLoading,
} from '../../../shared/meridian-coordinates.mjs';
import type { ShellDesignInput, ShellGeometryUnit } from './resortBuilding';
import type { ShellGeometryUnitHandle } from './types';

/**
 * Shell-level geometry loading for one Meridian interior.
 *
 * The builder hands over one `ShellGeometryUnit` per room. This manager decides
 * which of those units are attached to the level for the player's current
 * position, and it loads and unloads them as individual rooms:
 *
 *   load   → build the room from its design, attach its group and re-register
 *            its collision, seats and interaction anchors;
 *   unload → detach the group, release its entries and dispose only the
 *            geometry and materials that room owns;
 *   rebuild→ clear and rebuild that room alone, in place, from a new design.
 *
 * Shared structure — floor plates, perimeter walls, plate ceilings, concourse
 * furniture, lifts, stairs — is not in a shell unit and is never touched here.
 *
 * The distance plan is rectangular and hysteretic (see
 * `planShellLoading`), so a room at the edge does not load and unload every
 * frame. On a phone the radii shrink to keep the resident set small. The
 * focused room and all circulation units stay loaded, so a doorway never opens
 * onto a hole.
 */
export interface ShellGeometryManager {
  /** Plan and apply the load set around a world-space (level-local) point. */
  setFocus(x: number, z: number, options?: { force?: boolean }): ShellLoadResult;
  /** Load one unit now, wherever the player is. */
  load(id: string): boolean;
  /** Unload one unit and dispose its geometry. */
  unload(id: string): boolean;
  /** Rebuild one unit from a design. Returns false when unknown. */
  rebuild(id: string, design?: ShellDesignInput | null): boolean;
  /** Replace the design set and rebuild only the loaded rooms that changed. */
  setDesigns(designs: Record<string, ShellDesignInput | null>): string[];
  /** Current design for a unit, if any. */
  designFor(id: string): ShellDesignInput | null;
  /** Show one non-circulation room unit and hide the rest of its parent interior. */
  isolate(id: string | null, keepVisible?: import('three').Object3D[]): boolean;
  loadedIds(): string[];
  unitIds(): string[];
  /** The live group of one unit, for the design studio's picking. */
  group(id: string): import('three').Group | null;
  stats(): ShellGeometryStats;
  dispose(): void;
}

export interface ShellGeometryStats {
  units: number;
  loaded: number;
  alwaysLoaded: number;
  assets: number;
  sharedAssets: number;
  lastLoaded: number;
  lastUnloaded: number;
  focus: { x: number; z: number } | null;
}

export interface ShellLoadResult {
  load: string[];
  unload: string[];
  keep: string[];
}

export interface ShellGeometryOptions {
  /** Master-plan level number (B1 is 0). */
  level: number;
  /** Geometry units from the interior builder. */
  units: Map<string, ShellGeometryUnitHandle>;
  /** Persisted designs keyed by shell id or geometry unit id. */
  designs?: Record<string, ShellDesignInput | null>;
  /** Load radius in metres; defaults to 36 (24 on a phone). */
  radius?: number;
  /** Unload radius; defaults to radius + 12. */
  unloadRadius?: number;
  /** Extra unit ids that must always stay loaded (e.g. the room you are in). */
  always?: string[];
  /** Phones keep fewer rooms resident. */
  mobile?: boolean;
}

const DESIGN_ASSET_KEYS = ['floor', 'wall', 'ceiling'] as const;

function designAssetIds(design: ShellDesignInput | null): string[] {
  if (!design) return [];
  const ids: string[] = [];
  for (const key of DESIGN_ASSET_KEYS) {
    const value = design.materials?.[key];
    if (value) ids.push(`finish:${key}:${value}`);
  }
  if (design.lighting?.mood) ids.push(`light:${design.lighting.mood}`);
  for (const feature of design.features ?? []) ids.push(`feature:${feature}`);
  return ids;
}

export function createShellGeometryManager(options: ShellGeometryOptions): ShellGeometryManager {
  const units = options.units;
  const designs = { ...(options.designs ?? {}) };
  let radius = options.radius ?? (options.mobile ? 24 : 36);
  let unloadRadius = options.unloadRadius ?? radius + (options.mobile ? 8 : 12);
  if (unloadRadius < radius) unloadRadius = radius;
  const always = new Set(options.always ?? []);
  let isolatedUnitId: string | null = null;
  let isolationParent: import('three').Object3D | null = null;
  const isolationVisibility = new Map<import('three').Object3D, boolean>();
  let isolationKeepVisible = new Set<import('three').Object3D>();

  const restoreIsolation = () => {
    if (isolationParent) {
      for (const child of isolationParent.children) {
        child.visible = isolationVisibility.get(child) ?? true;
      }
    }
    isolationParent = null;
    isolationVisibility.clear();
    isolationKeepVisible.clear();
  };

  const applyIsolation = (): boolean => {
    if (!isolatedUnitId) return false;
    const unit = units.get(isolatedUnitId);
    if (!unit) return false;
    if (!unit.attached) doLoad(isolatedUnitId);
    const parent = unit.group.parent;
    if (!parent) return false;
    if (isolationParent !== parent) {
      restoreIsolation();
      isolationParent = parent;
    }
    for (const child of parent.children) {
      if (!isolationVisibility.has(child)) isolationVisibility.set(child, child.visible);
      child.visible = child === unit.group || isolationKeepVisible.has(child);
    }
    unit.group.visible = true;
    return true;
  };

  // Assets are booked through the shared ledger so a finish used by several
  // rooms is acquired once and released only by its last user.
  const ledger = createShellAssetLedger();
  const heldAssets = new Map<string, string[]>();
  let lastLoaded = 0;
  let lastUnloaded = 0;
  let focus: { x: number; z: number } | null = null;
  let lastPlanKey = '';

  const designFor = (unitId: string): ShellDesignInput | null => {
    const unit = units.get(unitId);
    if (!unit) return null;
    if (unitId in designs) return designs[unitId];
    for (const shellId of unit.shellIds ?? []) {
      if (shellId in designs) return designs[shellId];
    }
    return null;
  };

  const acquireDesign = (unitId: string) => {
    const ids = designAssetIds(designFor(unitId));
    for (const id of ids) ledger.acquire(unitId, id);
    heldAssets.set(unitId, ids);
  };
  const releaseDesign = (unitId: string) => {
    ledger.releaseUnit(unitId);
    heldAssets.delete(unitId);
  };

  const loadedIds = () =>
    [...units.values()].filter((unit) => unit.attached).map((unit) => unit.id);

  const doLoad = (unitId: string): boolean => {
    const unit = units.get(unitId) as ShellGeometryUnit | undefined;
    if (!unit || unit.attached) return false;
    acquireDesign(unitId);
    unit.build(designFor(unitId));
    unit.attach();
    lastLoaded += 1;
    return true;
  };

  const doUnload = (unitId: string): boolean => {
    const unit = units.get(unitId);
    if (!unit || !unit.attached) return false;
    unit.detach();
    unit.dispose();
    releaseDesign(unitId);
    lastUnloaded += 1;
    return true;
  };

  const setFocus = (x: number, z: number, focusOptions?: { force?: boolean }) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { load: [], unload: [], keep: [] };
    const moved = !focus || Math.hypot(x - focus.x, z - focus.z) >= 2;
    if (!moved && !focusOptions?.force) return { load: [], unload: [], keep: [] };
    focus = { x, z };

    const plan = planShellLoading({
      level: options.level,
      focus,
      loaded: loadedIds(),
      radius,
      unloadRadius,
      always: [...always, ...[...units.values()].filter((unit) => unit.alwaysLoaded).map((unit) => unit.id)],
    });
    const planKey = `${plan.load.join(',')}|${plan.unload.join(',')}`;
    if (planKey === lastPlanKey && !focusOptions?.force) {
      // The plan has not changed even though the player moved a little.
      return { load: [], unload: [], keep: plan.keep };
    }
    lastPlanKey = planKey;

    // Unload first so a phone frees memory before it builds anything new.
    const unloaded = plan.unload.filter((id) => doUnload(id));
    const loaded = plan.load.filter((id) => doLoad(id));
    if (isolatedUnitId) applyIsolation();
    return { load: loaded, unload: unloaded, keep: plan.keep };
  };

  const dispose = () => {
    if (isolatedUnitId) always.delete(isolatedUnitId);
    isolatedUnitId = null;
    restoreIsolation();
    for (const unit of units.values()) {
      if (unit.attached) unit.detach();
      unit.dispose();
    }
    for (const unitId of [...heldAssets.keys()]) releaseDesign(unitId);
    units.clear();
    focus = null;
    lastPlanKey = '';
  };

  return {
    setFocus,
    load(id) {
      return doLoad(id);
    },
    unload(id) {
      // Circulation is structure; it never unloads by request.
      const unit = units.get(id);
      if (unit?.alwaysLoaded) return false;
      return doUnload(id);
    },
    rebuild(id, design) {
      const unit = units.get(id) as ShellGeometryUnit | undefined;
      if (!unit) return false;
      if (design !== undefined) designs[id] = design;
      releaseDesign(id);
      acquireDesign(id);
      unit.build(designFor(id));
      if (!unit.attached) unit.attach();
      unit.group.visible = true;
      if (isolatedUnitId) applyIsolation();
      return true;
    },
    setDesigns(next) {
      const changed: string[] = [];
      for (const [id, design] of Object.entries(next ?? {})) {
        const previous = JSON.stringify(designs[id] ?? null);
        designs[id] = design;
        if (JSON.stringify(design ?? null) === previous) continue;
        const unit = units.get(id) as ShellGeometryUnit | undefined;
        if (!unit) {
          // A design keyed by a shell id that shares a unit (a cabana) still
          // resolves through designFor when that unit loads.
          continue;
        }
        if (unit.attached) {
          releaseDesign(id);
          acquireDesign(id);
          unit.build(designFor(id));
          changed.push(id);
        }
      }
      if (isolatedUnitId) applyIsolation();
      return changed;
    },
    designFor,
    isolate(id, keepVisible = []) {
      if (!id) {
        if (isolatedUnitId) always.delete(isolatedUnitId);
        isolatedUnitId = null;
        restoreIsolation();
        return true;
      }
      if (!units.has(id)) return false;
      if (isolatedUnitId !== id) {
        if (isolatedUnitId) always.delete(isolatedUnitId);
        restoreIsolation();
        isolatedUnitId = id;
        always.add(id);
      }
      isolationKeepVisible = new Set(keepVisible);
      if (!units.get(id)?.attached) doLoad(id);
      return applyIsolation();
    },
    loadedIds,
    unitIds: () => [...units.keys()],
    group(id) {
      return units.get(String(id))?.group ?? null;
    },
    stats() {
      const all = [...units.values()];
      const assets = ledger.stats();
      return {
        units: all.length,
        loaded: all.filter((unit) => unit.attached).length,
        alwaysLoaded: all.filter((unit) => unit.alwaysLoaded).length,
        assets: assets.assets,
        sharedAssets: assets.hits,
        lastLoaded,
        lastUnloaded,
        focus,
      };
    },
    dispose,
  };
}
