/**
 * Installable LoftLife PWA: registration, install prompt and update handoff.
 *
 * The service worker caches the app shell so the window still opens offline,
 * but gameplay needs the authoritative server. Offline state is reported
 * honestly (never as "playing offline") and multiplayer reconnects through the
 * existing realtime client when the network returns.
 */
import { useEffect, useState } from 'react';

export type InstallState = 'unsupported' | 'available' | 'installed' | 'dismissed';
export type UpdateState = 'idle' | 'ready' | 'applying';

export interface PwaState {
  install: InstallState;
  update: UpdateState;
  /** Browser reported offline; gameplay stays unavailable until reconnect. */
  offline: boolean;
  /** True when the page is running as the installed app/PWA. */
  standalone: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const PWA_EVENT = 'loftlife:pwa-state';
const INSTALL_EVENT = 'loftlife:pwa-install-available';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let registration: ServiceWorkerRegistration | null = null;
let reloading = false;

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.matchMedia?.('(display-mode: fullscreen)').matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

const state: PwaState = {
  install: typeof window === 'undefined' ? 'unsupported' : isStandalone() ? 'installed' : 'unsupported',
  update: 'idle',
  offline: typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  standalone: typeof window !== 'undefined' ? isStandalone() : false,
};

const listeners = new Set<(next: PwaState) => void>();

function emit(patch: Partial<PwaState> = {}) {
  Object.assign(state, patch);
  const snapshot = { ...state };
  for (const listener of listeners) listener(snapshot);
  window.dispatchEvent(new CustomEvent(PWA_EVENT, { detail: snapshot }));
}

function updateInstallState() {
  if (isStandalone()) {
    emit({ install: 'installed', standalone: true });
    return;
  }
  if (deferredPrompt) {
    emit({ install: 'available', standalone: false });
    window.dispatchEvent(new Event(INSTALL_EVENT));
  } else if (state.install !== 'dismissed') {
    emit({ install: 'unsupported', standalone: false });
  }
}

/**
 * Ask the browser to show its native install prompt. Resolves with the
 * player's actual choice; a dismissal is remembered so the UI stops asking.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const prompt = deferredPrompt;
  deferredPrompt = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted') {
      emit({ install: 'installed' });
      return 'accepted';
    }
    emit({ install: 'dismissed' });
    return 'dismissed';
  } catch {
    emit({ install: 'unsupported' });
    return 'unavailable';
  }
}

/** Skip the waiting worker and reload once it takes control. */
export function applyUpdate(): void {
  const waiting = registration?.waiting;
  if (!waiting || reloading) return;
  reloading = true;
  emit({ update: 'applying' });
  const reload = () => window.location.reload();
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
  waiting.postMessage({ type: 'SKIP_WAITING' });
  // If the browser does not fire controllerchange (some Android WebViews),
  // reload anyway so the player is never stuck on a half-updated page.
  window.setTimeout(() => {
    if (!document.hidden) reload();
  }, 4000);
}

/** Ask the browser for a new worker (resume from background on Android). */
export function checkForUpdate(): void {
  void registration?.update?.().catch(() => {
    /* offline: the current cached shell keeps working */
  });
}

function watchRegistration(reg: ServiceWorkerRegistration) {
  registration = reg;
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        emit({ update: 'ready' });
      }
    });
  });
  if (reg.waiting && navigator.serviceWorker.controller) emit({ update: 'ready' });
}

function start() {
  if (typeof window === 'undefined') return;
  emit({ standalone: isStandalone() });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    updateInstallState();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit({ install: 'installed' });
  });
  window.addEventListener('online', () => emit({ offline: false }));
  window.addEventListener('offline', () => emit({ offline: true }));

  // A resume from Android background suspension is the moment a waiting
  // worker usually appears; checking here keeps the update one tap away.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  });

  if (!('serviceWorker' in navigator)) {
    updateInstallState();
    return;
  }
  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(watchRegistration)
      .catch((error) => {
        // PWA installation remains optional; never prevent the game from starting.
        console.warn('[LoftLife] Service worker registration failed:', error);
      });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

start();

/** Live PWA state for the settings screen. */
export function usePwaState(): PwaState {
  const [snapshot, setSnapshot] = useState<PwaState>({ ...state });
  useEffect(() => {
    const listener = (next: PwaState) => setSnapshot(next);
    listeners.add(listener);
    listener({ ...state });
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return snapshot;
}

export { INSTALL_EVENT, PWA_EVENT };
