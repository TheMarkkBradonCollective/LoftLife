import React, { useEffect, useRef, useState } from 'react';
import { Fuel, Gauge, Users } from 'lucide-react';
import { resolveVehicleHud, speedFromMotion } from '../../shared/vehicle-hud.mjs';

export interface VehicleHudVehicle {
  id: string;
  kind: string;
  label: string;
  lineLabel?: string | null;
  destinationLabel?: string | null;
  seats?: number;
  riders?: unknown[];
  x: number;
  z: number;
  /** Future vehicle systems report these; absent values are never invented. */
  fuel?: number;
  engineOn?: boolean;
  seatbelt?: boolean;
  indicators?: string;
  condition?: number;
  gear?: string | number;
}

interface VehicleHudProps {
  riding: boolean;
  vehicle: VehicleHudVehicle | null;
  compact?: boolean;
  accent: string;
}

/**
 * Vehicle HUD, driven entirely by real vehicle state.
 *
 * FRIENDR has no player-owned vehicles yet, so this renders only while the
 * player is actually aboard a live vehicle (the FRIENDR Line bus, rail or taxi).
 * Walking shows nothing. Speed is measured from the vehicle's actual position
 * over time, and fuel/engine/seatbelt/indicators/condition/gear appear only
 * when the vehicle system starts reporting them.
 */
export const VehicleHud: React.FC<VehicleHudProps> = ({ riding, vehicle, compact = false, accent }) => {
  const [speedKph, setSpeedKph] = useState(0);
  const trackRef = useRef<{ x: number; z: number; at: number } | null>(null);
  // The vehicle object is rebuilt on every server tick; the measuring loop only
  // restarts when the player boards or leaves, and reads the latest position
  // through this ref.
  const vehicleRef = useRef(vehicle);
  vehicleRef.current = vehicle;
  const vehicleId = vehicle?.id ?? null;

  useEffect(() => {
    trackRef.current = null;
    setSpeedKph(0);
    if (!riding || !vehicleId) return undefined;
    let frame = 0;
    let lastPublish = 0;
    const sample = (now: number) => {
      frame = requestAnimationFrame(sample);
      const current = vehicleRef.current;
      if (!current) return;
      const track = trackRef.current;
      trackRef.current = { x: current.x, z: current.z, at: now };
      if (!track) return;
      const seconds = (now - track.at) / 1000;
      if (seconds < 0.15) return;
      const distance = Math.hypot(current.x - track.x, current.z - track.z);
      const next = Math.min(260, speedFromMotion(distance, seconds));
      if (now - lastPublish < 180) return;
      lastPublish = now;
      setSpeedKph((previous) => (Math.abs(previous - next) >= 1 ? next : previous));
    };
    frame = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(frame);
  }, [riding, vehicleId]);

  const hud = resolveVehicleHud({ riding, vehicle, speedKph });
  if (!hud) return null;

  const hasSpeed = typeof hud.fields.speed === 'number';
  const speed = hasSpeed ? (hud.fields.speed as number) : null;

  return (
    <section
      className="ll-hud-panel ll-vehicle"
      data-hud="vehicle"
      aria-label={`Vehicle: ${hud.label}`}
      style={{ ['--ll-accent' as string]: accent } as React.CSSProperties}
    >
      <div className="ll-vehicle__main">
        <div className="ll-vehicle__speed">
          <Gauge className="ll-vehicle__gauge" aria-hidden="true" />
          <span className="ll-vehicle__value" aria-label={speed === null ? 'Speed unavailable' : `${speed} kilometres per hour`}>
            {speed === null ? '—' : speed}
          </span>
          <span className="ll-vehicle__unit">km/h</span>
        </div>
        <div className="ll-vehicle__identity">
          <span className="ll-vehicle__kind">{hud.kindLabel}</span>
          <span className="ll-vehicle__label" title={hud.label}>
            {hud.line ?? hud.label}
          </span>
        </div>
        {hud.occupancy ? (
          <span className="ll-vehicle__seats" title={`${hud.occupancy.used} of ${hud.occupancy.total} seats`}>
            <Users className="h-3 w-3" aria-hidden="true" />
            {hud.occupancy.used}/{hud.occupancy.total}
          </span>
        ) : null}
      </div>

      <div className="ll-vehicle__meta">
        {hud.destination ? <span>→ {hud.destination}</span> : null}
        {typeof hud.fields.fuel === 'number' ? (
          <span>
            <Fuel className="inline h-2.5 w-2.5" aria-hidden="true" /> {hud.fields.fuel}%
          </span>
        ) : null}
        {typeof hud.fields.gear === 'string' ? <span>Gear {hud.fields.gear}</span> : null}
        {typeof hud.fields.engine === 'boolean' ? <span>Engine {hud.fields.engine ? 'on' : 'off'}</span> : null}
        {typeof hud.fields.seatbelt === 'boolean' ? (
          <span>Belt {hud.fields.seatbelt ? 'on' : 'off'}</span>
        ) : null}
        {typeof hud.fields.indicators === 'string' ? <span>{hud.fields.indicators}</span> : null}
        {typeof hud.fields.condition === 'number' ? <span>Condition {hud.fields.condition}%</span> : null}
        {compact && !hud.destination ? <span>{hud.label}</span> : null}
      </div>
    </section>
  );
};
