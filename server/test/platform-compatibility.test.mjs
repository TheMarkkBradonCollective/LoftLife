import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  applyGraphicsRuntimeLimits,
  graphicsSupportFor,
  resolveGraphicsProfile,
} from '../../shared/graphics-profile.mjs';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../../shared/settings-core.mjs';
import { detectPlatform } from '../../shared/device-platform.mjs';
import { resolveHudPresentation } from '../../shared/hud-presentation.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');

const DESKTOP = { deviceClass: 'desktop', lowPower: false, softGl: false };
const PHONE = { deviceClass: 'mobile', lowPower: true };

test('automatic quality follows device capability, not a constant', () => {
  assert.equal(resolveGraphicsProfile({ quality: 'auto' }, DESKTOP).tier, 'high');
  assert.equal(resolveGraphicsProfile({ quality: 'auto' }, PHONE).tier, 'low');
  assert.equal(
    resolveGraphicsProfile({ quality: 'auto' }, { deviceClass: 'desktop', softwareGl: true }).tier,
    'low'
  );
  // A two-core or 2 GB desktop is capped at medium rather than promised high.
  assert.equal(
    resolveGraphicsProfile({ quality: 'auto' }, { deviceClass: 'desktop', cores: 2 }).tier,
    'medium'
  );
  assert.equal(
    resolveGraphicsProfile({ quality: 'auto' }, { deviceClass: 'desktop', memory: 2 }).tier,
    'medium'
  );
});

test('an explicit quality is never raised and never exceeds the device ceiling', () => {
  assert.equal(resolveGraphicsProfile({ quality: 'low' }, DESKTOP).tier, 'low');
  assert.equal(resolveGraphicsProfile({ quality: 'high' }, DESKTOP).tier, 'high');
  const phoneHigh = resolveGraphicsProfile({ quality: 'high' }, PHONE);
  assert.equal(phoneHigh.tier, 'low', 'a phone cannot be promised high quality');
  assert.equal(phoneHigh.requestedQuality, 'high', 'the request is recorded honestly');
  assert.equal(phoneHigh.reduced, true);
});

test('resolution is capped by the tier and the device pixel ratio', () => {
  assert.equal(resolveGraphicsProfile({}, DESKTOP).pixelRatioCap, 2);
  assert.equal(resolveGraphicsProfile({}, PHONE).pixelRatioCap, 1);
  assert.equal(
    resolveGraphicsProfile({ resolution: '0.75' }, DESKTOP).pixelRatioCap,
    0.75
  );
  assert.equal(
    resolveGraphicsProfile({ resolution: '2' }, { deviceClass: 'desktop', cores: 2 })
      .pixelRatioCap,
    1.5,
    'a medium-tier device clamps a 2x request'
  );
  assert.equal(
    resolveGraphicsProfile({}, { ...DESKTOP, devicePixelRatio: 3 }).pixelRatio,
    2,
    '3x device pixels never exceed the 2x cap'
  );
  assert.equal(
    resolveGraphicsProfile({}, { ...DESKTOP, softwareGl: true }).pixelRatio,
    1
  );
});

test('shadows, effects and lighting keep their promised support level', () => {
  const high = resolveGraphicsProfile({}, DESKTOP);
  assert.equal(high.shadows, true);
  assert.equal(high.shadowMapSize, 2048);
  assert.equal(high.effects, 'full');
  assert.equal(high.lighting, 'full');
  assert.equal(high.textureQuality, 'high');
  assert.equal(high.anisotropy, 8);

  const low = resolveGraphicsProfile({ quality: 'low' }, DESKTOP);
  assert.equal(low.shadows, false, 'low defaults to no shadow pass');
  assert.equal(low.effects, 'off');
  assert.equal(low.effectsSupported, false);
  assert.equal(low.lighting, 'simple');
  assert.equal(low.anisotropy, 1);

  // Explicit choices are still honoured where the hardware can hold them.
  const lowShadows = resolveGraphicsProfile({ quality: 'low', shadows: 'on' }, DESKTOP);
  assert.equal(lowShadows.shadows, true);
  assert.equal(lowShadows.shadowMapSize, 512, 'a low tier gets a cheap shadow map');
  assert.equal(
    resolveGraphicsProfile({ quality: 'low', effects: 'on' }, DESKTOP).effects,
    'off',
    'post effects are not promised on the low tier'
  );
  assert.equal(
    resolveGraphicsProfile({ quality: 'medium', effects: 'on' }, DESKTOP).effects,
    'bloom'
  );
  assert.equal(
    resolveGraphicsProfile({ lighting: 'simple' }, DESKTOP).lighting,
    'simple'
  );
});

test('render distance and frame-rate preferences resolve to real numbers', () => {
  const auto = resolveGraphicsProfile({}, DESKTOP);
  assert.equal(auto.renderDistance, 'far');
  assert.equal(auto.fogFar, 98);
  assert.equal(auto.cameraFar, 1400);
  assert.equal(auto.frameCap, 0, 'auto follows the display refresh');

  const near = resolveGraphicsProfile({ renderDistance: 'near' }, DESKTOP);
  assert.equal(near.fogNear, 24);
  assert.equal(near.fogFar, 52);
  assert.equal(near.cameraFar, 600);

  assert.equal(resolveGraphicsProfile({ frameRate: '30' }, DESKTOP).frameCap, 30);
  assert.equal(resolveGraphicsProfile({ frameRate: '60' }, DESKTOP).frameCap, 60);
  assert.equal(resolveGraphicsProfile({ frameRate: '120' }, DESKTOP).frameCap, 120);
});

test('software WebGL degrades any saved profile and stays idempotent', () => {
  const saved = resolveGraphicsProfile(
    {
      quality: 'high',
      resolution: '2',
      shadows: 'on',
      effects: 'on',
      lighting: 'full',
      textures: 'high',
      renderDistance: 'far',
      frameRate: '120',
    },
    DESKTOP
  );
  const degraded = applyGraphicsRuntimeLimits(saved, { softwareGl: true });
  assert.equal(degraded.tier, 'low');
  assert.equal(degraded.antialias, false);
  assert.equal(degraded.pixelRatio, 1);
  assert.equal(degraded.shadows, false);
  assert.equal(degraded.effects, 'off');
  assert.equal(degraded.lighting, 'simple');
  assert.equal(degraded.renderDistance, 'near');
  assert.equal(degraded.frameCap, 120, 'the frame cap is still respected');
  assert.deepEqual(
    applyGraphicsRuntimeLimits(degraded, { softwareGl: true }),
    degraded,
    'applying the runtime limit twice changes nothing'
  );
  assert.deepEqual(applyGraphicsRuntimeLimits(saved, { softwareGl: false }), saved);
});

test('the settings screen only offers tiers the device can hold', () => {
  const phone = graphicsSupportFor(PHONE);
  assert.equal(phone.ceiling, 'low');
  assert.deepEqual(phone.quality, ['auto', 'low']);
  assert.equal(phone.effects, false);
  assert.deepEqual(phone.resolutionScales, ['auto', '0.5', '0.75', '1']);

  const desktop = graphicsSupportFor(DESKTOP);
  assert.deepEqual(desktop.quality, ['auto', 'low', 'medium', 'high']);
  assert.equal(desktop.effects, true);
  assert.deepEqual(desktop.resolutionScales, ['auto', '0.5', '0.75', '1', '1.25', '1.5', '2']);
});

test('account settings round-trip every graphics option and reject junk', () => {
  const defaults = sanitizeSettings(null);
  assert.deepEqual(defaults.graphics, DEFAULT_SETTINGS.graphics);
  for (const key of [
    'quality',
    'resolution',
    'shadows',
    'lighting',
    'textures',
    'renderDistance',
    'effects',
    'frameRate',
  ]) {
    assert.ok(key in defaults.graphics, `${key} has a stored default`);
  }

  const saved = sanitizeSettings({
    graphics: {
      quality: 'medium',
      resolution: '1.25',
      shadows: 'off',
      lighting: 'simple',
      textures: 'high',
      renderDistance: 'near',
      effects: 'on',
      frameRate: '60',
    },
  });
  assert.deepEqual(saved.graphics, {
    quality: 'medium',
    resolution: '1.25',
    shadows: 'off',
    lighting: 'simple',
    textures: 'high',
    renderDistance: 'near',
    effects: 'on',
    frameRate: '60',
  });
  assert.deepEqual(sanitizeSettings(JSON.parse(JSON.stringify(saved))), saved);

  const junk = sanitizeSettings({
    graphics: {
      quality: 'ultra',
      resolution: '4',
      shadows: 'sometimes',
      lighting: 'cinematic',
      textures: '8k',
      renderDistance: 'galaxy',
      effects: 'rtx',
      frameRate: '240',
    },
  });
  assert.deepEqual(junk.graphics, DEFAULT_SETTINGS.graphics, 'unknown values fall back to auto');

  // A legacy account that only ever stored `quality` keeps working.
  const legacy = sanitizeSettings({ graphics: { quality: 'low' } });
  assert.equal(legacy.graphics.quality, 'low');
  assert.equal(legacy.graphics.resolution, 'auto');
  assert.equal(legacy.graphics.frameRate, 'auto');
});

test('the same runtime identity is used on every platform', () => {
  const windowsBridge = detectPlatform({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36',
    platform: 'Win32',
    desktopApp: true,
    hasFinePointer: true,
    hasHover: true,
  });
  assert.equal(windowsBridge.platform, 'windows-exe');
  assert.equal(windowsBridge.controls, 'keyboard-mouse');
  assert.equal(windowsBridge.gameplayAllowed, true);

  const androidTablet = detectPlatform({
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
    platform: 'Linux armv8l',
    maxTouchPoints: 10,
    hasTouch: true,
    hasFinePointer: false,
    hasCoarsePointer: true,
    hasHover: false,
  });
  assert.equal(androidTablet.platform, 'android-web');
  assert.equal(androidTablet.deviceClass, 'tablet');
  assert.equal(androidTablet.controls, 'touch');

  const androidPwa = detectPlatform({
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/124.0 Mobile Safari/537.36',
    maxTouchPoints: 5,
    hasTouch: true,
    standalone: true,
  });
  assert.equal(androidPwa.platform, 'android-web', 'a mobile PWA is still the mobile web app');
  assert.equal(androidPwa.deviceClass, 'mobile');

  assert.equal(
    detectPlatform({ userAgent: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0)' }).gameplayAllowed,
    false
  );
});

test('orientation and device class pick one of the six HUD presentations', () => {
  const cases = [
    [{ deviceClass: 'mobile', touch: true, portrait: true }, 'mobile-portrait'],
    [{ deviceClass: 'mobile', touch: true, portrait: false }, 'mobile-landscape'],
    [{ deviceClass: 'tablet', touch: true, portrait: true }, 'tablet-portrait'],
    [{ deviceClass: 'tablet', touch: true, portrait: false }, 'tablet-landscape'],
    [{ deviceClass: 'desktop', touch: false }, 'desktop-browser'],
    [{ deviceClass: 'desktop', touch: false, installed: true }, 'desktop-app'],
  ];
  for (const [input, expected] of cases) {
    assert.equal(resolveHudPresentation(input), expected);
  }
});

test('the installable app advertises one identity and one entry point', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.ok(manifest.display === 'standalone' || manifest.display === 'fullscreen');
  assert.equal(manifest.name, 'FRIENDR');
  assert.equal(manifest.theme_color, '#FFFFFF');
  assert.equal(manifest.background_color, '#FFFFFF');
  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  assert.ok(
    manifest.icons.some((icon) => icon.purpose === 'maskable'),
    'an Android maskable icon is provided'
  );

  const html = read('index.html');
  assert.match(html, /viewport-fit=cover/);
  assert.doesNotMatch(html, /user-scalable=no/, 'zoom stays available for accessibility');
  assert.doesNotMatch(html, /maximum-scale=1/);
  assert.match(html, /rel="manifest"/);
});

test('the service worker never fakes offline multiplayer', () => {
  const sw = read('public/sw.js');
  assert.match(sw, /\/api\//);
  assert.match(sw, /\/ws/);
  assert.match(sw, /url\.pathname\.startsWith\('\/models\/'\)/);
  assert.match(sw, /SKIP_WAITING/);
  assert.doesNotMatch(sw, /cache\.addAll\(\[[^\]]*\/api/, 'the API is never precached');
  const pwa = read('src/pwa.ts');
  assert.match(pwa, /beforeinstallprompt/);
  assert.match(pwa, /applyUpdate/);
  assert.match(pwa, /navigator\.onLine === false/);
});

test('the Windows shell shares the browser game and is configured safely', () => {
  for (const file of ['main.cjs', 'preload.cjs', 'setup.html', 'package.json', 'loftlife.json']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'desktop/windows', file)), `${file} exists`);
  }
  const preload = read('desktop/windows/preload.cjs');
  assert.match(preload, /isNative: true/);
  assert.match(preload, /platform: 'win32'/);
  assert.match(preload, /LoftLifeDesktop/);

  const main = read('desktop/windows/main.cjs');
  assert.match(main, /contextIsolation: true/);
  assert.match(main, /nodeIntegration: false/);
  assert.match(main, /sandbox: true/);
  assert.match(main, /persist:loftlife/, 'sessions survive restarts');
  assert.match(main, /setPermissionRequestHandler/);
  assert.match(main, /LOFTLIFE_APP_URL/);
  assert.match(main, /render-process-gone/);

  const shellPackage = JSON.parse(read('desktop/windows/package.json'));
  assert.equal(shellPackage.build.appId, 'world.loftlife.desktop');
  assert.ok(shellPackage.build.win.target.length > 0);
});
