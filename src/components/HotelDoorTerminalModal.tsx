import React, { useEffect } from 'react';
import { Bell, CreditCard, DoorOpen, KeyRound, X } from 'lucide-react';
import { sfx } from '../game/audio';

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

  if (!open) return null;

  return (
    <div
      className="fixed z-50 pointer-events-none"
      style={{
        left: 'max(12px, calc(50% + 96px))',
        top: '42%',
        transform: 'translateY(-50%)',
        width: 'min(320px, calc(100vw - 24px))',
      }}
      data-world-interaction="hotel-keycard"
    >
      <div className="pointer-events-auto w-full rounded-xl bg-slate-950/80 backdrop-blur-md border border-white/20 text-slate-100 shadow-xl overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between bg-white/5">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[var(--ll-lamp)]" />
            <div>
              <h2 className="font-display text-base font-bold tracking-tight text-white">
                LoftLife Grand Hotel · Main Entrance
              </h2>
              <p className="text-xs text-slate-400">Tap your suite keycard to enter the lobby</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hotel keycard terminal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2.5">
          <div className="p-2.5 rounded-lg bg-black/20 border border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--ll-lamp)]/12 border border-[var(--ll-lamp)]/40 flex items-center justify-center text-[var(--ll-lamp)]">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">
                  {playerName}&apos;s Keycard · Suite {playerSuiteNumber}
                </div>
                <div className="text-xs text-slate-400">
                  Floor {playerSuiteFloor} · Unlocks the lobby and your own suite door
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.playKeycardBeep();
                onUnlockWithKeycard();
              }}
              className="px-4 py-2 rounded-xl bg-[var(--ll-lamp)] hover:bg-[var(--ll-lamp-hot)] text-[var(--ll-lamp-ink)] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap neon-btn-glow"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              {mainDoorUnlocked ? 'Walk In (K)' : 'Enter Keycard (K)'}
            </button>
          </div>

          <div className="rounded-lg bg-black/20 border border-white/10 p-2.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ll-lamp)]">
              <Bell className="w-3.5 h-3.5" /> Visiting another resident?
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Take the elevator to their floor and ring the doorbell at their suite door. The owner
              must be online and inside their room to answer — there is no way to summon an absent
              resident, and only an accepted visit unlocks the door.
            </p>
          </div>

          <div className="text-[10px] text-slate-400">
            Keys K / Enter insert the keycard · Esc closes this terminal
          </div>
        </div>
      </div>
    </div>
  );
};
