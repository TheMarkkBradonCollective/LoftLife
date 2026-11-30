import React, { useId } from 'react';

/**
 * The LoftLife mark: a four-pane loft window on the Friendr gradient, with one
 * pane lit and a little sparkle. Used for the app icon, boot and the door.
 */
export const LoftMark: React.FC<{ size?: number; className?: string; title?: string }> = ({
  size = 40,
  className,
  title = 'LoftLife',
}) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={`llg-${id}`} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#f472b6" />
          <stop offset="0.5" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id={`lls-${id}`} x1="0" y1="0" x2="0" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill={`url(#llg-${id})`} />
      <rect width="48" height="48" rx="14" fill={`url(#lls-${id})`} />
      <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13.25" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.5" />
      <rect x="11" y="10" width="26" height="22" rx="4" fill="#ffffff" fillOpacity="0.22" stroke="#ffffff" strokeWidth="2" />
      <path d="M24 10v22M11 21h26" stroke="#ffffff" strokeWidth="2" />
      <rect x="25.5" y="22.5" width="10" height="8" rx="2" fill="#ffffff" />
      <path d="M38 6.5l1.1 2.6 2.6 1.1-2.6 1.1L38 13.9l-1.1-2.6-2.6-1.1 2.6-1.1z" fill="#ffffff" />
      <rect x="15" y="36" width="18" height="2.6" rx="1.3" fill="#ffffff" fillOpacity="0.9" />
    </svg>
  );
};

export const LoftWordmark: React.FC<{ className?: string }> = ({ className }) => (
  <span className={className ? `ll-wordmark ${className}` : 'll-wordmark'}>LoftLife</span>
);
