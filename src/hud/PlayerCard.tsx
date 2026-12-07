import React, { useEffect, useState } from 'react';
import { Flag, MessageCircle, Send, UserPlus, Volume2, VolumeX, X } from 'lucide-react';
import { CharacterPreview } from '../components/CharacterPreview';
import { api, ApiError, type PublicProfile } from '../net/api';
import type { RemotePlayer } from '../net/realtime';
import { useSession } from '../session';
import { HudBadge, HudButton, HudIconButton } from './primitives';

const REPORT_REASONS = [
  { id: 'harassment', label: 'Harassment' },
  { id: 'spam', label: 'Spam' },
  { id: 'inappropriate', label: 'Inappropriate' },
  { id: 'impersonation', label: 'Impersonation' },
  { id: 'other', label: 'Other' },
];

/**
 * The player card opened by clicking a character in the world. It replaces
 * permanent overhead nameplates: names stay hidden until a deliberate
 * selection, and the card carries the social actions for that player.
 */
export const PlayerCard: React.FC<{
  player: RemotePlayer;
  onClose: () => void;
}> = ({ player, onClose }) => {
  const session = useSession();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [draft, setDraft] = useState('');
  const [reason, setReason] = useState('harassment');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isGuest = Boolean(player.isGuest) || session.status !== 'online';
  const muted = session.mutedPlayers.includes(player.userId);
  const volume = session.playerVolumes[player.userId] ?? 1;

  useEffect(() => {
    setProfile(null);
    setDraft('');
    setNotice(null);
    if (player.isGuest) return;
    let cancelled = false;
    api
      .profileOf(player.handle)
      .then((next) => {
        if (!cancelled) setProfile(next);
      })
      .catch(() => {
        // A private profile still shows the public presence name and handle.
      });
    return () => {
      cancelled = true;
    };
  }, [player.handle, player.isGuest]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const run = async (task: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await task();
      setNotice(success);
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'That action could not be completed');
    } finally {
      setBusy(false);
    }
  };

  const sendMessage = (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    const sent = session.sendChat({ scope: 'dm', to: player.handle, body });
    if (sent) {
      setDraft('');
      setNotice(`Message sent to @${player.handle}`);
    } else {
      setNotice(session.chatError ?? 'Message could not be sent');
    }
  };

  const avatar = profile?.avatar ?? player.avatar;

  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center p-3 sm:items-center sm:justify-start sm:p-6">
      <button
        type="button"
        aria-label="Close player card"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/35 ll-animate-fade"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`${player.name} player card`}
        data-hud="player-card"
        className="ll-social-sheet ll-animate-rise relative w-full max-w-[360px] overflow-hidden rounded-[20px] border border-white/12 shadow-2xl"
      >
        <header className="flex items-start gap-2 border-b border-white/10 px-3.5 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold leading-tight text-white">
              {player.displayName || player.name}
            </h2>
            <p className="truncate text-[11px] text-white/50">
              @{player.handle} · {player.isGuest ? 'Guest visitor' : 'Resident'}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <HudBadge tone="live">Here now</HudBadge>
            <HudIconButton label="Close player card" icon={<X className="w-4 h-4" />} size="sm" onClick={onClose} />
          </div>
        </header>

        <div className="flex gap-3 p-3.5">
          <div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black/25">
            {avatar ? (
              <CharacterPreview config={avatar} className="h-full w-full" compact />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[10px] text-white/40">
                No preview
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[11px] leading-relaxed text-white/65">
              {profile?.bio?.trim() || 'This resident has not written a bio yet.'}
            </p>
            <div className="flex items-center gap-2 rounded-lg bg-white/[0.05] px-2 py-1.5">
              <button
                type="button"
                onClick={() => session.togglePlayerMute(player.userId)}
                aria-pressed={muted}
                aria-label={muted ? `Unmute ${player.name}` : `Mute ${player.name}`}
                className="ll-focus rounded p-1 text-white/75 hover:text-white"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(volume * 100)}
                disabled={muted}
                onChange={(event) => session.setPlayerVolume(player.userId, Number(event.target.value) / 100)}
                aria-label={`${player.name} volume`}
                className="min-w-0 flex-1 accent-[var(--ll-lamp)]"
              />
              <span className="w-8 text-right text-[10px] font-mono-tabular text-white/50">
                {muted ? 'off' : `${Math.round(volume * 100)}%`}
              </span>
            </div>
          </div>
        </div>

        {isGuest ? (
          <p className="border-t border-white/10 px-3.5 py-2.5 text-[11px] text-white/45">
            Guest visitors can be heard nearby but do not have friends, messages or reports.
          </p>
        ) : (
          <div className="space-y-2 border-t border-white/10 p-3.5 pt-2.5">
            <div className="flex flex-wrap gap-1.5">
              <HudButton
                variant="primary"
                className="min-h-[34px] px-2.5 text-[11px]"
                disabled={busy}
                icon={<UserPlus className="w-3.5 h-3.5" />}
                onClick={() => void run(() => api.requestFriend(player.handle), `Friend request sent to @${player.handle}`)}
              >
                Add friend
              </HudButton>
              <HudButton
                variant="quiet"
                className="min-h-[34px] px-2.5 text-[11px]"
                disabled={busy}
                onClick={() => {
                  const joined = session.joinPlayer(player.handle);
                  if (joined) setNotice(`Moving to ${player.displayName || player.name}…`);
                }}
              >
                Go to player
              </HudButton>
            </div>

            <form onSubmit={sendMessage} className="flex items-center gap-1.5">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={`Message @${player.handle}`}
                aria-label={`Message ${player.handle}`}
                maxLength={240}
                className="min-w-0 flex-1 rounded-lg border border-white/12 bg-black/30 px-2.5 py-1.5 text-[12px] text-white placeholder:text-white/35 focus:border-white/40 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send direct message"
                className="ll-focus inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[var(--ll-ink)]"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>

            <div className="flex items-center gap-1.5">
              <select
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-label="Report reason"
                className="min-w-0 flex-1 rounded-lg border border-white/12 bg-black/30 px-2 py-1.5 text-[11px] text-white/80"
              >
                {REPORT_REASONS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
              <HudButton
                variant="quiet"
                className="min-h-[32px] px-2 text-[11px]"
                disabled={busy}
                icon={<Flag className="w-3 h-3" />}
                onClick={() => void run(() => api.report({ handle: player.handle, reason }), 'Report sent to moderation')}
              >
                Report
              </HudButton>
              <HudButton
                variant="danger"
                className="min-h-[32px] px-2 text-[11px]"
                disabled={busy}
                icon={<MessageCircle className="w-3 h-3" />}
                onClick={() =>
                  void run(async () => {
                    await api.block(player.handle);
                    session.togglePlayerMute(player.userId);
                    onClose();
                  }, 'Player blocked')
                }
              >
                Block
              </HudButton>
            </div>
          </div>
        )}

        {notice && (
          <p className="border-t border-white/10 px-3.5 py-2 text-[11px] text-white/75" role="status">
            {notice}
          </p>
        )}
      </section>
    </div>
  );
};
