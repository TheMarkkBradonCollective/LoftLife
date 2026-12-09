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
  type MeridianEditableShell,
  type MeridianFurniturePlacement,
  type MeridianRoomDesign,
  type MeridianRoomDesignRevision,
} from '../net/api';

/**
 * Meridian room design studio.
 *
 * One room at a time. The draft is edited here and applied to that room's own
 * geometry unit by the renderer, so the preview is the real room, not a picture
 * of it. Publish, rollback and reset all go through the Phase 2 design API, so
 * the revision history and the server-side validation stay in force.
 *
 * Boundaries come from the master plan: a piece is clamped to the room's own
 * `shellVolume()` and the server rejects anything that leaves it. The studio
 * never edits a wall, a door, a floor plate or a neighbour.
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

/** Décor features the room builder can draw today. */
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

type Tab = 'furniture' | 'finishes' | 'lighting' | 'history';

export interface MeridianDesignEditorProps {
  open: boolean;
  /** Shell the player is in now, if any. */
  currentShellId: string | null;
  /** Shell being edited (owned by App so the renderer can share it). */
  shellId: string | null;
  draft: MeridianRoomDesign | null;
  selectedUid: string | null;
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

export function MeridianDesignEditor({
  open,
  currentShellId,
  shellId,
  draft,
  selectedUid,
  onSelectShell,
  onDraftChange,
  onSelectUid,
  onClose,
}: MeridianDesignEditorProps) {
  const [rooms, setRooms] = useState<MeridianEditableShell[]>([]);
  const [tab, setTab] = useState<Tab>('furniture');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<MeridianRoomDesignRevision[]>([]);
  const [loadKey, setLoadKey] = useState(0);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const shell = shellId ? shellById(shellId) : null;
  const volume = shell ? shellVolume(shell) : null;
  const room = rooms.find((entry) => entry.id === shellId) ?? null;

  const selectedPlacement = useMemo(
    () => (draft?.placements ?? []).find((entry) => entry.uid === selectedUid) ?? null,
    [draft, selectedUid]
  );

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
        // The studio previews shell geometry. Suite interiors keep their own
        // room editor; the design API still accepts an owner's suite changes.
        const previewable = payload.shells.filter((entry) => entry.previewable !== false);
        setRooms(previewable);
        const preferred =
          previewable.find((entry) => entry.id === currentShellId)?.id ??
          previewable.find((entry) => entry.id === shellId)?.id ??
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
      })
      .catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load rooms.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Re-running on shell change would refetch the whole list unnecessarily.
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
    setMessage(`${entry.label} placed. Drag it in the room or use the controls.`);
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
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not reset this room.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  const placeableRange = volume
    ? {
        minX: volume.x + volume.w * 0.1,
        maxX: volume.x + volume.w * 0.9,
        minZ: volume.z + volume.d * 0.1,
        maxZ: volume.z + volume.d * 0.9,
      }
    : null;

  return (
    <div className="fixed inset-y-0 right-0 z-[70] flex w-full max-w-[398px] flex-col border-l border-white/15 bg-slate-950/95 text-slate-100 shadow-2xl backdrop-blur">
      <header className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300">
            Meridian design studio
          </p>
          <h2 className="mt-1 text-base font-semibold">{shell?.name ?? 'Choose a room'}</h2>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {shell ? `${shell.label} · ${shell.category}` : 'Only rooms you may edit are listed.'}
            {draft ? ` · revision ${draft.revision}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-white/15 px-2 py-1 text-xs text-slate-300 hover:bg-white/10"
        >
          Exit
        </button>
      </header>

      <div className="border-b border-white/10 px-4 py-3">
        <label className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
          Room
        </label>
        <select
          value={shellId ?? ''}
          onChange={(event) => onSelectShell(event.target.value)}
          className="mt-1 w-full rounded-md border border-white/15 bg-slate-900 px-2 py-1.5 text-sm"
        >
          {rooms.length === 0 && <option value="">No editable rooms</option>}
          {rooms.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name} · {entry.label}
            </option>
          ))}
        </select>
        {room?.roomNumber && (
          <p className="mt-1 text-[11px] text-slate-400">Suite {room.roomNumber} · owner edit</p>
        )}
      </div>

      <nav className="flex border-b border-white/10 text-xs">
        {(['furniture', 'finishes', 'lighting', 'history'] as Tab[]).map((entry) => (
          <button
            key={entry}
            type="button"
            onClick={() => setTab(entry)}
            className={`flex-1 px-2 py-2 capitalize ${
              tab === entry ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400 hover:bg-white/5'
            }`}
          >
            {entry}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {loading && <p className="text-xs text-slate-400">Loading the room…</p>}
        {error && (
          <p className="mb-3 rounded-md border border-rose-400/40 bg-rose-500/10 px-2 py-1.5 text-xs text-rose-200">
            {error}
          </p>
        )}
        {message && (
          <p className="mb-3 rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-1.5 text-xs text-cyan-100">
            {message}
          </p>
        )}

        {draft && tab === 'furniture' && (
          <div className="space-y-4">
            <section>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Add furniture
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {FURNITURE_CATALOGUE.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => addPlacement(entry.id)}
                    className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-left text-[11px] hover:border-cyan-300/50 hover:bg-cyan-400/10"
                  >
                    <span className="block truncate font-medium">{entry.label}</span>
                    <span className="text-[10px] text-slate-500">
                      {entry.w.toFixed(1)} × {entry.d.toFixed(1)} m
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  In this room
                </h3>
                <span className="text-[10px] text-slate-500">
                  {(draft.placements ?? []).length} placed
                </span>
              </div>
              {(draft.placements ?? []).length === 0 ? (
                <p className="mt-2 text-[11px] text-slate-500">
                  The room keeps its built-in furniture until you add a piece.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {(draft.placements ?? []).map((entry) => {
                    const catalogue = furnitureById(entry.catalogId);
                    return (
                      <li key={entry.uid}>
                        <button
                          type="button"
                          onClick={() => onSelectUid(entry.uid)}
                          className={`flex w-full items-center justify-between rounded-md border px-2 py-1.5 text-left text-[11px] ${
                            selectedUid === entry.uid
                              ? 'border-cyan-300/70 bg-cyan-400/10'
                              : 'border-white/10 bg-white/5 hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate">{catalogue?.label ?? entry.catalogId}</span>
                          <span className="ml-2 text-[10px] text-slate-500">
                            {entry.x.toFixed(1)}, {entry.z.toFixed(1)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {selectedPlacement && placeableRange && (
              <section className="rounded-lg border border-cyan-300/25 bg-cyan-400/5 p-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold text-cyan-100">
                    {furnitureById(selectedPlacement.catalogId)?.label ?? selectedPlacement.catalogId}
                  </h3>
                  <button
                    type="button"
                    onClick={() => removePlacement(selectedPlacement.uid)}
                    className="rounded border border-rose-300/40 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/15"
                  >
                    Remove
                  </button>
                </div>

                <label className="mt-2 block text-[10px] uppercase tracking-wider text-slate-400">
                  East–west {selectedPlacement.x.toFixed(2)} m
                  <input
                    type="range"
                    min={placeableRange.minX}
                    max={placeableRange.maxX}
                    step={0.05}
                    value={selectedPlacement.x}
                    onChange={(event) =>
                      patchPlacement(selectedPlacement.uid, { x: Number(event.target.value) })
                    }
                    className="mt-1 w-full accent-cyan-300"
                  />
                </label>
                <label className="mt-1 block text-[10px] uppercase tracking-wider text-slate-400">
                  North–south {selectedPlacement.z.toFixed(2)} m
                  <input
                    type="range"
                    min={placeableRange.minZ}
                    max={placeableRange.maxZ}
                    step={0.05}
                    value={selectedPlacement.z}
                    onChange={(event) =>
                      patchPlacement(selectedPlacement.uid, { z: Number(event.target.value) })
                    }
                    className="mt-1 w-full accent-cyan-300"
                  />
                </label>

                <div className="mt-2 flex items-center gap-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">Rotate</span>
                  {[-90, -15, 15, 90].map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() =>
                        patchPlacement(selectedPlacement.uid, {
                          yaw: (((selectedPlacement.yaw + step + 180) % 360) + 360) % 360 - 180,
                        })
                      }
                      className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] hover:bg-white/10"
                    >
                      {step > 0 ? `+${step}°` : `${step}°`}
                    </button>
                  ))}
                </div>

                <label className="mt-2 block text-[10px] uppercase tracking-wider text-slate-400">
                  Scale {selectedPlacement.scale.toFixed(2)}×
                  <input
                    type="range"
                    min={MIN_FURNITURE_SCALE}
                    max={MAX_FURNITURE_SCALE}
                    step={0.05}
                    value={selectedPlacement.scale}
                    onChange={(event) =>
                      patchPlacement(selectedPlacement.uid, { scale: Number(event.target.value) })
                    }
                    className="mt-1 w-full accent-cyan-300"
                  />
                </label>
                <p className="mt-2 text-[10px] text-slate-500">
                  Drag the piece in the room, or move it with the sliders. It cannot leave this room.
                </p>
              </section>
            )}
          </div>
        )}

        {draft && tab === 'finishes' && (
          <div className="space-y-4">
            {(
              [
                ['floor', FLOOR_FINISHES, 'Floor'],
                ['wall', WALL_FINISHES, 'Walls'],
                ['ceiling', CEILING_FINISHES, 'Ceiling'],
              ] as const
            ).map(([key, list, label]) => (
              <section key={key}>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  {label}
                </h3>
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

        {draft && tab === 'lighting' && (
          <div className="space-y-4">
            <section>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Lighting mood
              </h3>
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
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Décor features
              </h3>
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
              <p className="text-[11px] text-slate-500">
                No published revisions yet. The room is still on its original design.
              </p>
            ) : (
              history.map((entry) => (
                <div
                  key={entry.revision}
                  className="flex items-center justify-between rounded-md border border-white/10 bg-white/5 px-2 py-1.5"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium">Revision {entry.revision}</p>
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

      <footer className="border-t border-white/10 px-4 py-3">
        <p className="text-[10px] text-slate-500">
          Draft preview only. Nothing changes for other players until you publish.
        </p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            disabled={!draft || busy}
            onClick={() => void save()}
            className="flex-1 rounded-md bg-cyan-400 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
          >
            {busy ? 'Working…' : 'Publish design'}
          </button>
          <button
            type="button"
            disabled={!draft || busy}
            onClick={() => void reset()}
            className="rounded-md border border-white/20 px-3 py-2 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-50"
          >
            Reset room
          </button>
        </div>
      </footer>
    </div>
  );
}
