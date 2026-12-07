import React, { useMemo, useState } from 'react';
import { Backpack, Lock, Search, Shirt, Sofa, Sparkles, X } from 'lucide-react';
import { CLOTHING_CATEGORIES } from '../../shared/character.mjs';
import type { InventoryEntry } from '../net/api';
import { useSession } from '../session';

interface InventoryModalProps {
  open: boolean;
  onClose: () => void;
  /** Outfit changes happen at the home closet, never in the shop. */
  onOpenCloset?: () => void;
}

const panel = 'bg-[#15181c]/97 text-slate-100 border-white/15';

const categoryLabel = (entry: InventoryEntry) => {
  if (entry.kind === 'furniture') return 'Furniture';
  const match = CLOTHING_CATEGORIES.find((category) => category.slot === entry.category);
  return match?.label ?? 'Wardrobe';
};

const dateLabel = (at: number) => {
  const date = new Date(Number(at) || 0);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

/**
 * Everything the account owns, grouped by category. This is a read-only view of
 * ownership: wearing a piece happens at the home closet, and placing furniture
 * happens in the room editor.
 */
export const InventoryModal: React.FC<InventoryModalProps> = ({ open, onClose, onOpenCloset }) => {
  const { inventory, status } = useSession();
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const present = new Set<string>();
    for (const entry of inventory) {
      present.add(entry.kind === 'furniture' ? 'furniture' : entry.category ?? 'top');
    }
    const wardrobe = CLOTHING_CATEGORIES.filter((entry) => present.has(entry.slot)).map((entry) => ({
      id: entry.id,
      label: entry.label,
    }));
    if (present.has('furniture')) wardrobe.push({ id: 'furniture', label: 'Furniture' });
    return wardrobe;
  }, [inventory]);

  const items = useMemo(() => {
    const search = query.trim().toLowerCase();
    return inventory.filter((entry) => {
      const entryCategory = entry.kind === 'furniture' ? 'furniture' : entry.category ?? 'top';
      if (category !== 'all' && entryCategory !== category) return false;
      if (!search) return true;
      return `${entry.name ?? entry.catalogId} ${entry.catalogId} ${entryCategory}`
        .toLowerCase()
        .includes(search);
    });
  }, [inventory, category, query]);

  if (!open) return null;

  const clothingCount = inventory.filter((entry) => entry.kind === 'clothing').length;
  const furnitureCount = inventory.filter((entry) => entry.kind === 'furniture').length;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div className={`flex max-h-[88vh] w-[min(820px,96vw)] flex-col overflow-hidden rounded-2xl border ${panel}`}>
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white">
            <Backpack className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold">Inventory</h2>
            <p className="text-[10px] uppercase tracking-[0.16em] text-slate-500">
              {clothingCount} wardrobe · {furnitureCount} furniture
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inventory"
            className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/8 px-4 py-2">
          <div className="flex min-w-[160px] flex-1 items-center gap-1.5 rounded-lg border border-white/12 bg-black/30 px-2 py-1 sm:max-w-[240px]">
            <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your items…"
              aria-label="Search owned items"
              className="w-full bg-transparent text-[11px] text-white outline-none placeholder:text-slate-500"
            />
          </div>
          <div className="flex flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setCategory('all')}
              aria-pressed={category === 'all'}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-semibold ${
                category === 'all' ? 'bg-white text-[var(--ll-ink)]' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              All
            </button>
            {categories.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setCategory(entry.id)}
                aria-pressed={category === entry.id}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-semibold ${
                  category === entry.id ? 'bg-white text-[var(--ll-ink)]' : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {entry.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-y-auto p-4">
          {status === 'guest' ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center">
              <Lock className="mx-auto h-5 w-5 text-slate-500" />
              <p className="mt-2 text-xs font-semibold text-slate-300">Guest visits cannot own items</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Sign in to keep a wardrobe, furniture and saved outfits across devices.
              </p>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center">
              <Sparkles className="mx-auto h-5 w-5 text-slate-500" />
              <p className="mt-2 text-xs font-semibold text-slate-300">
                {inventory.length === 0 ? 'Nothing owned yet' : 'Nothing matches that filter'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {inventory.length === 0
                  ? 'Buy clothing and furniture from the LoftLife shops to fill this up.'
                  : 'Try another category or clear the search.'}
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((entry) => (
                <li
                  key={entry.id ?? `${entry.kind}-${entry.catalogId}`}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-3"
                >
                  <div className="flex items-start gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/30 text-slate-300">
                      {entry.kind === 'clothing' ? (
                        <Shirt className="h-3.5 w-3.5" />
                      ) : (
                        <Sofa className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-100">
                        {entry.name ?? entry.catalogId}
                      </p>
                      <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                        {categoryLabel(entry)}
                        {entry.kind === 'clothing' && entry.variations === 'color' ? ' · colour options' : ''}
                      </p>
                    </div>
                    {entry.qty > 1 && (
                      <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono-tabular text-[10px] text-slate-300">
                        ×{entry.qty}
                      </span>
                    )}
                  </div>
                  {entry.description && (
                    <p className="mt-2 line-clamp-2 text-[10px] leading-snug text-slate-400">
                      {entry.description}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
                    <span>Owned {dateLabel(entry.acquiredAt)}</span>
                    <span className="font-mono-tabular">
                      {entry.pricePaid === null || entry.pricePaid === undefined
                        ? 'Free'
                        : `₥ ${entry.pricePaid.toLocaleString()}`}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-white/8 px-4 py-2 text-[10px] text-slate-500">
          <span>Wear owned pieces at your home closet. Owned furniture is placed in your room editor.</span>
          {onOpenCloset && (
            <button
              type="button"
              onClick={onOpenCloset}
              className="ml-auto rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
            >
              Open closet
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
