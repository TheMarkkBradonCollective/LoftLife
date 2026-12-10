import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, DoorOpen, MoveVertical, Users, X } from 'lucide-react';
import type { ElevatorCar } from '../net/realtime';

/** Level names used by the landing panel and the cab indicator. */
export function liftLevelName(level: number): string {
  if (level === 0) return 'Lower Level · Marketplace';
  if (level === 1) return 'Grand Lobby';
  if (level === 2) return 'Entertainment Floor';
  if (level === 10) return 'Roof';
  return `Level ${level}`;
}

export function liftLevelShort(level: number): string {
  if (level === 0) return 'LL';
  if (level === 1) return 'L';
  if (level === 10) return 'R';
  return `L${level}`;
}

const BANK_LABEL: Record<string, string> = {
  'lift-bank-a': 'Bank A · Lower Level to Roof',
  'lift-bank-b': 'Bank B · Floors 2 to 9',
};

function doorOffset(door: ElevatorCar['door']): number {
  if (door === 'open') return 1;
  if (door === 'opening') return 0.62;
  if (door === 'closing') return 0.3;
  return 0;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
}

function passengerColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 360;
  return `hsl(${hash} 58% 52%)`;
}

interface LiftLandingPanelProps {
  open: boolean;
  floor: number;
  cars: ElevatorCar[];
  onCall: (bankId: string, direction: 'up' | 'down') => void;
  onEnter: (elevatorId: string) => void;
  onClose: () => void;
  message: string | null;
}

/**
 * The landing panel: two buttons per bank, never a destination list. A car can
 * only be entered while it stands at this floor with its doors open.
 */
export const LiftLandingPanel: React.FC<LiftLandingPanelProps> = ({
  open,
  floor,
  cars,
  onCall,
  onEnter,
  onClose,
  message,
}) => {
  const banks = useMemo(() => {
    const map = new Map<string, ElevatorCar[]>();
    for (const car of cars) {
      const list = map.get(car.bankId) ?? [];
      list.push(car);
      map.set(car.bankId, list);
    }
    const groups = [...map.entries()]
      .map(([bankId, list]) => ({
        bankId,
        cars: [...list].sort((a, b) => a.unit - b.unit),
        served: list[0]?.served ?? [],
      }))
      .filter((bank) => bank.served.includes(floor))
      .sort((a, b) => a.bankId.localeCompare(b.bankId));
    if (groups.length > 0) return groups;
    // Before the first snapshot arrives, show the two approved banks so the
    // call buttons work instead of claiming the floor has no lift.
    return [
      { bankId: 'lift-bank-a', cars: [], served: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
      { bankId: 'lift-bank-b', cars: [], served: [2, 3, 4, 5, 6, 7, 8, 9] },
    ].filter((bank) => bank.served.includes(floor));
  }, [cars, floor]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-4 pb-8 sm:items-center">
      <div
        role="dialog"
        aria-label="Lift landing panel"
        data-testid="lift-landing"
        className="w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-slate-950/95 text-white shadow-2xl backdrop-blur"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300/90">Meridian lifts</p>
            <h2 className="mt-1 text-lg font-semibold">{liftLevelName(floor)}</h2>
            <p className="mt-0.5 text-xs text-slate-400">Call a car, then walk in when its doors open.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lift panel"
            className="rounded-full border border-white/15 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] space-y-3 overflow-y-auto px-5 py-4">
          {banks.length === 0 && (
            <p className="text-sm text-slate-400">No lift bank serves this floor.</p>
          )}
          {banks.map((bank) => {
            const openCar = bank.cars.find((car) => car.floor === floor && car.door === 'open' && car.occupancy < car.capacity);
            return (
              <div key={bank.bankId} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{BANK_LABEL[bank.bankId] ?? bank.bankId}</p>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                    {bank.cars.length} cars
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onCall(bank.bankId, 'up')}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] text-sm font-semibold transition hover:bg-white/15"
                  >
                    <ArrowUp className="h-4 w-4" /> Up
                  </button>
                  <button
                    type="button"
                    onClick={() => onCall(bank.bankId, 'down')}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] text-sm font-semibold transition hover:bg-white/15"
                  >
                    <ArrowDown className="h-4 w-4" /> Down
                  </button>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {bank.cars.map((car) => {
                    const here = car.floor === floor;
                    return (
                      <li key={car.elevatorId} className="flex items-center justify-between gap-2 rounded-lg bg-black/25 px-2.5 py-1.5 text-xs">
                        <span className="font-semibold text-slate-200">
                          Car {car.unit}
                          {here ? ' · at this floor' : ` · ${car.displayFloorLabel ?? car.floorLabel}`}
                        </span>
                        <span className={here && car.door === 'open' ? 'text-emerald-300' : 'text-slate-400'}>
                          {car.door === 'open' ? 'Doors open' : car.availability}
                          {` · ${car.occupancy}/${car.capacity}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  disabled={!openCar}
                  onClick={() => openCar && onEnter(openCar.elevatorId)}
                  className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 text-sm font-bold text-slate-950 transition enabled:hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-400"
                >
                  <DoorOpen className="h-4 w-4" />
                  {openCar ? `Walk into car ${openCar.unit}` : 'Wait for the doors to open'}
                </button>
              </div>
            );
          })}
        </div>

        {message && <p className="border-t border-white/10 px-5 py-2.5 text-xs text-amber-200">{message}</p>}
      </div>
    </div>
  );
};

interface LiftCabViewProps {
  car: ElevatorCar;
  playerName: string;
  onPress: (floor: number) => void;
  onDoor: (door: 'open' | 'close') => void;
  onExit: () => void;
  canUseFloor: (floor: number) => boolean;
  restrictionMessage: string | null;
  message: string | null;
}

/**
 * The inside of one shared car. Everything drawn here comes from the server
 * snapshot: floor, direction, door phase, calls and passengers. The panel only
 * queues requests; it never moves the player.
 */
export const LiftCabView: React.FC<LiftCabViewProps> = ({
  car,
  playerName,
  onPress,
  onDoor,
  onExit,
  canUseFloor,
  restrictionMessage,
  message,
}) => {
  const [sway, setSway] = useState(0);
  const moving = car.availability === 'moving';
  const doorOpen = car.door === 'open';
  // The local player walks inside the cab. `z` runs from the back wall (0.06)
  // to the doorway (0.94); `x` is the lateral position across the car.
  const [pos, setPos] = useState({ x: 0.5, z: 0.16 });
  const posRef = useRef(pos);
  const keysRef = useRef<Set<string>>(new Set());
  const targetRef = useRef<{ x: number; z: number } | null>(null);
  const atDoors = doorOpen && pos.z > 0.86;
  // A slow renderer must not trap a rider: when the doors open, the exit zone
  // is one click away regardless of the frame rate.
  const doorZoneReach = () => {
    if (posRef.current.z <= 0.86) {
      posRef.current = { x: 0.5, z: 0.93 };
      setPos(posRef.current);
    }
  };

  useEffect(() => {
    setSway(car.door === 'closed' && car.availability === 'moving' ? 1 : 0);
  }, [car.floor, car.door, car.availability]);

  // A closing door pushes the player back out of the threshold.
  useEffect(() => {
    if (doorOpen || posRef.current.z <= 0.8) return;
    posRef.current = { ...posRef.current, z: 0.8 };
    setPos(posRef.current);
  }, [doorOpen]);

  // WASD and the arrow keys walk. Escape is deliberately not handled here: the
  // only way out of a car is through its doors.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) return;
      event.preventDefault();
      keysRef.current.add(key);
    };
    const up = (event: KeyboardEvent) => keysRef.current.delete(event.key.toLowerCase());
    const clear = () => keysRef.current.clear();
    window.addEventListener('keydown', down, { passive: false });
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
    const step = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      if (!moving) {
        let dx = 0;
        let dz = 0;
        const keys = keysRef.current;
        if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
        if (keys.has('d') || keys.has('arrowright')) dx += 1;
        if (keys.has('w') || keys.has('arrowup')) dz += 1;
        if (keys.has('s') || keys.has('arrowdown')) dz -= 1;
        const target = targetRef.current;
        if (target) {
          const tx = target.x - posRef.current.x;
          const tz = target.z - posRef.current.z;
          const distance = Math.hypot(tx, tz);
          if (distance < 0.015) targetRef.current = null;
          else {
            dx += tx / distance;
            dz += tz / distance;
          }
        }
        const length = Math.hypot(dx, dz) || 1;
        const speed = 0.46;
        const maxZ = doorOpen ? 0.94 : 0.8;
        const nextX = clamp(posRef.current.x + (dx / length) * speed * dt, 0.16, 0.84);
        const nextZ = clamp(posRef.current.z + (dz / length) * speed * dt, 0.06, maxZ);
        if (Math.abs(nextX - posRef.current.x) + Math.abs(nextZ - posRef.current.z) > 0.0006) {
          posRef.current = { x: nextX, z: nextZ };
          setPos(posRef.current);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [moving, doorOpen]);

  // A tap or drag on the cab floor walks toward that point. Controls sit in a
  // separate layer, so tapping a button never moves the player.
  const walkTo = (event: React.PointerEvent<HTMLDivElement>) => {
    if (moving) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(0.84, Math.max(0.16, (event.clientX - rect.left) / rect.width));
    const y = Math.min(0.95, Math.max(0.1, (event.clientY - rect.top) / rect.height));
    targetRef.current = { x, z: 0.08 + y * 0.86 };
  };

  const offset = doorOffset(car.door);
  const here = new Set(car.carCalls);
  const camShift = (0.5 - pos.x) * 120;
  const camRise = (pos.z - 0.16) * 22;

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden bg-[#05070b] text-white" data-testid="lift-cab">
      {/* The cab, drawn in perspective so the player is standing inside it. */}
      <div
        className="absolute inset-0 touch-none [perspective:900px]"
        onPointerDown={walkTo}
        onPointerMove={(event) => {
          if (event.buttons === 1) walkTo(event);
        }}
        style={{
          transform: `translate3d(${camShift}px, ${camRise}px, 0) scale(${1 + pos.z * 0.1})`,
          transformOrigin: '50% 78%',
          transition: sway ? 'transform 240ms ease-out' : undefined,
        }}
      >
        <div className="absolute inset-x-[8%] top-[6%] bottom-[24%] [transform-style:preserve-3d]">
          {/* Floor */}
          <div
            className="absolute inset-x-0 bottom-0 h-[38%] [transform:rotateX(72deg)] [transform-origin:bottom]"
            style={{
              background:
                'linear-gradient(180deg, #2a2f38 0%, #171b22 55%, #0d1015 100%)',
              boxShadow: 'inset 0 0 90px rgba(0,0,0,0.85)',
            }}
          />
          {/* Ceiling */}
          <div
            className="absolute inset-x-0 top-0 h-[30%] [transform:rotateX(-68deg)] [transform-origin:top]"
            style={{ background: 'linear-gradient(180deg, #0a0d12, #30353d 70%, #1b1f26)' }}
          />
          {/* Side walls */}
          <div
            className="absolute left-0 top-0 bottom-0 w-[22%] [transform:rotateY(62deg)] [transform-origin:left]"
            style={{ background: 'linear-gradient(90deg, #0c0f14, #454b55 35%, #6b727d 62%, #2c3138)' }}
          />
          <div
            className="absolute right-0 top-0 bottom-0 w-[22%] [transform:rotateY(-62deg)] [transform-origin:right]"
            style={{ background: 'linear-gradient(270deg, #0c0f14, #444a54 35%, #69707b 62%, #2b3037)' }}
          />
          {/* Back wall around the doors */}
          <div className="absolute inset-x-[18%] top-0 bottom-0 bg-[linear-gradient(180deg,#3b414b_0%,#565d68_45%,#30353d_100%)] shadow-[inset_0_0_60px_rgba(0,0,0,0.7)]">
            <div className="absolute inset-x-0 top-0 h-3 bg-[linear-gradient(90deg,#c9a24a,#f3d894,#c9a24a)] opacity-80" />
            {/* Floor indicator */}
            <div className="absolute left-1/2 top-[6%] -translate-x-1/2 rounded-md border border-amber-300/40 bg-black/80 px-4 py-1 font-mono text-2xl font-bold tracking-[0.18em] text-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.28)]">
              {car.displayFloor ?? liftLevelShort(car.floor)}
            </div>
            <div className="absolute left-1/2 top-[19%] flex -translate-x-1/2 items-center gap-1 text-[10px] font-bold uppercase tracking-[0.22em] text-slate-300">
              {moving ? (
                car.direction === 'up' ? (
                  <>
                    <ArrowUp className="h-3.5 w-3.5 text-emerald-300" /> Going up
                  </>
                ) : (
                  <>
                    <ArrowDown className="h-3.5 w-3.5 text-amber-300" /> Going down
                  </>
                )
              ) : (
                <>{car.door === 'open' ? 'Doors open' : 'At this floor'}</>
              )}
            </div>

            {/* Two sliding doors */}
            <div className="absolute inset-x-[10%] bottom-[8%] top-[32%] overflow-hidden rounded-t-md border border-black/60 bg-black/70">
              <div className="absolute inset-0 bg-[linear-gradient(180deg,#5b626d,#3a4049)]" />
              <div
                className="absolute inset-y-0 left-0 w-1/2 border-r border-black/70 bg-[linear-gradient(90deg,#7c838f,#565d68_55%,#454b55)] shadow-[inset_-8px_0_18px_rgba(0,0,0,0.45)]"
                style={{ transform: `translateX(-${offset * 96}%)`, transition: 'transform 900ms cubic-bezier(.4,0,.2,1)' }}
              >
                <div className="absolute right-2 top-1/2 h-16 w-0.5 -translate-y-1/2 bg-black/60" />
              </div>
              <div
                className="absolute inset-y-0 right-0 w-1/2 border-l border-black/70 bg-[linear-gradient(270deg,#7c838f,#565d68_55%,#454b55)] shadow-[inset_8px_0_18px_rgba(0,0,0,0.45)]"
                style={{ transform: `translateX(${offset * 96}%)`, transition: 'transform 900ms cubic-bezier(.4,0,.2,1)' }}
              >
                <div className="absolute left-2 top-1/2 h-16 w-0.5 -translate-y-1/2 bg-black/60" />
              </div>
            </div>

            {/* Handrails and mirror */}
            <div className="absolute inset-x-[10%] top-[46%] h-1.5 rounded-full bg-[linear-gradient(180deg,#e6c87a,#8d6b2c)] shadow" />
            <div className="absolute left-[6%] top-[38%] h-[26%] w-[10%] rounded-sm border border-white/20 bg-[linear-gradient(160deg,rgba(180,205,225,0.35),rgba(30,40,50,0.7))]" />
            <div className="absolute right-[6%] top-[38%] h-[26%] w-[10%] rounded-sm border border-white/20 bg-[linear-gradient(200deg,rgba(180,205,225,0.35),rgba(30,40,50,0.7))]" />
          </div>
        </div>
      </div>

      {/* The local player's body, so walking has a visible reference point. */}
      <div className="pointer-events-none absolute bottom-[44%] left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 sm:bottom-[30%]">
        <div
          className="h-14 w-8 rounded-t-full rounded-b-md opacity-90 shadow-[0_10px_24px_rgba(0,0,0,0.6)]"
          style={{ background: passengerColor(playerName) }}
        />
        <span className="rounded bg-black/55 px-1.5 text-[10px] font-semibold text-slate-200">You</span>
      </div>

      {/* Header */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="rounded-2xl border border-white/10 bg-black/45 px-4 py-2.5 backdrop-blur">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-amber-300">Meridian lifts</p>
          <p className="mt-0.5 text-sm font-semibold">{car.name}</p>
          <p className="text-xs text-slate-400">
            {liftLevelName(car.floor)} · {car.occupancy}/{car.capacity} aboard
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-slate-300 backdrop-blur">
          <Users className="h-4 w-4 text-amber-300" />
          {playerName}
        </div>
      </div>

      {/* Passengers stand on the cab floor. They shrink slightly with depth and
          move opposite the camera, so they stay readable while walking. */}
      <div className="absolute inset-x-0 bottom-[300px] flex max-h-[30vh] flex-wrap items-end justify-center gap-2 overflow-hidden px-4 sm:bottom-[150px] sm:max-h-none">
        {car.passengers.map((passenger, index) => (
          <div
            key={passenger.userId}
            className="flex w-16 flex-col items-center gap-1"
            style={{
              transform: `translateY(${-(pos.z - 0.16) * (12 + index * 2)}px) scale(${1 - index * 0.03})`,
              opacity: 0.82 + (index % 3) * 0.06,
            }}
          >
            <div
              className="flex h-12 w-10 items-end justify-center rounded-t-full rounded-b-md shadow-lg"
              style={{ background: passengerColor(passenger.userId) }}
            >
              <div className="mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/35 text-[10px] font-bold text-white">
                {initials(passenger.name)}
              </div>
            </div>
            <span className="max-w-[64px] truncate rounded bg-black/50 px-1 text-[10px] text-slate-200">
              {passenger.name}
            </span>
          </div>
        ))}
      </div>

      {/* Door zone and walking hint */}
      <div className="absolute left-3 top-24 flex max-w-[min(78vw,360px)] flex-col items-start gap-1 sm:left-5 sm:top-28">
        <p className="rounded-lg bg-black/45 px-2 py-1 text-[11px] text-slate-300 backdrop-blur">
          WASD to walk · step into the open doors to leave
        </p>
        {doorOpen && !atDoors && (
          <button
            type="button"
            onClick={() => {
              // Step straight into the doorway. Under a slow renderer the
              // animated walk could take 20 s and the doors closed first.
              targetRef.current = { x: 0.5, z: 0.93 };
              posRef.current = { x: 0.5, z: 0.93 };
              setPos(posRef.current);
            }}
            className="rounded-lg border border-white/15 bg-black/45 px-2 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur hover:bg-white/10"
          >
            Walk to the doors
          </button>
        )}
        {atDoors && (
          <p className="rounded-lg border border-emerald-300/50 bg-emerald-400/15 px-2 py-1 text-[11px] font-bold text-emerald-200 backdrop-blur">
            At the doors — press Step out
          </p>
        )}
      </div>

      {/* Inside panel */}
      <div className="absolute bottom-3 right-3 w-[min(92vw,360px)] rounded-2xl border border-white/15 bg-slate-950/90 p-3 shadow-2xl backdrop-blur sm:bottom-5 sm:right-5">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
            <MoveVertical className="h-3.5 w-3.5" /> Car panel
          </p>
          <span className="text-[11px] text-slate-400">
            {car.occupancy}/{car.capacity}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {car.served.map((level) => {
            const allowed = canUseFloor(level);
            const lit = here.has(level);
            const current = Math.round(car.floor) === level;
            return (
              <button
                key={level}
                type="button"
                disabled={!allowed}
                onClick={() => onPress(level)}
                title={allowed ? liftLevelName(level) : restrictionMessage ?? 'Not available to you'}
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-lg border text-xs font-bold transition ${
                  current
                    ? 'border-amber-300 bg-amber-300 text-slate-950'
                    : lit
                      ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                      : allowed
                        ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/15'
                        : 'cursor-not-allowed border-white/5 bg-white/[0.02] text-slate-600'
                }`}
              >
                <span>{liftLevelShort(level)}</span>
                <span className="text-[9px] font-medium opacity-70">{level === 0 ? 'LL' : level === 1 ? 'Lobby' : level === 10 ? 'Roof' : `L${level}`}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onDoor('open')}
            disabled={car.door === 'open' || moving}
            className="min-h-[40px] rounded-lg border border-white/15 bg-white/[0.06] text-xs font-semibold text-slate-200 transition enabled:hover:bg-white/15 disabled:opacity-40"
          >
            Open doors
          </button>
          <button
            type="button"
            onClick={() => onDoor('close')}
            disabled={car.door === 'closed' || moving}
            className="min-h-[40px] rounded-lg border border-white/15 bg-white/[0.06] text-xs font-semibold text-slate-200 transition enabled:hover:bg-white/15 disabled:opacity-40"
          >
            Close doors
          </button>
          <button
            type="button"
            onClick={() => {
              doorZoneReach();
              onExit();
            }}
            disabled={!doorOpen}
            title={doorOpen ? 'Step out through the open doors' : 'Open the doors first'}
            className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-400 text-xs font-bold text-slate-950 transition enabled:hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-400"
          >
            <DoorOpen className="h-3.5 w-3.5" /> Step out
          </button>
        </div>
        {(message || restrictionMessage) && (
          <p className="mt-2 text-[11px] text-amber-200">{message ?? restrictionMessage}</p>
        )}
      </div>
    </div>
  );
};
