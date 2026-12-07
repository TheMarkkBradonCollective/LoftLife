/**
 * Vehicle HUD contract, resolved from real vehicle state.
 *
 * LoftLife has no player-owned vehicles yet, so the vehicle HUD appears only
 * when the player is actually aboard a live vehicle. `resolveVehicleHud`
 * returns null when nobody is riding: walking never shows a speedometer, and no
 * value is invented. Each field is emitted only when the caller supplies real
 * data for it, so a future vehicle system can light up fuel, engine, seatbelt,
 * indicators, condition and gear one at a time without touching the HUD.
 *
 * Expected input shape (all optional except `vehicle`):
 *   {
 *     riding: boolean,
 *     vehicle: {id, kind: 'bus'|'rail'|'taxi'|'car'|'bike'|string, label, lineLabel?, destinationLabel?, seats?, riders?, fuel?, engineOn?, condition?, indicators?, gear?, seatbelt?},
 *     speedKph?: number,
 *   }
 */

export const VEHICLE_HUD_FIELDS = Object.freeze([
  'speed',
  'fuel',
  'engine',
  'seatbelt',
  'indicators',
  'condition',
  'gear',
]);

export const VEHICLE_KIND_INFO = Object.freeze({
  bus: { label: 'Bus', mode: 'transit' },
  rail: { label: 'Rail', mode: 'transit' },
  taxi: { label: 'Taxi', mode: 'transit' },
  car: { label: 'Car', mode: 'driving' },
  bike: { label: 'Bike', mode: 'driving' },
});

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {unknown} value */
export function vehicleKindInfo(value) {
  return VEHICLE_KIND_INFO[value] ?? { label: 'Vehicle', mode: 'driving' };
}

/**
 * @param {{
 *   riding?: boolean,
 *   vehicle?: Record<string, any> | null,
 *   speedKph?: number,
 * }} input
 * @returns {null | {
 *   kind: string,
 *   kindLabel: string,
 *   mode: 'transit' | 'driving',
 *   label: string,
 *   line: string | null,
 *   destination: string | null,
 *   occupancy: {used: number, total: number} | null,
 *   fields: Record<string, number | boolean | string>,
 * }}
 */
export function resolveVehicleHud(input = {}) {
  const vehicle = input.vehicle;
  if (input.riding !== true || !vehicle || typeof vehicle !== 'object') return null;

  const kind = typeof vehicle.kind === 'string' && vehicle.kind ? vehicle.kind : 'vehicle';
  const info = vehicleKindInfo(kind);
  const fields = {};

  // Live speed is measured from the vehicle position by the HUD; it is only
  // reported when the caller measured a real value.
  if (isFiniteNumber(input.speedKph) && input.speedKph >= 0) {
    fields.speed = Math.round(input.speedKph);
  }
  // The remaining fields are forwarded only when the vehicle system provides
  // them. Nothing defaults to a fabricated reading.
  if (isFiniteNumber(vehicle.fuel)) fields.fuel = Math.round(Math.max(0, Math.min(100, vehicle.fuel)));
  if (typeof vehicle.engineOn === 'boolean') fields.engine = vehicle.engineOn;
  if (typeof vehicle.seatbelt === 'boolean') fields.seatbelt = vehicle.seatbelt;
  if (typeof vehicle.indicators === 'string' && vehicle.indicators) fields.indicators = vehicle.indicators;
  if (isFiniteNumber(vehicle.condition)) fields.condition = Math.round(Math.max(0, Math.min(100, vehicle.condition)));
  if (typeof vehicle.gear === 'string' && vehicle.gear) fields.gear = vehicle.gear;
  else if (isFiniteNumber(vehicle.gear)) fields.gear = String(vehicle.gear);

  const riders = Array.isArray(vehicle.riders) ? vehicle.riders.length : null;
  const seats = isFiniteNumber(vehicle.seats) ? Math.round(vehicle.seats) : null;
  const occupancy = seats && seats > 0 ? { used: riders ?? 0, total: seats } : null;

  return {
    kind,
    kindLabel: info.label,
    mode: info.mode,
    label: typeof vehicle.label === 'string' && vehicle.label ? vehicle.label : info.label,
    line: typeof vehicle.lineLabel === 'string' && vehicle.lineLabel ? vehicle.lineLabel : null,
    destination:
      typeof vehicle.destinationLabel === 'string' && vehicle.destinationLabel
        ? vehicle.destinationLabel
        : null,
    occupancy,
    fields,
  };
}

/** Speed in km/h from a position delta, for both metric and imperial HUDs. */
export function speedFromMotion(deltaMetres, deltaSeconds) {
  if (!isFiniteNumber(deltaMetres) || !isFiniteNumber(deltaSeconds) || deltaSeconds <= 0) return 0;
  const metresPerSecond = Math.abs(deltaMetres) / deltaSeconds;
  return metresPerSecond * 3.6;
}
