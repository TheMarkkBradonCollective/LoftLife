import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  CircleDollarSign,
  Clock3,
  Loader2,
  ReceiptText,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { api, ApiError, type LedgerEntry } from '../net/api';
import { useSession } from '../session';

interface WalletModalProps {
  open: boolean;
  onClose: () => void;
  onOpenBank?: () => void;
}

const panel = 'bg-[#15181c]/97 text-slate-100 border-white/15';
const MARKS = '₥';

type Filter = 'all' | 'completed' | 'failed' | 'refunded';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'completed', label: 'Completed' },
  { id: 'failed', label: 'Failed' },
  { id: 'refunded', label: 'Refunded' },
];

const formatMarks = (value: number) =>
  `${MARKS} ${Math.trunc(Number(value) || 0).toLocaleString('en-US')}`;

const dateLabel = (at: number) => {
  const date = new Date(Number(at) || 0);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

const statusStyle = (status: LedgerEntry['status']) =>
  status === 'failed'
    ? 'bg-red-500/12 text-red-200 border-red-400/25'
    : status === 'refunded'
      ? 'bg-amber-400/12 text-amber-200 border-amber-300/25'
      : 'bg-emerald-400/12 text-emerald-200 border-emerald-300/25';

const rowIcon = (entry: LedgerEntry) => {
  if (entry.status === 'failed') return <Clock3 className="h-3.5 w-3.5" />;
  if (entry.delta > 0) return <ArrowDownLeft className="h-3.5 w-3.5" />;
  return <ArrowUpRight className="h-3.5 w-3.5" />;
};

/**
 * The player's MARKS wallet: one currency, its balance, and the append-only
 * history of every completed, failed and refunded transaction.
 */
export const WalletModal: React.FC<WalletModalProps> = ({ open, onClose, onOpenBank }) => {
  const { wallet, status, claimDaily } = useSession();
  const [history, setHistory] = useState<LedgerEntry[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    if (status !== 'online') {
      setHistory([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setHistory(await api.walletHistory(80));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not load your wallet history.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    if (!open) return;
    setFilter('all');
    setNotice(null);
    void load();
  }, [open, load]);

  const rows = useMemo(
    () => (filter === 'all' ? history : history.filter((entry) => entry.status === filter)),
    [history, filter]
  );

  const claim = async () => {
    setClaiming(true);
    setError(null);
    setNotice(null);
    try {
      await claimDaily();
      setNotice('Daily reward claimed.');
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The reward could not be claimed.');
    } finally {
      setClaiming(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div className={`flex max-h-[88vh] w-[min(760px,96vw)] flex-col overflow-hidden rounded-2xl border ${panel}`}>
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--ll-lamp)] text-[#10171a]">
            <CircleDollarSign className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold tracking-tight">MARKS Wallet</h2>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
              LoftLife's currency · synced to your account
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void load()}
              aria-label="Refresh wallet history"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close wallet"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="grid gap-3 border-b border-white/8 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div className="rounded-xl border border-[var(--ll-lamp)]/30 bg-[var(--ll-lamp)]/8 p-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--ll-lamp)]/80">
              MARKS balance
            </span>
            <p className="mt-1 font-mono-tabular text-3xl font-bold text-white">
              {formatMarks(wallet.marks)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              One currency for every LoftLife shop, service and reward.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                Cash on hand
              </span>
              <p className="mt-1 font-mono-tabular text-lg font-semibold text-lime-200">
                {formatMarks(wallet.cash)}
              </p>
              <p className="mt-1 text-[10px] leading-snug text-slate-500">
                Physical MARKS. Deposit or withdraw at a TG-Bank ATM.
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => void claim()}
                disabled={claiming || status !== 'online'}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--ll-lamp)] px-2 py-1.5 text-[11px] font-bold text-[#10171a] hover:brightness-105 disabled:opacity-40"
              >
                {claiming ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                Daily reward
              </button>
              {onOpenBank && (
                <button
                  type="button"
                  onClick={onOpenBank}
                  className="rounded-lg border border-white/15 px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                >
                  TG-Banking
                </button>
              )}
            </div>
          </div>
        </div>

        {(error || notice) && (
          <div
            className={`border-b px-4 py-2 text-xs ${
              error
                ? 'border-red-500/20 bg-red-500/10 text-red-200'
                : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-100'
            }`}
          >
            {error ?? notice}
          </div>
        )}

        <div className="flex items-center gap-1 border-b border-white/8 px-4 py-2">
          <ReceiptText className="mr-1 h-3.5 w-3.5 text-slate-500" />
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setFilter(entry.id)}
              aria-pressed={filter === entry.id}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                filter === entry.id ? 'bg-white text-[var(--ll-ink)]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {entry.label}
            </button>
          ))}
          <span className="ml-auto font-mono-tabular text-[10px] text-slate-500">
            {rows.length} of {history.length}
          </span>
        </div>

        <div className="overflow-y-auto p-3">
          {status !== 'online' ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center text-xs text-slate-400">
              Sign in to see your MARKS balance and transaction history.
            </p>
          ) : rows.length === 0 && !loading ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center text-xs text-slate-400">
              {history.length === 0 ? 'No transactions yet.' : `No ${filter} transactions.`}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {rows.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-white/[0.03] p-2.5"
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      entry.status === 'failed'
                        ? 'bg-red-500/12 text-red-200'
                        : entry.delta > 0
                          ? 'bg-emerald-400/12 text-emerald-200'
                          : 'bg-white/8 text-slate-300'
                    }`}
                  >
                    {rowIcon(entry)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-slate-100">{entry.description}</p>
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${statusStyle(entry.status)}`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {dateLabel(entry.createdAt)}
                      {entry.account && entry.account !== 'wallet' ? ` · ${entry.account}` : ''}
                      {entry.failureCode ? ` · ${entry.failureCode.replace(/_/g, ' ')}` : ''}
                      {` · #${String(entry.id).slice(-6)}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`font-mono-tabular text-xs font-bold ${
                        entry.status === 'failed'
                          ? 'text-slate-500'
                          : entry.delta > 0
                            ? 'text-emerald-200'
                            : 'text-slate-100'
                      }`}
                    >
                      {entry.delta > 0 ? '+' : ''}
                      {entry.delta.toLocaleString()}
                    </p>
                    <p className="font-mono-tabular text-[10px] text-slate-500">
                      {formatMarks(entry.balanceAfter)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {loading && (
            <p className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading your history…
            </p>
          )}
        </div>

        <footer className="flex items-center gap-2 border-t border-white/8 px-4 py-2 text-[10px] text-slate-500">
          <BadgeCheck className="h-3.5 w-3.5 text-emerald-300" />
          Every balance change is validated and recorded on the server.
        </footer>
      </div>
    </div>
  );
};
