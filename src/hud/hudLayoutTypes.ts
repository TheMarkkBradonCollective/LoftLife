import type { HudElementPreferences } from '../net/api';

export type HudElementId = 'vitals' | 'voice' | 'minimap' | 'vehicle' | 'location';

export type HudAnchor = HudElementPreferences['anchor'];

/** Patch accepted by `withHudElement`; every value is re-normalized. */
export interface HudElementPatch {
  enabled?: boolean;
  anchor?: HudAnchor;
  scale?: number;
  opacity?: number;
  offset?: { x: number; y: number };
}

/** Result of `resolveHudElement` for the current presentation. */
export interface ResolvedHudElement {
  id: HudElementId;
  enabled: boolean;
  movable: boolean;
  anchor: Exclude<HudAnchor, 'auto'>;
  offset: { x: number; y: number };
  scale: number;
  opacity: number;
}
