import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Minus,
  Move,
  Palette,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { COLLECTIONS } from '../../shared/catalog/expansion.mjs';
import { ASSET_FILTERS } from '../../shared/creator/library.mjs';
import {
  CREATOR_CATALOG,
  CREATOR_CATEGORIES,
  CREATOR_COVERAGE,
  CREATOR_LIBRARY_VERSION,
  creatorMetadataFor,
  creatorPreviewFor,
  filterCreatorAssets,
} from '../game/creatorLibrary';
import type { BuildAssetDetails, BuildController } from './types';
import { cx } from './primitives';

interface CreatorStudioProps {
  build: BuildController;
  touch: boolean;
  /** Mobile portrait: browse and details are separate segmented views. */
  portrait: boolean;
}

const PAGE_SIZE = 36;
const PAGE_STEP = 48;

const FILTER_LABELS = new Map(ASSET_FILTERS.map((entry) => [entry.id, entry.label]));
const CATEGORY_LABELS = new Map(CREATOR_CATEGORIES.map((entry) => [entry.id, entry.label]));

/** Identity details for one asset, resolved from the shared creator metadata. */
function detailsFor(catalogId: string): BuildAssetDetails | null {
  const item = CREATOR_CATALOG.find((entry) => entry.id === catalogId);
  if (!item) return null;
  return creatorMetadataFor(item) as BuildAssetDetails;
}

const Chip: React.FC<{
  children: React.ReactNode;
  active?: boolean;
  onClick: () => void;
  label?: string;
  count?: number;
}> = ({ children, active, onClick, label, count }) => (
  <button
    type="button"
    aria-pressed={active}
    aria-label={label ?? undefined}
    onClick={onClick}
    className={cx(
      'll-focus inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold transition-colors',
      active
        ? 'border-white bg-white text-[var(--ll-ink)]'
        : 'border-white/12 bg-white/[0.05] text-white/65 hover:border-white/30 hover:text-white'
    )}
  >
    {children}
    {typeof count === 'number' && (
      <span className={cx('font-mono-tabular text-[9px]', active ? 'text-black/45' : 'text-white/35')}>
        {count}
      </span>
    )}
  </button>
);

const MetaRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-start justify-between gap-2 py-1">
    <dt className="shrink-0 text-[10px] uppercase tracking-[0.1em] text-white/40">{label}</dt>
    <dd className="min-w-0 text-right text-[11px] font-medium text-white/85">{children}</dd>
  </div>
);

/**
 * Creator Studio — the asset browser inside the build sheet.
 *
 * Browse column: 13 creator shelves, search, material/interaction filters and a
 * windowed preview grid. Details column: the metadata a player needs before
 * committing (id, dimensions, version, real interaction, placement rules) plus
 * the customization the asset actually supports (variations, finishes, colour
 * and scale). Picking a card starts placement through the existing controller.
 */
export const CreatorStudio: React.FC<CreatorStudioProps> = ({ build, touch, portrait }) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [collection, setCollection] = useState('all');
  const [category, setCategory] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [panel, setPanel] = useState<'browse' | 'details'>('browse');

  const filtered = useMemo(
    () =>
      filterCreatorAssets(CREATOR_CATALOG, {
        query,
        category,
        filter,
        collection,
      }),
    [query, category, filter, collection]
  );

  // Never mount thousands of preview images at once; each filter change starts
  // the window again, exactly like the old strip's reset behaviour.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, category, filter, collection]);

  const details = build.placingDetails ?? build.selectedDetails;
  // The swatch the player actually applied, so choosing a finish or colour is
  // visible in the pane instead of only on the ghost.
  const activeFinish = build.placing?.finish ?? build.selected?.finish ?? null;
  const activeColor = build.placing?.color ?? build.selected?.color ?? null;
  const selectedUidCount = build.selectedUids.length;
  const detailItem = details ? CREATOR_CATALOG.find((entry) => entry.id === details.id) : null;
  const previewUrl = detailItem ? creatorPreviewFor(detailItem) : null;
  const finishRoles = useMemo(() => {
    const groups = new Map<string, BuildAssetDetails['finishes']>();
    for (const finish of details?.finishes ?? []) {
      const list = groups.get(finish.role) ?? [];
      list.push(finish);
      groups.set(finish.role, list);
    }
    return [...groups.entries()];
  }, [details]);

  const pick = (catalogId: string) => {
    build.onPickCatalog(catalogId);
    if (portrait) setPanel('details');
  };

  const browse = (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      {/* Category shelves */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar" role="group" aria-label="Asset categories">
        <Chip active={category === 'all'} onClick={() => setCategory('all')} count={CREATOR_CATALOG.length}>
          All
        </Chip>
        {CREATOR_CATEGORIES.map((entry) => (
          <Chip
            key={entry.id}
            active={category === entry.id}
            onClick={() => setCategory(entry.id)}
            label={`${entry.label} assets`}
            count={CREATOR_COVERAGE.byCategory[entry.id] ?? 0}
          >
            {entry.label}
          </Chip>
        ))}
      </div>

      {/* Search + filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex min-w-[150px] flex-1 items-center gap-1.5 rounded-lg border border-white/12 bg-black/25 px-2 py-1">
          <Search className="h-3 w-3 text-white/40" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${CREATOR_CATALOG.length.toLocaleString()} LoftLife assets…`}
            aria-label="Search the creator asset library"
            className="w-full bg-transparent text-[11px] text-white outline-none placeholder:text-white/35"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear asset search"
              className="ll-focus inline-flex h-5 w-5 items-center justify-center rounded text-white/45 hover:text-white"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
        <label className="sr-only" htmlFor="creator-collection">
          Themed collection
        </label>
        <select
          id="creator-collection"
          value={collection}
          onChange={(event) => setCollection(event.target.value)}
          className="rounded-lg border border-white/12 bg-black/40 px-2 py-1 text-[11px] text-white/85"
        >
          <option value="all">All collections</option>
          {COLLECTIONS.map((entry: { id: string; label: string }) => (
            <option key={entry.id} value={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {(ASSET_FILTERS as { id: string; label: string }[]).map((entry) => (
          <Chip key={entry.id} active={filter === entry.id} onClick={() => setFilter(entry.id)}>
            {entry.label}
          </Chip>
        ))}
        <span className="ml-auto shrink-0 font-mono-tabular text-[10px] text-white/40">
          {filtered.length.toLocaleString()} of {CREATOR_CATALOG.length.toLocaleString()}
          {category !== 'all' ? ` · ${CATEGORY_LABELS.get(category) ?? category}` : ''}
        </span>
      </div>

      {/* Results */}
      <div
        className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4"
        aria-label="Asset results"
      >
        {filtered.slice(0, visibleCount).map((item) => {
          const active = details?.id === item.id;
          const meta = creatorMetadataFor(item);
          const variants = meta.family?.variants.length ?? 1;
          const finishes = meta.finishes.length;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              aria-label={`Place ${item.name}`}
              onClick={() => pick(item.id)}
              className={cx(
                'll-focus flex min-h-[112px] flex-col gap-1 rounded-xl border p-1.5 text-left transition-colors',
                active
                  ? 'border-white bg-white text-[var(--ll-ink)]'
                  : 'border-white/12 bg-white/[0.05] text-white hover:border-white/30 hover:bg-white/10'
              )}
            >
              <span
                className={cx(
                  'flex h-[62px] w-full items-center justify-center rounded-lg',
                  active ? 'bg-black/5' : 'bg-black/25'
                )}
              >
                {item.availability === 'incomplete' ? (
                  <span className="px-1 text-center text-[9px] font-semibold text-amber-300">
                    Model incomplete
                  </span>
                ) : (
                  <img
                    src={creatorPreviewFor(item)}
                    alt={`${item.name} preview`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-contain"
                  />
                )}
              </span>
              <span className="line-clamp-2 text-[11px] font-semibold leading-tight">{item.name}</span>
              <span
                className={cx(
                  'flex items-center gap-1 font-mono-tabular text-[9px]',
                  active ? 'text-black/50' : 'text-white/40'
                )}
              >
                {item.size[0]}×{item.size[1]}m
                <span aria-hidden="true">·</span>
                {meta.interaction.label}
                {variants > 1 && <span title={`${variants} variations`}>· {variants} vars</span>}
                {finishes > 0 && <span title={`${finishes} finishes`}>· {finishes} fin</span>}
              </span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="col-span-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-4 text-[11px] text-white/50">
            No assets match that search and filter. Try a different shelf, filter or search term.
          </p>
        )}
        {filtered.length > visibleCount && (
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + PAGE_STEP)}
            className={cx(
              'll-focus col-span-full inline-flex items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/[0.08] text-[11px] font-semibold text-white hover:bg-white/15',
              touch ? 'min-h-[44px]' : 'min-h-[38px]'
            )}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Show {Math.min(PAGE_STEP, filtered.length - visibleCount)} more
          </button>
        )}
      </div>

      <p className="text-[10px] text-white/35">
        Library v{CREATOR_LIBRARY_VERSION} · {CREATOR_COVERAGE.families} asset families ·{' '}
        {CREATOR_COVERAGE.themed.toLocaleString()} collection pieces
      </p>
    </div>
  );

  const detailPane = (
    <aside
      className={cx(
        'flex flex-col gap-2 rounded-xl border border-white/12 bg-black/25 p-2',
        portrait ? 'w-full' : 'w-[248px] shrink-0 overflow-y-auto'
      )}
      aria-label="Asset details"
    >
      {details && previewUrl ? (
        <>
          <div className="flex items-start gap-2">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-black/35">
              <img
                src={previewUrl}
                alt={`${details.name} preview`}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-contain"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-bold text-white">{details.name}</p>
              <p className="truncate text-[10px] text-white/45">
                {details.categoryLabel} · {details.subcategoryLabel}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1">
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-white/75">
                  {details.interaction.label}
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-semibold text-white/60">
                  v{details.version}
                </span>
                {details.price !== null && (
                  <span className="rounded bg-[var(--ll-lamp)]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#c5ffbc]">
                    ₥ {details.price}
                  </span>
                )}
              </div>
            </div>
          </div>

          {details.description && (
            <p className="text-[10px] leading-snug text-white/55">{details.description}</p>
          )}

          <dl className="divide-y divide-white/[0.06]">
            <MetaRow label="Asset ID">
              <span className="font-mono-tabular text-[10px] break-all">{details.id}</span>
            </MetaRow>
            <MetaRow label="Size">
              {details.size[0]}×{details.size[1]} m
              {details.placement.wallHeight ? ` · ${details.placement.wallHeight} m high` : ''}
            </MetaRow>
            <MetaRow label="Mount">{details.placement.layer === 'wall' ? 'Wall' : details.placement.layer === 'rug' ? 'Floor rug' : 'Floor'}</MetaRow>
            <MetaRow label="Availability">{details.availability}</MetaRow>
          </dl>

          <div className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5">
            <p className="text-[10px] font-semibold text-white/80">
              {details.interaction.supported ? `${details.interaction.verb} · supported` : 'Decorative only'}
            </p>
            <p className="mt-0.5 text-[9px] leading-snug text-white/40">
              {details.interaction.supported
                ? 'Click the object in the room to use it.'
                : 'No interaction is attached to this piece.'}
              {details.interaction.hooks.length > 0 &&
                ` Designed for ${details.interaction.hooks.join(', ')} — not connected yet.`}
            </p>
          </div>

          <section aria-label="Placement rules">
            <p className="mb-1 text-[9px] font-bold uppercase tracking-[0.12em] text-white/40">
              Placement
            </p>
            <ul className="space-y-0.5">
              {details.placement.rules.map((rule) => (
                <li key={rule} className="flex items-start gap-1 text-[10px] leading-snug text-white/60">
                  <Check className="mt-0.5 h-2.5 w-2.5 shrink-0 text-[var(--ll-lamp)]" aria-hidden="true" />
                  {rule}
                </li>
              ))}
            </ul>
          </section>

          {details.family && details.family.variants.length > 1 && (
            <section aria-label="Variations">
              <p className="mb-1 text-[9px] font-bold uppercase tracking-[0.12em] text-white/40">
                Variations · {details.family.name}
              </p>
              <div className="flex flex-wrap gap-1">
                {details.family.variants.map((variant) => (
                  <button
                    key={variant.catalogId}
                    type="button"
                    aria-pressed={variant.active}
                    aria-label={`Switch to ${variant.label}`}
                    onClick={() => build.onSetVariation(variant.catalogId)}
                    className={cx(
                      'll-focus min-h-[28px] rounded-md border px-1.5 text-[10px] font-semibold transition-colors',
                      variant.active
                        ? 'border-white bg-white text-[var(--ll-ink)]'
                        : 'border-white/12 text-white/65 hover:border-white/30 hover:text-white'
                    )}
                  >
                    {variant.label}
                  </button>
                ))}
              </div>
            </section>
          )}

          {finishRoles.length > 0 && (
            <section aria-label="Materials and finishes">
              <p className="mb-1 flex items-center gap-1 text-[9px] font-bold uppercase tracking-[0.12em] text-white/40">
                <Palette className="h-2.5 w-2.5" aria-hidden="true" /> Materials
              </p>
              <div className="space-y-1">
                {finishRoles.map(([role, finishes]) => (
                  <div key={role}>
                    <p className="text-[9px] capitalize text-white/35">{role}</p>
                    <div className="flex flex-wrap gap-1">
                      {finishes.map((finish) => (
                        <button
                          key={finish.id}
                          type="button"
                          title={`${finish.label} · ${finish.sheen}`}
                          aria-label={`Apply ${finish.label} ${role} finish`}
                          aria-pressed={activeFinish === finish.id}
                          onClick={() => build.onSetFinish(finish.id)}
                          className={cx(
                            'll-focus h-6 w-6 rounded-full border transition-transform hover:scale-110',
                            activeFinish === finish.id
                              ? 'border-white ring-2 ring-white/70 ring-offset-2 ring-offset-[#151222]'
                              : 'border-white/25'
                          )}
                          style={{ backgroundColor: finish.hex }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {details.colors.length > 0 && (
            <section aria-label="Colours">
              <p className="mb-1 text-[9px] font-bold uppercase tracking-[0.12em] text-white/40">
                Colour
              </p>
              <div className="flex flex-wrap gap-1">
                {details.colors.map((color) => (
                  <button
                    key={color.hex}
                    type="button"
                    title={color.label}
                    aria-label={`Recolour ${color.label}`}
                    aria-pressed={activeColor === color.hex}
                    onClick={() => build.onRecolor(color.hex)}
                    className={cx(
                      'll-focus h-6 w-6 rounded-full border transition-transform hover:scale-110',
                      activeColor === color.hex
                        ? 'border-white ring-2 ring-white/70 ring-offset-2 ring-offset-[#151222]'
                        : 'border-white/25'
                    )}
                    style={{ backgroundColor: color.hex }}
                  />
                ))}
              </div>
            </section>
          )}

          {(build.selected || build.placing) && (
            <section aria-label="Scale">
              <p className="mb-1 text-[9px] font-bold uppercase tracking-[0.12em] text-white/40">
                Scale
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => build.onScale(-0.05)}
                  aria-label="Scale down"
                  className="ll-focus inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/12 text-white/70 hover:bg-white/10"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                </button>
                <span
                  className="min-w-[42px] text-center font-mono-tabular text-[10px] text-white/65"
                  title={build.placing ? 'Placement scale' : 'Applies to the selected objects'}
                >
                  {build.placing ? `${Math.round(build.placing.scale * 100)}%` : '±5%'}
                </span>
                <button
                  type="button"
                  onClick={() => build.onScale(0.05)}
                  aria-label="Scale up"
                  className="ll-focus inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/12 text-white/70 hover:bg-white/10"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                </button>
                <span className="ml-auto text-[9px] text-white/35">Grid footprint stays fixed</span>
              </div>
            </section>
          )}

          {build.selected && (
            <div className="flex flex-wrap gap-1 border-t border-white/10 pt-1.5">
              <QuickAction label="Move" icon={<Move className="h-3 w-3" aria-hidden="true" />} onClick={build.onStartMove} />
              {!build.selected.isWall && (
                <QuickAction label="Rotate" icon={<RotateCw className="h-3 w-3" aria-hidden="true" />} onClick={build.onRotate} />
              )}
              <QuickAction label="Duplicate" icon={<Copy className="h-3 w-3" aria-hidden="true" />} onClick={build.onDuplicate} />
              <QuickAction label="Delete" icon={<Trash2 className="h-3 w-3" aria-hidden="true" />} onClick={build.onDelete} danger />
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 px-2 py-6 text-center">
          <Sparkles className="h-4 w-4 text-white/30" aria-hidden="true" />
          <p className="text-[11px] font-semibold text-white/60">Pick an asset</p>
          <p className="text-[10px] leading-snug text-white/35">
            Tap any card to start placing it. Details, variations and finishes appear here.
          </p>
        </div>
      )}
    </aside>
  );

  if (portrait) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div
          role="group"
          aria-label="Browse or details"
          className="flex items-center gap-1 rounded-lg bg-black/30 p-0.5"
        >
          <button
            type="button"
            aria-pressed={panel === 'browse'}
            onClick={() => setPanel('browse')}
            className={cx(
              'll-focus min-h-[34px] flex-1 rounded-md text-[11px] font-semibold',
              panel === 'browse' ? 'bg-white text-[var(--ll-ink)]' : 'text-white/60'
            )}
          >
            Browse
          </button>
          <button
            type="button"
            aria-pressed={panel === 'details'}
            onClick={() => setPanel('details')}
            className={cx(
              'll-focus min-h-[34px] flex-1 rounded-md text-[11px] font-semibold',
              panel === 'details' ? 'bg-white text-[var(--ll-ink)]' : 'text-white/60'
            )}
          >
            Details{selectedUidCount > 1 ? ` (${selectedUidCount})` : ''}
          </button>
        </div>
        {panel === 'browse' ? browse : detailPane}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 gap-2">
      {browse}
      {detailPane}
    </div>
  );
};

const QuickAction: React.FC<{
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}> = ({ label, icon, onClick, danger }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className={cx(
      'll-focus inline-flex min-h-[30px] items-center gap-1 rounded-md border px-1.5 text-[10px] font-semibold',
      danger
        ? 'border-rose-400/25 text-rose-100 hover:bg-rose-500/15'
        : 'border-white/12 text-white/75 hover:bg-white/10'
    )}
  >
    {icon}
    {label}
  </button>
);
