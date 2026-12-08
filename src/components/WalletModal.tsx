import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Clock3,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { api, ApiError, type CurrencyCode, type LedgerEntry } from '../net/api';
import { useSession } from '../session';
import { Dialog, HudIconButton } from '../hud/primitives';
import { CurrencyChip, TongbaoCoin, YuanziNote, moneyLabel } from './CurrencyArt';

interface WalletModalProps {
  open: boolean;
  onClose: () => void;
  onOpenBank?: () => void;
}

type Filter = 'all' | 'completed' | 'failed' | 'refunded';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'completed', label: 'Completed' },
  { id: 'failed', label: 'Failed' },
  { id: 'refunded', label: 'Refunded' },
];

const CURRENCIES: Array<{ id: CurrencyCode; label: string }> = [
  { id: 'yuanzi', label: 'Yuanzi' },
  { id: 'tongbao', label: 'Tongbao' },
];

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

const isActiveCurrency = (currency: string): currency is CurrencyCode =>
  currency === 'yuanzi' || currency === 'tongbao';

/** A ledger row's currency, drawn as the physical money it is. */
const RowCurrency = ({ entry }: { entry: LedgerEntry }) =>
  isActiveCurrency(entry.currency) ? (
    <CurrencyChip currency={entry.currency} amount={Math.abs(entry.delta)} />
  ) : (
    <span className="rounded-full border border-slate-500/30 bg-slate-500/10 px-1.5 py-0.5 text-xs font-bold uppercase tracking-[0.08em] text-slate-400">
      {entry.currency.toUpperCase()} (retired)
    </span>
  );

/**
 * The player's wallet: Yuanzi banknotes, Tongbao coins, a player-to-player
 * payment form and the append-only history of every transaction. Every balance
 * and every payment is validated and recorded by the server.
 */
export const WalletModal: React.FC<WalletModalProps> = ({ open, onClose, onOpenBank }) => {
  const { wallet, status, claimDaily, transfer } = useSession();
  const [history, setHistory] = useState<LedgerEntry[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [payHandle, setPayHandle] = useState('');
  const [payCurrency, setPayCurrency] = useState<CurrencyCode>('yuanzi');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [paying, setPaying] = useState(false);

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
    setSendOpen(false);
    setPayHandle('');
    setPayAmount('');
    setPayNote('');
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
      setNotice('Daily reward claimed: Yuanzi banknotes and Tongbao coins added to your wallet.');
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The reward could not be claimed.');
    } finally {
      setClaiming(false);
    }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Math.floor(Number(payAmount));
    if (!payHandle.trim()) {
      setError('Enter the handle of the player you want to pay.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(`Enter a whole ${payCurrency === 'yuanzi' ? 'Yuanzi' : 'Tongbao'} amount greater than zero.`);
      return;
    }
    setPaying(true);
    setError(null);
    setNotice(null);
    try {
      await transfer(payHandle.trim().replace(/^@/, ''), payCurrency, amount, payNote.trim() || undefined);
      setNotice(`Paid ${moneyLabel(payCurrency, amount)} to @${payHandle.trim().replace(/^@/, '')}.`);
      setPayHandle('');
      setPayAmount('');
      setPayNote('');
      setSendOpen(false);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The payment could not be completed.');
    } finally {
      setPaying(false);
    }
  };

  const retained = wallet.retained ?? { marks: 0, cash: 0 };
  const hasRetained = retained.marks > 0 || retained.cash > 0;

  if (!open) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="glass"
      size="lg"
      title="Wallet"
      eyebrow="Yuanzi banknotes · Tongbao coins"
      icon={<WalletIcon className="h-5 w-5" />}
      headerExtra={
        <HudIconButton
          label="Refresh wallet history"
          icon={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}
          onClick={() => void load()}
          loading={loading}
        />
      }
      bodyClassName="!p-0"
      closeLabel="Close wallet"
      testId="wallet-modal"
    >
      <div className="flex min-h-0 flex-col">
        <div className="grid gap-3 border-b border-white/10 px-4 py-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#7f9a6a]/30 bg-[#172016]/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#d7edc9]/80">
                Yuanzi · paper money
              </span>
            </div>
            <YuanziNote amount={wallet.yuanzi} className="mt-2 w-full" />
            <p className="mt-2 text-xs text-slate-400">Banknotes in your wallet. Spend them in shops and services.</p>
          </div>
          <div className="rounded-xl border border-[#b47a45]/30 bg-[#241810]/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#f3cfa4]/80">
                Tongbao · coins
              </span>
            </div>
            <div className="mt-3 flex items-center justify-center rounded-lg bg-black/20 py-3">
              <TongbaoCoin amount={wallet.tongbao} />
            </div>
            <p className="mt-2 text-xs text-slate-400">Coins kept separately from Yuanzi. Used for small purchases and fares.</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-white/10 px-4 py-3">
          <button
            type="button"
            onClick={() => void claim()}
            disabled={claiming || status !== 'online'}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[var(--ll-lamp)] px-3 py-1.5 text-xs font-bold text-[var(--ll-ink)] hover:brightness-105 disabled:opacity-40"
          >
            {claiming ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
            Daily reward
          </button>
          <button
            type="button"
            onClick={() => setSendOpen((value) => !value)}
            disabled={status !== 'online'}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-40"
          >
            {sendOpen ? <X className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
            {sendOpen ? 'Cancel payment' : 'Pay a player'}
          </button>
          {onOpenBank && (
            <button
              type="button"
              onClick={onOpenBank}
              className="min-h-[44px] rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              TG-Banking
            </button>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <CurrencyChip currency="yuanzi" amount={wallet.yuanzi} />
            <CurrencyChip currency="tongbao" amount={wallet.tongbao} />
          </div>
        </div>

        {sendOpen && (
          <form onSubmit={send} className="grid gap-3 border-b border-white/10 px-4 py-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500" htmlFor="pay-handle">
                Player handle
              </label>
              <input
                id="pay-handle"
                value={payHandle}
                onChange={(event) => setPayHandle(event.target.value)}
                placeholder="@handle"
                maxLength={32}
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-[var(--ll-lamp)]/60"
              />
              <label className="mt-2 block text-xs font-bold uppercase tracking-[0.14em] text-slate-500" htmlFor="pay-note">
                Note (optional)
              </label>
              <input
                id="pay-note"
                value={payNote}
                onChange={(event) => setPayNote(event.target.value)}
                maxLength={120}
                placeholder="Thanks for the help!"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white outline-none focus:border-[var(--ll-lamp)]/60"
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Currency</span>
              <div className="grid grid-cols-2 gap-2">
                {CURRENCIES.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setPayCurrency(entry.id)}
                    aria-pressed={payCurrency === entry.id}
                    className={`min-h-[44px] rounded-xl border px-2 py-2 text-left text-xs font-semibold ${
                      payCurrency === entry.id
                        ? 'border-[var(--ll-lamp)]/60 bg-[var(--ll-lamp)]/12 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    <span className="block">{entry.label}</span>
                    <span className="font-mono-tabular text-xs text-slate-400">
                      {entry.id === 'yuanzi' ? wallet.yuanzi.toLocaleString() : wallet.tongbao.toLocaleString()} available
                    </span>
                  </button>
                ))}
              </div>
              <label className="mt-2 block text-xs font-bold uppercase tracking-[0.14em] text-slate-500" htmlFor="pay-amount">
                Amount
              </label>
              <input
                id="pay-amount"
                inputMode="numeric"
                value={payAmount}
                onChange={(event) => setPayAmount(event.target.value.replace(/[^0-9]/g, ''))}
                placeholder="0"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 font-mono-tabular text-lg text-white outline-none focus:border-[var(--ll-lamp)]/60"
              />
              <button
                type="submit"
                disabled={paying || status !== 'online'}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--ll-lamp)] px-3 py-2 text-xs font-bold text-[var(--ll-ink)] hover:brightness-105 disabled:opacity-40"
              >
                {paying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Send {payAmount ? moneyLabel(payCurrency, Number(payAmount)) : 'payment'}
              </button>
            </div>
          </form>
        )}

        {(error || notice) && (
          <div
            className={`border-b px-4 py-2 text-xs ${
              error
                ? 'border-red-500/20 bg-red-500/10 text-red-200'
                : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-100'
            }`}
            role={error ? 'alert' : 'status'}
          >
            {error ?? notice}
          </div>
        )}

        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/8 px-4 py-2 no-scrollbar">
          <span className="mr-1 text-xs font-semibold text-slate-500">History</span>
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setFilter(entry.id)}
              aria-pressed={filter === entry.id}
              className={`min-h-[44px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                filter === entry.id ? 'bg-white text-[var(--ll-ink)]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              {entry.label}
            </button>
          ))}
          <span className="ml-auto font-mono-tabular text-xs text-slate-500">
            {rows.length} of {history.length}
          </span>
        </div>

        <div className="overflow-y-auto p-3">
          {status !== 'online' ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center text-xs text-slate-400">
              Sign in to see your Yuanzi and Tongbao balances and transaction history.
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
                        className={`rounded-full border px-1.5 py-0.5 text-xs font-bold uppercase tracking-[0.1em] ${statusStyle(entry.status)}`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <RowCurrency entry={entry} />
                      <span className="text-xs text-slate-500">{dateLabel(entry.createdAt)}</span>
                      {entry.account && entry.account !== 'wallet' ? (
                        <span className="text-xs text-slate-500">· {entry.account}</span>
                      ) : null}
                      {entry.failureCode ? (
                        <span className="text-xs text-slate-500">· {entry.failureCode.replace(/_/g, ' ')}</span>
                      ) : null}
                    </div>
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
                    <p className="font-mono-tabular text-xs text-slate-500">
                      {isActiveCurrency(entry.currency)
                        ? `${moneyLabel(entry.currency, entry.balanceAfter)} left`
                        : `#${String(entry.id).slice(-6)}`}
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

        <footer className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <BadgeCheck className="h-3.5 w-3.5 text-[var(--ll-live)]" />
            Every balance change is validated and recorded on the server.
          </div>
          {hasRetained && (
            <p className="mt-1.5 rounded-lg border border-slate-500/20 bg-slate-500/8 px-2 py-1.5 text-xs leading-relaxed text-slate-500">
              Retained MARKS balance from before the two-currency revival: {retained.marks.toLocaleString()} marks
              {retained.cash > 0 ? ` · ${retained.cash.toLocaleString()} cash` : ''}. Kept for audit only — it is not
              spendable and does not convert into Yuanzi or Tongbao.
            </p>
          )}
        </footer>
      </div>
    </Dialog>
  );
};
