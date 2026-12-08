import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Building2, Home } from 'lucide-react';
import { sfx } from '../game/audio';
import { HOTEL_RESIDENTS } from '../game/catalog';
import {
  elevatorStops as hotelElevatorStops,
  guestElevatorStops,
  ENTERTAINMENT_FLOOR,
  HOTEL_TOTAL_ROOMS,
} from '../../shared/hotel-layout.mjs';
import { BUILDING_NAME } from '../../shared/resort-architecture.mjs';
import { Dialog } from '../hud/primitives';
import type { ActiveResident, WorldLocation } from '../game/types';

interface ElevatorPanelModalProps {
  open: boolean;
  currentLocation: WorldLocation;
  currentFloor: number;
  playerSuiteFloor: number;
  playerSuiteNumber: string;
  playerName: string;
  guestMode: boolean;
  targetVisitResident: ActiveResident | null;
  onArriveFloor: (floor: 'L' | 'B1' | number) => void;
  onClose: () => void;
}

export const ElevatorPanelModal: React.FC<ElevatorPanelModalProps> = ({
  open,
  currentLocation,
  currentFloor,
  playerSuiteFloor,
  playerSuiteNumber,
  playerName,
  guestMode,
  targetVisitResident,
  onArriveFloor,
  onClose,
}) => {
  const [travelingTo, setTravelingTo] = useState<'L' | 'B1' | number | null>(null);
  const [displayFloor, setDisplayFloor] = useState<string>('L');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setTravelingTo(null);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      return;
    }
    setDisplayFloor(currentLocation === 'lobby' ? 'L' : String(currentFloor));
  }, [open, currentLocation, currentFloor]);

  // Nine levels, 281 suites. The shared layout owns the stop list so the
  // elevator, the floor plaques and the map cannot disagree. Guests see the
  // lobby, the entertainment floor and the residential floor holding their room.
  const elevatorStops = hotelElevatorStops() as {
    id: 'L' | 'B1' | number;
    label: string;
    description: string;
  }[];
  const availableStops = guestMode
    ? (guestElevatorStops(playerSuiteNumber) as typeof elevatorStops)
    : elevatorStops;
  const activeStopId: 'L' | 'B1' | number =
    currentLocation === 'lobby' ? 'L' : currentLocation === 'marketplace' ? 'B1' : currentFloor;
  const floorLabel = (id: 'L' | 'B1' | number) =>
    id === 'L' ? 'Main Lobby' : id === 'B1' ? 'Marketplace (B1)' : `Floor ${id}`;

  const handleSelectFloor = (stopId: 'L' | 'B1' | number) => {
    if (travelingTo) return;
    if (stopId === activeStopId) {
      onClose();
      return;
    }
    sfx.playClick();
    setTravelingTo(stopId);
    const startNum = currentLocation === 'lobby' ? 1 : currentLocation === 'marketplace' ? 0 : currentFloor;
    const endNum = stopId === 'L' ? 1 : stopId === 'B1' ? 0 : stopId;
    const midNum = startNum < endNum ? startNum + 1 : Math.max(0, startNum - 1);

    window.setTimeout(() => setDisplayFloor(midNum === 1 ? 'L' : midNum === 0 ? 'B1' : String(midNum)), 300);
    timerRef.current = window.setTimeout(() => {
      setDisplayFloor(stopId === 'L' ? 'L' : stopId === 'B1' ? 'B1' : String(stopId));
      sfx.playElevatorDing();
      setTravelingTo(null);
      onArriveFloor(stopId);
    }, 850);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="glass"
      size="sm"
      title={BUILDING_NAME}
      eyebrow={
        travelingTo
          ? `Riding to ${floorLabel(travelingTo)}`
          : targetVisitResident
            ? `Visit cleared: ${targetVisitResident.name} · Floor ${targetVisitResident.floor} · Suite ${targetVisitResident.roomNumber}`
            : `${HOTEL_TOTAL_ROOMS} suites · choose a floor`
      }
      icon={<ArrowUpDown className="w-5 h-5" aria-hidden="true" />}
      headerExtra={
        <span className="ll-t-mono rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-base font-bold text-white">
          {displayFloor}
        </span>
      }
      closeLabel="Close elevator panel"
      testId="elevator-panel"
    >
      <div className="space-y-2">
        {availableStops.map((stop) => {
          const isHere = activeStopId === stop.id && !travelingTo;
          const isTargetVisit = targetVisitResident?.floor === stop.id;
          const floorResidents =
            stop.id === ENTERTAINMENT_FLOOR ? [] : HOTEL_RESIDENTS.filter((r) => r.floor === stop.id);
          const traveling = travelingTo === stop.id;

          return (
            <button
              key={String(stop.id)}
              type="button"
              disabled={Boolean(travelingTo)}
              onClick={() => handleSelectFloor(stop.id)}
              aria-current={isHere ? 'true' : undefined}
              className={`ll-focus flex w-full min-h-[64px] items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-colors disabled:opacity-80 ${
                traveling
                  ? 'll-btn--lamp border-transparent text-white'
                  : isHere
                    ? 'border-white/25 bg-white/[0.10] text-white'
                    : isTargetVisit
                      ? 'border-[var(--lav)] bg-[var(--lav)]/10 text-white'
                      : 'border-white/10 bg-white/[0.04] text-white/90 hover:bg-white/[0.08]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span
                  className={`ll-t-mono flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                    traveling
                      ? 'bg-black/15 text-white'
                      : isHere || isTargetVisit
                        ? 'bg-white text-[var(--ll-ink)]'
                        : 'bg-white/10 text-white/80'
                  }`}
                >
                  {stop.id}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span>{stop.label}</span>
                    {stop.id === playerSuiteFloor && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pink)]">
                        <Home className="h-3 w-3" aria-hidden="true" /> {playerName} ({playerSuiteNumber})
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-white/65">
                    {floorResidents.length > 0
                      ? floorResidents.map((r) => `${r.roomNumber} ${r.name}`).join(' · ')
                      : stop.description}
                  </span>
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-white/75">
                {traveling ? (
                  'Moving…'
                ) : isHere ? (
                  'You are here'
                ) : isTargetVisit ? (
                  'Go here'
                ) : (
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </Dialog>
  );
};
