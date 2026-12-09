import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eraser,
  Layers,
  Maximize2,
  Minus,
  Move,
  Paintbrush,
  PencilRuler,
  Plus,
  Redo2,
  RotateCw,
  Sofa,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { FLOOR_STYLES, WALL_STYLES } from '../game/catalog';
import type { BuildController, HudPresentation } from './types';
import { cx } from './primitives';
import { CreatorStudio } from './CreatorStudio';

interface BuildPanelProps {
  build: BuildController;
  presentation: HudPresentation;
  touch: boolean;
}

/**
 * Interior editing. It is its own HUD state: unrelated actions disappear and
 * the tools take the bottom of the screen. Every control is the existing
 * builder handler — creator catalog, surfaces, themes, undo/redo, snapping,
 * selection tools and Done.
 */
export const BuildPanel: React.FC<BuildPanelProps> = ({ build, presentation, touch }) => {
  // A phone reports mobile-portrait. A narrow desktop window does not, so the
  // panel also switches to the compact layout on width alone: at 390px the
  // desktop two-column studio has no room for its grid.
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 540px)').matches
  );
  useEffect(() => {
    const query = window.matchMedia('(max-width: 540px)');
    const sync = () => setNarrow(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  const portraitPhone = presentation === 'mobile-portrait' || narrow;
  const multiSelected = build.selectedUids.length > 1;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-2"
      style={{
        paddingBottom: 'calc(8px + var(--ll-safe-bottom, 0px))',
        paddingLeft: 'calc(8px + var(--ll-safe-left, 0px))',
        paddingRight: 'calc(8px + var(--ll-safe-right, 0px))',
      }}
      data-hud="build"
    >
      <div
        className={cx(
          'll-build-sheet ll-animate-rise flex w-full flex-col overflow-hidden',
          portraitPhone ? 'max-w-none' : 'max-w-[1040px]'
        )}
        style={{ maxHeight: portraitPhone ? '58dvh' : '52dvh' }}
      >
        {/* Header: what mode am I in, and how do I leave it? */}
        <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-xs font-bold uppercase tracking-[0.12em] text-white">
            <PencilRuler className="h-3.5 w-3.5" aria-hidden="true" />
            Build
          </span>
          <div
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar"
            role="group"
            aria-label="Build sections"
          >
            {(
              [
                { id: 'catalog' as const, label: 'Assets', icon: <Sofa className="h-3.5 w-3.5" /> },
                { id: 'surfaces' as const, label: 'Surfaces', icon: <Paintbrush className="h-3.5 w-3.5" /> },
                { id: 'presets' as const, label: 'Themes', icon: <Layers className="h-3.5 w-3.5" /> },
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={build.tab === tab.id}
                onClick={() => build.setTab(tab.id)}
                className={cx(
                  'll-focus inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors',
                  build.tab === tab.id
                    ? 'bg-white text-[var(--ll-ink)]'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                )}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!build.canUndo}
            onClick={build.onUndo}
            aria-label="Undo last change"
            title="Undo"
            className="ll-focus inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!build.canRedo}
            onClick={build.onRedo}
            aria-label="Redo change"
            title="Redo"
            className="ll-focus inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={build.onToggleCollapsed}
            aria-label={build.collapsed ? 'Show build tools' : 'Hide build tools'}
            aria-expanded={!build.collapsed}
            className="ll-focus inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
          >
            {build.collapsed ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={build.onDone}
            className="ll-focus inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold text-[var(--ll-ink)] hover:bg-white/90"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Done
          </button>
        </div>

        {/* Snapping + selection tools live on one compact toolbar row. */}
        <div className="flex flex-wrap items-center gap-1 border-b border-white/10 px-3 py-1.5">
          <span className="mr-1 shrink-0 text-xs font-bold uppercase tracking-[0.14em] text-white/40">
            Snap
          </span>
          <SnapToggle
            label="Grid"
            icon={<Layers className="h-3 w-3" aria-hidden="true" />}
            on={build.snap.grid}
            onClick={() => build.onToggleSnap('grid')}
          />
          <SnapToggle
            label="Angle"
            icon={<RotateCw className="h-3 w-3" aria-hidden="true" />}
            on={build.snap.rotation}
            onClick={() => build.onToggleSnap('rotation')}
          />
          <SnapToggle
            label="Surface"
            icon={<Maximize2 className="h-3 w-3" aria-hidden="true" />}
            on={build.snap.surfaces}
            onClick={() => build.onToggleSnap('surfaces')}
          />

          <span className="mx-1 h-4 w-px bg-white/12" aria-hidden="true" />

          <button
            type="button"
            onClick={build.onSelectAll}
            aria-label="Select every object on this storey"
            className="ll-focus inline-flex min-h-[28px] items-center rounded-lg border border-white/12 px-2 text-xs font-semibold text-white/65 hover:border-white/30 hover:text-white"
          >
            Select all
          </button>
          <button
            type="button"
            disabled={!build.canGroup}
            onClick={build.onGroup}
            aria-label="Group selected objects"
            className="ll-focus inline-flex min-h-[28px] items-center rounded-lg border border-white/12 px-2 text-xs font-semibold text-white/65 hover:border-white/30 hover:text-white disabled:opacity-35"
          >
            Group
          </button>
          <button
            type="button"
            disabled={!build.canUngroup}
            onClick={build.onUngroup}
            aria-label="Ungroup selected objects"
            className="ll-focus inline-flex min-h-[28px] items-center rounded-lg border border-white/12 px-2 text-xs font-semibold text-white/65 hover:border-white/30 hover:text-white disabled:opacity-35"
          >
            Ungroup
          </button>
          {multiSelected && (
            <>
              <span className="mx-1 h-4 w-px bg-white/12" aria-hidden="true" />
              <span className="shrink-0 text-xs font-semibold text-white/55">
                Align {build.selectedUids.length}
              </span>
              <AlignButton axis="x" label="Along X" build={build} />
              <AlignButton axis="z" label="Along Z" build={build} />
              <AlignButton axis="center-x" label="Centre X" build={build} />
              <AlignButton axis="center-z" label="Centre Z" build={build} />
              <button
                type="button"
                onClick={build.onClearSelection}
                aria-label="Clear selection"
                className="ll-focus ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}
          <span className="ml-auto shrink-0 font-mono-tabular text-xs text-white/40">
            {build.itemCount} on this storey
          </span>
        </div>

        {/* Storey selector: a property stacks up to four levels. */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 px-3 py-1.5 no-scrollbar">
          <span className="mr-1 shrink-0 text-xs font-bold uppercase tracking-[0.14em] text-white/40">
            Storey
          </span>
          {Array.from({ length: build.levels }).map((_, level) => (
            <button
              key={level}
              type="button"
              aria-pressed={build.level === level}
              onClick={() => build.onSelectLevel(level)}
              className={cx(
                'll-focus inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold',
                build.level === level
                  ? 'bg-white text-[var(--ll-ink)]'
                  : 'text-white/65 hover:bg-white/10 hover:text-white'
              )}
            >
              {level === 0 ? 'Ground' : level === build.levels - 1 ? `Roof ${level + 1}` : `Level ${level + 1}`}
            </button>
          ))}
          <button
            type="button"
            onClick={build.onAddLevel}
            disabled={build.levels >= 4}
            aria-label="Add a storey above this property"
            className="ll-focus inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={build.onRemoveLevel}
            disabled={build.levels <= 1}
            aria-label="Remove the top storey and its contents"
            className="ll-focus inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {!build.collapsed && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 py-2.5">
            {/* Placement bar */}
            {(build.placing || build.movingName) && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/14 bg-black/25 px-2.5 py-2">
                <span className="text-xs font-semibold text-white">
                  {build.movingName ? `Moving ${build.movingName}` : `Placing ${build.placing?.name}`}
                </span>
                <span className="text-xs text-white/45">
                  {build.placing?.isWall ? 'Tap a wall to hang it' : 'Tap a floor tile to place'}
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  {build.placing && build.placing.colors.length > 0 && (
                    <div className="flex items-center gap-1 border-r border-white/12 pr-1.5">
                      {build.placing.colors.map((color) => (
                        <button
                          key={color.hex}
                          type="button"
                          title={color.label}
                          aria-label={`${color.label}${build.placing?.color === color.hex ? ', selected' : ''}`}
                          aria-pressed={build.placing?.color === color.hex}
                          onClick={() => build.onRecolor(color.hex)}
                          className={cx(
                            'h-5 w-5 rounded-full border transition-transform',
                            build.placing?.color === color.hex
                              ? 'scale-110 border-white ring-2 ring-white/40'
                              : 'border-white/25 hover:scale-105'
                          )}
                          style={{ backgroundColor: color.hex }}
                        />
                      ))}
                    </div>
                  )}
                  {!build.placing?.isWall && (
                    <button
                      type="button"
                      onClick={build.onRotate}
                      className="ll-focus inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/12 px-2 text-xs font-bold text-white hover:bg-white/20"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Rotate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={build.onConfirmPlacement}
                    className="ll-focus inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[var(--ll-lamp)] px-2.5 text-xs font-bold text-[var(--ll-lamp-ink)] hover:brightness-105"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={build.onCancelPlacement}
                    aria-label="Cancel placing"
                    className="ll-focus inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/70 hover:bg-white/12 hover:text-white"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Single-object bar with the existing lamp controls */}
            {!build.placing && !build.movingName && build.selected && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/14 bg-black/25 px-2.5 py-2">
                <span className="text-xs font-semibold text-white">{build.selected.name}</span>
                <span className="font-mono-tabular text-xs text-white/45">
                  {build.selected.size[0]}×{build.selected.size[1]} m
                </span>
                {build.selected.colors.length > 0 && (
                  <div className="flex items-center gap-1 border-l border-white/12 pl-1.5">
                    {build.selected.colors.map((color) => (
                      <button
                        key={color.hex}
                        type="button"
                        title={color.label}
                        aria-label={`Recolour ${color.label}`}
                        aria-pressed={build.selected?.color === color.hex}
                        onClick={() => build.onRecolor(color.hex)}
                        className={cx(
                          'h-5 w-5 rounded-full border transition-transform',
                          build.selected?.color === color.hex
                            ? 'scale-110 border-white ring-2 ring-white/40'
                            : 'border-white/25 hover:scale-105'
                        )}
                        style={{ backgroundColor: color.hex }}
                      />
                    ))}
                  </div>
                )}
                {build.selected.lamp && (
                  <div className="flex flex-wrap items-center gap-1 border-l border-white/12 pl-2">
                    <button
                      type="button"
                      onClick={build.onToggleLamp}
                      aria-pressed={build.selected.lamp.on}
                      className="ll-focus ll-glass rounded-full px-3 py-1.5 text-xs font-bold"
                    >
                      {build.selected.lamp.on ? 'Lamp on' : 'Lamp off'}
                    </button>
                    <label className="flex items-center gap-1 text-xs text-white/70">
                      Brightness
                      <input
                        aria-label="Lamp brightness"
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={build.selected.lamp.brightness}
                        onChange={(event) => build.onLampBrightness?.(Number(event.target.value))}
                        className="w-20 accent-[var(--ll-lamp)]"
                      />
                    </label>
                    {(['warm', 'neutral', 'cool'] as const).map((temp) => (
                      <button
                        key={temp}
                        type="button"
                        aria-pressed={build.selected?.lamp?.colorTemp === temp}
                        onClick={() => build.onLampColor?.(temp)}
                        className="ll-focus ll-glass rounded-full px-2.5 py-1.5 text-xs font-bold capitalize"
                      >
                        {temp}
                      </button>
                    ))}
                  </div>
                )}
                <div className="ml-auto flex flex-wrap items-center gap-1">
                  <BuildMiniAction label="Move" icon={<Move className="h-3.5 w-3.5" />} onClick={build.onStartMove} />
                  {!build.selected.isWall && (
                    <BuildMiniAction label="Rotate" icon={<RotateCw className="h-3.5 w-3.5" />} onClick={build.onRotate} />
                  )}
                  <BuildMiniAction label="Duplicate" icon={<Copy className="h-3.5 w-3.5" />} onClick={build.onDuplicate} />
                  <BuildMiniAction label="Delete" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={build.onDelete} danger />
                </div>
              </div>
            )}

            {multiSelected && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--ll-lamp)]/30 bg-[var(--ll-lamp)]/[0.07] px-2.5 py-1.5">
                <span className="text-xs font-semibold text-white">
                  {build.selectedUids.length} objects selected
                </span>
                <span className="text-xs text-white/45">
                  Group them to move, duplicate and delete as one.
                </span>
                <div className="ml-auto flex items-center gap-1">
                  <BuildMiniAction label="Group" icon={<Layers className="h-3.5 w-3.5" />} onClick={build.onGroup} />
                  <BuildMiniAction label="Duplicate" icon={<Copy className="h-3.5 w-3.5" />} onClick={build.onDuplicate} />
                  <BuildMiniAction label="Delete" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={build.onDelete} danger />
                  <BuildMiniAction label="Clear" icon={<X className="h-3.5 w-3.5" />} onClick={build.onClearSelection} />
                </div>
              </div>
            )}

            {build.tab === 'catalog' && (
              <CreatorStudio build={build} touch={touch} portrait={portraitPhone} />
            )}

            {build.tab === 'surfaces' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold uppercase tracking-[0.12em] text-white/45">
                    Floor finish
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {FLOOR_STYLES.map((floor) => {
                      const active = build.surfaces.floor === floor.id;
                      return (
                        <button
                          key={floor.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => build.onFloorChange(floor.id)}
                          className={cx(
                            'll-focus inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                            active
                              ? 'border-white bg-white text-[var(--ll-ink)]'
                              : 'border-white/12 bg-white/[0.06] text-white/80 hover:border-white/30'
                          )}
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-black/20"
                            style={{ backgroundColor: floor.color }}
                            aria-hidden="true"
                          />
                          {floor.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold uppercase tracking-[0.12em] text-white/45">
                    Wall paint
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {WALL_STYLES.map((wall) => {
                      const active = build.surfaces.wall === wall.id;
                      return (
                        <button
                          key={wall.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => build.onWallChange(wall.id)}
                          className={cx(
                            'll-focus inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                            active
                              ? 'border-white bg-white text-[var(--ll-ink)]'
                              : 'border-white/12 bg-white/[0.06] text-white/80 hover:border-white/30'
                          )}
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-black/20"
                            style={{ backgroundColor: wall.color }}
                            aria-hidden="true"
                          />
                          {wall.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {build.tab === 'presets' && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs text-white/45">
                  <Sparkles className="h-3 w-3 text-[var(--ll-lamp)]" aria-hidden="true" />
                  Start from a furnished room or a theme, then change anything.{' '}
                  <span className="text-white/70">Fully editable.</span>
                </p>
                <button
                  type="button"
                  onClick={build.onResetTemplate}
                  disabled={!build.canEdit}
                  className="ll-focus inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-xs font-semibold text-white/80 hover:bg-white/10 disabled:opacity-40"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset to default{build.templateName ? `: ${build.templateName}` : ''}
                </button>
                <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {build.presets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={preset.active}
                      onClick={() => build.onPreset(preset.id)}
                      className={cx(
                        'll-focus flex min-h-[52px] flex-col items-start rounded-xl border px-3 py-1.5 text-left transition-colors',
                        preset.active
                          ? 'border-white bg-white text-[var(--ll-ink)]'
                          : 'border-white/12 bg-white/[0.06] text-white hover:border-white/30'
                      )}
                    >
                      <span className="text-xs font-semibold">{preset.name}</span>
                      {preset.description && (
                        <span
                          className={cx(
                            'line-clamp-2 text-xs leading-snug',
                            preset.active ? 'text-black/55' : 'text-white/45'
                          )}
                        >
                          {preset.description}
                        </span>
                      )}
                      <span
                        className={cx(
                          'font-mono-tabular text-xs',
                          preset.active ? 'text-black/50' : 'text-white/40'
                        )}
                      >
                        {preset.count} items
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/40">
              {!touch && (
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3" aria-hidden="true" /> Drag items to move · Arrows nudge · R rotates ·
                  Delete removes
                </span>
              )}
              <button
                type="button"
                onClick={build.onClear}
                className="ll-focus ml-auto inline-flex items-center gap-1 rounded px-1 text-red-200 hover:bg-red-500/15"
              >
                <Eraser className="h-3 w-3" aria-hidden="true" /> Clear floor
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const SnapToggle: React.FC<{
  label: string;
  icon: React.ReactNode;
  on: boolean;
  onClick: () => void;
}> = ({ label, icon, on, onClick }) => (
  <button
    type="button"
    aria-pressed={on}
    aria-label={`${label} snapping ${on ? 'on' : 'off'}`}
    onClick={onClick}
    className={cx(
      'll-focus inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors',
      on
        ? 'border-[var(--ll-lamp)]/45 bg-[var(--ll-lamp)]/15 text-white'
        : 'border-white/12 text-white/45 hover:border-white/25 hover:text-white/75'
    )}
  >
    {icon}
    {label}
  </button>
);

const AlignButton: React.FC<{
  axis: 'x' | 'z' | 'center-x' | 'center-z';
  label: string;
  build: BuildController;
}> = ({ axis, label, build }) => (
  <button
    type="button"
    onClick={() => build.onAlign(axis)}
    aria-label={`Align selected objects ${label}`}
    className="ll-focus inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-white/12 px-2 text-xs font-semibold text-white/65 hover:border-white/30 hover:text-white"
  >
    <Move className="h-3 w-3" aria-hidden="true" />
    {axis === 'x' ? 'X' : axis === 'z' ? 'Z' : axis === 'center-x' ? 'CX' : 'CZ'}
  </button>
);

const BuildMiniAction: React.FC<{
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}> = ({ label, icon, onClick, danger }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    aria-label={label}
    className={cx(
      'll-focus ll-glass inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 text-xs font-bold',
      danger ? 'text-rose-100' : 'text-white'
    )}
  >
    {icon}
    <span className="hidden sm:inline">{label}</span>
  </button>
);
