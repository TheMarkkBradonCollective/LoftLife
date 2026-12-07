import React from 'react';
import { PlaneTakeoff, X } from 'lucide-react';

interface AirportTravelModalProps {
  open: boolean;
  guest: boolean;
  onClose: () => void;
  onTakeFlight: () => void;
}

export const AirportTravelModal: React.FC<AirportTravelModalProps> = ({ open, guest, onClose, onTakeFlight }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[var(--ll-z-dialog)] flex items-center justify-center bg-black/70 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="airport-departure-title" className="ll-paper w-full max-w-md overflow-hidden text-[var(--ll-ink)] shadow-[var(--ll-shadow)]">
        <header className="flex items-center justify-between border-b border-black/8 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)]"><PlaneTakeoff className="h-5 w-5" /></span>
            <div><h2 id="airport-departure-title" className="font-display font-bold">TheCity Airport</h2><p className="text-xs text-[var(--ll-ink)]/55">Departures</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close departure dialog" className="rounded-lg p-2 text-[var(--ll-ink)]/50 hover:bg-black/5"><X className="h-4 w-4" /></button>
        </header>
        <div className="space-y-3 px-5 py-5">
          <p className="text-sm leading-6 text-[var(--ll-ink)]/75">Ready to leave TheCity? Your visit will end here and you’ll return to the LoftLife home screen.</p>
          {guest && <p className="rounded-lg bg-black/[0.04] px-3 py-2 text-xs text-[var(--ll-ink)]/60">Your guest visit will end. Your guest room data remains saved locally on this device.</p>}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="ll-btn ll-btn--quiet flex-1 border-black/15 text-[var(--ll-ink)]">Stay in TheCity</button>
            <button type="button" onClick={onTakeFlight} className="ll-btn ll-btn--lamp flex-1">Take a flight</button>
          </div>
        </div>
      </section>
    </div>
  );
};
