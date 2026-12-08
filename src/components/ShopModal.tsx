import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  Loader2,
  Search,
  Shirt,
  ShoppingBag,
  Sofa,
  Store,
  Wallet,
} from 'lucide-react';
import { CATALOG_CATEGORIES } from '../../shared/catalog/expansion.mjs';
import { CLOTHING_CATEGORIES, DEFAULT_AVATAR } from '../../shared/character.mjs';
import { OUTFIT_COLORS, getCatalogItem } from '../game/catalog';
import { catalogPreviewUrl } from '../game/catalogExpansion';
import { assetUrl } from '../game/assets/assetUrl';
import { ModelInspector } from './ModelInspector';
import { api, ApiError, type ShopEntry } from '../net/api';
import { useSession } from '../session';
import type { AvatarConfig, ShoeStyleId } from '../game/types';
import { CharacterPreview } from './CharacterPreview';
import { Dialog } from '../hud/primitives';
import { CurrencyChip, moneyLabel } from './CurrencyArt';

const labelFor = (item: ShopEntry) =>
  item.label ??
  item.id
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const slotLabel = (slot: string | undefined) =>
  CLOTHING_CATEGORIES.find((entry) => entry.slot === slot)?.label ?? 'Wardrobe';

/** The price in the currency the server quotes it in. */
const priceLabel = (item: ShopEntry) => moneyLabel(item.currency, item.price);

/** The shop is where pieces are browsed and bought; outfits change at home. */
type Tab = 'wardrobe' | 'furniture' | 'general';

interface ShopModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'furniture' | 'clothing' | 'general';
  readOnly?: boolean;
}

export const ShopModal: React.FC<ShopModalProps> = ({ open, onClose, initialTab = 'furniture', readOnly = false }) => {
  const { wallet, bank, inventory, buy, status, profile } = useSession();
  const [furniture, setFurniture] = useState<ShopEntry[]>([]);
  const [clothing, setClothing] = useState<ShopEntry[]>([]);
  const [general, setGeneral] = useState<ShopEntry[]>([]);
  const [tab, setTab] = useState<Tab>(initialTab === 'clothing' ? 'wardrobe' : initialTab);
  const [payment, setPayment] = useState<'wallet' | 'card'>('wallet');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [preview, setPreview] = useState<ShopEntry | null>(null);
  const [confirming, setConfirming] = useState<ShopEntry | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [colour, setColour] = useState<string>(OUTFIT_COLORS[0]?.hex ?? '#e6dfd3');
  const [visibleCount, setVisibleCount] = useState(48);

  useEffect(() => {
    if (open) {
      setTab(initialTab === 'clothing' ? 'wardrobe' : initialTab);
      setCategory('all');
      setQuery('');
      setPreview(null);
      setConfirming(null);
      setError(null);
      setFlash(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setVisibleCount(48);
  }, [tab, category, query]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .shop()
      .then((payload) => {
        if (cancelled) return;
        setFurniture(payload.furniture);
        setClothing(payload.clothing);
        setGeneral(payload.general ?? []);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load the shop.');
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const owned = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of inventory) map.set(entry.catalogId, entry.qty);
    return map;
  }, [inventory]);

  const clothingCategories = useMemo(
    () =>
      CLOTHING_CATEGORIES.filter((entry) => clothing.some((item) => item.slot === entry.slot)).map((entry) => ({
        id: entry.id,
        label: entry.label,
        value: entry.slot,
      })),
    [clothing]
  );

  const furnitureCategories = useMemo(
    () =>
      CATALOG_CATEGORIES.filter((entry) => furniture.some((item) => item.category === entry.id)).map((entry) => ({
        id: entry.id,
        label: entry.label,
        value: entry.id,
      })),
    [furniture]
  );

  const items = useMemo(() => {
    const search = query.trim().toLowerCase();
    const matches = (item: ShopEntry) =>
      !search ||
      `${labelFor(item)} ${item.description ?? ''} ${item.category ?? ''} ${item.slot ?? ''}`
        .toLowerCase()
        .includes(search);
    if (tab === 'wardrobe') {
      return clothing.filter(
        (item) => (category === 'all' || item.slot === category) && matches(item)
      );
    }
    if (tab === 'general') return general;
    return furniture.filter(
      (item) => (category === 'all' || item.category === category) && matches(item)
    );
  }, [tab, clothing, furniture, general, category, query]);

  const selectedCatalog = tab === 'furniture' && preview ? getCatalogItem(preview.id) : undefined;

  /** Live character preview wearing the selected piece in the chosen colour. */
  const previewConfig: AvatarConfig = useMemo(() => {
    const base: AvatarConfig = profile?.avatar ?? (DEFAULT_AVATAR as AvatarConfig);
    if (!preview || preview.kind !== 'clothing') return base;
    switch (preview.slot) {
      case 'top':
        return { ...base, topStyle: preview.id as AvatarConfig['topStyle'], topColor: colour };
      case 'bottom':
        return { ...base, bottomStyle: preview.id as AvatarConfig['bottomStyle'], bottomColor: colour };
      case 'shoes':
        return { ...base, shoeStyle: preview.id as ShoeStyleId, shoeColor: colour };
      case 'accessory':
        return { ...base, accessory: preview.id as AvatarConfig['accessory'] };
      case 'jewelry':
        return { ...base, jewelry: preview.id as AvatarConfig['jewelry'] };
      case 'carry':
        return { ...base, carry: preview.id as AvatarConfig['carry'] };
      default:
        return base;
    }
  }, [preview, profile?.avatar, colour]);

  if (!open) return null;

  const affordable = (item: ShopEntry) => {
    const currency = item.currency;
    // Catalogue items are always paid from the wallet in their own currency;
    // only the general store also accepts the TG-Bank card.
    if (item.kind === 'general' && payment === 'card') {
      return (bank?.account.balances?.[currency] ?? 0) >= item.price;
    }
    return wallet[currency] >= item.price;
  };

  const purchase = async (item: ShopEntry) => {
    if (readOnly) return;
    if (status !== 'online') {
      setError('Sign in to buy items.');
      return;
    }
    setBusyId(item.id);
    setError(null);
    setConfirming(null);
    try {
      const result = await buy(item.id, item.kind === 'general' ? payment : 'wallet');
      const balance = result?.wallet?.[item.currency];
      setFlash(
        `${labelFor(item)} · ${priceLabel(item)} paid. ${
          item.kind === 'clothing'
            ? 'It is in your inventory — wear it at your home closet.'
            : item.kind === 'furniture'
              ? 'Place it from Edit Room → Furniture.'
              : 'Receipt saved to your wallet.'
        }${
          typeof balance === 'number' ? ` Balance ${moneyLabel(item.currency, balance)}.` : ''
        }`
      );
      window.setTimeout(() => setFlash(null), 4000);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Purchase failed');
    } finally {
      setBusyId(null);
    }
  };

  const catalogPreviewUrlFor = (item: ShopEntry) => {
    const entry = getCatalogItem(item.id);
    return entry ? catalogPreviewUrl(entry) : null;
  };

  const previewSupportsColour = preview?.kind === 'clothing' && preview.variations === 'color';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      variant="glass"
      size="xl"
      title="LoftLife Shops"
      eyebrow="Browsing and buying · outfits change at home"
      icon={<ShoppingBag className="h-5 w-5" />}
      headerExtra={
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <CurrencyChip currency="yuanzi" amount={wallet.yuanzi} />
          <CurrencyChip currency="tongbao" amount={wallet.tongbao} />
        </span>
      }
      bodyClassName="!p-0"
      closeLabel="Close shop"
      testId="shop-modal"
    >
      <div className="flex min-h-0 flex-col">
        <div className="flex min-h-[44px] items-center justify-between gap-2 border-b border-white/10 px-4 py-2 sm:hidden">
          <span className="text-xs font-semibold text-slate-400">Wallet</span>
          <span className="flex items-center gap-1.5">
            <CurrencyChip currency="yuanzi" amount={wallet.yuanzi} />
            <CurrencyChip currency="tongbao" amount={wallet.tongbao} />
          </span>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 px-4 py-2 no-scrollbar">
          {([
            ['wardrobe', 'Clothing', Shirt],
            ['furniture', 'Furniture', Sofa],
            ['general', 'General Store', Store],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setCategory('all');
                setPreview(null);
                setConfirming(null);
              }}
              aria-pressed={tab === id}
              className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === id ? 'bg-white text-[var(--ll-ink)]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        {tab !== 'general' && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-white/8 px-4 py-2">
            <div className="flex min-h-[44px] min-w-[160px] flex-1 items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2 py-1 sm:max-w-[240px]">
              <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Search ${tab === 'wardrobe' ? 'the wardrobe' : 'the catalog'}…`}
                aria-label={tab === 'wardrobe' ? 'Search clothing' : 'Search furniture'}
                className="w-full bg-transparent text-xs text-white outline-none placeholder:text-slate-500"
              />
            </div>
            <div className="flex flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setCategory('all')}
                aria-pressed={category === 'all'}
                className={`min-h-[44px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  category === 'all' ? 'bg-white text-[var(--ll-ink)]' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                All
              </button>
              {(tab === 'wardrobe' ? clothingCategories : furnitureCategories).map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setCategory(entry.value)}
                  aria-pressed={category === entry.value}
                  className={`min-h-[44px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    category === entry.value
                      ? 'bg-white text-[var(--ll-ink)]'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <span className="font-mono-tabular text-xs text-slate-500">{items.length} items</span>
          </div>
        )}

        {tab === 'general' && (
          <div className="flex flex-wrap items-center gap-2 border-b border-white/8 px-4 py-2">
            <span className="mr-1 text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
              Pay with
            </span>
            {([
              ['wallet', 'Wallet', Wallet],
              ['card', 'TG-Bank card', CreditCard],
            ] as const).map(([method, label, Icon]) => (
              <button
                key={method}
                type="button"
                onClick={() => setPayment(method)}
                className={`flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  payment === method
                    ? 'bg-[var(--ll-lamp)] text-[var(--ll-ink)]'
                    : 'bg-white/8 text-slate-300 hover:bg-white/15'
                }`}
              >
                <Icon className="h-3 w-3" /> {label}
              </button>
            ))}
          </div>
        )}

        {(error || flash) && (
          <div
            className={`border-b px-4 py-2 text-xs ${
              error
                ? 'border-red-500/20 bg-red-500/10 text-red-200'
                : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-100'
            }`}
          >
            {error ?? flash}
          </div>
        )}

        {preview && (
          <div className="grid shrink-0 gap-3 border-b border-white/8 p-3 sm:grid-cols-[210px_minmax(0,1fr)] sm:p-4">
            <div className="h-44 overflow-hidden rounded-xl border border-white/10 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.10),rgba(0,0,0,0.35))] sm:h-52">
              {preview.kind === 'clothing' ? (
                <CharacterPreview config={previewConfig} className="h-full w-full" compact />
              ) : selectedCatalog ? (
                <ModelInspector
                  catalogId={preview.id}
                  colour={selectedCatalog.defaultColor}
                  label={labelFor(preview)}
                  fallbackSrc={preview.preview ? assetUrl(preview.preview) : undefined}
                  className="h-full w-full"
                />
              ) : (
                <img
                  src={preview.preview ? assetUrl(preview.preview) : ''}
                  alt={`${labelFor(preview)} preview`}
                  className="h-full w-full object-contain"
                />
              )}
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
                {preview.kind === 'clothing' ? `Try on · ${slotLabel(preview.slot)}` : 'Inspect in 3D'}
              </span>
              <h3 className="mt-1 text-sm font-bold text-white">{labelFor(preview)}</h3>
              {preview.description && (
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{preview.description}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="font-mono-tabular text-sm font-bold text-[var(--ll-lamp)]">
                  {priceLabel(preview)}
                </span>
                {(owned.get(preview.id) ?? 0) > 0 && (
                  <span className="rounded-full bg-emerald-400/12 px-2 py-0.5 text-xs font-bold uppercase tracking-[0.1em] text-emerald-200">
                    Owned
                  </span>
                )}
                {preview.variations === 'color' && <span className="text-xs text-slate-500">Colour options</span>}
              </div>
              {previewSupportsColour && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {OUTFIT_COLORS.slice(0, 14).map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.label}
                      aria-label={`Preview in ${swatch.label}`}
                      aria-pressed={colour === swatch.hex}
                      onClick={() => setColour(swatch.hex)}
                      className={`h-11 w-11 rounded-full border p-0 ${
                        colour === swatch.hex ? 'border-white ring-2 ring-white/40' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                </div>
              )}
              <div className="mt-auto flex items-center gap-2 pt-3">
                {confirming?.id === preview.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void purchase(preview)}
                      disabled={busyId === preview.id}
                      className="flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--ll-lamp)] px-3 py-1.5 text-xs font-bold text-[var(--ll-ink)]"
                    >
                      {busyId === preview.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                      Confirm {priceLabel(preview)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className="min-h-[44px] rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={
                      readOnly ||
                      busyId === preview.id ||
                      (preview.kind === 'clothing' && (owned.get(preview.id) ?? 0) > 0) ||
                      !affordable(preview)
                    }
                    onClick={() => setConfirming(preview)}
                    className="min-h-[44px] rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[var(--ll-ink)] hover:bg-white/90 disabled:opacity-40"
                  >
                    {readOnly
                      ? 'Sign in to purchase'
                      : preview.kind === 'clothing' && (owned.get(preview.id) ?? 0) > 0
                        ? 'Owned'
                        : affordable(preview)
                          ? 'Buy'
                          : `Not enough ${preview.currency === 'yuanzi' ? 'Yuanzi' : 'Tongbao'}`}
                  </button>
                )}
                <span className="text-xs text-slate-500">Server-validated price</span>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3 sm:p-4">
          {items.length === 0 && (
            <p className="col-span-full py-6 text-center text-xs text-slate-500">
              {clothing.length + furniture.length === 0 ? 'Loading the catalog…' : 'No items match that search.'}
            </p>
          )}
          {items.slice(0, visibleCount).map((item) => {
            const count = owned.get(item.id) ?? 0;
            const canPay = affordable(item);
            const clothingOwned = item.kind === 'clothing' && count > 0;
            return (
              <article
                key={item.id}
                className={`flex flex-col gap-1.5 rounded-xl border p-2.5 ${
                  preview?.id === item.id
                    ? 'border-[var(--ll-lamp)]/70 bg-[var(--ll-lamp)]/10'
                    : 'border-white/10 bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setPreview(item);
                    setConfirming(null);
                    setColour(OUTFIT_COLORS[0]?.hex ?? '#e6dfd3');
                  }}
                  className="min-h-[44px] text-left"
                >
                  {(item.preview || catalogPreviewUrlFor(item)) && item.kind === 'furniture' && (
                    <span className="mb-1.5 flex h-16 items-center justify-center rounded-lg border border-white/5 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.10),rgba(0,0,0,0.28))]">
                      <img
                        src={(item.preview ? assetUrl(item.preview) : catalogPreviewUrlFor(item)) as string}
                        alt={`${labelFor(item)} preview`}
                        loading="lazy"
                        decoding="async"
                        className="h-[58px] w-full object-contain"
                      />
                    </span>
                  )}
                  <div className="flex items-start gap-1">
                    <span className="min-w-0 flex-1 text-xs font-semibold leading-tight text-slate-100">
                      {labelFor(item)}
                    </span>
                    {clothingOwned && (
                      <span className="shrink-0 rounded bg-emerald-400/12 px-1 py-0.5 text-xs font-bold uppercase text-emerald-200">
                        Owned
                      </span>
                    )}
                  </div>
                  <p className="text-xs uppercase tracking-[0.1em] text-slate-500">
                    {item.kind === 'clothing' ? slotLabel(item.slot) : item.kind === 'general' ? item.merchant ?? 'Store' : item.category ?? 'Furniture'}
                  </p>
                </button>
                <div className="mt-auto flex items-center justify-between gap-1 pt-1">
                  <span className="flex items-center gap-1 font-mono-tabular text-xs font-semibold text-[var(--ll-lamp)]">
                    <span aria-hidden="true" className="font-serif">
                      {item.currency === 'yuanzi' ? '元' : '通'}
                    </span>
                    {item.price.toLocaleString('en-US')}
                    <span className="text-xs font-normal text-slate-500">
                      {item.currency === 'yuanzi' ? 'Yuanzi' : 'Tongbao'}
                    </span>
                  </span>
                  {count > 1 && <span className="font-mono-tabular text-xs text-slate-400">×{count}</span>}
                  <button
                    type="button"
                    disabled={readOnly || busyId === item.id || clothingOwned || !canPay}
                    onClick={() => {
                      setPreview(item);
                      if (item.kind === 'clothing' || item.kind === 'furniture') setConfirming(item);
                      else void purchase(item);
                    }}
                    className="min-h-[44px] rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[var(--ll-ink)] hover:bg-white/90 disabled:opacity-40"
                  >
                    {busyId === item.id ? '…' : readOnly ? 'Sign in' : clothingOwned ? 'Owned' : canPay ? 'Buy' : 'Not enough'}
                  </button>
                </div>
              </article>
            );
          })}
          {items.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((count) => count + 48)}
              className="min-h-[44px] rounded-xl border border-white/20 bg-white/[0.08] p-3 text-xs font-semibold text-white hover:bg-white/15"
            >
              Show more
            </button>
          )}
        </div>

        <p className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">
          Every price is quoted in Yuanzi banknotes or Tongbao coins and validated by the server. Clothing lands in
          your inventory; wearing it happens at your home closet, and furniture is placed from the room editor.
        </p>
      </div>
    </Dialog>
  );
};
