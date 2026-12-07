export declare const CREATOR_LIBRARY_VERSION: number;

export interface CreatorCategory {
  id: string;
  label: string;
  blurb: string;
  subcategories: { id: string; label: string }[];
  match?: { categories?: string[]; subcategories?: string[]; ids?: string[] };
}

export interface CreatorFinish {
  id: string;
  label: string;
  role: string;
  hex: string;
  sheen: string;
  roughness?: number;
  metalness?: number;
}

export interface CreatorFamilyVariant {
  catalogId: string;
  label: string;
}

export interface CreatorFamily {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  variants: CreatorFamilyVariant[];
}

export interface CreatorThemeItem {
  catalogId: string;
  gx: number;
  gz: number;
  rot: 0 | 1 | 2 | 3;
  finish?: string;
  active?: boolean;
  wall?: 'north' | 'east' | 'south' | 'west';
}

export interface CreatorTheme {
  id: string;
  name: string;
  blurb: string;
  category: string;
  surfaces: { floor: string; wall: string };
  mood: string;
  items: CreatorThemeItem[];
}

export declare const CREATOR_CATEGORIES: CreatorCategory[];
export declare const CREATOR_CATEGORY_IDS: string[];
export declare const FINISH_ROLES: { id: string; label: string }[];
export declare const CREATOR_FINISHES: CreatorFinish[];
export declare const FINISH_BY_ID: Map<string, CreatorFinish>;
export declare const CREATOR_FAMILIES: CreatorFamily[];
export declare const CREATOR_THEMES: CreatorTheme[];
export declare const THEME_BY_ID: Map<string, CreatorTheme>;
export declare const INTERACTION_KINDS: { id: string; label: string; verb: string }[];
export declare const ASSET_FILTERS: { id: string; label: string }[];
export declare const SCALE_MIN: number;
export declare const SCALE_MAX: number;
export declare const PRECISION_STEP: number;
export declare const MAX_GROUP_ITEMS: number;
export declare const MAX_ITEMS_PER_ROOM: number;
export declare const MAX_ITEMS_PER_STOREY: number;

export declare function finishRolesFor(categoryId: string, subcategoryId?: string): string[];
export declare function finishesFor(categoryId: string, subcategoryId?: string): CreatorFinish[];
export declare function familyForCatalogId(catalogId: string): CreatorFamily | null;
export declare function variantInFamily(
  family: CreatorFamily | null,
  catalogId: string
): CreatorFamilyVariant | null;
export declare function interactionFor(item: {
  id?: string;
  category?: string;
  subcategory?: string;
  sittable?: boolean;
}): { kind: string; label: string; verb: string; hooks: string[] };
export declare function creatorCategoryFor(item: {
  id?: string;
  category?: string;
  subcategory?: string;
}): string;
export declare function creatorSubcategoryFor(
  item: { id?: string; category?: string; subcategory?: string },
  categoryId: string
): string;
export declare function placementRulesFor(item: {
  layer?: string;
  category?: string;
  placement?: string;
  mount?: string;
  size?: [number, number];
}): string[];
export declare function finishOptionsFor(item: unknown): CreatorFinish[];
export declare function finishIsAllowed(item: unknown, finishId: string): boolean;
export declare function dimensionsFor(item: {
  size?: [number, number];
  wallHeight?: number;
  asset?: { bounds?: [number, number, number] };
}): { width: number; depth: number; height: number | null };
export declare function creatorMetadataFor(item: any): {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  subcategory: string;
  subcategoryLabel: string;
  description: string;
  styleTags: string[];
  size: [number, number];
  dimensions: { width: number; depth: number; height: number | null };
  version: number;
  availability: string;
  interaction: { kind: string; label: string; verb: string; supported: boolean; hooks: string[] };
  placement: {
    layer: string;
    wallHeight: number | null;
    mount: string | null;
    scope: string;
    rules: string[];
  };
  family: {
    id: string;
    name: string;
    variants: { catalogId: string; label: string; active: boolean }[];
  } | null;
  finishes: { id: string; label: string; hex: string; role: string; sheen: string }[];
  colors: { label: string; hex: string }[];
  price: number | null;
  asset: { kit: string; styleGroup: string; triangles: number } | null;
};
export declare function sanitizeCreatorCustomization(
  item: unknown,
  input?: { finish?: string; scale?: number; yaw?: number; groupId?: string }
): { finish?: string; scale?: number; yaw?: number; groupId?: string };
export declare function snapPosition(
  value: number,
  gridSize: number,
  options?: { snapping?: boolean; step?: number }
): number;
export declare function assetTokens(item: any): string;
export declare function filterCreatorAssets<T>(
  items: T[],
  options?: {
    query?: string;
    category?: string;
    filter?: string;
    collection?: string;
    limit?: number;
  }
): T[];
export declare function creatorCoverage(items: any[]): {
  total: number;
  byCategory: Record<string, number>;
  families: number;
  themed: number;
};
