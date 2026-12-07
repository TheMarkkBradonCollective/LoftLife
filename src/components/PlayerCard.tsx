import React, { useState } from 'react';
import { Hand, UserPlus, X } from 'lucide-react';
import type { RemotePlayer } from '../net/realtime';
import type { AvatarConfig } from '../game/types';
import { CREATOR_BASES, creatorWearable } from '../../shared/creator-bases.mjs';

interface PlayerCardProps {
  player: RemotePlayer;
  /** Signed-in sessions can add friends; guests cannot. */
  online: boolean;
  onClose: () => void;
  onWave: (player: RemotePlayer) => void;
  /** Resolves to a short status line shown in the card. */
  onAddFriend: (handle: string) => Promise<string>;
}

const wearableLabel = (id: string | undefined) =>
  (id && (creatorWearable(id) as { label?: string } | null)?.label) || null;

/** Compact summary of another player's current look. */
function lookSummary(avatar: AvatarConfig | null): string[] {
  if (!avatar) return ['Classic Lofter'];
  const creator = avatar.creator;
  if (creator) {
    const base = CREATOR_BASES.find((entry) => entry.id === creator.base)?.label ?? 'Custom';
    const hair = wearableLabel(creator.hair);
    const top = wearableLabel(creator.top);
    const bottom = wearableLabel(creator.bottom);
    return [base, hair, top, bottom].filter((entry): entry is string => Boolean(entry));
  }
  const look: string[] = [];
  if (avatar.hairStyle) look.push(avatar.hairStyle.replace(/_/g, ' '));
  if (avatar.topStyle) look.push(avatar.topStyle.replace(/_/g, ' '));
  if (avatar.bottomStyle) look.push(avatar.bottomStyle.replace(/_/g, ' '));
  return look.length > 0 ? look : ['Classic Lofter'];
}

/**
 * The player information interface opened by clicking or tapping a character.
 * Overhead names stay hidden, so this is how players identify each other and
 * reach the existing social systems.
 */
export const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  online,
  onClose,
  onWave,
  onAddFriend,
}) => {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summary = lookSummary(player.avatar);
  const canAddFriend = online && !player.isGuest && Boolean(player.handle) && player.handle !== 'guest';

  const addFriend = async () => {
    if (!canAddFriend) return;
    setBusy(true);
    try {
      setStatus(await onAddFriend(player.handle));
    } catch (caught) {
      setStatus(caught instanceof Error ? caught.message : 'Could not send the request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-3">
      <div className="pointer-events-auto w-full max-w-xs rounded-2xl border border-white/12 bg-[var(--ll-panel-raised)]/95 p-3 shadow-2xl backdrop-blur">
        <div className="flex items-start gap-2.5">
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-[var(--ll-lamp-ink)]"
            style={{ backgroundColor: player.avatar?.skinTone ?? 'var(--ll-lamp)' }}
            aria-hidden="true"
          >
            {(player.name || player.handle || '?').slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-white">{player.name || player.handle}</p>
            <p className="truncate text-[10px] text-slate-400">
              {player.isGuest ? 'Guest' : `@${player.handle}`}
              {player.voice ? ' · speaking' : ''}
            </p>
            <p className="mt-1 line-clamp-2 text-[10px] capitalize text-slate-300">
              {summary.join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player card"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onWave(player);
              setStatus(`You wave at ${player.name || player.handle}`);
            }}
            className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--ll-lamp)] px-3 text-[11px] font-bold text-[var(--ll-lamp-ink)] hover:bg-[var(--ll-lamp-hot)]"
          >
            <Hand className="h-3.5 w-3.5" />
            Wave
          </button>
          <button
            type="button"
            disabled={!canAddFriend || busy}
            onClick={() => void addFriend()}
            className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 text-[11px] font-bold text-white hover:bg-white/15 disabled:opacity-40"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add friend
          </button>
        </div>
        {status && <p className="mt-2 text-[10px] text-slate-400">{status}</p>}
        {!online && (
          <p className="mt-2 text-[10px] text-slate-500">Sign in to add friends and save outfits.</p>
        )}
      </div>
    </div>
  );
};
