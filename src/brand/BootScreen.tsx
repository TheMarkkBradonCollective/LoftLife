import React from 'react';
import { LoftMark, LoftWordmark } from './Mark';

export const BootScreen: React.FC<{
  progress: number;
  label: string;
  detail?: string;
}> = ({ progress, label, detail }) => {
  const value = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div className="ll-boot" role="status" aria-live="polite" data-boot="true">
      <div className="ll-boot__glow" aria-hidden="true" />
      <div className="ll-boot__card">
        <LoftMark size={76} />
        <LoftWordmark />
        <p className="ll-kicker">TheCity</p>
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
      </div>
    </div>
  );
};
