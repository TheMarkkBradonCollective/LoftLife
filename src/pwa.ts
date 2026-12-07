import { useEffect, useState } from 'react';

/**
 * Installable LoftLife PWA plumbing.
 *
 * One identity: the installed app and the browser tab load the same URL, the
 * same account and the same multiplayer world. This module only surfaces the
 * browser's install prompt, reports a waiting update, and tracks connectivity.
 * It never claims the game is playable offline.
 */

export interface PwaState {
  /** Service worker + manifest support in this browser. */
  supported: boolean;
  /** A `beforeinstallprompt` event is waiting for a user gesture. */
  installable: boolean;
  /** Already running from an installed window (standalone/fullscreen). */
  installed: boolean;
  /** A newer build is installed and waiting; applyUpdate() switches to it. */
  updateReady: boolean;
  /** navigator.onLine; multiplayer still needs a live connection either way. */
  online: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const initial = (): PwaState => {
  if (typeof window === 'undefined') {
    return { supported: false, installable: false, installed: false, updateReady: false, online: true };
  }
  const installed =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.matchMedia?.('(display-mode: fullscreen)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    supported: 'serviceWorker' in navigator,
    installable: false,
    installed,
    updateReady: false,
    online: navigator.onLine !== false,
  };
};

let state: PwaState = initial();
let installEvent: BeforeInstallPromptEvent | null = null;
let registration: ServiceWorkerRegistration | null = null;
const listeners = new Set<() => void>();

function emit(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function getPwaState(): PwaState {
  return state;
}

export function subscribePwa(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React binding for install/update/online state. */
export function usePwaState(): PwaState {
  const [, bump] = useState(0);
  useEffect(() => subscribePwa(() => bump((value) => value + 1)), []);
  return state;
}

/**
 * Show the browser's installation prompt. Returns 'unavailable' when the
 * browser never offered one (iOS Safari, already installed, or non-HTTPS).
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!installEvent) return 'unavailable';
  const event = installEvent;
  installEvent = null;
  emit({ installable: false });
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice.outcome;
  } catch {
    return 'unavailable';
  }
}

/**
 * Activate a waiting service worker and reload once it controls the page, so
 * the player moves to the new build as a single deliberate action.
 */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (!waiting) return;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

function whenInstalled() {
  emit({ installed: true, installable: false });
}

function trackRegistration(reg: ServiceWorkerRegistration) {
  registration = reg;
  if (reg.waiting && navigator.serviceWorker.controller) emit({ updateReady: true });
  reg.addEventListener('updatefound', () => {
    const installing = reg.installing;
    if (!installing) return;
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        emit({ updateReady: true });
      }
    });
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keep the event so the Install control can trigger it later.
    event.preventDefault();
    installEvent = event as BeforeInstallPromptEvent;
    emit({ installable: true });
  });
  window.addEventListener('appinstalled', whenInstalled);
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', (event) => {
    if (event.matches) whenInstalled();
    else emit({ installed: false });
  });
  window.addEventListener('online', () => emit({ online: true }));
  window.addEventListener('offline', () => emit({ online: false }));

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then(trackRegistration)
        .catch((error) => {
          // PWA installation is optional; registration must never stop the game.
          console.warn('[LoftLife] Service worker registration failed:', error);
        });
      navigator.serviceWorker.ready
        .then((ready) => {
          if (ready.waiting && navigator.serviceWorker.controller) emit({ updateReady: true });
        })
        .catch(() => undefined);
    });
  }
}
