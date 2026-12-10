import React from 'react';

/**
 * FRIENDR brand marks.
 *
 * The symbol is two overlapping circles: two people, different, meeting in the
 * middle. The blend (lavender) is the space where connection happens. The
 * wordmark is "friendr" in Quicksand with the pink → lavender → blue gradient.
 *
 * Palette (from the identity board, do not add colours):
 *   pink #F8A5C2 · blue #7ECBE3 · lavender #C9B6D9 · dark #2D2D2D · white #FFFFFF
 *
 * All marks are drawn in the 480 x 331 symbol viewBox so CSS and raster assets
 * never drift from the component.
 */
const MARK_VIEWBOX_WIDTH = 480;
const MARK_VIEWBOX_HEIGHT = 331;
const LENS_PATH = 'M239.5 17.716 A165.5 165.5 0 0 1 239.5 313.284 A165.5 165.5 0 0 1 239.5 17.716 Z';

export type FriendrMarkVariant = 'color' | 'dark' | 'light';

export const FriendrMark: React.FC<{
  size?: number;
  className?: string;
  title?: string;
  variant?: FriendrMarkVariant;
}> = ({ size = 40, className, title = 'friendr', variant = 'color' }) => {
  const height = size;
  const width = Math.round((size * MARK_VIEWBOX_WIDTH) / MARK_VIEWBOX_HEIGHT);
  const mono = variant === 'dark' ? '#2D2D2D' : '#FFFFFF';
  const lensStroke = variant === 'dark' ? '#FFFFFF' : '#2D2D2D';
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${MARK_VIEWBOX_WIDTH} ${MARK_VIEWBOX_HEIGHT}`}
      role="img"
      aria-label={title}
    >
      {variant === 'color' ? (
        <>
          <circle cx="165" cy="165.5" r="165.5" fill="#F8A5C2" />
          <circle cx="314" cy="165.5" r="165.5" fill="#7ECBE3" />
          <path fill="#C9B6D9" d={LENS_PATH} />
        </>
      ) : (
        <>
          <circle cx="165" cy="165.5" r="165.5" fill={mono} />
          <circle cx="314" cy="165.5" r="165.5" fill={mono} />
          <path fill="none" stroke={lensStroke} strokeWidth="16" d={LENS_PATH} />
        </>
      )}
    </svg>
  );
};

/** The lowercase wordmark. Gradient by default; `variant` gives the mono cuts. */
export const FriendrWordmark: React.FC<{
  className?: string;
  variant?: 'gradient' | 'dark' | 'light';
}> = ({ className, variant = 'gradient' }) => (
  <span
    className={['ll-wordmark', variant !== 'gradient' ? `ll-wordmark--${variant}` : '', className]
      .filter(Boolean)
      .join(' ')}
  >
    friendr
  </span>
);

/** Horizontal lockup: symbol beside the wordmark, with the official slogan. */
export const FriendrLockup: React.FC<{
  size?: number;
  className?: string;
  variant?: FriendrMarkVariant;
  slogan?: boolean;
}> = ({ size = 34, className, variant = 'color', slogan = false }) => (
  <span className={['ll-lockup', className].filter(Boolean).join(' ')}>
    <FriendrMark size={size} variant={variant} />
    <span className="ll-lockup__text">
      <FriendrWordmark variant={variant === 'color' ? 'gradient' : variant} />
      {slogan ? <span className="ll-lockup__slogan">Our world. Our people.</span> : null}
    </span>
  </span>
);

/** The official slogan as one line of copy. */
export const FriendrSlogan: React.FC<{ className?: string }> = ({ className }) => (
  <span className={['ll-slogan', className].filter(Boolean).join(' ')}>Our world. Our people.</span>
);

/* Legacy aliases kept for one release so internal imports cannot break. */
export const LoftMark = FriendrMark;
export const LoftWordmark = FriendrWordmark;
