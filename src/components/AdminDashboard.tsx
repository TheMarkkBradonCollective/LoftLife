import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, BadgeCheck, Building2, Check, ChevronRight, Coins, Crown, FileText, Gavel, Gift,
  KeyRound, Loader2, Megaphone, MessageSquare, Package, RefreshCw, Search, Shield, ShieldCheck, Undo2,
  UserCog, Users, X,
} from 'lucide-react';
import {
  api, ApiError,
  type AdminAnnouncement, type AdminAppeal, type AdminAssetConsole, type AdminBuildings,
  type AdminConsoleData, type AdminPermissionMatrix, type AdminPlayerRecord, type AdminRoomAccess,
  type AdminSupportDetail, type AdminSupportRequest, type LoftStaffRole,
} from '../net/api';
import { Dialog, HudIconButton } from '../hud/primitives';
import { CurrencyChip, TongbaoCoin, YuanziNote } from './CurrencyArt';
import { AgeStatusBadge } from './AgeStatusBadge';

type Tab =
  | 'overview' | 'staff' | 'players' | 'buildings' | 'rooms' | 'moderation' | 'appeals' | 'support'
  | 'announcements' | 'economy' | 'verification' | 'audit' | 'permissions' | 'assets';
type EconomyPlayer = Awaited<ReturnType<typeof api.adminEconomyPlayers>>[number];
type EconomySnapshot = Awaited<ReturnType<typeof api.adminEconomyPlayer>>;
type EconomyHistoryEntry = EconomySnapshot['history'][number] & { currency?: string; currencyLabel?: string };
type VerifyRequest = Awaited<ReturnType<typeof api.adminVerificationQueue>>['requests'][number];
type AdminBankBalances = { accountNumber?: string; balances?: { yuanzi: number; tongbao: number }; retainedMarks?: number };
/** The server includes the player's TG-Bank snapshot; the shared type predates it. */
const bankOf = (snapshot: EconomySnapshot | null): AdminBankBalances =>
  ((snapshot as (EconomySnapshot & { bank?: AdminBankBalances }) | null)?.bank ?? {});

const ROLE_LABEL: Record<string, string> = {
  founder: 'Founder', director: 'Director', management: 'Management',
  administrator: 'Administrator', moderator: 'Moderator', support: 'Support',
  city_creator: 'City Creator', member: 'Member',
};
const ASSIGNABLE: Exclude<LoftStaffRole, 'founder'>[] = ['director', 'management', 'administrator', 'moderator', 'support'];
const DEPARTMENTS = ['development', 'community', 'operations', 'marketing', 'finance', 'player-support', 'executive'];
const dateLabel = (value: number | null | undefined) => value ? new Date(value).toLocaleString() : '—';
const swatch = (color: string) => ({ backgroundColor: `#${color}` });

export const AdminDashboard: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<AdminConsoleData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');

  const [staffHandle, setStaffHandle] = useState('');
  const [staffRole, setStaffRole] = useState<Exclude<LoftStaffRole, 'founder'>>('support');
  const [departments, setDepartments] = useState<string[]>(['player-support']);

  const [selectedPlayer, setSelectedPlayer] = useState<AdminPlayerRecord | null>(null);
  const [modKind, setModKind] = useState<'warning' | 'restriction' | 'suspension' | 'escalation' | 'note'>('warning');
  const [modReason, setModReason] = useState('');
  const [modDetails, setModDetails] = useState('');
  const [modHours, setModHours] = useState('24');

  const [appeals, setAppeals] = useState<AdminAppeal[] | null>(null);
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});

  const [supportStatus, setSupportStatus] = useState('open');
  const [support, setSupport] = useState<AdminSupportRequest[] | null>(null);
  const [supportDetail, setSupportDetail] = useState<AdminSupportDetail | null>(null);
  const [supportNote, setSupportNote] = useState('');
  const [newSupport, setNewSupport] = useState({ handle: '', category: 'general', subject: '', body: '' });

  const [announcements, setAnnouncements] = useState<AdminAnnouncement[] | null>(null);
  const [announcement, setAnnouncement] = useState({ title: '', body: '', severity: 'info' as 'info' | 'warning' | 'critical' });

  const [rooms, setRooms] = useState<AdminRoomAccess[] | null>(null);
  const [buildings, setBuildings] = useState<AdminBuildings | null>(null);
  const [roomDraft, setRoomDraft] = useState({ roomId: '', roomKind: 'suite' as 'suite' | 'world', handle: '', accessLevel: 'view' as 'view' | 'enter' | 'manage', reason: '' });

  const [matrix, setMatrix] = useState<AdminPermissionMatrix | null>(null);

  const [assetConsole, setAssetConsole] = useState<AdminAssetConsole | null>(null);
  const [assetQuery, setAssetQuery] = useState('');
  const [assetStatus, setAssetStatus] = useState<'all' | 'available' | 'retired'>('all');
  const [economyQuery, setEconomyQuery] = useState('');
  const [economyPlayers, setEconomyPlayers] = useState<EconomyPlayer[]>([]);
  const [economyPlayer, setEconomyPlayer] = useState<EconomySnapshot | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [grantItem, setGrantItem] = useState('');
  const [grantQty, setGrantQty] = useState('1');
  const [adjustCurrency, setAdjustCurrency] = useState<'yuanzi' | 'tongbao'>('yuanzi');
  const [grantCurrency, setGrantCurrency] = useState<'yuanzi' | 'tongbao'>('yuanzi');
  const [grantAmount, setGrantAmount] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<'pending' | 'verified' | 'rejected'>('pending');
  const [verification, setVerification] = useState<VerifyRequest[] | null>(null);
  const [verificationNotes, setVerificationNotes] = useState<Record<string, string>>({});

  const can = useCallback(
    (permission: string) => Boolean(data?.actor.permissions.includes(permission)),
    [data]
  );

  const load = useCallback(async (search = '') => {
    setLoading(true); setError('');
    try { setData(await api.adminConsole(search)); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : 'Could not load administration data.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(''); }, [load]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(message); await load(query); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : 'The action could not be completed.'); }
    finally { setBusy(false); }
  };

  const lazy = useCallback(async (key: Tab) => {
    setError('');
    try {
      if (key === 'appeals') setAppeals(await api.adminAppeals('open'));
      if (key === 'support') setSupport(await api.adminSupport(supportStatus, ''));
      if (key === 'announcements') setAnnouncements(await api.adminAnnouncements());
      if (key === 'permissions') setMatrix(await api.adminPermissionMatrix());
      if (key === 'rooms') setRooms(await api.adminRoomAccess(''));
      if (key === 'buildings') setBuildings(await api.adminBuildings(''));
      if (key === 'assets') setAssetConsole(await api.adminAssets(assetQuery, assetStatus));
      if (key === 'economy' && !economyPlayers.length) setEconomyPlayers(await api.adminEconomyPlayers(''));
      if (key === 'verification') setVerification((await api.adminVerificationQueue(verificationStatus)).requests);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'That section could not be loaded.');
    }
  }, [supportStatus, assetQuery, assetStatus, economyPlayers.length, verificationStatus]);
  useEffect(() => { void lazy(tab); }, [tab, lazy]);

  const openPlayer = useCallback(async (id: string) => {
    setError('');
    try { setSelectedPlayer(await api.adminPlayer(id)); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : 'Could not load that player.'); }
  }, []);

  const runPlayer = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await action();
      setNotice(message);
      if (selectedPlayer) await openPlayer(selectedPlayer.account.id);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'The action could not be completed.');
    } finally { setBusy(false); }
  };

  const loadSupport = async (id: string) => {
    setError('');
    try { setSupportDetail(await api.adminSupportRequest(id)); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : 'Could not load that request.'); }
  };

  const loadVerification = useCallback(async (status = verificationStatus) => {
    setError('');
    try { setVerification((await api.adminVerificationQueue(status)).requests); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : 'Could not load verification requests.'); }
  }, [verificationStatus]);

  const decideVerification = async (request: VerifyRequest, decision: 'verified' | 'rejected' | 'revoked') => {
    setBusy(true); setError(''); setNotice('');
    try {
      await api.adminReviewVerification(request.userId, decision, verificationNotes[request.userId] ?? '');
      setVerification((await api.adminVerificationQueue(verificationStatus)).requests);
      setNotice(
        decision === 'verified'
          ? `@${request.handle} is now VERIFIED.`
          : decision === 'revoked'
          ? `Verification revoked for @${request.handle}; the account is MINOR.`
          : `Verification declined for @${request.handle}.`
      );
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'That verification decision could not be recorded.');
    } finally { setBusy(false); }
  };

  const tabs = useMemo(() => ([
    { id: 'overview' as Tab, label: 'Overview', icon: <Activity size={16}/>, show: true },
    { id: 'staff' as Tab, label: 'Staff & roles', icon: <UserCog size={16}/>, show: can('view_staff_directory') },
    { id: 'players' as Tab, label: 'Players', icon: <Users size={16}/>, show: can('view_player_profiles') || can('manage_player_accounts') },
    { id: 'buildings' as Tab, label: 'Buildings', icon: <Building2 size={16}/>, show: can('manage_building_access') || can('manage_public_spaces') },
    { id: 'rooms' as Tab, label: 'Room access', icon: <KeyRound size={16}/>, show: can('manage_room_permissions') },
    { id: 'moderation' as Tab, label: 'Moderation', icon: <Shield size={16}/>, show: can('review_reports') || can('moderate_players') },
    { id: 'appeals' as Tab, label: 'Appeals', icon: <Gavel size={16}/>, show: can('review_appeals') },
    { id: 'support' as Tab, label: 'Support', icon: <MessageSquare size={16}/>, show: can('access_support_tools') },
    { id: 'announcements' as Tab, label: 'Announcements', icon: <Megaphone size={16}/>, show: can('manage_announcements') },
    { id: 'economy' as Tab, label: 'Economy', icon: <Coins size={16}/>, show: can('manage_economy') },
    { id: 'verification' as Tab, label: 'Verification', icon: <BadgeCheck size={16}/>, show: can('verify_players') },
    { id: 'audit' as Tab, label: 'Audit logs', icon: <FileText size={16}/>, show: can('view_audit_logs') },
    { id: 'permissions' as Tab, label: 'Permissions', icon: <ShieldCheck size={16}/>, show: can('view_staff_directory') },
    { id: 'assets' as Tab, label: 'Asset library', icon: <Package size={16}/>, show: can('manage_approved_assets') },
  ]).filter((entry) => entry.show), [can]);

  const roleBadge = (role?: string | null) => {
    if (!role) return null;
    const color = data?.staff.find((person) => person.role === role)?.color;
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-xs font-semibold text-slate-200">
        <span className="h-1.5 w-1.5 rounded-full" style={swatch(color ?? '386FC6')} />
        {ROLE_LABEL[role] ?? role}
      </span>
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      variant="plain"
      size="full"
      title="Administration"
      eyebrow="LoftLife · Control Center"
      icon={<Crown size={20} />}
      closeLabel="Close administration"
      testId="admin-dashboard"
      className="h-[100dvh] max-h-[100dvh] sm:h-[calc(100dvh-40px)] sm:!max-h-[calc(100dvh-40px)] sm:!max-w-[1500px]"
      bodyClassName="!overflow-hidden !p-0 flex min-h-0 flex-1 flex-col"
      headerExtra={
        <>
          {data && (
            <span className="hidden items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-xs font-semibold text-slate-200 sm:inline-flex">
              <span className="h-2 w-2 rounded-full" style={swatch(data.actor.color)} />
              {data.actor.displayRole}
            </span>
          )}
          <HudIconButton
            label="Refresh administration"
            icon={<RefreshCw size={17} />}
            theme="dark"
            loading={loading || busy}
            onClick={() => void load(query)}
          />
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-2 sm:w-56 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r sm:p-3" aria-label="Admin sections">
            {tabs.map((item) => (
              <button key={item.id} onClick={() => setTab(item.id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition ${tab === item.id ? 'bg-[var(--ll-lamp)]/12 text-[var(--ll-ok-on-night)]' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
                {item.icon}<span>{item.label}</span>
              </button>
            ))}
            <div className="mt-auto hidden border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-500 sm:block">
              Signed in as <span className="font-semibold text-slate-300">@{data?.actor.handle ?? '—'}</span><br/>Server-enforced permissions
            </div>
          </nav>

          <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {error && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200"><AlertTriangle size={17} className="mt-0.5 shrink-0"/>{error}</div>}
            {notice && <div className="mb-4 flex items-center gap-2 rounded-xl border border-[var(--ll-lamp)]/20 bg-[var(--ll-lamp)]/10 p-3 text-sm text-[var(--ll-ok-on-night)]"><Check size={16}/>{notice}</div>}
            {loading && !data ? <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-400"><Loader2 className="animate-spin" size={18}/>Loading administration…</div> : null}

            {!loading && !data && !error && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-400">This account has no administration access.</p>}

            {data && <>
              {tab === 'overview' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Platform overview</h2><p className="mt-1 text-sm text-slate-400">Signed in as {data.actor.displayRole}. Only the tools your role permits are listed.</p></div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[['Accounts', data.stats.accounts], ['Staff', data.stats.staff], ['Open reports', data.stats.openReports]].map(([label, value]) => (
                    <article key={String(label)} className="rounded-xl border border-white/10 p-4"><p className="text-xs uppercase tracking-widest text-slate-500">{label}</p><p className="mt-1 font-mono-tabular text-2xl font-bold">{value}</p></article>
                  ))}
                </div>
                <article className="rounded-xl border border-white/10 p-4">
                  <h3 className="text-sm font-semibold">Your permissions</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">{data.actor.permissions.map((permission) => <span key={permission} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-slate-300">{permission.replace(/_/g, ' ')}</span>)}{!data.actor.permissions.length && <p className="text-xs text-slate-500">None.</p>}</div>
                </article>
                {data.actor.departments.length > 0 && <p className="text-xs text-slate-500">Departments: {data.actor.departments.join(', ')}</p>}
              </div>}

              {tab === 'staff' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Staff directory & roles</h2><p className="mt-1 text-sm text-slate-400">Founder appointments are protected. Role changes are audited and notify the member.</p></div>
                {can('assign_roles') && <form onSubmit={(event) => { event.preventDefault(); if (!staffHandle.trim()) { setError('Enter a player handle.'); return; } void run(() => api.assignStaffRole({ handle: staffHandle.trim().toLowerCase(), role: staffRole, departments }), 'Staff role updated.'); }} className="space-y-3 rounded-xl border border-white/10 p-4">
                  <p className="text-sm font-semibold">Appoint or change a role</p>
                  <div className="flex flex-wrap gap-2">
                    <input value={staffHandle} onChange={(event) => setStaffHandle(event.target.value)} placeholder="Player handle" className="min-w-[160px] flex-1 rounded-lg border border-white/10 bg-white/[.03] px-3 py-2 text-sm outline-none"/>
                    <select value={staffRole} onChange={(event) => setStaffRole(event.target.value as typeof staffRole)} className="rounded-lg border border-white/10 bg-[var(--ll-panel)] px-3 py-2 text-sm">
                      {ASSIGNABLE.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">{DEPARTMENTS.map((department) => <label key={department} className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs ${departments.includes(department) ? 'border-[var(--ll-lamp)]/40 text-[var(--ll-ok-on-night)]' : 'border-white/10 text-slate-400'}`}><input type="checkbox" className="sr-only" checked={departments.includes(department)} onChange={() => setDepartments((current) => current.includes(department) ? current.filter((item) => item !== department) : [...current, department])}/>{department}</label>)}</div>
                  <button disabled={busy} className="rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs font-semibold text-[var(--ll-ok-on-night)] disabled:opacity-40">Save appointment</button>
                </form>}
                <div className="space-y-2">{data.staff.map((person) => <article key={person.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
                  <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={swatch(person.color ?? '386FC6')}/><div><p className="text-sm font-semibold">{person.displayName} <span className="font-normal text-slate-500">@{person.handle}</span></p><p className="mt-0.5 text-xs text-slate-500">{person.displayRole ?? ROLE_LABEL[person.role]} · {person.departments.join(', ') || 'no department'} · appointed {dateLabel(person.appointedAt)}</p></div></div>
                  {can('assign_roles') && person.role !== 'founder' && <button disabled={busy} onClick={() => { if (window.confirm(`Remove ${person.handle} from the staff team?`)) void run(() => api.removeStaff(person.userId), 'Staff role removed.'); }} className="rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-200 disabled:opacity-40">Remove role</button>}
                </article>)}{!data.staff.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No staff appointments yet.</p>}</div>
              </div>}

              {tab === 'players' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Player accounts</h2><p className="mt-1 text-sm text-slate-400">Search accounts, review moderation history and record an action. Passwords and tokens are never returned.</p></div>
                <form onSubmit={(event) => { event.preventDefault(); void load(query); }} className="flex gap-2"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search username or display name" className="w-full rounded-lg border border-white/10 bg-white/[.03] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[var(--ll-lamp)]/50"/></div><button className="rounded-lg border border-white/10 px-4 text-sm">Search</button></form>
                <div className="space-y-2">{data.players.map((player) => <div key={player.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3"><div><p className="text-sm font-semibold">{player.displayName} <span className="font-normal text-slate-500">@{player.handle}</span></p><p className="mt-1 text-xs text-slate-500">Joined {dateLabel(player.createdAt)}{player.suspendedUntil > Date.now() ? ` · Suspended until ${dateLabel(player.suspendedUntil)}` : ''}</p></div><div className="flex gap-2"><button onClick={() => void openPlayer(player.id)} className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-200">View <ChevronRight size={12}/></button>{can('moderate_players') && player.staffRole === 'player' && (player.suspendedUntil > Date.now() ? <button disabled={busy} onClick={() => void run(() => api.setPlayerSuspension(player.id, 0), 'Account suspension lifted.')} className="rounded-lg border border-[var(--ll-lamp)]/25 px-3 py-2 text-xs text-[var(--ll-ok-on-night)]">Unsuspend</button> : <button disabled={busy} onClick={() => { const value = window.prompt('Suspension duration in hours (1–720):'); if (value !== null) { const hours = Number(value); if (Number.isInteger(hours) && hours >= 1 && hours <= 720) void run(() => api.setPlayerSuspension(player.id, hours), 'Account suspended.'); else setError('Enter a whole number from 1 to 720.'); } }} className="rounded-lg border border-amber-400/20 px-3 py-2 text-xs text-amber-200">Suspend</button>)}</div></div>)}</div>

                {selectedPlayer && <section className="space-y-3 rounded-xl border border-[var(--ll-lamp)]/20 p-4">
                  <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">@{selectedPlayer.account.handle} · {selectedPlayer.account.displayName}</p><p className="mt-1 text-xs text-slate-500">{selectedPlayer.account.email ?? 'email hidden'} · {selectedPlayer.account.displayRole} · joined {dateLabel(selectedPlayer.account.createdAt)}</p></div><button onClick={() => setSelectedPlayer(null)} className="rounded-lg border border-white/10 p-1.5 text-slate-400" aria-label="Close player"><X size={14}/></button></div>

                  {can('moderate_players') && <form onSubmit={(event) => { event.preventDefault(); if (modReason.trim().length < 3) { setError('A reason of at least 3 characters is required.'); return; } if (window.confirm(`Apply ${modKind} to @${selectedPlayer.account.handle}?`)) void runPlayer(() => api.moderatePlayer(selectedPlayer.account.id, { kind: modKind, reason: modReason.trim(), details: modDetails.trim(), hours: modKind === 'suspension' || modKind === 'restriction' ? Number(modHours) : undefined }), 'Moderation action recorded.'); }} className="grid gap-2 rounded-lg border border-white/10 p-3 sm:grid-cols-2">
                    <select value={modKind} onChange={(event) => setModKind(event.target.value as typeof modKind)} className="rounded-lg border border-white/10 bg-[var(--ll-panel)] px-2.5 py-2 text-xs">{(['warning','restriction','suspension','escalation','note'] as const).map((kind) => <option key={kind} value={kind}>{kind}</option>)}</select>
                    <input value={modHours} onChange={(event) => setModHours(event.target.value)} inputMode="numeric" placeholder="Hours (restriction/suspension)" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                    <input value={modReason} onChange={(event) => setModReason(event.target.value)} placeholder="Reason (required, staff-visible)" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs sm:col-span-2"/>
                    <textarea value={modDetails} onChange={(event) => setModDetails(event.target.value)} placeholder="Notes for the record" rows={2} className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs sm:col-span-2"/>
                    <button disabled={busy} className="rounded-lg bg-amber-400/15 px-3 py-2 text-xs font-semibold text-amber-200 disabled:opacity-40">Record action</button>
                  </form>}

                  <div><h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500">Moderation history</h3><div className="mt-2 space-y-1.5">{selectedPlayer.moderation.map((action) => <div key={action.id} className="rounded-lg border border-white/[.06] px-2.5 py-2 text-xs"><span className="font-semibold text-slate-200">{action.kind}</span> · {action.reason} <span className="text-slate-500">· @{action.actor ?? 'system'} · {dateLabel(action.createdAt)}{action.revokedAt ? ' · revoked' : ''}</span>{action.details && <p className="mt-1 text-slate-400">{action.details}</p>}{action.revokedAt === null && (action.kind === 'suspension' || action.kind === 'restriction') && can('moderate_players') && <button disabled={busy} onClick={() => { const reason = window.prompt('Reason for revoking this action:'); if (reason && reason.trim().length >= 3) void runPlayer(() => api.revokeModeration(action.id, reason.trim()), 'Moderation action revoked.'); }} className="mt-1 rounded-md border border-white/10 px-2 py-1 text-xs text-slate-300">Revoke</button>}</div>)}{!selectedPlayer.moderation.length && <p className="text-xs text-slate-500">No moderation actions recorded.</p>}</div></div>

                  {selectedPlayer.reports.length > 0 && <div><h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500">Reports against this player</h3>{selectedPlayer.reports.map((report) => <p key={report.id} className="mt-1 text-xs text-slate-400">{report.reason} · {report.status} · by @{report.reporter} · {dateLabel(report.createdAt)}</p>)}</div>}
                  {selectedPlayer.roomAccess.length > 0 && <div><h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500">Room access</h3>{selectedPlayer.roomAccess.map((grant) => <p key={grant.id} className="mt-1 text-xs text-slate-400">{grant.roomKind} {grant.roomId} · {grant.accessLevel} · expires {dateLabel(grant.expiresAt)}</p>)}</div>}
                </section>}
              </div>}

              {tab === 'buildings' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Buildings & public spaces</h2><p className="mt-1 text-sm text-slate-400">Change building status or visibility. Official city settings require the city permission, and every change is audited and notifies the owner.</p></div>
                <div className="space-y-2">{(buildings?.worlds ?? []).map((world) => <article key={world.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3"><div><p className="text-sm font-semibold">{world.name} {world.isOfficial && <span className="rounded-full bg-[var(--ll-lamp)]/10 px-2 py-0.5 text-xs text-[var(--ll-ok-on-night)]">Official</span>}</p><p className="mt-0.5 text-xs text-slate-500">@{world.owner ?? 'unowned'} · {world.access} · {world.status} · {world.published ? 'published' : 'unpublished'}</p></div><div className="flex flex-wrap gap-2">{can('manage_building_access') && <select aria-label={`Status for ${world.name}`} value={world.status} onChange={(event) => void run(async () => { await api.updateAdminBuilding(world.id, { kind: 'world', status: event.target.value }); setBuildings(await api.adminBuildings('')); }, 'Building status updated.')} className="rounded-lg border border-white/10 bg-[var(--ll-panel)] px-2 py-1.5 text-xs">{(['live','available','offline','build_mode','build_pending','maintenance'] as const).map((status) => <option key={status} value={status}>{status}</option>)}</select>}{can('manage_public_spaces') && <button disabled={busy} onClick={() => void run(async () => { await api.updateAdminBuilding(world.id, { kind: 'world', access: world.access === 'public' ? 'private' : 'public', published: world.access !== 'public' }); setBuildings(await api.adminBuildings('')); }, world.access === 'public' ? 'Building made private.' : 'Building made public.')} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs disabled:opacity-40">{world.access === 'public' ? 'Make private' : 'Make public'}</button>}</div></article>)}{buildings && !buildings.worlds.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No buildings found.</p>}</div>
                {can('manage_public_spaces') && <div><h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500">Suites</h3><div className="mt-2 space-y-2">{(buildings?.suites ?? []).map((suite) => <article key={suite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3"><div><p className="text-sm font-semibold">Suite {suite.number} · {suite.name}</p><p className="text-xs text-slate-500">Floor {suite.floor} · @{suite.owner ?? 'unowned'} · {suite.isPublic ? 'public' : 'private'}</p></div><button disabled={busy} onClick={() => void run(async () => { await api.updateAdminBuilding(suite.id, { kind: 'suite', isPublic: !suite.isPublic }); setBuildings(await api.adminBuildings('')); }, suite.isPublic ? 'Suite made private.' : 'Suite made public.')} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs disabled:opacity-40">{suite.isPublic ? 'Make private' : 'Make public'}</button></article>)}</div></div>}
              </div>}

              {tab === 'rooms' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Room access</h2><p className="mt-1 text-sm text-slate-400">Staff never inherit private room ownership. Access to a room they do not own requires a recorded grant, with a reason, and can be revoked.</p></div>
                <form onSubmit={(event) => { event.preventDefault(); if (roomDraft.reason.trim().length < 3) { setError('A reason is required.'); return; } void run(async () => { await api.grantRoomAccess({ ...roomDraft, reason: roomDraft.reason.trim() }); setRooms(await api.adminRoomAccess('')); }, 'Room access granted.'); }} className="grid gap-2 rounded-xl border border-white/10 p-4 sm:grid-cols-2">
                  <input value={roomDraft.roomId} onChange={(event) => setRoomDraft({ ...roomDraft, roomId: event.target.value })} placeholder="Room or world id" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                  <select value={roomDraft.roomKind} onChange={(event) => setRoomDraft({ ...roomDraft, roomKind: event.target.value as 'suite' | 'world' })} className="rounded-lg border border-white/10 bg-[var(--ll-panel)] px-2.5 py-2 text-xs"><option value="suite">Suite</option><option value="world">World</option></select>
                  <input value={roomDraft.handle} onChange={(event) => setRoomDraft({ ...roomDraft, handle: event.target.value })} placeholder="Grant to handle" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                  <select value={roomDraft.accessLevel} onChange={(event) => setRoomDraft({ ...roomDraft, accessLevel: event.target.value as 'view' | 'enter' | 'manage' })} className="rounded-lg border border-white/10 bg-[var(--ll-panel)] px-2.5 py-2 text-xs"><option value="view">View</option><option value="enter">Enter</option><option value="manage">Manage</option></select>
                  <input value={roomDraft.reason} onChange={(event) => setRoomDraft({ ...roomDraft, reason: event.target.value })} placeholder="Reason (required)" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs sm:col-span-2"/>
                  <button disabled={busy} className="rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs font-semibold text-[var(--ll-ok-on-night)] disabled:opacity-40 sm:col-span-2">Grant access</button>
                </form>
                <div className="space-y-2">{(rooms ?? []).map((grant) => <article key={grant.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3 text-xs"><div><p className="font-semibold">{grant.roomKind} {grant.roomId} → @{grant.grantedTo ?? '—'} <span className="font-normal text-slate-500">({grant.accessLevel})</span></p><p className="mt-0.5 text-xs text-slate-500">{grant.reason} · by @{grant.grantedBy ?? '—'} · {dateLabel(grant.createdAt)}{grant.revokedAt ? ' · revoked' : ''}</p></div>{!grant.revokedAt && <button disabled={busy} onClick={() => { if (window.confirm('Revoke this room access grant?')) void run(async () => { await api.revokeRoomAccess(grant.id); setRooms(await api.adminRoomAccess('')); }, 'Room access revoked.'); }} className="rounded-lg border border-red-400/20 px-3 py-1.5 text-red-200">Revoke</button>}</article>)}{rooms && !rooms.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No room access grants recorded.</p>}</div>
              </div>}

              {tab === 'moderation' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Moderation queue</h2><p className="mt-1 text-sm text-slate-400">Review reports and record outcomes. Open a player from the Players tab to warn, restrict or suspend.</p></div>
                {data.reports.map((report) => <article key={report.id} className="rounded-xl border border-white/10 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-semibold">{report.reason}</span><span className={`rounded-full px-2.5 py-1 text-xs uppercase ${report.status === 'open' ? 'bg-amber-400/10 text-amber-200' : 'bg-white/5 text-slate-400'}`}>{report.status}</span></div><p className="mt-2 text-xs text-slate-400">Reported by @{report.reporter} · Target @{report.target} · {dateLabel(report.createdAt)}</p>{report.details && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">{report.details}</p>}{report.status === 'open' && can('review_reports') && <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy} onClick={() => void run(() => api.updateAdminReport(report.id, 'reviewed'), 'Report marked reviewed.')} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Mark reviewed</button><button disabled={busy} onClick={() => void run(() => api.updateAdminReport(report.id, 'actioned'), 'Report marked actioned.')} className="rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs text-[var(--ll-ok-on-night)]">Action taken</button><button onClick={() => void openPlayer(report.targetId)} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Open player</button></div>}</article>)}{!data.reports.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No reports have been submitted.</p>}
              </div>}

              {tab === 'appeals' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Moderation appeals</h2><p className="mt-1 text-sm text-slate-400">Reviewing an appeal never edits history: the decision is a new record and the player is notified.</p></div>
                {(appeals ?? []).map((appeal) => <article key={appeal.id} className="space-y-2 rounded-xl border border-white/10 p-4"><p className="text-sm font-semibold">@{appeal.target} appealed a {appeal.actionKind ?? 'moderation'} action</p><p className="text-xs text-slate-400">Original reason: {appeal.actionReason ?? '—'} · submitted {dateLabel(appeal.createdAt)}</p><p className="rounded-lg bg-white/[.03] p-2.5 text-sm text-slate-200">{appeal.message}</p>{appeal.status === 'open' ? <div className="flex flex-wrap gap-2"><input value={appealNotes[appeal.id] ?? ''} onChange={(event) => setAppealNotes({ ...appealNotes, [appeal.id]: event.target.value })} placeholder="Review note (optional)" className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/><button disabled={busy} onClick={() => void run(async () => { await api.reviewAppeal(appeal.id, 'upheld', appealNotes[appeal.id] ?? ''); setAppeals(await api.adminAppeals('open')); }, 'Appeal upheld.')} className="rounded-lg border border-white/10 px-3 py-2 text-xs">Uphold</button><button disabled={busy} onClick={() => { if (window.confirm('Overturn this action and lift the restriction?')) void run(async () => { await api.reviewAppeal(appeal.id, 'overturned', appealNotes[appeal.id] ?? ''); setAppeals(await api.adminAppeals('open')); }, 'Appeal overturned.'); }} className="rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs text-[var(--ll-ok-on-night)]">Overturn</button></div> : <p className="text-xs uppercase text-slate-500">{appeal.status}{appeal.reviewNote ? ` · ${appeal.reviewNote}` : ''}</p>}</article>)}{appeals && !appeals.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No open appeals.</p>}
              </div>}

              {tab === 'support' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Support requests</h2><p className="mt-1 text-sm text-slate-400">Support can read and answer requests but has no moderation or account authority.</p></div>
                <div className="flex flex-wrap gap-2">{['open', 'assigned', 'resolved', 'closed', 'all'].map((status) => <button key={status} onClick={() => { setSupportStatus(status); void api.adminSupport(status, '').then(setSupport).catch((cause: unknown) => setError(cause instanceof ApiError ? cause.message : 'Could not load support.')); }} className={`rounded-lg px-3 py-1.5 text-xs capitalize ${supportStatus === status ? 'bg-[var(--ll-lamp)]/15 text-[var(--ll-ok-on-night)]' : 'border border-white/10 text-slate-300'}`}>{status}</button>)}</div>
                {can('manage_support_requests') && <form onSubmit={(event) => { event.preventDefault(); if (newSupport.subject.trim().length < 3) { setError('A subject is required.'); return; } void run(async () => { await api.createAdminSupport({ ...newSupport, subject: newSupport.subject.trim() }); setSupport(await api.adminSupport(supportStatus, '')); setNewSupport({ handle: '', category: 'general', subject: '', body: '' }); }, 'Support request created.'); }} className="grid gap-2 rounded-xl border border-white/10 p-4 sm:grid-cols-2">
                  <input value={newSupport.handle} onChange={(event) => setNewSupport({ ...newSupport, handle: event.target.value })} placeholder="Player handle (optional)" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                  <input value={newSupport.category} onChange={(event) => setNewSupport({ ...newSupport, category: event.target.value })} placeholder="Category" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                  <input value={newSupport.subject} onChange={(event) => setNewSupport({ ...newSupport, subject: event.target.value })} placeholder="Subject" className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs sm:col-span-2"/>
                  <textarea value={newSupport.body} onChange={(event) => setNewSupport({ ...newSupport, body: event.target.value })} placeholder="Details" rows={2} className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs sm:col-span-2"/>
                  <button disabled={busy} className="rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs font-semibold text-[var(--ll-ok-on-night)] disabled:opacity-40 sm:col-span-2">Log support request</button>
                </form>}
                <div className="grid gap-3 lg:grid-cols-2">
                  <div className="space-y-2">{(support ?? []).map((request) => <button key={request.id} onClick={() => void loadSupport(request.id)} className={`w-full rounded-xl border p-3 text-left ${supportDetail?.request.id === request.id ? 'border-[var(--ll-lamp)]/40 bg-[var(--ll-lamp)]/5' : 'border-white/10 hover:bg-white/5'}`}><p className="text-sm font-semibold">{request.subject}</p><p className="mt-1 text-xs text-slate-500">{request.category} · {request.status} · {request.priority} · @{request.user ?? 'unlinked'} · {request.notes} note(s)</p></button>)}{support && !support.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No support requests in this state.</p>}</div>
                  {supportDetail && <article className="space-y-2 rounded-xl border border-white/10 p-4">
                    <div className="flex items-start justify-between gap-2"><div><p className="text-sm font-semibold">{supportDetail.request.subject}</p><p className="text-xs text-slate-500">@{supportDetail.request.user ?? 'unlinked'} · {supportDetail.request.category} · {supportDetail.request.priority}</p></div><button onClick={() => setSupportDetail(null)} className="rounded border border-white/10 p-1 text-slate-400" aria-label="Close request"><X size={12}/></button></div>
                    {supportDetail.request.body && <p className="whitespace-pre-wrap text-sm text-slate-300">{supportDetail.request.body}</p>}
                    <div className="space-y-1">{supportDetail.notes.map((note) => <p key={note.id} className="text-xs text-slate-400">@{note.author ?? 'system'}: {note.body}</p>)}</div>
                    {can('manage_support_requests') && <div className="space-y-2 border-t border-white/10 pt-2">
                      <div className="flex flex-wrap gap-1.5">{['open', 'assigned', 'resolved', 'closed'].map((status) => <button key={status} disabled={busy} onClick={() => void run(async () => { await api.updateAdminSupport(supportDetail.request.id, { status, assignee: status === 'assigned' ? 'me' : undefined }); setSupportDetail(await api.adminSupportRequest(supportDetail.request.id)); setSupport(await api.adminSupport(supportStatus, '')); }, `Request marked ${status}.`)} className={`rounded-lg border px-2.5 py-1.5 text-xs ${supportDetail.request.status === status ? 'border-[var(--ll-lamp)]/40 text-[var(--ll-ok-on-night)]' : 'border-white/10 text-slate-300'}`}>{status}</button>)}</div>
                      <div className="flex gap-2"><input value={supportNote} onChange={(event) => setSupportNote(event.target.value)} placeholder="Staff note" className="flex-1 rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/><button disabled={busy || !supportNote.trim()} onClick={() => void run(async () => { await api.updateAdminSupport(supportDetail.request.id, { note: supportNote.trim() }); setSupportNote(''); setSupportDetail(await api.adminSupportRequest(supportDetail.request.id)); }, 'Note added.')} className="rounded-lg border border-white/10 px-3 py-2 text-xs disabled:opacity-40">Add note</button></div>
                    </div>}
                  </article>}
                </div>
              </div>}

              {tab === 'announcements' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">System announcements</h2><p className="mt-1 text-sm text-slate-400">Publish an in-game announcement, then retire it when it is no longer relevant.</p></div>
                <form onSubmit={(event) => { event.preventDefault(); if (announcement.title.trim().length < 3) { setError('An announcement title is required.'); return; } void run(async () => { await api.publishAnnouncement({ title: announcement.title.trim(), body: announcement.body.trim(), severity: announcement.severity }); setAnnouncements(await api.adminAnnouncements()); setAnnouncement({ title: '', body: '', severity: 'info' }); }, 'Announcement published.'); }} className="space-y-2 rounded-xl border border-white/10 p-4">
                  <input value={announcement.title} onChange={(event) => setAnnouncement({ ...announcement, title: event.target.value })} placeholder="Title" className="w-full rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                  <textarea value={announcement.body} onChange={(event) => setAnnouncement({ ...announcement, body: event.target.value })} placeholder="Message" rows={3} className="w-full rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                  <div className="flex gap-2"><select value={announcement.severity} onChange={(event) => setAnnouncement({ ...announcement, severity: event.target.value as typeof announcement.severity })} className="rounded-lg border border-white/10 bg-[var(--ll-panel)] px-2.5 py-2 text-xs"><option value="info">Info</option><option value="warning">Warning</option><option value="critical">Critical</option></select><button disabled={busy} className="rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs font-semibold text-[var(--ll-ok-on-night)] disabled:opacity-40">Publish</button></div>
                </form>
                <div className="space-y-2">{(announcements ?? []).map((entry) => <article key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 p-3"><div><p className="text-sm font-semibold">{entry.title} <span className="text-xs uppercase text-slate-500">{entry.severity}</span></p>{entry.body && <p className="mt-1 text-xs text-slate-400">{entry.body}</p>}<p className="mt-1 text-xs text-slate-500">{entry.active ? 'Active' : 'Retired'} · {dateLabel(entry.createdAt)}</p></div>{entry.active && <button disabled={busy} onClick={() => void run(async () => { await api.retireAnnouncement(entry.id); setAnnouncements(await api.adminAnnouncements()); }, 'Announcement retired.')} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs">Retire</button>}</article>)}{announcements && !announcements.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No announcements yet.</p>}</div>
              </div>}

              {tab === 'permissions' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Permission matrix</h2><p className="mt-1 text-sm text-slate-400">The same table the server enforces. City Creator and Member carry no staff permissions.</p></div>
                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead className="bg-white/[.03] text-xs uppercase tracking-widest text-slate-500"><tr><th className="p-2.5">Permission</th>{(matrix?.roles ?? []).map((role) => <th key={role.key} className="p-2.5 text-center"><span className="inline-flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full" style={swatch(role.color)}/>{role.title}</span></th>)}</tr></thead>
                    <tbody>{(matrix?.permissions ?? []).map((permission) => <tr key={permission.key} className="border-t border-white/[.06]"><td className="p-2.5"><span className="font-semibold text-slate-200">{permission.label}</span><span className="block text-xs text-slate-500">{permission.description}</span></td>{(matrix?.roles ?? []).map((role) => <td key={role.key} className="p-2.5 text-center">{role.permissions.includes(permission.key) ? <Check size={13} className="mx-auto text-[var(--ll-ok-on-night)]"/> : <span className="text-slate-700">·</span>}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              </div>}

              {tab === 'economy' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Yuanzi &amp; Tongbao economy</h2><p className="mt-1 text-sm text-slate-400">Two physical currencies held in separate balances. Yuanzi is paper money; Tongbao is coins. Nothing converts one into the other, and MARKS is retired — any retained MARKS shown here is a frozen audit balance, never spendable.</p></div>
                <form onSubmit={(event) => { event.preventDefault(); void api.adminEconomyPlayers(economyQuery).then(setEconomyPlayers).catch((cause: unknown) => setError(cause instanceof ApiError ? cause.message : 'Could not load wallets.')); }} className="flex gap-2"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16}/><input value={economyQuery} onChange={(event) => setEconomyQuery(event.target.value)} placeholder="Search a handle or email" className="w-full rounded-lg border border-white/10 bg-white/[.03] py-2.5 pl-9 pr-3 text-sm outline-none"/></div><button className="rounded-lg border border-white/10 px-4 text-sm">Search</button></form>
                <div className="flex flex-wrap gap-2">{economyPlayers.map((player) => <button key={player.id} onClick={() => void api.adminEconomyPlayer(player.id).then(setEconomyPlayer).catch(() => setError('Could not load that wallet.'))} className={`rounded-lg border px-3 py-2 text-left text-xs ${economyPlayer?.user.id === player.id ? 'border-[var(--ll-lamp)]/50 bg-[var(--ll-lamp)]/10' : 'border-white/10 text-slate-300 hover:bg-white/5'}`}><span className="block font-semibold">@{player.handle}</span><span className="mt-1 flex gap-1"><CurrencyChip currency="yuanzi" amount={player.yuanzi}/><CurrencyChip currency="tongbao" amount={player.tongbao}/></span>{player.retained_marks > 0 && <span className="mt-1 block text-xs text-slate-500">MARKS retained (audit) {player.retained_marks.toLocaleString()}</span>}</button>)}{!economyPlayers.length && <p className="text-sm text-slate-500">No accounts found.</p>}</div>

                {economyPlayer && <div className="space-y-3">
                  <article className="rounded-xl border border-white/10 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div><p className="text-sm font-semibold">@{economyPlayer.user.handle}</p><p className="mt-1 text-xs text-slate-500">{economyPlayer.user.email ?? 'email hidden'} · {bankOf(economyPlayer).accountNumber ?? 'TG-Bank account'}</p></div>
                      <div className="flex items-center gap-2"><YuanziNote amount={economyPlayer.wallet.yuanzi} compact/><div className="flex items-center rounded-lg border border-[#b47a45]/35 bg-[#2a1c10]/60 px-2 py-1"><TongbaoCoin amount={economyPlayer.wallet.tongbao} compact/></div></div>
                    </div>
                    <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[.02] px-2.5 py-2"><span className="text-slate-500">Wallet</span><span className="flex gap-1"><CurrencyChip currency="yuanzi" amount={economyPlayer.wallet.yuanzi}/><CurrencyChip currency="tongbao" amount={economyPlayer.wallet.tongbao}/></span></div>
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[.02] px-2.5 py-2"><span className="text-slate-500">TG-Bank</span><span className="flex gap-1"><CurrencyChip currency="yuanzi" amount={bankOf(economyPlayer).balances?.yuanzi ?? 0}/><CurrencyChip currency="tongbao" amount={bankOf(economyPlayer).balances?.tongbao ?? 0}/></span></div>
                      {economyPlayer.wallet.retained.marks > 0 && <p className="text-xs text-slate-500 sm:col-span-2">Retired MARKS retained for audit: {economyPlayer.wallet.retained.marks.toLocaleString()} · bank {(bankOf(economyPlayer).retainedMarks ?? 0).toLocaleString()} — not spendable and not converted.</p>}
                    </div>

                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <form onSubmit={(event) => { event.preventDefault(); const delta = Math.trunc(Number(adjustAmount)); if (!Number.isFinite(delta) || delta === 0) { setError('Enter a non-zero whole amount.'); return; } if (!adjustReason.trim()) { setError('A reason is required.'); return; } if (window.confirm(`Adjust @${economyPlayer.user.handle}'s ${adjustCurrency} balance by ${delta}?`)) void run(async () => { await api.adminEconomyAdjust({ userId: economyPlayer.user.id, currency: adjustCurrency, delta, reason: adjustReason.trim() }); setEconomyPlayer(await api.adminEconomyPlayer(economyPlayer.user.id)); }, 'Wallet adjusted.'); }} className="space-y-2 rounded-lg border border-white/10 p-3">
                        <p className="text-xs font-semibold">Correct a balance</p>
                        <select value={adjustCurrency} onChange={(event) => setAdjustCurrency(event.target.value as 'yuanzi' | 'tongbao')} className="w-full rounded-lg border border-white/10 bg-[var(--ll-panel)] px-2.5 py-2 text-xs"><option value="yuanzi">Yuanzi · paper money</option><option value="tongbao">Tongbao · coins</option></select>
                        <input value={adjustAmount} onChange={(event) => setAdjustAmount(event.target.value)} inputMode="numeric" placeholder="Amount (+/-)" className="w-full rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                        <input value={adjustReason} onChange={(event) => setAdjustReason(event.target.value)} placeholder="Reason (required)" className="w-full rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                        <button disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs font-semibold text-[var(--ll-ok-on-night)] disabled:opacity-40"><Coins size={13}/> Apply</button>
                      </form>
                      <form onSubmit={(event) => { event.preventDefault(); const amount = Math.trunc(Number(grantAmount)); if (!Number.isInteger(amount) || amount <= 0) { setError('Enter a positive whole amount.'); return; } if (!adjustReason.trim()) { setError('A reason is required.'); return; } void run(async () => { await api.adminEconomyGrant({ userId: economyPlayer.user.id, currency: grantCurrency, amount, reason: adjustReason.trim() }); setEconomyPlayer(await api.adminEconomyPlayer(economyPlayer.user.id)); }, 'Currency granted.'); }} className="space-y-2 rounded-lg border border-white/10 p-3">
                        <p className="text-xs font-semibold">Grant currency</p>
                        <select value={grantCurrency} onChange={(event) => setGrantCurrency(event.target.value as 'yuanzi' | 'tongbao')} className="w-full rounded-lg border border-white/10 bg-[var(--ll-panel)] px-2.5 py-2 text-xs"><option value="yuanzi">Yuanzi · paper money</option><option value="tongbao">Tongbao · coins</option></select>
                        <input value={grantAmount} onChange={(event) => setGrantAmount(event.target.value)} inputMode="numeric" placeholder="Amount" className="w-full rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                        <input value={adjustReason} onChange={(event) => setAdjustReason(event.target.value)} placeholder="Reason (required)" className="w-full rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                        <button disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-[var(--ll-lamp)]/15 px-3 py-2 text-xs font-semibold text-[var(--ll-ok-on-night)] disabled:opacity-40"><Gift size={13}/> Grant</button>
                      </form>
                    </div>

                    <form onSubmit={(event) => { event.preventDefault(); if (!grantItem.trim()) { setError('Enter a catalog id to grant.'); return; } if (!adjustReason.trim()) { setError('A reason is required.'); return; } void run(async () => { await api.adminEconomyGrant({ userId: economyPlayer.user.id, catalogId: grantItem.trim(), qty: Math.max(1, Math.trunc(Number(grantQty) || 1)), reason: adjustReason.trim() }); setEconomyPlayer(await api.adminEconomyPlayer(economyPlayer.user.id)); }, 'Item granted.'); }} className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-white/10 p-3">
                      <div className="min-w-[140px] flex-1"><p className="text-xs font-semibold">Grant an item (no charge)</p><input value={grantItem} onChange={(event) => setGrantItem(event.target.value)} placeholder="Catalog id" className="mt-1 w-full rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/></div>
                      <input value={grantQty} onChange={(event) => setGrantQty(event.target.value)} inputMode="numeric" placeholder="Qty" className="w-16 rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                      <button disabled={busy} className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-40"><Gift size={13}/> Grant item</button>
                    </form>
                  </article>

                  <article className="rounded-xl border border-white/10 p-4"><h3 className="text-sm font-semibold">Transactions</h3><div className="mt-2 space-y-1.5">{economyPlayer.history.map((raw) => { const entry = raw as EconomyHistoryEntry; const legacy = entry.currency ? !['yuanzi', 'tongbao'].includes(entry.currency) : false; return <div key={entry.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[.06] px-2.5 py-2 text-xs"><span className="min-w-0 flex-1 truncate text-slate-300">{entry.reason}</span>{entry.currency === 'yuanzi' || entry.currency === 'tongbao' ? <CurrencyChip currency={entry.currency} amount={Math.abs(entry.delta)}/> : <span className="rounded-full border border-white/10 px-2 py-0.5 text-xs font-semibold uppercase text-slate-500">{entry.currencyLabel ?? 'MARKS (retired)'}</span>}<span className="font-mono-tabular text-slate-400">{entry.delta > 0 ? '+' : ''}{entry.delta} → {entry.balanceAfter.toLocaleString()}</span><time className="text-slate-500">{dateLabel(entry.createdAt)}</time>{entry.reason.startsWith('purchase') && !legacy && <button disabled={busy} onClick={() => { if (window.confirm('Refund this purchase?')) void run(async () => { await api.adminEconomyRefund({ userId: economyPlayer.user.id, ledgerId: entry.id, reason: 'Staff refund' }); setEconomyPlayer(await api.adminEconomyPlayer(economyPlayer.user.id)); }, 'Purchase refunded.'); }} className="flex items-center gap-1 rounded-md border border-amber-400/20 px-2 py-1 text-amber-200 disabled:opacity-40"><Undo2 size={11}/> Refund</button>}</div>; })}{!economyPlayer.history.length && <p className="text-xs text-slate-500">No transactions recorded.</p>}</div></article>
                </div>}
              </div>}

              {tab === 'verification' && <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-xl font-bold">Identity verification</h2><p className="mt-1 max-w-2xl text-sm text-slate-400">VERIFIED is an identity-authenticity state, not a purchasable badge and not a reputation score. A player submits a request; a reviewer with the verification permission approves or declines it, and every change is appended to the account&apos;s verification history.</p></div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['pending', 'verified', 'rejected'] as const).map((status) => <button key={status} type="button" onClick={() => { setVerificationStatus(status); void loadVerification(status); }} className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${verificationStatus === status ? 'bg-[var(--ll-lamp)]/15 text-[var(--ll-ok-on-night)]' : 'border border-white/10 text-slate-300'}`}>{status}</button>)}
                    <button type="button" onClick={() => void loadVerification()} className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300"><RefreshCw size={12}/> Refresh</button>
                  </div>
                </div>

                {verification === null && <div className="flex min-h-24 items-center justify-center gap-2 text-sm text-slate-400"><Loader2 className="animate-spin" size={16}/>Loading verification requests…</div>}
                <div className="space-y-2">{(verification ?? []).map((request) => <article key={request.userId} className="space-y-2 rounded-xl border border-white/10 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">{request.displayName} <span className="font-normal text-slate-500">@{request.handle}</span><AgeStatusBadge age={request.age?.ageStatus ?? null} size="xs" /></p><p className="mt-0.5 text-xs text-slate-500">Requested {dateLabel(request.requestedAt)}{request.reviewedAt ? ` · reviewed ${dateLabel(request.reviewedAt)}` : ''}{request.dateOfBirth ? ` · DOB ${request.dateOfBirth}` : ''}{request.age?.ageYears ? ` · age ${request.age.ageYears}` : ''}</p></div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase ${request.status === 'verified' ? 'bg-[#22C55E]/12 text-[#86EFAC]' : request.status === 'pending' ? 'bg-amber-400/10 text-amber-200' : 'bg-white/5 text-slate-400'}`}>{request.status}</span>
                  </div>
                  <p className="rounded-lg border border-white/[.06] bg-white/[.02] p-2.5 text-sm whitespace-pre-wrap text-slate-200">{request.statement}</p>
                  {request.note && <p className="text-xs text-slate-500">Reviewer note: {request.note}</p>}
                  {request.status === 'verified' && can('verify_players') && <div className="flex flex-wrap gap-2">
                    <input value={verificationNotes[request.userId] ?? ''} onChange={(event) => setVerificationNotes({ ...verificationNotes, [request.userId]: event.target.value })} placeholder="Revocation reason (optional)" className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                    <button disabled={busy} onClick={() => void decideVerification(request, 'revoked')} className="flex items-center gap-1 rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-200 disabled:opacity-40"><X size={13}/> Revoke verification</button>
                  </div>}
                  {request.status === 'pending' && can('verify_players') && <div className="flex flex-wrap gap-2">
                    <input value={verificationNotes[request.userId] ?? ''} onChange={(event) => setVerificationNotes({ ...verificationNotes, [request.userId]: event.target.value })} placeholder="Reviewer note (optional)" className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-2 text-xs"/>
                    <button disabled={busy} onClick={() => void decideVerification(request, 'verified')} className="flex items-center gap-1 rounded-lg bg-[#22C55E]/15 px-3 py-2 text-xs font-semibold text-[#86EFAC] disabled:opacity-40"><BadgeCheck size={13}/> Approve verification</button>
                    <button disabled={busy} onClick={() => void decideVerification(request, 'rejected')} className="flex items-center gap-1 rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-200 disabled:opacity-40"><X size={13}/> Decline</button>
                  </div>}
                </article>)}{verification && !verification.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No verification requests in this state.</p>}</div>
              </div>}

              {tab === 'assets' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Creator asset library</h2><p className="mt-1 text-sm text-slate-400">Retire an asset without breaking saved rooms, or restore it. Every change is audited.</p></div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-3 py-2"><Search size={14} className="text-slate-500"/><input value={assetQuery} onChange={(event) => setAssetQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void api.adminAssets(assetQuery, assetStatus).then(setAssetConsole).catch(() => setError('Could not load assets.')); }} placeholder="Search asset name, id or category" className="w-full bg-transparent text-xs outline-none"/></div>
                  {(['all', 'available', 'retired'] as const).map((status) => <button key={status} type="button" onClick={() => { setAssetStatus(status); void api.adminAssets(assetQuery, status).then(setAssetConsole).catch(() => setError('Could not load assets.')); }} className={`rounded-lg px-3 py-2 text-xs font-semibold capitalize ${assetStatus === status ? 'bg-[var(--ll-lamp)]/15 text-[var(--ll-ok-on-night)]' : 'border border-white/10 text-slate-300'}`}>{status}</button>)}
                  <span className="text-xs text-slate-500">{assetConsole ? `${assetConsole.assets.length} shown · v${assetConsole.version}` : 'Loading…'}</span>
                </div>
                <div className="space-y-2">{(assetConsole?.assets ?? []).map((asset) => <article key={asset.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3"><div><p className="text-sm font-semibold">{asset.name}</p><p className="mt-1 text-xs text-slate-500">{asset.id} · {asset.category}</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-white/5 px-2.5 py-1 text-xs uppercase text-slate-400">{asset.availability}</span><button disabled={busy} onClick={() => void run(async () => { await api.updateAdminAsset(asset.id, { availability: asset.availability === 'retired' ? 'available' : 'retired' }); setAssetConsole(await api.adminAssets(assetQuery, assetStatus)); }, asset.availability === 'retired' ? 'Asset restored.' : 'Asset retired.')} className="rounded-lg border border-white/10 px-3 py-2 text-xs disabled:opacity-40">{asset.availability === 'retired' ? 'Restore' : 'Retire'}</button></div></article>)}</div>
              </div>}

              {tab === 'audit' && <div className="space-y-4">
                <div><h2 className="text-xl font-bold">Administrative audit log</h2><p className="mt-1 text-sm text-slate-400">Append-only record of appointments, moderation, support, room access and announcements.</p></div>
                <div className="space-y-2">{data.audit.map((entry) => <article key={entry.id} className="rounded-xl border border-white/10 p-3"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">{entry.action.replace(/[._]/g, ' ')}</p><p className="mt-1 text-xs text-slate-400">By @{entry.actor}{entry.target ? ` · Target @${entry.target}` : ''}</p></div><time className="shrink-0 text-xs text-slate-500">{dateLabel(entry.createdAt)}</time></div><pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-slate-500">{JSON.stringify(entry.detail)}</pre></article>)}{!data.audit.length && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-500">No administrative actions recorded yet.</p>}</div>
              </div>}
            </>}
          </main>
      </div>
    </Dialog>
  );
};
