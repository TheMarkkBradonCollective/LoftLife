import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GRAPHICS_DEFAULTS,
  detectGraphicsCapability,
  normalizeGraphicsSettings,
  resolveGraphicsProfile,
} from '../../shared/graphics-settings.mjs';
import { sanitizeSettings } from '../../shared/settings-core.mjs';

test('graphics settings normalise unknown values to automatic', () => {
  assert.deepEqual(normalizeGraphicsSettings({}), { ...GRAPHICS_DEFAULTS });
  assert.deepEqual(
    normalizeGraphicsSettings({ quality: 'ultra', shadows: 'sometimes', frameRate: '144' }),
    { ...GRAPHICS_DEFAULTS }
  );
});

test('automatic capability defaults phones to low and desktops to high', () => {
  assert.equal(detectGraphicsCapability({ deviceClass: 'mobile' }), 'low');
  assert.equal(detectGraphicsCapability({ deviceClass: 'tablet' }), 'low');
  assert.equal(detectGraphicsCapability({ deviceClass: 'desktop' }), 'high');
  assert.equal(detectGraphicsCapability({ deviceClass: 'desktop', softwareGl: true }), 'low');
  assert.equal(detectGraphicsCapability({ deviceClass: 'desktop', deviceMemory: 4 }), 'medium');
  assert.equal(detectGraphicsCapability({ deviceClass: 'desktop', hardwareConcurrency: 2 }), 'medium');
  assert.equal(detectGraphicsCapability({ deviceClass: 'desktop', saveData: true }), 'low');
});

test('the resolved profile keeps the documented resolution and effect budgets', () => {
  const low = resolveGraphicsProfile({ graphics: { quality: 'low' } });
  assert.equal(low.quality, 'low');
  assert.equal(low.pixelRatio, 1);
  assert.equal(low.shadows, false);
  assert.equal(low.effects, false);
  assert.equal(low.ssao, false);

  const medium = resolveGraphicsProfile({
    graphics: { quality: 'medium' },
    devicePixelRatio: 2,
  });
  assert.equal(medium.pixelRatio, 1.5);
  assert.equal(medium.shadows, true);
  assert.equal(medium.effects, true);
  assert.equal(medium.ssao, false);

  const high = resolveGraphicsProfile({
    graphics: { quality: 'high' },
    devicePixelRatio: 3,
  });
  assert.equal(high.pixelRatio, 2, 'high caps the pixel ratio at 2');
  assert.equal(high.shadowMapSize, 2048);
  assert.equal(high.ssao, true);
});

test('phones and tablets never exceed medium, and software GL is always low', () => {
  const phoneHigh = resolveGraphicsProfile({
    graphics: { quality: 'high' },
    deviceClass: 'mobile',
  });
  assert.equal(phoneHigh.quality, 'medium');
  assert.equal(phoneHigh.shadowMapSize, 1024);

  const software = resolveGraphicsProfile({
    graphics: { quality: 'high', shadows: 'on', effects: 'on' },
    softwareGl: true,
  });
  assert.equal(software.quality, 'low');
  assert.equal(software.pixelRatio, 1);
});

test('explicit overrides change only their own feature', () => {
  const profile = resolveGraphicsProfile({
    graphics: {
      quality: 'high',
      resolution: '75',
      shadows: 'off',
      lighting: 'basic',
      textures: 'low',
      effects: 'off',
      renderDistance: 'far',
      frameRate: '30',
    },
    devicePixelRatio: 2,
  });
  assert.equal(profile.pixelRatio, 1.5, '0.75 × 2');
  assert.equal(profile.shadows, false);
  assert.equal(profile.lighting, 'basic');
  assert.equal(profile.lightingTier, 'low');
  assert.equal(profile.anisotropy, 2);
  assert.equal(profile.effects, false);
  assert.equal(profile.ssao, false);
  assert.equal(profile.fogScale, 1.35);
  assert.equal(profile.maxFps, 30);
});

test('the server stores the full graphics shape and drops unknown keys', () => {
  const settings = sanitizeSettings({
    graphics: {
      quality: 'medium',
      resolution: '125',
      shadows: 'on',
      lighting: 'enhanced',
      textures: 'high',
      renderDistance: 'far',
      effects: 'on',
      frameRate: '120',
      nonsense: true,
    },
  });
  assert.deepEqual(settings.graphics, {
    quality: 'medium',
    resolution: '125',
    shadows: 'on',
    lighting: 'enhanced',
    textures: 'high',
    renderDistance: 'far',
    effects: 'on',
    frameRate: '120',
  });
  assert.equal(sanitizeSettings({}).graphics.quality, 'auto');
});
