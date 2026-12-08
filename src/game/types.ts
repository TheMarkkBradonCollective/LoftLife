export type WorldLocation =
  | 'room'
  | 'resident_room'
  | 'hallway'
  | 'lobby'
  | 'marketplace'
  | 'casino'
  | 'rooftop'
  | 'food_court'
  | 'restrooms'
  | 'offices'
  | 'resort-wing'
  | 'entertainment-wing'
  | 'boutique'
  | 'world'
  | 'airport'
  | 'clothing_store';

export type ViewMode = 'isometric' | 'play';

export type GameMode = 'walk' | 'edit';

export type LightingMood = 'morning' | 'golden' | 'night';

export type EmoteType =
  | 'idle'
  | 'walk'
  | 'run'
  | 'stand'
  | 'sit'
  | 'lie'
  | 'wave'
  | 'dance'
  | 'cheer'
  | 'talk'
  | 'gesture'
  | 'jump'
  | 'enter_vehicle'
  | 'exit_vehicle';

export type FurnitureCategory =
  | 'seating'
  | 'tables'
  | 'living'
  | 'lighting'
  | 'plants_rugs'
  | 'wall'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom'
  | 'office'
  | 'outdoor'
  | 'decor'
  | 'structure'
  | 'commercial'
  | 'nightlife'
  | 'specialty'
  | 'events'
  | 'vehicles'
  | 'buildings'
  | 'roads'
  | 'characters';

export type PlacementLayer = 'floor' | 'rug' | 'wall';

export interface FurnitureCatalogItem {
  id: string;
  name: string;
  category: FurnitureCategory;
  layer: PlacementLayer;
  /** Footprint [width, depth] in grid tiles (1 tile = 1m) */
  size: [number, number];
  /** Whether avatar can walk over this item (e.g. rugs) */
  walkable?: boolean;
  /** Whether avatar can sit on this item */
  sittable?: boolean;
  /** Seat height and local offset [x, y, z] relative to item center at rot=0 */
  seatOffset?: [number, number, number];
  /** Approach offset [x, z] in front of seat at rot=0 */
  seatApproach?: [number, number];
  /** Interactive toggle (lamps, tv, turntable, fireplace) */
  interactive?: boolean;
  /** Height from floor for wall items */
  wallHeight?: number;
  /** Available color palette swatches (primary fabric/wood/paint) */
  colors: { label: string; hex: string }[];
  defaultColor: string;

  /* ── Expanded asset catalog metadata (see shared/catalog/expansion.mjs) ── */
  subcategory?: string;
  description?: string;
  /** Themed starter collection ids this piece belongs to. */
  themes?: string[];
  styleTags?: string[];
  /** Server-owned price, mirrored from the shared catalog for display only. */
  price?: number;
  currency?: 'yuanzi' | 'tongbao';
  /** Exact 3D model kind + parameters, resolved through src/game/models. */
  model?: { kind: string; params?: Record<string, unknown> };
  /** Imported GLB visual (Kenney). Replaces the procedural model when set. */
  asset?: {
    path: string;
    r2Key?: string;
    preview: string;
    previewR2Key?: string;
    kit: string;
    kitLabel?: string;
    styleGroup: string;
    styleLabel?: string;
    originalName?: string;
    scale: number;
    bounds: [number, number, number];
    rawBounds?: [number, number, number];
    triangles: number;
    materials?: string[];
    textures: string[];
    tintRoles: string[];
    license: string;
    source: string;
    sourceUrl?: string;
    licenseUrl?: string;
  };
  /** True when the asset replaces an existing item and should fit its footprint. */
  assetFit?: boolean;
  /** Search keywords (imported library records). */
  tags?: string[];
  /** Vehicle classification from shared/catalog/vehicle-library.mjs. */
  vehicleGroup?: string;
  vehicleGroupLabel?: string;
  /** True for styles appropriate to everyday city traffic. */
  trafficEligible?: boolean;
  /** Preview image base path; variant images append `-<colourIndex>`. */
  previewBase?: string;
  availability?: 'available' | 'incomplete' | 'retired';
  assetVersion?: number;
  placement?: 'indoor' | 'outdoor' | 'both';
  /** Ceiling-mounted pieces render at ceiling height but snap to the floor grid. */
  mount?: 'ceiling';
  sizes?: { label: string; size: [number, number]; scale: number }[] | null;
}

export type WallSide = 'north' | 'east' | 'south' | 'west';

export interface PlacedItem {
  uid: string;
  catalogId: string;
  /** Grid X, in tiles (0..GRID_SIZE-1). Precision mode uses quarter tiles. */
  gx: number;
  /** Grid Z, in tiles (0..GRID_SIZE-1). Precision mode uses quarter tiles. */
  gz: number;
  /** Rotation steps (0, 1, 2, 3) * 90 deg */
  rot: 0 | 1 | 2 | 3;
  /** For wall items: which of the four suite walls it hangs on. */
  wall?: WallSide;
  color: string;
  /** Vertical storey (0 = ground). Rooms may stack up to MAX_LEVELS. */
  level?: number;
  /** Interactive state (e.g., lamp on/off, tv on/off) */
  active?: boolean;
  /** 0.15–1. Fixture brightness. Omitted means full. */
  brightness?: number;
  /** Warm, neutral or cool bulb. Omitted means warm. */
  colorTemp?: 'warm' | 'neutral' | 'cool';
  /** User-selected YouTube video or playlist URL for TV/speaker furniture. */
  mediaUrl?: string;
  /**
   * Creator customization (see shared/creator/library.mjs). Stored per object
   * and validated by the authority against the asset's supported options, so a
   * crafted save cannot claim a finish the asset does not have.
   */
  finish?: string;
  /** Uniform visual scale, 0.8–1.2. The grid footprint is unchanged. */
  scale?: number;
  /** Free rotation in degrees (0–359.9) when rotation snapping is off. */
  yaw?: number;
  /** Objects grouped together are selected, moved and duplicated as one. */
  groupId?: string;
}

export type FloorStyleId = 'oak_parquet' | 'walnut_herringbone' | 'terrazzo' | 'concrete' | 'boucle_carpet';
export type WallStyleId = 'warm_chalk' | 'sage_plaster' | 'terracotta' | 'slate_blue' | 'charcoal_loft' | 'soft_blush';

export interface RoomSurfaceConfig {
  floor: FloorStyleId;
  wall: WallStyleId;
  /** Per-storey finishes; index 0 mirrors `floor`/`wall`. */
  floors?: { floor: FloorStyleId; wall: WallStyleId }[];
}

export type HairStyleId =
  | 'bob'
  | 'afro'
  | 'ponytail'
  | 'sidepart'
  | 'buns'
  | 'spiky'
  | 'long_waves'
  | 'buzz'
  | 'curls'
  | 'locs'
  | 'pixie'
  | 'middle_part'
  | 'top_knot'
  | 'shoulder_waves'
  | 'braids'
  | 'undercut'
  | 'fade'
  | 'curtain';

export type TopStyleId =
  | 'hoodie'
  | 'blazer'
  | 'tee'
  | 'turtleneck'
  | 'button_shirt'
  | 'sweater'
  | 'jacket'
  | 'tank'
  | 'varsity'
  | 'raincoat'
  | 'suit'
  | 'dress'
  | 'crop_hoodie'
  | 'cardigan'
  | 'polo'
  | 'denim_jacket'
  | 'flannel'
  | 'linen_shirt'
  | 'vest'
  | 'windbreaker';

export type BottomStyleId =
  | 'jeans'
  | 'chinos'
  | 'shorts'
  | 'skirt'
  | 'joggers'
  | 'dress_pants'
  | 'cargo'
  | 'bermuda_shorts';

export type ShoeStyleId =
  | 'sneakers'
  | 'hightops'
  | 'chelsea_boots'
  | 'loafers'
  | 'heels'
  | 'sandals';

export type AccessoryId =
  | 'none'
  | 'glasses'
  | 'headphones'
  | 'beanie'
  | 'cap'
  | 'bucket_hat'
  | 'sunglasses'
  | 'scarf'
  | 'fedora'
  | 'visor';

export type JewelryId =
  | 'none'
  | 'chain'
  | 'watch'
  | 'earrings'
  | 'hoops'
  | 'bracelet'
  | 'pendant'
  | 'ring';
export type CarryId = 'none' | 'backpack' | 'purse' | 'tote' | 'crossbody' | 'messenger' | 'satchel';
export type FacialHairId = 'none' | 'stubble' | 'beard' | 'goatee' | 'mustache';
export type EyebrowStyleId = 'natural' | 'bold' | 'thin' | 'arched';
export type EyeStyleId = 'warm_brown' | 'deep_brown' | 'hazel' | 'green' | 'blue' | 'gray';
export type MakeupStyleId = 'none' | 'natural' | 'soft' | 'bold';
export type BodyPresetId = 'balanced' | 'soft' | 'athletic' | 'broad';
export type HeightId = 'petite' | 'average' | 'tall';
export type BuildId = 'slim' | 'average' | 'athletic' | 'curvy';
export type FaceShapeId = 'oval' | 'square' | 'heart' | 'round';
export type EyeShapeId = 'almond' | 'round' | 'hooded' | 'upturned';
export type FacialDetailId = 'none' | 'freckles' | 'beauty_mark' | 'scar' | 'blush';

/**
 * Authored look for a named cast character (Dre, Myah). Client-side only: it is
 * never sent to /api/profile. `wearables` are file names under
 * models/loftlife-cast/; `bodyMorphs` are CharacterCreator shape-key weights
 * applied to the body and to every cast wearable (they carry matching keys).
 */
export interface CastLook {
  /** Optional replacement base body in public/models/loftlife-cast (same 53-bone rig + clips). */
  body?: string;
  bodyMorphs?: Record<string, number>;
  wearables?: string[];
  /** The body is a complete character (clothes/hair baked in, e.g. the scan models): load no wearables. */
  complete?: boolean;
}

/** An AvatarConfig that may carry a named-cast look (see src/game/cast/mainCast.ts). */
export type CastAvatarConfig = AvatarConfig & { cast?: CastLook };

/**
 * Free character-creator look (see shared/creator-bases.mjs). When present the
 * avatar uses the cartoon creator base body + creator wearables instead of the
 * legacy style fields. Changing it never needs the paid makeover.
 */
export interface CreatorLook {
  v: number;
  /** CREATOR_BASES id (masc, masc_broad, masc_slim, fem, fem_curvy, fem_athletic, neutral). */
  base: string;
  /** Skin colour #rrggbb (CREATOR_SKIN_TONES, any hex accepted). */
  skin: string;
  /** CREATOR_SLIDERS id -> -1..1 (0 = the base's own shape). */
  sliders: Record<string, number>;
  hair: string;
  facialHair: string;
  top: string;
  bottom: string;
  shoes: string;
  /** Optional accessory / jewelry wearable ids (max 4). */
  extras: string[];
  /** Recolours for tintable pieces, by slot. */
  colors: Partial<Record<'top' | 'bottom' | 'shoes' | 'accessory', string>>;
}

export interface AvatarConfig {
  name: string;
  /** Free character-creator look; overrides the legacy style fields when set. */
  creator?: CreatorLook;
  makeupStyle?: MakeupStyleId;
  skinTone: string;
  bodyPreset?: BodyPresetId;
  height?: HeightId;
  build?: BuildId;
  faceShape?: FaceShapeId;
  eyeShape?: EyeShapeId;
  facialDetail?: FacialDetailId;
  hairStyle: HairStyleId;
  hairColor: string;
  topStyle: TopStyleId;
  topColor: string;
  bottomStyle?: BottomStyleId;
  bottomColor: string;
  shoeStyle?: ShoeStyleId;
  shoeColor: string;
  accessory: AccessoryId;
  jewelry?: JewelryId;
  carry?: CarryId;
  facialHair?: FacialHairId;
  eyebrows?: EyebrowStyleId;
  eyeStyle?: EyeStyleId;
}

export interface RoomPreset {
  id: string;
  name: string;
  surfaces: RoomSurfaceConfig;
  mood: LightingMood;
  items: PlacedItem[];
}

export interface ActiveResident {
  id: string;
  name: string;
  roomNumber: string;
  floor: number;
  status: string;
  greeting: string;
  avatar: AvatarConfig;
  surfaces: RoomSurfaceConfig;
  mood: LightingMood;
  items: PlacedItem[];
}
