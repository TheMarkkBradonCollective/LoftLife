import {createRoot} from 'react-dom/client';
import {useEffect, useState} from 'react';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/fraunces/latin-700.css';
import '@fontsource/quicksand/latin-700.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {BootScreen} from './brand/BootScreen';
import './index.css';
import './pwa.ts';
import { SessionProvider, useSession} from './session';
import { SettingsProvider } from './platform/settings';
import { PlatformApp } from './platform/PlatformApp';
import { UiLab } from './ui-lab/UiLab';

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function Root() {
  const {status} = useSession();
  const captureBoot =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('dev') === 'capture-ui' &&
    new URLSearchParams(window.location.search).get('shot') === 'boot';
  const [hold, setHold] = useState(true);
  const [progress, setProgress] = useState(8);

  useEffect(() => {
    if (captureBoot) return;
    const started = performance.now();
    const minimum = prefersReducedMotion() ? 180 : 720;
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = now - started;
      const cap = status === 'loading' ? 76 : 100;
      setProgress(Math.min(cap, 8 + elapsed / 9));
      if (status !== 'loading' && elapsed >= minimum) {
        setHold(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [status, captureBoot]);

  if (captureBoot) {
    return <BootScreen progress={64} label="Opening the loft" detail="Preparing your visit" />;
  }
  if (status === 'loading' || hold) {
    const label = status === 'loading' ? 'Opening the loft' : 'Welcome in';
    return <BootScreen progress={progress} label={label} detail="The Meridian is just ahead" />;
  }
  return (
    <div className="ll-screen h-full w-full">
      <PlatformApp />
    </div>
  );
}

const uiLab = new URLSearchParams(window.location.search).get('dev') === 'ui-lab';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {uiLab ? (
      <UiLab />
    ) : (
      <SessionProvider>
        <SettingsProvider>
          <Root />
        </SettingsProvider>
      </SessionProvider>
    )}
  </ErrorBoundary>
);
