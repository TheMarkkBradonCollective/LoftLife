import { buildAirportCampus } from '../../shared/airport-campus.mjs';
import { TRANSIT_LINES } from '../../shared/transit-lines.mjs';
import {
  MERIDIAN_SITE,
  buildingToWorld,
  isPrecinctBlock,
  isRetiredIntersection,
} from '../../shared/meridian-parcel.mjs';

export const DIAGONAL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''); // 26: A St .. Z St
export const HORIZONTAL_COUNT = 30; // 1st St .. 30th St
export const CITY_SLOPE = 0.42; // Diagonal slant dx/dz for A-Z streets
export const M_STREET_INDEX = 12;
export const FIFTEENTH_STREET_INDEX = 14;

/**
 * TheCity master plan.
 *
 * The city keeps its diagonal lettered avenues (A–Z) crossed by numbered
 * streets (1st–30th) so every existing coordinate system, traffic path and
 * player save keeps working. What changed is the *plan*: blocks are now
 * assigned to districts, streets carry a real hierarchy, and every landmark
 * sits inside the district that gives it context.
 *
 *   north      Arts & Culture · Residential North · Luxury East
 *   centre     Civic Core · Downtown CBD · Entertainment · Retail & Food · Medical
 *   south      Residential South · Industrial Service · transport blocks
 *   past 30th  TheCity International Airport, the full length of A–Z
 *   east edge  Riverfront Esplanade
 */

export type DistrictId =
  | 'downtown'
  | 'civic'
  | 'arts'
  | 'entertainment'
  | 'retail'
  | 'medical'
  | 'residential_north'
  | 'residential_west'
  | 'residential_south'
  | 'luxury'
  | 'industrial'
  | 'transport'
  | 'parks';

export type StreetClass = 'boulevard' | 'avenue' | 'street' | 'residential';

export interface StreetSpec {
  /** Curb-to-curb width in metres. */
  width: number;
  /** Half of the curb-to-curb width, in metres. */
  halfWidth: number;
  lanes: number;
  /** Raised landscaped centre median (M Street boulevard only). */
  median: number;
  parking: boolean;
  bikeLane: boolean;
  class: StreetClass;
}

export interface CityDistrict {
  id: DistrictId;
  name: string;
  shortName: string;
  tagline: string;
  /** Fill used by the in-game city map. */
  color: string;
  /** Accent stroke used by the in-game city map. */
  stroke: string;
  /** Inclusive block-coordinate rectangle (cols 0..24, rows 0..28). */
  bounds: { col0: number; col1: number; row0: number; row1: number };
  /** Sidewalk depth in metres. */
  sidewalk: number;
  /** Building setback behind the sidewalk, in metres. */
  setback: number;
  height: { min: number; max: number };
  facadeStyles: number[];
  /** Street trees per block edge. */
  treeDensity: number;
  /** Street furniture / lighting intensity multiplier. */
  furniture: number;
  description: string;
}

export interface CityBlock {
  col: number; // 0..24 (between letter col and col+1)
  row: number; // 0..28 (between row+1 and row+2)
  uMin: number;
  uMax: number;
  zMin: number;
  zMax: number;
  kind:
    | 'loft_plaza'
    | 'loft_hotel'
    | 'airport'
    | 'clothing_store'
    | 'park'
    | 'venue'
    | 'plaza'
    | 'promenade'
    | 'parking'
    | 'building';
  /** Public destination that owns this block (see src/game/venues.ts). */
  venueId?: string;
  district: DistrictId;
  /** Sidewalk depth on this block, in metres. */
  sidewalk: number;
  /** Building setback behind the sidewalk, in metres. */
  setback: number;
  /** Walkable surface height for this block. */
  walkHeight: number;
  height: number;
  /** Secondary upper setback height (0 if single volume) */
  setbackHeight: number;
  /** Architectural facade style index (0..5) */
  facadeStyle: number;
  paletteIndex: number;
  hasTowerCrown: boolean;
  /** Sub-buildings inside large blocks (1 or 2 buildings for realistic skyline) */
  subSplit: 'none' | 'split_u' | 'split_z';
  /** Tall buildings get lit window bands at night. */
  illuminated: boolean;
}

export interface TrafficSignalIntersection {
  col: number;
  row: number;
  u: number;
  z: number;
  x: number;
  uHalfWidth: number;
  zHalfWidth: number;
}

export interface BusStopSpot {
  x: number;
  z: number;
  rotY: number;
  streetLabel: string;
}

export interface Waterfront {
  /** East edge of the city where the river begins (u coordinate). */
  uEdge: number;
  /** Extent of the visible river along z. */
  z0: number;
  z1: number;
  level: number;
}

export interface CityLayout {
  uLines: number[]; // length 26 (A..Z)
  zLines: number[]; // length 30 (1st..30th)
  uHalfWidths: number[];
  zHalfWidths: number[];
  uIsMajor: boolean[];
  zIsMajor: boolean[];
  uClasses: StreetClass[];
  zClasses: StreetClass[];
  uStreetNames: string[];
  zStreetNames: string[];
  districts: CityDistrict[];
  blocks: CityBlock[];
  signalIntersections: TrafficSignalIntersection[];
  busStops: BusStopSpot[];
  metroLineZ: number; // Elevated metro viaduct Z coordinate (16th St corridor)
  waterfront: Waterfront;
  loftCenter: { x: number; z: number };
  loftDoorPos: { x: number; z: number };
  hotelCenter: { x: number; z: number };
  /**
   * The Meridian precinct: the superblock whose internal streets are retired
   * so the full 212 × 144 m building stands on one parcel (G1). Street space.
   */
  meridianPrecinct: { uMin: number; uMax: number; zMin: number; zMax: number };
  /** World-space envelope of the building (axis aligned, from the plan). */
  meridianEnvelope: { x: number; z: number; w: number; d: number };
  /** Airfield south of 30th Street. See shared/airport-campus.mjs. */
  airportCampus: ReturnType<typeof buildAirportCampus>;
  airportCenter: { x: number; z: number };
  airportDoorPos: { x: number; z: number };
  airportEntrancePos: { x: number; z: number };
  airportArrivalPos: { x: number; z: number };
  airportDeparturePos: { x: number; z: number };
  clothingStoreCenter: { x: number; z: number };
  clothingStoreDoorPos: { x: number; z: number };
  clothingStoreArrivalPos: { x: number; z: number };
  salonPos: { x: number; z: number };
  bounds: { zMin: number; zMax: number; uMin: number; uMax: number };
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function ordinalStreet(num: number): string {
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th St`;
  switch (num % 10) {
    case 1:
      return `${num}st St`;
    case 2:
      return `${num}nd St`;
    case 3:
      return `${num}rd St`;
    default:
      return `${num}th St`;
  }
}

/** Street hierarchy: lanes and widths follow the role of each street. */
const STREET_SPECS: Record<StreetClass, StreetSpec> = {
  // 8 lanes total (4 each way) + planted median + bike lanes.
  boulevard: {
    width: 28.8,
    halfWidth: 14.4,
    lanes: 8,
    median: 3.2,
    parking: false,
    bikeLane: true,
    class: 'boulevard',
  },
  // 4 lanes, turning lane pockets at signals.
  avenue: {
    width: 14.0,
    halfWidth: 7.0,
    lanes: 4,
    median: 0,
    parking: false,
    bikeLane: false,
    class: 'avenue',
  },
  // 2 travel lanes + parallel parking both sides.
  street: {
    width: 11.2,
    halfWidth: 5.6,
    lanes: 2,
    median: 0,
    parking: true,
    bikeLane: false,
    class: 'street',
  },
  // Narrow neighbourhood street: 2 lanes, parking, low speed.
  residential: {
    width: 9.2,
    halfWidth: 4.6,
    lanes: 2,
    median: 0,
    parking: true,
    bikeLane: false,
    class: 'residential',
  },
};

/** The five street classes in order of importance. */
export const STREET_HIERARCHY = STREET_SPECS;

const DISTRICT_DEFS: Omit<CityDistrict, 'bounds'>[] = [
  {
    id: 'downtown',
    name: 'Downtown Core',
    shortName: 'Downtown',
    tagline: 'Towers, offices and the main transit spine.',
    color: '#1d2d3a',
    stroke: 'rgba(125,211,252,0.30)',
    sidewalk: 3.8,
    setback: 0.8,
    height: { min: 34, max: 92 },
    facadeStyles: [0, 5, 2, 0],
    treeDensity: 0.55,
    furniture: 1.15,
    description:
      'High-rise commercial core wrapped around the civic blocks, with glass towers, plazas and the M Street boulevard.',
  },
  {
    id: 'civic',
    name: 'Civic Core',
    shortName: 'Civic',
    tagline: 'The plaza, library, community centre and city hall.',
    color: '#24352a',
    stroke: 'rgba(74,222,128,0.30)',
    sidewalk: 4.2,
    setback: 1.6,
    height: { min: 12, max: 26 },
    facadeStyles: [1, 3, 1, 4],
    treeDensity: 1.2,
    furniture: 1.6,
    description:
      'Civic institutions set around LoftLife Plaza with broad walkable sidewalks, lawns, benches and public art.',
  },
  {
    id: 'arts',
    name: 'Arts & Culture',
    shortName: 'Arts',
    tagline: 'Cinema, galleries, theatres and sculpture gardens.',
    color: '#2b2438',
    stroke: 'rgba(196,181,253,0.30)',
    sidewalk: 3.8,
    setback: 1.2,
    height: { min: 12, max: 28 },
    facadeStyles: [1, 4, 2],
    treeDensity: 0.95,
    furniture: 1.5,
    description:
      'A low-rise cultural quarter north of downtown: cinemas, an event hall, studios and a sculpture plaza.',
  },
  {
    id: 'entertainment',
    name: 'Entertainment District',
    shortName: 'Entertainment',
    tagline: 'Nightclubs, bars, live stages and late-night food.',
    color: '#3a1f33',
    stroke: 'rgba(244,114,182,0.35)',
    sidewalk: 4.0,
    setback: 1.0,
    height: { min: 14, max: 34 },
    facadeStyles: [2, 4, 0],
    treeDensity: 0.6,
    furniture: 1.35,
    description:
      'The neon quarter east of downtown: nightclub, bar and toke lounge frontages, wide pavements and bright signage.',
  },
  {
    id: 'retail',
    name: 'Retail & Food District',
    shortName: 'Retail',
    tagline: 'Shopping, market halls, restaurants and cafés.',
    color: '#3a2d1d',
    stroke: 'rgba(251,191,36,0.30)',
    sidewalk: 4.0,
    setback: 1.0,
    height: { min: 10, max: 22 },
    facadeStyles: [4, 1, 3],
    treeDensity: 1.0,
    furniture: 1.5,
    description:
      'A pedestrian-friendly shopping and dining district south of the plaza, including the standalone clothing store and market hall.',
  },
  {
    id: 'medical',
    name: 'Medical District',
    shortName: 'Medical',
    tagline: 'The Med Deck campus and recovery gardens.',
    color: '#1c3338',
    stroke: 'rgba(125,211,252,0.28)',
    sidewalk: 3.8,
    setback: 1.4,
    height: { min: 18, max: 42 },
    facadeStyles: [1, 3, 5],
    treeDensity: 1.05,
    furniture: 1.1,
    description:
      'A calm medical campus east of the retail district, with the hospital tower, clinics, parking and landscaped recovery gardens.',
  },
  {
    id: 'residential_north',
    name: 'North Residential',
    shortName: 'North Homes',
    tagline: 'Rowhouses, walk-ups and neighbourhood parks.',
    color: '#2c2b24',
    stroke: 'rgba(214,211,209,0.20)',
    sidewalk: 2.8,
    setback: 1.6,
    height: { min: 9, max: 22 },
    facadeStyles: [4, 2, 3],
    treeDensity: 1.25,
    furniture: 0.95,
    description:
      'Tree-lined residential blocks north of downtown with rowhouses, corner shops, schools and pocket parks.',
  },
  {
    id: 'residential_west',
    name: 'West Residential',
    shortName: 'West Homes',
    tagline: 'Low-rise neighbourhoods west of the core.',
    color: '#2b2922',
    stroke: 'rgba(214,211,209,0.18)',
    sidewalk: 2.8,
    setback: 1.6,
    height: { min: 8, max: 18 },
    facadeStyles: [4, 2, 2],
    treeDensity: 1.15,
    furniture: 0.9,
    description:
      'The quiet western neighbourhoods: townhouses, garden apartments, corner stores and small parks.',
  },
  {
    id: 'residential_south',
    name: 'South Residential',
    shortName: 'South Homes',
    tagline: 'Family blocks, schools and community gardens.',
    color: '#2d2a22',
    stroke: 'rgba(214,211,209,0.18)',
    sidewalk: 2.8,
    setback: 1.6,
    height: { min: 9, max: 20 },
    facadeStyles: [4, 2, 3],
    treeDensity: 1.2,
    furniture: 0.9,
    description:
      'Residential streets south of the retail district, buffered from industry by parks and schools.',
  },
  {
    id: 'luxury',
    name: 'Luxury Waterfront',
    shortName: 'Luxury',
    tagline: 'High-end towers, marina and the river promenade.',
    color: '#1d3030',
    stroke: 'rgba(94,234,212,0.30)',
    sidewalk: 4.0,
    setback: 2.0,
    height: { min: 38, max: 84 },
    facadeStyles: [5, 0, 5],
    treeDensity: 1.1,
    furniture: 1.35,
    description:
      'Glass residential towers along the eastern waterfront, with a river esplanade, marina walk and planted setbacks.',
  },
  {
    id: 'industrial',
    name: 'Industrial & Service',
    shortName: 'Industrial',
    tagline: 'Warehouses, depots and service yards.',
    color: '#2a2723',
    stroke: 'rgba(180,170,150,0.18)',
    sidewalk: 3.0,
    setback: 1.0,
    height: { min: 7, max: 15 },
    facadeStyles: [3, 3, 4],
    treeDensity: 0.2,
    furniture: 0.45,
    description:
      'Wide low blocks and loading yards in the southwest, kept clear of homes and reached by service roads.',
  },
  {
    id: 'transport',
    name: 'Airport & Transport',
    shortName: 'Airport',
    tagline: 'Terminal, runways, hotels and parking.',
    color: '#1b3140',
    stroke: 'rgba(56,189,248,0.35)',
    sidewalk: 3.2,
    setback: 1.2,
    height: { min: 10, max: 24 },
    facadeStyles: [5, 3, 0],
    treeDensity: 0.35,
    furniture: 0.8,
    description:
      'Transport blocks in the southeast, with the Meridian and long-stay parking. The airfield itself sits south of 30th Street.',
  },
  {
    id: 'parks',
    name: 'Parks & Recreation',
    shortName: 'Parks',
    tagline: 'Lawns, lakes, courts and gathering places.',
    color: '#17351f',
    stroke: 'rgba(74,222,128,0.30)',
    sidewalk: 2.4,
    setback: 0,
    height: { min: 0, max: 0 },
    facadeStyles: [1],
    treeDensity: 1.8,
    furniture: 1.8,
    description:
      'Public green space: Central Park, the west commons, neighbourhood parks and the riverfront lawns.',
  },
];

const DISTRICT_RECTS: Array<{ id: DistrictId; col0: number; col1: number; row0: number; row1: number }> = [
  { id: 'civic', col0: 10, col1: 13, row0: 12, row1: 16 },
  { id: 'arts', col0: 9, col1: 13, row0: 6, row1: 11 },
  { id: 'entertainment', col0: 14, col1: 18, row0: 10, row1: 15 },
  { id: 'medical', col0: 19, col1: 21, row0: 15, row1: 20 },
  { id: 'retail', col0: 13, col1: 18, row0: 16, row1: 20 },
  { id: 'downtown', col0: 8, col1: 20, row0: 8, row1: 22 },
  { id: 'transport', col0: 21, col1: 25, row0: 23, row1: 29 },
  { id: 'industrial', col0: 0, col1: 6, row0: 19, row1: 29 },
  { id: 'luxury', col0: 21, col1: 25, row0: 0, row1: 22 },
  { id: 'residential_north', col0: 7, col1: 20, row0: 0, row1: 7 },
  { id: 'residential_west', col0: 0, col1: 7, row0: 0, row1: 18 },
  { id: 'residential_south', col0: 7, col1: 20, row0: 21, row1: 29 },
];

export const CITY_DISTRICTS: CityDistrict[] = DISTRICT_DEFS.map((def) => ({
  ...def,
  bounds: DISTRICT_RECTS.find((rect) => rect.id === def.id) ?? {
    col0: 0,
    col1: 24,
    row0: 0,
    row1: 28,
  },
}));

const DISTRICT_BY_ID = new Map(CITY_DISTRICTS.map((d) => [d.id, d]));

export function districtForBlock(col: number, row: number): DistrictId {
  for (const rect of DISTRICT_RECTS) {
    if (col >= rect.col0 && col <= rect.col1 && row >= rect.row0 && row <= rect.row1) {
      return rect.id;
    }
  }
  return 'residential_south';
}

/** Public destination blocks — kept in one map so venues and layout cannot drift. */
export const VENUE_BLOCKS: Record<string, string> = {
  '11,13': 'community_center',
  '12,13': 'cafe',
  '11,15': 'library',
  '10,9': 'cinema',
  '11,9': 'event_hall',
  '14,17': 'market',
  '16,18': 'restaurant',
  '15,11': 'nightclub',
  '16,12': 'bar',
  '14,12': 'toke_lounge',
  '19,17': 'med_deck',
};

const PARK_BLOCKS = new Set([
  '11,14', // Central Park next to the plaza
  '5,9',
  '6,9',
  '5,10',
  '6,10', // West Commons superpark
  '3,15', // neighbourhood park
  '9,24', // South Gardens
  '18,6', // North park
  '20,4', // North-east park
  '1,12', // West pocket park
]);

const PLAZA_BLOCKS: Record<string, string> = {
  '13,13': 'Civic Steps',
  '12,10': 'Arts Plaza',
  '19,22': 'Med Deck Green',
  '6,17': 'West Market Square',
};

const PROMENADE_BLOCKS: Record<string, string> = {
  '13,16': 'Market Promenade',
  '24,10': 'Riverfront Esplanade',
  '24,11': 'Riverfront Esplanade',
  '24,12': 'Riverfront Esplanade',
  '24,13': 'Riverfront Esplanade',
};

const PARKING_BLOCKS = new Set([
  '13,19', // retail garage
  '17,22', // downtown south garage
  '2,20', // industrial yard
  '21,17', // medical parking
]);

const LETTER_AVENUES = new Set([0, 4, 8, 16, 20, 25]); // A, E, I, Q, U, Z
const NUMBER_AVENUES = new Set([0, 4, 9, 14, 19, 24, 29]); // 1st, 5th, 10th, 15th, 20th, 25th, 30th

function letterStreetClass(i: number): StreetClass {
  if (i === M_STREET_INDEX) return 'boulevard';
  if (LETTER_AVENUES.has(i)) return 'avenue';
  return 'street';
}

function numberedStreetClass(j: number): StreetClass {
  if (NUMBER_AVENUES.has(j)) return 'avenue';
  // Every fourth non-avenue street is a quieter residential street.
  return j % 4 === 2 ? 'residential' : 'street';
}

function sidewalkFor(district: DistrictId, col: number, row: number): number {
  const base = DISTRICT_BY_ID.get(district)?.sidewalk ?? 3.2;
  let width = base;
  // Wider pavements fronting the boulevard and the 15th Street civic axis.
  if (col === M_STREET_INDEX - 1 || col === M_STREET_INDEX) width += 1.2;
  if (row === FIFTEENTH_STREET_INDEX - 1 || row === FIFTEENTH_STREET_INDEX) width += 0.6;
  return Math.min(6.4, width);
}

export function buildCityLayout(): CityLayout {
  // 1. Street centre lines. Widths now follow the street hierarchy.
  const uHalfWidths: number[] = [];
  const uIsMajor: boolean[] = [];
  const uClasses: StreetClass[] = [];
  const rawU: number[] = [0];

  for (let i = 0; i < DIAGONAL_LETTERS.length; i++) {
    const cls = letterStreetClass(i);
    const spec = STREET_SPECS[cls];
    uClasses.push(cls);
    uHalfWidths.push(spec.halfWidth);
    uIsMajor.push(cls === 'avenue' || cls === 'boulevard');
    if (i < DIAGONAL_LETTERS.length - 1) {
      let span = 30.0 + seededRand(i * 19 + 3) * 18.0; // 30..48 m blocks (overhaul v2)
      // The boulevard is 28.8 m wide, so the blocks on either side need extra
      // frontage to keep a real buildable footprint behind the sidewalks.
      if (i === M_STREET_INDEX - 1) span += 22.0;
      if (i === M_STREET_INDEX) span += 14.0;
      if (i === 24) span += 4.0;
      rawU.push(rawU[rawU.length - 1] + span);
    }
  }
  const uCenterOffset = rawU[M_STREET_INDEX];
  const uLines = rawU.map((u) => u - uCenterOffset);

  const zHalfWidths: number[] = [];
  const zIsMajor: boolean[] = [];
  const zClasses: StreetClass[] = [];
  const rawZ: number[] = [0];

  for (let j = 0; j < HORIZONTAL_COUNT; j++) {
    const cls = numberedStreetClass(j);
    const spec = STREET_SPECS[cls];
    zClasses.push(cls);
    zHalfWidths.push(spec.halfWidth);
    zIsMajor.push(cls === 'avenue');
    if (j < HORIZONTAL_COUNT - 1) {
      let span = 27.0 + seededRand(j * 31 + 7) * 15.0; // 27..42 m blocks (overhaul v2)
      if (j === FIFTEENTH_STREET_INDEX - 1 || j === FIFTEENTH_STREET_INDEX) span += 2.0;
      // Destination blocks carry deep interiors, so their rows get more depth.
      if ([9, 11, 12, 13, 15, 17, 18].includes(j)) span += 9.0;
      if (j === 26 || j === 27) span += 5.0; // hotel and airport forecourts
      rawZ.push(rawZ[rawZ.length - 1] + span);
    }
  }
  const zCenterOffset = rawZ[FIFTEENTH_STREET_INDEX];
  const zLines = rawZ.map((z) => z - zCenterOffset);

  const blocks: CityBlock[] = [];
  for (let col = 0; col < DIAGONAL_LETTERS.length - 1; col++) {
    for (let row = 0; row < HORIZONTAL_COUNT - 1; row++) {
      const uMin = uLines[col] + uHalfWidths[col];
      const uMax = uLines[col + 1] - uHalfWidths[col + 1];
      const zMin = zLines[row] + zHalfWidths[row];
      const zMax = zLines[row + 1] - zHalfWidths[row + 1];
      const key = `${col},${row}`;

      let kind: CityBlock['kind'] = 'building';
      let venueId: string | undefined;
      let district = districtForBlock(col, row);

      if (col === 12 && row === 14) {
        kind = 'loft_plaza';
        district = 'civic';
      } else if (isPrecinctBlock(col, row)) {
        // The Meridian precinct (G1): every block of the approved parcel,
        // joined into one site with its internal streets retired. The whole
        // 212 × 144 m building and its forecourt stand here.
        kind = 'loft_hotel';
        district = 'transport';
      } else if (col === 13 && row === 18) {
        kind = 'clothing_store';
        district = 'retail';
      } else if (VENUE_BLOCKS[key]) {
        kind = 'venue';
        venueId = VENUE_BLOCKS[key];
      } else if (PARK_BLOCKS.has(key)) {
        kind = 'park';
        district = 'parks';
      } else if (PROMENADE_BLOCKS[key]) {
        kind = 'promenade';
        district = key.startsWith('24,') ? 'luxury' : 'retail';
      } else if (PLAZA_BLOCKS[key]) {
        kind = 'plaza';
      } else if (PARKING_BLOCKS.has(key)) {
        kind = 'parking';
      }

      const def = DISTRICT_BY_ID.get(district)!;
      const sidewalk = sidewalkFor(district, col, row);
      const setback = def.setback;

      const distFromCenter = Math.hypot(col - M_STREET_INDEX, row - FIFTEENTH_STREET_INDEX);
      const r1 = seededRand(col * 41 + row * 73);
      const r2 = seededRand(col * 61 + row * 37);

      let height = 0;
      if (kind === 'building' || kind === 'venue') {
        const band = def.height;
        const centrality = Math.max(0, 1 - distFromCenter / 18);
        height = band.min + r1 * (band.max - band.min);
        // Landmark height punctuation in the commercial core.
        if (district === 'downtown' && r2 > 0.94) height = Math.max(height, 100 + r1 * 18);
        if (district === 'luxury' && r2 > 0.9) height = Math.max(height, 72 + r1 * 16);
        if (district === 'civic' && r2 > 0.93) height = Math.max(height, 24 + r1 * 6);
        if (district === 'downtown') height += centrality * 10;
      }

      const setbackHeight =
        height > 42 && seededRand(col * 23 + row * 83) > 0.32
          ? 5.0 + seededRand(col * 11 + row * 47) * 12.0
          : 0;

      const uSpan = uMax - uMin;
      const zSpan = zMax - zMin;
      let subSplit: CityBlock['subSplit'] = 'none';
      if (kind === 'building') {
        if (district === 'downtown' || district === 'retail' || district === 'entertainment') {
          if (uSpan > 30 && seededRand(col * 7 + row * 13) > 0.42) subSplit = 'split_u';
          else if (zSpan > 28 && seededRand(col * 17 + row * 29) > 0.5) subSplit = 'split_z';
        } else if (district.startsWith('residential') && uSpan > 30 && seededRand(col * 5 + row * 11) > 0.62) {
          subSplit = 'split_u';
        } else if (uSpan > 34 && seededRand(col * 7 + row * 13) > 0.58) {
          subSplit = 'split_u';
        }
      }

      const facadeStyles = def.facadeStyles;
      const walkHeight =
        kind === 'loft_plaza' || kind === 'plaza' || kind === 'promenade'
          ? 0.17
          : kind === 'park'
          ? 0.13
          : kind === 'parking'
          ? 0.05
          : 0.14;

      blocks.push({
        col,
        row,
        uMin,
        uMax,
        zMin,
        zMax,
        kind,
        venueId,
        district,
        sidewalk,
        setback,
        walkHeight,
        height,
        setbackHeight,
        facadeStyle: facadeStyles[Math.floor(seededRand(col * 29 + row * 43) * facadeStyles.length)],
        paletteIndex: Math.floor(seededRand(col * 17 + row * 29) * 5),
        hasTowerCrown: height > 48 && seededRand(col * 13 + row * 19) > 0.35,
        subSplit,
        illuminated: height > 22,
      });
    }
  }

  // 2. Landmark anchors.
  const plazaBlock = blocks.find((b) => b.kind === 'loft_plaza')!;
  const plazaMidZ = (plazaBlock.zMin + plazaBlock.zMax) / 2;
  const plazaMidU = (plazaBlock.uMin + plazaBlock.uMax) / 2;
  const loftCenterX = uzToWorldX(plazaMidU, plazaMidZ);
  const loftCenterZ = plazaMidZ;

  // The Meridian stands on its approved parcel. Everything here derives from
  // shared/meridian-parcel.mjs, which places the plan's envelope on the site:
  // the arrival doors are the plan's street doors (Level 1, porch face at
  // local z = 53.8), turned to face north onto the forecourt.
  const hotelCenterX = MERIDIAN_SITE.center.x;
  const hotelMidZ = MERIDIAN_SITE.center.z;
  const porchDoor = buildingToWorld(0, 53.8);
  const loftDoorX = porchDoor.x;
  const loftDoorZ = porchDoor.z;

  const airportCampus = buildAirportCampus(uLines, zLines, uHalfWidths, zHalfWidths);
  const airportCenter = airportCampus.center;
  const airportDoorPos = airportCampus.door;
  const airportEntrancePos = airportCampus.entrance;
  const airportArrivalPos = airportCampus.arrival;
  const airportDeparturePos = { ...airportEntrancePos };

  const storeBlock = blocks.find((b) => b.kind === 'clothing_store')!;
  const storeMidU = (storeBlock.uMin + storeBlock.uMax) / 2;
  const storeDoorZ = storeBlock.zMax - storeBlock.sidewalk - 1.8;
  const storeDoorX = uzToWorldX(storeMidU, storeDoorZ);
  const clothingStoreCenter = {
    x: uzToWorldX(storeMidU, (storeBlock.zMin + storeBlock.zMax) / 2),
    z: (storeBlock.zMin + storeBlock.zMax) / 2,
  };
  const clothingStoreDoorPos = { x: storeDoorX, z: storeDoorZ };
  const clothingStoreArrivalPos = {
    x: storeDoorX,
    z: storeDoorZ + storeBlock.sidewalk - 1.2,
  };

  const salonPos = { x: loftCenterX - 7.2, z: loftCenterZ + 5.2 };

  // 3. Signals: every avenue intersection plus the walkable cores.
  const signalIntersections: TrafficSignalIntersection[] = [];
  for (let col = 0; col < DIAGONAL_LETTERS.length; col++) {
    for (let row = 0; row < HORIZONTAL_COUNT; row++) {
      const inDowntown = col >= 8 && col <= 20 && row >= 8 && row <= 22;
      const civicAxis = (col === M_STREET_INDEX && row >= 11 && row <= 17) ||
        (row === FIFTEENTH_STREET_INDEX && col >= 9 && col <= 15);
      // Junctions inside the Meridian precinct no longer exist: both streets
      // are retired there and paved as the building's forecourt and grounds.
      if (isRetiredIntersection(col, row)) continue;
      if ((uIsMajor[col] && zIsMajor[row]) || inDowntown || civicAxis) {
        const u = uLines[col];
        const z = zLines[row];
        signalIntersections.push({
          col,
          row,
          u,
          z,
          x: uzToWorldX(u, z),
          uHalfWidth: uHalfWidths[col],
          zHalfWidth: zHalfWidths[row],
        });
      }
    }
  }

  // Shelters match the rideable LoftLine pads, on the sidewalk rather than in the lane.
  const busStops: BusStopSpot[] = TRANSIT_LINES.filter((line) => line.kind === 'bus').flatMap((line) =>
    line.stops.map((stop: { x: number; z: number; yaw: number; name: string }) => ({
      x: stop.x,
      z: stop.z,
      rotY: stop.yaw,
      streetLabel: stop.name,
    }))
  );

  const waterfront: Waterfront = {
    uEdge: uLines[uLines.length - 1] + uHalfWidths[uLines.length - 1] + 9,
    z0: zLines[0] - 60,
    z1: Math.max(zLines[zLines.length - 1] + 60, airportCampus.z1 + 12),
    level: -0.35,
  };

  return {
    uLines,
    zLines,
    uHalfWidths,
    zHalfWidths,
    uIsMajor,
    zIsMajor,
    uClasses,
    zClasses,
    uStreetNames: DIAGONAL_LETTERS.map((letter) => `${letter} St`),
    zStreetNames: Array.from({ length: HORIZONTAL_COUNT }, (_, j) => ordinalStreet(j + 1)),
    districts: CITY_DISTRICTS,
    blocks,
    signalIntersections,
    busStops,
    metroLineZ: zLines[15], // Elevated metro viaduct runs along 16th St
    waterfront,
    loftCenter: { x: loftCenterX, z: loftCenterZ },
    loftDoorPos: { x: loftDoorX, z: loftDoorZ },
    hotelCenter: { x: hotelCenterX, z: hotelMidZ },
    meridianPrecinct: { ...MERIDIAN_SITE.precinct },
    meridianEnvelope: { ...MERIDIAN_SITE.envelope },
    airportCampus,
    airportCenter: { x: airportCenter.x, z: airportCenter.z },
    airportDoorPos,
    airportEntrancePos,
    airportArrivalPos,
    airportDeparturePos,
    clothingStoreCenter,
    clothingStoreDoorPos,
    clothingStoreArrivalPos,
    salonPos,
    bounds: {
      uMin: uLines[0] - 8.0,
      uMax: uLines[uLines.length - 1] + uHalfWidths[uLines.length - 1] + 8.0,
      zMin: zLines[0] - 8.0,
      zMax: airportCampus.z1 + 16,
    },
  };
}

export const CITY_LAYOUT = buildCityLayout();

/** Convert diagonal coordinate u and world z -> world x */
export function uzToWorldX(u: number, z: number): number {
  return u + CITY_SLOPE * z;
}

/** Convert world (x, z) -> diagonal coordinate u */
export function worldToU(x: number, z: number): number {
  return x - CITY_SLOPE * z;
}

/** The district that owns a world position. */
export function districtAt(x: number, z: number): CityDistrict {
  const u = worldToU(x, z);
  const block = CITY_LAYOUT.blocks.find(
    (b) => u >= b.uMin && u <= b.uMax && z >= b.zMin && z <= b.zMax
  );
  const id = block?.district ?? 'downtown';
  return DISTRICT_BY_ID.get(id) ?? CITY_DISTRICTS[0];
}

/**
 * Human-readable street / district label for the HUD and the city map.
 * District context is what lets a player know where they are, so it is always
 * present: `M St & 15th St · Civic Core`.
 */
export function getCityLocationLabel(x: number, z: number): string {
  const u = worldToU(x, z);
  const { uLines, zLines, uHalfWidths, zHalfWidths } = CITY_LAYOUT;

  let nearestCol = 0;
  let minUDist = Infinity;
  for (let i = 0; i < uLines.length; i++) {
    const d = Math.abs(u - uLines[i]);
    if (d < minUDist) {
      minUDist = d;
      nearestCol = i;
    }
  }

  let nearestRow = 0;
  let minZDist = Infinity;
  for (let j = 0; j < zLines.length; j++) {
    const d = Math.abs(z - zLines[j]);
    if (d < minZDist) {
      minZDist = d;
      nearestRow = j;
    }
  }

  // Include the sidewalk, so a pad beside M Street still reads as M Street.
  const onDiag = minUDist <= uHalfWidths[nearestCol] + 3.4;
  const onHoriz = minZDist <= zHalfWidths[nearestRow] + 3.4;
  const letterName = `${DIAGONAL_LETTERS[nearestCol]} St`;
  const numName = ordinalStreet(nearestRow + 1);
  const campus = CITY_LAYOUT.airportCampus;
  const onCampus = u >= campus.u0 && u <= campus.u1 && z >= campus.z0 && z <= campus.z1;
  const district = onCampus ? 'Airport' : districtAt(x, z).shortName;

  const crossing = onDiag && onHoriz
    ? `${letterName} & ${numName}`
    : onDiag
      ? `${letterName} near ${numName}`
      : onHoriz
        ? `${numName} near ${letterName}`
        : `Near ${letterName} & ${numName}`;

  const block = CITY_LAYOUT.blocks.find(
    (entry) => u >= entry.uMin && u <= entry.uMax && z >= entry.zMin && z <= entry.zMax
  );
  const place = onCampus
    ? 'TheCity Airport'
    : block?.kind === 'loft_hotel'
      ? 'LoftLife Meridian'
      : block?.kind === 'clothing_store'
          ? 'LoftLife Threads'
          : block?.kind === 'loft_plaza'
            ? 'LoftLife Plaza'
            : null;

  // Inside the Meridian precinct the cross streets are retired: name the
  // building by its arrival address (the forecourt on 26th St) instead.
  const mp = CITY_LAYOUT.meridianPrecinct;
  if (u >= mp.uMin && u <= mp.uMax && z >= mp.zMin && z <= mp.zMax) {
    return `LoftLife Meridian · ${meridianAddress()} · ${district}`;
  }

  return place ? `${place} · ${crossing} · ${district}` : `${crossing} · ${district}`;
}

/** The Meridian's street address: the forecourt street and the nearest lettered street to the doors. */
function meridianAddress(): string {
  const door = CITY_LAYOUT.loftDoorPos;
  const doorU = worldToU(door.x, door.z);
  let col = 0;
  for (let i = 1; i < CITY_LAYOUT.uLines.length; i++) {
    if (Math.abs(doorU - CITY_LAYOUT.uLines[i]) < Math.abs(doorU - CITY_LAYOUT.uLines[col])) col = i;
  }
  return `${MERIDIAN_SITE.streets.north} & ${DIAGONAL_LETTERS[col]} St`;
}

/** Short place name plus one line of context, so the phone HUD never clips the name. */
export function presentCityLabel(label: string): { title: string; detail: string } {
  const parts = label.split(' · ').map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) return { title: parts[0], detail: parts[1] };
  return { title: label || 'TheCity', detail: 'TheCity' };
}
