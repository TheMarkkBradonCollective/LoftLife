import React, { useEffect, useRef } from 'react';
import { Compass, Hotel, MapPin, Sparkles, TrainFront, X } from 'lucide-react';
import { CITY_LAYOUT, presentCityLabel } from '../game/cityLayout';
import { drawCityMap } from '../hud/cityMapDraw';
import type { WorldLocation } from '../game/types';
import {
  HOTEL_FLOORS,
  HOTEL_LOBBY_FLOOR,
  HOTEL_TOTAL_ROOMS,
  isHousekeepingFloor,
  roomRangeLabel,
} from '../../shared/hotel-layout.mjs';
import { CITY_VENUES, venueWorldX } from '../game/venues';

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

const LANDMARKS = [
  {
    id: 'hotel',
    name: 'LoftLife Meridian & Resort',
    detail: 'W St · 28th St · Airport District · 65 suites',
    color: 'var(--ll-lamp)',
    x: CITY_LAYOUT.hotelCenter.x,
    z: CITY_LAYOUT.hotelCenter.z,
  },
  {
    id: 'airport',
    name: 'TheCity International Airport',
    detail: 'X–Y St · 28th–29th St · Terminal 1',
    color: '#38bdf8',
    x: CITY_LAYOUT.airportCenter.x,
    z: CITY_LAYOUT.airportCenter.z,
  },
  {
    id: 'store',
    name: 'LoftLife Threads',
    detail: 'N St · 19th St · Retail & Food District',
    color: '#fbbf24',
    x: CITY_LAYOUT.clothingStoreCenter.x,
    z: CITY_LAYOUT.clothingStoreCenter.z,
  },
  {
    id: 'salon',
    name: 'The Salon',
    detail: 'LoftLife Plaza · Civic Core',
    color: '#f472b6',
    x: CITY_LAYOUT.salonPos.x,
    z: CITY_LAYOUT.salonPos.z,
  },
] as const;

export const CityMapModal: React.FC<CityMapModalProps> = ({
  open,
  currentStreet,
  location,
  playerPoseRef,
  onTravel,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 md:p-4">
      <div className="flex w-full max-w-6xl max-h-[94vh] flex-col overflow-hidden rounded-2xl border border-[var(--ll-line)] bg-[var(--ll-night)] text-[var(--ll-cream)] shadow-[var(--ll-shadow)]">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--ll-line)] bg-[var(--ll-panel)] px-4 py-3 md:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-[var(--ll-lamp)]/10 border border-[var(--ll-lamp)]/25">
              <Compass className="w-5 h-5 text-[var(--ll-lamp)] shrink-0" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm md:text-base font-bold leading-tight text-white truncate">
                The city
              </h2>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-[var(--ll-lamp)] shrink-0" />
                <span className="truncate">You are at {placeLabel}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close City Map"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cityAccess && !cityAccess.allowed ? (
          <div className="border-b border-[var(--ll-lamp)]/25 bg-[var(--ll-lamp)]/[0.07] px-4 py-3 md:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[var(--ll-lamp)]/40 bg-[var(--ll-lamp)]/15 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[var(--ll-lamp)]">
                Under development
              </span>
              <span className="text-[10px] text-slate-300">The map stays available for reference.</span>
            </div>
            <h3 className="mt-1.5 font-display text-sm font-bold text-white">{cityAccess.title}</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{cityAccess.message}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onGoHotel}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--ll-lamp)] px-3 text-[11px] font-bold text-[var(--ll-lamp-ink)]"
              >
                <Hotel className="h-3.5 w-3.5" /> Go to the Grand Hotel
              </button>
            </div>
          </div>
        ) : cityAccess?.allowed ? (
          <div className="border-b border-white/10 bg-white/[0.03] px-4 py-2.5 md:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-400/40 bg-emerald-400/15 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                {cityAccess.badge ?? 'Authorized access'}
              </span>
              <span className="text-[10px] text-slate-300">
                Your account may enter TheCity while it is under development.
              </span>
              <button
                type="button"
                onClick={onEnterCity}
                className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-400 px-3 text-[11px] font-bold text-[#062015]"
              >
                <Compass className="h-3.5 w-3.5" /> Enter TheCity
              </button>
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
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1 text-[10px] text-slate-400">
              {CITY_LAYOUT.districts.map((district) => (
                <span key={district.id} className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm border"
                    style={{ backgroundColor: district.color, borderColor: district.color }}
                  />
                  <span className="text-slate-300">{district.shortName}</span>
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[10px] md:text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--ll-lamp)]" />
                Hotel
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8]" />
                Airport
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#fbbf24]" />
                Clothing store
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#f472b6]" />
                Salon
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#fbbf24]" />
                Bus stop
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8]" />
                Rail station
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#38bdf8]" />
                16th St viaduct
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-1 rounded-full bg-[var(--ll-lamp)]/80" />
                M St boulevard · 8 lanes
              </span>
              <span className="hidden text-slate-500 sm:inline">M = map · Shift = sprint</span>
            </div>
          </div>

          <aside className="flex flex-col gap-3 min-w-0">
            <section className="rounded-xl border border-white/10 bg-white/[0.025] overflow-hidden">
              <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[var(--ll-lamp)]" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                  City Landmarks
                </h3>
              </div>
              <ul className="divide-y divide-white/5">
                {LANDMARKS.map((landmark) => (
                  <li key={landmark.id} className="px-3 py-2 flex items-start gap-2.5">
                    <span
                      className="mt-1 w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: landmark.color }}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-100 truncate">
                        {landmark.name}
                      </div>
                      <div className="text-[10px] text-slate-400">{landmark.detail}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-white/10 bg-white/[0.025] overflow-hidden">
              <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
                <Hotel className="w-3.5 h-3.5 text-[var(--ll-lamp)]" />
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                  Casino Directory
                </h3>
                <span className="ml-auto text-[9px] text-slate-400">
                  {HOTEL_TOTAL_ROOMS} suites
                </span>
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-white/5">
                <div className="px-3 py-1.5 flex items-center justify-between text-[10px]">
                  <span className="text-slate-300">Floor {HOTEL_LOBBY_FLOOR} · Lobby</span>
                  <span className="text-slate-500">Reception</span>
                </div>
                {[...HOTEL_FLOORS].reverse().map((floor) => (
                  <div
                    key={floor}
                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[10px]"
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

            <section className="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 flex items-start gap-2.5">
              <TrainFront className="w-4 h-4 text-[#38bdf8] mt-0.5 shrink-0" />
              <div className="text-[10px] leading-relaxed text-slate-400">
                <span className="text-slate-200 font-semibold">Transit</span> · Yellow dots are
                sidewalk bus pads. Blue dots are 16th Street stations. The bus waits in the
                lane beside the pad. Airport Express ends at the terminal curb on 28th St.
              </div>
            </section>
          </aside>
        </div>

        <div className="px-4 pb-4 bg-[#080c0a]">
          <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500 mb-2">
            Public destinations
            {cityAccess && !cityAccess.allowed ? (
              <span className="ml-2 normal-case tracking-normal text-[var(--ll-lamp)]/80">
                closed while the city is under development
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-28 overflow-y-auto pr-1">
            {CITY_VENUES.map((venue) => (
              <button
                key={venue.id}
                type="button"
                disabled={!onTravel || cityAccess?.allowed === false}
                onClick={() =>
                  onTravel?.({
                    x: venue.arrivalPos.x,
                    z: venue.arrivalPos.z,
                    label: venue.name,
                    yaw: Math.atan2(
                      venueWorldX((venue.u0 + venue.u1) / 2, (venue.z0 + venue.z1) / 2) - venue.arrivalPos.x,
                      (venue.z0 + venue.z1) / 2 - venue.arrivalPos.z
                    ),
                  })
                }
                className="text-left rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 hover:border-[var(--ll-lamp)]/50 hover:bg-white/[0.06] disabled:opacity-50 transition-colors"
              >
                <div className="text-[11px] font-semibold text-slate-100 truncate">{venue.name}</div>
                <div className="text-[10px] text-slate-500 truncate">{venue.district}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
