import React from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Loader2,
  Maximize2,
  Menu as MenuIcon,
  MessageCircle,
  Minimize2,
  Users,
} from 'lucide-react';
import type { VoiceSnapshot } from '../session';
import { LoftMark } from '../brand/Mark';
import { VoiceControl } from './VoiceControl';
import { cx } from './primitives';
import type { ResolvedHudElement } from './hudLayoutTypes';

export interface TopHudProps {
  locationTitle: string;
  locationSub: string;
  presence: number;
  connection: string;
  online: boolean;
  syncState: 'local' | 'saving' | 'synced' | 'error';
  syncError?: string | null;
  conflict: boolean;
  partyInvite: boolean;
  chatOpen: boolean;
  voice: VoiceSnapshot;
  compact: boolean;
  dense: boolean;
  onOpenMenu: () => void;
  onOpenChat: () => void;
  onOpenPeople: () => void;
  onRetrySync: () => void;
  onCycleRange: () => void;
  onRangeChange: (range: VoiceSnapshot['range']) => void;
  onMicPress: () => void;
  onMicRelease: () => void;
  onMicModeChange: (mode: VoiceSnapshot['micMode']) => void;
  /** Mute through the shared voice policy, not a separate HUD state. */
  onToggleVoiceMute: (muted: boolean) => void;
  onOpenVoiceSettings: () => void;
  /** Resolved voice HUD element from the saved layout (size, opacity, on/off). */
  voiceElement: ResolvedHudElement;
  /** Resolved place element; hidden when the player turns the place label off. */
  showPlace: boolean;
  accent: string;
  /** Pixels to keep clear on the right while the HUD customizer is open. */
  previewInset?: number;
  /** Installed desktop builds get a window control in the dock. */
  installedApp?: boolean;
  /** Installed builds use a full-width window bar instead of floating pills. */
  appBar?: boolean;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

const CONNECTION_LABEL: Record<string, string> = {
  connected: 'Live',
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
  disconnected: 'Offline',
  idle: 'Offline',
  offline: 'Offline',
};

/**
 * Minimal gameplay top HUD: where you are, who is here, how to talk, and one
 * menu entry point. Everything else (travel, lighting, camera, account, exit)
 * lives inside the game menu.
 */
export const TopHud: React.FC<TopHudProps> = ({
  locationTitle,
  locationSub,
  presence,
  connection,
  online,
  syncState,
  syncError,
  conflict,
  partyInvite,
  chatOpen,
  voice,
  compact,
  dense,
  onOpenMenu,
  onOpenChat,
  onOpenPeople,
  onRetrySync,
  onCycleRange,
  onRangeChange,
  onMicPress,
  onMicRelease,
  onMicModeChange,
  onToggleVoiceMute,
  onOpenVoiceSettings,
  voiceElement,
  showPlace,
  accent,
  previewInset = 0,
  installedApp = false,
  appBar = false,
  fullscreen = false,
  onToggleFullscreen,
}) => {
  // "Live" is only the connected socket. An unknown or dropped state must not
  // borrow that word, which is what left a yellow dot next to a false Live.
  const connectionLabel = !online
    ? 'Solo'
    : connection === 'connected'
      ? 'Live'
      : CONNECTION_LABEL[connection] ?? 'Connecting…';

  // The voice HUD keeps its place in the top-right row; the saved layout
  // controls whether it exists and how large / how opaque it is.
  const voiceSlot = voiceElement.enabled ? (
    <div
      style={{
        transform: `scale(${voiceElement.scale / 100})`,
        transformOrigin: 'top right',
        opacity: voiceElement.opacity,
      }}
    >
      <VoiceControl
        voice={voice}
        onCycleRange={onCycleRange}
        onRangeChange={onRangeChange}
        onMicPress={onMicPress}
        onMicRelease={onMicRelease}
        onMicModeChange={onMicModeChange}
        onToggleMute={onToggleVoiceMute}
        onOpenSettings={onOpenVoiceSettings}
        showLabel={!compact}
        accent={accent}
      />
    </div>
  ) : null;

  if (appBar) {
    return (
      <header
        className="pointer-events-none fixed inset-x-0 top-0 z-50"
        style={{
          paddingTop: 'var(--ll-safe-top, 0px)',
          paddingLeft: 'var(--ll-safe-left, 0px)',
          paddingRight: 'var(--ll-safe-right, 0px)',
        }}
        data-hud="top"
      >
        <div className="flex h-12 items-center gap-2.5 px-3">
          <LoftMark size={18} className="shrink-0" />
          <span className="ll-hud-text text-[13px] font-extrabold tracking-tight">LoftLife</span>
          <span aria-hidden="true" className="h-4 w-px bg-white/50" />
          {showPlace && (
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="ll-hud-title text-[13px]">{locationTitle}</span>
              <span className="ll-hud-sub hidden text-[11px] xl:inline">{locationSub}</span>
            </div>
          )}
          <div
            className="pointer-events-auto ml-auto flex shrink-0 items-center gap-1.5"
            style={previewInset ? { marginRight: previewInset } : undefined}
          >
            {conflict && (
              <button
                type="button"
                onClick={onOpenMenu}
                className="ll-pill px-2.5 text-amber-200"
                aria-label="Fix sync conflict"
                title="Your device suite differs from your account"
              >
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                <span className="text-[11px] font-semibold">Sync paused</span>
              </button>
            )}
            {syncState === 'error' && !conflict && (
              <button
                type="button"
                onClick={onRetrySync}
                className="ll-pill px-2.5 text-red-200"
                aria-label="Save failed. Retry saving."
                title={syncError ?? 'Saving failed'}
              >
                <CloudOff className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {online && (
              <span className="ll-hud-chip px-1 text-[11px]" title={`${presence} online`}>
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="text-[10px] font-semibold">{presence}</span>
                <span className="text-[10px] font-semibold">{connectionLabel}</span>
              </span>
            )}
            {partyInvite && (
              <button
                type="button"
                onClick={onOpenPeople}
                className="ll-pill px-2.5 text-white"
                aria-label="Party invitation — open people"
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span className="text-[11px] font-semibold">Invite</span>
              </button>
            )}
            {voiceSlot}
            <button
              type="button"
              onClick={onOpenChat}
              aria-pressed={chatOpen}
              aria-label={chatOpen ? 'Close chat' : 'Open chat'}
              className={cx(
                'll-focus ll-pill w-11 justify-center px-0'
              )}
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-pressed={fullscreen}
                aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="ll-focus ll-pill w-11 justify-center px-0 hover:bg-white/15"
              >
                {fullscreen ? (
                  <Minimize2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="Open game menu"
              aria-haspopup="dialog"
              className="ll-focus ll-pill w-11 justify-center px-0 hover:bg-white/15"
            >
              <MenuIcon className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
    );
  }

  const liveTone =
    online && connection === 'connected' ? 'live' : online ? 'pending' : 'solo';

  return (
    <header
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-start justify-between gap-2 px-3"
      style={{
        paddingTop: 'calc(var(--ll-safe-top, 0px) + 10px)',
        paddingLeft: 'calc(14px + var(--ll-safe-left, 0px))',
        paddingRight: 'calc(12px + var(--ll-safe-right, 0px))',
      }}
      data-hud="top"
    >
      {/* Where you are: plain HUD text on the world, FiveM style. */}
      {showPlace && (
      <div className="flex min-w-0 flex-1 flex-col pt-0.5" data-hud="place">
        {!compact && (
          <span className="ll-hud-chip text-[11px] uppercase tracking-[0.2em] text-white/85">
            <LoftMark size={14} />
            LoftLife
          </span>
        )}
        <span className="ll-hud-title text-[17px] leading-[1.15]">{locationTitle}</span>
        <span className="ll-hud-accent" aria-hidden="true" />
        {!dense && locationSub && (
          <span className="ll-hud-sub text-[12.5px] leading-tight">{locationSub}</span>
        )}
        <span
          className="ll-hud-chip mt-1 text-[12px]"
          title={online ? `Connection: ${connectionLabel}` : 'Playing locally on this device'}
          aria-label={
            online ? `${presence} players, ${connectionLabel}` : 'Playing locally on this device'
          }
          data-hud="presence"
        >
          <span
            aria-hidden="true"
            className={cx(
              liveTone === 'live' ? 'll-live-dot' : 'inline-block h-2 w-2 rounded-full',
              liveTone === 'pending' && 'bg-amber-300 shadow-[0_0_0_2px_rgba(255,255,255,0.5)]',
              liveTone === 'solo' && 'bg-white/70 shadow-[0_0_0_2px_rgba(255,255,255,0.35)]'
            )}
          />
          <span>{connectionLabel}</span>
          {online && (
            <>
              <Users className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">{presence}</span>
            </>
          )}
          {!compact && !conflict && syncState !== 'local' && syncState !== 'error' && (
            <span className="ml-1 inline-flex items-center gap-1 text-white/80" title={syncState === 'saving' ? 'Saving to your account' : 'Saved to your account'}>
              {syncState === 'saving' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {syncState === 'saving' ? 'Saving' : 'Saved'}
            </span>
          )}
        </span>
      </div>
      )}

      <div
        className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2"
        style={previewInset ? { marginRight: previewInset } : undefined}
      >
        {conflict ? (
          <button
            type="button"
            onClick={onOpenMenu}
            title="Your device suite differs from your account. Open the menu to choose."
            aria-label="Fix sync conflict"
            className="ll-focus ll-glass flex h-11 w-11 items-center justify-center rounded-full text-amber-100"
          >
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : syncState === 'error' ? (
          <button
            type="button"
            onClick={onRetrySync}
            title={syncError ?? 'Saving to your account failed. Retry.'}
            aria-label="Save failed. Retry saving."
            className="ll-focus ll-glass flex h-11 w-11 items-center justify-center rounded-full text-rose-100"
          >
            <CloudOff className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : null}

        {partyInvite && (
          <button
            type="button"
            onClick={onOpenPeople}
            className="ll-focus ll-glass flex h-11 items-center gap-1.5 rounded-full px-3 text-white"
            aria-label="Party invitation — open people"
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            {!compact && <span className="text-[12px] font-bold">Invite</span>}
            <span className="ll-brand-dot" aria-hidden="true" />
          </button>
        )}

        {voiceSlot}

        <button
          type="button"
          onClick={onOpenChat}
          aria-pressed={chatOpen}
          aria-label={chatOpen ? 'Close chat' : 'Open chat'}
          className="ll-focus ll-glass flex h-11 w-11 items-center justify-center rounded-full"
        >
          <MessageCircle className="w-[18px] h-[18px]" aria-hidden="true" />
        </button>

        {installedApp && onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-pressed={fullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="ll-focus ll-glass flex h-11 w-11 items-center justify-center rounded-full"
          >
            {fullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open game menu"
          aria-haspopup="dialog"
          className="ll-focus ll-glass flex h-11 w-11 items-center justify-center rounded-full"
        >
          <MenuIcon className="w-[18px] h-[18px]" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
