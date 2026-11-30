import React from 'react';

/** The House Lights mark: a loft window with one lamp lit. */
export const LoftMark: React.FC<{ size?: number; className?: string; title?: string }> = ({
  size = 40,
  className,
  title = 'LoftLife',
}) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 48 48"
    role="img"
    aria-label={title}
  >
    <rect width="48" height="48" rx="12" fill="#1c1612" />
    <rect x="1" y="1" width="46" height="46" rx="11" fill="none" stroke="#e2a23a" strokeWidth="1.5" />
    <rect x="11" y="9" width="26" height="20" rx="2" fill="#2a241c" stroke="#e2a23a" strokeWidth="1.25" />
    <path d="M24 9v20M11 19h26" stroke="#e2a23a" strokeWidth="1.25" />
    <circle cx="31.2" cy="24.2" r="5.5" fill="#e2a23a" opacity="0.28" />
    <circle cx="31.2" cy="24.2" r="2.6" fill="#f0bc62" />
    <rect x="15" y="34" width="18" height="2.2" rx="1.1" fill="#e2a23a" opacity="0.85" />
  </svg>
);

export const LoftWordmark: React.FC<{ className?: string }> = ({ className }) => (
  <span className={className ? `ll-wordmark ${className}` : 'll-wordmark'}>LoftLife</span>
);
