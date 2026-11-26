import { useEffect, useMemo, useState } from 'react';

/**
 * LoftLife presentation targets.
 *
 * Six deliberately separate interface designs share one game runtime. Detection
 * uses viewport geometry, orientation and input capabilities — never a bare
 * user-agent check — so a tablet is not mistaken for a phone and a resized
 * desktop browser keeps its mouse-and-keyboard HUD.
 */
export type PresentationMode =
  | 'mobile-portrait'
  | 'mobile-landscape'
  | 'tablet-portrait'
  | 'tablet-landscape'
  | 'desktop-browser'
  | 'desktop-app';

export type PresentationFamily = 'mobile' | 'tablet' | 'desktop';
export type Orientation = 'portrait' | 'landscape';

export interface Presentation {
  /** The presentation target currently in use. */
  mode: PresentationMode;
  family: PresentationFamily;
  orientation: Orientation;
  /** True when the primary pointer is a finger. */
  touch: boolean;
  /** True for the installed desktop shell (or a standalone desktop window). */
  app: boolean;
  width: number;
  height: number;
  /** Layout density for the desktop shell, derived from the real window size. */
  density: 'compact' | 'cozy' | 'roomy';
  /** True on short viewports (phone landscape, small windows). */
  short: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
}

const MODES: PresentationMode[] = [
  'mobile-portrait',
  'mobile-landscape',
  'tablet-portrait',
  'tablet-landscape',
  'desktop-browser',
  'desktop-app',
];

const MODE_META: Record<
  PresentationMode,
  { family: PresentationFamily; orientation: Orientation; app: boolean }
> = {
  'mobile-portrait': { family: 'mobile', orientation: 'portrait', app: false },
  'mobile-landscape': { family: 'mobile', orientation: 'landscape', app: false },
  'tablet-portrait': { family: 'tablet', orientation: 'portrait', app: false },
  'tablet-landscape': { family: 'tablet', orientation: 'landscape', app: false },
  'desktop-browser': { family: 'desktop', orientation: 'landscape', app: false },
  'desktop-app': { family: 'desktop', orientation: 'landscape', app: true },
};

/**
 * Preview override, used for QA and for showing one presentation on another
 * device. Example: `?presentation=tablet-landscape`.
 */
function readOverride(): PresentationMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = new URLSearchParams(window.location.search).get('presentation');
    if (value && (MODES as string[]).includes(value)) return value as PresentationMode;
  } catch {
    // Ignore malformed URLs.
  }
  return null;
}

function media(query: string): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}

/** True when running inside the installed LoftLife desktop shell. */
function detectDesktopShell(): boolean {
  if (typeof window === 'undefined') return false;
  const flagged =
    (window as unknown as { __LOFTLIFE_DESKTOP_APP__?: boolean }).__LOFTLIFE_DESKTOP_APP__ === true ||
    document.documentElement.dataset.loftlifeApp === 'desktop';
  const standalone =
    media('(display-mode: standalone)') ||
    media('(display-mode: window-controls-overlay)') ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  // A user-agent hint is a *supporting* signal only; geometry decides layout.
  const shellHint = /\bLoftLife(Desktop|App)\b|Electron|loftlife-desktop/i.test(
    navigator.userAgent ?? ''
  );
  const finePointer = media('(pointer: fine)') || !media('(pointer: coarse)');
  return Boolean(flagged || shellHint || (standalone && finePointer));
}

export function detectPresentation(
  width = typeof window === 'undefined' ? 1440 : window.innerWidth,
  height = typeof window === 'undefined' ? 900 : window.innerHeight
): Presentation {
  const coarse = media('(pointer: coarse)');
  const fine = media('(pointer: fine)');
  const touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints || 0;
  // Touch laptops keep the desktop HUD: a coarse touch layer does not by itself
  // mean the player wants phone controls.
  const touch = coarse || (!fine && touchPoints > 0);
  const app = detectDesktopShell();

  const override = readOverride();
  let mode: PresentationMode;
  if (override) {
    mode = override;
  } else if (touch) {
    const shortSide = Math.min(width, height);
    const longSide = Math.max(width, height);
    // Tablet in either orientation: iPad mini (744×1133) and up. Phones top out
    // around a 500 px short side even in landscape.
    const tablet = shortSide >= 700 && longSide >= 900;
    if (tablet) mode = height >= width ? 'tablet-portrait' : 'tablet-landscape';
    else mode = width > height ? 'mobile-landscape' : 'mobile-portrait';
  } else {
    mode = app ? 'desktop-app' : 'desktop-browser';
  }

  const meta = MODE_META[mode];
  const shortSide = Math.min(width, height);
  const density: Presentation['density'] =
    width < 1280 || height < 760 ? 'compact' : width >= 2080 && height >= 1200 ? 'roomy' : 'cozy';

  return {
    mode,
    family: meta.family,
    orientation: meta.orientation,
    touch: meta.family === 'desktop' ? touch : true,
    app: meta.app,
    width,
    height,
    density,
    short: shortSide < 520,
    isMobile: meta.family === 'mobile',
    isTablet: meta.family === 'tablet',
    isDesktop: meta.family === 'desktop',
  };
}

/**
 * Live presentation state. Rotation and resize only change *this hook's* value:
 * the 3D viewport keeps its scene, avatar pose and camera, and React does not
 * remount the world because the presentation layer is a sibling.
 */
export function usePresentation(): Presentation {
  const [size, setSize] = useState(() => ({
    width: typeof window === 'undefined' ? 1440 : window.innerWidth,
    height: typeof window === 'undefined' ? 900 : window.innerHeight,
  }));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Read synchronously in the event handlers: a rotation or a window resize
    // must swap the HUD immediately, and deferred timers are throttled in
    // background tabs and during mobile orientation transitions.
    const read = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      setSize((prev) =>
        Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
          ? prev
          : { width, height }
      );
    };
    read();

    window.addEventListener('resize', read, { passive: true });
    window.addEventListener('orientationchange', read);
    document.addEventListener('visibilitychange', read);
    window.visualViewport?.addEventListener('resize', read);
    screen.orientation?.addEventListener?.('change', read);
    // ResizeObserver fires after layout settles, which catches the case where a
    // resize event arrives before innerWidth reports the new box.
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => read());
    observer?.observe(document.documentElement);
    const queries = [
      window.matchMedia?.('(pointer: coarse)'),
      window.matchMedia?.('(pointer: fine)'),
      window.matchMedia?.('(display-mode: standalone)'),
      window.matchMedia?.('(orientation: portrait)'),
    ].filter(Boolean) as MediaQueryList[];
    for (const query of queries) query.addEventListener?.('change', read);

    return () => {
      window.removeEventListener('resize', read);
      window.removeEventListener('orientationchange', read);
      document.removeEventListener('visibilitychange', read);
      window.visualViewport?.removeEventListener('resize', read);
      screen.orientation?.removeEventListener?.('change', read);
      observer?.disconnect();
      for (const query of queries) query.removeEventListener?.('change', read);
    };
  }, []);

  const presentation = useMemo(
    () => detectPresentation(size.width, size.height),
    [size.width, size.height]
  );

  // Expose the target to CSS so shared dialogs can present themselves
  // differently (bottom sheet vs. floating card) without JS duplication.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.presentation = presentation.mode;
    root.dataset.presentationFamily = presentation.family;
    root.dataset.presentationOrientation = presentation.orientation;
    root.dataset.touch = String(presentation.touch);
  }, [presentation]);

  return presentation;
}

/** Small badge copy for the HUD (and useful in QA screenshots). */
export function presentationLabel(mode: PresentationMode): string {
  switch (mode) {
    case 'mobile-portrait':
      return 'Mobile · Portrait';
    case 'mobile-landscape':
      return 'Mobile · Landscape';
    case 'tablet-portrait':
      return 'Tablet · Portrait';
    case 'tablet-landscape':
      return 'Tablet · Landscape';
    case 'desktop-app':
      return 'Desktop App';
    default:
      return 'Desktop';
  }
}
