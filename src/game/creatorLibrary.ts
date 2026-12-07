/**
 * Client adapter for the shared Creator Asset Library.
 *
 * The shared module is plain ESM shared with the Node authority and the tests,
 * so it has no knowledge of the React catalog. This file joins it to
 * `FURNITURE_CATALOG`, resolves preview URLs and exposes typed helpers for the
 * build overlay. Nothing here decides permissions or prices.
 */
import {
  ASSET_FILTERS,
  CREATOR_CATEGORIES,
  CREATOR_FAMILIES,
  CREATOR_LIBRARY_VERSION,
  CREATOR_THEMES,
  FINISH_BY_ID,
  creatorCategoryFor,
  creatorCoverage,
  creatorMetadataFor,
  creatorSubcategoryFor,
  familyForCatalogId,
  filterCreatorAssets,
  finishIsAllowed,
  finishOptionsFor,
  interactionFor,
  snapPosition,
  sanitizeCreatorCustomization,
  SCALE_MIN,
  SCALE_MAX,
  PRECISION_STEP,
} from '../../shared/creator/library.mjs';
import { FURNITURE_CATALOG, getCatalogItem } from './catalog';
import { catalogPreviewUrl } from './catalogExpansion';
import type { FurnitureCatalogItem } from './types';

export type CreatorCategoryId = (typeof CREATOR_CATEGORIES)[number]['id'];

export interface CreatorAsset {
  item: FurnitureCatalogItem;
  preview: string;
}

export interface CreatorAssetCard {
  id: string;
  name: string;
  category: CreatorCategoryId;
  categoryLabel: string;
  subcategory: string;
  size: [number, number];
  preview: string;
  price: number | null;
  interaction: string;
  interactionVerb: string;
  finishCount: number;
  variantCount: number;
  signature: boolean;
}

export interface CreatorTheme {
  id: string;
  name: string;
  blurb: string;
  surfaces: { floor: string; wall: string };
  mood: string;
  items: {
    catalogId: string;
    gx: number;
    gz: number;
    rot: 0 | 1 | 2 | 3;
    finish?: string;
    active?: boolean;
    wall?: 'north' | 'east' | 'south' | 'west';
  }[];
}

export {
  ASSET_FILTERS,
  CREATOR_CATEGORIES,
  CREATOR_FAMILIES,
  CREATOR_LIBRARY_VERSION,
  CREATOR_THEMES,
  creatorCategoryFor,
  creatorSubcategoryFor,
  creatorMetadataFor,
  familyForCatalogId,
  filterCreatorAssets,
  finishOptionsFor,
  interactionFor,
  snapPosition,
  sanitizeCreatorCustomization,
  SCALE_MIN,
  SCALE_MAX,
  PRECISION_STEP,
};

export const creatorVersion = CREATOR_LIBRARY_VERSION;

/** Assets a creator may place: everything shipped, minus retired records. */
export const CREATOR_CATALOG: FurnitureCatalogItem[] = FURNITURE_CATALOG.filter(
  (item) => item.availability !== 'retired'
);

export const CREATOR_COVERAGE = creatorCoverage(FURNITURE_CATALOG);

export function creatorPreviewFor(item: FurnitureCatalogItem, color?: string): string {
  return catalogPreviewUrl(item, color ?? item.defaultColor);
}

export function creatorCardFor(item: FurnitureCatalogItem): CreatorAssetCard {
  const meta = creatorMetadataFor(item);
  return {
    id: item.id,
    name: item.name,
    category: meta.category,
    categoryLabel: meta.categoryLabel,
    subcategory: meta.subcategory,
    size: meta.size,
    preview: creatorPreviewFor(item),
    price: item.price ?? null,
    interaction: meta.interaction.label,
    interactionVerb: meta.interaction.verb,
    finishCount: meta.finishes.length,
    variantCount: meta.family?.variants.length ?? 1,
    signature: !item.asset,
  };
}

/** The finish record used to tint and treat the 3D model. */
export function finishRecord(finishId: string | null | undefined) {
  if (!finishId) return null;
  return FINISH_BY_ID.get(finishId) ?? null;
}

/** The colour an item renders with, honouring a supported finish. */
export function effectiveColor(item: FurnitureCatalogItem, color: string, finishId?: string | null) {
  const finish = finishRecord(finishId);
  return finish && finishIsAllowed(item, finish.id) ? finish.hex : color;
}

/** Themes are editable presets, shaped for the build controller. */
export const CREATOR_THEME_PRESETS: CreatorTheme[] = CREATOR_THEMES as CreatorTheme[];

export function themeById(id: string): CreatorTheme | undefined {
  return CREATOR_THEME_PRESETS.find((theme) => theme.id === id);
}

export { getCatalogItem };
