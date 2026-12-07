import React from 'react';
import { Bell, DoorClosed, DoorOpen, KeyRound, Lock, LogIn, LogOut } from 'lucide-react';
import { doorActionAvailability } from '../../shared/doors.mjs';
import { doorbellOffer } from '../../shared/doorbell-rules.mjs';
import { sfx } from '../game/audio';
import { Dialog, HudButton } from '../hud/primitives';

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

const ACTION_COPY: Record<
  string,
  { label: string; icon: React.ReactNode; primary?: boolean }
> = {
  open: { label: 'Open door', icon: <DoorOpen className="h-4 w-4" />, primary: true },
  enter: { label: 'Enter', icon: <LogIn className="h-4 w-4" /> },
  close: { label: 'Close door', icon: <DoorClosed className="h-4 w-4" /> },
  exit: { label: 'Exit', icon: <LogOut className="h-4 w-4" /> },
  lock: { label: 'Lock door', icon: <Lock className="h-4 w-4" /> },
  unlock: { label: 'Unlock door', icon: <KeyRound className="h-4 w-4" /> },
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
    <Dialog
      open
      onClose={onClose}
      variant="glass"
      size="sm"
      title={state.label}
      eyebrow={`${state.locked ? 'Locked' : state.open ? 'Open' : 'Closed'}${
        state.ownerName ? ` · ${state.ownerName}` : ''
      }${state.kind === 'bathroom' ? ' · Private' : ''}`}
      icon={state.locked ? <Lock className="h-5 w-5" /> : <DoorOpen className="h-5 w-5" />}
      anchor={position ? { x: position.x, y: position.y, width: 300 } : null}
      closeLabel="Close door menu"
      testId="door-actions"
    >
      <div className="space-y-1.5">
        {availability.map((entry) => {
          const copy = ACTION_COPY[entry.action];
          if (!copy) return null;
          return (
            <div key={entry.action} className="space-y-1">
              <HudButton
                block
                size="sm"
                variant={entry.allowed ? (copy.primary ? 'primary' : 'secondary') : 'quiet'}
                theme={entry.allowed && copy.primary ? 'light' : 'dark'}
                icon={copy.icon}
                disabled={!entry.allowed}
                onClick={() => {
                  if (!entry.allowed) return;
                  if (entry.action === 'lock') sfx.playToggle(false);
                  else if (entry.action === 'unlock') sfx.playKeycardBeep();
                  else sfx.playToggle(entry.action === 'open' || entry.action === 'enter' || entry.action === 'exit');
                  onAction(door.id, entry.action);
                }}
                className="justify-between"
              >
                <span>{copy.label}</span>
                {!entry.allowed && entry.reason ? (
                  <span className="text-xs font-normal text-white/55">{entry.reason}</span>
                ) : null}
              </HudButton>
            </div>
          );
        })}

        {canRing && roomNumber ? (
          <HudButton
            block
            size="sm"
            variant="ghost"
            icon={<Bell className="h-4 w-4" />}
            onClick={() => {
              sfx.playIntercomRing();
              onRingDoorbell?.(roomNumber);
              onClose();
            }}
            className="border-[var(--ll-warn)]/45 text-[var(--ll-warn)]"
          >
            Ring the doorbell
          </HudButton>
        ) : null}

        <p className="pt-1 text-xs leading-relaxed text-white/65">
          Door controls depend on your access. Choose an action or move away to dismiss.
        </p>
      </div>
    </Dialog>
  );
};
