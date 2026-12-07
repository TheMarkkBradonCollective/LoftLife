/**
 * Player HUD layout policy: which HUD elements exist, where they sit, how big
 * and how opaque they are, which accent colour they use, and which preset the
 * player picked.
 *
 * This module is shared by the browser HUD, the account preferences API and the
 * Cloudflare Worker so an account can never store an element, anchor, colour or
 * numeric range the interface does not implement. It is plain ESM with no DOM
 * access, so the node:test suite exercises the exact logic the app runs.
 *
 * Layout rules:
 *   - `elements[id].anchor === 'auto'` follows the presentation default for the
 *     current device class, so a phone and a desktop place the same HUD
 *     sensibly without separate saved copies.
 *   - `elements[id].offset` is a drag delta in CSS pixels relative to that
 *     default, not an absolute screen coordinate. Rotating a phone therefore
 *     never throws a HUD element off-screen.
 *   - Only vitals, minimap and vehicle can be anchored freely; voice and place
 *     live in the top bar and support visibility, scale and opacity only.
 */

export const HUD_LAYOUT_VERSION = 1;

/** Every customizable HUD element, in customization-panel order. */
export const HUD_ELEMENTS = Object.freeze(['vitals', 'voice', 'minimap', 'vehicle', 'location']);

export const HUD_ELEMENT_INFO = Object.freeze({
  vitals: {
    label: 'Vitals',
    detail: 'Health, stamina, hunger and thirst',
    movable: true,
  },
  voice: {
    label: 'Voice',
    detail: 'Microphone mode, mute and voice range',
    movable: false,
  },
  minimap: {
    label: 'Minimap',
    detail: 'Street map, direction and floor',
    movable: true,
  },
  vehicle: {
    label: 'Vehicle',
    detail: 'Only appears while you are in a vehicle',
    movable: true,
  },
  location: {
    label: 'Place',
    detail: 'Where you are and who is here',
    movable: false,
  },
});

export const HUD_ANCHORS = Object.freeze([
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'bottom-center',
]);

export const HUD_ANCHOR_INFO = Object.freeze({
  'top-left': { label: 'Top left' },
  'top-right': { label: 'Top right' },
  'bottom-left': { label: 'Bottom left' },
  'bottom-right': { label: 'Bottom right' },
  'bottom-center': { label: 'Bottom centre' },
});

/**
 * Accents stay close to the LoftLife palette but remain quiet enough to be a
 * HUD detail rather than a theme. `neutral` is the default.
 */
export const HUD_ACCENTS = Object.freeze([
  { id: 'neutral', label: 'Neutral', hex: '#e5e9f2' },
  { id: 'pink', label: 'Loft Pink', hex: '#f472b6' },
  { id: 'violet', label: 'Loft Violet', hex: '#a78bfa' },
  { id: 'blue', label: 'Loft Blue', hex: '#7dd3fc' },
  { id: 'mint', label: 'Mint', hex: '#6ee7b7' },
  { id: 'amber', label: 'Amber', hex: '#fbbf24' },
]);

/** Default anchor per element per presentation. */
const PRESENTATION_ANCHORS = Object.freeze({
  'desktop-browser': { vitals: 'bottom-right', voice: 'top-right', minimap: 'bottom-left', vehicle: 'bottom-center', location: 'top-left' },
  'desktop-app': { vitals: 'bottom-right', voice: 'top-right', minimap: 'bottom-left', vehicle: 'bottom-center', location: 'top-left' },
  'mobile-portrait': { vitals: 'top-left', voice: 'top-right', minimap: 'top-right', vehicle: 'bottom-center', location: 'top-left' },
  // Landscape has the joystick lower-left and the action stack on the right, so
  // the map moves to the bottom centre and the vehicle HUD to the top right.
  'mobile-landscape': { vitals: 'top-left', voice: 'top-right', minimap: 'bottom-center', vehicle: 'top-right', location: 'top-left' },
  'tablet-portrait': { vitals: 'top-left', voice: 'top-right', minimap: 'top-right', vehicle: 'bottom-center', location: 'top-left' },
  'tablet-landscape': { vitals: 'top-left', voice: 'top-right', minimap: 'bottom-center', vehicle: 'top-right', location: 'top-left' },
});

/**
 * Per-presentation default placement and density. Values are relative offsets
 * added to the user's drag delta, so clearing a drag returns the element here.
 */
const PRESENTATION_DEFAULTS = Object.freeze({
  'desktop-browser': {
    vitals: { offset: { x: 0, y: 0 }, scale: 100 },
    voice: { offset: { x: 0, y: 0 }, scale: 100 },
    minimap: { offset: { x: 0, y: 0 }, scale: 100 },
    vehicle: { offset: { x: 0, y: 0 }, scale: 100 },
    location: { offset: { x: 0, y: 0 }, scale: 100 },
  },
  'desktop-app': {
    vitals: { offset: { x: 0, y: 0 }, scale: 100 },
    voice: { offset: { x: 0, y: 0 }, scale: 100 },
    minimap: { offset: { x: 0, y: 8 }, scale: 100 },
    vehicle: { offset: { x: 0, y: 0 }, scale: 100 },
    location: { offset: { x: 0, y: 0 }, scale: 100 },
  },
  'mobile-portrait': {
    // Below the full place block on the left (title, floor and presence) and
    // below the top button row on the right.
    vitals: { offset: { x: 0, y: 126 }, scale: 92 },
    voice: { offset: { x: 0, y: 0 }, scale: 100 },
    minimap: { offset: { x: 0, y: 58 }, scale: 88 },
    vehicle: { offset: { x: 0, y: 0 }, scale: 92 },
    location: { offset: { x: 0, y: 0 }, scale: 100 },
  },
  'mobile-landscape': {
    // Tight vertical space: clear the place block but stop above the joystick.
    vitals: { offset: { x: 0, y: 112 }, scale: 88 },
    voice: { offset: { x: 0, y: 0 }, scale: 100 },
    minimap: { offset: { x: 0, y: 0 }, scale: 80 },
    vehicle: { offset: { x: 0, y: 46 }, scale: 88 },
    location: { offset: { x: 0, y: 0 }, scale: 100 },
  },
  'tablet-portrait': {
    vitals: { offset: { x: 0, y: 126 }, scale: 100 },
    voice: { offset: { x: 0, y: 0 }, scale: 105 },
    minimap: { offset: { x: 0, y: 58 }, scale: 108 },
    vehicle: { offset: { x: 0, y: 0 }, scale: 100 },
    location: { offset: { x: 0, y: 0 }, scale: 100 },
  },
  'tablet-landscape': {
    vitals: { offset: { x: 0, y: 112 }, scale: 100 },
    voice: { offset: { x: 0, y: 0 }, scale: 105 },
    minimap: { offset: { x: 0, y: 0 }, scale: 88 },
    vehicle: { offset: { x: 0, y: 50 }, scale: 100 },
    location: { offset: { x: 0, y: 0 }, scale: 100 },
  },
});

const AUTO_ANCHORS = Object.freeze({
  'desktop-browser': PRESENTATION_ANCHORS['desktop-browser'],
  'desktop-app': PRESENTATION_ANCHORS['desktop-app'],
  'mobile-portrait': PRESENTATION_ANCHORS['mobile-portrait'],
  'mobile-landscape': PRESENTATION_ANCHORS['mobile-landscape'],
  'tablet-portrait': PRESENTATION_ANCHORS['tablet-portrait'],
  'tablet-landscape': PRESENTATION_ANCHORS['tablet-landscape'],
});

const DEFAULT_ELEMENT = Object.freeze({ enabled: true, anchor: 'auto', scale: 100, opacity: 100, offset: { x: 0, y: 0 } });

export const DEFAULT_HUD_LAYOUT = Object.freeze({
  version: HUD_LAYOUT_VERSION,
  preset: 'standard',
  accent: 'neutral',
  scale: 100,
  opacity: 82,
  elements: Object.freeze({
    vitals: DEFAULT_ELEMENT,
    voice: DEFAULT_ELEMENT,
    minimap: DEFAULT_ELEMENT,
    vehicle: DEFAULT_ELEMENT,
    location: DEFAULT_ELEMENT,
  }),
  updatedAt: 0,
});

/**
 * Presets are full element configurations. Selecting one replaces element
 * visibility/density but keeps anchors and drag offsets, because those are
 * device ergonomics rather than a look.
 */
export const HUD_PRESETS = Object.freeze([
  {
    id: 'standard',
    label: 'Standard',
    detail: 'Every element on, neutral accent.',
    accent: 'neutral',
    scale: 100,
    opacity: 82,
    elements: {
      vitals: { enabled: true, scale: 100, opacity: 100 },
      voice: { enabled: true, scale: 100, opacity: 100 },
      minimap: { enabled: true, scale: 100, opacity: 100 },
      vehicle: { enabled: true, scale: 100, opacity: 100 },
      location: { enabled: true, scale: 100, opacity: 100 },
    },
  },
  {
    id: 'compact',
    label: 'Compact',
    detail: 'Smaller, dimmer HUD for a clear view of the world.',
    accent: 'neutral',
    scale: 90,
    opacity: 72,
    elements: {
      vitals: { enabled: true, scale: 92, opacity: 100 },
      voice: { enabled: true, scale: 92, opacity: 100 },
      minimap: { enabled: true, scale: 88, opacity: 92 },
      vehicle: { enabled: true, scale: 92, opacity: 100 },
      location: { enabled: true, scale: 92, opacity: 100 },
    },
  },
  {
    id: 'minimal',
    label: 'Minimal',
    detail: 'Vitals and voice only. No minimap, no place label.',
    accent: 'neutral',
    scale: 100,
    opacity: 80,
    elements: {
      vitals: { enabled: true, scale: 100, opacity: 100 },
      voice: { enabled: true, scale: 100, opacity: 100 },
      minimap: { enabled: false, scale: 100, opacity: 100 },
      vehicle: { enabled: true, scale: 100, opacity: 100 },
      location: { enabled: false, scale: 100, opacity: 100 },
    },
  },
  {
    id: 'creator',
    label: 'Creator',
    detail: 'Everything visible and brighter for streaming.',
    accent: 'violet',
    scale: 105,
    opacity: 92,
    elements: {
      vitals: { enabled: true, scale: 104, opacity: 100 },
      voice: { enabled: true, scale: 104, opacity: 100 },
      minimap: { enabled: true, scale: 108, opacity: 100 },
      vehicle: { enabled: true, scale: 104, opacity: 100 },
      location: { enabled: true, scale: 104, opacity: 100 },
    },
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    detail: 'Minimap and place only while wandering; vitals fade in.',
    accent: 'blue',
    scale: 96,
    opacity: 64,
    elements: {
      vitals: { enabled: true, scale: 96, opacity: 85 },
      voice: { enabled: true, scale: 96, opacity: 100 },
      minimap: { enabled: true, scale: 112, opacity: 100 },
      vehicle: { enabled: true, scale: 96, opacity: 100 },
      location: { enabled: true, scale: 100, opacity: 100 },
    },
  },
]);

const EPSILON_SCALE = 0.5;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function numberOr(value, fallback) {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : fallback;
}

/** @param {unknown} value */
export function isHudElement(value) {
  return typeof value === 'string' && HUD_ELEMENTS.includes(value);
}

/** @param {unknown} value */
export function isHudAnchor(value) {
  return typeof value === 'string' && HUD_ANCHORS.includes(value);
}

/** @param {unknown} value */
export function isHudAccent(value) {
  return typeof value === 'string' && HUD_ACCENTS.some((entry) => entry.id === value);
}

/** @param {unknown} value */
export function hudPreset(value) {
  return HUD_PRESETS.find((entry) => entry.id === value) ?? null;
}

export function hudAccentHex(accentId) {
  return (HUD_ACCENTS.find((entry) => entry.id === accentId) ?? HUD_ACCENTS[0]).hex;
}

export function hudPresentationDefaults(presentation) {
  return PRESENTATION_DEFAULTS[presentation] ?? PRESENTATION_DEFAULTS['desktop-browser'];
}

function normalizeOffset(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return {
    x: Math.round(clamp(numberOr(source.x, 0), -600, 600)),
    y: Math.round(clamp(numberOr(source.y, 0), -600, 600)),
  };
}

function normalizeElement(id, input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const movable = HUD_ELEMENT_INFO[id].movable;
  return {
    enabled: source.enabled === undefined ? DEFAULT_ELEMENT.enabled : source.enabled !== false,
    anchor: movable && isHudAnchor(source.anchor) ? source.anchor : 'auto',
    scale: clamp(numberOr(source.scale, DEFAULT_ELEMENT.scale), 70, 140),
    opacity: clamp(numberOr(source.opacity, DEFAULT_ELEMENT.opacity), 35, 100),
    offset: movable ? normalizeOffset(source.offset) : { x: 0, y: 0 },
  };
}

/**
 * Normalize any stored or submitted layout. Unknown elements are dropped and
 * every numeric value is clamped, so the API cannot persist a HUD that draws
 * off-screen or invisible.
 *
 * @param {unknown} input
 */
export function normalizeHudLayout(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const elements = {};
  for (const id of HUD_ELEMENTS) {
    elements[id] = normalizeElement(id, source.elements?.[id]);
  }
  const presetId = typeof source.preset === 'string' && (source.preset === 'custom' || hudPreset(source.preset))
    ? source.preset
    : DEFAULT_HUD_LAYOUT.preset;
  return {
    version: HUD_LAYOUT_VERSION,
    preset: presetId,
    accent: isHudAccent(source.accent) ? source.accent : DEFAULT_HUD_LAYOUT.accent,
    scale: clamp(numberOr(source.scale, DEFAULT_HUD_LAYOUT.scale), 70, 140),
    opacity: clamp(numberOr(source.opacity, DEFAULT_HUD_LAYOUT.opacity), 35, 100),
    elements,
    updatedAt: Math.max(0, numberOr(source.updatedAt, 0)),
  };
}

/** Stored copy used when an account has never saved a HUD layout. */
export function defaultHudLayout() {
  return normalizeHudLayout(DEFAULT_HUD_LAYOUT);
}

/**
 * Resolve one element for a presentation: the anchor a player chose (or the
 * device default), the effective pixel offset, and the combined scale/opacity.
 *
 * @param {{elements: Record<string, any>, scale: number, opacity: number}} layout
 * @param {string} id
 * @param {string} presentation
 */
export function resolveHudElement(layout, id, presentation) {
  const info = HUD_ELEMENT_INFO[id];
  if (!info) throw new Error(`Unknown HUD element: ${id}`);
  const element = normalizeElement(id, layout?.elements?.[id]);
  const defaults = hudPresentationDefaults(presentation)[id] ?? { offset: { x: 0, y: 0 }, scale: 100 };
  const autoAnchors = AUTO_ANCHORS[presentation] ?? AUTO_ANCHORS['desktop-browser'];
  const anchor = info.movable ? (element.anchor === 'auto' ? autoAnchors[id] : element.anchor) : autoAnchors[id];
  const globalScale = clamp(numberOr(layout?.scale, 100), 70, 140) / 100;
  const globalOpacity = clamp(numberOr(layout?.opacity, 82), 35, 100) / 100;
  return {
    id,
    enabled: element.enabled,
    movable: info.movable,
    anchor,
    offset: {
      x: element.offset.x + defaults.offset.x,
      y: element.offset.y + defaults.offset.y,
    },
    scale: (element.scale * defaults.scale * globalScale) / 100,
    opacity: clamp((element.opacity * globalOpacity) / 100, 0.25, 1),
  };
}

/**
 * Absolute CSS placement for an anchor + offset. Keeps the HUD inside the
 * safe-area insets of notched phones and the installed Windows window.
 *
 * @param {string} anchor
 * @param {{x:number,y:number}} offset
 * @param {number} [margin]
 */
export function hudAnchorStyle(anchor, offset = { x: 0, y: 0 }, margin = 12) {
  const style = {};
  const x = Math.round(numberOr(offset.x, 0));
  const y = Math.round(numberOr(offset.y, 0));
  if (anchor === 'bottom-center') {
    style.left = '50%';
    style.bottom = `calc(${margin}px + var(--ll-safe-bottom, 0px) + ${y}px)`;
    style.transform = `translateX(calc(-50% + ${x}px))`;
    return style;
  }
  const horizontal = anchor.endsWith('right') ? 'right' : 'left';
  const vertical = anchor.startsWith('top') ? 'top' : 'bottom';
  style[horizontal] = `calc(${margin}px + var(--ll-safe-${horizontal}, 0px) + ${x}px)`;
  style[vertical] = `calc(${margin}px + var(--ll-safe-${vertical}, 0px) + ${y}px)`;
  return style;
}

/**
 * Apply a preset while preserving each element's anchor and drag offset.
 *
 * @param {unknown} layout
 * @param {string} presetId
 */
export function applyHudPreset(layout, presetId) {
  const current = normalizeHudLayout(layout);
  const preset = hudPreset(presetId);
  if (!preset) return current;
  const elements = {};
  for (const id of HUD_ELEMENTS) {
    const previous = current.elements[id];
    const next = preset.elements[id] ?? {};
    elements[id] = normalizeElement(id, { ...previous, ...next });
  }
  return normalizeHudLayout({
    ...current,
    preset: preset.id,
    accent: preset.accent,
    scale: preset.scale,
    opacity: preset.opacity,
    elements,
  });
}

/** Patch one element and mark the layout custom when it no longer matches a preset. */
export function withHudElement(layout, id, patch) {
  const current = normalizeHudLayout(layout);
  if (!isHudElement(id)) return current;
  return normalizeHudLayout({
    ...current,
    preset: 'custom',
    elements: { ...current.elements, [id]: { ...current.elements[id], ...(patch ?? {}) } },
  });
}

/** Patch the global layout values (accent, scale, opacity). */
export function withHudGlobals(layout, patch) {
  const current = normalizeHudLayout(layout);
  return normalizeHudLayout({ ...current, preset: 'custom', ...(patch ?? {}) });
}

/** Restore defaults but keep the account timestamp untouched. */
export function resetHudLayout(layout) {
  const current = normalizeHudLayout(layout);
  return normalizeHudLayout({ ...defaultHudLayout(), updatedAt: current.updatedAt });
}

/** True when a layout differs from a preset, used to label the customization panel. */
export function hudLayoutMatchesPreset(layout, presetId) {
  const preset = hudPreset(presetId);
  if (!preset) return false;
  const current = normalizeHudLayout(layout);
  if (Math.abs(current.scale - preset.scale) > EPSILON_SCALE) return false;
  if (Math.abs(current.opacity - preset.opacity) > EPSILON_SCALE) return false;
  if (current.accent !== preset.accent) return false;
  return HUD_ELEMENTS.every((id) => {
    const element = current.elements[id];
    const target = preset.elements[id];
    if (!target) return true;
    if (element.enabled !== target.enabled) return false;
    if (Math.abs(element.scale - target.scale) > EPSILON_SCALE) return false;
    return Math.abs(element.opacity - target.opacity) <= EPSILON_SCALE;
  });
}

/**
 * Serialize the account-safe payload. Anchors, offsets and timestamps are data;
 * nothing here is trusted blindly by the API.
 */
export function hudLayoutPayload(layout) {
  const normalized = normalizeHudLayout(layout);
  return {
    preset: normalized.preset,
    accent: normalized.accent,
    scale: normalized.scale,
    opacity: normalized.opacity,
    elements: normalized.elements,
    updatedAt: normalized.updatedAt,
  };
}
