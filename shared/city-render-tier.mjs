/**
 * Graphics tier for the city renderer.
 *
 * Phones, tablets and software GL stay on the direct low tier during play
 * so bloom never runs on those devices. `?dev=capture-city` forces the high
 * tier so gallery stills match a desktop GPU, unless `?tier=` or `?quality=`
 * pins one.
 */
export function resolveCityRenderTier(options = {}) {
  const graphicsQuality = options.graphicsQuality ?? 'high';
  const lowPower = options.lowPower === true;
  const softwareGl = options.softwareGl === true;
  const capture = options.capture === true;
  const tier = options.tier;
  // Capture diagnostics can pin a tier (`?tier=` or `?quality=`). Play never does.
  if (tier === 'low' || tier === 'medium' || tier === 'high') return tier;
  if (capture) return 'high';
  if (softwareGl || lowPower) return 'low';
  if (graphicsQuality === 'low' || graphicsQuality === 'medium' || graphicsQuality === 'high') {
    return graphicsQuality;
  }
  return 'low';
}
