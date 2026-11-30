import { resolveCityRenderTier as resolveTier } from '../../shared/city-render-tier.mjs';

export type CityRenderTier = 'low' | 'medium' | 'high';

export function resolveCityRenderTier(options?: {
  graphicsQuality?: CityRenderTier;
  lowPower?: boolean;
  softwareGl?: boolean;
  capture?: boolean;
  tier?: CityRenderTier | null;
}): CityRenderTier {
  return resolveTier(options) as CityRenderTier;
}
