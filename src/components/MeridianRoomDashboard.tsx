import { useMemo, useState } from 'react';
import { Building2, Loader2, PencilRuler, RefreshCw, Search, Users } from 'lucide-react';
import type { MeridianRoomDashboard, MeridianRoomRow } from '../net/api';

/**
 * Room management dashboard: one row per shell, grouped by floor.
 *
 * It reads the same master plan and design revisions as the studio. Occupancy
 * is the gateway's live count; a room with no connections shows 0, not a stale
 * number from a previous session.
 */
export function MeridianRoomDashboardView({
  dashboard,
  loading,
  assetCount,
  onOpen,
  onRefresh,
}: {
  dashboard: MeridianRoomDashboard | null;
  loading: boolean;
  assetCount: number;
  onOpen: (room: MeridianRoomRow) => void;
  onRefresh: () => void;
}) {
  const [level, setLevel] = useState(1);
  const [query, setQuery] = useState('');
  const [editableOnly, setEditableOnly] = useState(false);

  const floors = dashboard?.floors ?? [];
  const selected = floors.find((floor) => floor.level === level) ?? floors[0] ?? null;
  const rooms = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (selected?.rooms ?? []).filter((room) => {
      if (editableOnly && !room.editable) return false;
      if (!needle) return true;
      return `${room.name} ${room.id} ${room.roomType} ${room.roomNumber ?? ''}`.toLowerCase().includes(needle);
    });
  }, [editableOnly, query, selected]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300/70">Room management</p>
          <h2 className="text-lg font-semibold text-slate-100">Meridian building</h2>
          <p className="text-[11px] text-slate-400">
            {dashboard?.totals.rooms ?? 0} rooms · {dashboard?.totals.editable ?? 0} editable · {dashboard?.totals.occupied ?? 0} occupied · {assetCount} assets available
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-lg border border-white/10 bg-slate-950/60 px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search room name, ID or type"
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-500"
          />
        </label>
        <label className="flex items-center gap-2 text-[11px] text-slate-400">
          <input type="checkbox" checked={editableOnly} onChange={(event) => setEditableOnly(event.target.checked)} className="accent-cyan-400" />
          Only rooms I can edit
        </label>
      </div>

      <div className="flex gap-1 overflow-x-auto pb-1">
        {floors.map((floor) => (
          <button
            key={floor.level}
            type="button"
            onClick={() => setLevel(floor.level)}
            className={`flex-none rounded-lg border px-2.5 py-1.5 text-[11px] ${
              selected?.level === floor.level
                ? 'border-cyan-300/50 bg-cyan-400/15 text-cyan-100'
                : 'border-white/10 text-slate-400 hover:bg-white/5'
            }`}
          >
            {floor.level === 0 ? 'B1' : `L${floor.level}`}
            <span className="ml-1.5 text-[9px] text-slate-500">{floor.rooms.length}</span>
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[840px] border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-slate-900/95 text-[9px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Room</th>
              <th className="px-3 py-2 font-medium">ID</th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 font-medium">Revision</th>
              <th className="px-3 py-2 font-medium">Last modified</th>
              <th className="px-3 py-2 font-medium">Capacity</th>
              <th className="px-3 py-2 font-medium">Assets available</th>
              <th className="px-3 py-2 font-medium">Occupancy</th>
              <th className="px-3 py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rooms.map((room) => (
              <tr key={room.id} className="border-t border-white/5 text-[11px] text-slate-300 hover:bg-white/[0.03]">
                <td className="max-w-[220px] px-3 py-2">
                  <p className="truncate font-medium text-slate-100">{room.name}</p>
                  <p className="text-[9px] text-slate-500">{room.roomNumber ? `Suite ${room.roomNumber}` : room.access}</p>
                </td>
                <td className="max-w-[210px] truncate px-3 py-2 font-mono text-[10px] text-slate-500">{room.id}</td>
                <td className="px-3 py-2 capitalize text-slate-400">{room.roomType.replace(/_/g, ' ')}</td>
                <td className="px-3 py-2">
                  {room.revision > 0 ? <span className="rounded-md bg-cyan-400/10 px-1.5 py-0.5 text-cyan-200">rev {room.revision}</span> : <span className="text-slate-600">default</span>}
                </td>
                <td className="px-3 py-2 text-slate-500">
                  {room.updatedAt ? new Date(room.updatedAt).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) : '—'}
                </td>
                <td className="px-3 py-2">
                  <span className="inline-flex items-center gap-1 text-slate-400"><Users className="h-3 w-3" /> {room.capacity}</span>
                </td>
                <td className="px-3 py-2 text-slate-400">{assetCount}</td>
                <td className="px-3 py-2">
                  <span className={room.occupancy > 0 ? 'text-emerald-300' : 'text-slate-600'}>{room.occupancy > 0 ? `${room.occupancy} here` : 'empty'}</span>
                </td>
                <td className="px-3 py-2 text-right">
                  {room.previewable || room.editable ? (
                    <button
                      type="button"
                      onClick={() => onOpen(room)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/30 px-2 py-1 text-[10px] font-semibold text-cyan-100 hover:bg-cyan-400/15"
                    >
                      <PencilRuler className="h-3 w-3" /> Open
                    </button>
                  ) : (
                    <span className="text-[9px] text-slate-600">No 3D preview</span>
                  )}
                </td>
              </tr>
            ))}
            {rooms.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-10 text-center text-[11px] text-slate-500">
                  {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : 'No rooms match this floor.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="flex items-center gap-1.5 text-[10px] text-slate-500">
        <Building2 className="h-3 w-3" /> Suites without shell geometry open in the room editor. The plan, walls, doors and lifts are never editable here.
      </p>
    </div>
  );
}
