import React, { useEffect, useState } from 'react';
import { ArrowRight, MapPin, Navigation } from 'lucide-react';
import type { TaxiDestination } from '../net/realtime';
import { Dialog, HudButton } from '../hud/primitives';

interface TaxiDestinationModalProps {
  open: boolean;
  destinations: TaxiDestination[];
  onChoose: (destinationId: string) => void;
  onCancelRide: () => void;
}

export const TaxiDestinationModal: React.FC<TaxiDestinationModalProps> = ({
  open,
  destinations,
  onChoose,
  onCancelRide,
}) => {
  const [selected, setSelected] = useState<string | null>(destinations[0]?.id ?? null);

  useEffect(() => {
    if (open) setSelected(destinations[0]?.id ?? null);
  }, [open, destinations]);

  return (
    <Dialog
      open={open}
      onClose={onCancelRide}
      variant="glass"
      size="sm"
      title="Autonomous Taxi"
      eyebrow="Choose a destination · no driver"
      icon={<Navigation className="h-5 w-5" />}
      closeLabel="Cancel taxi ride"
      testId="taxi-destinations"
      bodyClassName="space-y-2"
      footer={
        <>
          <HudButton variant="secondary" className="flex-1" onClick={onCancelRide}>
            Cancel ride
          </HudButton>
          <HudButton
            variant="primary"
            theme="light"
            className="flex-1"
            disabled={!selected}
            onClick={() => selected && onChoose(selected)}
          >
            Start ride
          </HudButton>
        </>
      }
    >
      {destinations.length === 0 && (
        <p className="py-6 text-center text-sm text-white/65">
          No destinations are available right now.
        </p>
      )}
      {destinations.map((destination) => (
        <button
          key={destination.id}
          type="button"
          aria-pressed={selected === destination.id}
          onClick={() => setSelected(destination.id)}
          className={`ll-focus flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${
            selected === destination.id
              ? 'border-[var(--ll-warn)]/70 bg-[var(--ll-warn)]/10'
              : 'border-white/10 bg-white/[0.03] hover:border-white/25'
          }`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-[var(--ll-warn)]">
            <MapPin className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{destination.label}</span>
            <span className="block text-xs text-white/60">
              {Math.max(1, Math.round(Math.hypot(destination.x, destination.z) / 90))} min · metered city ride
            </span>
          </span>
          <ArrowRight className="h-4 w-4 text-white/45" />
        </button>
      ))}
    </Dialog>
  );
};
