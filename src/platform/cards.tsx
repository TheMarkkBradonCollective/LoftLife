import React from 'react';
import {
  ArrowRight,
  Building2,
  DoorOpen,
  Globe2,
  Lock,
  MapPin,
  Sparkles,
  Users,
} from 'lucide-react';
import type { WorldSummary } from '../net/api';
import { useSession } from '../session';
import { usePlatformData } from './data';
import { OPEN_AUTH_EVENT, type GameEntry } from './types';
import { Badge, StatusDot, btnPrimary, btnSecondary, panelClass } from './ui';
import cityImage from '../assets/images/thecity.jpg';
import suiteImage from '../assets/images/suite.jpg';
import communityImage from '../assets/images/community.jpg';
import { AgeStatusBadge } from '../components/AgeStatusBadge';
import { AGE_STATUS_META } from '../../shared/age-status.mjs';

const worldImages: Record<string, string> = {
  club: communityImage,
  venue: communityImage,
  restaurant: communityImage,
  shop: communityImage,
  house: suiteImage,
  apartment: suiteImage,
  hangout: suiteImage,
  park: cityImage,
  neighborhood: cityImage,
};

const ratingBadge = (rating?: string | null) => {
  if (rating !== '18+' && rating !== '21+') return null;
  const meta = AGE_STATUS_META[rating];
  return {
    status: meta.id,
    label: meta.label,
    color: meta.color,
    canAccess18: meta.canAccess18,
    canAccess21: meta.canAccess21,
  };
};

const ACCESS_LABEL: Record<WorldSummary['access'], string> = {
  public: 'Public',
  friends: 'Friends only',
  invite: 'Invite only',
  collab: 'Collaborators',
  private: 'Private',
};

const ACCESS_REQUIREMENT: Record<WorldSummary['access'], string> = {
  public: 'Open to everyone',
  friends: 'Requires friendship with the owner',
  invite: 'Requires an invitation from the owner',
  collab: 'Requires an invitation or build rights',
  private: 'Owner only',
};

export function CityEntryCard({
  onEnter,
  compact = false,
}: {
  onEnter: (entry: GameEntry) => void;
  compact?: boolean;
}) {
  const session = useSession();
  const data = usePlatformData();
  const online = session.status === 'online';
  const status = !online
    ? { label: 'Offline', tone: 'slate' as const }
    : data.presenceError
    ? { label: 'Status unavailable', tone: 'amber' as const }
    : data.presenceLoading && !data.presence
    ? { label: 'Checking server…', tone: 'slate' as const }
    : { label: 'Server online', tone: 'green' as const };
  const headroom = Math.max(0, data.cityCapacity - data.presenceCount);

  return (
    <section
      className={`relative overflow-hidden rounded-3xl border border-[var(--ll-lamp)]/25 bg-[var(--ll-panel)] ${
        compact ? '' : 'shadow-[0_24px_80px_rgba(0,0,0,0.55)]'
      }`}
    >
      <img
        src={cityImage}
        alt="TheCity street grid with the LoftLife Meridian"
        className="absolute inset-0 h-full w-full object-cover opacity-45"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#050a06] via-[var(--ll-lamp-ink)]/92 to-[var(--ll-lamp-ink)]/30" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(244, 114, 182,0.16),transparent_45%)]" />

      <div className={`relative ${compact ? 'p-5 sm:p-6' : 'p-5 sm:p-8 lg:p-10'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Hotel experience · Open now</Badge>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-xs font-semibold text-slate-200">
            <StatusDot tone={status.tone} />
            {status.label}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-2.5 py-1 text-xs font-semibold text-slate-300">
            TheCity under development
          </span>
        </div>

        <h1
          className={`mt-3 font-display font-bold uppercase leading-[0.95] tracking-tight text-white ${
            compact ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-5xl lg:text-6xl'
          }`}
        >
          The Grand <span className="text-[var(--ll-lamp)]">Hotel</span>
        </h1>
        <p className={`mt-2 max-w-lg leading-relaxed text-slate-300 ${compact ? 'text-xs' : 'text-sm'}`}>
          LoftLife&apos;s city-resort social experience: the Meridian arrival hall, the gaming
          floor, the cafeteria, the boutique, the spa, resident suite floors and the rooftop
          pool, with everyone who happens to be around. TheCity returns in a future release.
        </p>

        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-slate-200">
            <Users className="h-3.5 w-3.5 text-[var(--ll-lamp)]" />
            {data.presence ? `${data.presenceCount} player${data.presenceCount === 1 ? '' : 's'} online` : 'Players —'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-slate-200">
            <Globe2 className="h-3.5 w-3.5 text-[var(--ll-lamp)]" />
            {data.cityCapacity
              ? `${headroom} of ${data.cityCapacity} slots free`
              : 'Capacity —'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/35 px-2.5 py-1.5 text-slate-200">
            <MapPin className="h-3.5 w-3.5 text-[var(--ll-lamp)]" />
            Casino, food court and boutique
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (online) onEnter({ kind: 'city' });
              else window.dispatchEvent(new Event(OPEN_AUTH_EVENT));
            }}
            className={`${btnPrimary} px-5 py-3 text-sm tracking-wide`}
          >
            <DoorOpen className="h-4 w-4" />
            {online ? 'ENTER THE MERIDIAN' : 'Sign in to check in'}
          </button>
          <span className="text-xs text-slate-400">
            {online
              ? 'Your platform stays here — leave the hotel any time and come back to your dashboard.'
              : 'The platform dashboard is available in offline mode; online play needs an account.'}
          </span>
        </div>
      </div>
    </section>
  );
}

export function WorldCard({
  world,
  onEnter,
  featured = false,
}: {
  world: WorldSummary;
  onEnter: (entry: GameEntry) => void;
  featured?: boolean;
}) {
  const image = worldImages[world.kind] ?? suiteImage;
  const enterable = world.canEnter;
  return (
    <article
      className={`group overflow-hidden rounded-2xl border border-white/8 bg-[var(--ll-panel)] transition-colors hover:border-[var(--ll-lamp)]/35 ${
        featured ? 'sm:col-span-2 sm:flex' : ''
      }`}
    >
      <div className={`relative overflow-hidden ${featured ? 'sm:w-1/2' : ''}`}>
        <img
          src={image}
          alt={`${world.name} preview`}
          className={`h-36 w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-[1.03] ${
            featured ? 'sm:h-full sm:min-h-[190px]' : ''
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--ll-panel)] via-transparent to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={world.access === 'public' ? 'green' : world.access === 'friends' ? 'sky' : 'amber'}>
              {ACCESS_LABEL[world.access]}
            </Badge>
            {world.ageRequired && <AgeStatusBadge age={ratingBadge(world.ageRequired)} size="xs" />}
          </div>
          {!world.published && <Badge tone="slate">Unpublished</Badge>}
        </div>
      </div>

      <div className={`flex flex-col gap-2 p-4 ${featured ? 'sm:w-1/2 sm:justify-center' : ''}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-display text-base font-semibold text-white">{world.name}</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              by <span className="text-slate-300">@{world.ownerHandle}</span> ·{' '}
              {world.kind.replace(/^\w/, (letter) => letter.toUpperCase())}
            </p>
          </div>
          <span className="shrink-0 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs font-mono-tabular text-slate-400">
            {world.maxVisitors} max
          </span>
        </div>

        <p className="line-clamp-2 text-xs leading-relaxed text-slate-400">
          {world.description || 'No description yet.'}
        </p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            {enterable ? <Users className="h-3.5 w-3.5 text-[var(--ll-lamp)]" /> : <Lock className="h-3.5 w-3.5" />}
            {!enterable && world.ageRequired
              ? `${world.ageRequired} venue · age verification required`
              : ACCESS_REQUIREMENT[world.access]}
          </span>
          <button
            type="button"
            disabled={!enterable}
            onClick={() => enterable && onEnter({ kind: 'world', worldId: world.id })}
            className={enterable ? btnSecondary : `${btnSecondary} opacity-50`}
            title={enterable ? `Enter ${world.name}` : ACCESS_REQUIREMENT[world.access]}
          >
            {enterable ? 'Enter' : 'Access required'}
            {enterable && <ArrowRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </article>
  );
}

export function LoftSummaryCard({
  onEnter,
  onManage,
}: {
  onEnter: (entry: GameEntry) => void;
  onManage: () => void;
}) {
  const session = useSession();
  const suite = session.suite;
  return (
    <div className={`overflow-hidden ${panelClass}`}>
      <div className="relative h-28">
        <img src={suiteImage} alt="A furnished LoftLife suite" className="h-full w-full object-cover opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--ll-panel)] to-transparent" />
        <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--ll-lamp)]/70">
              My Loft
            </div>
            <div className="font-display text-lg font-semibold text-white">
              {suite?.name ?? 'Your private suite'}
            </div>
          </div>
          <Badge tone={suite?.isPublic ? 'green' : 'slate'}>
            {suite?.isPublic ? 'Visitors welcome' : 'Private'}
          </Badge>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap gap-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1 rounded-md bg-black/30 px-2 py-1">
            <Building2 className="h-3 w-3 text-[var(--ll-lamp)]" />
            {suite ? `Suite ${suite.number} · Floor ${suite.floor}` : 'Suite data unavailable'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-black/30 px-2 py-1">
            <Sparkles className="h-3 w-3 text-[var(--ll-lamp)]" />
            {suite ? `${suite.items.length} furniture items` : '—'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onEnter({ kind: 'suite' })} className={btnPrimary}>
            <DoorOpen className="h-4 w-4" />
            Enter My Loft
          </button>
          <button type="button" onClick={onManage} className={btnSecondary}>
            Manage
          </button>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          Your suite is always available, whether or not you are in TheCity. Room editing opens
          inside the suite.
        </p>
      </div>
    </div>
  );
}
