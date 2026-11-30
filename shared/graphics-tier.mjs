/**
 * Viewport quality for the WebGL city.
 *
 * Medium and high run the post-processing chain (bloom, and SSAO on high).
 * That chain is what washed the outdoor city out to white. Phones, tablets
 * and software GL therefore stay on the direct-lit low tier even when the
 * saved preference is higher. A dev capture URL may request a tier explicitly.
 */

const TIERS = ['low', 'medium', 'high'];

/**
 * @param {string | null | undefined} graphicsQuality
 * @param {{ lowPowerGraphics?: boolean, softwareGl?: boolean, devOverride?: string | null }} [options]
 * @returns {'low' | 'medium' | 'high'}
 */
export function resolveViewportQuality(graphicsQuality, options = {}) {
  const override = options.devOverride;
  if (override === 'low' || override === 'medium' || override === 'high') return override;
  if (options.lowPowerGraphics === true || options.softwareGl === true) return 'low';
  if (typeof graphicsQuality === 'string' && TIERS.includes(graphicsQuality)) {
    return /** @type {'low' | 'medium' | 'high'} */ (graphicsQuality);
  }
  return 'low';
}
