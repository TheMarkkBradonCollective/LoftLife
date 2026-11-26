import React, { useState } from 'react';
import {
  Building2,
  DoorOpen,
  Loader2,
  LogIn,
  Sparkles,
  TramFront,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react';
import { useSession } from '../session';
import { usePresentation } from '../ui/presentation';
import { HudButton, HudPanel, PlayerAvatar, StatChip, cx } from '../ui/primitives';

type Tab = 'login' | 'register';

const FIELD =
  'll-input w-full px-3.5 py-2.5 rounded-xl text-sm text-slate-100 placeholder:text-slate-500';

/** Sign-in wall. Renders before the game so every online session has an identity. */
export const AuthGate: React.FC = () => {
  const { login, register, authError, authBusy, continueOffline, status } = useSession();
  const presentation = usePresentation();
  const [tab, setTab] = useState<Tab>('login');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');

  const desktop = presentation.isDesktop;
  const compact = presentation.short;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (authBusy) return;
    if (tab === 'login') await login(handle.trim(), password);
    else
      await register({
        handle: handle.trim().toLowerCase(),
        email: email.trim(),
        password,
        displayName: displayName.trim() || handle.trim(),
      });
  };

  const form = (
    <HudPanel
      tone="solid"
      className={cx(
        'll-auth-card w-full',
        desktop ? 'max-w-[430px] px-6 py-6' : 'px-4 py-5',
        compact && 'px-3.5 py-4'
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-[11px] border border-[#39ff14]/40 bg-[#0f1a12] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]">
            <DoorOpen className="h-4.5 w-4.5 text-[#39ff14]" />
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[#39ff14] shadow-[0_0_8px_#39ff14]" />
          </span>
          <div>
            <h1 className="font-display text-xl font-bold leading-none tracking-[-0.02em] text-[#ecffee]">
              Loft<span className="text-[#39ff14]">Life</span>
            </h1>
            <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-[#7e9686]">Resident access</p>
          </div>
        </div>
        {!desktop && (
          <div className="flex items-center gap-1.5">
            <StatChip symbol="元" value="50" />
            <StatChip symbol="宝" value="5" tone="brass" />
          </div>
        )}
      </div>

      <div className="mb-4 flex gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
        {(
          [
            { id: 'login' as Tab, label: 'Sign in', icon: <LogIn className="h-3.5 w-3.5" /> },
            { id: 'register' as Tab, label: 'Create account', icon: <UserPlus className="h-3.5 w-3.5" /> },
          ] as const
        ).map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setTab(entry.id)}
            aria-pressed={tab === entry.id}
            className="ll-segmented__item flex-1 justify-center !py-2"
            data-active={tab === entry.id ? 'true' : 'false'}
          >
            {entry.icon}
            {entry.label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-2.5">
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8fa596]">
            {tab === 'login' ? 'Handle or email' : 'Handle'}
          </span>
          <input
            className={FIELD}
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
            placeholder={tab === 'login' ? 'yourhandle' : 'e.g. citybuilder'}
            autoComplete="username"
            required
            minLength={3}
            maxLength={20}
          />
        </label>

        {tab === 'register' && (
          <>
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8fa596]">
                Email
              </span>
              <input
                className={FIELD}
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8fa596]">
                Display name
              </span>
              <input
                className={FIELD}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Shown to other players"
                maxLength={32}
              />
            </label>
          </>
        )}

        <label className="block">
          <span className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8fa596]">
            <span>Password</span>
            {tab === 'register' && <span className="normal-case tracking-normal">10+ characters</span>}
          </span>
          <input
            className={FIELD}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={tab === 'login' ? 1 : 10}
          />
        </label>

        {authError && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/12 px-3 py-2 text-xs text-red-200">
            {authError}
          </div>
        )}

        <HudButton
          type="submit"
          variant="primary"
          size="lg"
          block
          disabled={authBusy}
          icon={authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : tab === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
          className="mt-1"
        >
          {authBusy ? 'Connecting…' : tab === 'login' ? 'Enter LoftLife' : 'Create my character'}
        </HudButton>
      </form>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-3.5">
        <p className="text-[10.5px] leading-snug text-[#7e9686]">
          Offline mode keeps the room builder local to this device.
        </p>
        <HudButton
          size="xs"
          variant="ghost"
          icon={<WifiOff className="h-3.5 w-3.5" />}
          onClick={continueOffline}
          className="shrink-0"
        >
          Play offline
        </HudButton>
      </div>

      {status === 'offline' && (
        <p className="mt-3 text-[11px] text-amber-300">Running without a server connection.</p>
      )}
    </HudPanel>
  );

  /* Desktop: a full game launcher — brand stage beside the access card.
     Touch: one focused card, sized for the display it is on. */
  if (desktop) {
    return (
      <div className="ll-auth-stage flex items-center justify-center overflow-hidden px-8 py-10">
        <div className="relative z-10 grid w-full max-w-[1180px] grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_430px]">
          <div className="hidden lg:block">
            <div className="mb-5 flex items-center gap-3">
              <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#39ff14]/40 bg-[#0f1a12] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_18px_36px_-20px_rgba(57,255,20,0.6)]">
                <DoorOpen className="h-7 w-7 text-[#39ff14]" />
                <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#39ff14] shadow-[0_0_10px_#39ff14]" />
              </span>
              <div>
                <div className="font-display text-[42px] font-bold leading-none tracking-[-0.03em] text-[#f0fff2]">
                  Loft<span className="text-[#39ff14]">Life</span>
                </div>
                <div className="mt-2 text-[11px] uppercase tracking-[0.32em] text-[#7e9686]">
                  Live the city · Build the loft
                </div>
              </div>
            </div>

            <p className="max-w-[480px] text-sm leading-relaxed text-[#a9bdaf]">
              A 3D social life sim. Move into Suite 402, furnish it piece by piece, ride the
              LoftLine, and run into other residents in the lobby, the hallway and the city
              streets.
            </p>

            <div className="mt-6 grid max-w-[520px] grid-cols-2 gap-2.5">
              {[
                { icon: <Building2 className="h-4 w-4" />, title: 'Main Hotel', copy: 'Four floors, brass elevator, resident suites' },
                { icon: <Sparkles className="h-4 w-4" />, title: 'Room studio', copy: '23 pieces, 5 floors, 6 wall finishes' },
                { icon: <TramFront className="h-4 w-4" />, title: 'LoftLine transit', copy: 'Board at marked stops, ride across the city' },
                { icon: <Users className="h-4 w-4" />, title: 'Live residents', copy: 'Proximity chat, parties and voice' },
              ].map((entry) => (
                <div
                  key={entry.title}
                  className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2.5"
                >
                  <div className="mb-1 flex items-center gap-1.5 text-[#9dff8d]">{entry.icon}</div>
                  <div className="text-[12px] font-semibold text-[#e6f1e8]">{entry.title}</div>
                  <div className="mt-0.5 text-[10.5px] leading-snug text-[#7e9686]">{entry.copy}</div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center gap-3">
              <div className="flex -space-x-2">
                {['Ava Reyes', 'Kai Ito', 'Nia Cole', 'Dev Park'].map((name) => (
                  <PlayerAvatar key={name} name={name} size={30} />
                ))}
              </div>
              <span className="text-[11px] text-[#8fa596]">
                <span className="ll-status-dot mr-1.5 inline-block" />
                Residents online in the Main City
              </span>
            </div>
          </div>

          {form}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cx(
        'll-auth-stage flex w-full justify-center overflow-y-auto px-3',
        compact ? 'items-start py-3' : 'items-center py-6'
      )}
      style={{ paddingTop: `calc(${compact ? 12 : 20}px + var(--ll-safe-top))` }}
    >
      <div className="relative z-10 flex w-full max-w-[460px] flex-col gap-3">
        {form}
        <p className="pb-3 text-center text-[10px] text-[#5f7667]">
          LoftLife · your suite, your city, your people
        </p>
      </div>
    </div>
  );
};
