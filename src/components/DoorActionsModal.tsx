import React from 'react';
import { Bell, DoorClosed, DoorOpen, KeyRound, Lock, LogIn, LogOut, X } from 'lucide-react';
import { doorActionAvailability } from '../../shared/doors.mjs';
import { doorbellOffer } from '../../shared/doorbell-rules.mjs';
import { sfx } from '../game/audio';

export interface DoorPanelRecord {
  id: string;
  label?: string;
  kind?: string;
  ownerId?: string | null;
  ownerName?: string | null;
  locked: boolean;
  open: boolean;
  lockable?: boolean;
  range?: number;
  revision?: number;
}

interface DoorActionsModalProps {
  door: DoorPanelRecord | null;
  /** Signed-in account, used for owner/staff action availability. */
  userId?: string | null;
  role?: string | null;
  /** Optional doorbell for a locked suite owned by someone else. */
  onRingDoorbell?: (roomNumber: string) => void;
  onAction: (doorId: string, action: string) => void;
  onClose: () => void;
}

const ACTION_COPY: Record<string, { label: string; icon: React.ReactNode; primary?: boolean }> = {
  open: { label: 'Open door', icon: <DoorOpen className="w-4 h-4" />, primary: true },
  enter: { label: 'Enter', icon: <LogIn className="w-4 h-4" /> },
  close: { label: 'Close door', icon: <DoorClosed className="w-4 h-4" /> },
  exit: { label: 'Exit', icon: <LogOut className="w-4 h-4" /> },
  lock: { label: 'Lock door', icon: <Lock className="w-4 h-4" /> },
  unlock: { label: 'Unlock door', icon: <KeyRound className="w-4 h-4" /> },
};

/**
 * Contextual door menu. The options come from the shared door domain, so the
 * same rules the gateway enforces decide what the player can see and choose:
 * owner and staff actions appear only for them, and a locked door offers no way
 * in to anyone else.
 */
export const DoorActionsModal: React.FC<DoorActionsModalProps> = ({
  door,
  userId,
  role,
  onRingDoorbell,
  onAction,
  onClose,
}) => {
  if (!door) return null;
  const state = {
    id: door.id,
    kind: (door.kind ?? 'amenity') as 'suite' | 'bathroom' | 'amenity' | 'housekeeping',
    label: door.label ?? 'Door',
    ownerId: door.ownerId ?? null,
    ownerName: door.ownerName ?? null,
    granted: [] as string[],
    public: door.kind === 'amenity',
    lockable: door.lockable !== false,
    range: door.range ?? 2.8,
    locked: door.locked,
    open: door.open,
    revision: door.revision ?? 0,
    updatedAt: 0,
  };
  const actor = { userId, role };
  const availability = doorActionAvailability(state, actor);
  // Ring the doorbell only when it can actually succeed as far as this client
  // can tell. Guests, vacant suites, staff and the owner get no dead option;
  // the gateway still answers offline / not-in-room when the bell is rung.
  const bell = doorbellOffer({ door: state, userId, role });
  const canRing = bell.ok && Boolean(onRingDoorbell);
  const roomNumber = bell.roomNumber ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 pointer-events-auto">
      <div className="w-[min(420px,94vw)] rounded-2xl bg-[var(--ll-panel)] border border-[var(--ll-lamp)]/45 text-slate-100 neon-panel-glow overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--ll-lamp)]/15 flex items-center justify-between bg-[var(--ll-panel-raised)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--ll-lamp)]/12 border border-[var(--ll-lamp)]/50 flex items-center justify-center text-[var(--ll-lamp)]">
              {state.locked ? <Lock className="w-5 h-5" /> : <DoorOpen className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">{state.label}</h2>
              <p className="text-xs text-slate-400">
                {state.locked ? 'Locked' : state.open ? 'Open' : 'Closed'}
                {state.ownerName ? ` · ${state.ownerName}` : ''}
                {state.kind === 'bathroom' ? ' · Private' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.playClick();
              onClose();
            }}
            aria-label="Close door menu"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2">
          {availability.map((entry) => {
            const copy = ACTION_COPY[entry.action];
            if (!copy) return null;
            return (
              <button
                key={entry.action}
                type="button"
                disabled={!entry.allowed}
                title={entry.reason}
                onClick={() => {
                  if (!entry.allowed) return;
                  if (entry.action === 'lock') sfx.playToggle(false);
                  else if (entry.action === 'unlock') sfx.playKeycardBeep();
                  else sfx.playToggle(entry.action === 'open' || entry.action === 'enter' || entry.action === 'exit');
                  onAction(door.id, entry.action);
                }}
                className={`w-full px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition-colors ${
                  entry.allowed
                    ? copy.primary
                      ? 'bg-[var(--ll-lamp)] hover:bg-[var(--ll-lamp-hot)] text-[var(--ll-lamp-ink)] neon-btn-glow'
                      : 'bg-[#131c16] border border-white/10 hover:bg-[#1a261e] text-slate-200'
                    : 'bg-[#0f1511] border border-white/5 text-slate-600 cursor-not-allowed'
                }`}
              >
                <span className="flex items-center gap-2">
                  {copy.icon}
                  {copy.label}
                </span>
                {!entry.allowed && entry.reason ? (
                  <span className="text-[10px] font-normal text-slate-600">{entry.reason}</span>
                ) : null}
              </button>
            );
          })}

          {canRing && roomNumber ? (
            <button
              type="button"
              onClick={() => {
                sfx.playIntercomRing();
                onRingDoorbell?.(roomNumber);
                onClose();
              }}
              className="w-full px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 bg-amber-500/15 border border-amber-400/40 text-amber-200 hover:bg-amber-500/25 transition-colors"
            >
              <Bell className="w-4 h-4" /> Ring the doorbell
            </button>
          ) : null}

          <p className="pt-1 text-[11px] leading-relaxed text-slate-500">
            Only the owner can lock or unlock this door. Changes are saved and shared with
            everyone in the hotel, so it stays locked after you leave.
          </p>
        </div>
      </div>
    </div>
  );
};
