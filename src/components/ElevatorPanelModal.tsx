import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Building2, Home, X } from 'lucide-react';
import { sfx } from '../game/audio';
import { HOTEL_RESIDENTS } from '../game/catalog';
import {
  elevatorStops as hotelElevatorStops,
  guestElevatorStops,
  ENTERTAINMENT_FLOOR,
  HOTEL_TOTAL_ROOMS,
} from '../../shared/hotel-layout.mjs';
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

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  // Nine levels, 65 suites. The shared layout owns the stop list so the
  // elevator, the floor plaques and the city map cannot disagree. A guest sees
  // the lobby, the casino level and the residential floor holding their suite.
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 pointer-events-auto">
      <div className="w-[min(450px,94vw)] rounded-2xl bg-[var(--ll-panel)] border border-[var(--ll-lamp)]/40 text-slate-100 neon-panel-glow overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--ll-lamp)]/15 flex items-center justify-between bg-[var(--ll-panel-raised)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--ll-lamp)]/12 border border-[var(--ll-lamp)]/50 flex items-center justify-center font-mono-tabular text-base font-bold text-[var(--ll-lamp)]">
              {displayFloor}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white flex items-center gap-1.5">
                <ArrowUpDown className="w-4 h-4 text-[var(--ll-lamp)]" />
                Grand Hotel
              </h2>
              <p className="text-xs text-slate-400">
                {travelingTo
                  ? `Riding to ${floorLabel(travelingTo)}...`
                  : targetVisitResident
                  ? `Visit cleared: ${targetVisitResident.name} is on Floor ${targetVisitResident.floor} (Suite ${targetVisitResident.roomNumber})`
                  : `${HOTEL_TOTAL_ROOMS} suites · select a floor`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close elevator panel"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Floor Buttons */}
        <div className="p-4 space-y-2">
          {availableStops.map((stop) => {
            const isHere = activeStopId === stop.id && !travelingTo;
            const isTargetVisit = targetVisitResident?.floor === stop.id;
            const floorResidents =
              stop.id === ENTERTAINMENT_FLOOR ? [] : HOTEL_RESIDENTS.filter((r) => r.floor === stop.id);

            return (
              <button
                key={String(stop.id)}
                type="button"
                disabled={Boolean(travelingTo)}
                onClick={() => handleSelectFloor(stop.id)}
                className={`w-full p-3.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                  travelingTo === stop.id
                    ? 'bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)] border-[var(--ll-lamp)]'
                    : isHere
                    ? 'bg-[#142618] border-[var(--ll-lamp)]/60 text-white'
                    : isTargetVisit
                    ? 'bg-[#1a2e16] border-[var(--ll-lamp)] text-white hover:bg-[#223d1c]'
                    : 'bg-[#101613] border-white/10 text-slate-200 hover:bg-[#161f1a]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono-tabular text-sm font-bold shrink-0 ${
                      travelingTo === stop.id
                        ? 'bg-black/15 text-[var(--ll-lamp-ink)]'
                        : isHere || isTargetVisit
                        ? 'bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)]'
                        : 'bg-white/8 text-[var(--ll-lamp)]'
                    }`}
                  >
                    {stop.id}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold flex items-center gap-2">
                      <span>{stop.label}</span>
                      {stop.id === playerSuiteFloor && (
                        <span
                          className={`text-[11px] font-medium inline-flex items-center gap-1 ${
                            travelingTo === stop.id ? 'text-[var(--ll-lamp-ink)]' : 'text-[var(--ll-lamp)]'
                          }`}
                        >
                          · <Home className="w-3 h-3" /> {playerName} ({playerSuiteNumber})
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs truncate ${
                        travelingTo === stop.id ? 'text-[#0b240b]' : 'text-slate-400'
                      }`}
                    >
                      {floorResidents.length > 0
                        ? floorResidents.map((r) => `${r.roomNumber} ${r.name}`).join(' · ')
                        : stop.description}
                    </div>
                  </div>
                </div>

                <span
                  className={`text-xs font-semibold shrink-0 whitespace-nowrap ${
                    travelingTo === stop.id
                      ? 'text-[var(--ll-lamp-ink)]'
                      : isHere || isTargetVisit
                      ? 'text-[var(--ll-lamp)]'
                      : 'text-slate-400'
                  }`}
                >
                  {travelingTo === stop.id ? (
                    'Moving...'
                  ) : isHere ? (
                    'Current Floor'
                  ) : isTargetVisit ? (
                    'Go Here'
                  ) : (
                    <Building2 className="w-4 h-4" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
