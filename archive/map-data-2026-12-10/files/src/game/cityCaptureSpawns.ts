import { CITY_LAYOUT, uzToWorldX } from './cityLayout';
import { CITY_VENUES } from './venues';

export type CityCaptureShotId =
  | 'hotel'
  | 'meridian_plaza'
  | 'mstreet'
  | 'airport'
  | 'store'
  | 'venue_cinema'
  | 'district_retail'
  | 'x28';

export const CITY_CAPTURE_SHOTS: Record<
  CityCaptureShotId,
  {
    x: number;
    z: number;
    label: string;
    file: string;
    /** Absolute camera. When set, capture skips facade occlusion so the shot stays framed. */
    camera?: { x: number; y: number; z: number; focus?: { x: number; y: number; z: number } };
  }
> = {
  hotel: {
    // Stand in the forecourt and frame the whole 212 m arrival front from
    // above the plaza across 26th Street, looking south at the porch.
    x: CITY_LAYOUT.loftDoorPos.x,
    z: CITY_LAYOUT.loftDoorPos.z - 14,
    label: 'The Meridian from the plaza',
    file: 'city-shot-hotel.png',
    camera: {
      x: CITY_LAYOUT.loftDoorPos.x - 150,
      y: 74,
      z: CITY_LAYOUT.loftDoorPos.z - 175,
      focus: {
        x: CITY_LAYOUT.hotelCenter.x,
        y: 16,
        z: CITY_LAYOUT.hotelCenter.z,
      },
    },
  },
  meridian_plaza: {
    // Eye level in the forecourt, facing the porch and the doors.
    x: CITY_LAYOUT.loftDoorPos.x,
    z: CITY_LAYOUT.loftDoorPos.z - 12,
    label: 'Meridian forecourt',
    file: 'city-shot-meridian-plaza.png',
    camera: {
      x: CITY_LAYOUT.loftDoorPos.x - 14,
      y: 3.2,
      z: CITY_LAYOUT.loftDoorPos.z - 46,
      focus: {
        x: CITY_LAYOUT.loftDoorPos.x,
        y: 14,
        z: CITY_LAYOUT.loftDoorPos.z,
      },
    },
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
    const dx = v.arrivalPos.x - v.doorPos.x;
    const dz = v.arrivalPos.z - v.doorPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const ox = dx / len;
    const oz = dz / len;
    const sx = -oz;
    const sz = ox;
    const x = v.arrivalPos.x + ox * 4;
    const z = v.arrivalPos.z + oz * 4;
    return {
      x,
      z,
      label: 'Cinema facade',
      file: 'city-shot-venue-cinema.png',
      camera: {
        x: x + ox * 13 + sx * 8,
        y: 8.2,
        z: z + oz * 13 + sz * 8,
      },
    };
  })(),
  x28: (() => {
    const x = uzToWorldX(CITY_LAYOUT.uLines[23], CITY_LAYOUT.zLines[27]);
    const z = CITY_LAYOUT.zLines[27];
    return {
      x,
      z,
      label: 'X St & 28th St',
      file: 'city-shot-x28.png',
      camera: { x: x + 2.4, y: 6.4, z: z + 11.5 },
    };
  })(),
  district_retail: (() => {
    const x = uzToWorldX(CITY_LAYOUT.uLines[15], CITY_LAYOUT.zLines[18]);
    const z = CITY_LAYOUT.zLines[18];
    return {
      x,
      z,
      label: 'Retail & Food district',
      file: 'city-shot-district-retail.png',
      camera: { x: x + 5, y: 13.5, z: z + 32 },
    };
  })(),
};

export function parseCaptureShotId(value: string | null): CityCaptureShotId | null {
  if (!value) return null;
  if (value in CITY_CAPTURE_SHOTS) return value as CityCaptureShotId;
  return null;
}