import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, DoorOpen, RefreshCw } from 'lucide-react';
import { api } from '../net/api';
import { AuthGate } from '../components/AuthGate';
import { LoftMark, LoftWordmark } from '../brand/Mark';
import { BootScreen } from '../brand/BootScreen';
import { useSession } from '../session';
import { PlatformDataProvider } from './data';
import { PlatformLayout } from './PlatformLayout';
import { DashboardPage } from './DashboardPage';
import { ExplorePage } from './ExplorePage';
import { MessagesPage } from './MessagesPage';
import { FriendsPage } from './FriendsPage';
import { MyLoftPage } from './MyLoftPage';
import { ProfilePage } from './ProfilePage';
import { SettingsPage } from './SettingsPage';
import type { GameEntry, PlatformPage, PlatformRoute } from './types';
import { btnGhost, btnPrimary, btnSecondary } from './ui';

// The game bundle (and Three.js) is only fetched when a destination is opened.
const GameApp = lazy(() => import('../App'));

function parseHash(hash: string): PlatformRoute {
  const path = hash.replace(/^#\/?/, '').replace(/\/$/, '');
  if (!path || path === 'home') return { name: 'page', page: 'home' };
  if (path.startsWith('play/')) {
    const rest = path.slice('play/'.length);
    if (rest === 'city') return { name: 'play', entry: { kind: 'city' } };
    if (rest === 'suite') return { name: 'play', entry: { kind: 'suite' } };
    if (rest === 'suite/edit') return { name: 'play', entry: { kind: 'suite', edit: true } };
    if (rest.startsWith('world/')) {
      const worldId = decodeURIComponent(rest.slice('world/'.length));
      if (worldId) return { name: 'play', entry: { kind: 'world', worldId } };
    }
    return { name: 'page', page: 'home' };
  }
  const pages: PlatformPage[] = ['home', 'explore', 'messages', 'friends', 'loft', 'profile', 'settings'];
  if (pages.includes(path as PlatformPage)) return { name: 'page', page: path as PlatformPage };
  return { name: 'page', page: 'home' };
}

function navigate(path: string) {
  const next = `#/${path}`;
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function PlatformApp() {
  const session = useSession();
  const [route, setRoute] = useState<PlatformRoute>(() => parseHash(window.location.hash));
  const [authOpen, setAuthOpen] = useState(false);
  const [guestFormOpen, setGuestFormOpen] = useState(false);
  const [guestDisplayName, setGuestDisplayName] = useState('');
  const [guestError, setGuestError] = useState<string | null>(null);
  const [guestBusy, setGuestBusy] = useState(false);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Headless / CI city capture: skip the sign-in wall and enter TheCity as guest.
  const devCapture = useRef(false);
  useEffect(() => {
    if (devCapture.current) return;
    const params = new URLSearchParams(window.location.search);
    const dev = params.get('dev');
    if (dev !== 'capture-city' && dev !== 'capture-interior') return;
    if (session.status !== 'offline') return;
    devCapture.current = true;
    navigate('play/city');
    void session
      .startGuest('City Capture')
      .catch(() => {
        // A refused guest call must not retry on the next render or it fills
        // the auth rate limit and the capture page never leaves the sign-in wall.
        window.setTimeout(() => {
          devCapture.current = false;
        }, 8000);
      });
  }, [session.status, session]);

  const go = useCallback((page: PlatformPage) => navigate(page), []);

  useEffect(() => {
    if (session.status === 'guest' && (route.name !== 'play' || route.entry.kind !== 'city')) navigate('play/city');
    if (session.status !== 'guest' && route.name === 'play' && session.status !== 'online') navigate('');
  }, [session.status, route]);

  const visitAsGuest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (guestBusy) return;
    setGuestBusy(true); setGuestError(null);
    try {
      await session.startGuest(guestDisplayName);
      navigate('play/city');
    } catch (error) {
      setGuestError((error as Error)?.message ?? 'Could not start a guest session.');
    } finally { setGuestBusy(false); }
  };

  if (session.status === 'guest' && route.name !== 'play') {
    return <BootScreen progress={48} label="Connecting your guest visit" detail="TheCity" />;
  }

  if (session.status !== 'online' && session.status !== 'guest') {
    return (
      <main className="ll-door">
        <header className="flex items-center gap-3">
          <LoftMark size={40} />
          <LoftWordmark />
        </header>
        <section className="ll-door__main">
          <p className="ll-kicker">A living social world</p>
          <h1>The city is lit.</h1>
          <p className="ll-door__copy">
            Walk the streets, visit the hotel, and build a loft of your own. No roleplay required.
          </p>
          <div className="ll-door__actions">
            <button type="button" onClick={() => setAuthOpen(true)} className="ll-btn ll-btn--lamp">
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setGuestFormOpen(true);
                setGuestError(null);
              }}
              className="ll-btn ll-btn--ghost"
            >
              Visit as guest
            </button>
          </div>
          {guestFormOpen && (
            <form onSubmit={visitAsGuest} className="ll-paper ll-door__guest">
              <label className="ll-label" htmlFor="guest-display-name">
                Display name
              </label>
              <input
                id="guest-display-name"
                autoFocus
                minLength={2}
                maxLength={32}
                required
                value={guestDisplayName}
                onChange={(event) => setGuestDisplayName(event.target.value)}
                placeholder="What should other visitors see?"
                className="ll-field"
              />
              <p className="mt-2 text-xs leading-5 text-[var(--ll-ink)]/60">
                Your name appears with a Guest label. Guest access is temporary and does not create an account.
              </p>
              {guestError && (
                <p role="alert" className="mt-2 text-xs text-red-700">
                  {guestError}
                </p>
              )}
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setGuestFormOpen(false)} className="ll-btn ll-btn--quiet flex-1 border-black/15 text-[var(--ll-ink)]">
                  Cancel
                </button>
                <button type="submit" disabled={guestBusy} className="ll-btn ll-btn--ink flex-1">
                  {guestBusy ? 'Joining…' : 'Enter the city'}
                </button>
              </div>
            </form>
          )}
        </section>
        <footer>LoftLife · TheCity</footer>
        {authOpen && <AuthGate onClose={() => setAuthOpen(false)} showOfflineOption={false} />}
      </main>
    );
  }

  if (route.name === 'play') {
    return <GameHost entry={route.entry} />;
  }

  return (
    <PlatformDataProvider>
      <PlatformLayout page={route.page} onNavigate={go} onEnter={(entry) => navigate(entryPath(entry))}>
        {route.page === 'home' && (
          <DashboardPage onNavigate={go} onEnter={(entry) => navigate(entryPath(entry))} />
        )}
        {route.page === 'explore' && (
          <ExplorePage onNavigate={go} onEnter={(entry) => navigate(entryPath(entry))} />
        )}
        {route.page === 'messages' && <MessagesPage />}
        {route.page === 'friends' && (
          <FriendsPage
            onEnter={(entry) => navigate(entryPath(entry))}
            onMessage={(handle) => {
              try {
                sessionStorage.setItem('loftlife_active_dm', handle);
              } catch {
                // Optional convenience.
              }
              navigate('messages');
            }}
          />
        )}
        {route.page === 'loft' && (
          <MyLoftPage onNavigate={go} onEnter={(entry) => navigate(entryPath(entry))} />
        )}
        {route.page === 'profile' && <ProfilePage onNavigate={go} />}
        {route.page === 'settings' && <SettingsPage onNavigate={go} />}
      </PlatformLayout>
    </PlatformDataProvider>
  );
}

function entryPath(entry: GameEntry): string {
  if (entry.kind === 'city') return 'play/city';
  if (entry.kind === 'world') return `play/world/${encodeURIComponent(entry.worldId)}`;
  return entry.edit ? 'play/suite/edit' : 'play/suite';
}

function GameHost({ entry }: { entry: GameEntry }) {
  const session = useSession();
  const [state, setState] = useState<'checking' | 'ready' | 'error'>('checking');
  const [error, setError] = useState<string | null>(null);

  const verify = useCallback(async () => {
    setState('checking');
    setError(null);
    try {
      if (session.status === 'guest') {
        if (entry.kind !== 'city') throw new Error('Guest visits are limited to the shared city.');
        setState('ready');
        return;
      }
      if (entry.kind === 'suite' && session.status !== 'online') {
        setState('ready');
        return;
      }
      if (session.status !== 'online') {
        throw new Error('Sign in to enter an online destination.');
      }
      // Verify the session and account status with the existing auth endpoint.
      await api.me();
      if (entry.kind === 'world') {
        // Backend world permissions decide whether entry is allowed.
        const world = await api.world(entry.worldId);
        if (!world.canEnter) {
          throw new Error('You do not have access to that world.');
        }
      }
      setState('ready');
    } catch (caught) {
      setError((caught as Error)?.message ?? 'The destination could not be prepared.');
      setState('error');
    }
  }, [entry, session.status]);

  useEffect(() => {
    void verify();
  }, [verify]);

  const leave = useCallback(() => {
    if (session.status === 'guest') void session.endGuest();
    else if (session.status === 'online') session.exitCity();
    navigate('');
  }, [session]);

  if (state === 'checking') {
    return (
      <div className="relative h-screen w-screen">
        <BootScreen
          progress={42}
          label="Preparing your visit"
          detail={
            entry.kind === 'city'
              ? 'Checking your account, then opening TheCity.'
              : entry.kind === 'world'
                ? 'Checking world access before connecting.'
                : 'Opening your suite.'
          }
        />
        <button type="button" onClick={leave} className={`${btnGhost} absolute bottom-6 left-1/2 z-10 -translate-x-1/2`}>
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[var(--ll-night)] p-4">
        <div className="w-full max-w-md rounded-2xl border border-red-400/25 bg-[var(--ll-panel)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-200">
            <AlertTriangle className="h-4 w-4" />
            Could not enter
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">{error}</p>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
            No new account or session was created. If you were disconnected, your character, room and
            messages are still attached to the same account.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => void verify()} className={btnPrimary}>
              <RefreshCw className="h-4 w-4" />
              Try again
            </button>
            <button type="button" onClick={leave} className={btnSecondary}>
              <DoorOpen className="h-4 w-4" />
              Back to dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <BootScreen
          progress={78}
          label="Loading the world"
          detail={entry.kind === 'city' ? 'TheCity' : entry.kind === 'world' ? 'A player world' : 'Your suite'}
        />
      }
    >
      <GameApp entry={entry} onExitPlatform={leave} />
    </Suspense>
  );
}
