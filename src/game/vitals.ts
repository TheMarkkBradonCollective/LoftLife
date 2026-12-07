/**
 * Live player vitals store.
 *
 * The 3D movement loop writes here (`tickVitals`) and the HUD reads with
 * `usePlayerVitals`. There is no second copy of health or stamina anywhere: the
 * HUD is a projection of this store.
 *
 * Hunger and thirst use the same store: the movement loop drains them and the
 * dining anchors in the world (garden terrace, sky bar, pool bar) restore them
 * through `serve`. See shared/player-vitals.mjs for the rates.
 */
import { useSyncExternalStore } from 'react';
import { applyVitals, createPlayerVitals, nextVitals, servedVitals, vitalsForDisplay } from '../../shared/player-vitals.mjs';

export type DiningServing = 'meal' | 'drink' | 'both';

export interface PlayerVitals {
  health: number;
  stamina: number;
  hunger: number;
  thirst: number;
  updatedAt: number;
}

export interface VitalsTickInput {
  deltaSeconds: number;
  sprinting?: boolean;
  moving?: boolean;
  inVehicle?: boolean;
  suspended?: boolean;
}

type Listener = () => void;

let state: PlayerVitals = createPlayerVitals();
const listeners = new Set<Listener>();

function publish(next: PlayerVitals) {
  if (next === state) return;
  state = next;
  for (const listener of listeners) listener();
}

export const playerVitals = {
  /** Current value; stable identity between changes (useSyncExternalStore). */
  get(): PlayerVitals {
    return state;
  },
  /**
   * One movement-loop step. Hunger and thirst move by a fraction of a point per
   * frame, so the state advances every frame but subscribers are only notified
   * when the whole-number values the HUD draws actually change.
   */
  tick(input: VitalsTickInput) {
    const next = nextVitals(state, input) as PlayerVitals;
    if (next === state) return;
    const before = vitalsForDisplay(state) as VitalsDisplay;
    const after = vitalsForDisplay(next) as VitalsDisplay;
    state = next;
    if (
      before.health.value === after.health.value &&
      before.stamina.value === after.stamina.value &&
      before.hunger.value === after.hunger.value &&
      before.thirst.value === after.thirst.value
    ) {
      return;
    }
    for (const listener of listeners) listener();
  },
  /** Authoritative deltas for damage, healing and future systems. */
  apply(delta: Partial<Pick<PlayerVitals, 'health' | 'stamina' | 'hunger' | 'thirst'>>) {
    publish(applyVitals(state, delta));
  },
  /** Eat or drink at a real dining anchor. */
  serve(kind: DiningServing) {
    publish(servedVitals(state, kind) as PlayerVitals);
  },
  /** Everyone starts at 100 when they enter a world or change character. */
  reset() {
    publish(createPlayerVitals());
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export interface VitalsDisplay {
  survivalEnabled: boolean;
  health: { label: string; value: number; percent: number };
  stamina: { label: string; value: number; percent: number };
  hunger: { label: string; value: number; percent: number };
  thirst: { label: string; value: number; percent: number };
}

/** HUD-facing vitals. Re-renders only when a rounded value changes. */
export function usePlayerVitals(): VitalsDisplay {
  const snapshot = useSyncExternalStore(playerVitals.subscribe, playerVitals.get, playerVitals.get);
  return vitalsForDisplay(snapshot) as VitalsDisplay;
}
