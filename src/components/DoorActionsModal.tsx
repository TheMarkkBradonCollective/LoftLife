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
  position?: { x: number; y: number } | null;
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
  position,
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
    <div
      className="fixed z-50 pointer-events-none"
      style={{
        left: position
          ? `min(${Math.max(12, position.x + 18)}px, calc(100vw - 312px))`
          : 'max(12px, calc(50% + 96px))',
        top: position
          ? `clamp(12px, ${position.y - 24}px, calc(100dvh - 230px))`
          : '42%',
        transform: position ? 'none' : 'translateY(-50%)',
        maxWidth: 'min(300px, calc(100vw - 24px))',
      }}
      data-world-interaction="door"
    >
      <div className="pointer-events-auto w-full rounded-xl bg-slate-950/78 backdrop-blur-md border border-white/20 text-slate-100 shadow-xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between bg-white/5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center text-white">
              {state.locked ? <Lock className="w-5 h-5" /> : <DoorOpen className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">{state.label}</h2>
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

        <div className="p-2.5 space-y-1.5">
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
                className={`w-full px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors ${
                  entry.allowed
                    ? copy.primary
                      ? 'bg-white/15 hover:bg-white/25 text-white border border-white/15'
                      : 'bg-black/20 border border-white/10 hover:bg-white/10 text-slate-100'
                    : 'bg-black/20 border border-white/5 text-slate-500 cursor-not-allowed'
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

          <p className="pt-1 text-[10px] leading-relaxed text-slate-400">
            Door controls depend on your access. Tap an action or move away to dismiss.
          </p>
        </div>
      </div>
    </div>
  );
};
