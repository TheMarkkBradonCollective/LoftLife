import React from 'react';
import { cx } from './primitives';
import type { HudAction, HudContextAction } from './types';

interface ActionClusterProps {
  /** Offered only when something is actually in reach. */
  primary: HudContextAction | null;
  /** Jump / sprint / emote / camera — the actions that belong to this state. */
  actions: HudAction[];
  side: 'left' | 'right';
  scale: number;
  opacity: number;
  /** Tablets have room for text labels; phones stay icon-only. */
  showLabels: boolean;
  /** Landscape phones fold the secondary actions into two columns. */
  columns?: 1 | 2;
}

/**
 * The contextual action system.
 *
 * Nothing is permanent: the player sees the actions that belong to their
 * current situation, with the most relevant one as a large circular button and
 * the rest as compact secondary controls. Actions animate in and out without
 * moving the controls that are already on screen.
 */
export const ActionCluster: React.FC<ActionClusterProps> = ({
  primary,
  actions,
  side,
  scale,
  opacity,
  showLabels,
  columns = 1,
}) => {
  const primarySize = Math.round(70 * scale);
  const secondarySize = Math.round(48 * scale);
  const edge = side === 'left' ? 'left' : 'right';
  const align = side === 'left' ? 'items-start' : 'items-end';

  return (
    <>
      {/* Non-world controls remain tucked to the screen edge. */}
      <div
        className={cx('fixed z-40 flex flex-col gap-2.5 pointer-events-none', align)}
        data-hud="actions"
        style={{
          [edge]: `calc(18px + var(--ll-safe-${edge}, 0px))`,
          bottom: 'calc(20px + var(--ll-safe-bottom, 0px))',
          opacity,
        }}
      >
        <div
          className={cx(
            columns === 2 ? 'grid gap-2 pointer-events-auto' : 'flex flex-col gap-2 pointer-events-auto',
            columns === 1 && (side === 'right' ? 'items-end' : 'items-start')
          )}
          style={columns === 2 ? { gridTemplateColumns: 'repeat(2, max-content)' } : undefined}
        >
          {actions.map((action, index) => (
            <div
              key={action.id}
              className={cx('flex items-center gap-2', side === 'left' && 'flex-row-reverse')}
              style={{ animationDelay: `${Math.min(index, 4) * 25}ms` }}
            >
              {showLabels && columns === 1 && (
                <span className="ll-hud-text text-[12px] font-extrabold" aria-hidden="true">
                  {action.label}
                </span>
              )}
              <button
                type="button"
                aria-label={action.hint ? `${action.label} — ${action.hint}` : action.label}
                aria-pressed={action.pressed}
                disabled={action.disabled}
                title={action.hint ?? action.label}
                onClick={action.onPress}
                className={cx('ll-focus ll-glass ll-animate-pop inline-flex items-center justify-center rounded-full text-white disabled:opacity-40 disabled:pointer-events-none')}
                style={{ width: secondarySize, height: secondarySize }}
              >
                <span aria-hidden="true" className="[&>svg]:h-5 [&>svg]:w-5">{action.icon}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* The active world interaction appears beside the avatar, not in the HUD. */}
      {primary && (
        <div
          className="fixed z-50 pointer-events-none"
          data-world-interaction="active"
          style={{
            left: 'clamp(12px, calc(50% + 54px), calc(100vw - 190px))',
            top: '50%',
            transform: 'translateY(-50%)',
            opacity,
            maxWidth: 'min(178px, calc(100vw - 24px))',
          }}
        >
          <button
            key={primary.id}
            type="button"
            aria-label={primary.label}
            aria-pressed={primary.pressed}
            disabled={primary.disabled}
            onClick={primary.onPress}
            className="pointer-events-auto ll-focus ll-animate-pop flex w-full items-center gap-2 rounded-xl border border-white/20 bg-slate-950/75 px-3 py-2 text-left text-white shadow-lg backdrop-blur-md disabled:opacity-40"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 [&>svg]:h-4 [&>svg]:w-4">
              {primary.icon}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold">{primary.label}</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/65">{primary.verb}{primary.hint ? ` · ${primary.hint}` : ''}</span>
            </span>
          </button>
        </div>
      )}
    </>
  );
};};
