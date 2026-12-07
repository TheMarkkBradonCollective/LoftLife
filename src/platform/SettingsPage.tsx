import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Download,
  Eye,
  Gamepad2,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { ApiError, api, type MicrophoneMode } from '../net/api';
import { useSession } from '../session';
import { useKeybindings } from '../game/keybindings';
import {
  BINDING_ACTIONS,
  eventToBinding,
  keyLabel,
  type BindingAction,
} from '../../shared/keybindings.mjs';
import { MIC_MODE_INFO, VOICE_RANGE_INFO } from '../../shared/voice-controls.mjs';
import {
  describeGraphicsProfile,
  resolveGraphicsProfile,
} from '../../shared/graphics-settings.mjs';
import { useDeviceEnvironment } from '../game/platform';
import { applyUpdate, promptInstall, usePwaState } from '../pwa';
import type { PlatformPage } from './types';
import {
  useSettings,
  type GraphicsSettings,
  type PlatformSettings,
  type SettingsSection as SectionId,
} from './settings';
import {
  Badge,
  ChoiceRow,
  Field,
  SectionHeader,
  Toggle,
  btnGhost,
  btnPrimary,
  btnSecondary,
  inputClass,
  panelClass,
} from './ui';

const errorOf = (error: unknown) =>
  error instanceof ApiError ? error.message : (error as Error)?.message ?? 'Something went wrong';

const QUALITY_OPTIONS: { id: GraphicsSettings['quality']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];
const RESOLUTION_CHOICES: { id: GraphicsSettings['resolution']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: '75', label: '75%' },
  { id: '100', label: '100%' },
  { id: '125', label: '125%' },
];
const SHADOW_CHOICES: { id: GraphicsSettings['shadows']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'off', label: 'Off' },
  { id: 'on', label: 'On' },
];
const LIGHTING_CHOICES: { id: GraphicsSettings['lighting']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'basic', label: 'Basic' },
  { id: 'standard', label: 'Standard' },
  { id: 'enhanced', label: 'Enhanced' },
];
const TEXTURE_CHOICES: { id: GraphicsSettings['textures']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];
const DISTANCE_CHOICES: { id: GraphicsSettings['renderDistance']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'near', label: 'Near' },
  { id: 'standard', label: 'Standard' },
  { id: 'far', label: 'Far' },
];
const EFFECT_CHOICES: { id: GraphicsSettings['effects']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'off', label: 'Off' },
  { id: 'on', label: 'On' },
];
const FRAME_RATE_CHOICES: { id: GraphicsSettings['frameRate']; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: '30', label: '30' },
  { id: '60', label: '60' },
  { id: '120', label: '120' },
];

const tabs: { id: SectionId | 'account' | 'controls' | 'mobile' | 'app'; label: string; icon: React.ReactNode }[] = [
  { id: 'account', label: 'Account', icon: <UserRound className="h-4 w-4" /> },
  { id: 'privacy', label: 'Privacy', icon: <ShieldCheck className="h-4 w-4" /> },
  { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
  { id: 'audio', label: 'Audio & voice', icon: <Volume2 className="h-4 w-4" /> },
  { id: 'controls', label: 'Controls', icon: <Gamepad2 className="h-4 w-4" /> },
  { id: 'graphics', label: 'Graphics', icon: <SlidersHorizontal className="h-4 w-4" /> },
  { id: 'mobile', label: 'Mobile', icon: <MonitorSmartphone className="h-4 w-4" /> },
  { id: 'accessibility', label: 'Accessibility', icon: <Eye className="h-4 w-4" /> },
  { id: 'app', label: 'App', icon: <Download className="h-4 w-4" /> },
];

type TabId = (typeof tabs)[number]['id'];

export function SettingsPage({ onNavigate }: { onNavigate: (page: PlatformPage) => void }) {
  const session = useSession();
  const { settings, sync, update } = useSettings();
  const controls = useKeybindings({
    online: session.status === 'online',
    userId: session.user?.id ?? null,
  });
  const [tab, setTab] = useState<TabId>('account');
  const [capturing, setCapturing] = useState<BindingAction | null>(null);
  const [conflict, setConflict] = useState<{
    action: BindingAction;
    code: string;
    conflicts: BindingAction[];
  } | null>(null);
  const [bindingError, setBindingError] = useState<string | null>(null);
  const [suiteBusy, setSuiteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const voice = session.voice;
  const device = useDeviceEnvironment();
  const pwa = usePwaState();
  const effectiveGraphics = useMemo(
    () =>
      resolveGraphicsProfile({
        graphics: settings.graphics,
        deviceClass: device.deviceClass,
        devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
        deviceMemory:
          typeof navigator !== 'undefined'
            ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
            : undefined,
        hardwareConcurrency:
          typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
        saveData:
          typeof navigator !== 'undefined' &&
          (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
            ?.saveData === true,
      }),
    [settings.graphics, device.deviceClass]
  );

  function patchSection<S extends keyof PlatformSettings>(
    section: S,
    values: Partial<PlatformSettings[S]>
  ) {
    update(
      (current) =>
        ({
          ...current,
          [section]: { ...(current[section] as object), ...values },
        } as PlatformSettings)
    );
  }

  const bindingRow = (action: BindingAction) => (
    <li key={action.id} className="flex items-center gap-2 rounded-lg px-1 py-1 text-[11px]">
      <span className="min-w-0 flex-1" title={action.detail}>
        <span className="block truncate text-slate-300">{action.label}</span>
        <span className="block truncate text-[9px] text-slate-600">{action.detail}</span>
      </span>
      <kbd className="rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-200">
        {keyLabel(controls.bindings[action.id]) || 'Unbound'}
      </kbd>
      <button
        type="button"
        onClick={() => controls.resetOne(action.id)}
        title={`Restore ${action.label} to its default`}
        className="rounded-md px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-white/10 hover:text-white"
      >
        <RotateCcw className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={() => {
          setConflict(null);
          setBindingError(null);
          setCapturing(action);
        }}
        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
          capturing?.id === action.id
            ? 'bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)]'
            : 'bg-white/8 text-slate-300 hover:bg-white/15'
        }`}
      >
        Change
      </button>
    </li>
  );

  // Capture a key for the selected action through the same resolver the game uses.
  useEffect(() => {
    if (!capturing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        setCapturing(null);
        setConflict(null);
        return;
      }
      const code = eventToBinding(event);
      const result = controls.setBinding(capturing, code);
      setCapturing(null);
      if (result.error) {
        setConflict(null);
        setBindingError('That key is reserved by the browser or operating system.');
        return;
      }
      setBindingError(null);
      if (result.conflicts.length > 0) {
        setConflict({ action: capturing, code, conflicts: result.conflicts });
      } else {
        setConflict(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [capturing, controls.setBinding]);

  const toggleSuiteVisibility = async (next: boolean) => {
    setSuiteBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.setSuiteVisibility(next);
      await session.refresh();
      setNotice(next ? 'Suite is visible to visitors.' : 'Suite is private.');
    } catch (caught) {
      setError(errorOf(caught));
    } finally {
      setSuiteBusy(false);
    }
  };

  const syncLabel =
    sync === 'saving'
      ? 'Saving to account…'
      : sync === 'synced'
      ? 'Saved to account'
      : sync === 'error'
      ? 'Save failed — kept on this device'
      : session.status === 'online'
      ? 'Loading account settings…'
      : 'Saved on this device';

  return (
    <div className="space-y-4">
      <div className={`${panelClass} flex flex-wrap items-center gap-3 px-4 py-3`}>
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Save className="h-4 w-4 text-[var(--ll-lamp)]" />
          {syncLabel}
        </div>
        <Badge tone={sync === 'error' ? 'red' : sync === 'synced' ? 'green' : 'slate'}>
          {session.status === 'online' ? 'Account' : 'Local'}
        </Badge>
        <span className="ml-auto text-[10px] text-slate-600">
          Settings load from your account on every device, with a local copy when offline.
        </span>
      </div>

      {(error || notice) && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            error
              ? 'border-red-400/25 bg-red-500/8 text-red-200'
              : 'border-[var(--ll-lamp)]/25 bg-[var(--ll-lamp)]/8 text-[var(--ll-lamp-soft)]'
          }`}
        >
          {error ?? notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[230px_1fr]">
        <nav className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-white/8 bg-[var(--ll-panel)] p-2 lg:flex-col lg:overflow-visible">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setTab(entry.id)}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                tab === entry.id
                  ? 'bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)]'
                  : 'text-slate-300 hover:bg-white/8'
              }`}
            >
              {entry.icon}
              {entry.label}
            </button>
          ))}
        </nav>

        <div className={`${panelClass} min-w-0 p-4 sm:p-5`}>
          {tab === 'account' && (
            <section>
              <SectionHeader eyebrow="Account" title="Identity & security" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Handle">
                  <input value={session.user?.handle ?? 'offline'} readOnly className={`${inputClass} opacity-70`} />
                </Field>
                <Field label="Display name">
                  <input
                    value={session.profile?.displayName ?? session.user?.handle ?? ''}
                    readOnly
                    className={`${inputClass} opacity-70`}
                  />
                </Field>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Handles are created with the account. Change your display name and bio on the Profile
                page.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => onNavigate('profile')} className={btnSecondary}>
                  Open profile
                </button>
                <button type="button" onClick={() => void session.logout()} className={btnGhost}>
                  <LogOut className="h-3.5 w-3.5" />
                  Log out
                </button>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/8 bg-black/20 p-3">
                  <div className="text-xs font-semibold text-slate-200">Email & password</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    Email is held by the authentication service and is never returned to the platform
                    UI. Password changes are not exposed through an API yet, so no fake form is shown.
                  </p>
                </div>
                <div className="rounded-xl border border-white/8 bg-black/20 p-3">
                  <div className="text-xs font-semibold text-slate-200">Session</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    This device is signed in with a bearer session minted by the Cloudflare edge.
                    Logging out revokes it. Per-device session management is not implemented yet.
                  </p>
                </div>
              </div>
            </section>
          )}

          {tab === 'privacy' && (
            <section>
              <SectionHeader
                eyebrow="Privacy"
                title="Who can find and reach you"
                action={<Badge tone="green">Enforced server-side</Badge>}
              />
              <ChoiceRow
                label="Profile visibility"
                description="Friends means only accepted friends can read your public profile."
                value={settings.privacy.profileVisibility}
                options={[
                  { id: 'public', label: 'Everyone' },
                  { id: 'friends', label: 'Friends' },
                  { id: 'private', label: 'Only me' },
                ]}
                onChange={(value) => patchSection('privacy', { profileVisibility: value })}
              />
              <ChoiceRow
                label="Friend requests"
                description="When off, new requests are refused by the API."
                value={settings.privacy.friendRequests}
                options={[
                  { id: 'everyone', label: 'Everyone' },
                  { id: 'nobody', label: 'Nobody' },
                ]}
                onChange={(value) => patchSection('privacy', { friendRequests: value })}
              />
              <ChoiceRow
                label="Direct messages"
                description="Decides who can send you a DM from the platform or inside a world."
                value={settings.privacy.messages}
                options={[
                  { id: 'everyone', label: 'Everyone' },
                  { id: 'friends', label: 'Friends only' },
                ]}
                onChange={(value) => patchSection('privacy', { messages: value })}
              />
              <ChoiceRow
                label="World invitations"
                description="When off, owners cannot add you to invite-only worlds."
                value={settings.privacy.invitations}
                options={[
                  { id: 'everyone', label: 'Everyone' },
                  { id: 'nobody', label: 'Nobody' },
                ]}
                onChange={(value) => patchSection('privacy', { invitations: value })}
              />
              <div className="rounded-xl border border-white/8 bg-black/20 px-3">
                <Toggle
                  checked={Boolean(session.suite?.isPublic)}
                  onChange={(next) => void toggleSuiteVisibility(next)}
                  label="Allow suite visits"
                  description={
                    suiteBusy
                      ? 'Saving…'
                      : 'Uses the existing suite visibility rule that friends and invited players pass.'
                  }
                />
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Online status is not exposed per player by the platform API. In a world, presence is
                visible to players in the same instance; the server does not publish a global online
                list, so there is no visibility toggle to misrepresent.
              </p>
            </section>
          )}

          {tab === 'notifications' && (
            <section>
              <SectionHeader eyebrow="Notifications" title="What the platform highlights" />
              <div className="rounded-xl border border-white/8 bg-black/20 px-3">
                <Toggle
                  checked={settings.notifications.messages}
                  onChange={(value) => patchSection('notifications', { messages: value })}
                  label="Unread messages"
                  description="Controls the unread badge on navigation and the inbox summary."
                />
                <Toggle
                  checked={settings.notifications.friendRequests}
                  onChange={(value) => patchSection('notifications', { friendRequests: value })}
                  label="Friend requests"
                  description="Controls the requests badge in navigation and Home."
                />
                <Toggle
                  checked={settings.notifications.invitations}
                  onChange={(value) => patchSection('notifications', { invitations: value })}
                  label="Party & world invitations"
                  description="Controls invitation reminders. Delivery still follows world permissions."
                />
                <Toggle
                  checked={settings.notifications.worldActivity}
                  onChange={(value) => patchSection('notifications', { worldActivity: value })}
                  label="World activity"
                  description="Saved preference for world activity highlights; no activity feed exists yet."
                />
                <Toggle
                  checked={settings.notifications.events}
                  onChange={(value) => patchSection('notifications', { events: value })}
                  label="Events"
                  description="Shows configured events. The events calendar is currently empty."
                />
                <Toggle
                  checked={settings.notifications.announcements}
                  onChange={(value) => patchSection('notifications', { announcements: value })}
                  label="Platform announcements"
                  description="Shows release notes on Home."
                />
              </div>
            </section>
          )}

          {tab === 'audio' && (
            <section>
              <SectionHeader
                eyebrow="Audio & voice"
                title="Sound and proximity chat"
                action={
                  <Badge tone={voice.status === 'ready' ? 'green' : 'slate'}>
                    {voice.status === 'ready' ? 'Microphone ready' : 'Microphone off'}
                  </Badge>
                }
              />
              <div className="rounded-xl border border-white/8 bg-black/20 px-3">
                <Toggle
                  checked={settings.audio.muted}
                  onChange={(value) => patchSection('audio', { muted: value })}
                  label="Mute interface sounds"
                  description="Applies to the platform and the in-world UI sound effects."
                />
              </div>
              <ChoiceRow
                label="Voice range"
                description="The same range is used by the desktop key, the mobile bubble and the in-world voice panel."
                value={voice.range}
                options={([
                  'off',
                  'whisper',
                  'talk',
                  'shout',
                ] as const).map((id) => ({
                  id,
                  label: `${VOICE_RANGE_INFO[id].label}${
                    VOICE_RANGE_INFO[id].meters ? ` ${VOICE_RANGE_INFO[id].meters}m` : ''
                  }`,
                }))}
                onChange={(value) => session.setVoiceRange(value)}
              />
              <ChoiceRow
                label="Microphone mode"
                description={MIC_MODE_INFO[voice.micMode].summary}
                value={voice.micMode}
                options={(Object.keys(MIC_MODE_INFO) as MicrophoneMode[]).map((id) => ({
                  id,
                  label: MIC_MODE_INFO[id].label,
                }))}
                onChange={(value) => session.setMicMode(value as MicrophoneMode)}
              />
              <div className="mt-3 rounded-xl border border-white/8 bg-black/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">Voice activation sensitivity</span>
                  <span className="font-mono-tabular text-[10px] text-slate-400">
                    {Math.round(voice.sensitivity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(voice.sensitivity * 100)}
                  onChange={(event) => session.setVoiceSensitivity(Number(event.target.value) / 100)}
                  aria-label="Voice activation sensitivity"
                  className="mt-2 w-full accent-[var(--ll-lamp)]"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Used by Voice Activation. Lower values open the microphone more easily.
                </p>
              </div>
              <div className="mt-3 rounded-xl border border-white/8 bg-black/20 p-3">
                <div className="text-xs font-semibold text-slate-200">Input device</div>
                {voice.devices.length > 0 ? (
                  <select
                    value={voice.deviceId}
                    onChange={(event) => void session.setVoiceInputDevice(event.target.value)}
                    aria-label="Microphone input device"
                    className={`${inputClass} mt-2`}
                  >
                    <option value="">Browser default microphone</option>
                    {voice.devices.map((device, index) => (
                      <option key={device.deviceId || index} value={device.deviceId}>
                        {device.label || `Microphone ${index + 1}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    Enable voice in a world to let the browser list microphones. The browser default is
                    used until then.
                  </p>
                )}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Voice preferences sync to your account through the existing profile API, and stay on
                this device while you play offline.
              </p>
            </section>
          )}

          {tab === 'controls' && (
            <section>
              <SectionHeader
                eyebrow="Controls"
                title="Keybindings"
                action={
                  <Badge tone={capturing ? 'amber' : controls.syncing ? 'slate' : 'green'}>
                    {capturing
                      ? 'Press a key…'
                      : controls.syncing
                      ? 'Saving to account…'
                      : session.status === 'online'
                      ? 'Synced with the game'
                      : 'Saved on this device'}
                  </Badge>
                }
              />
              <p className="mb-3 text-[11px] leading-relaxed text-slate-500">
                Isometric and Third-Person keep separate movement contexts; global controls apply in both.
                These are the same bindings used by the in-game M menu, so changes made here are live
                when you enter a world.
              </p>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    controls.resetAll();
                    setCapturing(null);
                    setConflict(null);
                    setBindingError(null);
                  }}
                  className={btnGhost}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore all defaults
                </button>
                {controls.syncError && (
                  <span className="text-[10px] text-amber-300">{controls.syncError}</span>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {(['isometric', 'play'] as const).map((scope) => (
                  <div key={scope} className="rounded-xl border border-white/8 bg-black/20 p-3">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--ll-lamp)]">
                      {scope === 'isometric' ? 'Isometric preset' : 'Third-Person preset'}
                    </div>
                    <ul className="space-y-1">
                      {BINDING_ACTIONS.filter((action) => action.scope === scope).map(bindingRow)}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-white/8 bg-black/20 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--ll-lamp)]">
                  Global controls
                </div>
                <ul className="grid gap-1 sm:grid-cols-2">
                  {BINDING_ACTIONS.filter((action) => action.scope === 'global').map(bindingRow)}
                </ul>
              </div>

              {conflict && (
                <div className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/8 px-3 py-2 text-[11px] text-amber-100">
                  <div>
                    {keyLabel(conflict.code)} is already used by{' '}
                    <strong>{conflict.conflicts.map((entry) => entry.label).join(', ')}</strong>.
                  </div>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        controls.setBinding(conflict.action, conflict.code, true);
                        setConflict(null);
                      }}
                      className="rounded-md bg-amber-400 px-2 py-1 text-[10px] font-bold text-[#1a1005]"
                    >
                      Use it anyway
                    </button>
                    <button
                      type="button"
                      onClick={() => setConflict(null)}
                      className="rounded-md border border-white/15 px-2 py-1 text-[10px] font-semibold text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
              {bindingError && (
                <div className="mt-3 rounded-lg border border-red-400/25 bg-red-500/8 px-3 py-2 text-[11px] text-red-200">
                  {bindingError}
                </div>
              )}
            </section>
          )}

          {tab === 'graphics' && (
            <section>
              <SectionHeader eyebrow="Graphics" title="Quality & performance" />
              <ChoiceRow
                label="Overall quality"
                description="Auto picks a preset from this device's GPU and memory. Changing any setting below applies the next time you enter a world."
                value={settings.graphics.quality}
                options={QUALITY_OPTIONS}
                onChange={(value) => patchSection('graphics', { quality: value })}
              />
              <div className="mt-3 rounded-xl border border-[var(--ll-lamp)]/20 bg-[var(--ll-lamp)]/6 px-3 py-2 text-[11px] text-slate-300">
                <span className="font-semibold text-[var(--ll-lamp-soft)]">Effective now: </span>
                {describeGraphicsProfile(effectiveGraphics)}
              </div>
              <div className="mt-3 space-y-1">
                <ChoiceRow
                  label="Render resolution"
                  description="Lower percentages render fewer pixels and upscale. 125% supersamples on strong GPUs."
                  value={settings.graphics.resolution}
                  options={RESOLUTION_CHOICES}
                  onChange={(value) => patchSection('graphics', { resolution: value })}
                />
                <ChoiceRow
                  label="Shadows"
                  description="Sun and interior shadow maps. Off is the biggest single GPU saving."
                  value={settings.graphics.shadows}
                  options={SHADOW_CHOICES}
                  onChange={(value) => patchSection('graphics', { shadows: value })}
                />
                <ChoiceRow
                  label="Lighting quality"
                  description="Basic keeps flat ambient light; enhanced adds the full interior rig."
                  value={settings.graphics.lighting}
                  options={LIGHTING_CHOICES}
                  onChange={(value) => patchSection('graphics', { lighting: value })}
                />
                <ChoiceRow
                  label="Texture quality"
                  description="Anisotropic filtering and sampler detail for floors, walls and furniture."
                  value={settings.graphics.textures}
                  options={TEXTURE_CHOICES}
                  onChange={(value) => patchSection('graphics', { textures: value })}
                />
                <ChoiceRow
                  label="Render distance"
                  description="How far the city stays visible before fog closes the view."
                  value={settings.graphics.renderDistance}
                  options={DISTANCE_CHOICES}
                  onChange={(value) => patchSection('graphics', { renderDistance: value })}
                />
                <ChoiceRow
                  label="Effects"
                  description="Bloom and ambient occlusion. Off keeps the stylised grade without post-processing."
                  value={settings.graphics.effects}
                  options={EFFECT_CHOICES}
                  onChange={(value) => patchSection('graphics', { effects: value })}
                />
                <ChoiceRow
                  label="Frame rate"
                  description="Caps rendering. Auto follows the display refresh rate; 30 saves battery on phones."
                  value={settings.graphics.frameRate}
                  options={FRAME_RATE_CHOICES}
                  onChange={(value) => patchSection('graphics', { frameRate: value })}
                />
              </div>
              <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-slate-500">
                <p>
                  Phones and tablets cap at Medium even if High is selected. Software WebGL is always
                  Low. Character models, clothing, animation and collision are identical at every
                  setting.
                </p>
                <p>
                  The 3D viewport fills the window, supports portrait and landscape, and uses the
                  fullscreen control in the game bar on desktop.
                </p>
              </div>
            </section>
          )}

          {tab === 'mobile' && (
            <section>
              <SectionHeader
                eyebrow="Mobile"
                title="Touch controls"
                action={<Badge tone="green">Used by the game</Badge>}
              />
              <ChoiceRow
                label="Camera mode"
                description="Auto uses portrait for Isometric and landscape for Third-Person. You can lock either mode here."
                value={settings.camera.mobileMode}
                options={[
                  { id: 'auto', label: 'Auto (phone rotation)' },
                  { id: 'isometric', label: 'Lock Isometric' },
                  { id: 'third-person', label: 'Lock Third-Person' },
                ]}
                onChange={(value) => patchSection('camera', { mobileMode: value })}
              />
              <ChoiceRow
                label="Movement stick"
                description="Choose the side of the screen the virtual stick occupies. Actions move to the opposite side."
                value={controls.touch.handedness}
                options={[
                  { id: 'right', label: 'Right' },
                  { id: 'left', label: 'Left' },
                ]}
                onChange={(value) => controls.setTouch({ handedness: value as 'left' | 'right' })}
              />
              <ChoiceRow
                label="Control size"
                description="Scales the stick, buttons and their reach for smaller or larger hands."
                value={controls.touch.size}
                options={[
                  { id: 'sm', label: 'Compact' },
                  { id: 'md', label: 'Standard' },
                  { id: 'lg', label: 'Large' },
                ]}
                onChange={(value) => controls.setTouch({ size: value as 'sm' | 'md' | 'lg' })}
              />
              <div className="mt-3 rounded-xl border border-white/8 bg-black/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">Control opacity</span>
                  <span className="font-mono-tabular text-[10px] text-slate-400">
                    {controls.touch.opacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={100}
                  value={controls.touch.opacity}
                  onChange={(event) => controls.setTouch({ opacity: Number(event.target.value) })}
                  aria-label="Touch control opacity"
                  className="mt-2 w-full accent-[var(--ll-lamp)]"
                />
              </div>
              <button type="button" onClick={() => controls.resetTouch()} className={`${btnGhost} mt-3`}>
                <RotateCcw className="h-3.5 w-3.5" />
                Restore default layout
              </button>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Touch controls appear automatically on phones, tablets, mobile browsers and the
                Android app. A desktop touchscreen switches to them while touch is the last input.
                These preferences are the same ones used by the in-game controls panel, and sync to
                your account when you are signed in.
              </p>
            </section>
          )}

          {tab === 'accessibility' && (
            <section>
              <SectionHeader eyebrow="Accessibility" title="Readability & motion" />
              <div className="rounded-xl border border-white/8 bg-black/20 px-3">
                <Toggle
                  checked={settings.accessibility.largeText}
                  onChange={(value) => patchSection('accessibility', { largeText: value })}
                  label="Larger text"
                  description="Increases the base text size across the platform."
                />
                <Toggle
                  checked={settings.accessibility.highContrast}
                  onChange={(value) => patchSection('accessibility', { highContrast: value })}
                  label="High contrast"
                  description="Strengthens borders and secondary text contrast."
                />
                <Toggle
                  checked={settings.accessibility.reduceMotion}
                  onChange={(value) => patchSection('accessibility', { reduceMotion: value })}
                  label="Reduce motion"
                  description="Removes non-essential transitions and hover movement."
                />
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Keyboard focus is always visible, every control is reachable with Tab, and the platform
                does not rely on colour alone to communicate state.
              </p>
            </section>
          )}

          {tab === 'app' && (
            <section>
              <SectionHeader eyebrow="Application" title="Install & updates" />
              <div className="rounded-xl border border-white/8 bg-black/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-100">Runtime</div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {device.label} · {device.deviceClass} ·{' '}
                      {device.controls === 'touch' ? 'touch controls' : 'keyboard & mouse'}
                    </p>
                  </div>
                  <Badge tone={pwa.installed ? 'green' : 'slate'}>
                    {pwa.installed ? 'Installed' : 'Browser tab'}
                  </Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {pwa.installed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] text-slate-300">
                      <PackageCheck className="h-3.5 w-3.5" /> Running as an installed app
                    </span>
                  ) : pwa.installable ? (
                    <button
                      type="button"
                      onClick={() => void promptInstall()}
                      className={btnPrimary}
                    >
                      <Download className="h-3.5 w-3.5" /> Install LoftLife
                    </button>
                  ) : (
                    <span className="rounded-lg border border-white/10 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
                      Install from your browser menu (&ldquo;Install app&rdquo;) on HTTPS, or use the
                      Windows or Android build. The game runs at the same URL on every platform.
                    </span>
                  )}
                  {pwa.updateReady && (
                    <button type="button" onClick={() => applyUpdate()} className={btnSecondary}>
                      <RefreshCw className="h-3.5 w-3.5" /> Restart to update
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/6 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-100">
                  <WifiOff className="h-3.5 w-3.5" /> Online-only gameplay
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-100/70">
                  The installed app caches the interface so it can open without a connection, but
                  accounts, worlds, other players, chat, shops and voice all require the LoftLife
                  servers. The app never pretends multiplayer is available offline; it shows the
                  reconnecting state until the connection returns.
                </p>
              </div>

              <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-slate-500">
                <p>
                  <span className="font-semibold text-slate-300">Display mode:</span>{' '}
                  {pwa.installed ? 'standalone' : 'browser tab'} · orientation-free (portrait and
                  landscape) · safe-area aware on notched phones.
                </p>
                <p>
                  <span className="font-semibold text-slate-300">Secure context:</span> installation,
                  the service worker and microphone/voice require HTTPS (localhost is allowed during
                  development).
                </p>
                <p>
                  <span className="font-semibold text-slate-300">Windows:</span> the desktop shell
                  loads this same site and shares accounts, characters, worlds and multiplayer.
                  Fullscreen is available from the game bar (or F11 in the Windows app).
                </p>
              </div>
            </section>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3 text-[10px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="h-3 w-3" />
              Preferences save automatically.
            </span>
            <button type="button" onClick={() => onNavigate('home')} className={btnGhost}>
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
