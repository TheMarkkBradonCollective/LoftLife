/**
 * Official age-status badge: MINOR (yellow), 18+ (orange), 21+ (blue).
 *
 * The badge is a visual indicator only; every permission is enforced by the
 * server. It renders the server's label and colour so the UI can never invent
 * a status or use the retired red/green design.
 */
import React from 'react';
import { ShieldCheck, ShieldQuestion, UserRoundCheck } from 'lucide-react';
import { AGE_STATUS_META, AGE_MINOR } from '../../shared/age-status.mjs';
import type { AgeBadge } from '../net/api';

const ICONS: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  minor: ShieldQuestion,
  '18+': UserRoundCheck,
  '21+': ShieldCheck,
};

/** Turn a venue/event rating into the badge shape, or null for all-ages. */
export function ageBadgeForRating(rating?: string | null): AgeBadge | null {
  if (rating !== '18+' && rating !== '21+') return null;
  const meta = AGE_STATUS_META[rating];
  return {
    status: meta.id,
    label: meta.label,
    color: meta.color,
    canAccess18: meta.canAccess18,
    canAccess21: meta.canAccess21,
  };
}

export function AgeStatusBadge({
  age,
  size = 'sm',
  showDescription = false,
  className = '',
}: {
  age?: AgeBadge | null;
  size?: 'xs' | 'sm' | 'md';
  showDescription?: boolean;
  className?: string;
}) {
  const meta = AGE_STATUS_META[age?.status ?? AGE_MINOR] ?? AGE_STATUS_META[AGE_MINOR];
  const label = age?.label ?? meta.label;
  const color = age?.color ?? meta.color;
  const Icon = ICONS[age?.status ?? AGE_MINOR] ?? ShieldQuestion;
  const padding = size === 'xs' ? 'px-1.5 py-0.5 text-xs' : size === 'md' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-xs';
  const iconSize = size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3';

  const badge = (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-bold uppercase tracking-wide ${padding} ${className}`}
      style={{ color, borderColor: `${color}66`, background: `${color}18` }}
      title={`Age status: ${label}`}
      aria-label={`Age status: ${label}`}
    >
      <Icon className={iconSize} style={{ color }} aria-hidden />
      {label}
    </span>
  );

  if (!showDescription) return badge;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {badge}
      <span className="text-xs text-slate-400">{meta.description}</span>
    </span>
  );
}

/** Compact tone for inline use where a full pill would crowd a row. */
export function AgeStatusDot({ age }: { age?: AgeBadge | null }) {
  const color = age?.color ?? AGE_STATUS_META[AGE_MINOR].color;
  const label = age?.label ?? AGE_STATUS_META[AGE_MINOR].label;
  return (
    <span
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ background: color }}
      title={`Age status: ${label}`}
      aria-label={`Age status: ${label}`}
    />
  );
}
