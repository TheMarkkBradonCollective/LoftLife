/**
 * Resolve catalog asset URLs for both local development and R2 production.
 *
 * Development: paths are served from public/ (`/models/...`, `/catalog-previews/...`).
 * Production: set VITE_ASSET_BASE_URL to the R2 public bucket or CDN root that
 * mirrors the same layout (`.../catalog/v1`). No other code changes.
 */
const BASE = (() => {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string> }).env;
    return (env?.VITE_ASSET_BASE_URL ?? '').replace(/\/+$/, '');
  } catch {
    return '';
  }
})();

/** Models and shop previews live on the catalog CDN. Ground and facade textures stay on this origin. */
function usesCatalogBase(pathOrUrl: string): boolean {
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return normalized.startsWith('/models/') || normalized.startsWith('/catalog-previews/');
}

export function assetUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^(https?:)?\/\//.test(pathOrUrl) || pathOrUrl.startsWith('data:')) return pathOrUrl;
  const local = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  if (!BASE || !usesCatalogBase(pathOrUrl)) return local;
  return `${BASE}${local}`;
}

export const ASSET_BASE_URL = BASE;
