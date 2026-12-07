import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, RotateCcw, Smartphone } from 'lucide-react';
import {
  BINDING_ACTIONS,
  DEFAULT_BINDINGS,
  TOUCH_HANDEDNESS,
  TOUCH_SIZES,
  eventToBinding,
  isReservedBinding,
  keyLabel,
} from '../../shared/keybindings.mjs';
import type { TouchLayoutPreferences } from '../net/api';
import type { ViewMode } from '../game/types';
import {
  HudBadge,
  HudButton,
  MenuCard,
  SectionHeading,
  Segmented,
} from './primitives';

interface ControlsPanelProps {
  bindings: Record<string, string>;
  touch: TouchLayoutPreferences;
  syncing: boolean;
  syncError: string | null;
  viewMode: ViewMode;
  onSetBinding: (
    action: (typeof BINDING_ACTIONS)[number],
    code: string,
    replace?: boolean
  ) => { error: string | null; conflicts: (typeof BINDING_ACTIONS)[number][] };
  onResetBinding: (actionId: string) => void;
  onResetAllBindings: () => void;
  onSetTouch: (patch: Partial<TouchLayoutPreferences>) => void;
  onResetTouch: () => void;
}

/**
 * Keybindings and touch layout, moved from the retired WorldMenu.
 *
 * The key-capture listener is attached only while a row is armed and keeps the
 * same reserved-key, conflict and default-reset rules as before. Touch size,
 * handedness and opacity are preserved in one place instead of split between
 * two menus.
 */
export const ControlsPanel: React.FC<ControlsPanelProps> = ({
  bindings,
  touch,
  syncing,
  syncError,
  viewMode,
  onSetBinding,
  onResetBinding,
  onResetAllBindings,
  onSetTouch,
  onResetTouch,
}) => {
  const [waitingAction, setWaitingAction] = useState<(typeof BINDING_ACTIONS)[number] | null>(null);
  const [conflict, setConflict] = useState<{
    action: (typeof BINDING_ACTIONS)[number];
    code: string;
    conflicts: (typeof BINDING_ACTIONS)[number][];
  } | null>(null);
  const [bindingError, setBindingError] = useState<string | null>(null);
  const [controlMode, setControlMode] = useState<'isometric' | 'play'>(
    viewMode === 'play' ? 'play' : 'isometric'
  );

  useEffect(() => {
    if (!waitingAction) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === 'Escape') {
        setWaitingAction(null);
        return;
      }
      const code = eventToBinding(event);
      if (!code || isReservedBinding(code)) {
        setBindingError('That key is reserved by the browser. Choose another.');
        return;
      }
      const result = onSetBinding(waitingAction, code, false);
      setWaitingAction(null);
      setBindingError(result.error === 'reserved' ? 'That key is reserved by the browser.' : null);
      if (result.conflicts.length > 0) {
        setConflict({ action: waitingAction, code, conflicts: result.conflicts });
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [waitingAction, onSetBinding]);

  const grouped = useMemo(() => {
    const groups = new Map<string, typeof BINDING_ACTIONS>();
    for (const action of BINDING_ACTIONS) {
      if (action.scope !== 'global' && action.scope !== controlMode) continue;
      const list = groups.get(action.category) ?? [];
      list.push(action);
      groups.set(action.category, list);
    }
    return [...groups.entries()];
  }, [controlMode]);

  return (
    <div className="space-y-3">
      <MenuCard className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <SectionHeading hint={syncing ? 'Syncing…' : 'Saves to your account'}>
              Controls &amp; keybindings
            </SectionHeading>
            <p className="mt-1 text-xs text-black/50">
              {syncing ? 'Syncing with your account…' : 'Saved locally; synced to your account when online.'}
            </p>
          </div>
          <Segmented
            label="Binding context"
            value={controlMode}
            onChange={(id) => setControlMode(id as 'isometric' | 'play')}
            options={[
              { id: 'isometric', label: 'Isometric' },
              { id: 'play', label: 'Play view' },
            ]}
          />
        </div>
        <p className="flex flex-wrap gap-1.5 text-xs text-black/55">
          <HudBadge tone="dark">WASD moves</HudBadge>
          <HudBadge tone="dark">F follow</HudBadge>
          <HudBadge tone="dark">Z zoom</HudBadge>
          <HudBadge tone="dark">M menu</HudBadge>
        </p>
        {bindingError && <p className="text-xs font-semibold text-amber-700">{bindingError}</p>}
        {syncError && <p className="text-xs font-semibold text-amber-700">Account sync: {syncError}</p>}
      </MenuCard>

      {grouped.map(([category, actions]) => (
        <MenuCard key={category} className="overflow-hidden p-0">
          <h3 className="border-b border-black/8 bg-black/[0.03] px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-black/55">
            {category}
          </h3>
          <div className="divide-y divide-black/5">
            {actions.map((action) => (
              <div key={action.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--ll-ink)]">{action.label}</p>
                  <p className="truncate text-xs text-black/50">{action.detail}</p>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Change binding for ${action.label}`}
                    aria-pressed={waitingAction?.id === action.id}
                    onClick={() => {
                      setConflict(null);
                      setBindingError(null);
                      setWaitingAction(action);
                    }}
                    className={`ll-focus min-h-[44px] min-w-[72px] rounded-lg border px-2.5 text-xs font-mono font-semibold ${
                      waitingAction?.id === action.id
                        ? 'border-amber-400 bg-amber-50 text-amber-800'
                        : 'border-black/10 bg-white text-[var(--ll-ink)] hover:bg-black/[0.03]'
                    }`}
                  >
                    {waitingAction?.id === action.id ? 'Press a key…' : keyLabel(bindings[action.id])}
                  </button>
                  <button
                    type="button"
                    aria-label={`Reset ${action.label}`}
                    title="Restore this action's default"
                    onClick={() => onResetBinding(action.id)}
                    className="ll-focus flex h-11 w-11 items-center justify-center rounded-lg text-black/45 hover:bg-black/[0.05] hover:text-[var(--ll-ink)]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </MenuCard>
      ))}

      {waitingAction && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span>Waiting for a new key for {waitingAction.label}. Escape cancels.</span>
          <HudButton theme="light" size="sm" onClick={() => setWaitingAction(null)}>
            Cancel
          </HudButton>
        </div>
      )}

      {conflict && (
        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <p className="text-xs text-amber-900">
            {keyLabel(conflict.code)} is already used by{' '}
            <strong>{conflict.conflicts.map((entry) => entry.label).join(', ')}</strong> in this context.
          </p>
          <div className="flex gap-2">
            <HudButton theme="light" size="sm" onClick={() => setConflict(null)}>
              Cancel
            </HudButton>
            <HudButton
              theme="light"
              size="sm"
              variant="primary"
              onClick={() => {
                onSetBinding(conflict.action, conflict.code, true);
                setConflict(null);
                setBindingError(null);
              }}
            >
              Replace existing binding
            </HudButton>
          </div>
        </div>
      )}

      <MenuCard className="space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[var(--ll-lamp-deep)]" aria-hidden="true" />
          <SectionHeading>Touch controls</SectionHeading>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-black/55">Control size</span>
            <Segmented
              label="Touch control size"
              value={touch.size}
              onChange={(id) => onSetTouch({ size: id as TouchLayoutPreferences['size'] })}
              options={[
                { id: 'sm', label: 'Small' },
                { id: 'md', label: 'Medium' },
                { id: 'lg', label: 'Large' },
              ]}
            />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-semibold text-black/55">Stick side</span>
            <Segmented
              label="Touch stick side"
              value={touch.handedness}
              onChange={(id) => onSetTouch({ handedness: id as TouchLayoutPreferences['handedness'] })}
              options={[
                { id: 'right', label: 'Right-handed' },
                { id: 'left', label: 'Left-handed' },
              ]}
            />
          </div>
        </div>
        <label className="block space-y-1">
          <span className="flex items-center justify-between text-xs font-semibold text-black/55">
            Control opacity
            <span className="font-mono-tabular text-black/45">{touch.opacity}%</span>
          </span>
          <input
            type="range"
            min={55}
            max={100}
            step={5}
            value={touch.opacity}
            onChange={(event) => onSetTouch({ opacity: Number(event.target.value) })}
            className="w-full accent-[var(--ll-ink)]"
            aria-label="Touch control opacity"
          />
        </label>
        <p className="text-xs leading-relaxed text-black/50">
          Touch layout applies to the Android app and touch browsers. Size and stick side keep the
          controls clear of the voice and camera cluster.
        </p>
        <div className="flex flex-wrap gap-2">
          <HudButton theme="light" size="sm" icon={<RotateCcw className="h-4 w-4" />} onClick={onResetTouch}>
            Restore default touch layout
          </HudButton>
          <HudButton
            theme="light"
            size="sm"
            variant="quiet"
            icon={<RotateCcw className="h-4 w-4" />}
            onClick={onResetAllBindings}
          >
            Reset all controls
          </HudButton>
        </div>
      </MenuCard>

      <MenuCard className="space-y-2">
        <SectionHeading>Current game bindings</SectionHeading>
        <div className="flex flex-wrap gap-1.5">
          {BINDING_ACTIONS.map((action) => (
            <HudBadge key={action.id}>
              {action.label}: {keyLabel((DEFAULT_BINDINGS as Record<string, string>)[action.id])}
            </HudBadge>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-black/50">
          Your custom keys above override these defaults. Modifier combinations such as Ctrl/Alt/Shift
          + key are supported; reserved browser shortcuts cannot be assigned.
        </p>
      </MenuCard>

      {syncing && (
        <p className="flex items-center gap-1.5 text-xs text-black/45">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Syncing preferences…
        </p>
      )}
    </div>
  );
};
