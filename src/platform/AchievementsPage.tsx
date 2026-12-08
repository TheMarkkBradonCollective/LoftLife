import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { ApiError, api, type AchievementProgress, type IdentityStats } from '../net/api';
import { useSession } from '../session';
import { timeAgo } from './format';
import type { PlatformPage } from './types';
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  SectionHeader,
  btnGhost,
  btnSecondary,
  panelClass,
} from './ui';

const ACHIEVEMENT_COLOR = '#FACC15';

const errorOf = (error: unknown) =>
  error instanceof ApiError ? error.message : (error as Error)?.message ?? 'Something went wrong';

const CATEGORY_ORDER = ['Housing', 'Social', 'Activity', 'Reputation', 'Creative', 'Economy', 'Identity'];

/** One achievement with its stage ladder, progress and real metric. */
function AchievementCard({ entry }: { entry: AchievementProgress }) {
  const nextLabel =
    entry.next === null
      ? 'All stages unlocked'
      : `${Math.max(0, entry.next - entry.value).toLocaleString()} to ${entry.stages[entry.stage] ?? 'next stage'}`;
  return (
    <article
      className={`${panelClass} flex min-w-0 flex-col p-4`}
      aria-label={`${entry.name} achievement`}
    >
      <div className="flex items-start gap-2.5">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ background: `${ACHIEVEMENT_COLOR}18`, color: ACHIEVEMENT_COLOR }}
        >
          <Trophy className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate font-display text-sm font-semibold text-white">{entry.name}</h3>
            <Badge tone={entry.awardedStage > 0 ? 'amber' : 'slate'}>
              {entry.awardedStage}/{entry.maxStage}
            </Badge>
          </div>
          <p className="mt-0.5 text-[11px] uppercase tracking-wide text-slate-500">{entry.category}</p>
        </div>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-400">{entry.description}</p>

      <div className="mt-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="font-mono-tabular text-slate-300">
            {entry.value.toLocaleString()} / {entry.next?.toLocaleString() ?? entry.thresholds.at(-1)?.toLocaleString()}
          </span>
          <span>{nextLabel}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
          <div
            className="h-full rounded-full transition-[width]"
            style={{
              width: `${Math.round(Math.min(1, Math.max(0, entry.progress)) * 100)}%`,
              background: ACHIEVEMENT_COLOR,
            }}
          />
        </div>
      </div>

      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {entry.stages.map((stage, index) => {
          const unlocked = index < entry.awardedStage;
          return (
            <li
              key={stage}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                unlocked
                  ? 'border-[#FACC15]/40 bg-[#FACC15]/12 text-[#fde68a]'
                  : 'border-white/8 bg-black/20 text-slate-500'
              }`}
              title={`Stage ${index + 1} · ${entry.thresholds[index].toLocaleString()}`}
            >
              {unlocked && <Check className="h-3 w-3" />}
              {stage}
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export function AchievementsPage({ onNavigate }: { onNavigate: (page: PlatformPage) => void }) {
  const session = useSession();
  const online = session.status === 'online';
  const [progress, setProgress] = useState<AchievementProgress[]>([]);
  const [recent, setRecent] = useState<Array<{ id: string; name: string; label: string; awardedAt: number }>>([]);
  const [summary, setSummary] = useState<{ unlocked: number; total: number; definitions: number } | null>(null);
  const [verified, setVerified] = useState(false);
  const [stats, setStats] = useState<IdentityStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!online) {
      setProgress([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = await api.achievements();
      setProgress(payload.progress ?? []);
      setRecent(payload.recent ?? []);
      setSummary({ unlocked: payload.unlocked, total: payload.total, definitions: payload.definitions });
      setVerified(Boolean(payload.verified?.verified));
      setStats(payload.stats ?? null);
    } catch (caught) {
      setError(errorOf(caught));
    } finally {
      setLoading(false);
    }
  }, [online]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => {
    const byCategory = new Map<string, AchievementProgress[]>();
    for (const entry of progress) {
      const list = byCategory.get(entry.category) ?? [];
      list.push(entry);
      byCategory.set(entry.category, list);
    }
    return [...byCategory.entries()].sort(
      ([left], [right]) => CATEGORY_ORDER.indexOf(left) - CATEGORY_ORDER.indexOf(right)
    );
  }, [progress]);

  return (
    <div className="space-y-5">
      {error && <ErrorState message={error} onRetry={() => void load()} />}

      <section className={`${panelClass} overflow-hidden`}>
        <div className="relative border-b border-white/8 bg-[radial-gradient(circle_at_18%_0%,rgba(250,204,21,0.16),transparent_55%),radial-gradient(circle_at_82%_0%,rgba(167,139,250,0.16),transparent_55%),#0a100c] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: `${ACHIEVEMENT_COLOR}cc` }}>
                Milestones
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-white">Achievements</h1>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-400">
                Every achievement is awarded by the server from real activity. Stages unlock as your
                metric passes each threshold — no achievement can be bought or claimed by hand.
              </p>
            </div>
            {verified && (
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-bold uppercase tracking-wide"
                style={{ borderColor: '#22C55E55', background: '#22C55E14', color: '#bbf7d0' }}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified account
              </span>
            )}
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white/8 bg-black/25 p-3">
              <div className="text-[11px] uppercase tracking-wide text-slate-500">Stages unlocked</div>
              <div className="font-mono-tabular text-lg font-bold text-white">
                {summary ? `${summary.unlocked} / ${summary.total}` : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-black/25 p-3">
              <div className="text-[11px] uppercase tracking-wide text-slate-500">Achievements</div>
              <div className="font-mono-tabular text-lg font-bold text-white">
                {summary?.definitions ?? progress.length}
              </div>
            </div>
            <div className="rounded-xl border border-white/8 bg-black/25 p-3">
              <div className="text-[11px] uppercase tracking-wide text-slate-500">AURA from milestones</div>
              <div className="font-mono-tabular text-lg font-bold" style={{ color: '#A78BFA' }}>
                {stats ? stats.aura.toLocaleString() : '—'}
              </div>
            </div>
          </div>
        </div>

        {recent.length > 0 && (
          <div className="p-4">
            <SectionHeader eyebrow="Latest" title="Recently unlocked" />
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {recent.slice(0, 6).map((award) => (
                <li
                  key={`${award.id}-${award.awardedAt}`}
                  className="flex items-center gap-2 rounded-lg border border-white/8 bg-black/20 px-2.5 py-2"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: ACHIEVEMENT_COLOR }} />
                  <span className="min-w-0 flex-1 truncate text-xs text-slate-200">
                    {award.name}
                    {award.label ? ` · ${award.label}` : ''}
                  </span>
                  <span className="text-[11px] text-slate-500">{timeAgo(award.awardedAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {!online ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="Sign in to see your achievements"
          description="Achievement progress is stored on your account and follows you across devices."
          action={
            <button type="button" onClick={() => onNavigate('home')} className={btnSecondary}>
              Back home
            </button>
          }
        />
      ) : loading && progress.length === 0 ? (
        <LoadingState label="Loading achievement progress…" />
      ) : progress.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-6 w-6" />}
          title="No achievements are available"
          description="The server has no achievement definitions to report for this account yet."
          action={
            <button type="button" onClick={() => void load()} className={btnGhost}>
              <Loader2 className="h-3.5 w-3.5" />
              Check again
            </button>
          }
        />
      ) : (
        groups.map(([category, entries]) => (
          <section key={category} className="space-y-3">
            <SectionHeader
              eyebrow={category}
              title={`${entries.filter((entry) => entry.awardedStage > 0).length} of ${entries.length} started`}
            />
            <div className="grid gap-3 md:grid-cols-2">
              {entries.map((entry) => (
                <AchievementCard key={entry.id} entry={entry} />
              ))}
            </div>
          </section>
        ))
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onNavigate('profile')} className={btnSecondary}>
          Back to profile
        </button>
        <button type="button" onClick={() => void load()} className={btnGhost}>
          Refresh progress
        </button>
      </div>
    </div>
  );
}
