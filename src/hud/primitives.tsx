import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';

export const cx = (...parts: Array<string | false | null | undefined>) =>
  parts.filter(Boolean).join(' ');

export type HudTheme = 'dark' | 'light';

/* ---------------------------------------------------------------------------
   Buttons
   ------------------------------------------------------------------------- */

export interface HudButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  children?: React.ReactNode;
  icon?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet';
  theme?: HudTheme;
  size?: 'sm' | 'md' | 'lg';
  pressed?: boolean;
  loading?: boolean;
  block?: boolean;
}

const BUTTON_HEIGHT = { sm: 44, md: 44, lg: 52 } as const;

/**
 * The one labelled button. Every screen uses this or `.ll-btn`; both share the
 * same heights, radius and type scale. Touch targets never drop below 44px.
 */
export const HudButton: React.FC<HudButtonProps> = ({
  children,
  icon,
  variant = 'secondary',
  theme = 'dark',
  size = 'md',
  pressed,
  loading = false,
  block = false,
  disabled,
  className,
  type = 'button',
  style,
  ...rest
}) => {
  const base =
    'll-focus inline-flex items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors select-none disabled:opacity-45 disabled:pointer-events-none';
  const tokens: Record<string, Record<HudTheme, string>> = {
    primary: {
      dark: 'bg-white text-[var(--ll-ink)] hover:bg-white/90',
      light: 'll-btn--lamp hover:brightness-105',
    },
    secondary: {
      dark: 'll-surface text-white hover:bg-white/15',
      light: 'bg-white text-[var(--ll-ink)] border border-black/10 hover:bg-black/[0.03]',
    },
    ghost: {
      dark: 'text-white/85 hover:bg-white/12',
      light: 'text-[var(--ll-ink)]/80 hover:bg-black/[0.05]',
    },
    quiet: {
      dark: 'll-surface text-white/70 hover:text-white',
      light: 'bg-black/[0.04] text-[var(--ll-ink)]/70 hover:bg-black/[0.07]',
    },
    danger: {
      dark: 'bg-red-500/18 text-red-100 border border-red-400/30 hover:bg-red-500/26',
      light: 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100',
    },
  };
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-pressed={pressed}
      style={{ minHeight: BUTTON_HEIGHT[size], ...style }}
      className={cx(base, tokens[variant][theme], block && 'w-full', className)}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
};

/** Alias for new code; `HudButton` stays for existing imports. */
export const Button = HudButton;

export interface HudIconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  icon: React.ReactNode;
  theme?: HudTheme;
  size?: 'sm' | 'md' | 'lg';
  pressed?: boolean;
  active?: boolean;
  badge?: boolean;
  loading?: boolean;
}

const ICON_SIZES = { sm: 44, md: 44, lg: 48 } as const;

/** Icon-only control. `label` is required so every button has an accessible name. */
export const HudIconButton: React.FC<HudIconButtonProps> = ({
  label,
  icon,
  theme = 'dark',
  size = 'md',
  pressed,
  active = false,
  badge = false,
  loading = false,
  disabled,
  className,
  type = 'button',
  ...rest
}) => {
  const px = ICON_SIZES[size];
  return (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled || loading}
      style={{ width: px, height: px }}
      className={cx(
        'll-focus inline-flex items-center justify-center rounded-full transition-colors select-none disabled:opacity-45 disabled:pointer-events-none',
        theme === 'dark'
          ? 'll-glass text-white'
          : 'relative bg-white text-[var(--ll-ink)] border border-black/10 hover:bg-black/[0.03]',
        active && 'll-active',
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : icon}
      {badge && (
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[var(--ll-live)] ring-2 ring-[var(--ll-night)]"
        />
      )}
    </button>
  );
};

export const IconButton = HudIconButton;

/* ---------------------------------------------------------------------------
   Dialog
   ------------------------------------------------------------------------- */

export interface DialogAnchor {
  x: number;
  y: number;
  width?: number;
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  eyebrow?: React.ReactNode;
  icon?: React.ReactNode;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** `glass` for in-world panels, `paper` for reading surfaces. */
  variant?: 'glass' | 'paper' | 'plain';
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  /** Anchored popovers have no scrim and keep the world interactive. */
  anchor?: DialogAnchor | null;
  className?: string;
  bodyClassName?: string;
  hideClose?: boolean;
  closeLabel?: string;
  testId?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The single dialog/sheet implementation.
 *
 * Mobile: a full-width sheet anchored to the bottom, above the home indicator.
 * Tablet/desktop: a centred panel. Anchored mode is a world-space popover with
 * no scrim. Handles Escape, focus trap, focus return, scroll lock, 44px close,
 * and `100dvh` so mobile browser chrome cannot clip it.
 */
export const Dialog: React.FC<DialogProps> = ({
  open,
  onClose,
  title,
  eyebrow,
  icon,
  headerExtra,
  children,
  footer,
  variant = 'glass',
  size = 'sm',
  anchor = null,
  className,
  bodyClassName,
  hideClose = false,
  closeLabel = 'Close dialog',
  testId,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const anchored = Boolean(anchor);

  const close = useCallback(() => {
    onClose();
  }, [onClose]);

  // Modal dialogs own the scroll; anchored popovers leave the world live.
  useEffect(() => {
    if (!open || anchored) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open, anchored]);

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (item) => item.offsetParent !== null || item === document.activeElement
      );
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      restoreRef.current?.focus?.();
    };
  }, [open, close]);

  if (!open) return null;

  const width = anchor?.width ?? 320;
  const anchorStyle = anchor
    ? {
        left: `min(max(12px, ${Math.round(anchor.x + 18)}px), calc(100vw - ${width + 12}px))`,
        top: `clamp(12px, ${Math.round(anchor.y - 24)}px, calc(100dvh - 260px))`,
        width: `min(${width}px, calc(100vw - 24px))`,
      }
    : undefined;

  const panel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal={anchored ? undefined : true}
      aria-label={typeof title === 'string' ? title : undefined}
      tabIndex={-1}
      data-testid={testId}
      data-variant={variant}
      className={cx(
        'll-dialog-panel',
        `ll-dialog-panel--${variant}`,
        `ll-dialog-panel--${size}`,
        anchored && 'll-dialog-panel--anchored',
        className
      )}
      style={anchorStyle}
    >
      {(title || eyebrow || icon || !hideClose) && (
        <header className="ll-dialog-header">
          {icon && <span className="ll-dialog-icon">{icon}</span>}
          <div className="min-w-0 flex-1">
            {eyebrow && <p className="ll-dialog-eyebrow">{eyebrow}</p>}
            {title && <h2 className="ll-dialog-title">{title}</h2>}
          </div>
          {headerExtra}
          {!hideClose && (
            <button
              type="button"
              onClick={close}
              aria-label={closeLabel}
              className="ll-dialog-close"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </header>
      )}
      <div className={cx('ll-dialog-body', bodyClassName)}>{children}</div>
      {footer && <footer className="ll-dialog-footer">{footer}</footer>}
    </div>
  );

  return createPortal(
    <div
      className={cx('ll-dialog-root', anchored ? 'll-dialog-root--anchored' : 'll-dialog-root--modal')}
      data-dialog-root=""
    >
      {!anchored && (
        <button
          type="button"
          aria-label={closeLabel}
          tabIndex={-1}
          onClick={close}
          className="ll-dialog-scrim"
        />
      )}
      {panel}
    </div>,
    document.body
  );
};

/* ---------------------------------------------------------------------------
   Surfaces, fields and rows
   ------------------------------------------------------------------------- */

export const HudPill: React.FC<{
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'span';
}> = ({ children, className, as: Tag = 'div' }) => (
  <Tag className={cx('ll-pill', className)}>{children}</Tag>
);

export const MenuCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  as?: 'section' | 'div' | 'li';
}> = ({ children, className, as: Tag = 'section' }) => (
  <Tag className={cx('ll-menu-card', className)}>{children}</Tag>
);

export const SectionHeading: React.FC<{ children: React.ReactNode; hint?: string }> = ({
  children,
  hint,
}) => (
  <div className="flex items-baseline justify-between gap-3">
    <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-black/55">{children}</h3>
    {hint && <span className="text-xs text-black/55">{hint}</span>}
  </div>
);

export const MenuRow: React.FC<{
  title: string;
  detail?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, detail, icon, children }) => (
  <div className="flex items-center justify-between gap-3 py-2.5">
    <div className="flex items-start gap-2.5 min-w-0">
      {icon && (
        <span className="w-9 h-9 rounded-xl bg-black/[0.05] text-[var(--ll-ink)]/70 flex items-center justify-center shrink-0 mt-0.5">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <span className="block text-sm font-semibold text-[var(--ll-ink)]">{title}</span>
        {detail && <span className="block text-xs leading-snug text-black/60 mt-0.5">{detail}</span>}
      </div>
    </div>
    {children && <div className="flex items-center gap-1.5 shrink-0">{children}</div>}
  </div>
);

export const HudBadge: React.FC<{
  children: React.ReactNode;
  tone?: 'neutral' | 'live' | 'warn' | 'dark';
  className?: string;
}> = ({ children, tone = 'neutral', className }) => (
  <span
    className={cx(
      'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold',
      tone === 'live' && 'bg-[var(--ll-live)]/15 text-[var(--ll-ok)]',
      tone === 'warn' && 'bg-[var(--ll-warn)]/15 text-[var(--ll-warn)]',
      tone === 'dark' && 'll-btn--lamp',
      tone === 'neutral' && 'bg-black/[0.05] text-black/60',
      className
    )}
  >
    {children}
  </span>
);

export const Toggle: React.FC<{
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  detail?: string;
  disabled?: boolean;
}> = ({ label, checked, onChange, detail, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="ll-focus flex w-full min-h-[44px] items-center justify-between gap-3 py-2.5 text-left disabled:opacity-45"
  >
    <span className="min-w-0">
      <span className="block text-sm font-semibold text-[var(--ll-ink)]">{label}</span>
      {detail && <span className="block text-xs leading-snug text-black/60">{detail}</span>}
    </span>
    <span
      aria-hidden="true"
      className={cx(
        'relative h-6 w-11 shrink-0 rounded-full border transition-colors',
        checked ? 'll-btn--lamp border-white/60' : 'bg-black/10 border-black/10'
      )}
    >
      <span
        className={cx(
          'absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white transition-transform shadow',
          checked ? 'translate-x-[22px]' : 'translate-x-0.5'
        )}
        style={{ width: 18, height: 18 }}
      />
    </span>
  </button>
);

export const Segmented: React.FC<{
  label: string;
  options: { id: string; label: string; icon?: React.ReactNode }[];
  value: string;
  onChange: (id: string) => void;
  theme?: HudTheme;
}> = ({ label, options, value, onChange, theme = 'light' }) => (
  <div
    role="group"
    aria-label={label}
    className={cx(
      'flex items-center gap-1 rounded-xl p-1',
      theme === 'light' ? 'bg-black/[0.05]' : 'll-surface'
    )}
  >
    {options.map((option) => {
      const selected = option.id === value;
      return (
        <button
          key={option.id}
          type="button"
          aria-pressed={selected}
          onClick={() => onChange(option.id)}
          className={cx(
            'll-focus flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors min-h-[44px]',
            selected
              ? theme === 'light'
                ? 'bg-white text-[var(--ll-ink)] shadow-sm'
                : 'bg-white/90 text-[var(--ll-ink)]'
              : theme === 'light'
                ? 'text-black/60 hover:text-black/85'
                : 'text-white/70 hover:text-white'
          )}
        >
          {option.icon}
          {option.label}
        </button>
      );
    })}
  </div>
);

export const Field: React.FC<{
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}> = ({ label, hint, error, children }) => (
  <label className="block">
    <span className="ll-dialog-field-label">{label}</span>
    {children}
    {error ? (
      <span className="mt-1 block text-xs font-semibold text-[var(--ll-ember)]">{error}</span>
    ) : hint ? (
      <span className="mt-1 block text-xs text-black/55">{hint}</span>
    ) : null}
  </label>
);
