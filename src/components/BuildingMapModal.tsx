import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Building2,
  ChevronRight,
  Compass,
  Footprints,
  Layers,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MAP_ACCESS,
  mapFloor,
  mapFloors,
  mapFriendsForScene,
  mapLocationById,
  scenePoint,
  searchMapLocations,
} from '../../shared/building-map.mjs';
import {
  drawBuildingMap,
  hitTestBuildingMap,
  type MapScene,
  type MapTransform,
} from '../hud/buildingMapDraw';
import type { RemotePlayer } from '../net/realtime';

export interface MapTarget {
  id: string;
  kind: string;
  name: string;
  subtitle: string;
  level: number;
  floorLabel: string;
  spaceId: string | null;
  suiteNumber: string | null;
  access: string;
  score?: number;
}

export interface MapRouteView {
  ok: boolean;
  reason?: string | null;
  message?: string | null;
  level?: number;
  destinationPoint?: { x: number; z: number } | null;
  pointsByLevel?: Record<number, { x: number; z: number }[]>;
  steps?: { kind: string; level?: number; label: string }[];
  distance?: number;
  usesElevator?: boolean;
  usesStairs?: boolean;
  target?: { name?: string } | null;
}

interface BuildingMapModalProps {
  open: boolean;
  /** Map scene for the player's real location. */
  scene: MapScene;
  currentLevel: number;
  currentLocation: string;
  playerPoseRef: React.MutableRefObject<{ x: number; z: number; yaw: number }>;
  suiteNumber?: string | null;
  permissions: {
    suiteNumber?: string | null;
    guestRoomNumber?: string | null;
    allowedSuites?: string[];
    unlockedRooms?: string[];
    staff?: boolean;
  };
  remotePlayers?: RemotePlayer[];
  target: MapTarget | null;
  route: MapRouteView | null;
  shareDestination: boolean;
  onToggleShareDestination: () => void;
  onNavigate: (target: MapTarget) => void;
  onCancelNavigation: () => void;
  onTravelToLevel?: (level: number) => void;
  onOpenDirectory?: () => void;
  onClose: () => void;
}

const KIND_LABEL: Record<string, string> = {
  suite: 'Private suite',
  core: 'Lift / stair',
  floor: 'Floor',
  space: 'Public area',
  amenity: 'Amenity',
  service: 'Staff only',
  outdoor: 'Outdoor',
  circulation: 'Circulation',
};

const ACCESS_LABEL: Record<string, string> = {
  private: 'Private',
  staff: 'Staff only',
  public: 'Public',
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function floorScene(level: number): MapScene | null {
  const floor = mapFloor(level);
  if (!floor) return null;
  return {
    ...(floor as unknown as MapScene),
    kind: 'floor',
    label: floor.name,
    offset: { x: 0, z: 0 },
  } as MapScene;
}

function floorBadge(level: number) {
  if (level === 1) return 'L';
  return String(level);
}

function sceneName(scene: MapScene, location: string) {
  if (scene.kind === 'suite') return `Suite ${scene.suiteNumber ?? ''}`.trim();
  if (scene.kind === 'interior') return scene.label;
  if (location === 'hallway') return `Suite Gallery ${scene.level}`;
  return scene.label;
}

function accessIcon(access: string) {
  if (access === MAP_ACCESS.private) return <Lock className="h-3 w-3" />;
  if (access === MAP_ACCESS.staff) return <ShieldCheck className="h-3 w-3" />;
  return <MapPin className="h-3 w-3" />;
}

export const BuildingMapModal: React.FC<BuildingMapModalProps> = ({
  open,
  scene,
  currentLevel,
  currentLocation,
  playerPoseRef,
  suiteNumber,
  permissions,
  remotePlayers = [],
  target,
  route,
  shareDestination,
  onToggleShareDestination,
  onNavigate,
  onCancelNavigation,
  onTravelToLevel,
  onOpenDirectory,
  onClose,
}) => {
  const [viewLevel, setViewLevel] = useState(currentLevel);
  const [viewScene, setViewScene] = useState<MapScene>(scene);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<MapTarget | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const friendRoutes = useMemo(
    () =>
      mapFriendsForScene(viewScene, remotePlayers as never[], {
        viewerSuite: suiteNumber ?? undefined,
      }).filter((friend) => friend.sharedDestination),
    [viewScene, remotePlayers, suiteNumber]
  );
  const [pan, setPan] = useState({ x: 0, z: 0 });
  const [size, setSize] = useState({ width: 640, height: 420 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef<MapTransform | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, panX: 0, panZ: 0, pinch: 0 });

  const floors = useMemo(() => mapFloors(), []);
  const results = useMemo(() => (query.trim() ? (searchMapLocations(query) as MapTarget[]) : []), [query]);
  const activeTarget = preview ?? target;

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, z: 0 });
  }, []);

  const showScene = useCallback((next: MapScene) => {
    setViewScene(next);
    setViewLevel(next.level);
    setSelectedSpaceId(null);
    setPreview(null);
    resetView();
  }, [resetView]);

  useEffect(() => {
    if (!open) return;
    setViewLevel(currentLevel);
    setViewScene(scene);
    setQuery('');
    setPreview(null);
    setSelectedSpaceId(null);
    resetView();
  }, [open, currentLevel, scene, resetView]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const frame = frameRef.current;
    if (!frame) return;
    const update = () => {
      const rect = frame.getBoundingClientRect();
      setSize({
        width: Math.max(240, Math.round(rect.width)),
        height: Math.max(220, Math.round(rect.height)),
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [open]);

  // Draw loop. The player pose is a live ref, so the marker follows the real
  // position even though the modal itself does not re-render every frame.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    const draw = () => {
      const ratio = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      const cssWidth = size.width;
      const cssHeight = size.height;
      if (canvas.width !== Math.round(cssWidth * ratio) || canvas.height !== Math.round(cssHeight * ratio)) {
        canvas.width = Math.round(cssWidth * ratio);
        canvas.height = Math.round(cssHeight * ratio);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;
      }
      const pose = playerPoseRef.current;
      const sameFloorPlan =
        viewScene.kind === 'floor' && scene.kind === 'floor' && viewScene.level === scene.level;
      const player = viewScene.id === scene.id
        ? scenePoint(viewScene, pose)
        : sameFloorPlan
          ? scenePoint(scene, pose)
          : null;
      const friends = mapFriendsForScene(viewScene, remotePlayers as never[], {
        viewerSuite: suiteNumber ?? undefined,
      });
      const routeMatches = Boolean(target && activeTarget && target.id === activeTarget.id);
      transformRef.current = drawBuildingMap(ctx, cssWidth, cssHeight, {
        scene: viewScene,
        mode: 'full',
        zoom,
        pan,
        pixelRatio: ratio,
        player: player ? { x: player.x, z: player.z, yaw: pose.yaw } : null,
        destination:
          activeTarget && activeTarget.level === viewScene.level
            ? routeMatches && route?.ok && route.destinationPoint
              ? route.destinationPoint
              : targetCentre(viewScene, activeTarget)
            : null,
        route: routeMatches && activeTarget && activeTarget.level === viewScene.level ? route : null,
        friends: friends.map((friend) => ({
          id: friend.id,
          x: friend.x,
          z: friend.z,
          yaw: friend.yaw,
          label: friend.handle,
        })),
        selectedSpaceId,
        selectedSuiteNumber: activeTarget?.suiteNumber ?? null,
        showGrid: true,
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [
    open,
    size,
    viewScene,
    scene,
    zoom,
    pan,
    activeTarget,
    route,
    remotePlayers,
    suiteNumber,
    selectedSpaceId,
    playerPoseRef,
  ]);

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0014);
      setZoom((value) => clamp(value * factor, 0.6, 7));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [open]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    canvas.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 1) {
      dragRef.current = {
        active: true,
        moved: false,
        startX: event.clientX,
        startY: event.clientY,
        panX: pan.x,
        panZ: pan.z,
        pinch: 0,
      };
    } else if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      dragRef.current.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      dragRef.current.moved = true;
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const points = pointersRef.current;
    if (!points.has(event.pointerId)) return;
    points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (points.size >= 2) {
      const [a, b] = [...points.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (dragRef.current.pinch > 0) {
        const factor = distance / dragRef.current.pinch;
        setZoom((value) => clamp(value * factor, 0.6, 7));
      }
      dragRef.current.pinch = distance;
      return;
    }
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
    setPan({ x: dragRef.current.panX + dx, z: dragRef.current.panZ + dy });
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    canvas.releasePointerCapture?.(event.pointerId);
    const wasDrag = dragRef.current.moved;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size > 0) return;
    dragRef.current.active = false;
    dragRef.current.pinch = 0;
    if (wasDrag) return;
    const transform = transformRef.current;
    if (!transform) return;
    const rect = canvas.getBoundingClientRect();
    const space = hitTestBuildingMap(
      transform,
      viewScene,
      event.clientX - rect.left,
      event.clientY - rect.top
    );
    if (!space) {
      setSelectedSpaceId(null);
      return;
    }
    setSelectedSpaceId(space.id);
    const result: MapTarget = {
      id: space.suiteNumber ? `suite:${space.suiteNumber}` : space.id,
      kind: space.suiteNumber ? 'suite' : space.kind,
      name: space.suiteNumber ? `Suite ${space.suiteNumber}` : space.name,
      subtitle: `Level ${viewScene.level} · ${KIND_LABEL[space.kind] ?? space.kind}`,
      level: viewScene.level,
      floorLabel: `Level ${viewScene.level}`,
      spaceId: space.id,
      suiteNumber: space.suiteNumber ?? null,
      access: space.access ?? MAP_ACCESS.public,
    };
    setPreview(result);
  };

  const selectResult = (result: MapTarget) => {
    setPreview(result);
    setQuery('');
    setSelectedSpaceId(result.spaceId);
    const next = floorScene(result.level);
    if (next) {
      setViewScene(next);
      setViewLevel(result.level);
      setZoom(1);
      setPan({ x: 0, z: 0 });
    }
  };

  const chooseFloor = (level: number) => {
    setPreview(null);
    setSelectedSpaceId(null);
    const next = floorScene(level);
    if (next) showScene(next);
  };

  if (!open) return null;

  const onCurrentScene =
    viewScene.id === scene.id ||
    (viewScene.kind === 'floor' && scene.kind === 'floor' && viewScene.level === scene.level);
  const routeOk = Boolean(route?.ok);
  const navActive = Boolean(target && routeOk);
  const steps = route?.steps ?? [];
  const selected = activeTarget;
  const selectedBlocked = Boolean(selected && target?.id === selected.id && route && !route.ok);
  const currentHere = viewLevel === currentLevel;

  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close building map"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative flex h-[95dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--ll-line)] bg-[var(--ll-night)] text-[var(--ll-cream)] shadow-[var(--ll-shadow)] sm:h-[92dvh] sm:max-w-6xl sm:rounded-2xl">
        <header className="flex items-center gap-3 border-b border-white/10 bg-[var(--ll-panel)] px-3 py-2.5 sm:px-5 sm:py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--ll-lamp)]/30 bg-[var(--ll-lamp)]/10">
            <Compass className="h-5 w-5 text-[var(--ll-lamp)]" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-bold leading-tight text-white sm:text-base">
              Building map
            </h2>
            <p className="truncate text-[10px] text-slate-400 sm:text-[11px]">
              {sceneName(scene, currentLocation)} · Level {currentLevel}
              {target && routeOk ? ` · Navigating to ${target.name}` : ''}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {onOpenDirectory && (
              <button
                type="button"
                onClick={onOpenDirectory}
                className="hidden min-h-[38px] items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.1] sm:inline-flex"
              >
                <Layers className="h-4 w-4" /> Plans
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close building map"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Floor rail */}
          <nav
            aria-label="Building levels"
            className="shrink-0 border-b border-white/10 bg-[#0b0f0d] p-2 lg:w-[170px] lg:border-b-0 lg:border-r"
          >
            <div className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
              {[...floors].reverse().map((floor) => {
                const active = viewLevel === floor.level;
                const here = currentLevel === floor.level;
                return (
                  <button
                    key={floor.level}
                    type="button"
                    aria-current={active}
                    onClick={() => chooseFloor(floor.level)}
                    className={`flex min-w-[116px] shrink-0 items-center gap-2 rounded-lg border px-2 py-2 text-left transition-colors lg:min-w-0 ${
                      active
                        ? 'border-[var(--ll-lamp)]/60 bg-[var(--ll-lamp)]/12'
                        : 'border-transparent bg-white/[0.03] hover:bg-white/[0.07]'
                    }`}
                  >
                    <span
                      className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono-tabular text-[12px] font-bold ${
                        active
                          ? 'bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)]'
                          : 'bg-white/8 text-[var(--ll-lamp)]'
                      }`}
                    >
                      {floorBadge(floor.level)}
                      {here && (
                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-[#0b0f0d] bg-emerald-400" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] font-semibold text-slate-100">
                        {floor.shortName}
                      </span>
                      <span className="block truncate text-[9px] text-slate-500">
                        {here ? 'You are here' : floor.level === 9 ? 'Pool & cabanas' : `${floor.suites} suites`}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 hidden rounded-lg border border-white/10 bg-white/[0.03] p-2 lg:block">
              <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">Legend</div>
              <ul className="mt-1.5 space-y-1 text-[10px] text-slate-400">
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-[var(--ll-lamp)]/50 bg-[var(--ll-lamp)]/20" />
                  Amenity
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-white/20 bg-white/[0.06]" />
                  Circulation
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-amber-500/40 bg-amber-900/20" />
                  Private suite
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm border border-[var(--ll-lamp)]/60 bg-[var(--ll-lamp)]/10" />
                  Lift / stair
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> You
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-300" /> Nearby players
                </li>
              </ul>
            </div>
          </nav>

          {/* Map */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1 items-stretch justify-center overflow-hidden bg-[#080b08] p-2 sm:p-3">
              <div
                ref={frameRef}
                className="relative h-[40vh] min-h-[240px] w-full overflow-hidden rounded-lg border border-white/15 bg-[#0b0f0c] sm:h-[45vh] lg:h-auto"
              >
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="absolute inset-0 h-full w-full touch-none select-none"
                  role="img"
                  aria-label={`Building map for level ${viewLevel}`}
                />
                <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-[var(--ll-lamp)]/40 bg-black/55 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-[var(--ll-lamp)] backdrop-blur">
                    {viewLevel === 1 ? 'Lobby' : `Level ${viewLevel}`}
                  </span>
                  {currentHere && (
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-400/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-emerald-300 backdrop-blur">
                      Current floor
                    </span>
                  )}
                  {onCurrentScene && (
                    <span className="rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[9px] font-semibold text-slate-200 backdrop-blur">
                      Your location
                    </span>
                  )}
                </div>
                <div className="pointer-events-none absolute right-2 top-2 flex flex-col gap-1">
                  <div className="pointer-events-auto flex flex-col overflow-hidden rounded-lg border border-white/15 bg-black/65 shadow-lg backdrop-blur">
                    <button
                      type="button"
                      aria-label="Zoom in"
                      onClick={() => setZoom((value) => clamp(value * 1.25, 0.6, 7))}
                      className="flex h-9 w-9 items-center justify-center text-slate-200 hover:bg-white/10"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Zoom out"
                      onClick={() => setZoom((value) => clamp(value / 1.25, 0.6, 7))}
                      className="flex h-9 w-9 items-center justify-center border-t border-white/10 text-slate-200 hover:bg-white/10"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Reset view"
                      onClick={resetView}
                      className="flex h-9 w-9 items-center justify-center border-t border-white/10 text-slate-200 hover:bg-white/10"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label="Centre on my location"
                    onClick={() => {
                      showScene(scene);
                      resetView();
                    }}
                    className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--ll-lamp)]/40 bg-black/65 text-[var(--ll-lamp)] backdrop-blur hover:bg-white/10"
                  >
                    <LocateFixed className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {navActive && route && (
              <div className="border-t border-[var(--ll-lamp)]/25 bg-[var(--ll-lamp)]/[0.06] px-3 py-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-300">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--ll-lamp)]">
                    <Footprints className="h-3.5 w-3.5" />
                    {route.distance ? `${Math.round(route.distance)} m` : 'Route'}
                  </span>
                  {route.usesElevator && (
                    <span className="inline-flex items-center gap-1">
                      <ArrowUpDown className="h-3 w-3" /> Lift
                    </span>
                  )}
                  {route.usesStairs && (
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3 w-3" /> Stairs
                    </span>
                  )}
                  <span className="min-w-0 truncate">{steps.map((step) => step.label).join(' → ')}</span>
                  <button
                    type="button"
                    onClick={onCancelNavigation}
                    className="ml-auto inline-flex min-h-[32px] items-center gap-1 rounded-md bg-white/[0.08] px-2 text-[10px] font-semibold text-slate-200 hover:bg-white/[0.14]"
                  >
                    Cancel route
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 bg-[#0b0f0d] px-3 py-1.5 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Move className="h-3 w-3" /> Drag to pan
              </span>
              <span>Scroll or pinch to zoom</span>
              <span className="ml-auto font-mono-tabular">{Math.round(zoom * 100)}%</span>
            </div>
          </div>

          {/* Directory / search / navigation */}
          <aside className="flex max-h-[40dvh] min-h-0 w-full shrink-0 flex-col overflow-y-auto border-t border-white/10 bg-[var(--ll-panel)] p-3 lg:max-h-none lg:w-[320px] lg:border-l lg:border-t-0">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search suites, rooms & amenities"
                aria-label="Search the whole building"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-2 pl-8 pr-2.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-[var(--ll-lamp)]/50 focus:outline-none"
              />
            </div>

            {results.length > 0 && (
              <ul className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-white/10 bg-black/25">
                {results.map((result) => (
                  <li key={`${result.id}:${result.level}`}>
                    <button
                      type="button"
                      onClick={() => selectResult(result)}
                      className="flex w-full items-start gap-2 px-2.5 py-2 text-left hover:bg-white/[0.06]"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/[0.07] font-mono-tabular text-[10px] font-bold text-[var(--ll-lamp)]">
                        {floorBadge(result.level)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-semibold text-slate-100">
                          {result.name}
                        </span>
                        <span className="block truncate text-[9px] text-slate-500">{result.subtitle}</span>
                      </span>
                      <span className="mt-0.5 shrink-0 text-slate-500">
                        {accessIcon(result.access)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim() && results.length === 0 && (
              <p className="mt-2 rounded-lg border border-dashed border-white/10 px-3 py-3 text-center text-[10px] text-slate-500">
                Nothing matches “{query}”.
              </p>
            )}

            {selected ? (
              <section className="mt-3 rounded-xl border border-[var(--ll-lamp)]/30 bg-[var(--ll-lamp)]/[0.06] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[13px] font-bold text-white">{selected.name}</h3>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {selected.floorLabel} · {KIND_LABEL[selected.kind] ?? selected.kind}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${
                      selected.access === MAP_ACCESS.private
                        ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                        : selected.access === MAP_ACCESS.staff
                          ? 'border-rose-400/40 bg-rose-400/10 text-rose-300'
                          : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
                    }`}
                  >
                    {ACCESS_LABEL[selected.access] ?? selected.access}
                  </span>
                </div>

                {target?.id === selected.id && route && !route.ok && (
                  <p className="mt-2 rounded-md border border-amber-400/25 bg-amber-400/[0.08] px-2 py-1.5 text-[10px] leading-relaxed text-amber-200">
                    {route.message ?? 'That destination is not reachable without permission.'}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(selected)}
                    disabled={selectedBlocked}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--ll-lamp)] px-3 text-[11px] font-bold text-[var(--ll-lamp-ink)] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-slate-500"
                  >
                    <Footprints className="h-4 w-4" />
                    {selectedBlocked
                      ? 'Access required'
                      : target?.id === selected.id
                        ? 'Update route'
                        : 'Navigate here'}
                  </button>
                  {onTravelToLevel && selected.level !== currentLevel && selected.kind === 'floor' && (
                    <button
                      type="button"
                      onClick={() => onTravelToLevel(selected.level)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white/[0.08] px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.14]"
                    >
                      <ArrowUpDown className="h-3.5 w-3.5" /> Ride
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onToggleShareDestination}
                  disabled={!routeOk}
                  aria-pressed={shareDestination}
                  className={`mt-2 inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    shareDestination && routeOk
                      ? 'border-sky-300/40 bg-sky-300/10 text-sky-200'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.07]'
                  }`}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {shareDestination && routeOk
                    ? 'Destination shared with nearby players'
                    : 'Share destination with nearby players'}
                </button>
              </section>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-slate-500">
                Search for a suite or tap a room on the plan to see its floor and route.
              </p>
            )}

            {route && route.ok && steps.length > 0 && (
              <section className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--ll-lamp)]" />
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-300">Route</h3>
                  {route.distance && (
                    <span className="ml-auto font-mono-tabular text-[10px] text-[var(--ll-lamp)]">
                      {Math.round(route.distance)} m
                    </span>
                  )}
                </div>
                <ol className="mt-2 space-y-1.5">
                  {steps.map((step, index) => (
                    <li key={`${step.kind}:${index}`} className="flex items-start gap-2 text-[10px] text-slate-300">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/[0.08] font-mono-tabular text-[8px] text-slate-400">
                        {index + 1}
                      </span>
                      <span className="min-w-0">{step.label}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {friendRoutes.length > 0 && (
              <section className="mt-3 rounded-xl border border-sky-300/20 bg-sky-300/[0.04] p-3">
                <div className="flex items-center gap-2">
                  <Share2 className="h-3.5 w-3.5 text-sky-300" />
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-200">
                    Shared destinations
                  </h3>
                </div>
                <div className="mt-2 space-y-1.5">
                  {friendRoutes.map((friend) => {
                    const destination = friend.sharedDestination
                      ? (mapLocationById(friend.sharedDestination) as MapTarget | null)
                      : null;
                    if (!destination) return null;
                    return (
                      <button
                        key={`${friend.id}:${destination.id}`}
                        type="button"
                        onClick={() => {
                          setPreview(destination);
                          setSelectedSpaceId(destination.spaceId);
                          const next = floorScene(destination.level);
                          if (next) {
                            setViewScene(next);
                            setViewLevel(destination.level);
                            resetView();
                          }
                        }}
                        className="flex w-full items-center gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5 text-left hover:bg-white/[0.08]"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-300/20 text-[9px] font-bold text-sky-200">
                          {friend.handle.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[10px] text-slate-300">
                          <span className="font-semibold text-slate-100">{friend.handle}</span> →{' '}
                          {destination.name}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {currentLocation === 'room' || currentLocation === 'resident_room' ? (
              <p className="mt-3 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[9px] leading-relaxed text-slate-500">
                Your suite plan shows your real position inside the suite. Choose a floor above to see the building route.
              </p>
            ) : null}

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2 text-[9px] leading-relaxed text-slate-500">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--ll-lamp)]" />
              <span>
                Floors, doors, lifts and stairs are generated from the same layout as the 3D building.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

function targetCentre(scene: MapScene, target: MapTarget) {
  if (target.spaceId) {
    const space = scene.spaces.find(
      (entry) => entry.id === target.spaceId || entry.spaceId === target.spaceId
    );
    if (space) {
      return { x: space.rect.x + space.rect.w / 2, z: space.rect.z + space.rect.d / 2 };
    }
  }
  if (target.suiteNumber) {
    const space = scene.spaces.find((entry) => entry.suiteNumber === target.suiteNumber);
    if (space) {
      return { x: space.rect.x + space.rect.w / 2, z: space.rect.z + space.rect.d / 2 };
    }
  }
  return null;
}
