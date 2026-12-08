import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  AtSign,
  BadgeCheck,
  Building2,
  CalendarDays,
  Check,
  Clock3,
  Compass,
  Gamepad2,
  Link2,
  Loader2,
  LockKeyhole,
  MessageCircle,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Store,
  Trophy,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react';
import { ApiError, api, type IdentityDashboard, type ProfileDashboard } from '../net/api';
import { useSession } from '../session';
import { useIdentity } from './identity';
import { AvatarFigure } from './AvatarFigure';
import { shortDate, timeAgo } from './format';
import { OPEN_AUTH_EVENT, type PlatformPage } from './types';
import {
  AvatarCircle,
  Badge,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  SectionHeader,
  btnGhost,
  btnPrimary,
  btnSecondary,
  inputClass,
  panelClass,
} from './ui';
import { CurrencyChip, TongbaoCoin, YuanziNote } from '../components/CurrencyArt';
import { AgeStatusBadge } from '../components/AgeStatusBadge';
import { AGE_STATUS_META } from '../../shared/age-status.mjs';

const errorOf = (error: unknown) =>
  error instanceof ApiError ? error.message : (error as Error)?.message ?? 'Something went wrong';

const AURA_COLOR = '#A78BFA';
const PULSE_COLOR = '#38BDF8';
const STREAK_COLOR = '#EC4899';
const ACHIEVEMENT_COLOR = '#FACC15';
const VERIFIED_COLOR = '#22C55E';

function ScoreCard({
  eyebrow,
  value,
  tier,
  color,
  icon,
  children,
}: {
  eyebrow: string;
  value: number;
  tier: string;
  color: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={`${panelClass} flex min-w-0 flex-col p-4`}>
      <div className="flex items-center gap-2">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-lg"
          style={{ background: `${color}1f`, color }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: `${color}cc` }}
          >
            {eyebrow}
          </div>
          <div className="text-xs text-slate-500">{tier}</div>
        </div>
      </div>
      <div className="mt-2 font-mono-tabular text-3xl font-bold text-white">
        {value.toLocaleString()}
      </div>
      <div className="mt-3 min-w-0 flex-1 text-xs text-slate-400">{children}</div>
    </section>
  );
}

const identityIcons: Record<string, React.ReactNode> = {
  profile_complete: <Check className="h-3.5 w-3.5" />,
  first_connection: <Link2 className="h-3.5 w-3.5" />,
  achievement: <Trophy className="h-3.5 w-3.5" />,
  community_host: <Building2 className="h-3.5 w-3.5" />,
  verified_identity: <ShieldCheck className="h-3.5 w-3.5" />,
};

export function ProfilePage({
  onNavigate,
  onEnter,
}: {
  onNavigate: (page: PlatformPage) => void;
  onEnter?: () => void;
}) {
  const session = useSession();
  const { avatar, displayName, handle } = useIdentity();
  const online = session.status === 'online';

  const [data, setData] = useState<ProfileDashboard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState(displayName);
  const [bio, setBio] = useState(session.profile?.bio ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [statement, setStatement] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [requestingVerification, setRequestingVerification] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!online) {
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await api.profileDashboard();
      setData(next);
      setName(next.profile.displayName);
      setBio(next.profile.bio ?? '');
    } catch (caught) {
      setError(errorOf(caught));
    } finally {
      setLoading(false);
    }
  }, [online]);

  useEffect(() => {
    void load();
  }, [load]);

  const identity: IdentityDashboard | null = data?.identity ?? null;
  const wallet = data?.wallet ?? session.wallet;
  const bank = data?.bank ?? session.bank;
  const profile = data?.profile ?? session.profile;

  const dirty =
    name.trim() !== (profile?.displayName ?? displayName) || bio !== (profile?.bio ?? '');

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!online || savingProfile) return;
    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);
    try {
      await api.updateProfile({ displayName: name.trim() || handle, bio });
      await session.refresh();
      await load();
      setProfileNotice('Profile saved to your account.');
    } catch (caught) {
      setProfileError(errorOf(caught));
    } finally {
      setSavingProfile(false);
    }
  };

  const submitVerification = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!online || requestingVerification) return;
    if (statement.trim().length < 20) {
      setVerificationError('Describe how staff can verify you in at least 20 characters.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
      setVerificationError('Enter your date of birth (YYYY-MM-DD). It is private and only used for age status.');
      return;
    }
    setRequestingVerification(true);
    setVerificationError(null);
    setVerificationNotice(null);
    try {
      await api.requestVerification(statement.trim(), dateOfBirth);
      setStatement('');
      setDateOfBirth('');
      await load();
      setVerificationNotice('Verification request submitted for staff review.');
    } catch (caught) {
      setVerificationError(errorOf(caught));
    } finally {
      setRequestingVerification(false);
    }
  };

  const quickLinks = useMemo(
    () => [
      { id: 'friends', label: 'Friends', detail: 'Requests and your list', icon: <Users className="h-4 w-4" />, go: () => onNavigate('friends') },
      { id: 'messages', label: 'Messages', detail: 'Direct conversations', icon: <MessageCircle className="h-4 w-4" />, go: () => onNavigate('messages') },
      { id: 'loft', label: 'Apartments', detail: 'Your suite and furnishings', icon: <Building2 className="h-4 w-4" />, go: () => onNavigate('loft') },
      { id: 'explore', label: 'Events & venues', detail: 'Public worlds and spaces', icon: <Compass className="h-4 w-4" />, go: () => onNavigate('explore') },
      { id: 'achievements', label: 'Achievements', detail: 'Every milestone', icon: <Trophy className="h-4 w-4" />, go: () => onNavigate('achievements') },
      { id: 'settings', label: 'Settings', detail: 'Account and privacy', icon: <SettingsIcon className="h-4 w-4" />, go: () => onNavigate('settings') },
      { id: 'games', label: 'Games & casino', detail: 'In TheCity gaming hall', icon: <Gamepad2 className="h-4 w-4" />, go: onEnter },
      { id: 'shop', label: 'Shops', detail: 'In TheCity and the Market', icon: <Store className="h-4 w-4" />, go: onEnter },
    ],
    [onNavigate, onEnter]
  );

  return (
    <div className="space-y-5">
      {(notice || error) && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            error
              ? 'border-red-400/25 bg-red-500/8 text-red-200'
              : 'border-[var(--ll-lamp)]/25 bg-[var(--ll-lamp)]/8 text-[var(--ll-lamp-soft)]'
          }`}
        >
          {error ?? notice}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          {/* Hero */}
          <section className={`${panelClass} overflow-hidden`}>
            <div className="relative h-56 bg-[radial-gradient(circle_at_50%_18%,rgba(167,139,250,0.22),transparent_62%),radial-gradient(circle_at_80%_80%,rgba(236,72,153,0.16),transparent_55%),#0a100c]">
              <AvatarFigure config={avatar} className="mx-auto h-full w-auto" />
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="flex items-center gap-1.5 truncate font-display text-xl font-semibold text-white">
                    <span className="truncate">{profile?.displayName ?? displayName}</span>
                    {identity?.verified.verified && (
                      <ShieldCheck
                        className="h-4 w-4 shrink-0"
                        style={{ color: VERIFIED_COLOR }}
                        aria-label="Verified identity"
                      />
                    )}
                    <AgeStatusBadge age={identity?.age ?? null} size="xs" />
                  </h1>
                  <div className="flex items-center gap-1 text-xs text-slate-400">
                    <AtSign className="h-3 w-3" />
                    {profile?.handle ?? handle}
                  </div>
                </div>
                <Badge tone={online ? 'green' : 'amber'}>{online ? 'Signed in' : 'Offline'}</Badge>
              </div>
            </div>

            <div className="space-y-2 border-t border-white/8 p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {identity?.verified.verified ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold uppercase tracking-wide"
                    style={{
                      borderColor: `${VERIFIED_COLOR}55`,
                      background: `${VERIFIED_COLOR}14`,
                      color: '#bbf7d0',
                    }}
                  >
                    <BadgeCheck className="h-3.5 w-3.5" style={{ color: VERIFIED_COLOR }} />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/5 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {identity?.verified.label ?? 'Not verified'}
                  </span>
                )}
                <Badge tone={identity?.membership.tier === 'staff' ? 'violet' : 'slate'}>
                  {identity?.membership.label ?? session.user?.role ?? 'Member'}
                </Badge>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-[var(--ll-lamp)]" />
                  Member since
                </span>
                <span className="text-slate-200">
                  {identity?.membership.since
                    ? shortDate(identity.membership.since)
                    : profile?.createdAt
                      ? shortDate(profile.createdAt)
                      : session.user?.createdAt
                        ? shortDate(session.user.createdAt)
                        : 'This device'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <LockKeyhole className="h-3.5 w-3.5 text-[var(--ll-lamp)]" />
                  Account
                </span>
                <span className="capitalize text-slate-200">{session.user?.role ?? 'offline player'}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-lg border border-white/6 bg-black/20 p-2">
                  <div className="text-xs uppercase tracking-wide text-slate-500">Achievements</div>
                  <div className="inline-flex items-center gap-1 text-sm font-semibold text-slate-200">
                    <Trophy className="h-3.5 w-3.5" style={{ color: ACHIEVEMENT_COLOR }} />
                    {identity ? `${identity.achievements.unlocked}/${identity.achievements.total}` : '—'}
                  </div>
                </div>
                <div className="rounded-lg border border-white/6 bg-black/20 p-2">
                  <div className="text-xs uppercase tracking-wide text-slate-500">Connections</div>
                  <div className="inline-flex items-center gap-1 text-sm font-semibold text-slate-200">
                    <Link2 className="h-3.5 w-3.5" style={{ color: STREAK_COLOR }} />
                    {identity ? identity.streaks.lifetime.toLocaleString() : '—'}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Wallet */}
          <section className={`${panelClass} p-4`}>
            <SectionHeader
              eyebrow="Wallet"
              title="Money in hand"
              action={<Badge tone="slate">Two currencies</Badge>}
            />
            <div className="space-y-2">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <WalletIcon className="h-3.5 w-3.5" style={{ color: '#c9e5c0' }} />
                    Yuanzi · paper money
                  </span>
                  <span className="text-[10px] uppercase tracking-wide text-slate-600">Wallet</span>
                </div>
                <YuanziNote amount={wallet.yuanzi} className="w-full" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#b47a45]/30 bg-[#2a1c10]/50 p-3">
                <TongbaoCoin amount={wallet.tongbao} />
                <span className="text-[10px] uppercase tracking-wide text-[#d9a066]/70">Wallet coins</span>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-white/8 bg-black/20 p-3">
              <div className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                TG-Banking
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <CurrencyChip currency="yuanzi" amount={bank?.account.balances.yuanzi ?? 0} />
                <CurrencyChip currency="tongbao" amount={bank?.account.balances.tongbao ?? 0} />
                <span className="text-[11px] text-slate-500">
                  {bank?.account.accountNumber ?? 'Account opens on first visit'}
                </span>
              </div>
              {(wallet.retained.marks > 0 || (bank?.account.retainedMarks ?? 0) > 0) && (
                <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                  Retired MARKS balance held for audit:{' '}
                  <span className="font-mono-tabular">
                    {(wallet.retained.marks + (bank?.account.retainedMarks ?? 0)).toLocaleString()}
                  </span>
                  . It is not spendable and is never converted automatically.
                </p>
              )}
            </div>
          </section>

          {/* Verification */}
          <section className={`${panelClass} p-4`}>
            <SectionHeader
              eyebrow="Identity"
              title="Verification"
              action={
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold uppercase tracking-wide"
                  style={{
                    borderColor: `${VERIFIED_COLOR}44`,
                    background: `${VERIFIED_COLOR}12`,
                    color: identity?.verified.verified ? '#bbf7d0' : '#94a3b8',
                  }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {identity?.verified.label ?? 'Unavailable offline'}
                </span>
              }
            />
            <div
              className="mt-2 rounded-xl border px-3 py-2"
              style={{
                borderColor: `${identity?.age?.color ?? AGE_STATUS_META.minor.color}44`,
                background: `${identity?.age?.color ?? AGE_STATUS_META.minor.color}12`,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Age status</span>
                <AgeStatusBadge age={identity?.age ?? null} />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {identity?.age?.status === '21+'
                  ? 'Verified 21+. Approved 18+ and 21+ venues are open to this account.'
                  : identity?.age?.status === '18+'
                  ? 'Verified 18–20. Approved 18+ venues are open; 21+ venues stay closed.'
                  : 'Minor-level access. Age verification is required before any 18+ or 21+ venue.'}
              </p>
              {identity?.age?.expiresAt ? (
                <p className="mt-1 text-xs text-slate-500">
                  Verification renews by {new Date(identity.age.expiresAt).toLocaleDateString()}.
                </p>
              ) : null}
              {identity?.age?.hasDateOfBirth ? (
                <p className="mt-1 text-[11px] text-slate-500">
                  Date of birth on file: {identity.age.dateOfBirth} (private, staff review only).
                </p>
              ) : null}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {identity?.verified.description ??
                'Sign in to check your identity verification state. Verification is reviewed by staff and cannot be bought.'}
            </p>
            {identity?.verified.status === 'pending' && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-200">
                <Clock3 className="h-3.5 w-3.5" />
                Requested {identity.verified.requestedAt ? timeAgo(identity.verified.requestedAt) : 'recently'} · under review
              </p>
            )}
            {identity?.verified.status === 'rejected' && identity.verified.note && (
              <p className="mt-2 rounded-lg border border-red-400/20 bg-red-500/8 px-2 py-1.5 text-xs text-red-200">
                Reviewer note: {identity.verified.note}
              </p>
            )}
            {identity?.verified.status === 'expired' && (
              <p className="mt-2 rounded-lg border border-amber-400/20 bg-amber-500/8 px-2 py-1.5 text-xs text-amber-200">
                Verification expired. The account is MINOR and adult venues are closed until it is reviewed again.
              </p>
            )}
            {identity?.verified.status === 'revoked' && (
              <p className="mt-2 rounded-lg border border-red-400/20 bg-red-500/8 px-2 py-1.5 text-xs text-red-200">
                Verification was revoked{identity.verified.note ? `: ${identity.verified.note}` : ''}. Adult access is closed.
              </p>
            )}
            {identity?.verified.status === 'verified' && identity.verified.reviewedAt && (
              <p className="mt-2 text-xs text-emerald-200/80">
                Verified {timeAgo(identity.verified.reviewedAt)} after a reviewed request.
              </p>
            )}

            {online && identity?.verified.canRequest && (
              <form onSubmit={submitVerification} className="mt-3 space-y-2">
                <Field
                  label="Date of birth"
                  hint="Private. Used only to derive your age status; never shown to other players."
                >
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(event) => setDateOfBirth(event.target.value)}
                    max={new Date().toISOString().slice(0, 10)}
                    required
                    className={`${inputClass} ll-field--dark`}
                  />
                </Field>
                <Field
                  label="Verification request"
                  hint="At least 20 characters. Staff review this before VERIFIED is granted."
                >
                  <textarea
                    value={statement}
                    onChange={(event) => setStatement(event.target.value)}
                    rows={3}
                    maxLength={600}
                    className={`${inputClass} ll-field--dark resize-none`}
                    placeholder="How can staff verify this account is really yours?"
                  />
                </Field>
                <button
                  type="submit"
                  disabled={requestingVerification || statement.trim().length < 20}
                  className={btnSecondary}
                >
                  {requestingVerification ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Submit for review
                </button>
              </form>
            )}
            {(verificationError || verificationNotice) && (
              <p
                className={`mt-2 text-xs ${verificationError ? 'text-red-200' : 'text-emerald-200'}`}
                role="status"
              >
                {verificationError ?? verificationNotice}
              </p>
            )}

            {identity && identity.verificationHistory.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-white/8 pt-2">
                {identity.verificationHistory.slice(0, 3).map((entry, index) => (
                  <li key={`${entry.createdAt}-${index}`} className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="capitalize">{entry.action}</span>
                    <span>{timeAgo(entry.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Quick navigation */}
          <section className={`${panelClass} p-4`}>
            <SectionHeader eyebrow="Go to" title="Your city" />
            <div className="grid grid-cols-2 gap-2">
              {quickLinks.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={entry.go}
                  disabled={!entry.go}
                  className="flex min-h-[56px] items-start gap-2 rounded-xl border border-white/8 bg-black/20 p-2.5 text-left transition-colors hover:border-[var(--ll-lamp)]/35 hover:bg-white/5 disabled:opacity-40"
                >
                  <span className="mt-0.5 text-[var(--ll-lamp)]">{entry.icon}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-slate-100">{entry.label}</span>
                    <span className="block truncate text-[11px] text-slate-500">{entry.detail}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right column */}
        <div className="min-w-0 space-y-5">
          <section className={`${panelClass} p-4`}>
            <SectionHeader
              eyebrow="Public profile"
              title="How other players see you"
              action={<Badge tone="sky">Visible by privacy setting</Badge>}
            />
            {online ? (
              <form onSubmit={saveProfile} className="space-y-3">
                <Field label="Display name" hint="Shown in chat, friends and your profile.">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={32}
                    className={`${inputClass} ll-field--dark`}
                  />
                </Field>
                <Field label="Bio" hint="Up to 280 characters. Do not share private account details.">
                  <textarea
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    rows={4}
                    maxLength={280}
                    className={`${inputClass} ll-field--dark resize-none`}
                    placeholder="What are you building, collecting or hosting?"
                  />
                </Field>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="submit" disabled={savingProfile || !dirty} className={btnPrimary}>
                    <Check className="h-4 w-4" />
                    {savingProfile ? 'Saving…' : 'Save profile'}
                  </button>
                  <button type="button" onClick={() => onNavigate('settings')} className={btnGhost}>
                    Privacy settings
                  </button>
                </div>
                {(profileError || profileNotice) && (
                  <p className={`text-xs ${profileError ? 'text-red-200' : 'text-emerald-200'}`} role="status">
                    {profileError ?? profileNotice}
                  </p>
                )}
              </form>
            ) : (
              <div className="space-y-2 text-xs text-slate-400">
                <p>
                  Offline profile. This device is using the character and room saved locally; account
                  profile fields need a sign-in.
                </p>
                <button type="button" onClick={() => onNavigate('loft')} className={btnSecondary}>
                  Open My Loft
                </button>
              </div>
            )}
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/8 bg-black/20 p-3">
              <AvatarCircle config={avatar} name={displayName} size={52} />
              <div className="min-w-0">
                <div className="flex items-center gap-1 truncate text-sm font-semibold text-slate-100">
                  {profile?.displayName ?? displayName}
                  {identity?.verified.verified && (
                    <BadgeCheck className="h-3.5 w-3.5" style={{ color: VERIFIED_COLOR }} />
                  )}
                </div>
                <div className="text-xs text-slate-500">@{profile?.handle ?? handle}</div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                  {profile?.bio || 'No bio yet.'}
                </p>
              </div>
            </div>
          </section>

          {loading && !data ? (
            <LoadingState label="Loading your identity and reputation…" />
          ) : !online ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6" />}
              title="AURA, PULSE and STREAKS need an account"
              description="Sign in to see the reputation you have earned, your connections and your achievements."
              action={
                <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(OPEN_AUTH_EVENT))} className={btnSecondary}>
                  Sign in
                </button>
              }
            />
          ) : error && !identity ? (
            <ErrorState message={error} onRetry={() => void load()} />
          ) : identity ? (
            <>
              {error && <ErrorState message={error} onRetry={() => void load()} />}
              <div className="grid gap-3 sm:grid-cols-3">
                <ScoreCard
                  eyebrow="AURA"
                  value={identity.aura.value}
                  tier={identity.aura.tier}
                  color={AURA_COLOR}
                  icon={<Sparkles className="h-4 w-4" />}
                >
                  <div className="space-y-1">
                    {identity.aura.breakdown
                      .filter((signal) => signal.earned > 0)
                      .slice(0, 3)
                      .map((signal) => (
                        <div key={signal.id} className="flex items-center justify-between gap-2">
                          <span className="truncate text-slate-400">{signal.label}</span>
                          <span className="font-mono-tabular" style={{ color: AURA_COLOR }}>
                            +{signal.earned}
                          </span>
                        </div>
                      ))}
                    {identity.aura.breakdown.every((signal) => signal.earned === 0) && (
                      <p className="text-slate-500">
                        Earn reputation by completing your profile, connecting with players and
                        unlocking achievements.
                      </p>
                    )}
                  </div>
                </ScoreCard>

                <ScoreCard
                  eyebrow="PULSE"
                  value={identity.pulse.value}
                  tier={identity.pulse.tier}
                  color={PULSE_COLOR}
                  icon={<Activity className="h-4 w-4" />}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Today</span>
                    <span className="font-mono-tabular" style={{ color: PULSE_COLOR }}>
                      +{identity.pulse.today}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-500">
                    Built from real activity, capped per action and per day.
                  </p>
                </ScoreCard>

                <ScoreCard
                  eyebrow="STREAKS"
                  value={identity.streaks.lifetime}
                  tier={`${identity.streaks.activeCount} active · ${identity.streaks.expiredCount} expired`}
                  color={STREAK_COLOR}
                  icon={<Link2 className="h-4 w-4" />}
                >
                  <p className="text-slate-400">
                    Lifetime connections are unique players and never decrease.
                  </p>
                  {identity.streaks.bestDays > 0 && (
                    <p className="mt-1 text-slate-500">Longest active streak: {identity.streaks.bestDays} days</p>
                  )}
                </ScoreCard>
              </div>

              <section className={`${panelClass} p-4`}>
                <SectionHeader
                  eyebrow="Reputation"
                  title="How AURA is earned"
                  action={
                    <span className="text-xs text-slate-500">
                      Daily cap {identity.aura.rules.dailyEarnCap}
                    </span>
                  }
                />
                <ul className="space-y-1.5">
                  {identity.aura.breakdown.map((signal) => (
                    <li
                      key={signal.id}
                      className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-black/20 p-2.5"
                    >
                      <span
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: `${AURA_COLOR}1a`, color: AURA_COLOR }}
                      >
                        {identityIcons[signal.id] ?? <Sparkles className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-100">{signal.label}</span>
                          <span className="text-[10px] uppercase tracking-wide text-slate-600">
                            +{signal.points} · {signal.dailyCap}/day
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-slate-500">{signal.description}</p>
                      </div>
                      <span className="font-mono-tabular text-xs font-bold" style={{ color: AURA_COLOR }}>
                        {signal.earned}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className={`${panelClass} p-4`}>
                <SectionHeader eyebrow="Activity" title="PULSE today" />
                <ul className="space-y-1.5">
                  {identity.pulse.breakdown.map((signal) => {
                    const share = signal.dailyCap > 0 ? signal.todayEvents / signal.dailyCap : 0;
                    return (
                      <li key={signal.id} className="rounded-xl border border-white/8 bg-black/20 p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-slate-100">{signal.label}</span>
                          <span className="font-mono-tabular text-[11px] text-slate-400">
                            {signal.todayPoints} pts · {signal.todayEvents}/{signal.dailyCap} today
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, Math.round(share * 100))}%`,
                              background: PULSE_COLOR,
                            }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-500">{signal.description}</p>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className={`${panelClass} p-4`}>
                <SectionHeader
                  eyebrow="Connections"
                  title="Streaks"
                  action={
                    <Badge tone="violet">
                      {identity.streaks.activeCount} active
                    </Badge>
                  }
                />
                {identity.streaks.active.length === 0 && identity.streaks.expired.length === 0 ? (
                  <EmptyState
                    icon={<Link2 className="h-6 w-6" />}
                    title="No connections yet"
                    description="Accept a friend request or send one. Every unique player you connect with becomes a lifetime STREAK."
                    action={
                      <button type="button" onClick={() => onNavigate('friends')} className={btnSecondary}>
                        Find friends
                      </button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    <div>
                      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Active
                      </div>
                      {identity.streaks.active.length === 0 ? (
                        <p className="text-xs text-slate-500">No streaks are active right now.</p>
                      ) : (
                        <ul className="grid gap-1.5 sm:grid-cols-2">
                          {identity.streaks.active.slice(0, 8).map((connection) => (
                            <li
                              key={connection.id}
                              className="flex items-center gap-2 rounded-lg border border-white/8 bg-black/20 px-2.5 py-2"
                            >
                              <AvatarCircle name={connection.displayName} size={26} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-semibold text-slate-100">
                                  {connection.displayName}
                                </div>
                                <div className="truncate text-[11px] text-slate-500">@{connection.handle}</div>
                              </div>
                              <span className="font-mono-tabular text-[11px]" style={{ color: STREAK_COLOR }}>
                                {connection.activeDays}d
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Expired
                      </div>
                      {identity.streaks.expired.length === 0 ? (
                        <p className="text-xs text-slate-500">No expired connections.</p>
                      ) : (
                        <ul className="grid gap-1.5 sm:grid-cols-2">
                          {identity.streaks.expired.slice(0, 6).map((connection) => (
                            <li
                              key={connection.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-white/6 bg-black/15 px-2.5 py-2 text-[11px] text-slate-400"
                            >
                              <span className="truncate">@{connection.handle}</span>
                              <span>{connection.bestDays}d best</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </section>

              <section className={`${panelClass} p-4`}>
                <SectionHeader
                  eyebrow="Milestones"
                  title="Recent achievements"
                  action={
                    <button type="button" onClick={() => onNavigate('achievements')} className={btnGhost}>
                      View all
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  }
                />
                <div className="mb-3 rounded-xl border border-white/8 bg-black/20 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span>Stages unlocked</span>
                    <span className="font-mono-tabular text-slate-200">
                      {identity.achievements.unlocked} / {identity.achievements.total}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (identity.achievements.unlocked /
                              Math.max(1, identity.achievements.total)) *
                              100
                          )
                        )}%`,
                        background: ACHIEVEMENT_COLOR,
                      }}
                    />
                  </div>
                </div>
                {identity.achievements.recent.length === 0 ? (
                  <EmptyState
                    icon={<Trophy className="h-6 w-6" />}
                    title="No achievements yet"
                    description="Furnish your space, meet players, build, shop and take part in the city to unlock milestones."
                  />
                ) : (
                  <ul className="space-y-1.5">
                    {identity.achievements.recent.slice(0, 4).map((award) => (
                      <li
                        key={`${award.id}-${award.stage}`}
                        className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-black/20 p-2.5"
                      >
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                          style={{ background: `${ACHIEVEMENT_COLOR}1a`, color: ACHIEVEMENT_COLOR }}
                        >
                          <Trophy className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-slate-100">
                            {award.name}
                            {award.label ? ` · ${award.label}` : ''}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">{award.category}</div>
                        </div>
                        <span className="text-[11px] text-slate-500">{timeAgo(award.awardedAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          ) : (
            <LoadingState label="Loading your profile…" />
          )}
        </div>
      </div>
    </div>
  );
}
