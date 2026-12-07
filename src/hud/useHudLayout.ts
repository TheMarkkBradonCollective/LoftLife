import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type HudLayoutPreferences } from '../net/api';
import {
  applyHudPreset,
  defaultHudLayout,
  normalizeHudLayout,
  resetHudLayout,
  withHudElement,
  withHudGlobals,
} from '../../shared/hud-layout.mjs';
import type { HudElementPatch } from './hudLayoutTypes';

const STORAGE_KEY = 'loftlife_hud_layout_v1';

/**
 * Last-known HUD layout on this device.
 *
 * It is a cache, not the source of truth: the account copy wins whenever it is
 * newer, and a signed-in player's layout is always written to their account so
 * it follows them to another browser, the Windows app or their phone. Signed-out
 * play still works from this cache.
 */
function readLocal(): HudLayoutPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultHudLayout() as HudLayoutPreferences;
    return normalizeHudLayout(JSON.parse(raw)) as HudLayoutPreferences;
  } catch {
    return defaultHudLayout() as HudLayoutPreferences;
  }
}

function writeLocal(layout: HudLayoutPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Private mode: the in-memory layout still works for this session.
  }
}

export interface HudLayoutState extends HudLayoutPreferences {
  /** True only when a signed-in account copy is being written. */
  syncing: boolean;
  syncError: string | null;
  /** Timestamp of the last confirmed account save, 0 when never saved. */
  savedAt: number;
}

/**
 * Account-synced HUD layout, local-first.
 *
 * Changes apply to the live HUD immediately, are cached locally and pushed to
 * the account with a short debounce. On sign-in the newer copy wins, so offline
 * edits are never lost and a fresh device adopts the player's saved HUD.
 */
export function useHudLayout(options: { online: boolean; userId?: string | null }) {
  const [state, setState] = useState<HudLayoutPreferences>(readLocal);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState(0);
  const saveTimer = useRef<number | null>(null);
  const pending = useRef<HudLayoutPreferences | null>(null);

  const persist = useCallback((next: HudLayoutPreferences) => {
    writeLocal(next);
    setState(next);
  }, []);

  const push = useCallback(
    async (next: HudLayoutPreferences) => {
      if (!options.online) return;
      setSyncing(true);
      try {
        const saved = await api.saveHudLayout({
          preset: next.preset,
          accent: next.accent,
          scale: next.scale,
          opacity: next.opacity,
          elements: next.elements,
          updatedAt: next.updatedAt,
        });
        const merged = normalizeHudLayout(saved) as HudLayoutPreferences;
        writeLocal(merged);
        setState((prev) => ({ ...prev, updatedAt: merged.updatedAt }));
        setSavedAt(merged.updatedAt);
        setSyncError(null);
      } catch (error) {
        setSyncError(error instanceof Error ? error.message : 'HUD layout not synced');
      } finally {
        setSyncing(false);
        pending.current = null;
      }
    },
    [options.online]
  );

  // Pull once per signed-in account and resolve by timestamp.
  useEffect(() => {
    if (!options.online || !options.userId) return;
    let cancelled = false;
    (async () => {
      setSyncing(true);
      try {
        const remote = (await api.getHudLayout()) as HudLayoutPreferences;
        if (cancelled) return;
        const local = readLocal();
        if (!remote.updatedAt || local.updatedAt > remote.updatedAt) {
          if (local.updatedAt > remote.updatedAt) await push(local);
          else {
            const seeded = { ...local, updatedAt: remote.updatedAt || Date.now() };
            persist(seeded as HudLayoutPreferences);
          }
        } else {
          const adopted = normalizeHudLayout(remote) as HudLayoutPreferences;
          persist(adopted);
          setSavedAt(adopted.updatedAt);
        }
        setSyncError(null);
      } catch (error) {
        setSyncError(error instanceof Error ? error.message : 'HUD layout not synced');
      } finally {
        if (!cancelled) setSyncing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // push is keyed by connectivity; the effect runs once per account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.online, options.userId]);

  const schedulePush = useCallback(
    (next: HudLayoutPreferences) => {
      if (!options.online) return;
      pending.current = next;
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        saveTimer.current = null;
        const queued = pending.current;
        if (queued) void push(queued);
      }, 600);
    },
    [options.online, push]
  );

  useEffect(
    () => () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    },
    []
  );

  const update = useCallback(
    (mutator: (current: HudLayoutPreferences) => HudLayoutPreferences) => {
      setState((prev) => {
        const next = normalizeHudLayout({ ...mutator(prev), updatedAt: Date.now() }) as HudLayoutPreferences;
        writeLocal(next);
        schedulePush(next);
        return next;
      });
    },
    [schedulePush]
  );

  const setPreset = useCallback(
    (presetId: string) => update((current) => applyHudPreset(current, presetId) as HudLayoutPreferences),
    [update]
  );

  const setElement = useCallback(
    (id: string, patch: HudElementPatch) =>
      update((current) => withHudElement(current, id, patch) as HudLayoutPreferences),
    [update]
  );

  const setGlobals = useCallback(
    (patch: { accent?: string; scale?: number; opacity?: number }) =>
      update((current) => withHudGlobals(current, patch) as HudLayoutPreferences),
    [update]
  );

  const reset = useCallback(
    () => update((current) => resetHudLayout(current) as HudLayoutPreferences),
    [update]
  );

  /** Flush a debounced change immediately (the panel's Save button). */
  const saveNow = useCallback(() => {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const queued = pending.current;
    if (queued) void push(queued);
    else if (options.online) void push(state);
  }, [options.online, push, state]);

  return {
    layout: state as HudLayoutPreferences,
    syncing: syncing && options.online,
    syncError,
    savedAt,
    setPreset,
    setElement,
    setGlobals,
    reset,
    saveNow,
  };
}
