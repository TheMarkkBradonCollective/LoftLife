import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Globe2, MapPin, PlaneTakeoff, TrainFront, X } from 'lucide-react';
import type { TravelDestination } from '../net/api';

interface TravelModalProps {
  open: boolean;
  mode: 'rail' | 'air';
  destinations: { city: TravelDestination[]; worlds: TravelDestination[] };
  loading?: boolean;
  error?: string | null;
  guest: boolean;
  onStart: (mode: 'rail' | 'air', destinationId: string) => void;
  onClose: () => void;
}

const MODE_COPY = {
  rail: {
    title: 'LoftLife Central Station',
    subtitle: 'Intercity Rail · Departures',
    action: 'Board train',
    icon: TrainFront,
  },
  air: {
    title: 'TheCity International Airport',
    subtitle: 'Terminal 1 · Departures',
    action: 'Board flight',
    icon: PlaneTakeoff,
  },
};

function DestinationRow({
  destination,
  selected,
  onSelect,
}: {
  destination: TravelDestination;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${
        selected
          ? 'border-[var(--ll-lamp-ink)] bg-[var(--ll-lamp-ink)] text-[var(--ll-cream)] shadow-sm'
          : 'border-black/10 bg-[var(--ll-cream)] text-[var(--ll-ink)] hover:border-[var(--ll-lamp)]'
      }`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          selected ? 'bg-white/15' : 'bg-black/5 text-[var(--ll-ink)]/70'
        }`}
      >
        {destination.kind === 'world' ? <Globe2 className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{destination.label}</span>
        <span className={`block truncate text-xs ${selected ? 'text-[var(--ll-cream)]/70' : 'text-[var(--ll-ink)]/55'}`}>
          {destination.kind === 'world'
            ? `Player world · @${destination.ownerHandle ?? 'resident'}`
            : destination.blurb ?? 'Main City destination'}
        </span>
      </span>
      <ArrowRight className={`h-4 w-4 shrink-0 ${selected ? 'text-[var(--ll-lamp)]' : 'text-[var(--ll-ink)]/35'}`} />
    </button>
  );
}

export const TravelModal: React.FC<TravelModalProps> = ({
  open,
  mode,
  destinations,
  loading = false,
  error = null,
  guest,
  onStart,
  onClose,
}) => {
  const copy = MODE_COPY[mode];
  const Icon = copy.icon;
  const [tab, setTab] = useState<'city' | 'worlds'>('city');
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab('city');
    setSelected(destinations.city[0]?.id ?? null);
  }, [open, mode, destinations.city]);

  useEffect(() => {
    if (tab === 'city') setSelected(destinations.city[0]?.id ?? null);
    else setSelected(destinations.worlds[0]?.id ?? null);
  }, [tab, destinations]);

  const options = useMemo(
    () => (tab === 'city' ? destinations.city : destinations.worlds),
    [tab, destinations]
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[var(--ll-z-dialog)] flex items-center justify-center bg-black/70 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="travel-departure-title"
        className="ll-paper w-full max-w-lg overflow-hidden text-[var(--ll-ink)] shadow-[var(--ll-shadow)]"
      >
        <header className="flex items-center justify-between border-b border-black/8 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ll-lamp)] text-[var(--ll-lamp-ink)]">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <h2 id="travel-departure-title" className="font-bold">
                {copy.title}
              </h2>
              <p className="text-xs text-[var(--ll-ink)]/55">{copy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close departure dialog"
            className="rounded-lg p-2 text-[var(--ll-ink)]/50 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto px-5 py-5">
          <div className="flex items-center gap-2 rounded-xl bg-black/[0.04] px-3 py-2 text-xs text-[var(--ll-ink)]/70">
            <span className="h-2 w-2 rounded-full bg-[var(--ll-lamp)]" />
            {mode === 'rail'
              ? 'Autonomous train · no conductor · departs Platform 1'
              : 'Cabin crew on board · gate closes before departure'}
          </div>

          <div className="flex gap-2" role="tablist" aria-label="Destination type">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'city'}
              onClick={() => setTab('city')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold ${
                tab === 'city' ? 'bg-[var(--ll-lamp-ink)] text-[var(--ll-cream)]' : 'bg-black/5 text-[var(--ll-ink)]/70'
              }`}
            >
              Main City
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'worlds'}
              onClick={() => setTab('worlds')}
              disabled={guest}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-40 ${
                tab === 'worlds' ? 'bg-[var(--ll-lamp-ink)] text-[var(--ll-cream)]' : 'bg-black/5 text-[var(--ll-ink)]/70'
              }`}
            >
              Player worlds
            </button>
          </div>

          {loading && <p className="py-6 text-center text-sm text-[var(--ll-ink)]/55">Checking available destinations…</p>}
          {!loading && error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
          )}
          {!loading && !error && options.length === 0 && (
            <p className="rounded-lg bg-black/[0.04] px-3 py-6 text-center text-sm text-[var(--ll-ink)]/55">
              {tab === 'worlds'
                ? 'No player worlds are available to you right now.'
                : 'No destinations are available from here.'}
            </p>
          )}
          {!loading && !error && options.length > 0 && (
            <div className="space-y-2">
              {options.map((destination) => (
                <DestinationRow
                  key={destination.id}
                  destination={destination}
                  selected={selected === destination.id}
                  onSelect={() => setSelected(destination.id)}
                />
              ))}
            </div>
          )}

          {guest && tab === 'city' && (
            <p className="text-xs leading-5 text-[var(--ll-ink)]/55">
              Guest visits can travel inside the Main City. Player worlds require a signed-in account.
            </p>
          )}
        </div>

        <footer className="flex gap-2 border-t border-black/8 px-5 py-4">
          <button type="button" onClick={onClose} className="ll-btn ll-btn--quiet flex-1 border-black/15 text-[var(--ll-ink)]">
            Stay here
          </button>
          <button
            type="button"
            disabled={!selected || loading}
            onClick={() => selected && onStart(mode, selected)}
            className="ll-btn ll-btn--lamp flex-1 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {copy.action}
          </button>
        </footer>
      </section>
    </div>
  );
};
