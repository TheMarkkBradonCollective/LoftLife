import React, { useEffect, useRef } from 'react';
import { Compass, Hotel } from 'lucide-react';
import { Dialog, HudButton } from '../hud/primitives';
import { presentCityLabel } from '../game/cityLayout';
import { drawCityMap } from '../hud/cityMapDraw';
import type { WorldLocation } from '../game/types';
import {
  HOTEL_FLOORS,
  HOTEL_LOBBY_FLOOR,
  HOTEL_TOTAL_ROOMS,
  isHousekeepingFloor,
  roomRangeLabel,
} from '../../shared/hotel-layout.mjs';

interface CityMapModalProps {
  open: boolean;
  currentStreet: string;
  location: WorldLocation;
  playerPoseRef: React.MutableRefObject<{ x: number; z: number; yaw: number }>;
  /** Walk to a public destination's entrance. */
  onTravel?: (target: { x: number; z: number; label: string; yaw: number }) => void;
  /** Main-world access resolved by the server. */
  cityAccess?: { allowed: boolean; badge: string | null; title: string; message: string };
  onEnterCity?: () => void;
  onGoHotel?: () => void;
  onClose: () => void;
}

/**
 * The city map. The map data has been deleted and archived, so the outdoor map
 * shows the empty ground surface and the player's position only. The hotel
 * directory is interior information and stays available.
 */
export const CityMapModal: React.FC<CityMapModalProps> = ({
  open,
  currentStreet,
  location,
  playerPoseRef,
  cityAccess,
  onEnterCity,
  onGoHotel,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const frame = frameRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && frame && ctx) {
        const rect = frame.getBoundingClientRect();
        const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.max(320, Math.floor(rect.width * pixelRatio));
        const height = Math.max(240, Math.floor(Math.min(rect.width * 0.72, window.innerHeight * 0.52) * pixelRatio));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        drawCityMap(ctx, width, height, {
          mode: 'full',
          pose: playerPoseRef.current,
          pixelRatio,
        });
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [open, playerPoseRef]);

  if (!open) return null;

  const placeLabel =
    location === 'world'
      ? presentCityLabel(currentStreet).title
      : location === 'airport'
      ? 'TheCity International Airport'
      : location === 'clothing_store'
      ? 'LoftLife Threads'
      : location === 'lobby'
      ? 'LoftLife Meridian · Arrival Hall'
      : location === 'hallway'
      ? 'LoftLife Meridian · Residential Gallery'
      : location === 'resident_room'
      ? 'LoftLife Meridian · Guest Suite'
      : 'Your Loft Suite';

  return (
    <Dialog
      open
      onClose={onClose}
      variant="glass"
      size="xl"
      className="sm:!max-h-[94dvh] sm:!max-w-6xl"
      bodyClassName="!p-0 flex min-h-0 flex-1 flex-col overflow-hidden"
      title="The city"
      eyebrow={`You are at ${placeLabel}`}
      icon={<Compass className="h-5 w-5" />}
      closeLabel="Close City Map"
      testId="city-map"
    >
      {cityAccess && !cityAccess.allowed ? (
        <div className="border-b border-[var(--ll-lamp)]/25 bg-[var(--ll-lamp)]/[0.07] px-4 py-3 md:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-[var(--ll-lamp)]/40 bg-[var(--ll-lamp)]/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.18em] text-[var(--ll-lamp)]">
              Under development
            </span>
            <span className="text-xs text-slate-300">The map stays available for reference.</span>
          </div>
          <h3 className="mt-1.5 font-display text-sm font-bold text-white">{cityAccess.title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{cityAccess.message}</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <HudButton
              size="sm"
              variant="primary"
              theme="light"
              icon={<Hotel className="h-4 w-4" />}
              onClick={onGoHotel}
            >
              Go to the Meridian
            </HudButton>
          </div>
        </div>
      ) : cityAccess?.allowed ? (
        <div className="border-b border-white/10 bg-white/[0.03] px-4 py-2.5 md:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-emerald-400/40 bg-emerald-400/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
              {cityAccess.badge ?? 'Authorized access'}
            </span>
            <span className="text-xs text-slate-300">
              Your account may enter TheCity while it is under development.
            </span>
            <HudButton
              size="sm"
              variant="primary"
              theme="light"
              icon={<Compass className="h-4 w-4" />}
              onClick={onEnterCity}
              className="ml-auto"
            >
              Enter TheCity
            </HudButton>
          </div>
        </div>
      ) : null}

      <div className="flex-1 overflow-y-auto p-3 md:p-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 flex flex-col gap-2">
          <div ref={frameRef} className="min-h-[220px] w-full">
            <canvas
              ref={canvasRef}
              className="h-auto w-full rounded-xl border border-white/10 bg-[#101714]"
            />
          </div>
          <p className="px-1 text-xs text-slate-400">
            The world surface is empty. The previous city map is archived and will be rebuilt from
            scratch.
          </p>
        </div>

        <aside className="flex flex-col gap-3 min-w-0">
          <section className="rounded-xl border border-white/10 bg-white/[0.025] overflow-hidden">
            <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
              <Hotel className="w-3.5 h-3.5 text-[var(--ll-lamp)]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Casino Directory
              </h3>
              <span className="ml-auto text-xs text-slate-400">{HOTEL_TOTAL_ROOMS} suites</span>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-white/5">
              <div className="px-3 py-1.5 flex items-center justify-between text-xs">
                <span className="text-slate-300">Floor {HOTEL_LOBBY_FLOOR} · Lobby</span>
                <span className="text-slate-500">Reception</span>
              </div>
              {[...HOTEL_FLOORS].reverse().map((floor) => (
                <div
                  key={floor}
                  className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-300">Floor {floor}</span>
                  <span className="text-slate-500 text-right">
                    {roomRangeLabel(floor)}
                    {isHousekeepingFloor(floor) ? ' · Housekeeping' : ''}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <div className="px-4 pb-[calc(16px+var(--ll-safe-bottom,0px))] bg-[#080c0a] pt-2">
        <div className="text-xs uppercase tracking-[0.18em] text-slate-500">No public destinations</div>
      </div>
    </Dialog>
  );
};
