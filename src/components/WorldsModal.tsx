import React, { useCallback, useEffect, useState } from 'react';
import { DoorOpen, Globe2, Hammer, Loader2, Lock, Plus, Trash2, UserPlus } from 'lucide-react';
import {
  api,
  ApiError,
  type WorldAccess,
  type WorldFoundationId,
  type WorldKind,
  type WorldRole,
  type WorldStatus,
  type WorldSummary,
} from '../net/api';
import { MOBILE_GAMEPLAY_MESSAGE } from '../../shared/device-platform.mjs';
import { useSession } from '../session';
import { Dialog, Segmented } from '../hud/primitives';
import { AgeStatusBadge } from './AgeStatusBadge';
import { AGE_STATUS_META } from '../../shared/age-status.mjs';

const KINDS: WorldKind[] = [
  'hangout',
  'house',
  'apartment',
  'club',
  'restaurant',
  'shop',
  'park',
  'venue',
  'neighborhood',
];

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

const STATUS_LABEL: Record<WorldStatus, string> = {
  live: 'Live',
  available: 'Available',
  offline: 'Offline',
  build_mode: 'Build Mode',
  build_pending: 'Waiting for players to leave',
  maintenance: 'Maintenance',
};

const ROLE_LABEL: Record<Exclude<WorldRole, 'owner'>, string> = {
  co_owner: 'Co-Owner',
  moderator: 'Moderator',
  builder: 'Builder',
  member: 'Member',
};

const ACCESS_LABEL: Record<WorldAccess, string> = {
  public: 'Public',
  private: 'Private',
  invite: 'Invite only',
  friends: 'Friends only',
  collab: 'Collaborative',
};

interface WorldsModalProps {
  open: boolean;
  onClose: () => void;
  onEnter: (worldId: string) => void;
  /** Open the visual city-building studio for a world the player can build in. */
  onOpenStudio?: (worldId: string) => void;
  /** Unsupported runtimes can browse/manage but never launch a world. */
  gameplayAllowed?: boolean;
}

/** Create, publish, share and enter player-owned worlds. */
export const WorldsModal: React.FC<WorldsModalProps> = ({
  open,
  onClose,
  onEnter,
  onOpenStudio,
  gameplayAllowed = true,
}) => {
  const { status, user } = useSession();
  const online = status === 'online';
  const isStaff = user?.role === 'admin';

  const [tab, setTab] = useState<'mine' | 'discover'>('mine');
  const [mine, setMine] = useState<WorldSummary[]>([]);
  const [publicWorlds, setPublicWorlds] = useState<WorldSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<WorldKind>('hangout');
  const [access, setAccess] = useState<WorldAccess>('private');
  const [foundation, setFoundation] = useState<WorldFoundationId>('TG-MapDefault');
  const [foundationOptions, setFoundationOptions] = useState<
    { id: WorldFoundationId; label: string; description: string }[]
  >([
    { id: 'TG-MapDefault', label: 'TG-MapDefault', description: 'Grass and the street/road grid only' },
  ]);
  const [creating, setCreating] = useState(false);
  const [openingOfficial, setOpeningOfficial] = useState(false);

  const [shareTarget, setShareTarget] = useState<Record<string, string>>({});
  const [shareRole, setShareRole] = useState<Record<string, Exclude<WorldRole, 'owner'>>>({});

  const load = useCallback(async () => {
    if (!online) return;
    setLoading(true);
    setError(null);
    try {
      const [own, published] = await Promise.all([
        api.worlds({ mine: true }),
        api.worlds({ q: '' }),
      ]);
      setMine(own);
      setPublicWorlds(published);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load worlds');
    } finally {
      setLoading(false);
    }
  }, [online]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    api
      .foundations()
      .then((result) => {
        setFoundationOptions(result.foundations);
        setFoundation((current) =>
          result.foundations.some((entry) => entry.id === current) ? current : result.default
        );
      })
      .catch(() => undefined);
  }, [open]);

  if (!open) return null;

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!online) {
      setError('Sign in to create worlds.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const world = await api.createWorld({ name: name.trim(), kind, access, foundation });
      setName('');
      const build = await api.requestWorldBuildMode(world.id);
      await load();
      setTab('mine');
      if (build.status === 'build_mode' && gameplayAllowed) onEnter(world.id);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not create world');
    } finally {
      setCreating(false);
    }
  };

  const patch = async (world: WorldSummary, body: Parameters<typeof api.updateWorld>[1]) => {
    setBusyId(world.id);
    setError(null);
    try {
      await api.updateWorld(world.id, body);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not update world');
    } finally {
      setBusyId(null);
    }
  };

  const setStatus = async (world: WorldSummary, status: Extract<WorldStatus, 'live' | 'available' | 'offline'>) => {
    setBusyId(world.id);
    setError(null);
    try {
      await api.setWorldStatus(world.id, status);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not change city status');
    } finally {
      setBusyId(null);
    }
  };

  const requestBuildMode = async (world: WorldSummary) => {
    setBusyId(world.id);
    setError(null);
    try {
      const result = await api.requestWorldBuildMode(world.id);
      await load();
      if (result.status === 'build_mode' && gameplayAllowed) onEnter(world.id);
      else if (result.pending) setError('Build Mode is queued. Current visitors can stay until everyone leaves.');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not enter Build Mode');
    } finally {
      setBusyId(null);
    }
  };

  const openOfficial = async () => {
    setOpeningOfficial(true);
    setError(null);
    try {
      const studio = await api.officialMainCity();
      onOpenStudio?.(studio.world.id);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not open the Main City workspace');
    } finally {
      setOpeningOfficial(false);
    }
  };

  const remove = async (world: WorldSummary) => {
    setBusyId(world.id);
    try {
      await api.deleteWorld(world.id);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not delete world');
    } finally {
      setBusyId(null);
    }
  };

  const share = async (world: WorldSummary, asCollaborator: boolean) => {
    const handle = (shareTarget[world.id] ?? '').trim().replace(/^@/, '');
    if (!handle) return;
    setBusyId(world.id);
    setError(null);
    try {
      if (asCollaborator) await api.addCollaborator(world.id, handle, shareRole[world.id] ?? 'builder');
      else await api.inviteToWorld(world.id, handle);
      setShareTarget((prev) => ({ ...prev, [world.id]: '' }));
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not share world');
    } finally {
      setBusyId(null);
    }
  };

  const list = tab === 'mine' ? mine : publicWorlds;
  const input =
    'min-h-[44px] px-3 rounded-lg bg-white border border-black/10 text-xs text-[var(--ll-ink)] placeholder:text-black/55 focus:outline-none focus:border-[var(--ll-lamp)]';

  return (
    <Dialog
      open
      onClose={onClose}
      variant="paper"
      size="lg"
      title="Worlds"
      eyebrow="Build, publish and visit"
      icon={<Globe2 size={20} />}
      closeLabel="Close worlds"
      testId="worlds-modal"
      className="max-h-[min(86dvh,760px)]"
      bodyClassName="!overflow-hidden !p-0 flex min-h-0 flex-1 flex-col"
    >
      <div className="shrink-0 border-b border-black/8 px-4 py-2.5">
        <Segmented
          label="Worlds view"
          value={tab}
          onChange={(id) => setTab(id as 'mine' | 'discover')}
          options={[
            { id: 'mine', label: 'My worlds' },
            { id: 'discover', label: 'Discover' },
          ]}
        />
      </div>

        {error && (
          <div className="shrink-0 px-4 py-2 text-xs border-b border-red-200 bg-red-50 text-[var(--ll-danger)]">
            {error}
          </div>
        )}

        {!gameplayAllowed && (
          <div className="shrink-0 px-4 py-2.5 text-xs leading-snug border-b border-amber-200 bg-amber-50 text-[var(--ll-warn)] flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-[var(--ll-warn)] shrink-0 mt-0.5" />
            <span>{MOBILE_GAMEPLAY_MESSAGE}</span>
          </div>
        )}

        {tab === 'mine' && isStaff && (
          <div className="shrink-0 px-4 py-2 border-b border-black/8 bg-black/[0.03] flex flex-wrap items-center gap-2">
            <span className="text-xs text-black/60">Official Main City · LoftLife staff workspace</span>
            <button
              type="button"
              onClick={() => void openOfficial()}
              disabled={openingOfficial}
              className="ml-auto min-h-[44px] px-3 rounded-lg bg-[var(--ll-ink)] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
            >
              {openingOfficial ? <Loader2 className="w-3 h-3 animate-spin" /> : <Hammer className="w-3 h-3" />}
              Open Main City studio
            </button>
          </div>
        )}

        {tab === 'mine' && (
          <form onSubmit={create} className="shrink-0 px-4 py-2.5 border-b border-black/8 flex flex-wrap items-center gap-2">
            <input
              className={`${input} flex-1 min-w-[140px]`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="World name"
              maxLength={48}
              required
            />
            <select
              className={input}
              value={kind}
              onChange={(event) => setKind(event.target.value as WorldKind)}
              aria-label="World type"
            >
              {KINDS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <select
              className={input}
              value={access}
              onChange={(event) => setAccess(event.target.value as WorldAccess)}
              aria-label="Who can enter"
            >
              {(Object.keys(ACCESS_LABEL) as WorldAccess[]).map((option) => (
                <option key={option} value={option}>
                  {ACCESS_LABEL[option]}
                </option>
              ))}
            </select>
            <select
              className={input}
              value={foundation}
              onChange={(event) => setFoundation(event.target.value as WorldFoundationId)}
              aria-label="Map foundation"
              title="Map foundation"
            >
              {foundationOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={creating || !online}
              className="min-h-[44px] px-3 rounded-lg bg-[var(--ll-ink)] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
            >
              {creating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Create
            </button>
          </form>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto space-y-2 p-3">
          {loading && list.length === 0 && (
            <p className="text-xs text-black/55 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
            </p>
          )}
          {!loading && list.length === 0 && (
            <p className="text-xs text-black/55">
              {tab === 'mine'
                ? 'You have not built a world yet. Create one above — it opens straight into build mode.'
                : 'No Live cities yet. Be the first to make a city Live.'}
            </p>
          )}

          {list.map((world) => (
            <div key={world.id} className="rounded-xl border border-black/10 bg-black/[0.03] p-3">
              <div className="flex items-start gap-2 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--ll-ink)] truncate">{world.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-black/[0.05] text-xs uppercase tracking-wide text-[var(--ll-ink)]/75">
                      {world.kind}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-xs flex items-center gap-0.5 ${
                        world.status === 'live'
                          ? 'bg-[var(--ll-lamp)]/15 text-[var(--ll-ok)]'
                          : 'bg-black/[0.05] text-[var(--ll-ink)]/75'
                      }`}
                    >
                      {world.status === 'live' ? <Globe2 className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                      {STATUS_LABEL[world.status]}
                    </span>
                    <span className="text-xs text-black/55">{ACCESS_LABEL[world.access]}</span>
                    {world.ageRequired && <AgeStatusBadge age={ratingBadge(world.ageRequired)} size="xs" />}
                  </div>
                  <div className="text-xs text-black/55 mt-0.5">
                    by @{world.ownerHandle}
                    {world.role ? ` · ${world.role === 'owner' ? 'Owner' : ROLE_LABEL[world.role as Exclude<WorldRole, 'owner'>]}` : ' · Visitor'}
                  </div>
                </div>

                <div className="ml-auto flex items-center gap-1.5">
                  {!world.canEnter && world.ageRequired && (
                    <span className="rounded-lg border border-amber-500/30 bg-amber-400/10 px-2 py-1 text-xs font-semibold text-amber-800">
                      {world.ageRequired} · verification required
                    </span>
                  )}
                  {gameplayAllowed && world.canEnter && (
                    <button
                      type="button"
                      onClick={() => onEnter(world.id)}
                      className="min-h-[44px] px-3 rounded-lg bg-[var(--ll-ink)] text-white text-xs font-bold flex items-center gap-1 hover:bg-[var(--ll-ink)]/90"
                    >
                      <DoorOpen className="w-3.5 h-3.5" /> {world.status === 'build_mode' ? 'Build' : world.canManageStatus && world.status !== 'live' ? 'Enter to Go Live' : 'Enter'}
                    </button>
                  )}
                  {onOpenStudio && (world.canBuild || world.canManageStatus || world.canEdit) && (
                    <button
                      type="button"
                      onClick={() => onOpenStudio(world.id)}
                      className="min-h-[44px] px-3 rounded-lg bg-[var(--ll-lamp)]/15 border border-[var(--ll-lamp)]/40 text-[var(--ll-ok)] text-xs font-semibold flex items-center gap-1"
                    >
                      <Hammer className="w-3 h-3" /> City studio
                    </button>
                  )}
                  {world.canManageStatus && (
                    <>
                      {world.status !== 'available' && (
                        <button type="button" onClick={() => setStatus(world, 'available')} disabled={busyId === world.id}
                          className="min-h-[44px] px-3 rounded-lg border border-black/10 text-xs text-[var(--ll-ink)]/85 disabled:opacity-50">Set Available</button>
                      )}
                      {!['offline','build_mode','build_pending','maintenance'].includes(world.status) && (
                        <button type="button" onClick={() => setStatus(world, 'offline')} disabled={busyId === world.id}
                          className="min-h-[44px] px-3 rounded-lg border border-black/10 text-xs text-[var(--ll-ink)]/85 disabled:opacity-50">Set Offline</button>
                      )}
                    </>
                  )}
                  {world.canBuild && world.status === 'offline' && (
                    <button type="button" onClick={() => requestBuildMode(world)} disabled={busyId === world.id}
                      className="min-h-[44px] px-3 rounded-lg border border-black/10 text-xs text-[var(--ll-ink)]/85 disabled:opacity-50">Build Mode</button>
                  )}
                  {world.status === 'build_pending' && (
                    <span className="text-xs text-[var(--ll-warn)]">Waiting for current visitors to leave</span>
                  )}
                  {world.canManageStatus && (
                    <>
                      <select
                        value={world.access}
                        onChange={(event) =>
                          patch(world, { access: event.target.value as WorldAccess })
                        }
                        disabled={busyId === world.id}
                        aria-label="Access mode"
                        className="min-h-[44px] bg-white border border-black/10 rounded px-2 text-xs text-[var(--ll-ink)]/85"
                      >
                        {(Object.keys(ACCESS_LABEL) as WorldAccess[]).map((option) => (
                          <option key={option} value={option}>
                            {ACCESS_LABEL[option]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => remove(world)}
                        disabled={busyId === world.id}
                        aria-label={`Delete ${world.name}`}
                        className="min-h-[44px] min-w-[44px] rounded-lg text-[var(--ll-danger)] hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {world.canManageStatus && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <input
                    className={`${input} flex-1 min-w-[120px]`}
                    value={shareTarget[world.id] ?? ''}
                    onChange={(event) =>
                      setShareTarget((prev) => ({ ...prev, [world.id]: event.target.value }))
                    }
                    placeholder="@handle"
                  />
                  <button
                    type="button"
                    onClick={() => share(world, false)}
                    disabled={busyId === world.id}
                    className="min-h-[44px] px-3 rounded-lg border border-black/10 text-xs text-[var(--ll-ink)]/85 hover:bg-black/[0.05] flex items-center gap-1"
                  >
                    <UserPlus className="w-3 h-3" /> Invite
                  </button>
                  <select
                    value={shareRole[world.id] ?? 'builder'}
                    onChange={(event) => setShareRole(prev => ({...prev,[world.id]:event.target.value as Exclude<WorldRole,'owner'>}))}
                    disabled={busyId === world.id}
                    aria-label="City role"
                    className="min-h-[44px] bg-white border border-black/10 rounded px-2 text-xs text-[var(--ll-ink)]/85"
                  >
                    {(Object.keys(ROLE_LABEL) as Exclude<WorldRole,'owner'>[]).map(role => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => share(world, true)}
                    disabled={busyId === world.id}
                    className="min-h-[44px] px-3 rounded-lg border border-black/10 text-xs text-[var(--ll-ink)]/85 hover:bg-black/[0.05]"
                  >
                    Assign role
                  </button>
                  {world.collaborators && world.collaborators.length > 0 && (
                    <span className="text-xs text-black/55">
                      {world.collaborators.map((entry) => `@${entry.handle} (${ROLE_LABEL[entry.role]})`).join(', ')}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
    </Dialog>
  );
};
