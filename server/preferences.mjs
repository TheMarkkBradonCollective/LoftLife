/**
 * Account-synced control preferences: bindings, touch layout and HUD layout.
 *
 * The payload is normalized through the shared modules so an account can never
 * store an unknown action, a reserved browser shortcut, an unimplemented HUD
 * element or an out-of-range scale. `updatedAt` lets a client with offline
 * edits win safely over an older server copy.
 */
import { db, now } from './db.mjs';
import {
  DEFAULT_BINDINGS,
  DEFAULT_TOUCH_LAYOUT,
  normalizeControlsPayload,
} from '../shared/keybindings.mjs';
import { defaultHudLayout, normalizeHudLayout } from '../shared/hud-layout.mjs';

function readRow(userId) {
  return db
    .prepare('SELECT controls_json, controls_updated_at FROM profiles WHERE user_id = ?')
    .get(userId);
}

export function readControls(userId) {
  const row = readRow(userId);
  let parsed = {};
  try {
    parsed = row?.controls_json ? JSON.parse(row.controls_json) : {};
  } catch {
    parsed = {};
  }
  const normalized = normalizeControlsPayload({
    ...parsed,
    updatedAt: Number(row?.controls_updated_at) || 0,
  });
  return normalized;
}

export function saveControls(userId, body = {}) {
  const normalized = normalizeControlsPayload(body);
  const updatedAt = now();
  db.prepare(
    `UPDATE profiles SET controls_json = ?, controls_updated_at = ? WHERE user_id = ?`
  ).run(
    JSON.stringify({ bindings: normalized.bindings, touch: normalized.touch }),
    updatedAt,
    userId
  );
  return { ...normalized, updatedAt };
}

/** Local/offline defaults have no timestamp and never beat an account copy. */
export function emptyControls() {
  return {
    bindings: { ...DEFAULT_BINDINGS },
    touch: { ...DEFAULT_TOUCH_LAYOUT },
    updatedAt: 0,
  };
}

/* --------------------------------- HUD ---------------------------------- */

export function readHudLayout(userId) {
  const row = db
    .prepare('SELECT hud_json, hud_updated_at FROM profiles WHERE user_id = ?')
    .get(userId);
  let parsed = {};
  try {
    parsed = row?.hud_json ? JSON.parse(row.hud_json) : {};
  } catch {
    parsed = {};
  }
  return normalizeHudLayout({
    ...parsed,
    updatedAt: Number(row?.hud_updated_at) || 0,
  });
}

export function saveHudLayout(userId, body = {}) {
  const normalized = normalizeHudLayout(body);
  const updatedAt = now();
  db.prepare('UPDATE profiles SET hud_json = ?, hud_updated_at = ? WHERE user_id = ?').run(
    JSON.stringify({
      preset: normalized.preset,
      accent: normalized.accent,
      scale: normalized.scale,
      opacity: normalized.opacity,
      elements: normalized.elements,
    }),
    updatedAt,
    userId
  );
  return { ...normalized, updatedAt };
}

/** HUD defaults for a device that has never synced. */
export function emptyHudLayout() {
  return defaultHudLayout();
}
