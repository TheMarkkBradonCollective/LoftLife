import React from 'react';
import { Droplet, Heart, Utensils, Zap } from 'lucide-react';
import type { VitalsDisplay } from '../game/vitals';

interface VitalsHudProps {
  display: VitalsDisplay;
  /** Phones drop the word labels and keep the bar + value. */
  compact?: boolean;
  accent: string;
}

interface VitalsRow {
  id: 'health' | 'stamina' | 'hunger' | 'thirst';
  label: string;
  short: string;
  icon: React.ReactNode;
  tone: string;
}

const ROWS: VitalsRow[] = [
  {
    id: 'health',
    label: 'Health',
    short: 'HP',
    icon: <Heart className="ll-vitals__icon" aria-hidden="true" />,
    tone: '#fb7185',
  },
  {
    id: 'stamina',
    label: 'Stamina',
    short: 'ST',
    icon: <Zap className="ll-vitals__icon" aria-hidden="true" />,
    tone: '#fbbf24',
  },
  {
    id: 'hunger',
    label: 'Hunger',
    short: 'FD',
    icon: <Utensils className="ll-vitals__icon" aria-hidden="true" />,
    tone: '#f59e0b',
  },
  {
    id: 'thirst',
    label: 'Thirst',
    short: 'H2O',
    icon: <Droplet className="ll-vitals__icon" aria-hidden="true" />,
    tone: '#38bdf8',
  },
];

/**
 * Player vitals: four thin bars in one compact rectangular panel.
 *
 * Values are projections of the live player vitals store, so all four bars
 * move with the real player state: stamina follows sprinting, hunger and thirst
 * follow time and exertion, and dining anchors restore them.
 */
export const VitalsHud: React.FC<VitalsHudProps> = ({ display, compact = false, accent }) => (
  <section
    className="ll-hud-panel ll-vitals"
    data-hud="vitals"
    aria-label="Player vitals"
    style={{ ['--ll-accent' as string]: accent } as React.CSSProperties}
  >
    {ROWS.map((row) => {
      const entry = display[row.id];
      return (
        <div className="ll-vitals__row" data-kind={row.id} key={row.id}>
          {row.icon}
          <span className="ll-vitals__label">{compact ? row.short : row.label}</span>
          <span
            className="ll-vitals__track"
            role="meter"
            aria-label={entry.label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={entry.value}
          >
            <span
              className="ll-vitals__fill"
              style={{ width: `${Math.max(entry.percent, entry.value > 0 ? 2 : 0)}%`, background: row.tone }}
            />
          </span>
          <span className="ll-vitals__value">{entry.value}</span>
        </div>
      );
    })}
  </section>
);
