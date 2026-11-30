import React from 'react';

/**
 * The LoftLife mark is Friendr's overlapping circles — two people meeting
 * in the middle — in the Friendr pink, lavender and blue. The wordmark is
 * "LoftLife" in the same Quicksand style and gradient, never the word Friendr.
 */
const MARK_VIEWBOX_WIDTH = 480;
const MARK_VIEWBOX_HEIGHT = 331;

export const LoftMark: React.FC<{ size?: number; className?: string; title?: string }> = ({
  size = 40,
  className,
  title = 'LoftLife',
}) => {
  const height = size;
  const width = Math.round((size * MARK_VIEWBOX_WIDTH) / MARK_VIEWBOX_HEIGHT);
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${MARK_VIEWBOX_WIDTH} ${MARK_VIEWBOX_HEIGHT}`}
      role="img"
      aria-label={title}
    >
      <circle cx="165" cy="165.5" r="165.5" fill="#f472b6" />
      <circle cx="314" cy="165.5" r="165.5" fill="#38bdf8" />
      <path
        fill="#a78bfa"
        d="M239.5 17.716 A165.5 165.5 0 0 1 239.5 313.284 A165.5 165.5 0 0 1 239.5 17.716 Z"
      />
    </svg>
  );
};

export const LoftWordmark: React.FC<{ className?: string }> = ({ className }) => (
  <span className={className ? `ll-wordmark ${className}` : 'll-wordmark'}>LoftLife</span>
);
