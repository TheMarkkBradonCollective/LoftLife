import React, { useState } from 'react';
import { DoorOpen } from 'lucide-react';
import { Dialog, HudButton } from '../hud/primitives';

/**
 * Reception check-out. Players arrive already checked in, in their own room,
 * so the front desk is where they check out and leave the game. The same
 * dialog is opened from the pause menu's Check Out option, and confirming
 * takes the platform's normal exit path.
 */
export const CheckOutDialog: React.FC<{
  open: boolean;
  guest: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}> = ({ open, guest, onClose, onConfirm }) => {
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="glass"
      size="sm"
      title="Check out of The Meridian?"
      eyebrow="Reception"
      icon={<DoorOpen className="h-4 w-4" />}
      testId="checkout-dialog"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <HudButton theme="light" variant="secondary" onClick={onClose} disabled={busy}>
            Stay
          </HudButton>
          <HudButton theme="light" variant="primary" onClick={() => void confirm()} loading={busy} icon={<DoorOpen className="h-4 w-4" />}>
            Check Out
          </HudButton>
        </div>
      }
    >
      <p className="text-sm leading-relaxed">
        {guest
          ? 'Your guest visit ends and you return to LoftLife. Your guest room, outfits and settings stay saved on this device.'
          : 'You leave the game and return to LoftLife. You stay signed in, and your suite, character and progress are kept.'}
      </p>
    </Dialog>
  );
};
