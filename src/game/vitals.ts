/**
 * Live player vitals store.
 *
 * The 3D movement loop writes here (`tickVitals`) and the HUD reads with
 * `usePlayerVitals`. There is no second copy of health or stamina anywhere: the
 * HUD is a projection of this store.
 *
 * Hunger and thirst are carried here too but pinned at full by the shared
 * policy until the survival systems land (see shared/player-vitals.mjs).
 */
import { useSyncExternalStore } from 'react';
import { applyVitals, createPlayerVitals, nextVitals, vitalsForDisplay } from '../../shared/player-vitals.mjs';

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
  /** One movement-loop step. Cheap enough to run every frame. */
  tick(input: VitalsTickInput) {
    publish(nextVitals(state, input));
  },
  /** Authoritative deltas for future damage/heal/food systems. */
  apply(delta: Partial<Pick<PlayerVitals, 'health' | 'stamina' | 'hunger' | 'thirst'>>) {
    publish(applyVitals(state, delta));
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
