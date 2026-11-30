import { CITY_LAYOUT, uzToWorldX } from './cityLayout';
import { CITY_VENUES } from './venues';

export type CityCaptureShotId =
  | 'hotel'
  | 'mstreet'
  | 'airport'
  | 'store'
  | 'venue_cinema'
  | 'district_retail';

export const CITY_CAPTURE_SHOTS: Record<
  CityCaptureShotId,
  { x: number; z: number; label: string; file: string }
> = {
  hotel: {
    x: CITY_LAYOUT.loftDoorPos.x,
    z: CITY_LAYOUT.loftDoorPos.z + 5.5,
    label: 'Grand Hotel forecourt',
    file: 'city-shot-hotel.png',
  },
  mstreet: {
    x: uzToWorldX(CITY_LAYOUT.uLines[12], CITY_LAYOUT.zLines[14]),
    z: CITY_LAYOUT.zLines[14],
    label: 'M Street & 15th',
    file: 'city-shot-mstreet.png',
  },
  airport: {
    x: CITY_LAYOUT.airportArrivalPos.x,
    z: CITY_LAYOUT.airportArrivalPos.z + 2,
    label: 'Airport terminal kerb',
    file: 'city-shot-airport.png',
  },
  store: {
    x: CITY_LAYOUT.clothingStoreArrivalPos.x,
    z: CITY_LAYOUT.clothingStoreArrivalPos.z,
    label: 'LoftLife Threads',
    file: 'city-shot-store.png',
  },
  venue_cinema: (() => {
    const v = CITY_VENUES.find((entry) => entry.id === 'cinema')!;
    return {
      x: v.arrivalPos.x,
      z: v.arrivalPos.z + 5,
      label: 'Cinema facade',
      file: 'city-shot-venue-cinema.png',
    };
  })(),
  district_retail: {
    x: uzToWorldX(CITY_LAYOUT.uLines[14], CITY_LAYOUT.zLines[17]),
    z: CITY_LAYOUT.zLines[17],
    label: 'Retail & Food district',
    file: 'city-shot-district-retail.png',
  },
};

export function parseCaptureShotId(value: string | null): CityCaptureShotId | null {
  if (!value) return null;
  if (value in CITY_CAPTURE_SHOTS) return value as CityCaptureShotId;
  return null;
}