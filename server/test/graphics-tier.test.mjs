import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveViewportQuality } from '../../shared/graphics-tier.mjs';

test('phones and tablets stay on the safe tier so bloom cannot turn on', () => {
  for (const saved of ['high', 'medium', 'low']) {
    assert.equal(
      resolveViewportQuality(saved, { lowPowerGraphics: true }),
      'low',
      saved
    );
  }
});

test('software GL stays on the safe tier', () => {
  assert.equal(resolveViewportQuality('high', { softwareGl: true }), 'low');
});

test('desktop keeps the saved tier', () => {
  assert.equal(resolveViewportQuality('high'), 'high');
  assert.equal(resolveViewportQuality('medium'), 'medium');
  assert.equal(resolveViewportQuality('low'), 'low');
});

test('an unknown saved tier falls back to low', () => {
  assert.equal(resolveViewportQuality('ultra'), 'low');
  assert.equal(resolveViewportQuality(null), 'low');
});

test('dev capture can request a tier even on a phone or software GL', () => {
  assert.equal(
    resolveViewportQuality('high', {
      lowPowerGraphics: true,
      softwareGl: true,
      devOverride: 'medium',
    }),
    'medium'
  );
  assert.equal(
    resolveViewportQuality('low', { devOverride: 'high' }),
    'high'
  );
  assert.equal(
    resolveViewportQuality('high', { lowPowerGraphics: true, devOverride: 'nope' }),
    'low'
  );
});
