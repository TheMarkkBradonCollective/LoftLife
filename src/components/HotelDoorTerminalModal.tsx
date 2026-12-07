import React, { useEffect } from 'react';
import { Bell, CreditCard, DoorOpen, KeyRound } from 'lucide-react';
import { sfx } from '../game/audio';
import { BUILDING_NAME } from '../../shared/resort-architecture.mjs';
import { Dialog, HudButton } from '../hud/primitives';

interface HotelDoorTerminalModalProps {
  open: boolean;
  playerName: string;
  playerSuiteNumber: string;
  playerSuiteFloor: number;
  mainDoorUnlocked: boolean;
  onUnlockWithKeycard: () => void;
  onClose: () => void;
}

/**
 * The lobby entrance terminal. It is deliberately keycard-only: a suite door
 * is opened either by its owner's keycard or by a doorbell the owner accepts
 * from inside the suite. The old "ring a demo resident" shortcut was removed
 * because it could open a room without the owner being present.
 */
export const HotelDoorTerminalModal: React.FC<HotelDoorTerminalModalProps> = ({
  open,
  playerName,
  playerSuiteNumber,
  playerSuiteFloor,
  mainDoorUnlocked,
  onUnlockWithKeycard,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'k' || event.key === 'K' || event.key === 'Enter') {
        event.preventDefault();
        sfx.playKeycardBeep();
        onUnlockWithKeycard();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onUnlockWithKeycard, onClose]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="glass"
      size="sm"
      title={`${BUILDING_NAME} · Main Entrance`}
      eyebrow="Tap your suite keycard to enter the lobby"
      icon={<KeyRound className="h-5 w-5" />}
      closeLabel="Close keycard terminal"
      testId="hotel-keycard"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 p-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[var(--pink)]">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-white">
                {playerName}&apos;s Keycard · Suite {playerSuiteNumber}
              </span>
              <span className="block text-xs text-white/65">
                Floor {playerSuiteFloor} · Unlocks the lobby and your own suite door
              </span>
            </span>
          </div>
          <HudButton
            variant="primary"
            theme="light"
            size="sm"
            icon={<DoorOpen className="h-4 w-4" />}
            onClick={() => {
              sfx.playKeycardBeep();
              onUnlockWithKeycard();
            }}
          >
            {mainDoorUnlocked ? 'Walk in (K)' : 'Enter keycard (K)'}
          </HudButton>
        </div>

        <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/20 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--pink)]">
            <Bell className="h-4 w-4" aria-hidden="true" /> Visiting another resident?
          </p>
          <p className="text-xs leading-relaxed text-white/70">
            Take the elevator to their floor and ring the doorbell at their suite door. The owner
            must be online and inside their room to answer — there is no way to summon an absent
            resident, and only an accepted visit unlocks the door.
          </p>
        </div>

        <p className="text-xs text-white/60">Keys K / Enter insert the keycard · Esc closes this terminal</p>
      </div>
    </Dialog>
  );
};
