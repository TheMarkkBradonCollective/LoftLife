/**
 * Graphics tier for the city renderer.
 * Software GL (SwiftShader / llvmpipe) stays on the low tier during play.
 * `?dev=capture-city` forces the high tier so gallery stills match a desktop GPU.
 */
export function resolveCityRenderTier({
  graphicsQuality = 'high',
  lowPower = false,
  softwareGl = false,
  capture = false,
} = {}) {
  if (capture) return 'high';
  if (softwareGl) return 'low';
  if (lowPower && graphicsQuality === 'high') return 'medium';
  if (graphicsQuality === 'low' || graphicsQuality === 'medium' || graphicsQuality === 'high') {
    return graphicsQuality;
  }
  return 'high';
}
