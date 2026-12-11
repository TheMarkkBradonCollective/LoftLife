import React, { useEffect, useState } from 'react';
import { FriendrMark, FriendrSlogan, FriendrWordmark } from './Mark';

const TIPS = [
  'Tip: walk up to any TV and paste a YouTube link. Everyone watches together.',
  'Tip: tap the sparkle to wave, dance or cheer.',
  'Tip: drag with two fingers to spin the room camera all the way around.',
  'Tip: night falls outside. Drop a lamp in your room to keep it cozy.',
  'Tip: DJ decks crossfade. Be the vibe.',
  'Tip: sit on anything that looks comfy. Seriously, anything.',
];

export const BootScreen: React.FC<{
  progress: number;
  label: string;
  detail?: string;
}> = ({ progress, label, detail }) => {
  const value = Math.max(0, Math.min(100, Math.round(progress)));
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const timer = window.setInterval(() => setTip((index) => (index + 1) % TIPS.length), 3200);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="ll-boot ll-aurora" role="status" aria-live="polite" data-boot="true">
      <span className="ll-boot__blob ll-boot__blob--a" aria-hidden="true" />
      <span className="ll-boot__blob ll-boot__blob--b" aria-hidden="true" />
      <span className="ll-boot__blob ll-boot__blob--c" aria-hidden="true" />
      <div className="ll-boot__card">
        <FriendrMark size={84} className="ll-boot__mark" />
        <span className="ll-boot__shadow" aria-hidden="true" />
        <FriendrWordmark className="mt-2 !text-[2.4rem]" />
        <FriendrSlogan className="ll-boot__slogan" />
        <p className="ll-boot__label">{label}</p>
        {detail ? <p className="ll-boot__detail">{detail}</p> : null}
        <div
          className="ll-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          aria-label={label}
        >
          <span style={{ width: `${value}%` }} />
        </div>
        <p className="ll-boot__pct">{value}%</p>
        <p key={tip} className="ll-boot__tip">{TIPS[tip]}</p>
      </div>
    </div>
  );
};
