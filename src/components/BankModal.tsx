import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  CreditCard,
  Loader2,
  ReceiptText,
} from 'lucide-react';
import { api, ApiError, type BankOverview, type CurrencyCode } from '../net/api';
import { useSession } from '../session';
import { Dialog } from '../hud/primitives';
import { CurrencyChip, moneyLabel } from './CurrencyArt';

interface BankModalProps {
  open: boolean;
  onClose: () => void;
  /** Set when the player is standing at an ATM; cash needs a physical machine. */
  atmId?: string;
}

const CURRENCIES: Array<{ id: CurrencyCode; label: string; caption: string }> = [
  { id: 'yuanzi', label: 'Yuanzi', caption: 'Banknotes' },
  { id: 'tongbao', label: 'Tongbao', caption: 'Coins' },
];

/**
 * TG-Banking. Both currencies are physical, so a deposit or withdrawal moves the
 * chosen currency between the wallet and the bank account at an ATM. Yuanzi and
 * Tongbao are separate balances everywhere and never convert into each other.
 */
export const BankModal: React.FC<BankModalProps> = ({ open, onClose, atmId }) => {
  const { wallet, bank, depositBank, withdrawBank, status } = useSession();
  const [overview, setOverview] = useState<BankOverview | null>(bank);
  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'history'>('deposit');
  const [currency, setCurrency] = useState<CurrencyCode>('yuanzi');
  const [amount, setAmount] = useState('');
  const [atm, setAtm] = useState(atmId ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setOverview(bank);
  }, [bank]);

  useEffect(() => {
    if (open) {
      setTab('deposit');
      setError(null);
      setNotice(null);
      setAmount('');
      setCurrency('yuanzi');
      setAtm(atmId ?? '');
    }
  }, [open, atmId]);

  useEffect(() => {
    if (!open || overview) return;
    let cancelled = false;
    api
      .bank()
      .then((payload) => {
        if (!cancelled) setOverview(payload);
      })
      .catch(() => {
        if (!cancelled) setError('Could not open your TG-Bank account.');
      });
    return () => {
      cancelled = true;
    };
  }, [open, overview]);

  const atms = overview?.atms ?? [];
  const activeAtm = useMemo(() => atms.find((entry) => entry.id === atm), [atms, atm]);
  const parsed = Math.floor(Number(amount));
  const walletBalance = currency === 'yuanzi' ? wallet.yuanzi : wallet.tongbao;
  const bankBalance =
    currency === 'yuanzi' ? overview?.account.balances.yuanzi ?? 0 : overview?.account.balances.tongbao ?? 0;

  if (!open) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (status !== 'online') {
      setError('Sign in to use TG-Banking.');
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(`Enter a whole ${currency === 'yuanzi' ? 'Yuanzi' : 'Tongbao'} amount greater than zero.`);
      return;
    }
    if (!atm) {
      setError('Physical currency moves at an ATM. Visit one in Hotel Plaza or Market Hall.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (tab === 'deposit') {
        await depositBank(currency, parsed, atm);
        setNotice(`Deposited ${moneyLabel(currency, parsed)} into TG-Banking.`);
      } else {
        await withdrawBank(currency, parsed, atm);
        setNotice(`Withdrew ${moneyLabel(currency, parsed)} from TG-Banking.`);
      }
      setAmount('');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The bank could not complete that transfer.');
    } finally {
      setBusy(false);
    }
  };

  const retainedMarks = overview?.account.retainedMarks ?? 0;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="glass"
      size="lg"
      title="TG-Banking"
      eyebrow={activeAtm ? `ATM · ${activeAtm.label}` : 'Online account access'}
      icon={<Building2 className="h-5 w-5" />}
      bodyClassName="!p-0"
      closeLabel="Close TG-Banking"
      testId="bank-modal"
    >
      <div className="flex min-h-0 flex-col">
        <div className="grid gap-3 border-b border-white/10 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div className="rounded-xl border border-cyan-300/25 bg-cyan-300/10 p-3">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-200/70">
              TG-Banking balances
            </span>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {CURRENCIES.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-white/10 bg-black/25 p-2">
                  <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                    {entry.label} · {entry.caption}
                  </span>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="font-mono-tabular text-lg font-bold text-cyan-100">
                      {moneyLabel(entry.id, overview?.account.balances?.[entry.id] ?? 0)}
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-400">
                      wallet {moneyLabel(entry.id, entry.id === 'yuanzi' ? wallet.yuanzi : wallet.tongbao)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 font-mono-tabular text-xs text-slate-400">
              {overview?.account.accountNumber ?? 'Opening account…'}
            </p>
            {retainedMarks > 0 && (
              <p className="mt-1 rounded bg-black/25 px-2 py-1 text-xs text-slate-500">
                Retained MARKS {retainedMarks.toLocaleString()} (audit only, not spendable)
              </p>
            )}
          </div>
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-slate-700 to-slate-900 p-3">
            <CreditCard className="h-5 w-5 text-cyan-200" />
            <p className="mt-5 font-mono-tabular text-sm tracking-[0.18em] text-white">
              {overview?.card.number ?? '•••• •••• •••• ••••'}
            </p>
            <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
              <span>{overview?.card.brand ?? 'TG-BANK'}</span>
              <span className="uppercase">{overview?.card.status ?? 'active'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/8 px-4 py-2 no-scrollbar">
          {(
            [
              ['deposit', 'Deposit', ArrowDownToLine],
              ['withdraw', 'Withdraw', ArrowUpFromLine],
              ['history', 'History', ReceiptText],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError(null);
                setNotice(null);
              }}
              className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === id ? 'bg-white text-[var(--ll-ink)]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        {(error || notice) && (
          <div
            role={error ? 'alert' : 'status'}
            className={`border-b px-4 py-2 text-xs ${
              error ? 'border-red-500/20 bg-red-500/10 text-red-200' : 'border-cyan-400/20 bg-cyan-400/10 text-cyan-100'
            }`}
          >
            {error ?? notice}
          </div>
        )}

        {tab === 'history' ? (
          <div className="overflow-y-auto p-4">
            {!overview || overview.payments.length === 0 ? (
              <p className="text-xs text-slate-500">No TG-Bank transactions yet.</p>
            ) : (
              <div className="divide-y divide-white/8">
                {overview.payments.map((payment) => (
                  <div key={payment.id} className="flex items-center gap-3 py-2 text-xs">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/8 text-slate-300">
                      {payment.method === 'card' ? (
                        <CreditCard className="h-3.5 w-3.5" />
                      ) : (
                        <Building2 className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold capitalize text-slate-200">
                        {payment.merchant ?? payment.kind}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{payment.kind}</span>
                        <span>· {payment.method}</span>
                        {payment.atmId ? <span>· {payment.atmId}</span> : null}
                        <span>· {new Date(payment.createdAt).toLocaleString()}</span>
                        {payment.currency === 'yuanzi' || payment.currency === 'tongbao' ? (
                          <CurrencyChip currency={payment.currency} amount={payment.amount} />
                        ) : (
                          <span className="rounded-full border border-slate-500/30 bg-slate-500/10 px-1.5 py-0.5 text-xs font-bold uppercase text-slate-400">
                            {payment.currency} (retired)
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-tabular text-slate-100">{payment.amount.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4 p-4 sm:grid-cols-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Currency</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {CURRENCIES.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setCurrency(entry.id)}
                    aria-pressed={currency === entry.id}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-semibold ${
                      currency === entry.id
                        ? 'border-cyan-300/70 bg-cyan-300/15 text-cyan-100'
                        : 'border-white/10 bg-white/5 text-slate-300'
                    }`}
                  >
                    <span className="block">{entry.label}</span>
                    <span className="font-mono-tabular text-xs opacity-80">
                      {moneyLabel(entry.id, entry.id === 'yuanzi' ? wallet.yuanzi : wallet.tongbao)} in wallet
                    </span>
                  </button>
                ))}
              </div>

              <label className="mt-4 block text-xs font-bold uppercase tracking-[0.16em] text-slate-500" htmlFor="bank-amount">
                Amount
              </label>
              <input
                id="bank-amount"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value.replace(/[^0-9]/g, ''))}
                placeholder="0"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 font-mono-tabular text-lg text-white outline-none focus:border-cyan-300/60"
              />
              <p className="mt-1 text-xs text-slate-500">
                Whole {currency === 'yuanzi' ? 'Yuanzi' : 'Tongbao'} only. The server validates the balance and amount.
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <CurrencyChip currency="yuanzi" amount={wallet.yuanzi} />
                <CurrencyChip currency="tongbao" amount={wallet.tongbao} />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500" htmlFor="bank-atm">
                ATM (required — money is physical)
              </label>
              <select
                id="bank-atm"
                value={atm}
                onChange={(event) => setAtm(event.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-xs text-white outline-none focus:border-cyan-300/60"
              >
                <option value="">Choose an ATM</option>
                {atms.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label} · {entry.district}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                Yuanzi banknotes and Tongbao coins only move between wallet and account at a TG-Bank ATM.
              </p>

              <div className="mt-5 rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-slate-400">
                <p className="font-semibold text-slate-200">{tab === 'deposit' ? 'Deposit' : 'Withdrawal'} summary</p>
                <p className="mt-1">
                  {moneyLabel(currency, Number.isFinite(parsed) ? parsed : 0)} ·{' '}
                  {tab === 'deposit' ? `wallet ${walletBalance.toLocaleString()}` : `bank ${bankBalance.toLocaleString()}`}
                </p>
                <p className="mt-1">At {activeAtm?.label ?? 'an ATM you choose'}</p>
              </div>

              <button
                type="submit"
                disabled={busy || status !== 'online'}
                className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-300 px-3 py-2 text-xs font-bold text-[var(--ll-ink)] hover:bg-cyan-200 disabled:opacity-40"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {tab === 'deposit' ? 'Deposit into TG-Bank' : 'Withdraw from TG-Bank'}
              </button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
};
