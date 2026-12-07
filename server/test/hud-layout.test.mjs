import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HUD_ACCENTS,
  HUD_ANCHORS,
  HUD_ELEMENTS,
  HUD_PRESETS,
  applyHudPreset,
  defaultHudLayout,
  hudAccentHex,
  hudAnchorStyle,
  hudLayoutMatchesPreset,
  hudLayoutPayload,
  normalizeHudLayout,
  resetHudLayout,
  resolveHudElement,
  withHudElement,
  withHudGlobals,
} from '../../shared/hud-layout.mjs';

test('every HUD element is declared and anchored', () => {
  assert.deepEqual([...HUD_ELEMENTS], ['vitals', 'voice', 'minimap', 'vehicle', 'location']);
  assert.deepEqual([...HUD_ANCHORS], [
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
    'bottom-center',
  ]);
  assert.ok(HUD_PRESETS.length >= 4);
  assert.ok(HUD_PRESETS.every((preset) => HUD_ELEMENTS.every((id) => preset.elements[id])));
});

test('defaults show every element at full vitals with a neutral accent', () => {
  const layout = defaultHudLayout();
  assert.equal(layout.preset, 'standard');
  assert.equal(layout.accent, 'neutral');
  assert.equal(layout.scale, 100);
  assert.equal(layout.opacity, 82);
  for (const id of HUD_ELEMENTS) {
    assert.equal(layout.elements[id].enabled, true);
    assert.equal(layout.elements[id].anchor, 'auto');
    assert.deepEqual(layout.elements[id].offset, { x: 0, y: 0 });
  }
});

test('unknown elements, accents and out-of-range values are normalized away', () => {
  const layout = normalizeHudLayout({
    preset: 'not-a-preset',
    accent: '#ff00ff',
    scale: 900,
    opacity: -20,
    elements: {
      vitals: { scale: 5, opacity: 200, anonymous: true },
      minimap: { enabled: false, anchor: 'middle-of-nowhere', offset: { x: 9000, y: -9000 } },
      mystery: { enabled: true },
    },
  });
  assert.equal(layout.preset, 'standard');
  assert.equal(layout.accent, 'neutral');
  assert.equal(layout.scale, 140);
  assert.equal(layout.opacity, 35);
  assert.equal(layout.elements.vitals.scale, 70);
  assert.equal(layout.elements.vitals.opacity, 100);
  assert.equal(layout.elements.minimap.enabled, false);
  assert.equal(layout.elements.minimap.anchor, 'auto');
  assert.deepEqual(layout.elements.minimap.offset, { x: 600, y: -600 });
  assert.equal('mystery' in layout.elements, false);
});

test('fixed elements cannot be moved to a corner', () => {
  const layout = normalizeHudLayout({
    elements: {
      voice: { anchor: 'bottom-left', offset: { x: 120, y: 80 } },
      location: { anchor: 'bottom-right' },
    },
  });
  assert.equal(layout.elements.voice.anchor, 'auto');
  assert.deepEqual(layout.elements.voice.offset, { x: 0, y: 0 });
  assert.equal(layout.elements.location.anchor, 'auto');
});

test('desktop anchors keep the world centre clear', () => {
  const layout = defaultHudLayout();
  assert.equal(resolveHudElement(layout, 'minimap', 'desktop-browser').anchor, 'bottom-left');
  assert.equal(resolveHudElement(layout, 'vitals', 'desktop-browser').anchor, 'bottom-right');
  assert.equal(resolveHudElement(layout, 'vehicle', 'desktop-browser').anchor, 'bottom-center');
  assert.equal(resolveHudElement(layout, 'voice', 'desktop-browser').anchor, 'top-right');
});

test('mobile anchors stay clear of the joystick and the action stack', () => {
  const layout = defaultHudLayout();
  // Portrait keeps both columns at the top: the joystick is lower-left and the
  // action stack lower-right, so the top corners are the only clear space.
  for (const presentation of ['mobile-portrait', 'tablet-portrait']) {
    const vitals = resolveHudElement(layout, 'vitals', presentation);
    const minimap = resolveHudElement(layout, 'minimap', presentation);
    const vehicle = resolveHudElement(layout, 'vehicle', presentation);
    assert.equal(vitals.anchor, 'top-left', `${presentation} vitals`);
    assert.equal(minimap.anchor, 'top-right', `${presentation} minimap`);
    assert.equal(vehicle.anchor, 'bottom-center', `${presentation} vehicle`);
    // Top bar clearance so the place line and buttons stay readable.
    assert.ok(vitals.offset.y >= 40, `${presentation} vitals clears the top bar`);
    assert.ok(minimap.offset.y >= 40, `${presentation} minimap clears the top bar`);
  }

  // Landscape: the joystick is lower-left and the action stack runs down the
  // right edge, so the map moves to the bottom centre and the vehicle HUD to the
  // top right instead of colliding with the actions.
  for (const presentation of ['mobile-landscape', 'tablet-landscape']) {
    const landscapeMinimap = resolveHudElement(layout, 'minimap', presentation);
    const landscapeVehicle = resolveHudElement(layout, 'vehicle', presentation);
    assert.equal(landscapeMinimap.anchor, 'bottom-center', `${presentation} map`);
    assert.equal(landscapeVehicle.anchor, 'top-right', `${presentation} vehicle`);
    assert.ok(landscapeVehicle.offset.y >= 40, `${presentation} vehicle clears the top bar`);
  }

  const portrait = resolveHudElement(layout, 'minimap', 'mobile-portrait');
  const landscape = resolveHudElement(layout, 'minimap', 'mobile-landscape');
  assert.ok(portrait.scale > landscape.scale, 'landscape minimap is smaller than portrait');
});

test('a player anchor overrides the presentation default and keeps its drag delta', () => {
  const moved = withHudElement(defaultHudLayout(), 'minimap', {
    anchor: 'top-left',
    offset: { x: 24, y: -10 },
  });
  const resolved = resolveHudElement(moved, 'minimap', 'mobile-portrait');
  assert.equal(resolved.anchor, 'top-left');
  // Phone portrait puts the map at y 58, so a -10 drag lands on 48.
  assert.deepEqual(resolved.offset, { x: 24, y: 48 });
  assert.equal(moved.preset, 'custom');
});

test('presets apply density but keep personal anchors and drag offsets', () => {
  const moved = withHudElement(defaultHudLayout(), 'vitals', {
    anchor: 'bottom-left',
    offset: { x: 16, y: 8 },
  });
  const minimal = applyHudPreset(moved, 'minimal');
  assert.equal(minimal.preset, 'minimal');
  assert.equal(minimal.elements.minimap.enabled, false);
  assert.equal(minimal.elements.vitals.enabled, true);
  assert.equal(minimal.elements.vitals.anchor, 'bottom-left');
  assert.deepEqual(minimal.elements.vitals.offset, { x: 16, y: 8 });
  assert.equal(hudLayoutMatchesPreset(minimal, 'minimal'), true);
  assert.equal(hudLayoutMatchesPreset(minimal, 'standard'), false);
});

test('an unknown preset leaves the layout untouched', () => {
  const layout = defaultHudLayout();
  assert.deepEqual(applyHudPreset(layout, 'nope'), layout);
});

test('global scale and opacity multiply into each element', () => {
  const layout = withHudGlobals(defaultHudLayout(), { scale: 110, opacity: 50 });
  const resolved = resolveHudElement(layout, 'vitals', 'desktop-browser');
  assert.equal(resolved.scale, 110);
  assert.equal(resolved.opacity, 0.5);
  const clamped = withHudGlobals(defaultHudLayout(), { opacity: 35, elements: undefined });
  assert.ok(resolveHudElement(clamped, 'vitals', 'desktop-browser').opacity >= 0.25);
});

test('restore default keeps the account timestamp', () => {
  const custom = withHudElement({ ...defaultHudLayout(), updatedAt: 1234 }, 'vitals', { enabled: false });
  const reset = resetHudLayout(custom);
  assert.equal(reset.updatedAt, 1234);
  assert.equal(reset.elements.vitals.enabled, true);
  assert.equal(reset.preset, 'standard');
});

test('accents resolve to real hex colours', () => {
  assert.equal(hudAccentHex('neutral'), '#e5e9f2');
  assert.equal(hudAccentHex('pink'), '#f472b6');
  assert.equal(hudAccentHex('unknown'), '#e5e9f2');
  assert.equal(new Set(HUD_ACCENTS.map((entry) => entry.hex)).size, HUD_ACCENTS.length);
});

test('anchor styles respect safe areas and the bottom centre offset', () => {
  const style = hudAnchorStyle('top-left', { x: 4, y: 6 });
  assert.match(style.left, /4px/);
  assert.match(style.top, /6px/);
  assert.match(style.left, /safe-left/);
  assert.match(style.top, /safe-top/);

  const right = hudAnchorStyle('bottom-right', { x: 0, y: 0 });
  assert.match(right.right, /safe-right/);
  assert.match(right.bottom, /safe-bottom/);
  assert.equal(right.left, undefined);

  const centre = hudAnchorStyle('bottom-center', { x: 10, y: 0 });
  assert.equal(centre.left, '50%');
  assert.match(centre.transform, /10px/);
});

test('the account payload carries no unknown keys', () => {
  const payload = hudLayoutPayload({
    ...defaultHudLayout(),
    updatedAt: 99,
    extra: 'ignored',
    elements: { ...defaultHudLayout().elements, vitals: { enabled: false } },
  });
  assert.deepEqual(Object.keys(payload).sort(), [
    'accent',
    'elements',
    'opacity',
    'preset',
    'scale',
    'updatedAt',
  ]);
  assert.equal(payload.elements.vitals.enabled, false);
  assert.equal(payload.updatedAt, 99);
});
