import * as THREE from 'three';
import type { CityBlock } from './cityLayout';
import { uzToWorldX } from './cityLayout';
import { buildCityBuildingsLayer } from './cityAssets';

/**
 * City massing.
 *
 * Blocks are built from the LoftLife shopfront kit (real glazing, mullions,
 * doors, sign bands, cornices, parapets and rooftop plant) instead of the
 * blocky licensed shells that used to stand in for buildings. The district
 * selection helpers are kept because other layout tooling reads them and they
 * still decide which blocks get a full facade shell.
 */

export type KenneyCityKit = 'modular' | 'commercial';

export type KenneyCityPlacement = {
  model: string;
  kit: KenneyCityKit;
  x: number;
  z: number;
  rotY: number;
  spanU: number;
  spanZ: number;
  height: number;
};

export function shouldUseKenneyMassing(blk: CityBlock): boolean {
  if (blk.kind !== 'building') return false;
  if (blk.height < 10) return false;
  if (blk.district === 'parks' || blk.district === 'transport') return false;
  const seed = (blk.col * 19 + blk.row * 37) % 100;
  const threshold =
    blk.district === 'downtown' || blk.district === 'luxury'
      ? 12
      : blk.district === 'civic' || blk.district === 'retail'
        ? 22
        : blk.district === 'industrial'
          ? 28
          : 38;
  return seed > threshold;
}

function kenneyKitFor(blk: CityBlock): KenneyCityKit {
  if (blk.district === 'industrial' || blk.height > 34) return 'commercial';
  if (blk.district === 'downtown' || blk.district === 'luxury') return 'commercial';
  return 'modular';
}

export function kenneyModelFor(blk: CityBlock): string {
  const { district, height, col, row } = blk;
  const kit = kenneyKitFor(blk);
  if (kit === 'commercial') {
    if (height > 36 || district === 'luxury' || district === 'downtown') {
      const towers = ['building-skyscraper-a', 'building-skyscraper-b', 'building-skyscraper-c'] as const;
      return towers[(col + row * 3) % towers.length];
    }
    if (district === 'industrial') {
      const sheds = ['low-detail-building-h', 'low-detail-building-i', 'low-detail-building-j'] as const;
      return sheds[(col + row) % sheds.length];
    }
    const mid = ['building-f', 'building-g', 'building-h', 'building-i'] as const;
    return mid[(col * 5 + row) % mid.length];
  }
  if (height > 36 || district === 'luxury' || district === 'downtown') {
    const towers = ['building-sample-tower-a', 'building-sample-tower-b', 'building-sample-tower-c'] as const;
    return towers[(col + row * 3) % towers.length];
  }
  if (district.startsWith('residential') || district === 'arts') {
    const houses = ['building-sample-house-a', 'building-sample-house-b', 'building-sample-house-c'] as const;
    return houses[(col * 7 + row) % houses.length];
  }
  return (col + row) % 2 === 0 ? 'building-sample-house-c' : 'building-sample-tower-b';
}

export function placementFromBlock(
  u0: number,
  u1: number,
  z0: number,
  z1: number,
  blk: CityBlock,
  rotY = 0,
  massHeight = blk.height
): KenneyCityPlacement {
  const cx = (u0 + u1) / 2;
  const cz = (z0 + z1) / 2;
  const sample = { ...blk, height: massHeight };
  return {
    model: kenneyModelFor(sample),
    kit: kenneyKitFor(sample),
    x: uzToWorldX(cx, cz),
    z: cz,
    rotY,
    spanU: Math.max(6, u1 - u0),
    spanZ: Math.max(6, z1 - z0),
    height: massHeight,
  };
}

export function mountKenneyCityBuildings(
  parent: THREE.Group,
  placements: KenneyCityPlacement[],
  maxCount: number
): void {
  if (placements.length === 0 || maxCount <= 0) return;
  const layer = buildCityBuildingsLayer(placements, maxCount, 'high');
  layer.name = 'city-buildings';
  parent.add(layer);
}
