/**
 * Graphics tier for the city renderer.
 * Software GL (SwiftShader / llvmpipe) stays on the low tier during play.
 * `?dev=capture-city` forces the high tier so gallery stills match a desktop GPU.
 */
export function resolveCityRenderTier(options = {}) {
  const graphicsQuality = options.graphicsQuality ?? 'high';
  const lowPower = options.lowPower === true;
  const softwareGl = options.softwareGl === true;
  const capture = options.capture === true;
  const tier = options.tier;
  // Capture diagnostics can pin a tier (`?tier=low|medium`). Play never does.
  if (tier === 'low' || tier === 'medium' || tier === 'high') return tier;
  if (capture) return 'high';
  if (softwareGl) return 'low';
  if (lowPower && graphicsQuality === 'high') return 'medium';
  if (graphicsQuality === 'low' || graphicsQuality === 'medium' || graphicsQuality === 'high') {
    return graphicsQuality;
  }
  return 'high';
}
