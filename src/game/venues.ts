/**
 * Public destinations.
 *
 * The city map and its destinations have been deleted and archived under
 * `archive/map-data-2026-12-10/`. The types stay so the interior and lighting
 * systems keep their shape; the lists are empty until the map is rebuilt.
 */

export type VenueId =
  | 'library'
  | 'med_deck'
  | 'community_center'
  | 'cafe'
  | 'market'
  | 'cinema'
  | 'event_hall'
  | 'nightclub'
  | 'bar'
  | 'toke_lounge'
  | 'restaurant';

export type DoorSide = 'north' | 'south' | 'east' | 'west';

export type VenueInteractionKind = 'shop_furniture' | 'atm' | 'inspect';

export interface VenueInteractionPoint {
  id: string;
  venueId?: VenueId;
  /** World position of the counter / rack the player presses E at. */
  x: number;
  z: number;
  radius: number;
  label: string;
  kind: VenueInteractionKind;
  atmId?: string;
  hint?: string;
}

export interface VenueSeat {
  id: string;
  label: string;
  x: number;
  z: number;
  facingYaw: number;
}

export interface CityBlock {
  col: number;
  row: number;
  uMin: number;
  uMax: number;
  zMin: number;
  zMax: number;
  kind: string;
}

export interface CityVenue {
  id: VenueId;
  name: string;
  tagline: string;
  district: string;
  sign: string;
  block: CityBlock;
  /** Building shell footprint in diagonal (u, z) space. */
  u0: number;
  u1: number;
  z0: number;
  z1: number;
  /** Interior floor footprint (inside the shell walls). */
  iu0: number;
  iu1: number;
  iz0: number;
  iz1: number;
  /** Interior clear height. */
  ceiling: number;
  /** Exterior parapet height. */
  height: number;
  doorSide: DoorSide;
  /** Centre of the storefront opening, in (u, z). */
  doorU: number;
  doorZ: number;
  /** Storefront opening width along the facade. */
  doorWidth: number;
  /** Spot on the sidewalk just outside the doors. */
  doorPos: { x: number; z: number };
  /** Street-side arrival point with room for the chase camera. */
  arrivalPos: { x: number; z: number };
  /** Spot just inside the doors. */
  insidePos: { x: number; z: number };
  palette: {
    body: string;
    trim: string;
    glass: string;
    accent: string;
    floor: string;
    awning: string;
  };
}

/** No destinations exist until the map is rebuilt. */
export const CITY_VENUES: CityVenue[] = [];

export const VENUES_BY_ID = new Map<VenueId, CityVenue>();

export function venueAt(_x: number, _z: number, _margin = 0): CityVenue | undefined {
  return undefined;
}

/** Diagonal u -> world x for a given z (the letter streets run diagonally). */
export function venueWorldX(u: number, z: number): number {
  return u + 0.42 * z;
}
