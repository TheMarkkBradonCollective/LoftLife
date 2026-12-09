import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CEILING_FINISHES,
  FLOOR_FINISHES,
  LIGHTING_MOODS,
  WALL_FINISHES,
} from '../../shared/meridian-room-design.mjs';
import {
  FURNITURE_CATALOGUE,
  MAX_FURNITURE_SCALE,
  MIN_FURNITURE_SCALE,
  clampPlacementToVolume,
  furnitureById,
  volumeCentre,
} from '../../shared/meridian-furniture-catalogue.mjs';
import { shellById } from '../../shared/meridian-shells.mjs';
import { shellVolume } from '../../shared/meridian-coordinates.mjs';
import {
  api,
  type MeridianAsset,
  type MeridianAssetCategory,
  type MeridianEditableShell,
  type MeridianFurniturePlacement,
  type MeridianRoomDashboard,
  type MeridianRoomDesign,
  type MeridianRoomDesignRevision,
} from '../net/api';
import { MeridianAssetLibrary } from './MeridianAssetLibrary';
import { MeridianRoomDashboardView } from './MeridianRoomDashboard';
import {
  ArrowLeft,
  Box,
  Building2,
  ChevronDown,
  ChevronRight,
  Layers,
  Loader2,
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  PencilRuler,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';

/**
 * Meridian design studio workspace.
 *
 * A management workspace, not a developer panel: floor and room hierarchy on
 * the left, the live 3D room in the centre, the asset library and properties on
 * the right, and publish/history in the footer. The renderer's studio bridge
 * frames the selected room and applies the draft to that one shell only.
 *
 * Assets are the same design-persistence system as Phase 3: a placement pins
 * `{ assetId, assetVersion, w, d, h }` and every publish is a new revision.
 */

const FINISH_LABELS: Record<string, string> = {
  oak_parquet: 'Oak parquet',
  pale_ash: 'Pale ash',
  travertine: 'Travertine',
  terrazzo: 'Terrazzo',
  polished_concrete: 'Polished concrete',
  dark_walnut: 'Dark walnut',
  veined_marble: 'Veined marble',
  wool_carpet: 'Wool carpet',
  warm_chalk: 'Warm chalk',
  linen: 'Linen',
  sage: 'Sage',
  charcoal: 'Charcoal',
  bronze: 'Bronze',
  ivory: 'Ivory',
  clay: 'Clay',
  ink: 'Ink',
  fluted_timber: 'Fluted timber',
  glazed_brick: 'Glazed brick',
  plaster_white: 'Plaster white',
  exposed_concrete: 'Exposed concrete',
  timber_slat: 'Timber slat',
  coffered: 'Coffered',
  skylit: 'Skylit',
};

const SUPPORTED_FEATURES = [
  { id: 'reading_nook', label: 'Reading nook' },
  { id: 'planter_bed', label: 'Planter bed' },
  { id: 'display_table', label: 'Display table' },
  { id: 'stage', label: 'Stage' },
];

const MOOD_LABELS: Record<string, string> = {
  morning: 'Morning',
  day: 'Day',
  evening: 'Evening',
  night: 'Night',
};

type Tab = 'assets' | 'contents' | 'finishes' | 'lighting' | 'history';
type Screen = 'design' | 'rooms';

export interface MeridianDesignEditorProps {
  open: boolean;
  currentShellId: string | null;
  shellId: string | null;
  draft: MeridianRoomDesign | null;
  selectedUid: string | null;
  canManageAssets: boolean;
  studioRoleLabel: string;
  onSelectShell: (shellId: string) => void;
  onDraftChange: (design: MeridianRoomDesign) => void;
  onSelectUid: (uid: string | null) => void;
  onClose: () => void;
}

function cloneDesign(design: MeridianRoomDesign): MeridianRoomDesign {
  return {
    ...design,
    materials: { ...design.materials },
    lighting: { ...design.lighting },
    furniture: [...(design.furniture ?? [])],
    placements: (design.placements ?? []).map((entry) => ({ ...entry })),
    features: [...(design.features ?? [])],
  };
}

let placementCounter = 0;
function newUid(): string {
  placementCounter += 1;
  return `p${Date.now().toString(36).slice(-4)}${placementCounter.toString(36)}`;
}

function floorLabel(level: number): string {
  return level === 0 ? 'B1' : level === 9 ? 'R' : `L${level}`;
}

function dateLabel(value: number | null | undefined): string {
  if (!value) return 'unpublished';
  try {
    return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
  } catch {
    return 'unknown';
  }
}

export function MeridianDesignEditor({
  open,
  currentShellId,
  shellId,
  draft,
  selectedUid,
  canManageAssets,
  studioRoleLabel,
  onSelectShell,
  onDraftChange,
  onSelectUid,
  onClose,
}: MeridianDesignEditorProps) {
  const [rooms, setRooms] = useState<MeridianEditableShell[]>([]);
  const [tab, setTab] = useState<Tab>('assets');
  const [screen, setScreen] = useState<Screen>('design');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<MeridianRoomDesignRevision[]>([]);
  const [loadKey, setLoadKey] = useState(0);
  const [roomQuery, setRoomQuery] = useState('');
  const [assets, setAssets] = useState<MeridianAsset[]>([]);
  const [categories, setCategories] = useState<MeridianAssetCategory[]>([]);
  const [collections, setCollections] = useState<string[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [dashboard, setDashboard] = useState<MeridianRoomDashboard | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [openFloors, setOpenFloors] = useState<number[]>([]);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const shell = shellId ? shellById(shellId) : null;
  const volume = shell ? shellVolume(shell) : null;
  const room = rooms.find((entry) => entry.id === shellId) ?? null;

  useEffect(() => {
    if (!room) return;
    setOpenFloors((current) => (current.includes(room.level) ? current : [...current, room.level]));
  }, [room]);
  const assetMap = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const dashboardRoom = useMemo(
    () => dashboard?.floors.flatMap((floor) => floor.rooms).find((entry) => entry.id === shellId) ?? null,
    [dashboard, shellId]
  );

  const selectedPlacement = useMemo(
    () => (draft?.placements ?? []).find((entry) => entry.uid === selectedUid) ?? null,
    [draft, selectedUid]
  );

  const refreshAssets = useCallback(async () => {
    setAssetsLoading(true);
    try {
      // Load archived rows too; the library panel filters them, and a manager
      // must be able to restore one without a second request.
      const payload = await api.meridianAssets({ archived: true });
      setAssets(payload.assets);
      setCategories(payload.categories);
      setCollections(payload.collections);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load the asset library.');
    } finally {
      setAssetsLoading(false);
    }
  }, []);

  const refreshDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      setDashboard(await api.meridianRooms());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load the room dashboard.');
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  /* Load the rooms this account may edit. */
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void api
      .meridianEditable()
      .then((payload) => {
        if (cancelled) return;
        const previewable = payload.shells.filter((entry) => entry.previewable !== false);
        setRooms(previewable);
        const preferred =
          previewable.find((entry) => entry.id === currentShellId)?.id ??
          previewable.find((entry) => entry.id === shellId)?.id ??
          // A known dressed interior gives first-time staff a real room to see
          // instead of whichever plan space happens to be first in the list.
          previewable.find((entry) => entry.id === 'meridian.l1.lobby-bar')?.id ??
          previewable[0]?.id ??
          null;
        if (preferred && preferred !== shellId) onSelectShell(preferred);
        if (!preferred) {
          setError(
            payload.shells.length > 0
              ? 'Suite interiors use the room editor, not the shell studio.'
              : 'This account has no room it may redesign.'
          );
        }
        return payload;
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load rooms.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    void refreshDashboard();
    void refreshAssets();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentShellId, loadKey]);

  /* Load the selected room's design. */
  useEffect(() => {
    if (!open || !shellId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMessage(null);
    void api
      .meridianDesign(shellId)
      .then((payload) => {
        if (!cancelled) onDraftChange(cloneDesign(payload.design));
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load this room.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    void api
      .meridianDesignHistory(shellId)
      .then((payload) => {
        if (!cancelled) setHistory(payload.revisions);
      })
      .catch(() => {
        if (!cancelled) setHistory([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, shellId]);

  const patchDraft = useCallback(
    (patch: Partial<MeridianRoomDesign>) => {
      const current = draftRef.current;
      if (!current) return;
      onDraftChange({ ...current, ...patch });
    },
    [onDraftChange]
  );

  const setMaterials = (key: 'floor' | 'wall' | 'ceiling', value: string) => {
    const current = draftRef.current;
    if (!current) return;
    onDraftChange({ ...current, materials: { ...current.materials, [key]: value } });
  };

  const setLighting = (patch: { mood?: string; lux?: number; colorTemp?: number }) => {
    const current = draftRef.current;
    if (!current) return;
    onDraftChange({ ...current, lighting: { ...current.lighting, ...patch } });
  };

  const addPlacement = (catalogId: string) => {
    const current = draftRef.current;
    if (!current || !volume) return;
    const entry = furnitureById(catalogId);
    if (!entry) return;
    const centre = volumeCentre(volume);
    const uid = newUid();
    const clamped = clampPlacementToVolume(volume, {
      catalogId,
      x: centre.x,
      z: centre.z,
      yaw: 0,
      scale: 1,
    });
    const placement: MeridianFurniturePlacement = {
      uid,
      catalogId,
      x: clamped.x,
      z: clamped.z,
      yaw: 0,
      scale: 1,
    };
    onDraftChange({ ...current, placements: [...(current.placements ?? []), placement] });
    onSelectUid(uid);
    setTab('contents');
    setMessage(`${entry.label} placed. Drag it in the room or use the controls.`);
  };

  const addAssetPlacement = (asset: MeridianAsset) => {
    const current = draftRef.current;
    if (!current || !volume) return;
    const dimensions = asset.dimensions;
    if (!(dimensions.w > 0 && dimensions.d > 0 && dimensions.h > 0)) {
      setError('That asset has no usable size. Re-import the model.');
      return;
    }
    const centre = volumeCentre(volume);
    const uid = newUid();
    const size = { w: dimensions.w, d: dimensions.d, h: dimensions.h };
    const clamped = clampPlacementToVolume(
      volume,
      { catalogId: '', x: centre.x, z: centre.z, yaw: 0, scale: 1 },
      size
    );
    const placement: MeridianFurniturePlacement = {
      uid,
      assetId: asset.id,
      assetVersion: asset.version,
      w: dimensions.w,
      d: dimensions.d,
      h: dimensions.h,
      x: clamped.x,
      z: clamped.z,
      yaw: 0,
      scale: 1,
    };
    onDraftChange({ ...current, placements: [...(current.placements ?? []), placement] });
    onSelectUid(uid);
    setTab('contents');
    setMessage(`${asset.name} placed at version ${asset.version}.`);
  };

  const patchPlacement = (uid: string, patch: Partial<MeridianFurniturePlacement>) => {
    const current = draftRef.current;
    if (!current) return;
    onDraftChange({
      ...current,
      placements: (current.placements ?? []).map((entry) =>
        entry.uid === uid ? { ...entry, ...patch } : entry
      ),
    });
  };

  const removePlacement = (uid: string) => {
    const current = draftRef.current;
    if (!current) return;
    onDraftChange({
      ...current,
      placements: (current.placements ?? []).filter((entry) => entry.uid !== uid),
    });
    if (selectedUid === uid) onSelectUid(null);
  };

  const toggleFeature = (featureId: string) => {
    const current = draftRef.current;
    if (!current) return;
    const features = new Set(current.features ?? []);
    if (features.has(featureId)) features.delete(featureId);
    else features.add(featureId);
    patchDraft({ features: [...features] });
  };

  const save = async () => {
    const current = draftRef.current;
    if (!current || !shellId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const payload = await api.publishMeridianDesign(shellId, current, current.revision ?? 0);
      onDraftChange(cloneDesign(payload.design));
      setMessage(`Published revision ${payload.design.revision}.`);
      const historyPayload = await api.meridianDesignHistory(shellId);
      setHistory(historyPayload.revisions);
      setRooms((previous) =>
        previous.map((entry) =>
          entry.id === shellId ? { ...entry, revision: payload.design.revision } : entry
        )
      );
      void refreshDashboard();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not publish this design.');
    } finally {
      setBusy(false);
    }
  };

  const rollback = async (revision: number) => {
    const current = draftRef.current;
    if (!current || !shellId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const payload = await api.revertMeridianDesign(shellId, revision, current.revision ?? 0);
      onDraftChange(cloneDesign(payload.design));
      setMessage(`Restored revision ${revision} as revision ${payload.design.revision}.`);
      const historyPayload = await api.meridianDesignHistory(shellId);
      setHistory(historyPayload.revisions);
      void refreshDashboard();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not restore that revision.');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const current = draftRef.current;
    if (!current || !shellId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const payload = await api.resetMeridianDesign(shellId, current.revision ?? 0);
      onDraftChange(cloneDesign(payload.design));
      setMessage(`Room reset to its original design as revision ${payload.design.revision}.`);
      const historyPayload = await api.meridianDesignHistory(shellId);
      setHistory(historyPayload.revisions);
      void refreshDashboard();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not reset this room.');
    } finally {
      setBusy(false);
    }
  };

  const selectRoom = (id: string) => {
    setScreen('design');
    onSelectShell(id);
  };

  if (!open) return null;

  const placeableRange = volume
    ? {
        minX: volume.x + volume.w * 0.08,
        maxX: volume.x + volume.w * 0.92,
        minZ: volume.z + volume.d * 0.08,
        maxZ: volume.z + volume.d * 0.92,
      }
    : null;

  const floors = [...new Set(rooms.map((entry) => entry.level))].sort((a, b) => a - b);
  const filteredRooms = rooms.filter((entry) => {
    if (!roomQuery.trim()) return true;
    const needle = roomQuery.trim().toLowerCase();
    return `${entry.name} ${entry.label} ${entry.id} ${entry.category}`.toLowerCase().includes(needle);
  });
  const selectedLabel = selectedPlacement?.assetId
    ? assetMap.get(selectedPlacement.assetId)?.name ?? 'Library asset'
    : selectedPlacement
      ? furnitureById(selectedPlacement.catalogId ?? '')?.label ?? selectedPlacement.catalogId
      : '';
  const selectedAsset = selectedPlacement?.assetId ? assetMap.get(selectedPlacement.assetId) : null;
  const selectedOutdated =
    Boolean(selectedAsset && selectedPlacement?.assetVersion) &&
    Number(selectedAsset?.currentVersion) > Number(selectedPlacement?.assetVersion);

  return (
    <div className="pointer-events-none fixed inset-0 z-[70] flex flex-col text-slate-100">
      {/* Header */}
      <header className="pointer-events-auto flex flex-none flex-wrap items-center gap-3 border-b border-white/10 bg-slate-950/95 px-3 py-2 shadow-xl backdrop-blur md:px-5">
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
          title="Return to the building"
        >
          <LogOut className="h-3.5 w-3.5" /> Return to world
        </button>
        <div className="min-w-0">
          <p className="text-[9px] font-semibold uppercase tracking-[0.26em] text-cyan-300/80">
            Meridian Design Studio
          </p>
          <div className="flex items-center gap-1.5 text-sm font-semibold">
            <span className="truncate">{shell?.name ?? 'Choose a room'}</span>
            {shell && <span className="text-[10px] font-normal text-slate-500">{shell.label} · {shell.category}</span>}
            <ChevronRight className="h-3 w-3 text-slate-600" />
            <span className="text-[10px] font-normal text-slate-400">
              {draft ? `revision ${draft.revision}` : 'no design loaded'}
            </span>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
          <span className="flex items-center gap-1 rounded-md border border-white/10 px-2 py-1">
            <Users className="h-3 w-3" /> {dashboardRoom?.occupancy ?? 0}/{dashboardRoom?.capacity ?? room?.capacity ?? 0}
          </span>
          <span className="rounded-md border border-white/10 px-2 py-1">{dateLabel(dashboardRoom?.updatedAt ?? room?.updatedAt)}</span>
          <span className="hidden rounded-md border border-white/10 px-2 py-1 sm:inline">{studioRoleLabel}</span>
          <button
            type="button"
            onClick={() => setScreen(screen === 'rooms' ? 'design' : 'rooms')}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 ${
              screen === 'rooms' ? 'border-cyan-300/50 bg-cyan-400/15 text-cyan-100' : 'border-white/10 hover:bg-white/10'
            }`}
          >
            <Building2 className="h-3 w-3" /> Room dashboard
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen((value) => !value)}
            className="rounded-md border border-white/10 p-1.5 hover:bg-white/10 md:hidden"
            title={panelOpen ? 'Show the room' : 'Show tools'}
          >
            {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      <div className="pointer-events-none relative min-h-0 flex-1">
      {screen === 'rooms' ? (
        <div className="pointer-events-auto absolute inset-0 overflow-hidden bg-slate-950/95 p-3 backdrop-blur md:p-5">
          <MeridianRoomDashboardView
            dashboard={dashboard}
            loading={dashboardLoading}
            assetCount={assets.filter((asset) => asset.status === 'available').length}
            onRefresh={() => void refreshDashboard()}
            onOpen={(target) => {
              if (target.editable) selectRoom(target.id);
              else setError('That suite uses the room editor, not the shell studio.');
            }}
          />
        </div>
      ) : (
        <>
          {/* Floor and room hierarchy */}
          <aside className="pointer-events-auto absolute bottom-0 left-0 top-0 hidden w-[280px] flex-col border-r border-white/10 bg-slate-950/92 backdrop-blur md:flex">
            <div className="border-b border-white/10 p-3">
              <p className="text-[10px] uppercase tracking-[0.22em] text-slate-500">Building hierarchy</p>
              <label className="mt-2 flex items-center gap-2 rounded-lg border border-white/10 bg-slate-900/70 px-2 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-500" />
                <input
                  value={roomQuery}
                  onChange={(event) => setRoomQuery(event.target.value)}
                  placeholder="Find a room"
                  className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-100 outline-none placeholder:text-slate-500"
                />
              </label>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
              {floors.map((level) => {
                const open = openFloors.includes(level);
                const count = filteredRooms.filter((entry) => entry.level === level).length;
                return (
                <div key={level} className="mb-1">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenFloors((current) =>
                        current.includes(level) ? current.filter((value) => value !== level) : [...current, level]
                      )
                    }
                    className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-1">
                      {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                      {floorLabel(level)}
                    </span>
                    <span className="text-[8px] text-slate-600">{count}</span>
                  </button>
                  {open && filteredRooms.filter((entry) => entry.level === level).map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => selectRoom(entry.id)}
                      className={`mb-0.5 flex w-full items-center justify-between gap-1 rounded-md px-1.5 py-1.5 text-left text-[11px] ${
                        entry.id === shellId
                          ? 'bg-cyan-400/15 text-cyan-100'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{entry.name}</span>
                        <span className="block truncate text-[9px] text-slate-500">{entry.category.replace(/_/g, ' ')} · cap {entry.capacity}</span>
                      </span>
                      <span className={`flex-none text-[9px] ${entry.revision > 0 ? 'text-cyan-300' : 'text-slate-600'}`}>
                        {entry.revision > 0 ? `r${entry.revision}` : '—'}
                      </span>
                    </button>
                  ))}
                </div>
                );
              })}
              {filteredRooms.length === 0 && (
                <p className="px-2 py-4 text-[11px] text-slate-500">No rooms match.</p>
              )}
            </div>
            <div className="border-t border-white/10 p-2">
              <p className="px-1 text-[9px] text-slate-500">
                {rooms.length} editable plan rooms · floors B1, L1, L2
              </p>
            </div>
          </aside>

          {/* Right workspace panel */}
          <section
            className={`pointer-events-auto absolute bottom-0 right-0 top-0 flex w-full flex-col border-l border-white/10 bg-slate-950/94 shadow-2xl backdrop-blur md:w-[420px] ${
              panelOpen ? '' : 'hidden'
            }`}
          >
            <div className="border-b border-white/10 px-3 py-2 md:hidden">
              <select
                value={shellId ?? ''}
                onChange={(event) => selectRoom(event.target.value)}
                className="w-full rounded-md border border-white/15 bg-slate-900 px-2 py-1.5 text-xs"
              >
                {rooms.length === 0 && <option value="">No editable rooms</option>}
                {rooms.map((entry) => (
                  <option key={entry.id} value={entry.id}>{floorLabel(entry.level)} · {entry.name}</option>
                ))}
              </select>
            </div>

            <nav className="flex border-b border-white/10 text-[10px] uppercase tracking-wider">
              {(
                [
                  ['assets', 'Assets'],
                  ['contents', 'Contents'],
                  ['finishes', 'Finishes'],
                  ['lighting', 'Lighting'],
                  ['history', 'History'],
                ] as [Tab, string][]
              ).map(([entry, label]) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => setTab(entry)}
                  className={`flex-1 px-1 py-2 ${
                    tab === entry ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-500 hover:bg-white/5'
                  }`}
                >
                  {label}
                  {entry === 'contents' && <span className="ml-1 text-[9px] text-slate-500">{draft?.placements?.length ?? 0}</span>}
                </button>
              ))}
            </nav>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {loading && (
                <p className="mb-2 flex items-center gap-2 text-[11px] text-slate-400"><Loader2 className="h-3 w-3 animate-spin" /> Loading the room…</p>
              )}
              {error && (
                <p className="mb-2 rounded-md border border-rose-400/40 bg-rose-500/10 px-2 py-1.5 text-[11px] text-rose-200">{error}</p>
              )}
              {message && (
                <p className="mb-2 rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-1.5 text-[11px] text-cyan-100">{message}</p>
              )}

              {tab === 'assets' && (
                <div className="space-y-4">
                  <MeridianAssetLibrary
                    assets={assets}
                    categories={categories}
                    collections={collections}
                    loading={assetsLoading}
                    canManage={canManageAssets}
                    onRefresh={refreshAssets}
                    onPlace={addAssetPlacement}
                  />
                  <section className="border-t border-white/10 pt-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Built-in pieces</h3>
                      <span className="text-[9px] text-slate-600">no upload needed</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {FURNITURE_CATALOGUE.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => addPlacement(entry.id)}
                          className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-left text-[11px] hover:border-cyan-300/50 hover:bg-cyan-400/10"
                        >
                          <span className="block truncate font-medium">{entry.label}</span>
                          <span className="text-[9px] text-slate-500">{entry.w.toFixed(1)} × {entry.d.toFixed(1)} m</span>
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {tab === 'contents' && draft && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] uppercase tracking-[0.18em] text-slate-500">In this room</h3>
                    <span className="text-[9px] text-slate-500">{(draft.placements ?? []).length} placed</span>
                  </div>
                  {(draft.placements ?? []).length === 0 ? (
                    <p className="rounded-lg border border-dashed border-white/10 px-3 py-6 text-center text-[11px] text-slate-500">
                      The room keeps its built-in furniture until you add a piece from Assets.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {(draft.placements ?? []).map((entry) => {
                        const asset = entry.assetId ? assetMap.get(entry.assetId) : null;
                        const catalogue = entry.catalogId ? furnitureById(entry.catalogId) : null;
                        const outdated = asset && entry.assetVersion && asset.currentVersion > entry.assetVersion;
                        return (
                          <li key={entry.uid}>
                            <button
                              type="button"
                              onClick={() => onSelectUid(entry.uid)}
                              className={`flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left text-[11px] ${
                                selectedUid === entry.uid
                                  ? 'border-cyan-300/70 bg-cyan-400/10'
                                  : 'border-white/10 bg-white/5 hover:bg-white/10'
                              }`}
                            >
                              <span className="min-w-0">
                                <span className="block truncate">{asset?.name ?? catalogue?.label ?? entry.assetId}</span>
                                <span className="block text-[9px] text-slate-500">
                                  {entry.assetId ? `asset v${entry.assetVersion ?? '?'}` : 'built-in'} · {entry.x.toFixed(1)}, {entry.z.toFixed(1)}
                                </span>
                              </span>
                              {outdated && <span className="flex-none rounded bg-amber-400/15 px-1 py-0.5 text-[8px] text-amber-200">v{asset?.currentVersion} out</span>}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {selectedPlacement && placeableRange && (
                    <section className="rounded-xl border border-cyan-300/25 bg-cyan-400/5 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="min-w-0 truncate text-[11px] font-semibold text-cyan-100">{selectedLabel}</h3>
                        <button
                          type="button"
                          onClick={() => removePlacement(selectedPlacement.uid)}
                          className="rounded border border-rose-300/40 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/15"
                        >
                          Remove
                        </button>
                      </div>
                      {selectedAsset && (
                        <p className="mt-1 text-[9px] text-slate-400">
                          {selectedAsset.id} · pinned v{selectedPlacement.assetVersion} of {selectedAsset.currentVersion}
                          {selectedOutdated && (
                            <button
                              type="button"
                              onClick={() =>
                                patchPlacement(selectedPlacement.uid, {
                                  assetVersion: selectedAsset.currentVersion,
                                  w: selectedAsset.dimensions.w,
                                  d: selectedAsset.dimensions.d,
                                  h: selectedAsset.dimensions.h,
                                })
                              }
                              className="ml-2 rounded border border-amber-300/40 px-1 py-0.5 text-[9px] text-amber-200 hover:bg-amber-400/10"
                            >
                              Use newest
                            </button>
                          )}
                        </p>
                      )}

                      <label className="mt-2 block text-[9px] uppercase tracking-wider text-slate-400">
                        East–west {selectedPlacement.x.toFixed(2)} m
                        <input
                          type="range"
                          min={placeableRange.minX}
                          max={placeableRange.maxX}
                          step={0.05}
                          value={selectedPlacement.x}
                          onChange={(event) => patchPlacement(selectedPlacement.uid, { x: Number(event.target.value) })}
                          className="mt-1 w-full accent-cyan-300"
                        />
                      </label>
                      <label className="mt-1 block text-[9px] uppercase tracking-wider text-slate-400">
                        North–south {selectedPlacement.z.toFixed(2)} m
                        <input
                          type="range"
                          min={placeableRange.minZ}
                          max={placeableRange.maxZ}
                          step={0.05}
                          value={selectedPlacement.z}
                          onChange={(event) => patchPlacement(selectedPlacement.uid, { z: Number(event.target.value) })}
                          className="mt-1 w-full accent-cyan-300"
                        />
                      </label>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-[9px] uppercase tracking-wider text-slate-400">Rotate</span>
                        {[-90, -15, 15, 90].map((step) => (
                          <button
                            key={step}
                            type="button"
                            onClick={() =>
                              patchPlacement(selectedPlacement.uid, {
                                yaw: ((((selectedPlacement.yaw + step + 180) % 360) + 360) % 360) - 180,
                              })
                            }
                            className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] hover:bg-white/10"
                          >
                            {step > 0 ? `+${step}°` : `${step}°`}
                          </button>
                        ))}
                      </div>

                      <label className="mt-2 block text-[9px] uppercase tracking-wider text-slate-400">
                        Scale {selectedPlacement.scale.toFixed(2)}×
                        <input
                          type="range"
                          min={MIN_FURNITURE_SCALE}
                          max={MAX_FURNITURE_SCALE}
                          step={0.05}
                          value={selectedPlacement.scale}
                          onChange={(event) => patchPlacement(selectedPlacement.uid, { scale: Number(event.target.value) })}
                          className="mt-1 w-full accent-cyan-300"
                        />
                      </label>
                      <p className="mt-2 text-[9px] text-slate-500">
                        The server checks the rotated footprint against this room's walls. Publishing is refused if it does not fit.
                      </p>
                    </section>
                  )}
                </div>
              )}

              {tab === 'finishes' && draft && (
                <div className="space-y-4">
                  {(
                    [
                      ['floor', FLOOR_FINISHES, 'Floor'],
                      ['wall', WALL_FINISHES, 'Walls'],
                      ['ceiling', CEILING_FINISHES, 'Ceiling'],
                    ] as const
                  ).map(([key, list, label]) => (
                    <section key={key}>
                      <h3 className="text-[10px] uppercase tracking-[0.18em] text-slate-500">{label}</h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {list.map((finish) => (
                          <button
                            key={finish}
                            type="button"
                            onClick={() => setMaterials(key, finish)}
                            className={`rounded-full border px-2 py-1 text-[10px] ${
                              draft.materials?.[key] === finish
                                ? 'border-cyan-300 bg-cyan-400/20 text-cyan-100'
                                : 'border-white/15 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {FINISH_LABELS[finish] ?? finish}
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}

              {tab === 'lighting' && draft && (
                <div className="space-y-4">
                  <section>
                    <h3 className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Lighting mood</h3>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      {LIGHTING_MOODS.map((mood) => (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => setLighting({ mood })}
                          className={`rounded-md border px-2 py-1.5 text-[11px] ${
                            draft.lighting?.mood === mood
                              ? 'border-cyan-300 bg-cyan-400/20 text-cyan-100'
                              : 'border-white/15 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {MOOD_LABELS[mood] ?? mood}
                        </button>
                      ))}
                    </div>
                  </section>

                  <label className="block text-[11px] text-slate-400">
                    Brightness {Math.round(draft.lighting?.lux ?? 320)} lux
                    <input
                      type="range"
                      min={20}
                      max={2000}
                      step={10}
                      value={draft.lighting?.lux ?? 320}
                      onChange={(event) => setLighting({ lux: Number(event.target.value) })}
                      className="mt-1 w-full accent-cyan-300"
                    />
                  </label>

                  <label className="block text-[11px] text-slate-400">
                    Colour temperature {Math.round(draft.lighting?.colorTemp ?? 3200)} K
                    <input
                      type="range"
                      min={1800}
                      max={7000}
                      step={50}
                      value={draft.lighting?.colorTemp ?? 3200}
                      onChange={(event) => setLighting({ colorTemp: Number(event.target.value) })}
                      className="mt-1 w-full accent-cyan-300"
                    />
                  </label>

                  <section>
                    <h3 className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Décor features</h3>
                    <div className="mt-2 space-y-1">
                      {SUPPORTED_FEATURES.map((feature) => (
                        <label key={feature.id} className="flex items-center gap-2 text-[11px] text-slate-300">
                          <input
                            type="checkbox"
                            checked={(draft.features ?? []).includes(feature.id)}
                            onChange={() => toggleFeature(feature.id)}
                            className="accent-cyan-300"
                          />
                          {feature.label}
                        </label>
                      ))}
                    </div>
                  </section>

                  <label className="block text-[11px] text-slate-400">
                    Signage
                    <input
                      type="text"
                      maxLength={120}
                      value={draft.signage ?? ''}
                      onChange={(event) => patchDraft({ signage: event.target.value })}
                      className="mt-1 w-full rounded-md border border-white/15 bg-slate-900 px-2 py-1.5 text-sm text-slate-100"
                    />
                  </label>
                </div>
              )}

              {tab === 'history' && (
                <div className="space-y-2">
                  {history.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No published revisions yet. The room is still on its original design.</p>
                  ) : (
                    history.map((entry) => (
                      <div key={entry.revision} className="flex items-center justify-between rounded-md border border-white/10 bg-white/5 px-2 py-1.5">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium">
                            Revision {entry.revision}
                            {draft?.revision === entry.revision && <span className="ml-1 text-[9px] text-cyan-300">current</span>}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">
                            {entry.updatedBy ?? 'unknown'} · {new Date(entry.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void rollback(entry.revision)}
                          className="ml-2 rounded border border-cyan-300/40 px-2 py-0.5 text-[10px] text-cyan-100 hover:bg-cyan-400/10 disabled:opacity-50"
                        >
                          Restore
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <footer className="border-t border-white/10 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[9px] text-slate-500">
                <Sparkles className="h-3 w-3" /> Draft preview only. Other players see the last published revision.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  disabled={!draft || busy}
                  onClick={() => void save()}
                  className="flex-1 rounded-md bg-cyan-400 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                >
                  {busy ? 'Publishing…' : 'Publish design'}
                </button>
                <button
                  type="button"
                  disabled={!draft || busy}
                  onClick={() => void reset()}
                  className="rounded-md border border-white/20 px-2.5 py-2 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-50"
                >
                  Reset
                </button>
              </div>
            </footer>
          </section>

          {/* Small mobile room switch + hint where the 3D view shows through */}
          <div className="pointer-events-none absolute bottom-4 left-3 hidden md:block">
            <div className="rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-400 backdrop-blur">
              <p className="flex items-center gap-1.5 text-slate-200"><Layers className="h-3 w-3 text-cyan-300" /> Live room preview</p>
              <p className="mt-0.5">Drag to move · click a piece to select · the building stays intact.</p>
            </div>
          </div>
        </>
      )}
      </div>
    </div>
  );
}
