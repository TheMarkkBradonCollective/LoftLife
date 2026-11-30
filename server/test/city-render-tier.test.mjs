import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCityRenderTier } from '../../shared/city-render-tier.mjs';

test('capture forces the high tier even on software GL and a low setting', () => {
  assert.equal(
    resolveCityRenderTier({
      graphicsQuality: 'low',
      softwareGl: true,
      lowPower: true,
      capture: true,
    }),
    'high'
  );
});

test('software GL stays on the low tier during play', () => {
  assert.equal(
    resolveCityRenderTier({ graphicsQuality: 'high', softwareGl: true, capture: false }),
    'low'
  );
});

test('phones and tablets stay on the low tier so bloom stays off', () => {
  assert.equal(
    resolveCityRenderTier({ graphicsQuality: 'high', lowPower: true, softwareGl: false }),
    'low'
  );
  assert.equal(
    resolveCityRenderTier({ graphicsQuality: 'medium', lowPower: true, softwareGl: false }),
    'low'
  );
});

test('a capture tier pin overrides the forced high tier', () => {
  assert.equal(
    resolveCityRenderTier({
      graphicsQuality: 'high',
      softwareGl: true,
      capture: true,
      tier: 'low',
    }),
    'low'
  );
  assert.equal(
    resolveCityRenderTier({ capture: true, tier: 'medium', lowPower: true }),
    'medium'
  );
});

test('an explicit desktop tier is preserved', () => {
  assert.equal(resolveCityRenderTier({ graphicsQuality: 'medium' }), 'medium');
  assert.equal(resolveCityRenderTier({ graphicsQuality: 'low' }), 'low');
  assert.equal(resolveCityRenderTier({ graphicsQuality: 'high' }), 'high');
});
