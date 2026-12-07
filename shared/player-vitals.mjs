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
 * Hunger and thirst are live survival state: they deplete with time and with
 * exertion, and are restored by real dining anchors in the world (the garden
 * terrace counters, the lobby/sky bars and the rooftop pool bar). Depletion
 * never damages health — there is no starvation punishment while the food
 * economy is still being designed — and the bars are clamped to 0..100.
 *
 * Plain ESM with no DOM access so node:test exercises exactly what the game
 * loop and the HUD run.
 */

export const VITALS_MAX = 100;

/** Survival depletion is live. Food and drink restore the same model. */
export const SURVIVAL_ENABLED = true;

/** Per-second stamina drain while sprinting, and recovery while not. */
export const STAMINA_DRAIN_PER_SECOND = 12;
export const STAMINA_REGEN_PER_SECOND = 8;
/** Recovery is slower while walking than while standing still. */
export const STAMINA_WALK_REGEN_SCALE = 0.45;

/**
 * Survival rates: a full hunger bar lasts about 90 minutes of standing still
 * and a full thirst bar about 70. Walking adds 15 %, sprinting 50 %.
 */
export const HUNGER_DRAIN_PER_SECOND = VITALS_MAX / (90 * 60);
export const THIRST_DRAIN_PER_SECOND = VITALS_MAX / (70 * 60);
export const SURVIVAL_WALK_SCALE = 1.15;
export const SURVIVAL_SPRINT_SCALE = 1.5;

/** What one real serving restores at a dining anchor. */
export const MEAL_RESTORE = 35;
export const DRINK_RESTORE = 30;

const MIN = 0;
const MAX = VITALS_MAX;

const clamp = (value, min = MIN, max = MAX) => Math.max(min, Math.min(max, value));

function numberOr(value, fallback) {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

const round1 = (value) => Math.round(value * 10) / 10;
// Survival bars move by a few thousandths of a point per frame, so they keep
// full precision and are only rounded for display. Rounding the stored value
// would discard every step and pin the bar at 100 forever.
const round6 = (value) => Math.round(value * 1e6) / 1e6;
const EPSILON = 1e-6;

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

  // Survival depletion runs on the same movement loop. Activity matters, and a
  // single step is clamped to one second above so a backgrounded tab cannot
  // drain a whole bar on resume.
  let hunger = numberOr(current.hunger, MAX);
  let thirst = numberOr(current.thirst, MAX);
  if (deltaSeconds > 0 && input.suspended !== true) {
    const scale = sprinting ? SURVIVAL_SPRINT_SCALE : input.moving === true ? SURVIVAL_WALK_SCALE : 1;
    hunger -= HUNGER_DRAIN_PER_SECOND * scale * deltaSeconds;
    thirst -= THIRST_DRAIN_PER_SECOND * scale * deltaSeconds;
  }
  hunger = clamp(hunger);
  thirst = clamp(thirst);

  if (
    Math.abs(health - current.health) < EPSILON &&
    Math.abs(stamina - current.stamina) < EPSILON &&
    Math.abs(hunger - current.hunger) < EPSILON &&
    Math.abs(thirst - current.thirst) < EPSILON
  ) {
    return current;
  }

  return {
    health: round1(health),
    stamina: round1(stamina),
    hunger: round6(hunger),
    thirst: round6(thirst),
    updatedAt: Date.now(),
  };
}

/**
 * Authoritative delta path for damage, healing, food and drink. Every change to
 * health, stamina, hunger or thirst goes through here so the same clamped model
 * is used by the movement loop, dining anchors and future systems.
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
    Math.abs(next.health - current.health) < EPSILON &&
    Math.abs(next.stamina - current.stamina) < EPSILON &&
    Math.abs(next.hunger - current.hunger) < EPSILON &&
    Math.abs(next.thirst - current.thirst) < EPSILON
  ) {
    return current;
  }
  return {
    ...next,
    health: round1(next.health),
    stamina: round1(next.stamina),
    hunger: round6(next.hunger),
    thirst: round6(next.thirst),
  };
}

/**
 * Eat or drink at a real dining anchor.
 *
 * `kind` comes from the anchor that was clicked: the garden terrace counters
 * serve a meal, the lobby/sky/pool bars serve a drink. Restoring is a delta on
 * the same model the movement loop drains, so nothing is fabricated.
 *
 * @param {{hunger:number,thirst:number}} state
 * @param {'meal'|'drink'|'both'} kind
 */
export function servedVitals(state, kind) {
  if (kind === 'meal') return applyVitals(state, { hunger: MEAL_RESTORE });
  if (kind === 'drink') return applyVitals(state, { thirst: DRINK_RESTORE });
  if (kind === 'both') return applyVitals(state, { hunger: MEAL_RESTORE, thirst: DRINK_RESTORE });
  return state ?? createPlayerVitals();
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
