/**
 * Player vitals: health, stamina, hunger and thirst.
 *
 * Health and stamina are live player state:
 *   - stamina drains while the avatar is actually sprinting and recovers while
 *     walking, standing still or riding, so the bar is driven by the movement
 *     loop and not by a timer;
 *   - health is the same value future damage, falls or healing call through
 *     `applyVitals`, and is displayed verbatim until those systems exist.
 *
 * Hunger and thirst are carried in the model and shown in the HUD at 100 % for
 * every player. Depletion is deliberately not implemented: `SURVIVAL_ENABLED`
 * is the single switch the survival systems will flip when food and drink
 * arrive, and until then `nextVitals` pins both to full and nothing penalises
 * the player.
 *
 * Plain ESM with no DOM access so node:test exercises exactly what the game
 * loop and the HUD run.
 */

export const VITALS_MAX = 100;

/** Survival depletion is not implemented yet. Flip when food and drink exist. */
export const SURVIVAL_ENABLED = false;

/** Per-second stamina drain while sprinting, and recovery while not. */
export const STAMINA_DRAIN_PER_SECOND = 12;
export const STAMINA_REGEN_PER_SECOND = 8;
/** Recovery is slower while walking than while standing still. */
export const STAMINA_WALK_REGEN_SCALE = 0.45;

const MIN = 0;
const MAX = VITALS_MAX;

const clamp = (value, min = MIN, max = MAX) => Math.max(min, Math.min(max, value));

function numberOr(value, fallback) {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

const round1 = (value) => Math.round(value * 10) / 10;

/** Everyone starts at full. */
export function createPlayerVitals(overrides = {}) {
  return {
    health: clamp(numberOr(overrides.health, MAX)),
    stamina: clamp(numberOr(overrides.stamina, MAX)),
    hunger: clamp(numberOr(overrides.hunger, MAX)),
    thirst: clamp(numberOr(overrides.thirst, MAX)),
    /** Wall-clock of the last change, for debugging and future sync. */
    updatedAt: 0,
  };
}

/**
 * One movement-loop step. Returns the same object when nothing changed so the
 * render loop can call it every frame without allocating or re-rendering.
 *
 * @param {{health:number,stamina:number,hunger:number,thirst:number,updatedAt:number}} state
 * @param {{deltaSeconds?:number, sprinting?:boolean, moving?:boolean, inVehicle?:boolean, suspended?:boolean}} input
 */
export function nextVitals(state, input = {}) {
  const current = state ?? createPlayerVitals();
  // A single step never spans more than a second, so a backgrounded tab that
  // resumes with a huge clock delta cannot drain the whole bar at once.
  const deltaSeconds = clamp(numberOr(input.deltaSeconds, 0), 0, 1);
  const sprinting = input.sprinting === true && input.moving !== false && input.inVehicle !== true;
  let stamina = numberOr(current.stamina, MAX);
  if (deltaSeconds > 0 && input.suspended !== true) {
    if (sprinting) {
      stamina -= STAMINA_DRAIN_PER_SECOND * deltaSeconds;
    } else {
      const scale = input.moving === true ? STAMINA_WALK_REGEN_SCALE : 1;
      stamina += STAMINA_REGEN_PER_SECOND * scale * deltaSeconds;
    }
  }
  stamina = clamp(stamina);

  // No damage sources exist yet; health is still carried and displayed.
  const health = clamp(numberOr(current.health, MAX));

  // Pinned at full until the survival systems land.
  const hunger = SURVIVAL_ENABLED ? clamp(numberOr(current.hunger, MAX)) : MAX;
  const thirst = SURVIVAL_ENABLED ? clamp(numberOr(current.thirst, MAX)) : MAX;

  if (
    round1(health) === round1(current.health) &&
    round1(stamina) === round1(current.stamina) &&
    round1(hunger) === round1(current.hunger) &&
    round1(thirst) === round1(current.thirst)
  ) {
    return current;
  }

  return {
    health: round1(health),
    stamina: round1(stamina),
    hunger: round1(hunger),
    thirst: round1(thirst),
    updatedAt: Date.now(),
  };
}

/**
 * Authoritative delta path for future systems (damage, healing, food, drink,
 * oxygen, temperature). Hunger and thirst deltas are applied only once survival
 * is enabled, so a caller cannot drain them ahead of the feature.
 */
export function applyVitals(state, delta = {}) {
  const current = state ?? createPlayerVitals();
  const next = {
    health: clamp(numberOr(current.health, MAX) + numberOr(delta.health, 0)),
    stamina: clamp(numberOr(current.stamina, MAX) + numberOr(delta.stamina, 0)),
    hunger: SURVIVAL_ENABLED
      ? clamp(numberOr(current.hunger, MAX) + numberOr(delta.hunger, 0))
      : MAX,
    thirst: SURVIVAL_ENABLED
      ? clamp(numberOr(current.thirst, MAX) + numberOr(delta.thirst, 0))
      : MAX,
    updatedAt: Date.now(),
  };
  if (
    round1(next.health) === round1(current.health) &&
    round1(next.stamina) === round1(current.stamina) &&
    round1(next.hunger) === round1(current.hunger) &&
    round1(next.thirst) === round1(current.thirst)
  ) {
    return current;
  }
  return next;
}

/** HUD-facing projection. Rounding happens here, not in the components. */
export function vitalsForDisplay(state) {
  const current = state ?? createPlayerVitals();
  const entry = (label, value, max = MAX) => ({
    label,
    value: Math.round(clamp(value)),
    percent: Math.round((clamp(value) / max) * 100),
  });
  return {
    survivalEnabled: SURVIVAL_ENABLED,
    health: entry('Health', current.health),
    stamina: entry('Stamina', current.stamina),
    hunger: entry('Hunger', current.hunger),
    thirst: entry('Thirst', current.thirst),
  };
}
