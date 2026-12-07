import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  Compass,
  DoorOpen,
  Home,
  Layers,
  MapPin,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  LEVELS,
  buildingSummary,
  directoryForLevel,
  roomPlanFor,
  roomSchedule,
  validateArchitecture,
} from '../../shared/hotel-architecture.mjs';
import {
  drawBuildingPlan,
  drawSuitePlan,
  hitTestPlan,
  type PlanLevel,
  type PlanSpace,
  type PlanTransform,
  type SuitePlanData,
} from '../hud/buildingPlanDraw';

interface BuildingDirectoryModalProps {
  open: boolean;
  /** Level the player is on, 1-9. */
  currentLevel: number;
  /** e.g. 'hallway' | 'lobby' | 'rooftop' | 'casino'. */
  currentLocation: string;
  /** The player's own suite, when signed in. */
  suiteNumber?: string | null;
  onClose: () => void;
  /** Optional: travel to a level. Shows a button when the level is not current. */
  onTravelToLevel?: (level: number) => void;
  /** Optional: open the player's own suite. */
  onTravelToRoom?: (roomNumber: string) => void;
}

interface LevelDirectory {
  level: number;
  name: string;
  use: string;
  area: number;
  plate: { x: number; z: number; w: number; d: number };
  height: number;
  suites: number;
  spaces: PlanSpace[];
}

interface ScheduleRow {
  number: string;
  floor: number;
  slot: number;
  side: string;
  type: string;
  area: number;
  width: number;
  depth: number;
  status: string;
}

const KIND_LABEL: Record<string, string> = {
  amenity: 'Amenity',
  circulation: 'Circulation',
  service: 'Service',
  suite: 'Suite',
  outdoor: 'Outdoor',
  core: 'Core',
};

const KIND_DOT: Record<string, string> = {
  amenity: '#f2f2f2',
  circulation: '#ffffff',
  service: '#e6e6e6',
  suite: '#d9d9d9',
  outdoor: '#fafafa',
  core: '#efefef',
};

function levelButtonLabel(number: number) {
  if (number === 1) return 'Grand Lobby';
  if (number === 2) return 'Casino & Entertainment';
  if (number === 9) return 'Rooftop Pool';
  return `Suites ${number}01–${number}${number === 7 ? '10' : '11'}`;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

/** Best-effort plan anchor for the player marker on the current level. */
function playerAnchor(
  level: PlanLevel,
  location: string,
  suiteNumber: string | null | undefined
): { x: number; z: number } | null {
  const centre = (space: PlanSpace | undefined) =>
    space ? { x: space.rect.x + space.rect.w / 2, z: space.rect.z + space.rect.d / 2 } : null;
  const byId = (id: string) => level.spaces.find((space) => space.id === id);
  if (suiteNumber && (location === 'room' || location === 'resident_room')) {
    return centre(byId(`suite-${suiteNumber}`));
  }
  if (location === 'hallway') {
    return centre(level.spaces.find((space) => space.name === 'Elevator Lobby'));
  }
  if (location === 'lobby') return centre(byId('lobby-entrance'));
  if (location === 'rooftop') return centre(byId('roof-arrival'));
  if (location === 'casino') return centre(byId('casino-entry'));
  if (location === 'food_court') return centre(byId('lobby-food-court-door'));
  if (location === 'boutique') return centre(byId('lobby-boutique-door'));
  if (location === 'offices') return centre(byId('lobby-offices-door'));
  if (location === 'restrooms') return centre(byId('lobby-restrooms'));
  return null;
}

/**
 * Building directory and interactive floor-map viewer.
 *
 * Every drawing is generated from shared/hotel-architecture.mjs, the same data
 * the game world is built from, so the directory cannot show a room that does
 * not exist. Click a space to see what it is, click a suite to open its plan.
 */
export const BuildingDirectoryModal: React.FC<BuildingDirectoryModalProps> = ({
  open,
  currentLevel,
  currentLocation,
  suiteNumber,
  onClose,
  onTravelToLevel,
  onTravelToRoom,
}) => {
  const [level, setLevel] = useState(currentLevel);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [roomNumber, setRoomNumber] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [size, setSize] = useState({ width: 640, height: 400 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef<PlanTransform | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, panX: 0, panY: 0, pinch: 0 });

  const summary = useMemo(() => buildingSummary() as { name: string; suites: number; levels: number }, []);
  const directory = useMemo(
    () => directoryForLevel(level) as LevelDirectory | null,
    [level]
  );
  const schedule = useMemo(() => roomSchedule() as ScheduleRow[], []);
  const suitePlan = useMemo(
    () => (roomNumber ? (roomPlanFor(roomNumber) as SuitePlanData | null) : null),
    [roomNumber]
  );
  const selectedSpace = useMemo(
    () => directory?.spaces.find((space) => space.id === selectedSpaceId) ?? null,
    [directory, selectedSpaceId]
  );

  const levelNumbers = useMemo(
    () =>
      (LEVELS as PlanLevel[])
        .map((entry) => entry.number)
        .sort((a, b) => b - a),
    []
  );
  const planLevel = useMemo(
    () => (LEVELS as PlanLevel[]).find((entry) => entry.number === level) ?? null,
    [level]
  );

  // Reset to the player's own floor whenever the sheet is opened. A location
  // that is not a numbered level (for example a suite) falls back to Level 1.
  useEffect(() => {
    if (!open) return;
    const valid = (LEVELS as PlanLevel[]).some((entry) => entry.number === currentLevel);
    setLevel(valid ? currentLevel : 1);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSelectedSpaceId(null);
    setRoomNumber(null);
    setQuery('');
  }, [open, currentLevel]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (roomNumber) setRoomNumber(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, roomNumber, onClose]);

  // Measure the drawing frame (responsive height on phones).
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
  }, [open, roomNumber]);

  // Draw.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const cssWidth = size.width;
    const cssHeight = size.height;
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    if (roomNumber && suitePlan) {
      drawSuitePlan(ctx, cssWidth, cssHeight, suitePlan, ratio);
      transformRef.current = null;
      return;
    }
    if (!planLevel) return;
    const marker =
      level === currentLevel
        ? playerAnchor(planLevel, currentLocation, suiteNumber)
        : null;
    transformRef.current = drawBuildingPlan(ctx, cssWidth, cssHeight, {
      level: planLevel.number,
      zoom,
      pan,
      selectedSpaceId,
      pixelRatio: ratio,
      playerMarker: marker,
    });
  }, [
    open,
    size,
    level,
    zoom,
    pan,
    selectedSpaceId,
    roomNumber,
    suitePlan,
    planLevel,
    currentLevel,
    currentLocation,
    suiteNumber,
  ]);

  // Wheel zoom needs a non-passive listener.
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0015);
      setZoom((value) => clamp(value * factor, 0.7, 6));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [open, roomNumber]);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const selectSpace = useCallback((space: PlanSpace) => {
    setSelectedSpaceId(space.id);
    if (space.kind === 'suite') {
      setRoomNumber(space.name.replace('Suite ', ''));
    }
  }, []);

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
        panY: pan.y,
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
        setZoom((value) => clamp(value * factor, 0.7, 6));
      }
      dragRef.current.pinch = distance;
      return;
    }
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
    setPan({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy });
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    canvas.releasePointerCapture?.(event.pointerId);
    const wasDrag = dragRef.current.moved;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size > 0) return;
    dragRef.current.active = false;
    dragRef.current.pinch = 0;
    if (wasDrag || roomNumber) return;
    const transform = transformRef.current;
    if (!transform || !planLevel) return;
    const rect = canvas.getBoundingClientRect();
    const space = hitTestPlan(
      transform,
      planLevel,
      event.clientX - rect.left,
      event.clientY - rect.top
    );
    if (space) selectSpace(space);
    else setSelectedSpaceId(null);
  };

  if (!open) return null;

  const filteredSpaces = (directory?.spaces ?? []).filter((space) => {
    if (!query.trim()) return true;
    const needle = query.trim().toLowerCase();
    return (
      space.name.toLowerCase().includes(needle) || space.id.toLowerCase().includes(needle)
    );
  });
  const floorSuites = schedule.filter((row) => row.floor === level);
  const filteredSuites = floorSuites.filter((row) => {
    if (!query.trim()) return true;
    const needle = query.trim().toLowerCase();
    return (
      row.number.includes(needle) ||
      row.type.toLowerCase().includes(needle) ||
      row.status.toLowerCase().includes(needle)
    );
  });
  const isOwnSuite =
    Boolean(suiteNumber) && Boolean(selectedSpace?.kind === 'suite') && selectedSpace?.name === `Suite ${suiteNumber}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close building directory"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="relative flex h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[var(--ll-night)] text-[var(--ll-cream)] shadow-[var(--ll-shadow)] sm:h-[92dvh] sm:max-w-6xl sm:rounded-2xl">
        <header className="flex items-center gap-3 border-b border-white/10 bg-[var(--ll-panel)] px-3 py-2.5 sm:px-5 sm:py-3">
          {roomNumber ? (
            <button
              type="button"
              onClick={() => setRoomNumber(null)}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.1]"
            >
              <ChevronLeft className="h-4 w-4" /> Plans
            </button>
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--ll-lamp)]/30 bg-[var(--ll-lamp)]/10">
              <Building2 className="h-5 w-5 text-[var(--ll-lamp)]" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-bold leading-tight text-white sm:text-base">
              {roomNumber ? `Suite ${roomNumber}` : 'Building directory'}
            </h2>
            <p className="truncate text-[10px] text-slate-400 sm:text-[11px]">
              {roomNumber
                ? `${suitePlan?.type.name ?? 'Suite'} · Level ${suitePlan?.floor ?? level}`
                : `${summary.name} · ${summary.levels} levels · ${summary.suites} suites`}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {level === currentLevel && !roomNumber && (
              <span className="hidden items-center gap-1 rounded-full border border-[var(--ll-lamp)]/40 bg-[var(--ll-lamp)]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[var(--ll-lamp)] sm:inline-flex">
                <MapPin className="h-3 w-3" /> You are here
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close building directory"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {!roomNumber && (
            <nav
              aria-label="Building levels"
              className="shrink-0 border-b border-white/10 bg-[#0b0f0d] p-2 lg:w-[186px] lg:border-b-0 lg:border-r"
            >
              <div className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
                {levelNumbers.map((number) => {
                  const active = number === level;
                  return (
                    <button
                      key={number}
                      type="button"
                      aria-current={active}
                      onClick={() => {
                        setLevel(number);
                        setSelectedSpaceId(null);
                        resetView();
                      }}
                      className={`flex min-w-[118px] shrink-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors lg:min-w-0 ${
                        active
                          ? 'border-[var(--ll-lamp)]/60 bg-[var(--ll-lamp)]/12'
                          : 'border-transparent bg-white/[0.03] hover:bg-white/[0.07]'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono-tabular text-[12px] font-bold ${
                          active
                            ? 'bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)]'
                            : 'bg-white/8 text-[var(--ll-lamp)]'
                        }`}
                      >
                        {number}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-semibold text-slate-100">
                          {levelButtonLabel(number)}
                        </span>
                        <span className="block truncate text-[9px] text-slate-500">
                          {number === currentLevel ? 'Your level' : number === 9 ? 'Pool & cabanas' : number === 2 ? 'Gaming & shows' : number === 1 ? 'Reception' : 'Suites'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 hidden rounded-lg border border-white/10 bg-white/[0.03] p-2 lg:block">
                <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  <Compass className="h-3 w-3" /> Legend
                </div>
                <ul className="mt-1.5 space-y-1">
                  {(['amenity', 'service', 'suite', 'circulation', 'outdoor'] as const).map((kind) => (
                    <li key={kind} className="flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span
                        className="h-2.5 w-2.5 rounded-sm border border-white/25"
                        style={{ backgroundColor: KIND_DOT[kind] }}
                      />
                      {KIND_LABEL[kind]}
                    </li>
                  ))}
                  <li className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span className="font-mono-tabular text-[10px] font-bold">1—2</span>
                    Lift / stair
                  </li>
                </ul>
                <p className="mt-2 text-[9px] leading-relaxed text-slate-500">
                  Drawings are generated from the same layout data as the game world.
                </p>
              </div>
            </nav>
          )}

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1 items-stretch justify-center overflow-hidden bg-[#0b0f0d] p-2 sm:p-3">
              <div
                ref={frameRef}
                className="relative h-[42vh] min-h-[240px] w-full overflow-hidden rounded-lg border border-white/15 bg-white sm:h-[46vh] lg:h-auto"
              >
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="absolute inset-0 h-full w-full touch-none select-none"
                  role="img"
                  aria-label={
                    roomNumber
                      ? `Architectural plan for Suite ${roomNumber}`
                      : `Architectural floor plan for level ${level}`
                  }
                />
                {!roomNumber && (
                  <div className="pointer-events-none absolute right-2 top-2 flex flex-col gap-1">
                    <div className="pointer-events-auto flex flex-col overflow-hidden rounded-lg border border-black/15 bg-white/95 shadow-sm">
                      <button
                        type="button"
                        aria-label="Zoom in"
                        onClick={() => setZoom((value) => clamp(value * 1.25, 0.7, 6))}
                        className="flex h-9 w-9 items-center justify-center text-black/70 hover:bg-black/5"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Zoom out"
                        onClick={() => setZoom((value) => clamp(value / 1.25, 0.7, 6))}
                        className="flex h-9 w-9 items-center justify-center border-t border-black/10 text-black/70 hover:bg-black/5"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Reset view"
                        onClick={resetView}
                        className="flex h-9 w-9 items-center justify-center border-t border-black/10 text-black/70 hover:bg-black/5"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 bg-[#0b0f0d] px-3 py-1.5 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Move className="h-3 w-3" /> Drag to pan
              </span>
              <span>Scroll or pinch to zoom</span>
              <span className="ml-auto font-mono-tabular">
                {Math.round(zoom * 100)}%
              </span>
            </div>
          </div>

          <aside className="flex max-h-[42dvh] min-h-0 w-full shrink-0 flex-col overflow-y-auto border-t border-white/10 bg-[var(--ll-panel)] p-3 lg:max-h-none lg:w-[320px] lg:border-l lg:border-t-0">
            {roomNumber && suitePlan ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex items-center gap-2">
                    <DoorOpen className="h-4 w-4 text-[var(--ll-lamp)]" />
                    <h3 className="text-[12px] font-bold uppercase tracking-[0.12em] text-slate-200">
                      Suite {suitePlan.number}
                    </h3>
                  </div>
                  <dl className="mt-2 space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Type</dt>
                      <dd className="text-slate-200">{suitePlan.type.name}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Level</dt>
                      <dd className="text-slate-200">{suitePlan.floor}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Size</dt>
                      <dd className="text-slate-200">
                        {suitePlan.width.toFixed(1)} × {suitePlan.depth.toFixed(1)} m
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Area</dt>
                      <dd className="text-slate-200">{suitePlan.area.toFixed(0)} m²</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-500">Ceiling</dt>
                      <dd className="text-slate-200">{suitePlan.ceiling.toFixed(2)} m</dd>
                    </div>
                  </dl>
                  <ul className="mt-2 flex flex-wrap gap-1">
                    {suitePlan.services.map((service) => (
                      <li
                        key={service}
                        className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-slate-300"
                      >
                        {service}
                      </li>
                    ))}
                  </ul>
                </div>
                {onTravelToRoom && suitePlan.number === suiteNumber && (
                  <button
                    type="button"
                    onClick={() => onTravelToRoom(suitePlan.number)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--ll-lamp)] px-3 text-[12px] font-bold text-[var(--ll-lamp-ink)]"
                  >
                    <Home className="h-4 w-4" /> Open my suite
                  </button>
                )}
                <p className="text-[10px] leading-relaxed text-slate-500">
                  Plan A-{suitePlan.number}. Doors, bathroom and built-in wardrobe are drawn in
                  their built positions; loose furniture shows the standard layout.
                </p>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search rooms & amenities"
                    aria-label="Search rooms and amenities"
                    className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-2 pl-8 pr-2.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-[var(--ll-lamp)]/50 focus:outline-none"
                  />
                </div>

                {selectedSpace ? (
                  <section className="mt-3 rounded-xl border border-[var(--ll-lamp)]/30 bg-[var(--ll-lamp)]/[0.06] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-[13px] font-bold text-white">
                          {selectedSpace.name}
                        </h3>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {KIND_LABEL[selectedSpace.kind] ?? selectedSpace.kind} · Level {level}
                        </p>
                      </div>
                      {selectedSpace.kind === 'suite' && (
                        <button
                          type="button"
                          onClick={() => setRoomNumber(selectedSpace.name.replace('Suite ', ''))}
                          className="shrink-0 rounded-md bg-white/[0.08] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/[0.14]"
                        >
                          Room plan
                        </button>
                      )}
                    </div>
                    <dl className="mt-2 space-y-1 text-[11px]">
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500">Dimensions</dt>
                        <dd className="text-slate-200">
                          {selectedSpace.rect.w.toFixed(1)} × {selectedSpace.rect.d.toFixed(1)} m
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500">Area</dt>
                        <dd className="text-slate-200">
                          {(selectedSpace.rect.w * selectedSpace.rect.d).toFixed(0)} m²
                        </dd>
                      </div>
                      {selectedSpace.door && (
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">Door</dt>
                          <dd className="text-slate-200">
                            {selectedSpace.door.wall} · {selectedSpace.door.width.toFixed(2)} m
                          </dd>
                        </div>
                      )}
                      {selectedSpace.to && (
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">Leads to</dt>
                          <dd className="text-slate-200">{selectedSpace.to.replace(/_/g, ' ')}</dd>
                        </div>
                      )}
                    </dl>
                    {selectedSpace.note && (
                      <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                        {selectedSpace.note}
                      </p>
                    )}
                    {isOwnSuite && onTravelToRoom && suiteNumber && (
                      <button
                        type="button"
                        onClick={() => onTravelToRoom(suiteNumber)}
                        className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--ll-lamp)] px-3 text-[12px] font-bold text-[var(--ll-lamp-ink)]"
                      >
                        <Home className="h-4 w-4" /> Open my suite
                      </button>
                    )}
                  </section>
                ) : (
                  <p className="mt-3 rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-slate-500">
                    Tap a room on the plan to see its dimensions, doors and destination.
                  </p>
                )}

                {onTravelToLevel && level !== currentLevel && (
                  <button
                    type="button"
                    onClick={() => onTravelToLevel(level)}
                    className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--ll-lamp)] px-3 text-[12px] font-bold text-[var(--ll-lamp-ink)]"
                  >
                    <Layers className="h-4 w-4" />
                    {level === 1 ? 'Go to the Grand Lobby' : level === 9 ? 'Go to the Rooftop Pool' : `Go to Level ${level}`}
                  </button>
                )}

                <div className="mt-3">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    This level · {directory?.spaces.length ?? 0} spaces
                  </h3>
                  <ul className="mt-1.5 divide-y divide-white/5 overflow-hidden rounded-lg border border-white/10">
                    {filteredSpaces.slice(0, 40).map((space) => (
                      <li key={space.id}>
                        <button
                          type="button"
                          onClick={() => selectSpace(space)}
                          className={`flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition-colors ${
                            space.id === selectedSpaceId ? 'bg-white/[0.1]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/25"
                            style={{ backgroundColor: KIND_DOT[space.kind] ?? '#ffffff' }}
                          />
                          <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">
                            {space.name}
                          </span>
                          <span className="shrink-0 font-mono-tabular text-[9px] text-slate-500">
                            {space.rect.w.toFixed(1)}×{space.rect.d.toFixed(1)}
                          </span>
                        </button>
                      </li>
                    ))}
                    {filteredSpaces.length === 0 && (
                      <li className="px-2.5 py-3 text-center text-[10px] text-slate-500">
                        No space matches “{query}”.
                      </li>
                    )}
                  </ul>
                </div>

                {floorSuites.length > 0 && (
                  <div className="mt-3">
                    <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Suites on this level · {floorSuites.length}
                    </h3>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {filteredSuites.map((row) => (
                        <button
                          key={row.number}
                          type="button"
                          onClick={() => {
                            setSelectedSpaceId(`suite-${row.number}`);
                            setRoomNumber(row.number);
                          }}
                          className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-1.5 text-center font-mono-tabular text-[11px] font-semibold text-slate-200 hover:border-[var(--ll-lamp)]/50 hover:bg-white/[0.07]"
                          title={`${row.type} · ${row.width} × ${row.depth} m`}
                        >
                          {row.number}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};

// Dev-only structural check: the directory is the first thing that would look
// wrong if the layout data were inconsistent, so say so in the console.
if (import.meta.env?.DEV) {
  const problems = validateArchitecture();
  if (problems.length > 0) {
    console.warn('[LoftLife] Building architecture problems:', problems);
  }
}
