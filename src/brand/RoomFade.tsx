import React, { useEffect, useRef, useState } from 'react';

/**
 * A short night fade when the player changes room. It does not block input.
 * The first paint is skipped so a capture frame is not covered by the veil.
 */
export const RoomFade: React.FC<{ token: string; title: string }> = ({ token, title }) => {
  const first = useRef(true);
  const [caption, setCaption] = useState<string | null>(null);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setCaption(title);
    const timer = window.setTimeout(() => setCaption(null), 560);
    return () => window.clearTimeout(timer);
  }, [token, title]);

  if (!caption) return null;
  return (
    <div className="ll-room-fade" role="status" aria-live="polite">
      <p>{caption}</p>
    </div>
  );
};
