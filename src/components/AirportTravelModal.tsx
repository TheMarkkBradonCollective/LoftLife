import React from 'react';
import { PlaneTakeoff } from 'lucide-react';
import { Dialog, HudButton } from '../hud/primitives';

interface AirportTravelModalProps {
  open: boolean;
  guest: boolean;
  onClose: () => void;
  onTakeFlight: () => void;
}

export const AirportTravelModal: React.FC<AirportTravelModalProps> = ({
  open,
  guest,
  onClose,
  onTakeFlight,
}) => (
  <Dialog
    open={open}
    onClose={onClose}
    variant="paper"
    size="sm"
    title="TheCity Airport"
    eyebrow="Departures"
    icon={<PlaneTakeoff className="h-5 w-5" />}
    closeLabel="Close departure dialog"
    testId="airport-departure"
    bodyClassName="space-y-3"
    footer={
      <>
        <HudButton theme="light" variant="secondary" className="flex-1" onClick={onClose}>
          Stay in TheCity
        </HudButton>
        <HudButton theme="light" variant="primary" className="flex-1" onClick={onTakeFlight}>
          Take a flight
        </HudButton>
      </>
    }
  >
    <p className="text-sm leading-6 text-[var(--ll-ink)]/75">
      Ready to leave TheCity? Your visit will end here and you’ll return to the LoftLife home screen.
    </p>
    {guest && (
      <p className="rounded-lg bg-black/[0.04] px-3 py-2 text-xs text-[var(--ll-ink)]/60">
        Your guest visit will end. Your guest room data remains saved locally on this device.
      </p>
    )}
  </Dialog>
);
