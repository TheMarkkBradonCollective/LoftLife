import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

type PanelTone = 'panel' | 'solid' | 'brass' | 'quiet' | 'chrome';

/** The core LoftLife surface: layered depth, hairline neon edge, corner bracket. */
export const HudPanel: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { tone?: PanelTone; flush?: boolean }
> = ({ tone = 'panel', flush = false, className, children, ...rest }) => (
  <div
    className={cx('ll-panel', `ll-panel--${tone}`, flush && 'll-panel--flush', className)}
    {...rest}
  >
    {children}
  </div>
);

export const HudLabel: React.FC<React.HTMLAttributes<HTMLSpanElement>> = ({
  className,
  children,
  ...rest
}) => (
  <span className={cx('ll-label', className)} {...rest}>
    {children}
  </span>
);

type ButtonVariant = 'default' | 'primary' | 'brass' | 'ghost' | 'danger' | 'tool';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface HudButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
  icon?: React.ReactNode;
  trailing?: React.ReactNode;
  block?: boolean;
}

/** Tactile game-pad button. No plain rectangles, no default browser chrome. */
export const HudButton: React.FC<HudButtonProps> = ({
  variant = 'default',
  size = 'sm',
  active = false,
  icon,
  trailing,
  block = false,
  className,
  children,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    data-active={active ? 'true' : 'false'}
    className={cx(
      'll-btn',
      `ll-btn--${variant}`,
      `ll-btn--${size}`,
      block && 'll-btn--block',
      className
    )}
    {...rest}
  >
    {icon ? <span className="ll-btn__icon">{icon}</span> : null}
    {children ? <span className="ll-btn__label">{children}</span> : null}
    {trailing ? <span className="ll-btn__trailing">{trailing}</span> : null}
  </button>
);

export interface HudIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
  variant?: ButtonVariant;
}

export const HudIconButton: React.FC<HudIconButtonProps> = ({
  label,
  icon,
  active = false,
  size = 'md',
  variant = 'tool',
  className,
  type = 'button',
  ...rest
}) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    data-active={active ? 'true' : 'false'}
    className={cx('ll-btn', `ll-btn--${variant}`, `ll-btn--icon`, `ll-btn--icon-${size}`, className)}
    {...rest}
  >
    {icon}
  </button>
);

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  title?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'sm',
}: {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (id: T) => void;
  label?: string;
  className?: string;
  size?: 'xs' | 'sm';
}) {
  return (
    <div className={cx('ll-segmented', `ll-segmented--${size}`, className)} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          title={option.title ?? option.label}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className="ll-segmented__item"
          data-active={value === option.id ? 'true' : 'false'}
        >
          {option.icon}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Initials avatar with a stable hue derived from the player name. */
export const PlayerAvatar: React.FC<{ name: string; size?: number; className?: string }> = ({
  name,
  size = 34,
  className,
}) => {
  const initials = (name || 'You')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  let hue = 0;
  for (let i = 0; i < name.length; i += 1) hue = (hue * 31 + name.charCodeAt(i)) % 360;
  return (
    <span
      className={cx('ll-avatar', className)}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 25%, hsl(${hue} 85% 62%), hsl(${(hue + 48) % 360} 70% 30%))`,
      }}
      aria-hidden="true"
    >
      {initials || 'LL'}
    </span>
  );
};

export const StatChip: React.FC<{
  symbol: string;
  value: number | string;
  tone?: 'green' | 'brass';
  title?: string;
}> = ({ symbol, value, tone = 'green', title }) => (
  <span className={cx('ll-chip', `ll-chip--${tone}`)} title={title}>
    <span className="ll-chip__symbol">{symbol}</span>
    <span className="font-mono-tabular">{value}</span>
  </span>
);

/** Mobile / compact bottom sheet with a grab handle and scrim. */
export const HudSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
  side?: 'bottom' | 'left' | 'right';
}> = ({ open, onClose, title, subtitle, children, className, side = 'bottom' }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className={cx('ll-sheet-layer', `ll-sheet-layer--${side}`)}>
      <button type="button" className="ll-sheet-scrim" aria-label="Close panel" onClick={onClose} />
      <div
        className={cx('ll-sheet', `ll-sheet--${side}`, side === 'bottom' && 'll-anim-sheet', className)}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {side === 'bottom' && <span className="ll-sheet__grabber" aria-hidden="true" />}
        <div className="ll-sheet__head">
          <div className="min-w-0">
            <div className="ll-sheet__title">{title}</div>
            {subtitle ? <div className="ll-sheet__subtitle">{subtitle}</div> : null}
          </div>
          <HudIconButton label={`Close ${title}`} icon={<X className="w-4 h-4" />} onClick={onClose} size="sm" />
        </div>
        <div className="ll-sheet__body">{children}</div>
      </div>
    </div>
  );
};

/** Fullscreen control for the desktop application shell. */
export function useFullscreen(): { fullscreen: boolean; toggle: () => void } {
  const [fullscreen, setFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }, []);

  return { fullscreen, toggle };
}
