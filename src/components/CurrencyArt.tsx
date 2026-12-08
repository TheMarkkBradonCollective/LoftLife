import React from 'react';

/**
 * The physical money of LoftLife, drawn as money.
 *
 * Yuanzi is a paper banknote: a wide note with a guilloche field, a serial, a
 * seal and the amount printed on it. Tongbao is a cast coin with a square hole.
 * Neither uses a dollar sign, and both scale cleanly from a 28px chip to a
 * full wallet card on a phone.
 */

export type CurrencyKind = 'yuanzi' | 'tongbao';

const amountText = (value: number) =>
  Math.trunc(Number(value) || 0).toLocaleString('en-US');

export function currencyGlyph(currency: CurrencyKind) {
  return currency === 'yuanzi' ? '元' : '通';
}

export function moneyLabel(currency: CurrencyKind, amount: number) {
  return `${currencyGlyph(currency)} ${amountText(amount)}`;
}

/** A single Yuanzi banknote, with the amount printed on the paper. */
export function YuanziNote({
  amount,
  className = '',
  compact = false,
  showName = true,
}: {
  amount: number;
  className?: string;
  compact?: boolean;
  showName?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-[#7f6a34]/60 shadow-[0_6px_18px_rgba(0,0,0,0.35)] ${className}`}
      style={{
        background:
          'linear-gradient(135deg, #d9e8c4 0%, #c3ddb0 38%, #a8cf9a 100%)',
        aspectRatio: compact ? '2.2 / 1' : '2.05 / 1',
        minWidth: compact ? 72 : 148,
      }}
      aria-label={`${amountText(amount)} Yuanzi banknote`}
      role="img"
    >
      <svg
        viewBox="0 0 200 98"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern id="yuanzi-guilloche" width="14" height="14" patternUnits="userSpaceOnUse">
            <path d="M0 14 L14 0 M-4 4 L4 -4 M10 18 L18 10" stroke="#6f8f62" strokeWidth="0.45" opacity="0.5" />
          </pattern>
        </defs>
        <rect width="200" height="98" fill="url(#yuanzi-guilloche)" />
        <rect x="4" y="4" width="192" height="90" rx="6" fill="none" stroke="#5f7d55" strokeWidth="1" opacity="0.7" />
        <circle cx="160" cy="52" r="30" fill="none" stroke="#5f7d55" strokeWidth="1" opacity="0.45" />
        <circle cx="160" cy="52" r="22" fill="none" stroke="#5f7d55" strokeWidth="0.7" opacity="0.35" />
        <text x="22" y="60" fontSize="42" fill="#4d6a45" opacity="0.28" fontWeight="700" fontFamily="serif">
          元
        </text>
      </svg>
      <div className="relative flex h-full flex-col justify-between p-2">
        <div className="flex items-start justify-between gap-1">
          <span className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#3f5a38]">
            LoftLife · Yuanzi
          </span>
          <span className="rounded-sm border border-[#3f5a38]/50 px-1 text-[7px] font-bold text-[#3f5a38]">
            LL
          </span>
        </div>
        <div className="flex items-end justify-between gap-1">
          <div>
            {showName && (
              <span className="block text-[7px] font-semibold uppercase tracking-[0.16em] text-[#3f5a38]/80">
                Paper money
              </span>
            )}
            <span className="font-mono-tabular text-lg font-bold leading-none text-[#274022]">
              {currencyGlyph('yuanzi')} {amountText(amount)}
            </span>
          </div>
          {!compact && (
            <span className="font-mono-tabular text-[6px] tracking-[0.12em] text-[#3f5a38]/70">
              LL 4820 · 0117
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** A cast Tongbao coin with the traditional square hole. */
export function TongbaoCoin({
  amount,
  className = '',
  compact = false,
  showName = true,
}: {
  amount: number;
  className?: string;
  compact?: boolean;
  showName?: boolean;
}) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div
        className="relative shrink-0 rounded-full border border-[#7a4b22]/70 shadow-[0_4px_14px_rgba(0,0,0,0.4)]"
        style={{
          width: compact ? 38 : 64,
          height: compact ? 38 : 64,
          background:
            'radial-gradient(circle at 34% 28%, #f0c48e 0%, #d9a066 38%, #b47a45 72%, #8a5a30 100%)',
        }}
        aria-label={`${amountText(amount)} Tongbao coins`}
        role="img"
      >
        <div className="absolute inset-[16%] rounded-full border border-[#7a4b22]/40" />
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-[#6b3f1c]/70 bg-[#3a2413]"
          style={{ width: '34%', height: '34%' }}
        />
        {!compact && (
          <>
            <span className="absolute left-1/2 top-[13%] -translate-x-1/2 font-serif text-[9px] font-bold text-[#5b3616]">
              通
            </span>
            <span className="absolute bottom-[12%] left-1/2 -translate-x-1/2 font-serif text-[9px] font-bold text-[#5b3616]">
              寶
            </span>
          </>
        )}
      </div>
      <div className="min-w-0">
        {showName && (
          <span className="block text-[8px] font-semibold uppercase tracking-[0.14em] text-[#d9a066]/80">
            Coins
          </span>
        )}
        <span className="font-mono-tabular text-base font-bold leading-tight text-[#f6d7b0]">
          {currencyGlyph('tongbao')} {amountText(amount)}
        </span>
      </div>
    </div>
  );
}

/** Small inline balance chip used in headers, lists and receipts. */
export function CurrencyChip({
  currency,
  amount,
  className = '',
}: {
  currency: CurrencyKind;
  amount: number;
  className?: string;
}) {
  const isNote = currency === 'yuanzi';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-tabular text-xs font-bold ${
        isNote
          ? 'border-[#7f9a6a]/40 bg-[#c9e5c0]/12 text-[#d7edc9]'
          : 'border-[#b47a45]/40 bg-[#d9a066]/12 text-[#f3cfa4]'
      } ${className}`}
      title={isNote ? 'Yuanzi — paper money' : 'Tongbao — coins'}
    >
      <span aria-hidden="true" className="font-serif">
        {currencyGlyph(currency)}
      </span>
      {amountText(amount)}
    </span>
  );
}

/** The two wallet balances side by side, with the physical money drawn. */
export function CurrencyStack({
  yuanzi,
  tongbao,
  className = '',
}: {
  yuanzi: number;
  tongbao: number;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`}>
      <YuanziNote amount={yuanzi} compact />
      <div className="flex items-center rounded-lg border border-[#b47a45]/35 bg-[#2a1c10]/60 px-2">
        <TongbaoCoin amount={tongbao} compact />
      </div>
    </div>
  );
}
